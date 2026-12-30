# Camp positions: Annapurna north face, Dhaulagiri NE ridge, Manaslu NE face, Shishapangma north

All heights are from the GLO-30 grid (terrain/<peakId>.bin); no finer grid exists for these four peaks. "Off" is terrain height minus the nearest end of the listed altitude range (0 = inside). OSM data © OpenStreetMap contributors (ODbL), fetched 2026-12-30.

## annapurna-north-face

Counts: sourced 1, derived 2, not-found 1, sourced-but-inconsistent 1

| Waypoint | Listed m | Current lat, lon | Current terrain (off) | Status | Proposed lat, lon | Proposed terrain (off) | Moved m | Uncertainty m | Source |
|---|---|---|---|---|---|---|---|---|---|
| bc | 4000-4400 | 28.64, 83.823 | 4943 (+543) | sourced | 28.6433868, 83.7853327 | 4058 (+0) | 3701 | 500 | node/14047993101 |
| c1 | 5000-5200 | 28.628, 83.822 | 5493 (+293) | derived | 28.634904, 83.828546 | 5100 (+0) | 998 | 691 | way/1236051881 |
| c2 | 5400-5700 | 28.617, 83.821 | 5988 (+289) | derived | 28.627963, 83.825962 | 5503 (+0) | 1309 | 331 | way/1236051881 |
| high-camp | 6700-7300 | 28.602, 83.82 | 7538 (+238) | not-found | - | - | - | - | - |
| summit | 8091-8091 | 28.5961, 83.8203 | 7893 (-197) | sourced-but-inconsistent | 28.5958063, 83.8199199 | 7906 (-185) | 49 | 50 | node/289923681 |

