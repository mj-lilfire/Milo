# Terrain build

`tools/build_terrain.py` builds terrain from Copernicus DEM GLO-30, for one peak or for
every peak in `data/peaks.json` (needs numpy, scipy, tifffile, imagecodecs).

```
# all 14 peaks, positions and heights from peaks.json (how terrain/ was built)
python3 tools/build_terrain.py --peaks data/peaks.json --out-dir terrain --cache /path/to/dem-cache

# one peak by hand
python3 tools/build_terrain.py --id k2 --lat 35.8825 --lon 76.5133 \
    --out-dir terrain --cache /path/to/dem-cache --true-elev-m 8611
```

Rebuild after any change to a peak's `lat`/`lon` in `data/peaks.json`: the terrain origin
must equal the peaks.json position.

| Argument | Default | Meaning |
|---|---|---|
| `--peaks` | none | path to `data/peaks.json`; builds every peak in it (or only `--id`), taking position and height from the file |
| `--id` | required without `--peaks` | peak id from `data/peaks.json` |
| `--lat`, `--lon` | required without `--peaks` | summit position exactly as in `data/peaks.json`; written unchanged as `lat0`/`lon0` |
| `--half-width-km` | 16 | half the side of the square patch |
| `--cols`, `--rows` | 1024 | grid size of the `.bin` (2 MB at 1024) |
| `--out-dir` | required | normally `terrain` |
| `--cache` | required | tile directory; missing tiles are downloaded from the AWS Open Data bucket |
| `--unreal-size` | 1009 | Landscape heightmap size (127, 253, 505, 1009, 2017, 4033, 8129) |
| `--true-elev-m` | none | surveyed summit height, recorded so the DEM error is explicit |

Outputs:

- `<id>.json` + `<id>.bin`: the shared terrain contract. The origin (`lat0`, `lon0`)
  is the requested position, so it equals the `data/peaks.json` entry and every module
  that projects with the peaks.json position lines up with the grid. The highest DEM cell
  within 1.5 km is only reported, in `summit` (`demMax*`); on Everest it is about 100 m
  from the origin and is a DEM artefact, not the summit.
  Samples are node-registered: col 0 is exactly `x0Km`, the last col exactly `x1Km`
  (same for rows, row 0 = `y1Km`), so with an even grid size the origin falls between
  the four centre samples.
- `unreal/<id>_<N>.r16` + `unreal/<id>_unreal.json`: raw 16-bit little-endian
  heightmap and the Landscape X/Y/Z scale and Z location for true scale.
- `index.json`: `{ "peaks": { "<id>": { "file", "cols", "rows", "halfWidthKm" } } }`
  (plus `fallback` for a peak on a finer file, see below), updated by every build, so the app can ask which peaks have terrain and how big each
  tile is instead of hardcoding it.

Tile sizes (GLO-30 files): every peak is 32 km square at 1024 x 1024 except Everest, which `--peaks`
builds at 36 km and 1152 x 1152 (`TILE_OVERRIDES` in the tool; `everest.bin` is 2.65 MB).
The north-side base camp is about 17 km north of the summit, outside a 32 km tile; at
36 km both Everest routes fit with about 1 km to spare, at the same 31.3 m spacing.
The Everest Unreal heightmap covers the same 36 km at 1009 samples (35.7 m per sample).
Lhotse has its own 32 km tile.

## Finer terrain: the `terrain/hma/` files (generator 2.0, eleven peaks)

Eleven peaks are on a finer grid: Everest, Lhotse, Cho Oyu, Shishapangma, Makalu, K2, Broad
Peak, Gasherbrum II, Gasherbrum I, Nanga Parbat and Manaslu. Three stay on GLO-30:

- **Kangchenjunga**: a finer file exists, but only 47.1% of its nodes are measured 8 m data
  (`hmaCoverageFraction` 0.4706) and its summit is filled. Not switched.
- **Annapurna I**: a finer file exists, but only 37.0% of its nodes are measured (0.3703). Not
  switched.
- **Dhaulagiri**: there is no finer file.

The two unused files (`hma/kangchenjunga.*`, `hma/annapurna-i.*`) pass the same checks as the
others (table below); they are left out for coverage alone, and the app never requests them.

What a finer file is:

- `terrain/hma/<id>.json` + `<id>.bin`: the same square and centre as `terrain/<id>.*`, same
  contract (little-endian Uint16, row 0 north, value = round(elevation x 4), node registration).
  Everest: 2305 x 2305 nodes over 36 km. The other ten: 2049 x 2049 over 32 km. Both come to
  15.625 m a node; the app works the spacing out from each file's extent and node count and
  never assumes it.
