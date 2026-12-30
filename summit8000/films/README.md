# Film overlays

`overlay.py` draws the route line, camp labels, captions and credits over clean film frames. It runs outside Unreal, so wording and style can change without rendering the mountain again.

Needs Python 3 with numpy and Pillow. ffmpeg only for `--mp4`.

```
python overlay.py --camera cam.json --plan examples/k2-abruzzi-plan.json --plates "frames/*.png" --out out --mp4 k2.mp4
```

Without `--plates` it writes transparent PNGs for an editor such as Resolve. `--frames 100:101` draws one frame for a quick look. Tests: `python test_overlay.py`.

## Camera file: one entry per frame

```json
{"width": 3840, "height": 2160, "fps": 24, "space": "unreal",
 "frames": [{"pos": [43600, 1249200, 800000], "yaw": -90.0, "pitch": -4.5, "roll": 0, "hfov": 40}]}
```

- `space: "unreal"`: position in centimetres and angles in degrees, exactly as Unreal reports them. +X east, +Y south, Z is altitude.
- `hfov` is the **horizontal** angle of view in degrees, in both 16:9 and 9:16. Unreal's CineCamera gives it as `field_of_view`; from the lens it is `2 * atan(filmback width / (2 * focal length))`.
- One entry per output frame, in order, matching the plates one to one. With motion blur, use the middle of the shutter.
- `space: "local"`: kilometres east, north and up, for previews. `look_at` may replace yaw and pitch.

The Unreal conversion agrees with the local one in the tests. It has **not** been checked against a real Unreal frame; do that with one still first.

## Plan file

- `route`: `id` as in `camp-positions/`, `start`, `end` and `draw_seconds` in seconds. Optional: `camps` (list of ids), `max_labels` (3 at most), `colour`.
- `captions`: `kind` is `height`, `note` or `credit`, with `start`, `end`, `text` and optional `y` (0 top, 1 bottom).

## What it refuses to do

- Draw a line where OpenStreetMap has none, or close the known 118 m gap on the North Col line.
- Draw a camp with no confirmed position, or one that disagrees with the ground. For K2 that removes base camp, Camp 3 and Camp 4.
- Draw parts of a route hidden behind the mountain.
- Show more than three labels, overlap them, or leave the safe area.

A camp more than 400 m from the mapped line (K2 Camp 2) appears only if named in `camps`.

## Font

Archivo, SIL Open Font License 1.1 (`fonts/Archivo-OFL.txt`), converted from the npm package `@fontsource-variable/archivo` 6.0.1.
