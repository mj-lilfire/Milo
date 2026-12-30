# Everest / Lhotse camp positions: sources and terrain check

Sources: OpenStreetMap (© OpenStreetMap contributors, ODbL) map API fetched 2026-12-30; en.wikipedia.org. Heights: terrain/hma/everest (15.6 m, HMA 8 m DEM with GLO-30 gap fill; no per-node fill mask exists, only a block share). "off" = terrain height minus the nearest end of the listed range (0 = inside).

## everest-south-col

Counts: sourced 9

| id | listed (min/typ/max) | current terrain (off) | status | proposed lat, lon | proposed terrain (off) | moved | source |
|---|---|---|---|---|---|---|---|
| bc | 5334/5364/5400 | 5315 (-19) | sourced | 28.00722, 86.85944 | 5315 (-19) | 0 m | en.wikipedia Everest base camps |
| c1 | 5943/6065/6100 | 6042 (+0) | sourced | 27.98642, 86.87652 | 6042 (+0) | 20 m | node/4880806686 |
| c2 | 6400/6400/6500 | 6473 (+0) | sourced | 27.98156, 86.89914 | 6391 (-9) | 404 m | node/4880806685 |
| c3 | 7162/7200/7470 | 7126 (-36) | sourced | 27.96889, 86.91781 | 7079 (-83) | 107 m | node/5058632244 |
| c4 | 7906/7945/8016 | 7910 (+0) | sourced | 27.97337, 86.93025 | 7891 (-15) | 256 m | node/576713400 |
| balcony | 8382/8382/8430 | 8334 (-48) | sourced | 27.98234, 86.92902 | 8427 (+0) | 115 m | node/11956009420 |
| south-summit | 8690/8690/8750 | 8705 (+0) | sourced | 27.98498, 86.92540 | 8724 (+0) | 97 m | node/1326607409 |
| hillary-step | 8770/8770/8790 | 8778 (+0) | sourced | 27.98573, 86.92533 | 8700 (-70) | 156 m | node/8692283570 |
| summit | 8848.86/8848.86/8848.86 | 8830 (-18) | sourced | 27.98806, 86.92521 | 8837 (-12) | 31 m | node/164979149 |

Route line: OpenStreetMap route relation 17822898 "Everest South Col" (v11, 2026-11-08T19:36:47Z). Base camp to summit, 611 points, contiguous. Ways tagged highway=path, note "No 'path'. Main route according to Strava heatmap 2022-2023." The camp nodes are not members of the relation; they are matched by name.

## everest-north-col

Counts: sourced 10

| id | listed (min/typ/max) | current terrain (off) | status | proposed lat, lon | proposed terrain (off) | moved | source |
|---|---|---|---|---|---|---|---|
| bc | 5150/5180/5200 | 5138 (-12) | sourced | 28.13653, 86.85547 | 5150 (+0) | 672 m | node/11956009447 |
| interim | 5800/5800/6100 | 5868 (+0) | sourced | 28.08227, 86.91936 | 5802 (+0) | 979 m | node/11956078353 |
| abc | 6400/6492/6500 | 6433 (+0) | sourced | 28.03046, 86.94036 | 6400 (+0) | 758 m | node/1348498380 |
| c1 | 7000/7020/7020 | 7027 (+7) | sourced | 28.01637, 86.92332 | 7031 (+11) | 14 m | node/1348498379 |
| c2 | 7544/7700/7800 | 7705 (+0) | sourced | 28.00624, 86.92990 | 7678 (+0) | 40 m | node/1348498378 |
| c3 | 8230/8300/8300 | 8294 (+0) | sourced | 27.99902, 86.93219 | 8209 (-21) | 204 m | node/11956078759 |
| first-step | 8501/8564/8564 | 8524 (+0) | sourced | 27.99324, 86.92996 | 8540 (+0) | 46 m | node/1326607401 |
| second-step | 8577/8577/8626 | 8614 (+0) | sourced | 27.99169, 86.92882 | 8584 (+0) | 78 m | node/1326607406 |
| third-step | 8690/8690/8710 | 8725 (+15) | sourced | 27.99037, 86.92723 | 8654 (-36) | 120 m | node/2315316716 |
| summit | 8848.86/8848.86/8848.86 | 8830 (-18) | sourced | 27.98806, 86.92521 | 8837 (-12) | 31 m | node/164979149 |

Route line: OpenStreetMap route relation 17675930 "Everest North Col" (v3, 2025-11-24T10:41:01Z), main-path member ways. Base camp to summit, 1020 points. Ways tagged highway=path, sac_scale=difficult_alpine_hiking, source 2bulu / Strava heatmap. There is a 118 m gap between the end of way 311419001 and the start of way 1289390087 near the Intermediate Camp; way 556603374 (alternative path near ABC) is left out. Every camp and step node above is also a member of this relation (roles camp / marker / end).

## lhotse-west-face

Counts: sourced 5, not-found 1