- `terrain/hma/<id>.fill.bin`: the per-node fill mask named in the JSON (`fillMask.file`). One
  byte a node, row 0 north, same cols and rows. 0 measured 8 m height; 1 filled from GLO-30,
  not shifted; 2 an 8 m reading rejected as a blunder, replaced by GLO-30; 3 a needle tower
  removed; 4 GLO-30 fill shifted to meet the 8 m data at the edge of the gap (feathered).
- Source: NASA High Mountain Asia 8 m DEM mosaic (HMA_DEM8m_MOS v1), averaged down to the grid.
  The 8 m heights are ellipsoidal; each tile was moved onto the GLO-30 vertical reference by ONE
  measured constant (`verticalOffsetAppliedM`), not by a geoid model. `verticalOffsetBySquare`
  repeats that measurement in each quarter-width square of the tile and gives the spread.
- **Who generates them:** `summit8000/unreal/Tools/hma_web_export.py`, run on the owner's PC.
  It needs a NASA Earthdata login, and it reads `terrain/<id>.bin` for the fill, so
  `build_terrain.py` has to have built the GLO-30 tile first. This tool (`build_terrain.py`)
  does not make the `hma/` files and nothing in the web session can.
- `terrain/index.json` points each switched peak at `hma/<id>.json` and keeps the GLO-30 file as
  `fallback`, for example `{ "file": "hma/k2.json", "cols": 2049, "rows": 2049, "halfWidthKm":
  16.0, "fallback": { "file": "k2.json", "cols": 1024, "rows": 1024 } }`. `build_terrain.py`
  keeps such an entry when it rebuilds the GLO-30 tile (it only refreshes `fallback`). An index
  file name may be a plain name or one folder of letters, digits and underscores plus a name; a
  mask name must be a plain `.bin` name beside its JSON. The app refuses anything else
  (`app/terrainLoader.js`).
- Keep every `terrain/<id>.json` and `<id>.bin`: they are the fallback, and the app reads the
  30 m `<id>.json` (not its `.bin`) with the finer file for the allowance on filled terrain.

### Verification before switching (`tools/verify_hma.py`)

`python3 tools/verify_hma.py [--json out.json] [id ...]` reads the files and changes nothing.
A peak is switched only if every check passes: byte sizes; cols and rows; extent and origin
equal to `terrain/<id>.json` and to `data/peaks.json`; registration against the 30 m grid (slope
correlated against the 30 m data resampled to the finer nodes, measured nodes only, shifts of
up to 6 nodes tried, parabola through the peak; the shift must be under one node, 15.6 m; the
method is good to a few metres, not better); no zero cell and none outside 300 to 8,900 m;
lowest and highest value equal to the JSON; no cell more than 700 m from the 30 m model; mask
counts, `gapFilledCells`, `hmaCoverageFraction` and the share-grid counts equal to what the mask
holds; the seam step figures equal to the JSON (to 0.36 m: the JSON's were taken before the
grid was rounded to quarter metres). Run on 2026-12-30:

