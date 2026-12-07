# NYC Airbnb Market Explorer

> [!TIP]
> **Live dashboard**
>
> <https://nyc-airbnb-market-explorer-black.vercel.app/>
>
> [Explore the 3D map](https://nyc-airbnb-market-explorer-black.vercel.app/#map)

An interactive market dashboard for comparing **advertised nightly prices** across New York City. It helps a prospective host answer a practical question: *What are similar listings asking, and how much evidence supports that benchmark?*

[Quick start](#quick-start) · [Interactive walkthrough](#interactive-walkthrough) · [Worked example](#worked-example-astoria-vs-williamsburg) · [Data and pipeline](#data-and-pipeline) · [Estimator](#price-estimator) · [Project structure](#project-structure)

## Quick start

Install Python 3 and run these commands from a terminal. The prepared datasets are included, so the app opens without a build or package installation.

```text
git clone https://github.com/GURUPADAYYAODEYAR/nyc-airbnb-market-explorer.git
cd nyc-airbnb-market-explorer
python -m http.server 8765 --bind 127.0.0.1 --directory dist
```

Open [the local dashboard](http://127.0.0.1:8765/). The map needs internet access for street and building tiles. A WebGL2-capable browser enables the 3D scene. Press Ctrl+C in the terminal to stop the server.

## Interactive walkthrough

| Page | Try this | What changes |
| --- | --- | --- |
| [Overview](https://nyc-airbnb-market-explorer-black.vercel.app/#overview) | Choose **Queens** and **Entire home/apt**. Click a Borough Scorecard column header twice. | The summary and charts update to the selected slice. The scorecard switches sort direction. Price-data coverage describes the full snapshot. |
| [3D Map](https://nyc-airbnb-market-explorer-black.vercel.app/#map) | Jump to **Midtown Manhattan** or search for **Astoria**. Try **Top**, **Side**, **3D**, the rotation arrows, and **360° orbit**. | The camera changes angle around your current view. Press Escape to stop the orbit. Zoom in to see individual buildings, and use **Full screen** to expand the map. |
| [Pricing](https://nyc-airbnb-market-explorer-black.vercel.app/#compare) | Compare Astoria and Williamsburg for the same room type. Change the assumed occupancy. | Compare the median and middle 50% of prices. The scenario multiplies the first neighborhood's median by 30 days and the selected occupancy. |
| [Estimator](https://nyc-airbnb-market-explorer-black.vercel.app/#estimate) | Select Astoria, Entire home/apt, and two guests. Change the guest capacity. | Compare the estimate with the local median, the comparable count, and the spread of asking prices. |
| [Project Overview](https://nyc-airbnb-market-explorer-black.vercel.app/#project) | Change guest capacity in the worked example. | Both neighborhoods update together. Small samples are flagged. |
| [Developer](https://nyc-airbnb-market-explorer-black.vercel.app/#developer) | Select a contact icon. | Open the corresponding email, LinkedIn, or GitHub destination. |

### Map layers and controls

**Airbnb listings** shows individual snapshot records. Each dot uses published coordinates, and its color and size indicate one of four advertised price bands. Select a dot for its exact snapshot price, room type, guest capacity, and Airbnb link. Sort the listing panel by proximity to the median, lowest price, or highest price.

**Neighborhoods** groups the evidence by median price or priced-listing count. At city scale, the 3D neighborhood overlay uses height to represent the selected metric. At closer zoom, building footprints appear above the streets. Listing dots can be shown or hidden in either layer.

The interface uses keyboard-accessible filters with arrow keys, type-to-search, Enter, and Escape. It respects the operating system's reduced-motion preference for interface transitions.

## Worked example: Astoria vs. Williamsburg

Ask what a host in Astoria can learn from comparing entire homes or apartments in both neighborhoods.

| Comparable group | Astoria | Williamsburg |
| --- | ---: | ---: |
| All capacities — count | 96 | 345 |
| All capacities — median | $183.66 | $219.45 |
| Two guests — count | 32 | 138 |
| Two guests — median | $155.62 | $188.22 |
| Two guests — middle 50% | $132.70–$194.97 | $151.42–$251.72 |

The all-capacity gap is **$35.79** per night. For a two-guest property, the local Astoria benchmark drops to **$155.62**, and the two neighborhoods' middle price ranges overlap. Use the local benchmark to shortlist actual comparable properties, then inspect differences in amenities, condition, and location before choosing a starting rate.

## Data and pipeline

The bundled September 14, 2026 snapshot contains **19,406 usable priced listings from 29,918 raw records**. The historical charts use March 16, June 14, and September 14, 2026. The mix of listings can change between snapshots.

1. **Fetch.** Download detailed listings and neighborhood boundaries from Inside Airbnb.
2. **Validate.** Deduplicate listing IDs and require a positive finite price, positive guest capacity, and usable location and room-type fields. The map additionally requires coordinates within the NYC bounds.
3. **Prepare.** Export browser-ready market and geography JSON. The history script aggregates counts and medians by borough and room type for each snapshot.
4. **Explore.** The browser filters the same prepared records for the dashboard, map, pricing comparison, and estimator.

```text
python prepare.py --snapshot 2026-09-14
python history.py 2026-03-16 2026-06-14 2026-09-14
```

Use published Inside Airbnb dates when changing snapshots. The trend needs multiple comparable dates. Add `--refresh` to the first command to re-download its source files. Raw downloads are cached locally under `data/`.

## Price estimator

This project uses a median-based estimator. The baseline groups by **neighborhood and room type**. The candidate also groups by **guest capacity** when at least eight matching training listings are available. It falls back to the baseline on sparse groups. Evaluation uses a citywide training median for unseen neighborhood and room-type groups.

The pipeline assigns hosts deterministically to training or testing, keeping every listing from a host on the same side. On **4,085 held-out listings**, mean absolute error was **$131.15/night** for the baseline and **$127.22/night** for the capacity-aware candidate. That is a **$3.93/night** improvement on this test split. The app uses the capacity-based median when the candidate beats the baseline and the selected group has enough comparables.

### How to interpret it

- The estimate and comparisons describe advertised rates in the dataset. The model's remaining error is substantial, so inspect the comparable count, range, and actual listings.
- The middle 50% is the observed interquartile range of prices. It is a description of the available comparables.
- Earnings in the Pricing view are an illustrative gross scenario based on assumed occupancy. Actual revenue, fees, conversion, and the rate that maximizes bookings require transaction or booking data.
- Listing coordinates are approximate. Current prices and availability should be checked on Airbnb. Some building heights use a default estimate when the source lacks a height.

## Project structure

| Path | Responsibility |
| --- | --- |
| `prepare.py` | Snapshot download, validation, holdout evaluation, and browser exports |
| `history.py` | Historical aggregates from validated snapshots |
| `buildings.py` | Optional export of the original NYC Open Data Midtown footprint sample |
| `dist/index.html` | Static app shell and navigation |
| `dist/app.js` | Routes, dashboard charts, comparison, estimator, and project overview |
| `dist/map.js`, `dist/building-scene.js` | Map layers, vector building tiles, listing pins, and camera controls |
| `dist/controls.js`, `dist/motion.js` | Dropdowns, keyboard controls, and animation |
| `dist/market.json`, `dist/history.json`, `dist/neighborhoods.json` | Prepared browser datasets |

## Vercel deployment

Vercel serves the static files from `dist/` using `vercel.json`. From a linked checkout, run `npx vercel deploy --prod` to publish an update. The app uses bundled datasets and requires no production environment variables.

## Data sources and credits

- Listing snapshots and neighborhood boundaries. [Inside Airbnb](https://insideairbnb.com/get-the-data/)
- Street basemap. [USGS National Map](https://www.usgs.gov/the-national-map-data-delivery)
- Building tiles. [OpenFreeMap](https://openfreemap.org/) · [OpenMapTiles](https://openmaptiles.org/) · [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)
- Original Midtown reference export. [NYC Open Data building footprints](https://data.cityofnewyork.us/d/5zhs-2jue)
- WebGL rendering. [deck.gl](https://deck.gl/)

Built by **Gurupadayya Odeyar**. [GitHub](https://github.com/GURUPADAYYAODEYAR) · [LinkedIn](https://www.linkedin.com/in/gurupadayya-odeyar-461732404/)
