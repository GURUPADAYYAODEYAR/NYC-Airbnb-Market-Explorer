"""Refresh the bundled Midtown scene from NYC Open Data."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

API = "https://data.cityofnewyork.us/resource/5zhs-2jue.geojson"
ROOT = Path(__file__).resolve().parent
MIDTOWN = "POLYGON ((-74.025 40.727,-73.951 40.727,-73.951 40.782,-74.025 40.782,-74.025 40.727))"


def main():
    parameters = {
        "$select": "the_geom,doitt_id,height_roof,name",
        "$where": f"intersects(the_geom, '{MIDTOWN}') AND height_roof > 0 AND feature_code != 1003",
        "$order": "height_roof DESC, doitt_id",
        "$limit": 12000,
    }
    with urlopen(f"{API}?{urlencode(parameters)}", timeout=60) as response:
        collection = json.load(response)
    if not collection.get("features"):
        raise ValueError("The city API returned no building footprints.")
    path = ROOT / "dist" / "midtown-buildings.geojson"
    temporary = path.with_suffix(".part")
    temporary.write_text(json.dumps(collection, separators=(",", ":")), encoding="utf8")
    temporary.replace(path)
    print(f"Wrote {len(collection['features']):,} Midtown building footprints.")


if __name__ == "__main__":
    main()
