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

Tile sizes: every peak is 32 km square at 1024 x 1024 except Everest, which `--peaks`
builds at 36 km and 1152 x 1152 (`TILE_OVERRIDES` in the tool; `everest.bin` is 2.65 MB).
The north-side base camp is about 17 km north of the summit, outside a 32 km tile; at
36 km both Everest routes fit with about 1 km to spare, at the same 31.3 m spacing.
The Everest Unreal heightmap covers the same 36 km at 1009 samples (35.7 m per sample).
Lhotse has its own 32 km tile.

## Finer terrain: the `terrain/hma/` files (Everest trial)

Everest is on a finer grid, as a trial; the other 13 peaks stay on GLO-30.

- `terrain/hma/everest.json` + `everest.bin`: 2305 x 2305 nodes over the same 36 km square and
  centre as `terrain/everest.*` (15.625 m spacing), same contract (little-endian Uint16, row 0
  north, value = round(elevation x 4), node registration).
- Source: NASA High Mountain Asia 8 m DEM mosaic (HMA_DEM8m_MOS v1), averaged down to the grid.
  The 8 m heights are ellipsoidal; they were moved onto the GLO-30 vertical reference by ONE
  measured constant (+25.35 m, `verticalOffsetAppliedM`), not by a geoid model.
- Where the 8 m data has gaps or was rejected (1.67% of nodes, mostly the steep walls south and
  south-east of the summit) the node is taken from GLO-30. `gapFilledShareGrid` is a 48 x 48 map
  (row 0 north, blocks of about 750 m) of the GLO-30 share in each block.
- **Who generates them:** `summit8000/unreal/Tools/hma_web_export.py`, run on the owner's PC.
  It needs a NASA Earthdata login to download the 8 m tile, and it reads `terrain/everest.bin`
  for the fill, so `build_terrain.py` has to have built the GLO-30 Everest tile first. This
  tool (`build_terrain.py`) does not make the `hma/` files and nothing in the web session can.
- `terrain/index.json` points Everest at `hma/everest.json` and keeps the GLO-30 file as
  `fallback`: `{ "file": "hma/everest.json", "cols": 2305, "rows": 2305, "halfWidthKm": 18.0,
  "fallback": { "file": "everest.json", "cols": 1152, "rows": 1152 } }`. If the finer file
  cannot be loaded the app uses the fallback and says so on the page. `build_terrain.py` keeps
  such an entry when it rebuilds the GLO-30 tile (it only refreshes `fallback`). An index file
  name may be a plain name or one folder of letters, digits and underscores plus a name; the
  app refuses anything else (`app/terrainLoader.js`).
- Keep `terrain/everest.json` and `everest.bin`: they are the fallback, and the app reads
  `everest.json` (not the `.bin`) with the finer file for the allowance in gap-filled blocks.

What the app does with a finer file (`core/terrain.js`, `core/hazard.js`):

- Wording (grid spacing, source, both credits, the vertical shift, the gap-fill share) is read
  from the file's own JSON. The NASA citation (`citation`) and the Copernicus attribution
  (`attribution`) are both shown.
- Elevation allowance: the HMA JSON has no `demError`, so the same one-point rule is applied
  to the grid by the app (grid at the summit position minus the listed height, and the highest
  node within 1.5 km minus the listed height; the larger, rounded up). Result for Everest:
  -18.4 m and -9.4 m, so +/-19 m, against +/-122 m for GLO-30. This is NOT a measured accuracy
  of the HMA grid: it is one point, on data shifted by a constant. In every block of the gap map
  that holds ANY filled node (share above zero: 752 of 2,304 blocks, about a third of the tile),
  and within one cell of such a block, the GLO-30 figure (+/-122 m) is used instead and the
  point, section or sight line is marked "Filled terrain". Reason: the file gives a share per
  block, not which nodes are filled; filled patches meet the HMA data at steps of tens of
  metres up to about 264 m between neighbouring nodes, and about one filled node in six lies in
  a block under 5%. `GAP_SHARE_NOTABLE` (5%) is now descriptive only.
- Lines of sight on a finer file are called blocked or not blocked only when the margin
  exceeds the GLO-30 allowance (+/-122 m), not the one-point +/-19 m (`losAllowance` in
  `core/terrain.js`). A cautious default for the trial; the owner decides whether to relax it
  once the HMA grid has an independent check.
- Hazard classes (slope band, runout, fall consequence, lee) are computed on the grid averaged
  to 31.25 m cells, so slope is taken over the same 30-60 m baseline as on the GLO-30 peaks.
  Only the baseline is matched: five summit-ridge sections on the two Everest routes read 8 to
  14 degrees steeper than on GLO-30 (table in `tests/terrain-hma.test.js`), so classes are not
  directly comparable with the GLO-30 peaks. Profiles, lines of sight and heights use the
  15.6 m grid.
- The loader refuses a `.bin` whose lowest and highest values do not match `minElevM` and
  `maxElevM` in its JSON, and does not keep a fallback result: the finer file is tried again
  the next time the peak is opened.
- 3D drawing: the mesh step grows with the grid (step 4 for 2305 nodes) so the triangle count
  stays at the 1152-node figure, and the normal texture is capped at 2048 a side.
- `data/peaks.json` `demSummit` for Everest is the finer grid's high point (8,839 m, 35 m from
  the listed position); the GLO-30 figure is kept under `demSummit.glo30`.

Known defect in the trial file: `attribution` in `terrain/hma/everest.json` has the copyright
sign mis-encoded ("Â©"): the exporter reads `terrain/everest.json` with the PC's default
text encoding, not UTF-8. The app repairs it for display; the exporter should open that file
with `encoding="utf-8"` the next time it is run.

What the exporter (`unreal/Tools/hma_web_export.py`, PC session) should change next time it
is run, so the app can drop the block-wide caution above:

1. Write a per-node fill mask beside the grid, for example `hma/everest.fill.bin`: one byte a
   node, row 0 north, same cols and rows, 1 where the node was filled from GLO-30 or rejected
   as a blunder, 0 otherwise; name it in the JSON (`"fillMask": "everest.fill.bin"`). With it
   the app can apply +/-122 m and the mark only on and beside filled nodes, and leave seam
   nodes out of slope, fall and runout figures.
2. Or feather the join: blend GLO-30 into HMA over several nodes around each filled patch
   (and say so in the JSON), so no artificial cliff or pit is left. The mask is still wanted.
3. Write `gapFilledShareGrid` as counts, or shares to at least 4 decimals: at 3 decimals a
   block with a single filled node reads 0.000.
4. Record more than one vertical check: the constant leaves a regional bias (the review
   measured -4.3 m to +9.1 m between 9 km squares), and the +/-19 m rests on the summit alone.
5. Open `terrain/everest.json` with `encoding="utf-8"` (see the defect below).

Summit positions and the DEM (`coordsVerified`, `coordsBasis`, `demSummit` in
`data/peaks.json`), as resolved on 2026-12-29:

- `coordsVerified` is true only where the checked research set it (Broad Peak, Nanga
  Parbat, Annapurna I). A value read on one page is recorded in `coordsBasis` and stays
  unverified (Everest, K2, Kangchenjunga, Lhotse, Makalu). The terrain model never sets it.
- No position is moved to a DEM high point. Cho Oyu and Manaslu have a single clear
  high point within 1.5 km (309 m and 136 m from the stored position); it is recorded
  in `demSummit` with its own `lat`/`lon`, and the tiles are built on the stored position.
  Dhaulagiri, Gasherbrum I, Gasherbrum II and Shishapangma have two candidate high
  points and carry a `coordsFlag`.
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