- **bc**: Mapped camp site named "Annapurna I Base Camp" beside Pancha Kunda lake in the Miristi Khola basin north-west of the summit, the side the north-face route starts from. The node does not say whether it marks the expedition base camp or the trekking "north base camp" ground; the Strava-derived path way/1236051881 passes about 1 km east of it at 4200-4250 m, so expedition tents may sit anywhere on that stretch. Uncertainty figure is my estimate for that reason.
- **c1**: Point on OSM way/1236051881 (walked uphill from the base camp area, sampled every 10 m) where GLO-30 terrain first reaches the listed typical altitude 5100 m. Uncertainty is half the along-line length (1382 m) of the continuous stretch around that point whose terrain lies inside the listed range 5000-5200 m; stretch ends [[28.643312, 83.829128], [28.633013, 83.826891]]. Derived, not sourced. The way is an unnamed highway=path traced from the Strava heatmap, with no tag calling it a climbing route; that it is the north-face route line is my inference from where it goes (from Pancha Kunda up the North Annapurna Glacier side to a dead end at about 5915 m, ground only climbers reach). No camp is mapped on it. The height fits by construction, so the height is no check on this position. Vertical error of the grid on steep ground adds to the along-line uncertainty.
- **c2**: Point on OSM way/1236051881 (walked uphill from the base camp area, sampled every 10 m) where GLO-30 terrain first reaches the listed typical altitude 5500 m. Uncertainty is half the along-line length (661 m) of the continuous stretch around that point whose terrain lies inside the listed range 5400-5700 m; stretch ends [[28.629849, 83.826231], [28.624002, 83.825626]]. Derived, not sourced. The way is an unnamed highway=path traced from the Strava heatmap, with no tag calling it a climbing route; that it is the north-face route line is my inference from where it goes (from Pancha Kunda up the North Annapurna Glacier side to a dead end at about 5915 m, ground only climbers reach). No camp is mapped on it. The height fits by construction, so the height is no check on this position. Vertical error of the grid on steep ground adds to the along-line uncertainty.
- **high-camp**: No camp node and no mapped line above about 5915 m on the north side in the OSM boxes fetched (83.77-83.87 E, 28.58-28.68 N). The Strava-derived path way/1236051881 ends at 28.6183, 83.8277 (terrain 5915 m). No coordinates found in the other sources reached.
- **summit**: OSM natural=peak node for Annapurna I; its note tag says the position was set to the main summit after the ExplorersWeb tracker discussion (https://explorersweb.com/annapurna-shishapangma-trackers/, fetched: it reports 8000ers.com saying the older map triangle marked the central summit). The route file already lists the summit as positionVerified true at a point about 49 m from this node. Terrain at a summit reads low on this grid: terrain/annapurna-i.json demError gives DEM minus surveyed height -197.3 m at the listed summit position and -129.5 m at the highest DEM node within 1.5 km. The gap to the listed altitude is of that order, so it reflects the grid, not necessarily the position.

Route line: OpenStreetMap way/1236051881 (highway=path, source=Strava Heatmap, version 1, 2024-01-01T14:15:54Z). Unnamed path, not tagged as a climbing route; identification with the north-face route is an inference. Only the part east of 83.78 E is given (the way continues west down the Miristi Khola approach, outside the boxes fetched). Covers base camp area to about 5915 m only; nothing mapped from there to the summit.

## dhaulagiri-ne-ridge

Counts: sourced 3, not-found 2

| Waypoint | Listed m | Current lat, lon | Current terrain (off) | Status | Proposed lat, lon | Proposed terrain (off) | Moved m | Uncertainty m | Source |
|---|---|---|---|---|---|---|---|---|---|
| bc | 4600-4800 | 28.742, 83.505 | 4726 (+0) | sourced | 28.7471549, 83.4995489 | 4636 (+0) | 781 | 300 | node/3493062146 |
| c1 | 5900-5900 | 28.724, 83.527 | 5611 (-288) | sourced | 28.709735, 83.529243 | 5849 (-51) | 1598 | 400 | node/5612192646 |
| c2 | 6400-6700 | 28.715, 83.515 | 5844 (-556) | not-found | - | - | - | - | - |
| c3 | 7250-7400 | 28.706, 83.502 | 6983 (-266) | not-found | - | - | - | - | - |
| summit | 8167-8167 | 28.6983, 83.4875 | 8118 (-49) | sourced | 28.6976088, 83.4894884 | 8123 (-43) | 209 | 50 | node/530579647 |

- **bc**: Mapped camp site on the Chhonbardan Glacier side north of the summit, at the end of the trekking paths way/803423973 and way/803495062 (Dhaulagiri circuit), which is where the normal-route base camp is. Node last edited 2015; camp ground on a moving glacier shifts from year to year, hence the uncertainty figure (my estimate).
- **c1**: The mapped object is the Northeast Col itself, not a camp. The route file describes Camp 1 as "at or just above the Northeast Col", so the col is the named feature for this waypoint, but no source gives the tent position; a camp "just above" the col would be up to a few hundred metres west-south-west along the ridge. Terrain at the node is a broad snow saddle (5800-5870 m over several hundred metres), consistent with the tag ele=5877. If only a mapped camp counts, treat this one as not-found.
- **c2**: No camp node and no route line mapped on the NE ridge above the col in the OSM boxes fetched (83.46-83.56 E, 28.68-28.78 N): only natural=ridge and glacier outlines. No coordinates found in the other sources reached. A point on the ridge at the listed height would be my own construction, so none is given.
- **c3**: No camp node and no route line mapped on the NE ridge above the col in the OSM boxes fetched (83.46-83.56 E, 28.68-28.78 N): only natural=ridge and glacier outlines. No coordinates found in the other sources reached. A point on the ridge at the listed height would be my own construction, so none is given.
- **summit**: OSM natural=peak node. The highest DEM node within 1.5 km of the listed summit (terrain/dhaulagiri.json summit.demMaxLat/Lon 28.69806, 83.48944, 8136 m) lies about 50 m from this node, which supports it. Terrain at a summit reads low on this grid: terrain/dhaulagiri.json demError gives DEM minus surveyed height -48.6 m at the listed summit position and -31.1 m at the highest DEM node within 1.5 km. The gap to the listed altitude is of that order, so it reflects the grid, not necessarily the position.

Route line: none mapped in the boxes fetched.

## manaslu-ne-face

Counts: sourced 5, derived 1

| Waypoint | Listed m | Current lat, lon | Current terrain (off) | Status | Proposed lat, lon | Proposed terrain (off) | Moved m | Uncertainty m | Source |
|---|---|---|---|---|---|---|---|---|---|
| bc | 4800-4800 | 28.5836, 84.6011 | 4877 (+77) | sourced | 28.5940526, 84.6001815 | 4843 (+43) | 1163 | 200 | node/5255108622 |
| c1 | 5500-5900 | 28.578, 84.585 | 5330 (-170) | sourced | 28.5884728, 84.5691639 | 5504 (+0) | 1936 | 150 | node/8086699617 |
| c2 | 6250-6400 | 28.572, 84.575 | 5825 (-424) | derived | 28.576919, 84.557456 | 6301 (+0) | 1800 | 178 | way/1221352571 |
| c3 | 6700-6800 | 28.566, 84.568 | 6557 (-143) | sourced | 28.5714976, 84.5518901 | 6709 (+0) | 1689 | 150 | node/8086699618 |
| c4 | 7400-7500 | 28.557, 84.562 | 7559 (+60) | sourced | 28.5618633, 84.5470376 | 7424 (+0) | 1559 | 150 | node/8086699319 |
| summit | 8156-8163 | 28.5497, 84.5597 | 8025 (-130) | sourced | 28.5499829, 84.5597284 | 8034 (-121) | 32 | 50 | node/565159949 |

- **bc**: Mapped camp site; it is also the end node of the trekking path way/416098900 from Samagaon and the lower end of the climbing line way/1221352571. Base camp tents spread up the moraine rib; uncertainty figure is my estimate.
- **c1**: Two camp sites are mapped: "Camp 1" (this proposal, terrain about 5504 m, near Naike Col, 1 m from the mapped climbing line) and "Camp 1 upper" (alternate, terrain about 5767 m, 21 m from the line). Both lie inside the listed range 5500-5900 m; the listed typical 5700 m is closer to the upper site. I have taken the node named plainly "Camp 1"; the owner should choose which site the route means. No ele tag on either node.
- **c2**: Point on OSM way/1221352571 (highway=alpine_tour, the mapped climbing line from base camp to the summit; walked uphill, sampled every 10 m) where GLO-30 terrain first reaches the listed typical altitude 6300 m. Uncertainty is half the along-line length (356 m) of the continuous stretch around that point whose terrain lies inside the listed range 6250-6400 m; stretch ends [[28.578081, 84.558014], [28.575613, 84.555856]]. Derived, not sourced: Camp 2 is not mapped (the mapper added Camp 1, Camp 1 upper, Camp 3 and Camp4 only). The height fits by construction, so it is no check. The line itself has trail_visibility=no and is drawn with nodes 150-250 m apart, so its own sideways error on the icefall section is likely 100 m or more, on top of the along-line figure.
- **c3**: Mapped camp site, 103 m from the mapped climbing line way/1221352571, below the North Col (OSM saddle node/7872060430). No ele tag; uncertainty figure is my estimate.
- **c4**: Mapped camp site, 10 m from the mapped climbing line way/1221352571. No ele tag; uncertainty figure is my estimate.
- **summit**: OSM natural=peak node; the climbing line way/1221352571 starts within a few metres of it. The node does not say whether it marks the true summit or the fore-summit most parties stopped at before 2021, and the two are only tens of metres apart, below what this grid can separate. Terrain at a summit reads low on this grid: terrain/manaslu.json demError gives DEM minus surveyed height -137.2 m at the listed summit position and -119.2 m at the highest DEM node within 1.5 km. The gap to the listed altitude is of that order, so it reflects the grid, not necessarily the position.

Route line: OpenStreetMap way/1221352571 (highway=alpine_tour, trail_visibility=no, version 4, 2026-01-15T12:15:17Z). Points are given base camp to summit (the way is stored summit to base camp). The way note cites a trip report at thecloudocean.com (not fetched; host not on the allowed list) as the description of the climb.

## shishapangma-north

Counts: not-found 3, sourced 1

| Waypoint | Listed m | Current lat, lon | Current terrain (off) | Status | Proposed lat, lon | Proposed terrain (off) | Moved m | Uncertainty m | Source |
|---|---|---|---|---|---|---|---|---|---|
| c1 | 6350-6400 | 28.385, 85.762 | 6139 (-211) | not-found | - | - | - | - | - |
| c2 | 6700-6900 | 28.372, 85.77 | 7089 (+189) | not-found | - | - | - | - | - |
| c3 | 7100-7500 | 28.362, 85.775 | 7222 (+0) | not-found | - | - | - | - | - |
| summit | 8027-8027 | 28.3525, 85.7797 | 7786 (-240) | sourced | 28.3517601, 85.7820697 | 7887 (-140) | 246 | 50 | node/288179924 |

- **c1**: No camp node and no route line mapped above advance base camp in the OSM boxes fetched (85.72-85.82 E, 28.34-28.49 N). The only mapped camp is the advance base camp, node/11345538457 "前进营地 / advance base camp" at 28.4411293, 85.775874 (terrain 5623 m, version 1, 2023-11-13T02:03:15Z), which is not a waypoint of this route file. Unnamed saddle node/3355624210 (28.3683222, 85.7801222, terrain 7127 m) and locality node/13191977839 "达索普" (28.3675399, 85.7635424, terrain 6956 m) are mapped near the upper route but neither is tagged as a camp, so neither is used. No coordinates found in the other sources reached.
- **c2**: No camp node and no route line mapped above advance base camp in the OSM boxes fetched (85.72-85.82 E, 28.34-28.49 N). The only mapped camp is the advance base camp, node/11345538457 "前进营地 / advance base camp" at 28.4411293, 85.775874 (terrain 5623 m, version 1, 2023-11-13T02:03:15Z), which is not a waypoint of this route file. Unnamed saddle node/3355624210 (28.3683222, 85.7801222, terrain 7127 m) and locality node/13191977839 "达索普" (28.3675399, 85.7635424, terrain 6956 m) are mapped near the upper route but neither is tagged as a camp, so neither is used. No coordinates found in the other sources reached.
- **c3**: No camp node and no route line mapped above advance base camp in the OSM boxes fetched (85.72-85.82 E, 28.34-28.49 N). The only mapped camp is the advance base camp, node/11345538457 "前进营地 / advance base camp" at 28.4411293, 85.775874 (terrain 5623 m, version 1, 2023-11-13T02:03:15Z), which is not a waypoint of this route file. Unnamed saddle node/3355624210 (28.3683222, 85.7801222, terrain 7127 m) and locality node/13191977839 "达索普" (28.3675399, 85.7635424, terrain 6956 m) are mapped near the upper route but neither is tagged as a camp, so neither is used. No coordinates found in the other sources reached.
- **summit**: OSM natural=peak node for the main summit (8027 m); the central summit is a separate node, node/11779974068 "Shishapangma Central" ele=8008 at 28.3555094, 85.7778761. Terrain at a summit reads low on this grid: terrain/shishapangma.json demError gives DEM minus surveyed height -240.5 m at the listed summit position and -106.7 m at the highest DEM node within 1.5 km. The gap to the listed altitude is of that order, so it reflects the grid, not necessarily the position.

Route line: none mapped in the boxes fetched.

## Not found

- Annapurna: high camp (Camp 4); nothing mapped above about 5915 m on the north side.
- Dhaulagiri: Camp 2, Camp 3; Camp 1 rests on the col feature, not on a mapped camp.
- Manaslu: Camp 2 is not mapped (derived on the mapped line).
- Shishapangma: Camps 1, 2, 3; only advance base camp is mapped and the route file has no base camp waypoint.
- Wikipedia returned HTTP 429 twice; the other listed sites were not searched page by page.

## Attribution

- © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright). Objects used: node/14047993101, way/1236051881, node/289923681 (Annapurna); node/3493062146, node/5612192646, node/530579647 (Dhaulagiri); node/5255108622, node/8086699617, node/8086699318, node/8086699618, node/8086699319, node/565159949, way/1221352571 and its nodes (Manaslu); node/288179924, node/11345538457, node/3355624210, node/13191977839, node/11779974068 (Shishapangma). Fetched 2026-12-30 from https://www.openstreetmap.org/api/0.6/map.
- Terrain heights: Copernicus DEM GLO-30 as built in terrain/<peakId>.bin (produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved).
- ExplorersWeb, "Annapurna and Shishapangma trackers" (https://explorersweb.com/annapurna-shishapangma-trackers/), read for the Annapurna summit position discussion only; no coordinates taken from it.

## Checker corrections

Independent check, 2026-12-30. Where this section disagrees with the tables above, this section and nepal-west-tibet.json are current; the tables above were left as the locator wrote them.

Final counts by status:

| Route | sourced | sourced-but-inconsistent | derived | not-found |
|---|---|---|---|---|
| annapurna-north-face | 1 | 1 | 2 | 1 |
| dhaulagiri-ne-ridge | 2 | 0 | 0 | 3 |
| manaslu-ne-face | 5 | 0 | 1 | 0 |
| shishapangma-north | 1 | 0 | 0 | 3 |
| Total (20) | 9 | 1 | 3 | 7 |

What was checked: all 13 cited OSM objects (11 nodes, 2 ways) were re-read from the cached responses. Ids, tags, versions, timestamps and coordinates match the file exactly. Every terrain height (current and proposed) was recomputed with a separate reader (GLO-30 grids; terrain/hma holds only everest) and agrees to 0.1 m.

Changes:

- **dhaulagiri-ne-ridge c1: sourced -> not-found.** node/5612192646 is the pass "NE Col" (mountain_pass=yes, ele=5877), not a camp, and no fetched source gives a Camp 1 position. The col itself is real on the grid (a true saddle at 5849 m), but the route lists the camp at 5900 m "at or just above" the col, and the ground only reaches 5890-5950 m some 150-300 m west along the ridge. The col coordinates (28.709735, 83.529243) are kept in the JSON under proposal.rejected, in case the owner wants the col as a stand-in for the camp.
- **annapurna-north-face bc: stays sourced, uncertainty 500 -> 1000 m.** node/14047993101 "Annapurna I Base Camp" has alt_name "ABC North Trek": it is the trekking camp beside Pancha Kunda Lake (way/951369913, 260 m away), terrain 4058 m. The listed typical height is 4200 m, which the path way/1236051881 reaches about 0.9-1.0 km east-north-east of the node. No source read says whether expedition tents stand at the lake or up there.
- **annapurna-north-face c1, c2: stay derived, uncertainty raised to 1121 m and 455 m** (were 691 and 331). The locator used half the length of the in-range stretch, but each point sits near one end of its stretch; the figure is now the distance along the line to the far end. Camp 1 in particular sits at the top of a plateau about 1 km long at 5059-5097 m and could be anywhere on it.
- **manaslu-ne-face c2: stays derived, uncertainty 178 -> 220 m**, same reason.

Confirmed with a caveat:

- Annapurna Camp 1 and Camp 2 rest on way/1236051881, an unnamed highway=path with source=Strava Heatmap and no climbing tag. That it is the north-face line is inferred: it passes 130 m from the mapped base camp, its upper part runs along the mapped North Annapurna Glacier (way/347899490), and it dead-ends at 5915 m about 2.5 km north of the summit. I kept both as derived on that evidence. If only a line tagged as a climbing route should count, both become not-found.
- Manaslu Camp 1: the chosen node reads 5504 m, only 4 m above the listed minimum. The choice between "Camp 1" and "Camp 1 upper" (5767 m, nearer the listed typical 5700 m) is still the owner's.
- Shishapangma summit: stays sourced at -140 m, only 10 m inside the 150 m limit. The grid shows no separate top at the node and reads the mapped Central summit (580 m north-west) higher than the main one, so the grid cannot confirm the position.
- Annapurna summit: sourced-but-inconsistent confirmed (-185 m). The highest grid value within 1.6 km is at Annapurna Middle Peak, 686 m east.
- Manaslu camps 3 and 4, both base camps (Dhaulagiri, Manaslu) and the Dhaulagiri and Manaslu summits: confirmed without change. The Dhaulagiri base camp node is the only camp site mapped in that box and lies on the Chhonbardan Glacier side at 4636 m, so it is not the Italian or Japanese base camp of the approach valley.

Not checked: nothing beyond OSM was fetched in this pass, so the source-coverage gap the locator reported stands. Uncertainty figures on sourced items remain estimates, not source values.

Also read from OpenStreetMap (© OpenStreetMap contributors, ODbL): way/951369913, way/347899490. Checker scripts: /tmp/claude-0/s/254526353871/scratchpad/camps/nwt-check/