| id | listed (min/typ/max) | current terrain (off) | status | proposed lat, lon | proposed terrain (off) | moved | source |
|---|---|---|---|---|---|---|---|
| bc | 5334/5364/5400 | 5315 (-19) | sourced | 28.00722, 86.85944 | 5315 (-19) | 0 m | en.wikipedia Everest base camps |
| c1 | 5943/6065/6100 | 6042 (+0) | sourced | 27.98642, 86.87652 | 6042 (+0) | 20 m | node/4880806686 |
| c2 | 6400/6400/6500 | 6473 (+0) | sourced | 27.98156, 86.89914 | 6391 (-9) | 404 m | node/4880806685 |
| c3 | 7162/7200/7470 | 7126 (-36) | sourced | 27.96889, 86.91781 | 7079 (-83) | 107 m | node/5058632244 |
| c4 | 7800/7850/8000 | 7888 (+0) | not-found |  |  |  |  |
| summit | 8516/8516/8516 | 8438 (-78) | sourced | 27.96199, 86.93250 | 8443 (-73) | 84 m | node/335376854 |

Route line: OpenStreetMap route relation 17822898 "Everest South Col", truncated at the vertex nearest Camp 3S (node 5058632244). Only the part shared with Everest (base camp to Camp 3) is mapped. Nothing in OSM maps the Lhotse line above Camp 3 (Lhotse Camp 4, the couloir). 483 points.

## Not found / caveats

- Lhotse Camp 4 (below the couloir): no camp object and no mapped line above Camp 3 on the Lhotse side in OSM; Wikipedia has only the summit coordinate. Status not-found; the current position stays unsourced.
- South Base Camp: two sources disagree by 1.3 km (Wikipedia 28.00722, 86.85944; OSM node 5225912921 at 27.99966, 86.84879, the trekkers' end). Wikipedia point kept as the proposal, OSM node recorded as an alternative. The camp is about 1.5 km long, so any point is nominal.
- Hillary Step: OSM node 8692283570 reads 8700 m (70 m under the listed minimum); the Wikipedia coordinate (current position) reads 8778 m. Both recorded; OSM node is the proposal because it is a mapped feature 16 m from the route line, but the owner may prefer to keep the Wikipedia point.
- No waypoint is "sourced-but-inconsistent": every sourced position is within 150 m of its listed range (worst: Camp 3 south -83 m, South BC OSM alternative -76 m, Lhotse summit -73 m, Hillary Step -70 m).
- OSM ele tags differ from terrain at the node for Camp 2N (tag 7790, terrain 7678), Camp 3N (8300 vs 8209) and ABC north (6500 vs 6400): the tags look copied from literature, not measured.
- Not consulted: 8000ers.com, AAJ, Himalayan Database, ExplorersWeb, alanarnette.com (OSM already had a named object for every waypoint except Lhotse C4; these sites were not searched for a Lhotse C4 coordinate).
- The OSM positions are themselves community-mapped (tags cite SRTM, Strava heatmap, 2bulu tracks), not surveyed. "Sourced" here means a citable mapped object, not ground truth.

## Checker corrections

Independent check, 2026-12-30. No status changed: 24 sourced positions and 1 not-found stand. Scripts: /tmp/claude-0/s/254526353871/scratchpad/camps/ev-check/.

- Every cited OSM node was re-read from the cached responses. Coordinates, tags, version and timestamp match the file exactly for all 20 distinct nodes.
- Terrain heights at current and proposed positions were recomputed with a separate reader (terrain/hma/everest, plus GLO-30). All agree with the file to 0.1 m. No sourced position is more than 150 m outside its listed range (worst: Camp 3S -83 m).
- Competing matches: the cache holds no second camp node for any waypoint. On the Nepal side the only other camp objects are "Everest Base Camp" (node 5225912921, already recorded as the alternative) and an operator camp "Asian Trekking" next to it. On the Tibet side node 11956078328 "5750自动站" (alt_name "old 5800 camp") is a weather station 630 m from the Intermediate Camp node, not a camp.
- South Col camps 1S-4S are not members of relation 17822898. The match rests on the name suffix, the ele tag and the distance to the mapped line (8-55 m). All north-side nodes are relation members with role camp / marker / end.
- Lhotse base camp to Camp 3 use Everest South Col objects. That they are also the Lhotse camps rests on the project route files giving both routes the same waypoints, not on any OSM tag or fetched text. Kept as sourced, with this recorded per waypoint.
- Relation 17675930 has name "珠穆朗玛峰北坡登顶路线"; "Everest North Col" is its name:en tag.
- South Base Camp: the Wikipedia coordinate was re-fetched from the page wikitext and matches. The revision id could not be re-confirmed (API rate-limited). The point lies 617 m from the start of the mapped line and 1.3 km from the OSM camp node, so the owner should treat it as nominal.
- Hillary Step: OSM node and Wikipedia coordinate (27.9871066, 86.9256306, tagged source:wikidata) both confirmed; they differ by 156 m and neither can be preferred on terrain evidence at 15 m grid spacing.
- Lhotse Camp 4 confirmed not-found in OSM. 8000ers.com, AAJ, Himalayan Database, ExplorersWeb and alanarnette.com were not searched by either pass.
