# Nanga Parbat camp positions (research, read-only)

Heights: terrain/nanga-parbat (Copernicus GLO-30, ~30 m; no terrain/hma grid exists for this peak). Off = terrain minus nearest end of listed range (0 = inside).

## nanga-parbat-kinshofer

| id | listed m | current lat,lon | terrain m | off m | status | proposed lat,lon | terrain m | off m | source |
|---|---|---|---|---|---|---|---|---|---|
| bc | 4100-4200 | 35.2620, 74.5270 | 4628 | +428 | sourced | 35.2588751, 74.5169806 | 4221 | +21 | node/6332718653 (2019-03-12T09:05:41Z) |
| c1 | 4600-5000 | 35.2570, 74.5500 | 5029 | +29 | not-found | - | - | - | - |
| c2 | 5800-6100 | 35.2520, 74.5620 | 6180 | +80 | not-found | - | - | - | - |
| c3 | 6700-7000 | 35.2480, 74.5720 | 6770 | +0 | not-found | - | - | - | - |
| c4 | 7000-7400 | 35.2440, 74.5800 | 7309 | +0 | not-found | - | - | - | - |
| summit | 8126-8126 | 35.2372, 74.5892 | 7999 | -127 | sourced | 35.2384621, 74.5895446 | 8099 | -27 | node/290594790 (2025-07-08T23:33:40Z) |

Route line: none found.

## Notes
- bc: OSM tourism=camp_site node named for the Diamir base camp; 950 m WNW of the current position (current point sits on ground 4628 m, +428 m off the listed range). Single mapper node, no survey/source tag; terrain agrees with the listed altitude within +21 m.
- summit: OSM natural=peak node, ele=8126. It lies ~135 m N of the current summit position and within ~20 m of the DEM maximum recorded in terrain/nanga-parbat.json (35.2386111, 74.5894444, 8104 m). GLO-30 reads low on sharp summits (terrain file demError: -127 m at the current position, -22 m at the DEM maximum), so the -27 m shortfall here is DEM error, not a 150 m inconsistency in position; recorded as sourced. Current position matches en.wikipedia (35 14 15 N, 74 35 21 E, arc-second rounded, no survey cited). Note the terrain file origin (lat0/lon0) is the current summit position; moving the summit would shift the local frame.

## Not found
- Camps 1-4: No fetched source gives coordinates or a mapped feature for this camp. OSM (6 cached map tiles covering lon 74.50-74.65, lat 35.20-35.30) has no camp node and no climbing-route way on the Diamir Face; en.wikipedia Nanga Parbat has no camp coordinates; publications.americanalpineclub.org was refused by the network proxy; explorersweb/alanarnette search pages carry no coordinates. No mapped route line exists, so no derived position is allowed. The current position is kept as is; its terrain height is within 150 m of the listed range but it remains unsourced.
- The current positions of Camps 1-4 are terrain-consistent on the 30 m grid (C1 +29 m, C2 +80 m above the listed range; C3 and C4 inside it), unlike Base Camp (+428 m). That is a height check only: it does not show they are on the Kinshofer line, and they stay unverified.

## Sources tried
- openstreetmap.org api/0.6/map: 6 tiles 0.05x0.05 deg, lon 74.50-74.65, lat 35.20-35.30, fetched 2026-12-30
- en.wikipedia.org Nanga_Parbat (raw wikitext) and geosearch 10 km around 35.25,74.56: summit coordinate only, no camps
- explorersweb.com and alanarnette.com site search pages: no coordinates
- publications.americanalpineclub.org: refused by network proxy (HTTP 403), not retried
- www.8000ers.com: guessed page URL returned 404; not pursued

## Attribution
- © OpenStreetMap contributors (ODbL 1.0): node/6332718653, node/290594790, node/5338705650, node/2678845885, node/2678845870
- Wikipedia, Nanga Parbat (CC BY-SA 4.0) for the summit coordinate cross-check
- Terrain heights: Copernicus DEM GLO-30 via terrain/nanga-parbat.json (produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved)

## Checker corrections
Independent check, 2026-12-30. No status was changed; nothing was upgraded.
- bc (sourced, confirmed): node/6332718653 v1 2019-03-12T09:05:41Z is in osm-cache/map_74.50_35.25_74.55_35.30.xml with name 'Nanga Parbat Basecamp Diamir', tourism=camp_site; coordinates copied exactly. It is on the Diamir side, the base camp of the Kinshofer route; the only other camp_site in the tiles is Herrligkoffer Base Camp (node/5006126725, Rupal side). Terrain re-read: 4221 m, +21 m over the listed range. Corrected: it is about 975 m WSW of the current position, not 950 m WNW. Caveat kept: one mapper's node, no survey or source tag.
- summit (sourced, confirmed): node/290594790 v24 2025-07-08T23:33:40Z, natural=peak, ele=8126, name:en 'Nanga Parbat', wikidata Q130736; coordinates copied exactly; distinct from the South and Northeast Peak nodes. Terrain re-read: 8099 m, -27 m (inside the 150 m tolerance). Corrected: about 143 m from the current position, not 135 m.
- c1-c4 (not-found, confirmed): my own scan of the six cached tiles found no camp node and no path, route or climbing way on the Diamir Face; the three highway=path ways lie at lat 35.19-35.22, lon 74.62-74.69 (Rupal side). No route line, so no derived positions.
- Terrain: all heights (current and proposed) reproduced to the metre with a separately written reader on terrain/nanga-parbat (GLO-30); there is no terrain/hma grid for this peak.
- Final counts, nanga-parbat-kinshofer: sourced 2, sourced-but-inconsistent 0, derived 0, not-found 4.
- © OpenStreetMap contributors (ODbL).
