# Handoff: Unreal Engine work on the local PC

This file hands the Unreal part of Summit 8000 to a Claude Code session running
on the owner's Windows PC (RTX 5090). The cloud session that wrote it cannot
reach that machine. It continues to own everything outside `summit8000/unreal/`.

## What Summit 8000 is

A route-review, hazard-review, live-tracking and weather tool for the fourteen
8,000 m peaks, shown on terrain built from real data. It is for planning,
briefing, rehearsal, logging and debrief. It never gives a go/no-go verdict.
A playable climbing game is not the goal. The owner has not used Unreal before
and wants Claude to do the Unreal work for them.

Two front ends share one data set:

1. A web operations tool (`summit8000/`, plain ES modules, built in the cloud session).
2. A photoreal Unreal Engine 5 viewer (this handoff).

Concept boards showing the intended look: https://claude.ai/artifact/HCUBorXkp1ag3YnRxmg5iJ
Research report: `reports/8000m peaks simulator research foundation.md`
(every figure in it came from search extracts and is unverified at source).

## Who owns what

- The local PC session owns `summit8000/unreal/` only. Create the Unreal project there.
- The cloud session owns the rest of `summit8000/`. Do not edit those files from the
  PC session; if something there is wrong for Unreal, note it in `unreal/NOTES.md`.
- Both push to the branch `claude/stoic-johnson-s018me`. Pull before each push.
- Add a `.gitignore` in `unreal/` for `Binaries/`, `DerivedDataCache/`, `Intermediate/`,
  `Saved/` and any large generated assets before the first commit.

## State when this was written

- Phase 1 (simulation core) was still being reviewed, so files outside `unreal/` may change.
- Nothing has been built, opened or tested in Unreal. The owner was still installing
  Unreal Engine 5 from the Epic Games Launcher (sidebar: Unreal Engine, then Library,
  then the + next to Engine Versions) and Visual Studio 2022 with the
  "Game development with C++" workload. Check both are installed before anything else.
- Epic's documentation is now for Unreal Engine 5.9 (read 2026-12-29). For 5.9:
  recommended Visual Studio 2026, minimum Visual Studio 2022 v17.14, minimum Windows SDK
  10.0.22621.0. Check the installed engine version and update Visual Studio 2022 to
  17.14 or newer if needed.

## Inputs already in the repo

- `summit8000/terrain/unreal/everest_1009.r16`: Everest heightmap, 1009 x 1009,
  16-bit little-endian, 36 km square centred on the summit (35.7 m per sample; widened
  from 32 km so the north-side base camp is inside), from Copernicus GLO-30 (30 m).
  The other 13 peaks have the same pair (`<peakId>_1009.r16`, `<peakId>_unreal.json`),
  each 32 km square.
  Each pair is centred on that peak's `lat`/`lon` in `data/peaks.json` (`lat0`/`lon0` in
  the JSON). The Cho Oyu and Manaslu pairs were rebuilt on 2026-12-29 after their
  positions went back to the listed values (Cho Oyu 28.0942, 86.6608; Manaslu 28.5497,
  84.5597): the centre, `zMinM`/`zMaxM`, Z scale and Z location in their JSON changed, so
  re-import both if an earlier copy was imported. The terrain high point near each summit
  is only recorded (`demSummit` in `data/peaks.json`, `summit.demMax*` in
  `terrain/<peakId>.json`); it is 309 m from the Cho Oyu centre and 136 m from Manaslu's.
- `summit8000/terrain/unreal/everest_unreal.json`: Landscape scale and offset values
  with the arithmetic. The Z-scale convention (range -256..255.992 units times Z scale,
  zero at mid-grey), the Z offset and the valid sizes now match Epic's Landscape
  Technical Guide and the JSON arithmetic checks out (`zScaleConventionVerified` true).
  Axis orientation is not documented by Epic (only a Flip Y Axis import option) and is
  still unverified (`axesVerified` false): confirm north after import. Also confirm
  after import that the summit sits at the centre at about 8,730 m (the DEM value; the
  real height is 8,849 m).
