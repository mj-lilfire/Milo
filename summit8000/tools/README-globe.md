# The opening globe: data and how to change it

## Add a mountain

Add one row to `data/mountains.json`:

```
{ "id": "ama-dablam", "name": "...", "heightM": 0, "heightSource": "where the height was read", "lat": 0, "lon": 0, "countries": ["..."], "range": "...", "collection": "..." }
```

No code changes. It shows as "Planned" until its files exist. When a mountain is added to
`data/peaks.json` under the same id, name, height, position, countries and range are taken from
there and the row needs only `id`, `collection` and `heightSource`.

After any change to `data/peaks.json` or `data/routes/`, run `node tools/build_readiness.mjs`. A test fails when
`data/readiness.json` is out of date.

## Pictures (data/globe/, made by tools/build_globe.py)

```
python3 -I tools/build_globe.py --cache /an/empty/folder
```

It downloads about 260 MB once and takes about a minute. It needs numpy, scipy, Pillow and tifffile.

| File | Source | Licence | What was done |
|---|---|---|---|
| `world-land.webp` | Natural Earth 1:50m land, `ne_50m_land.geojson`, github.com/nvkelso/natural-earth-vector | Public domain | Drawn at 12,288 x 6,144, turned into the distance to the nearest coast, reduced to 3,072 x 1,536. The file holds land only: no country borders. |
| `world-shade.webp` | Natural Earth 1:50m shaded relief, `SR_50M.zip`, naturalearth.s3.amazonaws.com | Public domain | Reduced to 3,072 x 1,536, lossy. |
| `high-asia.webp` | Copernicus DEM GLO-90, copernicus-dem-90m.s3.amazonaws.com, the 300 x 300 overview inside each 1 degree tile, 66-100 E, 23-43 N | Free of charge under the Copernicus DEM licence; the credit is shown in the tool | Each 4 x 4 block of cells becomes 0.65 x mean + 0.35 x highest, rounded to 16 m. Lossless. One of the 680 tiles is not on the server and is taken as sea level. |

Not checked: the exact wording of the Copernicus credit. It follows the credit the terrain files already
use, with "WorldDEM-90" for "WorldDEM-30", and that wording has not been compared with the licence PDF.
The bucket's own readme says GLO-90 is available free of charge to the general public under the licence.

## What the picture is not

Heights are drawn about 5 times too tall over the whole region and 1.6 times close up
(`heightFactor` in `app/globe-math.js`). Pale ground is ground above about 5,500 m, not observed snow.
No figure in the tool is read from these files.
