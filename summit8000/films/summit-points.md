# Which summit point each film uses

Checked 30 December 2026. The plan, the title and the summit label use the **highest ground in the scene** within 350 m of the mapped OpenStreetMap summit. A dashed line that reaches the top ends there too, within 25 m. All distances are in metres.

The point in `data/peaks.json` is only the centre of the ground tiles. It is never used as a summit.

On the steep mountains the mapped point itself can sit on a slope in our ground data, so the marker goes to the top beside it.

| Mountain | Point used | To OpenStreetMap summit | To highest ground within 350 m | Why, if over 100 m |
|---|---|---|---|---|
| Everest, both sides | highest ground | 8 | 0 | |
| K2 (clear-sky plan, on hold) | highest ground | 43 | 0 | |
| Kangchenjunga | highest ground | 24 | 0 | |
| Lhotse | highest ground | 129 | 0 | The OpenStreetMap point is 56 m lower on our ground. Wikipedia's is 67 m from ours |
| Makalu | highest ground | 157 | 0 | The OpenStreetMap point is about 220 m lower on our ground. Wikipedia's is 47 m from ours |
| Cho Oyu (on hold) | highest ground | 366 | 0 | Broad flat summit, and Wikipedia does not match the OpenStreetMap point. To be settled before it is rendered |
| Dhaulagiri | highest ground | 32 | 0 | **Our highest ground supports OpenStreetMap, not Wikipedia.** The two differ by about 590 m. The ground is 8,136 m at our point, 8,123 m at the OpenStreetMap point and 7,923 m at Wikipedia's, and nothing within 1 km is higher than ours |
| Manaslu | highest ground | 88 | 0 | Wikipedia puts it 296 m away, where our ground is 217 m lower |
| Nanga Parbat | highest ground | 26 | 0 | |
| Annapurna I | highest ground | 83 | 0 | |
| Gasherbrum I | highest ground | 10 | 0 | |
| Broad Peak | highest ground beside the mapped summit | 50 | 0 | Higher ground 564 m to the north is the Central summit |
| Gasherbrum II | highest ground | 75 | 0 | Wikipedia's rounded position is 137 m away |
| Shishapangma | highest ground | 319 | 0 | The OpenStreetMap point is 121 m lower on our ground. Wikipedia's is 94 m from ours |

Manaslu's mapped line stops 82 m short of the highest ground, because the map does. Annapurna's and Gasherbrum II's lines stop well below the summit on purpose.

The scene's ground is a survey model, not the true height, so "highest ground" can itself be tens of metres off.
