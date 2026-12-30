# Camp positions: Kangchenjunga SW face, Makalu NW ridge, Cho Oyu NW ridge

Fetched 2026-12-30. Terrain heights are all from the Copernicus GLO-30 grids (terrain/<peakId>.bin); there is no finer terrain/hma grid for these three peaks. "Off" is terrain height minus the nearest end of the listed altitude range (0 = inside the range).

## kangchenjunga-sw-face

| Waypoint | Listed m (min/typ/max) | Current lat, lon | Terrain m (off) | Status | Proposed lat, lon | Terrain m (off) | Moved m | Source |
|---|---|---|---|---|---|---|---|---|
| Base Camp (Yalung Glacier) (bc) | 5200/5500/5500 | 27.65500, 88.10500 | 5875 (+375) | not-found | - | - | - | none |
| Camp 1 (c1) | 6000/6200/6240 | 27.67200, 88.11800 | 5517 (-483) | not-found | - | - | - | none |
| Camp 2 (no fixed site) (c2) | 6000/6220/6400 | 27.68100, 88.12700 | 6028 (+0) | not-found | - | - | - | none |
| Camp 3 (c3) | 6800/6850/7200 | 27.69000, 88.13500 | 7140 (+0) | not-found | - | - | - | none |
| Camp 4 (c4) | 7200/7350/7600 | 27.69700, 88.14100 | 7675 (+75) | not-found | - | - | - | none |
| Summit (summit) | 8586/8586/8586 | 27.70250, 88.14667 | 8483 (-103) | sourced | 27.70301, 88.14748 | 8552 (-34) | 98 | OSM node 4462458037 v10 2026-12-26 |

Counts: not-found 5, sourced 1

Notes:
- **bc**: No camp_site, named camp node or climbing-route way is mapped on the Yalung (SW) side above Oktang in the nine 0.06-degree OSM boxes covering 27.60-27.78 N, 88.04-88.22 E. The highest mapped path (way 1596598558) ends at 27.6134 N, 88.0594 E, about 6 km short of the currently listed (unverified) base camp position. Wikipedia "Kangchenjunga" gives coordinates for summits only.
- **c1**: No camp_site, named camp node or climbing-route way is mapped on the Yalung (SW) side above Oktang in the nine 0.06-degree OSM boxes covering 27.60-27.78 N, 88.04-88.22 E. The highest mapped path (way 1596598558) ends at 27.6134 N, 88.0594 E, about 6 km short of the currently listed (unverified) base camp position. Wikipedia "Kangchenjunga" gives coordinates for summits only.
- **c2**: No camp_site, named camp node or climbing-route way is mapped on the Yalung (SW) side above Oktang in the nine 0.06-degree OSM boxes covering 27.60-27.78 N, 88.04-88.22 E. The highest mapped path (way 1596598558) ends at 27.6134 N, 88.0594 E, about 6 km short of the currently listed (unverified) base camp position. Wikipedia "Kangchenjunga" gives coordinates for summits only.
- **c3**: No camp_site, named camp node or climbing-route way is mapped on the Yalung (SW) side above Oktang in the nine 0.06-degree OSM boxes covering 27.60-27.78 N, 88.04-88.22 E. The highest mapped path (way 1596598558) ends at 27.6134 N, 88.0594 E, about 6 km short of the currently listed (unverified) base camp position. Wikipedia "Kangchenjunga" gives coordinates for summits only.
- **c4**: No camp_site, named camp node or climbing-route way is mapped on the Yalung (SW) side above Oktang in the nine 0.06-degree OSM boxes covering 27.60-27.78 N, 88.04-88.22 E. The highest mapped path (way 1596598558) ends at 27.6134 N, 88.0594 E, about 6 km short of the currently listed (unverified) base camp position. Wikipedia "Kangchenjunga" gives coordinates for summits only.
- **summit**: Main summit peak node. The grid maximum (8564 m per terrain meta) lies about 30 m from this node; the 30 m DEM smooths the summit, hence the shortfall against 8586 m. osmTags is a subset of the tags on the object.

## makalu-nw-ridge

