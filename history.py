"""Prepare compact price history using the same validation as the current snapshot."""
import argparse
import json
from statistics import median
from collections import defaultdict

from prepare import ROOT, fetch_snapshot, read_listings


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshots", nargs="*", default=["2026-03-16", "2026-06-14", "2026-09-14"])
    args = parser.parse_args()
    history = []
    for date in sorted(set(args.snapshots)):
        rows, total = read_listings(fetch_snapshot(date, "data/listings.csv.gz"))
        groups = defaultdict(list)
        for borough, area, room, price, *_ in rows:
            for key in (("", ""), (borough, ""), ("", room), (borough, room)):
                groups[key].append(price)
        history.append({"date": date, "total": total,
                        "groups": [[*key, len(prices), round(median(prices), 2)]
                                   for key, prices in sorted(groups.items())]})
        print(f"{date}: {len(rows):,} priced listings out of {total:,}")
    output = ROOT / "dist"
    output.mkdir(exist_ok=True)
    (output / "history.json").write_text(json.dumps(history, separators=(",", ":")), encoding="utf8")


if __name__ == "__main__":
    main()