- `summit8000/tools/build_terrain.py`: rebuilds terrain for any peak at other sizes.
- `summit8000/data/routes/everest-south-col.json` and `data/peaks.json`: route waypoints
  (lat/lon, altitude ranges). Positions are approximate and flagged unverified.
- `summit8000/tools/previs/blender_previs_scene.py`: the Blender script behind the
  stills on the concept boards. Reference only (paths point at a scratch folder).
  Its useful ideas: sharpen the 30 m terrain, add rock-band terracing on steep faces,
  put snow where slope is under about 50 degrees, and a cloud deck near 5,500-6,400 m.

Local coordinates used everywhere: kilometres, x east, y north. The origin is `lat`/`lon` in
`data/peaks.json` (the `lat0`/`lon0` of that peak's terrain). It is only the origin of the
ground and never moves. **It is not the summit**, which can be hundreds of metres away: use the
peak's own `summit` field where it has one, or the route's `summit` waypoint, never (0, 0).
In Unreal, 1 unit is 1 cm, X is east, Y is SOUTH and Z is altitude, as built and used by every
level here. Which positions are checked is written in the data itself (`coordsVerified`, and
the sources beside each position); read it there, as it changes. Camp positions are approximate
unless their own source says otherwise.

## What to build, in order

1. Confirm the installed Unreal version and that a C++ project compiles from the command line.
2. Create the project in `summit8000/unreal/` and drive it with editor Python or
   commandlets so the owner does not have to learn the editor. From Epic's 5.9 docs
   (read, not run): full editor,
   `UnrealEditor-Cmd.exe "<project>.uproject" -ExecutePythonScript="<script>.py"`
   (needs the Python Editor Script Plugin and Editor Scripting Utilities); headless,
   `UnrealEditor-Cmd.exe "<project>.uproject" -run=pythonscript -script="<script>.py"`
   (does not load a level; call `LevelEditorSubsystem.load_level` first). Do not run
   Python through ExecCmds. `Content/Python/init_unreal.py` runs automatically at
   editor start.
3. Import the Everest heightmap as a Landscape at true scale, no vertical exaggeration.
4. Sky, sun and atmosphere for high altitude, with time-of-day control; volumetric cloud.
5. Rock, snow and ice materials driven by slope, altitude and aspect. Free scanned
   materials (Megascans via Fab) need the owner to accept the licence in their Epic account.
6. Draw the South Col route and camps from the route JSON on the terrain.
7. Render stills from the two board viewpoints (west of the Western Cwm at about 9,600 m
   looking east-south-east; above Kala Patthar at about 6,750 m looking east), look at
   them, and iterate. Show the owner and ask for their reaction to realism.
   From Epic's 5.9 docs (read, not run): Movie Render Queue from the command line,
   `UnrealEditor-Cmd.exe "<project>.uproject" <Map> -game -LevelSequence="/Game/..." -MoviePipelineConfig="/Game/..." -windowed -resx=1280 -resy=720 -log -notexturestreaming`
   (`-MoviePipelineConfig` may instead point at a saved queue asset; rendering a still
   as a one-frame Level Sequence is our inference, not Epic's wording). Alternative,
   from Epic's "Taking Screenshots" page: the `HighResShot` console command, e.g.
   `HighResShot 3840x2160`, saved to `Saved\Screenshots\Windows`.
8. Later: a free-fly review camera, weather scenarios from forecast data, the other 13 peaks.

## Known limits to keep honest

- 30 m data gives correct mountain shapes, not climbing-scale detail. Crevasses, seracs,
  rock steps and overhangs need separate meshes; the Landscape system cannot do overhangs.
- Epic documents Nanite on Landscape as a performance feature with no visual gain ("no
  visual improvement or downgrade since the source data is identical") that doubles
  streamed landscape data; tessellation comes from material displacement and needs the
  Nanite data rebuilt. The reported displacement bug with non-default Z scale is from
  forum posts only and is not mentioned in Epic's docs or the 5.9 release notes. Test
  before relying on it.
- Import accepts 16-bit PNG, .r8 and .r16 directly; a .raw file needs a same-named JSON
  sidecar with width, height and bbp. With World Partition the Landscape is split into
  streaming proxies (World Partition Grid Size, Region Size) and tiled heightmaps named
  like `filename_x0_y0.png` can be imported; Epic recommends at most 1024 Landscape
  Components and we found no other stated size limit. The Georeferencing plugin ships
  with the engine, must be enabled, uses east/north/up in a projected CRS for areas
  under some hundreds of km, and accepts any PROJ CRS string. (Epic's Landscape
  Technical Guide, heightmap import page and Georeferencing page, UE 5.9.)
- NASA HMA 8 m mosaics report heights above the WGS84 ellipsoid. HMA voids are left
  unfilled (-9999), tiles are Float32 GeoTIFF in a custom Albers projection, and a
  citation (Shean 2017, doi 10.5067/KXOVQ9L172S2) is a condition of use. Its licence
  for commercial use was not found.
- Free data only. Google photoreal 3D tiles and Bing imagery cannot be cached or shipped.
  Sentinel-2 (10 m) is the free imagery that can be used for colour, with attribution.
- Higher-resolution Khumbu data exists but is licensed for scientific or non-commercial
  use: fine for the owner's own tool, a blocker for a commercial release.
- Copernicus attribution is required wherever the terrain is shown; the exact wording in
  the terrain JSON is partly from memory and flagged.
- Do not put names of people reported killed in recent accidents into any file.
- Say plainly what was built, what was only written, and what was not tested.


## Update from the PC session (observed, Unreal 5.9.0)

- C++ compiles with Visual Studio Build Tools 2026 plus the VC 14.50 toolset (UnrealBuildTool rejects 14.51) and the .NET Framework 4.8 SDK. Visual Studio 2022 is not needed.
- Axis mapping and the draping rule are in BRIDGE.md section 9.
- Current state and re-fetch steps for licensed assets are in NOTES.md.

## What could go to free disk space, once the owner agrees

Measured 31 December 2026, about 04:20. **Nothing here has been deleted, and nothing may be without the owner's yes.** 100 GB were free; rendering does not start below 60 GB.

| What | Frees |
|---|---|
| First previews: `Renders/films/k2_first_preview`, `everest_first_preview` | 8.5 GB |
| Everest's film before the South Col one: `Renders/films/everest_final` | 5.7 GB |
| Titled frames of replaced Makalu versions: `mkA_film/titled`, `titled_Makalu_northwest_b` | 4.2 GB |
| Titled frames of replaced K2 versions: `k2_final/titled`, `titled_route`, `titled_route_b`, `titled_route_c` | 6.0 GB |
| Titled frames of the replaced Lhotse version: `lhA_film/titled` | 2.5 GB |
| Titled frames of the replaced Everest version: `evD_film/titled` (shares most files with `titled_d`, so little is freed) | 1.4 GB |
| Test takes and stills of accepted films: the small folders in `Renders/films/` | 1.0 GB |
| Old single stills: `Renders/v...` folders, look through first, some were shown to the owner | 4.6 GB |
| Replaced finished films in `Renders/movies/` (not the current five, not the clean ones) | 0.9 GB |
| Working copy left from K2's version c: `Generated/k2c` | 0.7 GB |
| **Together** | **about 36 GB** |

Keep: clean frames, depth and camera files of the current films (`Renders/films/KEEP.txt`), their newest titled frames, and `Generated/hma`, `s2`, `s2_20250302`, `dem90` (source data; getting it again needs the owner's sign-in or a long download).
The Windows page file (`C:/pagefile.sys`) was 23 GB; Windows sets its size. Whether the restart makes it smaller is not known.

## After the restart on 31 December 2026: how to carry on

Written about 01:00. The PC needs a restart: the store all open programs share for their windows ("desktop heap") is full, so Unreal and other programs die as they start on the normal desktop. The owner restarts it; nobody does it for them. Renders go on because `Tools/ue_desktop.py` gives them a hidden desktop of their own.

- **State on 31 December, 13:30: the app is built and checked** with page 98b4b3d. No C++ changed. Rebuilt levels: Shishapangma (new ground), Annapurna, Broad Peak.
  Passed: self-tests 9 of 9 in both layouts; 14 mountains open in daylight with their labels and the app's own sky; plans save, load and are there after reopening; one window on double-click; the warning shows on Live, Plan and Weather once a real forecast or track is loaded; a made-up SOS without height is named "not drawn" in the alert bar, visible in Clear, Tinted and Solid. A click on the bar opened the person in Tinted and Solid; the one try in Clear did not reach the page (test pointer, see below) and was not repeated on the bar; one real Everest forecast (raw answer in `Generated/forecast_check/`), six hours compared with an independent calculation: wind, range, temperature and local time all agree. No hour was missing in that answer, so how a gap is shown is still not tried on real data.
  The page's own tests on this PC: 938 of 945 pass. The 6 that fail come from Windows (line ends in checked-out files, and "\\" against "/" in two tests), not from the page.
- **Tests that click must put the real mouse pointer on the target.** A panel takes clicks only while the pointer is over it, so a click sent by message alone goes to the mountain behind. That was the "file window failed in one of two tries": 4 of 4 clicks lost with the pointer elsewhere, 7 of 7 good with it there (`Generated/drive/click11.py`). Nothing to fix in the app.
- **Shishapangma's web export** is in `Exports/shishapangma/` (grid, mask, JSON). The web session puts it in `terrain/hma/` together with its texts in `data/peaks.json`, which still name the old heights.
- **State on 31 December, 08:40 (before the restart).** Seven films are finished and accepted: K2, Everest, Lhotse, Manaslu, Makalu, Dhaulagiri, Gasherbrum I (`Gasherbrum_I_japanese_couloir_b`; the version without `_b` must not be used). Nanga Parbat's film (npA) ended at about 08:30: 864 clean frames and depth in `Renders/films/npA_film`; titled film `Nanga_Parbat_kinshofer`, waiting for the creative director's yes (if it is missing, run `bash Generated/np_finish.sh`). Clouds are drawn differently when a render starts in the middle, so a film that is cut off starts again from frame 0. Its titles: plan b10cd2f or later (height beside the name).
  The queue is empty and stopped. Scripts run from `Generated/jobs/`, lowest name first; done ones are in `Generated/jobs/done/`, the record is `Generated/jobs/worker.log`.
- **In the morning:** `Generated/morning.sh` holds every film from 07:10 (moved to `Generated/jobs/held/`) and stops the queue at 08:45, so that a restart from 09:00 loses nothing. Before the restart: the last line of `worker.log` must say `JOB worker stopped`, and no `UnrealEditor.exe` may be running.
- **Order after the restart** (creative director, 31 December):
  1. Health check. Shishapangma's ground first if it can share the app build (accepted; `Generated/gaptrial/`), with line and marker refitted.
  2. THE APP BUILD with the full check below; the owner is waiting for it, so it goes before stills and films.
  3. Stills, plans from abbfb8f or later (the scripts take the newest pushed and make the camera files again): Annapurna (the last one with and without dashes), Everest North Col, Shishapangma with its new opening (look at the small jagged tip on the summit; if it reads as pins, soften it), Kangchenjunga, Gasherbrum II (both), Cho Oyu (second half 300 to 350 m lower). The scripts are in `jobs/held/`.
  4. Shishapangma's new export to the web session: grid, mask and JSON together.
  5. Films as soon as a set of stills has its GO.
- **To carry on after the restart**, in Git Bash:
  1. `cd /c/Milo/summit8000/unreal`
  2. A job that was cut off: delete nothing; look at what it left in the newest `Renders/v...` folder, then copy its script from `Generated/jobs/done/` back to `Generated/jobs/`. A film starts again from frame 0.
  3. Move the films wanted from `Generated/jobs/held/` to `Generated/jobs/` (`11_makalu_film.sh` only if Makalu's film did not finish; `Renders/films/mkA_film` must then not exist).
  4. `rm Generated/jobs/STOP`, then `bash Tools/film_worker.sh` (one only, left running).
  5. Titles and music for a finished film: `bash Generated/film_finish.sh <shot> <prefix> <new movie name>`, for example `makalu mkA Makalu_northwest`. Never use an existing name.
- **Then, on the normal desktop:** pull, and build the app from the page named under "Which page" below. It shows a warning in Live, Plan and Weather that cannot be closed. The 14 faults in Live and Plan are NOT all fixed in it: the safety fixes failed part of their retest (creative director, 31 December). If the finished safety push is there by then, use that instead; the creative director will say so. Until then the app is not for tracking a real climber or for real wind decisions.
  - Which page (creative director, 31 December, last word): **98b4b3d or later on the branch. Do NOT build 2ffd8e2, 5af46b6, 7f3fb2a or ae91499.** The warning in Live, Plan and Weather must be visible.
- **The check that counts**, after the restart because that is how the owner opens the app:
  1. self-tests in both layouts;
  2. every changed level (see "Known faults to fix");
  3. plans save, load and are still there after reopening;
  4. the real file window, five tries with the clicks recorded;
  5. double-click opens one window only;
  6. import a sample track file, load a forecast, and see in the real window that the warning shows in Live, Plan and Weather.
  7. load ONE real forecast for Everest in the app, once, by the app's own button. Keep the raw answer in `Generated/forecast_check/` (not in git). For five hours write down what the page shows and what the raw answer says: wind, unit, local time; and one hour that has no value, if there is one. Send this to the creative director. The warning on Plan can only go after it.
  8. import a made-up track with an SOS from someone whose tracker gives no height. New in this page: such people are no longer sent to the host as markers; the page's own alert bar tells of them, and the bar is in `glassRects`. See that the bar shows over the Unreal picture in all three glass settings, and that a click on it works. A person without height must be named there as "not drawn".
  9. the page must reach the forecast service by itself from inside the app: this is the same one real load for Everest as in 7, not a second one.
  Then report to the creative director, before the owner opens it. Push the local commits with this build.
- `Generated/` is not in the repo: these scripts are on this PC only.

## Known faults to fix

- **Filled ground that stands too high** (checked on all 13 mountains, 31 December 2026; lists in `Generated/gapcheck/list.txt` and `list2.txt`, on this PC only). Gaps in the 8 m data are filled from the 30 m surface, lifted to meet the measured edge, and that fill can stand above anything measured. At a summit this is so only on Shishapangma. No finished film has to be rendered again for it (creative director).
  - Shishapangma: summit needle (8,046 m, fill) and the tooth 2.2 km east, 4.4 km south (6,927 m, fill over a real crest). Final trial: `Generated/gaptrial/final.py` (needs trial2.py and trial4.py run first), heights in `Generated/gaptrial/shishapangma_final.f32`, pictures `Renders/tests/shishapangma_gap_*.jpg`; summit and tooth only. To be built after the restart, then marker, line and a new web export (grid, mask and JSON together). For the sources: top of our ground 8,012 m, 15 m under the published height, because nothing measured supports more.
  - K2: a rounded knob on the right-hand skyline, 1.25 km east, 0.39 km south, 7,642 m. Put right by the same method, only there, before the K2 sunrise and clear-sky films.
  - Kangchenjunga, Gasherbrum II, Annapurna: send the visible crest places with their stills (`Generated/gapcheck/seen.py`).
- Gasherbrum I: since 30 December 2026 the ground here leaves out 49 doubtful cells (`DOUBTFUL` in `Tools/hma_terrain.py`), so its top is 8,028 m, about 10 m from OpenStreetMap's summit. The web tool's file (`terrain/hma/gasherbrum-i`) needs no change: measured on 31 December, its top is 8,013.5 m and 6 m from this one (an earlier note here said otherwise and was wrong). Labels keep the published 8,080 m.
- Levels rebuilt for film stills in the night of 30 to 31 December 2026 are also the app's levels. Before the owner opens the app: check that every changed level opens in daylight with its label on the summit, the app's own cloud and no errors, and run the self-tests. Old levels are in `Generated/keep_levels/` (Gasherbrum I's also in `Generated/keep_gasherbrum-i_ground_before/`).
- Broad Peak's level was rebuilt on 31 December with views on its real top. No Broad Peak film until its summit is settled.
- Cloud sea on K2 in low sun is one flat, evenly orange layer with a hard straight near edge, so it reads as desert. It needs broken tops and shadow between them, as on Everest. Seen 30 December 2026 at 05:00 local time in the app. Agreed with the creative director: fix when no film is waiting; it does not affect how the mountain opens.
- Never save a film's sky as the app's: film jobs save cloud and haze in the same levels. The app starts from `S8K_M_CloudApp` and fixed values (`UseAppSky` in the sky controller); `Tools/check_app_sky.py` checks this from a log.

## Before any film on the finer ground

- Everest level, skyline 12 m low at 1867 m west 3214 m south and 11 m at 259 m east 3161 m south. The height data has a sheer step of about 130 m within one 9 m cell there, and the 2.5 m grid cannot follow it. Accepted for single pictures only. Holding the relief back near the step gave 11.2 m, so relief is not the cause; pinning crest points moved ground by up to 33 m. Both were taken out.
- `Scripts/render_mrq.py` SAVES the level it renders, hidden cloud included. Use a `_Test` copy, or back the .umap up and restore it.

## The fourteen best pictures (finished 31 December 2026)

One path-traced 4K picture of each mountain with the new cloud. They are in `Renders/best/` on this PC only: `<peak>.png` (clean), `.txt` (caption), `-credit.jpg`, `_titled.png`, and `masks/`. In git are each camera and its measured share (`Exports/pictures/<peak>.json`) and the names that may be written in (`names.json`).

- **Test levels.** Everything is done in `Content/Maps/<Peak>_Test.umap`, a copy, so the app's levels and settings stay as they are. Neither kind of level is in git. The finer ground exists only in the test levels.
- **How a picture is made.** `Generated/best_specs.json` holds each view (side, distance, height, sun, cloud banks); `Tools/best_view.py` turns it into a camera and sky settings. `Generated/best.sh <view> <name> 3840 384 16` sets the sky and renders: 384 samples, 16 bounces, `r.PathTracing.CloudMultipleScatterMode=2`. About 5 to 9 minutes at 4K, about 12 with sky and mask.
- **Ground.** `Tools/fine_patch.py` and `Tools/fine_maps.py` add illustrative detail between measured points; `Tools/skyline_check.py` compares the skyline with the measured one. Results and the most any point moved are in each picture's measuring line. `Tools/names.py` lists the summits in view; a name is written only when its position fits a source.
- **Captions.** `Tools/picture_notes.py`. The share from 8 m data is measured on the ground in view, not on the whole mountain. Dhaulagiri has none.
- **Cloud mask.** `Tools/cloud_mask.sh <view> <render name>` gives `<view>-sky.png` and `<view>-cloud.png` for the overlay. Lights go off, ground and a far backdrop glow white, and the brightness left is the light that comes through the cloud. The engine draws no cloud where a line of sight runs less than about 1,000 m through the layer; such places are set to "no cloud". Known limits: a pale strip of 10 to 35 % along the horizon, and thin wisps lying on rock can be missed.
- **Snow map.** Rock in shade was taken for snow on Everest and Lhotse (about 12 % of their rock within 5 km and above 6,000 m; satellite day in March, low sun); under 0.5 % on the others. A snowy satellite day hides about half of Cho Oyu's rock and a third of Gasherbrum II's; their pictures use a drier day (`S8K_DRY`), the app does not. The other ten have not been compared with a drier day. The app is unchanged until the creative director has decided.
- **Weakest of the set:** Kangchenjunga (31 % measured, very white, perhaps a snowy day) and Dhaulagiri (30 m data only).
- Helpers in `Generated/` (`best.sh`, `pub.sh`, `rel.sh`, `titled.sh`, `appjob12.sh`, `appjob13.sh`) are on this PC only.

### Seen in the app on 31 December 2026

K2 is right with cloud on and off, and running the app does not change its level file. "Sea" shows no cloud in the opening views of K2 and Everest: the layer lies behind the mountains in front. The ring of cloud on K2 has a grainy upper edge at the left. A click on the alert bar opens the climber in Clear, Tinted and Solid; one programmed click in Clear was lost once and worked twice on repeat.