| Waypoint | Listed m (min/typ/max) | Current lat, lon | Terrain m (off) | Status | Proposed lat, lon | Terrain m (off) | Moved m | Source |
|---|---|---|---|---|---|---|---|---|
| Base Camp (bc) | 4800/4850/5100 | 27.83500, 87.08500 | 5057 (+0) | sourced | 27.83534, 87.07607 | 4815 (+0) | 880 | OSM node 2679535324 v5 2023-09-19 |
| Advanced Base Camp (abc) | 5650/5700/5700 | 27.87700, 87.05200 | 5934 (+234) | not-found | - | - | - | none |
| Camp 1 (c1) | 6100/6150/6300 | 27.88800, 87.06200 | 5811 (-289) | not-found | - | - | - | none |
| Camp 2 (c2) | 6500/6600/6800 | 27.89700, 87.06800 | 6296 (-204) | not-found | - | - | - | none |
| Camp 3 (Makalu La) (c3) | 7400/7400/7500 | 27.90300, 87.07300 | 7052 (-348) | not-found (checker downgrade, see Checker corrections) | - | - | - | none (rejected: OSM saddle node 9859714920) |
| Camp 4 (c4) | 7600/7650/7800 | 27.90000, 87.07900 | 7444 (-156) | not-found | - | - | - | none |
| Foot of the French Couloir (french-couloir) | 7900/8200/8200 | 27.89500, 87.08400 | 7889 (-11) | not-found | - | - | - | none |
| Summit (summit) | 8485/8485/8485 | 27.88972, 87.08889 | 8046 (-440) | sourced-but-inconsistent | 27.89144, 87.08844 | 8242 (-243) | 196 | OSM node 565159946 v17 2026-12-26 |

Counts: not-found 6, sourced 1, sourced-but-inconsistent 1 (after checker correction; was not-found 5, sourced 2)

Notes:
- **bc**: Mapped camp_site named "Makalu Base Camp" (tag ele=4830) at the head of the Barun trekking path, which matches the listed 4800-5100 m base camp (identifying it as the lower "Hillary" base camp is my reading, not a tag). The node marks one point of a camp area spread over a few hundred metres. osmTags is a subset of the tags on the object.
- **abc**: No object for this waypoint is mapped in the nine OSM boxes covering 27.80-27.98 N, 87.00-87.18 E, and no climbing-route way exists above base camp. Wikipedia "Makalu" gives summit coordinates only. A camp_site node "Swiss Base Camp" (node 8365456320, 27.85561 N, 87.05978 E, terrain 5145 m, v1 2021-01-26) is mapped on the Barun moraine, but it is a different, lower camp (about 500 m below the listed 5650-5700 m) and was not used.
- **c1**: No object for this waypoint is mapped in the nine OSM boxes covering 27.80-27.98 N, 87.00-87.18 E, and no climbing-route way exists above base camp. Wikipedia "Makalu" gives summit coordinates only.
- **c2**: No object for this waypoint is mapped in the nine OSM boxes covering 27.80-27.98 N, 87.00-87.18 E, and no climbing-route way exists above base camp. Wikipedia "Makalu" gives summit coordinates only.
- **c3**: Mapped saddle "Makalu La" (tag ele=7427). This is the pass the camp is named after, not a tent site: the camp lies somewhere on the broad col, so treat the camp position as within about 300 m of this node. osmTags is a subset of the tags on the object.
- **c4**: No object for this waypoint is mapped in the nine OSM boxes covering 27.80-27.98 N, 87.00-87.18 E, and no climbing-route way exists above base camp. Wikipedia "Makalu" gives summit coordinates only.
- **french-couloir**: No object for this waypoint is mapped in the nine OSM boxes covering 27.80-27.98 N, 87.00-87.18 E, and no climbing-route way exists above base camp. Wikipedia "Makalu" gives summit coordinates only.
- **summit**: Main summit peak node. It coincides with the grid maximum (8243 m, terrain meta demMax 27.89139,87.08861), so the 243 m shortfall against 8485 m is the DEM failing on the sharp summit pyramid (terrain meta demError.demMaxMinusTrueM = -242), not evidence of a wrong position. Recorded as sourced-but-inconsistent because the rule is terrain more than 150 m outside the listed range. osmTags is a subset of the tags on the object.

## cho-oyu-nw-ridge

| Waypoint | Listed m (min/typ/max) | Current lat, lon | Terrain m (off) | Status | Proposed lat, lon | Terrain m (off) | Moved m | Source |
|---|---|---|---|---|---|---|---|---|
| Advanced Base Camp (ABC) (bc) | 5650/5700/5750 | 28.12500, 86.60500 | 6075 (+325) | not-found | - | - | - | none |
| Camp 1 (c1) | 6400/6400/6400 | 28.11300, 86.62800 | 6099 (-301) | not-found | - | - | - | none |
| Camp 2 (c2) | 7071/7100/7200 | 28.10400, 86.64000 | 6916 (-155) | not-found | - | - | - | none |
| Camp 3 (c3) | 7350/7400/7500 | 28.09900, 86.64800 | 7426 (+0) | not-found | - | - | - | none |
| Summit (summit) | 8188/8188/8188 | 28.09420, 86.66080 | 8036 (-152) | sourced | 28.09675, 86.65963 | 8147 (-41) | 305 | OSM node 288180659 v29 2026-12-26 |

Counts: not-found 4, sourced 1

