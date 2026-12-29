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
- `index.json`: `{ "peaks": { "<id>": { "file", "cols", "rows", "halfWidthKm" } } }`,
  updated by every build, so the app can ask which peaks have terrain and how big each
  tile is instead of hardcoding it.

Tile sizes: every peak is 32 km square at 1024 x 1024 except Everest, which `--peaks`
builds at 36 km and 1152 x 1152 (`TILE_OVERRIDES` in the tool; `everest.bin` is 2.65 MB).
The north-side base camp is about 17 km north of the summit, outside a 32 km tile; at
36 km both Everest routes fit with about 1 km to spare, at the same 31.3 m spacing.
The Everest Unreal heightmap covers the same 36 km at 1009 samples (35.7 m per sample).
Lhotse has its own 32 km tile.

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
