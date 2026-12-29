# Terrain build

`tools/build_terrain.py` builds one peak's terrain from Copernicus DEM GLO-30
(needs numpy, scipy, tifffile, imagecodecs).

```
python3 tools/build_terrain.py --id everest --lat 27.9881 --lon 86.9250 \
    --out-dir terrain --cache /path/to/dem-cache --true-elev-m 8849
```

| Argument | Default | Meaning |
|---|---|---|
| `--id` | required | peak id from `data/peaks.json` |
| `--lat`, `--lon` | required | summit position exactly as in `data/peaks.json`; written unchanged as `lat0`/`lon0` |
| `--half-width-km` | 16 | half the side of the square patch |
| `--cols`, `--rows` | 1024 | grid size of the `.bin` |
| `--out-dir` | required | normally `terrain` |
| `--cache` | required | tile directory; missing tiles are downloaded from the AWS Open Data bucket |
| `--unreal-size` | 1009 | Landscape heightmap size (127, 253, 505, 1009, 2017, 4033, 8129) |
| `--true-elev-m` | none | surveyed summit height, recorded so the DEM error is explicit |

Outputs:

- `<id>.json` + `<id>.bin`: the shared terrain contract. The origin (`lat0`, `lon0`)
  is the requested position, so it equals the `data/peaks.json` entry and every module
  that projects with the peaks.json position lines up with the grid. The highest DEM cell
  within 1.5 km is only reported, in `summit` (`demMax*`); on Everest it is about 130 m
  from the origin and is a DEM artefact, not the summit.
  Samples are node-registered: col 0 is exactly `x0Km`, the last col exactly `x1Km`
  (same for rows, row 0 = `y1Km`), so with an even grid size the origin falls between
  the four centre samples.
- `unreal/<id>_<N>.r16` + `unreal/<id>_unreal.json`: raw 16-bit little-endian
  heightmap and the Landscape X/Y/Z scale and Z location for true scale.

Notes:

- The committed Everest heightmap is 1009x1009 (31.7 m per sample) because a 2017x2017
  file is 8.1 MB. For Unreal, run with `--unreal-size 2017` (or larger) on the machine
  that has the engine; the source is ~30 m data, so larger sizes only interpolate.
- `<id>_unreal.json` is valid only for the heightmap it names (`heightmap`,
  `heightmapBytes`, `validOnlyFor`). X/Y scale, Z scale and Z location all change with
  `--unreal-size`, so always import a heightmap with the JSON written by the same run;
  never reuse the committed 1009 JSON with a larger heightmap.
- The Unreal scale convention (16-bit range = 512 m at Z scale 100) is unverified
  against Epic's documentation; check one known elevation after import.
- DEM values are well below surveyed heights on steep ground (Everest: 8,718 m at the
  summit position and 8,738 m at the DEM maximum, vs 8,849 m surveyed). `demError` records
  this; `core/terrain.js` turns it into `terrain.elevUncertainty` and `elevRangeAt`.
  Treat every elevation as an estimate.
- Attribution is required when distributing; the string is in each output JSON,
  flagged where its wording is unverified.