Notes:
- **bc**: No camp_site, named camp node or climbing-route way is mapped on the Tibetan (NW) side in the nine OSM boxes covering 28.04-28.22 N, 86.56-86.74 E. Wikipedia "Cho Oyu" gives summit coordinates only. The mapped Nangpa La path (way 202707344, highway=path) crosses ground of 5650-5705 m between 28.101 N, 86.585 E and 28.113 N, 86.595 E, but it is a trade path over the pass, not this climbing route, and no camp is mapped on it, so no position was derived from it.
- **c1**: No camp_site, named camp node or climbing-route way is mapped on the Tibetan (NW) side in the nine OSM boxes covering 28.04-28.22 N, 86.56-86.74 E. Wikipedia "Cho Oyu" gives summit coordinates only.
- **c2**: No camp_site, named camp node or climbing-route way is mapped on the Tibetan (NW) side in the nine OSM boxes covering 28.04-28.22 N, 86.56-86.74 E. Wikipedia "Cho Oyu" gives summit coordinates only.
- **c3**: No camp_site, named camp node or climbing-route way is mapped on the Tibetan (NW) side in the nine OSM boxes covering 28.04-28.22 N, 86.56-86.74 E. Wikipedia "Cho Oyu" gives summit coordinates only.
- **summit**: Summit peak node (tag ele=8201). Cho Oyu has a wide summit plateau; the grid maximum (8153 m at 28.09694,86.66028) is about 65 m east of this node. osmTags is a subset of the tags on the object.

## What could not be found

- No camp above base camp is mapped in OpenStreetMap for any of the three routes, and no climbing-route line exists for any of them, so nothing could be derived either. 14 of 19 waypoints are not-found.
- Kangchenjunga and Cho Oyu base camps are not mapped at all.
- The only camp-level results are Makalu Base Camp (camp_site node) and Makalu La (saddle node, standing in for Camp 3).
- Wikipedia: the three peak articles were read; they give summit coordinates only. The geosearch API returned HTTP 429 (rate limit) and was not retried.
- 8000ers.com and alanarnette.com: one guessed page each returned 404; these sites were not searched further. publications.americanalpineclub.org, himalayandatabase.com and explorersweb.com were not queried. None of the narrative sources is therefore ruled out as holding coordinates.
- Only the standard map API was used (27 boxes of 0.06 degrees, cached under osm-cache/ as map_<minLon>,<minLat>,<maxLon>,<maxLat>.xml). Objects outside those boxes were not seen.

© OpenStreetMap contributors (ODbL) for every OSM-sourced position; object ids are in the tables.

## Checker corrections

Independent check, 2026-12-30. Each of the five proposals that was not "not-found" was re-read in the cached OSM responses, and every terrain height was recomputed with a separate reader (np-check2/chk.py) from terrain/<peak>.bin (Copernicus GLO-30; no terrain/hma grid exists for these three peaks).

- **Coordinates, ids, tags, versions, timestamps**: all five match the cached XML exactly (nodes 4462458037, 2679535324, 9859714920, 565159946, 288180659).
- **Terrain heights**: all 19 current and 5 proposed heights, range offsets and moved distances reproduce to 0.1 m / 1 m. Current coordinates and listed altitudes match data/routes/*.json.
- **Downgraded: makalu-nw-ridge c3 (Camp 3, Makalu La), sourced -> not-found.** Node 9859714920 is natural=saddle "Makalu La" (ele=7427): it marks the pass, not a camp, and nothing fetched gives the camp's coordinates. Within 300 m of the node the grid runs from about 7230 m to 7570 m, and level ground at 7390-7440 m extends more than 500 m east and south-east, so the tents could be anywhere on that shelf. The node (27.9106692 N, 87.0779267 E, terrain 7424 m, 979 m from the current position) is kept in the JSON as `rejectedCandidate`: the best available approximate location, not a verified camp position.
- **Kept: makalu-nw-ridge bc, sourced.** Node 2679535324 is tourism=camp_site "Makalu Base Camp", ele=4830, terrain 4815 m, in the Barun valley on the side the route starts from. The other mapped camp sites nearby ("Swiss Base Camp" 8365456320, unnamed 6468145106 at 27.810 N) are different places and were correctly not used. That it is the camp expeditions on this route use, rather than only the trekkers' site, rests on the name and height match alone.
- **Kept: three summits.** Each node is the main-summit natural=peak; the neighbouring peak nodes (Yalung Kang, Kangchenjunga Central and South, Makalu East and Southeast, Kangshungtse) are separate objects. Makalu stays sourced-but-inconsistent (8242 m on the grid against 8485 m; the node sits on the grid maximum, so this is DEM error, not position error). The Cho Oyu node carries ele=8201 against the listed 8188 m.

Final counts: kangchenjunga-sw-face sourced 1, not-found 5; makalu-nw-ridge sourced 1, sourced-but-inconsistent 1, not-found 6; cho-oyu-nw-ridge sourced 1, not-found 4. Total 19: sourced 3, sourced-but-inconsistent 1, derived 0, not-found 15.

Only one camp position across the three routes is verified: Makalu Base Camp.
