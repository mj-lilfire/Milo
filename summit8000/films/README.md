# Films

Order of work for every film:

1. `make_camera.py` turns a shot plan in `shots/` into one camera position per frame. Unreal and the overlay use the same file.
2. Unreal renders clean frames: no route, no text.
3. Optional AI finish. `check_ridges.py` then compares it with the clean frames. Reject anything that is not PASS.
4. `overlay.py` adds the title, route, labels and credits, over the Unreal or the AI-finished frames. Always last.

```
python make_camera.py shots/k2-first.json --out build
python check_ridges.py --camera build/k2-first-16x9-camera.json --peak k2 --original "clean/*.png" --finished ai.mp4 --report ridges.json --pictures marked
python overlay.py --camera build/k2-first-16x9-camera.json --plan shots/k2-first-16x9-plan.json --plates ai.mp4 --out out --mp4 k2.mp4
```

Before rendering, `check_text.py CAMERA PLAN` makes sure no caption covers the route or a label; `--fix` moves the notes to a clear place.

## Shot plans

`shots/k2-first` (28 s) and `shots/everest-first` (24 s) are single moves, each with ready overlay plans in both shapes. `shots/k2-first-far` keeps 7 km from visible rock in both shapes; choose between it and `k2-first` when real frames exist. `shots/everest-first-far` is the same film from further away, with no visible rock nearer than 8 km; use it until close Everest surfaces are good enough. `shots/everest-final-1` to `-4` (also 8 km or more) make the 80-second film; `film_starts_at` gives each shot's place in it.

Each plan holds camera keys, sun direction and height, and a note for the cloud. Bearings and kilometres are from the summit; heights in metres above sea level; `look` is kilometres east and north of the summit, then metres. `--check` reports speed, height above ground, whether the summit is in frame and clearly highest, how much of the line is visible, the distance to the nearest rock in frame, how much sky is left, and in how many pieces the line shows. `one_piece_from` and `least_sky` turn the last two into requirements. A plan with `nearest_rock_km` fails if anything comes closer.

The K2 height sits in the sky beside the letters, so the same plan works with or without cloud; the `clear-sky` plans are now identical in text and kept so existing commands work.

K2's sun (113 degrees, 27 high) stands for about 08:05 Pakistan time on 25 September.

**Cloud matters for K2:** the bank has to sink below 5,100 m before the line starts at 15 s, or it hides the route.

## The series: one film per mountain

`films.json` holds one short description per film; `films.py ID` writes the shot and both overlay plans from it. `scout.py PEAK ROUTE` measures several hundred camera positions and lists the best. `test_still_seconds` in each shot names the frame to render first.

### Dashed lines

Solid is always a mapped OpenStreetMap line. Dashed is our approximation, from `approx/`, and the overlay writes "Approximate, not mapped" beside it by itself. Wider gaps mean least certain. `approx/ROUTE.anchors.json` records why each section goes where it does, its sources, and how sure it is; `approx.py` joins the anchors over the ground and stops if an anchor's height disagrees with its description by more than 150 m. `cols.py` finds passes exactly. No published map or drawing is traced. **These files must not be copied to `data/routes` or the app.** Camp heights are not printed beside a dashed line.

Breaks in any line shorter than 160 m are closed: they are bumps in the ground, and would make a mapped line look dashed.

### Filled ground

`check_fill.py CAMERA.json` reports how much of each frame is filler (no 8 m survey, only the smooth 30 m model) and how near it is. Filler nearer than about 12 km looks melted. The films keep it under 6% of the frame; a longer lens from further away is usually the answer.

### Parts of the route behind the mountain

By default they are not drawn. With `"hidden": {"strength": 0.35}` in a plan's `route`, they are drawn as a faint line in the same colour with no dark edge, and the plan must carry a caption of kind `faint`, "Faint line: behind the mountain", which shows only while there are any. Solid still means mapped and dashed still means not mapped, so a hidden, unmapped part is faint and dashed. Optional `start` delays the faint parts. In `films.json` it is the film's `hidden` field. Off for K2.

### Turning shots

`"arc": [from, to]` in `films.json` turns the camera about the summit between two bearings in one sweep that starts at half speed, so it is felt at once, and settles at the end. `arcs.py FILM` measures every bearing around the mountain to find sweeps that stay clean. `make_camera.py` reports the turn and how fast the near ground glides (limit 9% of the picture a second; the finished K2 film is about 6%). `test_stills_seconds` names the start, middle and end stills. `when_end` moves the sun during the shot.

