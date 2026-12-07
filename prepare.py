"""Build the browser dataset from Inside Airbnb's NYC listings and boundaries."""
import argparse
import csv
import gzip
import hashlib
import json
import math
import urllib.request
from collections import defaultdict
from pathlib import Path
from statistics import median

ROOT = Path(__file__).resolve().parent
BOROUGHS = {"Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"}


def observed_prices(rows, capacity=False):
    groups = defaultdict(list)
    for borough, area, room, price, guests, *_ in rows:
        key = (borough, area, room, guests) if capacity else (borough, area, room)
        groups[key].append(price)
    return {key: median(values) for key, values in groups.items()
            if not capacity or len(values) >= 8}


def fetch_snapshot(date, relative, refresh=False):
    base = f"https://data.insideairbnb.com/united-states/ny/new-york-city/{date}"
    folder = ROOT / "data" / date
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / Path(relative).name
    if refresh or not target.exists():
        temporary = target.with_suffix(".part")
        urllib.request.urlretrieve(f"{base}/{relative}", temporary)
        temporary.replace(target)
    return target


def read_listings(source_path):
    rows, ids = [], set()
    total = 0
    with gzip.open(source_path, "rt", encoding="utf-8-sig", newline="") as source:
        for record in csv.DictReader(source):
            total += 1
            listing = record["id"].strip()
            try:
                price = float(record["price"].replace("$", "").replace(",", ""))
                guests = int(record["accommodates"])
            except ValueError:
                continue
            borough = record["neighbourhood_group_cleansed"].strip()
            area = record["neighbourhood_cleansed"].strip()
            room = record["room_type"].strip()
            if not (listing and listing not in ids and borough in BOROUGHS and area
                    and room and math.isfinite(price) and price > 0 and guests > 0):
                continue
            ids.add(listing)
            try:
                lat, lon = float(record["latitude"]), float(record["longitude"])
            except (ValueError, TypeError):
                lat, lon = None, None
            if lat is not None and not (40.45 <= lat <= 41 and -74.3 <= lon <= -73.65):
                lat, lon = None, None
            rows.append((borough, area, room, price, guests, record["host_id"] or listing,
                         listing, record["name"].strip(), lat, lon))
    return rows, total


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--snapshot", default="2026-09-14")
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args()
    listings = fetch_snapshot(args.snapshot, "data/listings.csv.gz", args.refresh)
    geometry = fetch_snapshot(args.snapshot, "visualisations/neighbourhoods.geojson", args.refresh)
    boundaries = json.loads(geometry.read_text(encoding="utf8"))
    rows, total = read_listings(listings)
    if not rows:
        raise ValueError("The snapshot has no usable priced listings.")
    train, test = [], []
    for row in rows:
        digest = hashlib.sha256(row[5].encode()).digest()
        (test if digest[0] < 51 else train).append(row)
    baseline = observed_prices(train)
    candidate = observed_prices(train, capacity=True)
    fallback = median(row[3] for row in train)
    errors = [(abs(row[3] - baseline.get(row[:3], fallback)),
               abs(row[3] - candidate.get((*row[:3], row[4]), baseline.get(row[:3], fallback))))
              for row in test]
    base_error, model_error = [round(sum(pair[i] for pair in errors) / len(errors), 2)
                               for i in range(2)]
    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    payload = {"snapshot": args.snapshot, "total": total,
               "rows": [(*row[:5], *row[6:]) for row in rows],
               "evaluation": {"baseline": base_error, "candidate": model_error, "test": len(test)}}
    for name, value in (("market", payload), ("neighborhoods", boundaries)):
        (output / f"{name}.json").write_text(json.dumps(value, separators=(",", ":")), encoding="utf8")
    print(f"{len(rows):,} priced listings from {total:,} raw records. {len(test):,} test listings.")
    print(f"Mean absolute error: baseline ${base_error:.2f}, capacity model ${model_error:.2f}.")


if __name__ == "__main__":
    main()