| Peak | Bytes .bin / mask | Nodes a side | Extent = 30 m file | Shift E, N (total) m | Lowest / highest m | Zero or absurd cells | Highest node in the tile | High point by the `demSummit` rule | Mask counts = JSON | Measured | Vertical spread m | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| everest | 10,626,050 / 5,313,025 | 2305 | yes | +6.7, -3.4 (7.5) | 3,203.8 / 8,839.5 | 0 | 8,839.5 m at 0.04 km | 8,839.50 m at 35 m, measured | yes | 98.7% | 12.56 | pass, switched |
| lhotse | 8,396,802 / 4,198,401 | 2049 | yes | +6.6, -3.5 (7.5) | 3,628.5 / 8,839.0 | 0 | 8,839.0 m at 3.03 km | 8,499.75 m at 66 m, measured | yes | 98.8% | 12.25 | pass, switched |
| cho-oyu | 8,396,802 / 4,198,401 | 2049 | yes | +5.1, -3.8 (6.3) | 4,526.2 / 8,188.8 | 0 | 8,188.8 m at 0.06 km | 8,188.75 m at 63 m, measured | yes | 96.7% | 2.47 | pass, switched |
| shishapangma | 8,396,802 / 4,198,401 | 2049 | yes | -0.5, -0.8 (0.9) | 4,072.0 / 8,004.0 | 0 | 8,004.0 m at 0.06 km | 8,004.00 m at 56 m, filled (mask 5, put right by hand) | yes | 93.7% | 4.11 | pass; ground replaced and rerun on 2026-12-31 |
| makalu | 8,396,802 / 4,198,401 | 2049 | yes | +8.0, -2.9 (8.5) | 3,089.8 / 8,772.5 | 0 | 8,772.5 m at 19.43 km | 8,464.00 m at 49 m, filled (mask 4) | yes | 89.6% | 25.62 | pass, switched |
| k2 | 8,396,802 / 4,198,401 | 2049 | yes | +1.1, -0.4 (1.1) | 3,971.2 / 8,606.8 | 0 | 8,606.8 m at 0.11 km | 8,606.75 m at 109 m, measured | yes | 84.8% | 12.65 | pass, switched |
| broad-peak | 8,396,802 / 4,198,401 | 2049 | yes | +2.9, -0.9 (3.0) | 4,156.0 / 8,607.2 | 0 | 8,607.2 m at 9.29 km | 7,994.00 m at 154 m, filled (mask 4) | yes | 80.9% | 22.94 | pass, switched |
| gasherbrum-ii | 8,396,802 / 4,198,401 | 2049 | yes | +2.6, -1.2 (2.9) | 4,213.2 / 8,606.0 | 0 | 8,606.0 m at 18.63 km | 8,009.50 m at 99 m, filled (mask 4) | yes | 77.1% | 19.5 | pass, switched |
| gasherbrum-i | 8,396,802 / 4,198,401 | 2049 | yes | +0.3, -2.9 (3.0) | 4,245.8 / 8,039.8 | 0 | 8,039.8 m at 15.82 km | 8,013.50 m at 113 m, filled (mask 4) | yes | 76.6% | 29.25 | pass, switched |
| nanga-parbat | 8,396,802 / 4,198,401 | 2049 | yes | -0.1, +4.9 (4.9) | 1,692.0 / 8,116.2 | 0 | 8,116.2 m at 0.16 km | 8,116.25 m at 157 m, measured | yes | 72.4% | 18.66 | pass, switched |
| manaslu | 8,396,802 / 4,198,401 | 2049 | yes | -2.7, -1.0 (2.9) | 1,129.8 / 8,037.2 | 0 | 8,037.2 m at 0.12 km | 8,037.25 m at 119 m, filled (mask 4) | yes | 71.4% | 7.99 | pass, switched |
| kangchenjunga | 8,396,802 / 4,198,401 | 2049 | yes | -0.4, +0.6 (0.7) | 2,240.2 / 8,568.0 | 0 | 8,568.0 m at 0.10 km | 8,568.00 m at 99 m, filled (mask 4) (highest node within 300 m) | yes | 47.1% | 6.34 | pass, NOT switched (coverage) |
| annapurna-i | 8,396,802 / 4,198,401 | 2049 | yes | +7.1, -3.2 (7.8) | 1,245.2 / 8,094.0 | 0 | 8,094.0 m at 0.07 km | 8,094.00 m at 66 m, measured (highest node within 300 m) | yes | 37.0% | 8.16 | pass, NOT switched (coverage) |

Reading the table:

- The highest node of a tile is often another mountain (Everest on the Lhotse and Makalu tiles,
  K2 on the Broad Peak and Gasherbrum II tiles). The app never uses it as the summit.
- Shift: the five eastern Nepal tiles (Everest, Lhotse, Cho Oyu, Makalu, Annapurna I) all sit
  6 to 9 m east and about 3 m south of the 30 m grid; the Karakoram and the others are within
  5 m. All are under one node, so all pass, but the eastern figure is consistent enough to be a
  real offset between the two products and not noise. **Unverified which product is off.**
  Horizontal error is not part of any allowance in the app.
- Six switched peaks have a high point that is **filled terrain** (mask 4: GLO-30 shifted to
  meet the 8 m data): Shishapangma, Makalu, Broad Peak, Gasherbrum II, Gasherbrum I, Manaslu.
  The summit height note on those peaks says the top is 30 m data, and by how much it was
  shifted (Makalu about +360 m, Manaslu -8 m). Shishapangma is the exception since 2026-12-31: its
  gaps at the top and on the ridge 4.5 km south stood higher than anything measured beside them and
  were put right by hand in the Unreal session (mask 5, 4,283 nodes, none on a camp). Another 1,810
  nodes marked measured and 482 marked 4 beside them moved too, the measured ones by 2 m at most.

### What the app does with a finer file (`core/terrain.js`, `core/hazard.js`)