`cloud_layers` places the cloud: a wedge about the summit with compass bearings `from`/`to`, `inner`/`outer` distance in km, `base` and `top` in metres, an optional `top_9x16` for the phone render only, `amount` (0 to 1) and `density` (1 solid, about 0.04 mist). `top` is the highest billow: most tops reach 65 to 100% of the depth. `cloud_room.py FILM` checks that it is in the picture at all three stills and not over the route.

## Sunrise film and `sun.py`

`sun.py PEAK DATE FROM TO` gives the real sun direction for each five minutes and how much of the visible ground it reaches at each height. `shots/k2-sunrise` (17 s, no route) uses 25 September, 05:46 to 06:02 at K2: the upper mountain is lit and the valley is still in shadow. The camera file carries the sun for every frame; if Unreal cannot animate it, use `sun_if_fixed`. Midsummer does not work from the south, because the sun rises too far north.

## AI-finished frames

- The plates may be a video file. `--plate-fps` and `--plate-start` line up a clip with another frame rate or a later start. A resized clip is accepted; a changed shape is refused.
- `check_ridges.py` allows 3 pixels of movement on a 1920-wide frame and fails a clip when more than 8% of ridge points exceed it. PASS, FAIL and CANNOT JUDGE are the only answers; too much cloud gives CANNOT JUDGE, which is not a pass.
- It measures ridges only. It does **not** notice invented rocks, camps, people or buildings, melted textures, or flicker between checked frames. Someone still has to watch the clip.
- Seven known cases, including a summit pushed up 10 pixels, are judged correctly (`test_check_ridges.py`). It has not been tried on a real AI clip.
- A film with an AI finish needs the platform's AI label and an on-screen note.

# The overlay script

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

Checked by the creative director on two real Unreal frames on 30 December 2026: the summit marker fell within about 6 pixels at 1920 wide (K2) and 4 pixels at 3840 wide (Everest). Summit dots now sit on the terrain's own highest point; the label keeps the published height.

## Plan file

