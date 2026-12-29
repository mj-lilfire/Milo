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
| `--lat`, `--lon` | required | requested summit position |
| `--half-width-km` | 16 | half the side of the square patch |
| `--cols`, `--rows` | 1024 | grid size of the `.bin` |
| `--out-dir` | required | normally `terrain` |
| `--cache` | required | tile directory; missing tiles are downloaded from the AWS Open Data bucket |
| `--unreal-size` | 1009 | Landscape heightmap size (127, 253, 505, 1009, 2017, 4033, 8129) |
| `--true-elev-m` | none | surveyed summit height, recorded so the DEM error is explicit |

Outputs:

- `<id>.json` + `<id>.bin`: the shared terrain contract. The origin is the highest
  DEM cell within 1.5 km of the requested position; the offset is in `summit`.
  Samples are node-registered: col 0 is exactly `x0Km`, the last col exactly `x1Km`
  (same for rows, row 0 = `y1Km`), so with an even grid size the summit falls between
  the four centre samples.
- `unreal/<id>_<N>.r16` + `unreal/<id>_unreal.json`: raw 16-bit little-endian
  heightmap and the Landscape X/Y/Z scale and Z location for true scale.

Notes:

- The committed Everest heightmap is 1009x1009 because a 2017x2017 file is 8.1 MB.
  Run with `--unreal-size 2017` (or larger) locally for Unreal; the source is ~30 m
  data, so larger sizes only interpolate.
- The Unreal scale convention (16-bit range = 512 m at Z scale 100) is unverified
  against Epic's documentation; check one known elevation after import.
- DEM summit values are well below surveyed heights (Everest: 8,738 m vs 8,849 m).
  Treat every elevation as an estimate.
- Attribution is required when distributing; the string is in each output JSON,
  flagged where its wording is unverified.
