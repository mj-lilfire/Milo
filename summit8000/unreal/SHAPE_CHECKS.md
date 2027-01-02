# How the shapes of the mountains were checked

Our ground is NASA's 8 m height data; its gaps are filled from Copernicus 30 m data. Two tools compare the grounds:

- `Tools/skyline_sources.py <peak> [camera file, frames]`: where and by how much the outlines of the first filling, the repaired ground and Copernicus differ, and whether the 8 m cell there was measured or filled.
- `Tools/shadow_check.py <peak> <scene> <km east> <km north> <half width km> <picture>`: a third, independent witness. Real shadows in a winter Sentinel-2 picture against the shadows each ground would cast at the sun's place in that picture.

Do both for every film before it is rendered, the second where sources differ and the spot is in view.

## Results, 1 January 2027

Percent of clearly dark ground that is in shadow / of clearly bright ground that is in sun.

| Place | Scene | Ours (repaired) | Copernicus |
|---|---|---|---|
| K2, east face | 28 Dec 2023 | 93 / 95 | 85 / 78 |
| K2, east face | 27 Nov 2026 | 97 / 92 | 91 / 75 |
| Side top of Skyang Kangri, 6 km north-east of K2 | 28 Dec 2023 | 80 / 83 | 31 / 75 |
| The same | 27 Nov 2026 | 76 / 86 | 14 / 75 |
| Kangchenjunga, 1.3 km around the summit | 2 Jan 2021 | 70 / 97 | 66 / 97 |
| The same | 29 Nov 2024 | 72 / 97 | 66 / 96 |
| Makalu, 2.5 km around the summit | 7 Jan 2023 | 68 / 98 | 25 / 97 |
| The same | 17 Dec 2025 | 69 / 98 | 21 / 97 |

- **K2 from the south:** right of the summit our outline is up to about 130 m below Copernicus. The shadows support ours.
- **Skyang Kangri's side top:** Copernicus shows about 7,400 m, ours about 7,230. A blend towards Copernicus was tried and was no better (80 / 80 and 76 / 80), so the ground was left alone. Its exact height is not proven.
- **K2's Shoulder (142 m east, 819 m south):** a repair had pulled it to 7,889 m; now 7,952. Filled ground, and no shadow decides it: uncertain by about 60 m.
- **Kangchenjunga:** the repair error of up to 33 m near 594 m west of the summit is corrected, but the shadows cannot tell the two versions apart. The correction rests on the two height sources.

- **Makalu (2 Jan 2027, before its new film):** near the summit ours and Copernicus differ by up to about 330 m. Copernicus puts the summit at 8,244 m, ours at 8,461 (accepted height 8,485). Real shadows support ours on both dates, so the ground stays. The repair moved the film's outline by more than 5 m in few directions: at most 51 of 2,400 in the five frames looked at.

Limits: dark rock can look like shadow. The satellite picture was straightened with a coarse ground, so edges on steep walls may be some 15 m out. Height differences under about 20 m cannot be judged.

Contains modified Copernicus Sentinel data 2021, 2023, 2024, 2025 and 2026.

## Kangchenjunga: the broad folds of the lower face (2 Jan 2027)

View of the low sun picture (15 October, from the south-east). The light and shade of the lower face was worked out from the ground model alone and with our added relief.

- The folds are in the ground model, not in what we added: pattern likeness 0.98. At 45 to 250 m width the model's slopes are 0.18 to 0.25, ours 0.01 to 0.03.
- Two thirds of that face (67 %) has no 8 m measurement and is filled from the 30 m Copernicus ground. The broad shape there is measured, but coarsely: relief of 8 to 20 m width is half as strong as on the 8 m cells (0.08 against 0.17). That is why the folds look smooth and round.
- Left as they are. Finer relief on the filled cells would be illustrative, not measured.