- **Wording** (grid spacing, source, both credits, the vertical shift and its spread, the fill
  shares, the join figures, the generator's rejection rule) is read from the file's own JSON for
  every peak. The NASA citation (`citation`) and the Copernicus attribution (`attribution`) are
  both shown. Two sentences are recorded measurements tied to the Everest file by id and are
  shown on Everest only (`RECORDED_CHECKS`, `SECTION_SLOPE_CHECKS`); the tests repeat both.
- **The mask rule.** A height, a profile sample, a line-of-sight sample or a hazard cell is
  *measured* only if every node it is worked out from has mask 0. A height is interpolated from
  up to four nodes (one when the point is on a node, two on a grid line). A hazard cell is
  worked out from the nodes within 91 m of it (the 60 m fall search plus one 31 m slope cell).
  Anything else is marked "Filled terrain" and carries the 30 m model's allowance for that
  peak. Unknown mask values count as not measured.
- **If the mask is missing or the wrong size** the finer grid still loads and the older block
  rule is used: every 750 m block of `gapFilledShareGrid` (667 m on the 32 km tiles) that holds
  any filled node is treated as filled. The caption shows "Fill mask not loaded", the notes say
  why, and the result is not cached, so the mask is asked for again the next time the peak is
  opened.
- **Mask against block rule, Everest:** 98.2% of the tile is treated as measured with the mask,
  66.9% under the block rule (762 of 2,304 blocks held a filled node). South Col route line:
  10.59 of 10.59 km measured with the mask, 9.77 km under the block rule. North Col route line:
  22.21 of 22.24 km measured with the mask (39 m is feathered fill), 15.63 km under the block
  rule. All eleven (share of the tile's cells, and km of each route line, treated as measured;
  the block-rule column is what the same file gives when its mask is withheld):

  | Peak | Tile, mask | Tile, block rule | Route line | Line measured, mask | Line measured, block rule |
  |---|---|---|---|---|---|
  | everest | 98.2% | 66.9% | everest-south-col | 10.59 of 10.59 km | 9.77 km |
  | everest | 98.2% | 66.9% | everest-north-col | 22.21 of 22.24 km | 15.63 km |
  | lhotse | 98.3% | 72.4% | lhotse-west-face | 9.22 of 9.22 km | 9.14 km |
  | cho-oyu | 95.4% | 55.1% | cho-oyu-nw-ridge | 6.34 of 6.49 km | 2.10 km |
  | shishapangma | 91.4% | 48.5% | shishapangma-north | 3.63 of 4.00 km | 0.73 km |
  | makalu | 87.1% | 39.1% | makalu-nw-ridge | 10.74 of 11.41 km | 6.04 km |
  | k2 | 80.5% | 14.0% | k2-abruzzi | 4.49 of 6.43 km | 2.32 km |
  | broad-peak | 76.6% | 17.2% | broad-peak-west-face | 3.93 of 4.45 km | 1.20 km |
  | gasherbrum-ii | 72.2% | 13.6% | gasherbrum-ii-sw-ridge | 4.65 of 7.53 km | 0.54 km |
  | gasherbrum-i | 71.8% | 14.3% | gasherbrum-i-japanese-couloir | 6.72 of 8.94 km | 0.04 km |
  | nanga-parbat | 65.9% | 6.6% | nanga-parbat-kinshofer | 6.11 of 6.38 km | 0.41 km |
  | manaslu | 65.3% | 6.2% | manaslu-ne-face | 3.79 of 5.83 km | 0.00 km |
- **Elevation allowance on measured terrain.** The HMA JSON has no `demError`, so the same
  one-point rule as the 30 m files is applied to the grid by the app (grid at the summit position
  minus the listed height, and the highest node within 1.5 km minus the listed height; the
  larger, rounded up). That one point says nothing about the grid away from the summit, so the
  allowance has two floors: the file's vertical spread between squares
  (`verticalOffsetBySquare.spreadM`), and the **model disagreement**: the 95th percentile of
  |finer - 30 m| over the measured nodes within 5 km of the listed summit. That sample is the ground
  the routes are on; over the whole tile, valleys included, the figure is smaller, on
  Everest about half (also recorded, `tileP95M`). The largest of the three is used and the notes
  say which. `tools/terrain_disagreement.mjs` measures the disagreement (also by slope
  class of the 30 m model) and `--write` records it in `data/peaks.json` as `terrainCheck`; run it
  again whenever a terrain file changes (`tests/review-fixes.test.js` fails if it is stale). It
  compares two models with each other and is NOT a measured accuracy.
- **Elevation allowance on filled terrain:** the 30 m file's own `demError` figure for that
  peak, never less than the measured-terrain figure.

| Peak | Measured terrain | Basis | Summit check | Disagreement, 95%, within 5 km (under 10 / 10-40 / over 40 degrees) | Same, whole tile | Filled terrain | Vertical spread between squares |
|---|---|---|---|---|---|---|---|
| everest | ±110 m | disagreement | ±19 m | 109.3 m (7.3 / 93.2 / 128) | 53.3 m | ±122 m | 12.56 m |
| lhotse | ±105 m | disagreement | ±81 m | 104.3 m (14 / 87.2 / 122.8) | 55.2 m | ±169 m | 12.25 m |
| cho-oyu | ±83 m | disagreement | ±4 m | 82.8 m (4.6 / 65.5 / 102.4) | 38.2 m | ±153 m | 2.47 m |
| shishapangma | ±60 m | summit check | ±60 m | 58.1 m (6.7 / 30.3 / 95.8) | 31.9 m | ±241 m | 4.11 m |
| makalu | ±87 m | disagreement | ±44 m | 86.3 m (35.5 / 54.3 / 116.6) | 60.2 m | ±440 m | 25.62 m (file warns) |
| k2 | ±80 m | disagreement | ±60 m | 79.1 m (14.2 / 72.1 / 107.2) | 40 m | ±93 m | 12.65 m |
| broad-peak | ±131 m | summit check | ±131 m | 55.4 m (24.1 / 41.3 / 75.9) | 39.7 m | ±132 m | 22.94 m (file warns) |
| gasherbrum-ii | ±83 m | summit check | ±83 m | 45.3 m (22.5 / 32.1 / 66.6) | 35.3 m | ±115 m | 19.5 m (file warns) |
| gasherbrum-i | ±89 m | summit check | ±89 m | 40.6 m (12.4 / 29.3 / 61) | 34.1 m | ±125 m | 29.25 m (file warns) |
| nanga-parbat | ±129 m | summit check | ±129 m | 30.5 m (16.4 / 22 / 37.5) | 27 m | ±129 m | 18.66 m (file warns) |
| manaslu | ±140 m | summit check | ±140 m | 50 m (10.5 / 29.4 / 80.9) | 42.9 m | ±140 m | 7.99 m |

  On ground over 40 degrees the two models differ by more than the allowance at more than 5% of
  points on Everest, Lhotse, K2, Makalu and Cho Oyu (last figure in the brackets); the notes of each
  peak give the figures by slope.
- **Vertical spread warning.** Five files carry `verticalOffsetBySquare.warning` (spread over
  15 m: Gasherbrum I 29.3, Makalu 25.6, Broad Peak 22.9, Gasherbrum II 19.5, Nanga Parbat
  18.7 m). The terrain notes of those peaks show the figure and the warning.
- **Lines of sight.** The summit check never settles a sight line, whether or not every sample on
  it is measured. A result is called blocked or not blocked only when it clears the larger of the
  30 m model's allowance for the peak and the model disagreement above; on every peak today that
  is the 30 m model's figure, or this grid's own where that is larger still (Manaslu, Nanga Parbat).
  The result names the figure it used. Camp 1 to Camp 2 on Everest (25 m under the line) reads
  "Not settled" again.
- **Joins (seams).** A join is a pair of neighbouring nodes, one measured and one not. The file
  gives the step across all joins (`seamFeather.stepAcrossSeamM`: max, 99th percentile, median),
  and the limits text of every finer peak states those figures. The app flags a join as a step
  that slope does not explain when its step differs from the mean of the steps one node further
  out on each side by more than two grid spacings (31 m; `JOIN_STEP_SPACINGS`, a threshold
  chosen for this tool, not a figure from the files). On Everest 6,457 of 51,209 joins are
  flagged. Then, exactly: (1) a hazard sample with a flagged join within 91 m is left out of the
  section's slope range and mean, slope-band share, runout share, fall class, drop and lee
  share; the count left out is shown, and the cell gets no tint; (2) no runout trace is started
  from a slope-band cell whose slope is taken across a flagged join (Everest: 4,112 of 383,984
  such cells); (3) other points with filled nodes in reach keep their figures and are marked.
  Not done: a runout or fall trace that starts on clean ground can still cross a flagged join
  further down, and a join inside the threshold is kept even if it is not real. A section can
  lose every sample (Makalu, French Couloir to summit: 26 of 26); it then shows no figures and
  says why.
- **Hazard classes** (slope band, runout, fall consequence, lee) are computed on the grid averaged
  to 31.25 m cells, so slope is taken over the same 30-60 m baseline as on the GLO-30 peaks.
  Only the baseline is matched; classes are not directly comparable with the GLO-30 peaks.
  Profiles, lines of sight and heights use the 15.6 m grid.
- **Loading and cost.** Only the chosen peak's files are requested: its JSON, its `.bin`
  (8.4 MB; Everest 10.6 MB), its mask (4.2 MB; Everest 5.3 MB) and the small 30 m JSON. The mask
  is asked for as soon as the JSON has been read, while the grid is still downloading, and is
  fetched once. The loader refuses a `.bin` whose lowest and highest values do not match its
  JSON. 3D drawing: mesh step 4 for both sizes (524,288 triangles for 2,049 nodes, 663,552 for
  2,305, the 1,152-node figure), normal texture capped at 2,048. Runout runs on the averaged
  grid (1,025 or 1,153 cells a side).
- `data/peaks.json` `demSummit` for each switched peak is the finer grid's highest local
  maximum within 300 m of the stored position; the GLO-30 figure is kept under
  `demSummit.glo30`, and `demSummit.fill` is a sentence shown in the summit note where that
  high point is filled terrain.

### Correction needed in `unreal/BRIDGE.md` (not edited here: the file is off limits)

Line 430 says "hazard cells are computed on the web tool's 30 m grid and are not re-derived
from the finer terrain." It should read: **"hazard cells for a peak on a finer terrain file are
computed on that finer grid averaged to about 31 m cells (on the 30 m grid for the three peaks
still on GLO-30), and are not re-derived by the viewer."** Line 426 also still describes
Everest alone as the finer-terrain case.

### For the Unreal session: what the web tool sends about routes and markers

Answers section 7 of `unreal/EMBED.md`. All fields are additive, the protocol version stays 1, and
`app/bridge.js` passes them.

| Message | Field | Meaning |
|---|---|---|
| `route.waypoints[]` | `placed` (boolean) | Always true today: only waypoints whose position is sourced or derived **and** that stand on the web tool's terrain (within 150 m of the listed height, or the main summit; see below) are in this list. It does not mean verified. |
| | `placement` | `"sourced"` (read from a named map object or page; not surveyed) or `"derived"` (an estimate worked out on a mapped line). Draw anything but `"sourced"` hollow. |
| | `positionVerified` (boolean) | False on a sourced position the independent check would not call verified (for example K2 Camp 1 and Camp 2, one mapper's estimate). Not surveyed either way. |
| | `position` | As before: `"verified"`, `"derived"` or `"unverified"`. `"unverified"` here is a sourced position with `positionVerified` false; the page itself now marks it sourced. Prefer `placement`. |
| `hazardCells.cells[]` | fifth entry, class (optional) | `"avalanche"` #FF7A5C, `"runout"` #FFD166, `"fall"` #FF9CF0 or `"lee"` #B9A8FF: colour is the type of ground. The fourth entry, level, decides the outline: solid from 0.8, dashed from 0.5, dotted below. At most 24,000 cells a message. Sent only while every connected host's `hello` lists `hazardClass`; see below. |
| `hazardCells` | `status` (optional) | `"working"`: no answer yet, `cells` is empty. `"ready"`: `cells` is the answer, and an empty list means that the ground was checked and none of it meets the limits. `"failed"`: the cells could not be worked out, `cells` is empty. |
| | `sections` | How many sections the route has (the stretches between neighbouring waypoints, as in the page's section list). |
| | `notChecked` | One text per section that was not checked, because a camp's position has no source or does not match the ground: `Camp 2 to Camp 3 (position given for Camp 3 does not match the ground)`. At most 120 characters each. |
| | `estimated` | The same for sections checked beside a line with an end whose position has no source. |
| | `straight` | The same for sections checked along a straight line between sourced camps, not the climbed route. |
| | `reason` (optional) | Why, as plain text of at most 200 characters. With `"failed"`, and with `"working"` when a layer or every class is switched off. |
| `route` | `linePlaced` (boolean) | True only when a mapped line is sent. |
| | `basis` | Show it: `Mapped route line, © OpenStreetMap contributors (ODbL)`, `Mapped route line in 2 pieces that are not joined, ...` (Everest North Col), or `No mapped line for this route`. |
| | `polyline` | The longest unbroken piece of the mapped line, or empty. |
| | `lines[]` | One `"mapped"` entry per unbroken piece: **draw each on its own and never join two**. `kind` `"mapped"` (solid) or `"derived"` (dashed: from the mapped line to a waypoint whose position was derived; no route has one today). |
| | `notPlaced[]` | Every other waypoint, with listed altitude and reason and no position on purpose: those off the ground, and those nobody could source (`position has no source`), even where the page draws a dashed ring. |
| `markers.markers[]` | `estimated` (boolean) | True for a dead-reckoned position, and for a sample marker made from a waypoint whose position nobody could source. |
| | `sample` (boolean) | True for the scripted sample team, false for imported fixes. |

- **Hazard cells: ground without colour must never look like "no hazard".** While
  `state.layers.hazards` is true and nothing is drawn, show one of these sentences. The page shows
  the same ones (`HAZARD_SAY` in `app/views/hazards-logic.js`); change both or neither.

  | What came | Sentence |
  |---|---|
  | `"failed"`; or no `status` and no cells; or cells that the viewer could not read or draw | "Hazard areas could not be shown. This does not mean there is no hazard." |
  | `"ready"` with no cells | "No ground here meets the slope limits. This does not mean there is no hazard." |
  | `"working"`, or nothing yet | "Hazard areas are not shown yet." |

  When the layer is switched off the page sends `state.layers.hazards: false` first and then an empty
  set with `"working"` and the reason `the Hazards layer is switched off`. Say nothing then: the
  layer is off. It is not `"failed"`, because nothing went wrong, and not `"ready"`, because nothing
  was checked; if the layer is switched on before the next set arrives, "not shown yet" is true.
  `"working"` is sent again when the layer goes on or the route changes, before anything is loaded.
- **Four-entry cells for older viewers.** A viewer that drops cells with a fifth entry does not list
  `hazardClass` in the `capabilities` of its `hello`. While one is connected every cell goes out as
  `[x, y, alt, level]`. A message reaches all hosts, so with an old and a new one together both get
  four entries; when the old one has gone (silent for 16 s) the set is sent again with its classes.
  A viewer that never says `hello` counts as old. The set kept for a host that joins later is
  written in the form that suits the hosts present at that moment.
- **Sections that were not checked.** All four fields above go out with every `hazardCells` message, empty
  lists included. With `"working"` and `"failed"` every section is in `notChecked`, because none has been checked
  then. In the bridge a list of more than 100 entries, or that is no list, is left out (not known); an entry that is
  not text is kept as `a section with no name`, so the count stays true; `sections` is left out when it is smaller than
  the number of names. The count line is the viewer's (`UncheckedNote` in `S8KEmbedHazards.h`) and the page's
  (`countLine` in `core/coverage.js`): change both or neither. Over all 15 routes: 30 of 82 sections not checked, 18 on an
  estimated line, 1 on a straight line, 33 on a mapped line.
- **Who shows the hazard warning.** A viewer that writes "Hazard areas from slope shape only. Not an
  avalanche forecast." and the colour line on its own screen whenever the layer is on lists
  `hazardNotes` in its `hello`. In the overlay the page then leaves out its copy. It keeps it while no
  host is connected, while a host is not `ready`, and when any host present does not list it, so for a
  moment the warning may stand twice. A host that falls silent is noticed after about 16 s.
  `hazardNotes` also means that the viewer draws the cells the Hazards tab sends while the Hazards layer
  is off; for any other viewer the tab says that they are not drawn.
- **Room for the viewer's notes.** In the overlay 140 px above the `notes` corner of `glassRects` stay
  clear (the corner itself is 24 px from the edges).
- **No confirmation exists in the protocol.** The page cannot know that cells were drawn. If a
  viewer cannot use them, it sends one `error` with the code `hazard-cells` for the set it refused or
  read only in part (`hazardCells` in the code or message counts too). The page then shows the failed
  sentence until the next set is sent.
- **No straight links between camps are sent.** Only the Plan view draws them, dashed and
  labelled. Please do not join camps with a line in the viewer.
- **Summits.** The main summit with a cited position is always sent, even where the terrain model
  is more than 150 m low there: Makalu (8,243 m against 8,485 m; `placed` true,
  `positionVerified` false) and Annapurna I (7,894 m against 8,091 m). Fore-summits keep the
  150 m rule.
- **Makalu has two high places on the web grid.** The mapped summit is 0.19 km north of the stored
  peak position and reads 8,243 m; the grid's high point, about 8,464 m, is 156 m from it, beside
  the stored position, on filled ground. Which one is the true summit is not settled.
- Without terrain the page sends only verified waypoints and the mapped line, with
  `placementChecked` false.

**Exact text for `unreal/BRIDGE.md`.** Replace the last two sentences of the paragraph under the
`route` example ("Waypoint positions in the route data are approximate and flagged unverified. The
numbers in this example are illustrative.") with:

> `waypoints` holds only waypoints whose position is sourced or derived and that stand on the web
> tool's terrain, each with `placed: true`, `placement` (`"sourced"`: read from a named map object or
> page, not surveyed; `"derived"`: an estimate worked out on a mapped line), `positionVerified` and
> `position`. Every other waypoint is in `notPlaced` with `id`, `name`, `kind`, `altM` and `reason`
> and no position; do not draw it at a guessed place. `lines` holds the mapped route line as one
> `{ "kind": "mapped", "points": [...] }` per unbroken piece. Draw each piece on its own and never
> join two pieces, or two waypoints, with a line. `polyline` repeats the longest piece for a viewer
> that reads only that field. `linePlaced` is false and both are empty when no line is mapped.
> `basis` is the line's description and credit; show it. The numbers in this example are illustrative.

Replace "`estimated: true` means the position is interpolated or extrapolated, not a received fix."
with:

> `estimated: true` means the position is interpolated or extrapolated, not a received fix, or that
> it is a sample position made from a waypoint whose own position nobody could source.

In the table "When each is sent", replace the content cell of `route` ("the route's waypoints joined
by straight legs; altitudes are the route data's typical figures") with:

> the mapped route line in unbroken pieces where one is mapped, the placed waypoints, and the list of
> waypoints left out; no straight legs. Waypoint altitudes are the route data's typical figures

and in the `markers` row replace "`estimated` is true for a dead-reckoned position and false for one
drawn at a reported fix" with:

> `estimated` is true for a dead-reckoned position and for a sample position resting on an unsourced
> waypoint, and false for one drawn at a reported fix

### What the exporter could still add (`unreal/Tools/hma_web_export.py`, PC session)

Done in 2.0: the per-node mask, the feathered join, share-grid counts, the square-by-square
vertical check, UTF-8 for the attribution. Still wanted:

1. An independent vertical check per tile (ICESat-2 or surveyed points), so the allowance on
   measured terrain stops resting on one summit comparison.
2. A geoid model in place of the single constant where the spread is over 15 m (five tiles).
3. The horizontal offset against GLO-30, measured by the exporter and written to the JSON.
4. A Dhaulagiri file, and a decision on Kangchenjunga and Annapurna I if better coverage exists.

Summit positions and the DEM (`lat`, `lon`, `summit`, `coordsVerified`, `coordsBasis`, `demSummit`
in `data/peaks.json`), as resolved on 2026-12-30:

- `lat` and `lon` are the centre of the terrain tile and the zero point of the local frame, here and
  in Unreal. They are not the summit and are not moved: moving them means rebuilding every tile.
- `summit` is where the summit is drawn. It comes from `data/summit-sources.json` (OpenStreetMap and
  Wikipedia) through `tools/build_summits.mjs`, never from the terrain. To move a marker, change its
  one `marker` line there and run the tool.
- `coordsVerified` is true only where OpenStreetMap and Wikipedia's list of highest mountains agree
  within 60 m, the marker stands there, and the terrain does not speak against it (its highest ground
  within 300 m is at most 100 m away): K2, Kangchenjunga, Manaslu, Annapurna I, Gasherbrum II.
  `coordsBasis` gives every figure, the distances and what the live terrain reads at each point.
- "The stored position" below means `lat` and `lon`. Some peaks have two candidate high points in
  the 30 m model and carry a `coordsFlag`.
- `previousCoords` keeps the value a supported research correction replaced.
- `demSummit` is the highest local maximum within 300 m of the stored position (else
  the highest within 1.5 km): its height and its distance from the stored position.
  `demHighestWithin1500M` appears where a higher cell lies further away (Broad Peak:
  8,051 m, 1.1 km north; Annapurna I; Shishapangma). GLO-30 reads sharp summits
  100 to 250 m low, so none of this fixes a summit position; it only shows where the
  listed and terrain data disagree.

Notes:

- The committed heightmaps are 1009x1009 (31.7 m per sample; Everest 35.7 m) because a
  2017x2017 file is 8.1 MB. For Unreal, run with `--unreal-size 2017` (or larger) on the machine
  that has the engine; the source is ~30 m data, so larger sizes only interpolate.
- `<id>_unreal.json` is valid only for the heightmap it names (`heightmap`,
  `heightmapBytes`, `validOnlyFor`). X/Y scale, Z scale and Z location all change with
  `--unreal-size`, so always import a heightmap with the JSON written by the same run;
  never reuse the committed 1009 JSON with a larger heightmap.
- The Unreal Z-scale convention (16-bit range = 512 m at Z scale 100, zero at mid-level)
  and the list of Landscape sizes were checked against Epic's Landscape Technical Guide
  (UE 5.9 docs, 2026-12-29): `zScaleConventionVerified` is true. Axis orientation is not
  documented by Epic (`axesVerified` false), and nothing has been imported: check one
  known elevation and north after import.
- DEM values are well below surveyed heights on steep ground (Everest: 8,727 m at the
  summit position and 8,738 m at the DEM maximum, vs 8,849 m surveyed; Makalu reads
  8,046 m at the summit position vs 8,485 m). `demError` records
  this; `core/terrain.js` turns it into `terrain.elevUncertainty` and `elevRangeAt`.
  Treat every elevation as an estimate.
- Attribution is required when distributing; the string is in each output JSON,
  flagged where its wording is unverified.
