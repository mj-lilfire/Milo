# Which summit point each film uses

Checked 30 December 2026. The plan, the title and the summit label use the **highest ground in the scene** within 350 m of the mapped OpenStreetMap summit. On Makalu, Cho Oyu and Shishapangma they use **Wikipedia's published point** instead, as decided by the creative director. A dashed line that reaches the top ends on the same point. All distances are in metres.

The point in `data/peaks.json` is only the centre of the ground tiles. It is never used as a summit.

On the steep mountains the mapped point itself can sit on a slope in our ground data, so the marker goes to the top beside it.

| Mountain | Point used | To OpenStreetMap summit | To highest ground within 350 m | Why, if over 100 m |
|---|---|---|---|---|
| Everest, both sides | highest ground | 8 | 0 | |
| K2 (clear-sky plan, on hold) | highest ground | 43 | 0 | |
| Kangchenjunga | highest ground | 24 | 0 | |
| Lhotse | highest ground | 129 | 0 | The OpenStreetMap point is 56 m lower on our ground. Wikipedia's is 67 m from ours |
| Makalu | Wikipedia's point | 195 | 30 | Decided. The OpenStreetMap point is about 220 m lower on our ground |
| Cho Oyu (route on hold) | Wikipedia's point | 309 | 60 | Decided. Broad flat summit; the OpenStreetMap point is about 40 m lower on our ground |
| Dhaulagiri | highest ground | 32 | 0 | **Our highest ground supports OpenStreetMap, not Wikipedia.** The two differ by about 590 m. The ground is 8,136 m at our point, 8,123 m at the OpenStreetMap point and 7,923 m at Wikipedia's, and nothing within 1 km is higher than ours |
| Manaslu | camera: highest ground; label: mapped summit | 88 / 0 | 0 / 88 | Wikipedia's article puts it 296 m from our highest ground, where the ground is 217 m lower |
| Nanga Parbat | highest ground | 26 | 0 | |
| Annapurna I | highest ground | 83 | 0 | |
| Gasherbrum I | highest ground | 10 | 0 | |
| Broad Peak (**on hold**) | highest ground beside the mapped summit | 50 | 0 | **Not settled**, see below |
| Gasherbrum II | highest ground | 75 | 0 | Wikipedia's rounded position is 137 m away |
| Shishapangma | Wikipedia's point | 236 | 99 | Decided. The OpenStreetMap point is 121 m lower on our ground. Only about a quarter of the ground near the top is real data, so the camera stays 17 km away |

Manaslu's mapped line ends 6 m from the mapped summit, after passing within 20 m of our highest ground, so nothing is missing and the summit label sits at its end. Annapurna's and Gasherbrum II's lines stop well below the summit on purpose.

## Broad Peak: two published summits

| Point | Published by | From the lowest point of the ridge | From the Central summit |
|---|---|---|---|
| 2 on the check map, used by the plan now | OpenStreetMap; Wikipedia's Broad Peak article | about 440 m | about 680 m |
| B on the check map, about 430 m further southeast | Wikipedia's list of highest mountains (read as a summary, not word for word); the point this project used before | about 780 m | about 1,020 m |

- The mapped "Rocky Summit" (8,028 m) is about 90 m from the lowest point of the ridge, on ground about 200 m too low for it. It is not on a top.
- A guide says the ridge drops after the foresummit, climbs again, and takes about an hour. Between the pass and point 2 our ground only rises, except for a dip of a few metres beside point 2.
- So point 2 may be the Rocky Summit and point B the main summit. That fits the description better, but it is not proved: around B our ground is only 30 m data.
- The film stays on hold until a guide or a better source settles it.

The scene's ground is a survey model, not the true height, so "highest ground" can itself be tens of metres off.

Since the evening of 30 December 2026 the films read each summit from `summit` in `data/peaks.json`, as the app does. No film's point moved. Broad Peak keeps the mapped point while its summit is disputed.