- `route`: `id` as in `camp-positions/`, `start`, `end` and `draw_seconds` in seconds. Optional: `camps` (list of ids), `max_labels` (4 at most on wide films, 3 on tall), `colour`.
- `title`: `text`, `start`, `end`, `reveal`, `width` (share of the frame), `foot` (height of the letters' feet, 0 top), `light` (`sunset` or `day`), and `style`: `wide` or `tall`. Without `style` every film uses `LETTERING` near the top of `overlay.py`, now `tall`.
- The title hides behind the mountain using the terrain's own skyline. Cloud in front of the letters needs `--mattes`: a black and white frame for each camera frame, white where the sky is clear. A plan with `"plume": true` in its title must have them, and `overlay.py` stops without them.
- `"with_line": true` on a caption holds it back until the route line is in the picture. `"climbing_order": true` on the route makes a higher camp wait, up to 5 s, for a lower one about to come into view.
- `neighbours`: a list of `name`, `lat`, `lon`. Names a higher or better known mountain beside the subject, small and quiet, after the title until the credits.
- `summit_label`: `text`, `start`, `end`. Keeps the mountain's name on its summit after the route fades. Use it whenever another summit stands higher in the frame.
- `captions`: `kind` is `height`, `note` or `credit`, with `start`, `end`, `text` and optional `y` (0 top, 1 bottom). `"y": "auto"` puts the line on the darkest, calmest strip in the lower part of the frame; it needs `--plates`. `ink` sets the text colour: use it only over bright cloud.
- When the camera file lists the sun, the letters are slightly warmer on the sun side.

## What it refuses to do

- Draw a line where OpenStreetMap has none, or close the known 118 m gap on the North Col line.
- Draw a camp with no confirmed position, or one that disagrees with the ground. For K2 that removes base camp, Camp 3 and Camp 4.
- Draw parts of a route hidden behind the mountain.
- Show more than four labels on a wide film or three on a tall one, overlap them, or leave the safe area.

A camp more than 400 m from the mapped line (K2 Camp 2) appears only if named in `camps`.

## Font

Archivo and Anton, both SIL Open Font License 1.1 (licence files in `fonts/`), converted from the npm packages `@fontsource-variable/archivo` 6.0.1 and `@fontsource/anton` 6.0.1.

The slow tests can be split: `PART=0/4` to `PART=3/4` in four processes together cover every film.

Sources: put facts in our own words. No word-for-word quotations from websites in any file here. Do not read ExplorersWeb, alanarnette.com, the American Alpine Club or similar sites by script; see the creative director's rule of 30 December 2026.

A `marks` entry in an approx file names a mapped pass. With `say` (for example "about 6,600 m") it is a described camp on our own dashed line: hollow ring, and the words shown as given.


When to dash and when to leave a gap (creative director, 30 December 2026): dashed if the possible ways start and end at the same places and lie within 500 m of each other (a firm limit), with the true size of the doubt in the caption; otherwise a gap.

Credits: the ground uses glacier outlines from OpenStreetMap, so it is credited in every film and picture, clean ones included: "Glaciers: © OpenStreetMap contributors." The satellite credit reads "contains modified Copernicus Sentinel data YEAR". "Route and glaciers" only where a solid line is drawn. Where everything is dashed: "Dashed route: our approximation, not mapped.", and OpenStreetMap is credited for the points it gave (`from_map` in films.json), or for the glaciers alone if it gave none.

Titles: at most 35 % of the letters may be hidden, and nothing by other mountains. `title_check.py` tests this with the distant ranges in the scene (`../terrain/ring`, out to 150 km), which the other checks here do not have. In practice the opening camera stands at or below the summit.
Names: no name box may lie on the route line, change side or blink; tested for every film.

No other summit above 8,000 m may be cut off by the edge of the picture while it stands within a third of the width of the subject (`title_check.py`, tested for every film). One that rises above the subject is named, small, while it stands clearly apart.

## Single pictures

`python picture.py PEAK --camera ../unreal/Exports/pictures/PEAK.json --picture IN.png --matte SKY.png --clouds CLOUD.png --out OUT.png --json NOTES.json` draws title, height, neighbours' names, route, camps, caption and credits on one still, and places all of it by itself. Under the height stands the name of the route, where a line is drawn. No text lies on a named summit or its upper face; caption and credits are one small text without a box, dark where the picture below is evenly bright; the caption explains only what can be seen. Where the hidden part of a route is more than three times as long as the visible part, it is left out and the caption says "Most of the route is on the other side." Exit code 0 = everything placed, 3 = title or height found no room. Rules as in the films; if less than about an eighth of the route in the picture is in clear view, no line is drawn and the caption says that the usual route is on the other side. Broad Peak: the line ends where the map ends, no summit marker.

Cloud masks (`--clouds`, films and pictures): white = cloud hides the ground. The line, camps and names stop where cloud hides 40 to 50 % or more. For films one mask per frame, or fewer, evenly spread from the first frame to the last.

Titles, films and pictures: no letter may lose the part that tells it from another one (L without its foot reads as an I, E as an F, R as a P); `title_check.misread`. In films this counts when a title is misread for more than half of the time it stands, or in its last clear second (`title_check.wrong`); the place of the title is then moved with `title_at` in `films.json`, the camera stays as it is. Pictures with less than half of their ground from 8 m data say so in the credit (`--measured`, or read from the camera file or the caption file beside the picture).

Ground repaired in the Unreal scene after a line was made: `python ground_check.py FILM` says how far the line would be off. Frames rendered on the repaired ground: run `overlay.py` with `--repaired-ground`, then the line lies on it. Needed for K2, Broad Peak and Gasherbrum II (5 to 9 pixels at 1920), harmless for the others. `S8K_REPAIRED=1` runs the tests on that ground.

When the cloud masks of a film are there, before its titles are drawn: `python cloud_note.py --camera CAMERA --plan PLAN --clouds "masks/*.png" --out NEW-PLAN` (with `--repaired-ground` for new films). It measures which kinds of line the cloud leaves in view, takes out sentences about lines that never show, adds "No line where cloud hides it." where that is so, and writes the plan to use. Order on the PC: `film_masks.py`, `ridge_masks.py` (so that cloud far behind a crest does not cut a line lying on it), `cloud_note.py`, `overlay.py`.

The label "Approximate, not mapped" chooses one place for the whole time it is up: in the sky or over far country beside the ridge if there is room, on the mountain last. `approx_side` in films.json still forces a side.

With `--repaired-ground` the line also takes its heights from `unreal/line_heights.json` on the six routes where our copy of the ground is more than 15 m off the filmed one. After changing one of these routes, run `python ../unreal/Tools/line_heights.py` on the PC; until then the overlay stops with a message.
