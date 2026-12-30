# Unreal notes (local PC session)

## Handover state, 2026-12-30 afternoon - read this first

Priorities from the owner: the fly-through films, at the quality of their K2 photo; then the combined
app. The creative director session keeps the ranked list in `summit8000/direction/`.

**Seen in renders and good**
- Snow follows the satellite: terrain and warped noise may move the snow edge by about 40 m at most
  (`edgeShift`; the noise is ILLUSTRATIVE and stops the 10 to 20 m satellite edge looking like round blobs close to.
  See in `Scripts/build_scene.py`). Before that the shader stripped mapped snow off steep faces.
- Rib and gully detail, 8 to 60 m, shading only. ILLUSTRATIVE, not data. Close views (under about 8 km)
  are still soft on near slopes with rounded snow edges; films keep their distance.
- Own cloud material `S8K_M_Cloud` (`Scripts/s8k_clouds.py`) with looks Clear, Wisps, Collar, Sea,
  ClosedIn (`AS8KSkyController::SetCloudLook`). Only K2 and Everest have it so far.
- K2 final: `Renders/movies/K2_final_titled.mp4`, 28 s, accepted. Plates, camera and depth in
  `Renders/films/k2_final/` - KEEP, it is the source for the AI test. Delete no film folder without asking.
- Combined app: built from 903bfee; both layouts and a run opened on the Hazards tab pass 8 of 8
  at about 140 frames a second. `Tools/app_tests.sh` runs both and closes only its own windows. Not tested by hand:
  clicking in open lists, the Tinted setting, keys and mouse.

**Terrain corrections today**
- `Tools/hma_terrain.py` drops small islands of 8 m data whose offset disagrees with their surroundings.
  They had grown into smooth false towers in the gap fill (Gasherbrum I, 120 m, at x 0.48 y -0.21 km).
  All thirteen squares are re-merged; only K2's and Everest's LEVELS are rebuilt on it.
- `Tools/despike.py` also removes obelisks and single-cell pins. Gasherbrum II's built summit is now
  8,013 m (the table below says 8,035; that was one stray cell). Broad Peak's summit point is now the
  mapped one, 8,020 m.

**Film pipeline**
1. `films/make_camera.py shots/<shot>.json --out build` (film session's plans)
2. `Tools/look_test.sh <peak> <name> <shot>` sets the sky and renders a still to `Renders/tests/`
3. `S8K_CAMERA_FILE=... S8K_SAMPLES=32 S8K_FLY_QUALITY=mblur Tools/film.sh <peak> <plate>`
   writes frames, 16-bit depth and per-frame camera to `Renders/films/<plate>/`
4. `Tools/finish_film.sh <plate> shots/<plan>.json <output>` adds title, route, credits and music
- Quality test, 48 samples: `mblur` steadiest on the mountain; `nfor` cleaner sky but speckle in shadow.
  Finals: `mblur` with 96 samples. `nfor+mblur` at 96 still speckles in shadow and cloud (tested). `Tools/flicker.py` measures it.
- Depth is verified: K2's summit reads 11,878 m against 11,904 m expected. It holds terrain, not cloud.
- `Tools/preview_view.py` draws any camera from the height data in about 25 s, without Unreal.

**Traps**
- Lights saved as Stationary do not turn while the viewer runs. The sun is now made Movable in
  `S8KSkyController::Apply`; in the first app build exposure followed the clock and the light did not.
- The render queue drops the depth material if the main pass is off. ffmpeg clips depth to 1 if the
  pixel format is converted; read `gbrapf32le` as it is.
- A viewer window open on a level blocks saving it; any open viewer blocks a C++ build.
- `film.sh` refuses to start under 95 GB free. A film folder is about 4 GB. The planned AI model is 75 GB; nothing is to be
  downloaded before the owner confirms.
- Everest's satellite scene ends 1 km short of the east edge. That strip is patched from Makalu's map (26 April 2024), and
  mirrored (invented) in the north. `Tools/check_sat_edges.py` finds this fault; no other peak has it.
- `S8K_ANIMATE_SUN=1` follows the plan's per-frame sun; exposure stays fixed so a dawn brightens.

**The job now: one film for each mountain** (owner's request; list and rules in `summit8000/direction/ROUTE-FILMS.md`).
Every level except Everest still needs the newest snow edges; the eleven other than K2 also need today's terrain and cloud.
Rebuild each just before its film: one still with the route drawn on (`Tools/title_still.sh`), the director approves it,
then the full render. Order: Everest South Col final, K2 clear sky, Manaslu, K2 sunrise, Lhotse, Broad Peak, the rest,
Everest North Col last. Scripts for the running queue are in `Generated/queueNN.sh` (not in git).
- `Tools/trace_ridge.py` traces a ridge crest for the dashed lines: K2 and Broad Peak are in `Tools/ridges/`. FILMS ONLY,
  never the app. K2's Camps 1 to 3 on OpenStreetMap are one mapper's estimates, so passing close to them proves little.
  Gasherbrum II failed (wrong ridge); Gasherbrum I was not tried.
- Hazard areas on K2 between Camp 2 and the Shoulder are NOT CHECKED, not clear: Camp 3 is not placed. The next app build
  (41241e1 or later) says so on screen; wait for the director's word that the web side is in.
- Still to improve: pale rubble foreground on K2, softer glacier edges, near-ground detail, specks in the live dawn cloud.

**Waiting on the owner** (asked in the director's session): the AI download and its supporting software.

**Blocked**: Khumbu lidar (host's new-account hold, up to three weeks); Manaslu and Dhaulagiri summits
(no 8 m data).

## All fourteen peaks built, 2026-12-30 (early morning) - read this first

Thirteen levels exist (Lhotse is inside the Everest level, by the owner's decision). Each was built
and rendered four times overnight, with reviews of every still between rounds. Latest stills are in
the newest `Renders/vNNN` folders (not in git); each folder has a `manifest.json` with the credits.

Rebuild one peak: `S8K_SKIP_PREP=1 S8K_PLUME=1 bash Tools/build_peak.sh <peak>` (add `S8K_FAST=1`
to keep the terrain already imported). All of them: `Tools/build_all.sh`. Logs: `Generated/logs/`.

### What is real, what is approximate, what is illustrative (every peak)

- Real: ground shape from the NASA HMA 8 m DEM (Shean 2017, doi:10.5067/KXOVQ9L172S2) where it has
  data, Copernicus GLO-30 in the gaps; snow and bare-rock extent and the colour tint from one
  Sentinel-2 L2A scene (date in the table); glacier outlines from OpenStreetMap; the far ring from
  Copernicus GLO-90.
- Approximate: rock unit colours and altitudes. They come from `research/geology_units.json`, which
  flags each value sourced or estimated; the numbers that turn a described colour into a shade are
  mine. The layering pattern inside a unit is generated.
- Illustrative, not data: the fine snow edge (runnels, flutes, ledges) below the 10 m satellite
  pixel; crevasse and ice-cliff shading; snow surface texture; vegetation colour low down; ridge
  shading and snow patches on the far ring; the summit plume; cloud. Camera positions are my choice.
- Not built: icefalls, seracs and crevasses as separate geometry (shading only); routes and camps;
  fly-throughs and music.

### Per peak

Built summit is the highest built ground within 1.5 km of the square centre. "8 m share" is the
part of the 32 km square that has real 8 m data; the rest is 30 m data and looks softer.

| Peak | Built summit / true (m) | 8 m share | Sentinel-2 date | Geology confidence | Known wrong |
|---|---|---|---|---|---|
| Everest (with Lhotse, Nuptse) | 8842 / 8849 | 98.8% | 2025-03-02 | high | Kala Patthar views sit close under dark foreground slopes |
| K2 | 8609 / 8611 | 87.5% | 2025-07-05 | medium | - |
| Kangchenjunga | 8585 / 8586 | 50.2% | 2024-05-03 | medium | Half the square is 30 m data: dimpled snowfields |
| Makalu | 8461 / 8485 | 91.0% | 2024-04-26 | medium | Summit 24 m low |
| Cho Oyu | 8189 / 8188 | 97.4% | 2025-04-21 | low | - |
| Dhaulagiri | 8138 / 8167 | 12.2% | 2024-04-29 | medium | Almost all 30 m data: rounded, summit 29 m low |
| Manaslu | 8037 / 8163 | 75.7% | 2025-03-25 | low | No 8 m data at the summit: 126 m low, summit horns missing |
| Nanga Parbat | 8118 / 8126 | 77.2% | 2025-07-05 | medium | - |
| Annapurna I | 8095 / 8091 | 39.2% | 2024-04-29 | medium | Mostly 30 m data: south face softer than it should be |
| Gasherbrum I | 8059 / 8080 | 79.8% | 2025-07-05 | medium | Summit 21 m low |
| Broad Peak | 8023 / 8051 | 83.7% | 2025-07-05 | medium | Summit 28 m low |
| Gasherbrum II | 8035 / 8034 | 80.4% | 2025-07-05 | low (rock type assumed) | - |
| Shishapangma | 8046 / 8027 | 95.0% | 2024-04-26 | medium | Built 19 m high (8 m data against the surveyed height) |

### Terrain fixes made tonight (matter to the web tool too)

- The 8 m merge used to throw away real summit data wherever the 30 m surface disagreed, leaving
  summits up to 217 m low (Makalu). `Tools/hma_terrain.py` now judges 8 m cells against their own
  neighbours. The 30 m source under `terrain/unreal/*.bin` has the same low summits.
- `Tools/despike.py` removes false needle towers (110 m or more above everything 64 m away) that
  the 8 m data has in the Karakoram: 1 in the K2 square, 2 Broad Peak, 6 Gasherbrum I,
  10 Gasherbrum II, 1 Cho Oyu, 4 Shishapangma.
- `Tools/fine_maps.py` bakes per-pixel normals, fine curvature and distance to the satellite snow
  edge from the 8 m heights; the material uses them for the snow line and rock shading.

### Still open

- No data finer than 8 m anywhere, so close views of icefalls stay soft. Free 2 m NASA data exists
  for the Khumbu only; K2 has nothing free that is finer (see `research/fine_data_sources.md`).
- Manaslu and Dhaulagiri summits need a better source than either DEM.
- Everest's material was changed tonight (shared layering code) and re-rendered; compare with the
  earlier Everest stills before treating it as better.

## Update, 2026-12-29 (night) — read this first; parts of the section below are superseded

Terrain source is now real 8 m data for Everest:

- `Tools/hma_terrain.py <tile.tif> everest` resamples the NASA High Mountain Asia 8 m DEM
  (HMA_DEM8m_MOS v1, tile 677; needs a free NASA Earthdata login to download) onto the 4033 grid
  over the cloud session's 36 km square. The tile is in a custom Albers Equal Area projection
  (standard parallels 25 N and 47 N, origin 36 N 85 E, WGS84); the forward projection is coded by hand.
  Result: 98.5 % of the square is real 8 m data; gaps and rejected blunders are filled from GLO-30.
  A vertical offset of 25.33 m between the two sources was measured from the data and applied.
  Highest point 8,842.2 m, 28 m from the grid centre (true summit 8,849 m; GLO-30 gave 8,739 m).
  The largest gaps are on the steep walls just south and south-east of the summit.
- **Vertical reference of the result:** the HMA tile is in WGS84 ellipsoidal heights and GLO-30 in
  EGM2008 orthometric heights. The 25.33 m offset moves the 8 m data onto GLO-30's reference as
  measured on gentle ground in this square, so the result is approximately EGM2008 orthometric.
  It is a single constant, not a geoid model, and 8,842.2 m is a DEM value, not a surveyed height.
- Hero-shot findings (passes 23 to 26): the procedural icefall mesh is now left out
  (`S8K_NO_ICEFALL=1`; rename `Generated/everest_4033_sunk.f32` away so the Landscape is not sunk),
  because the real 8 m glacier surface looks better than the invented one. Snow cover: an early
  brightness gate misread shadowed snow as rock (fixed in `Tools/satellite.py`); the SWIR band is
  20 m, so the satellite snow is now a soft prior and the 8 m slope sets the exact snow line.
- Sky and snow findings (passes 27 to 32): ExponentialHeightFog is removed. It is a flat slab and
  drew a hard band above the curved horizon from 9 km up; haze now comes from the atmosphere's Mie
  scattering (`haze` in the presets is the Mie scale). The snow map uses the Sentinel-2 scene of
  2025-03-02 (`Generated/s2_20250302/`, sun about 50 degrees up; run `Tools/satellite.py` with
  `S8K_S2=s2_20250302 S8K_S2_YEAR=2025`): NDSI at 20 m is a soft prior and the 10 m visible bands
  place the edge (bright = sunlit snow, dim and blue = shadowed snow). Credit for that scene:
  "Contains modified Copernicus Sentinel data 2025". `Scripts/cloud_sweep.py` renders one view under
  a list of cloud settings. Observed ceiling: convincing from about 10 km and beyond; closer than
  that the 10 m snow map and 8 m terrain show as blob-shaped rock patches and smooth slopes.
- Engine setup findings (passes 33 to 38): the project had been running at the SM5 feature level.
  `Config/DefaultEngine.ini` now targets `PCD3D_SM6` with `r.RayTracing=True` and
  `r.PathTracing=True`; ray tracing reported "not supported by current RHI" until SM6 was set.
  Nanite also needs SM6, which is the likely reason it drew a reduced fallback mesh earlier
  (not re-tested since). Path-traced stills: `S8K_PATHTRACE=1 S8K_SAMPLES=128` with
  `Scripts/render_mrq.py`; it needs `r.RayTracing.Culling=0` (or the 150 km ring is culled to
  black) and `r.PathTracing.EnableReferenceAtmosphere=1`. Pass 38 is the best frame so far.
- C++ (compiles; `Source/Summit8000/`): `AS8KSkyController` drives sun position (latitude, day of
  year, local solar time), exposure, cloud amount, cloud base and depth, and haze, live;
  `Scripts/apply_sky.py` sets it from `S8K_DAY`, `S8K_TIME`, `S8K_CLOUD`, `S8K_HAZE`.
  `AS8KFlyPawn` and `AS8KGameMode` give a free-fly camera; `Scripts/setup_game.py` sets the game
  mode and a PlayerStart at Kala Patthar; `Fly.bat` launches it. A headless run confirmed the
  pawn spawns; the controls have not been flown by a person. In Git Bash pass the map as
  `Everest` with `MSYS_NO_PATHCONV=1`, because `/Game/...` is rewritten to a Windows path.
- `Scripts/build_plume.py` adds a summit plume as three translucent shells blowing east
  (`S8K_PLUME=0` removes it). In pass 39 it shows only as a small puff beside the summit from
  Kala Patthar and is invisible in the wide view: not yet convincing, needs a different approach.
- `Tools/hma_web_export.py` writes `summit8000/terrain/hma/<peak>.bin/.json` for the web tool
  (HMA 8 m area-averaged to 2305 nodes, GLO-30 fill mapped in the JSON, no synthetic detail).
  Only Everest is built; the other 13 wait for the cloud session's verdict on the trial.
- `Tools/detail_terrain.py` uses that file when present and then adds NO synthetic detail; it only
  bakes the masks. Without it, it falls back to the synthetic-detail path described below.
- Tiles for all 14 peaks are downloaded to `Generated/hma/` (git-ignored): 677 Everest, Lhotse,
  Makalu, Cho Oyu; 371 K2, Broad Peak, Gasherbrum I and II; 678 Kangchenjunga; 641 Dhaulagiri,
  Annapurna I; 642 Manaslu; 369 Nanga Parbat; 676 Shishapangma. Only Everest is processed.
- Citation: Shean, D. (2017). High Mountain Asia 8-meter DEM Mosaics Derived from Optical Imagery,
  Version 1. NASA NSIDC DAAC. doi:10.5067/KXOVQ9L172S2

Other additions since the section below was written:

- `Tools/satellite.py`: Sentinel-2 L2A (2024-12-17, tiles 45RVL and 45RVM, Earth Search STAC,
  no account) reprojected with the terrain tool's lat/lon formula and a hand-coded UTM 45N
  projection. Gives snow cover (NDSI) and a rock tint; a dry winter scene, so snow is near its
  yearly minimum. Credit required wherever shown: "Contains modified Copernicus Sentinel data 2024".
- Megascans (Fab Standard License, free): 14 surfaces are in the owner's Fab library; five 4K
  texture sets are unpacked in `Megascans/` (git-ignored, re-download from Fab; never commit:
  the repository is public). `build_scene.py` samples Layered Rock Cliff colour and normal and
  Fresh Windswept Snow normal, triplanar, at 170 m and 1,150 m tile sizes.
- `Scripts/render_mrq.py`: 4K stills through Movie Render Queue (32 temporal samples, AA off,
  warm-up frames). This is the render path to use; `render_stills.py` is the old preview.
- `Scripts/build_scene.py` takes a lighting preset from the `S8K_LIGHT` environment variable
  (clear_morning, clear_afternoon, late_afternoon, golden_hour). Note: the engine cloud material's
  `Cloud_GlobalCoverage` is higher = more cloud (measured with `Scripts/cloud_sweep.py`; an earlier
  note here said the reverse and was wrong).
- `Tools/outer_terrain.py` and `Scripts/build_outer.py`: a ring of real terrain out to 150 km
  from Copernicus DEM GLO-90 at 250 m, lowered by Earth curvature. **Scenery only: not for route,
  hazard or line-of-sight use.** Same Copernicus DEM attribution as GLO-30. Open problem: its
  non-snow ground renders dark navy and faceted; brightening the material, writing smooth
  normals and weakening cloud shadows did not change it. Cause not found.
- `Tools/ice_features.py` / `Scripts/build_ice.py`: procedural Khumbu Icefall mesh; Nanite must
  stay off for it (Nanite drew a 10,000-vertex fallback). Plausible, not surveyed.
- `research/`: imagery and appearance research for the other 13 peaks. Rock colours in both
  reports were not checked against photographs.
- `BRIEF.md` holds the production brief and the baseline taken from the Mt Taranaki reference film.

Known open problems: outer ring look; cloud is sparse puffs, no cloud sea; little depth haze;
low sun is not warm; snow edges are 10 m satellite pixels; no foreground; free-fly navigation,
route overlay, fly-throughs, music and the embedded web panel are not started.

## Status, 2026-12-29 (late evening)

Built and run on this PC:

- Unreal Engine 5.9.0 at `C:\Users\matth\Epic Games\UE_5.9`.
- **C++ compiles.** `Build.bat Summit8000Editor Win64 Development -project=...` succeeds and the
  editor loads `UnrealEditor-Summit8000.dll`. It needed two additions to Visual Studio Build
  Tools 2026 (18.7), which is enough on its own; the full IDE is not required:
  `Microsoft.VisualStudio.Component.VC.14.50.18.0.x86.x64` (Unreal bans MSVC 14.51) and
  `Microsoft.Net.Component.4.8.SDK` with its targeting pack (otherwise "Could not find NetFxSDK install dir").
  The module is an empty stub so far.
- `Tools/detail_terrain.py` (system Python, numpy/scipy/Pillow): upsamples the 30 m heightmap
  to 4033 x 4033 (7.94 m) and adds rock ribs, cliff bands and flow-carved gullies, then bakes
  snow, glacier and cavity masks. **The added detail is synthetic.** Largest height change 46.5 m;
  the summit keeps its source height. Output goes to `Generated/` (not in git).
- `Scripts/import_terrain.py`: builds the Landscape in `/Game/Maps/Everest` from that terrain
  (32 x 32 components, 2 sections, 63 quads, 793.65 cm per quad, Z scale 1027.267), or from the
  30 m `.r16` if `Generated/` is empty. Heights are written as world centimetres with
  `LandscapeEditorSubsystem.set_heightmap_data`, so Z in the level is altitude above sea level.
  Checked after import: centre sample 8,737.8 m, maximum 8,738.2 m, minimum 3,678.6 m.
- `Scripts/build_scene.py`: sun (110,000 lux, from the south-south-west), sky atmosphere, sky
  light, volumetric cloud, manual exposure, and `M_S8K_Terrain`: rock units on a bedding plane
  dipping north, Yellow Band, leucogranite sheets, wind-stripped rock, blue ice, snow from the baked mask.
- `Scripts/render_stills.py`: renders the two board viewpoints to `Renders/` (not in git)
  through a SceneCapture2D. This is a preview path, not final quality. Four passes so far;
  the stills are recognisably Everest-like terrain but soft and short of the quality bar.
- `RESEARCH.md`: digest of the technique and appearance research.

Not built or not tested:

- Movie Render Queue output, the Path Tracer, Nanite, satellite colour, real 8 m elevation data,
  Megascans surfaces. All recommended by the research; none started.
- The route, camps, fly-throughs, music, and the embedded web panel (`BRIDGE.md`) are not started.
- The level file is 116 MB, over GitHub's 100 MB limit, so `Content/Maps/Everest.umap` is in
  `.gitignore`. Rebuild it with `detail_terrain.py`, `import_terrain.py`, then `build_scene.py`.

Ice geometry (started 2026-12-29, not yet acceptable):

- `Tools/ice_features.py` generates the Khumbu Icefall and lower Western Cwm as a separate
  1.5 m mesh (about 3.8 million triangles) with procedural transverse crevasses and Voronoi
  serac blocks, and writes `Generated/everest_4033_sunk.f32`, the terrain lowered under the ice
  so the two surfaces do not fight. All of it is plausible, not surveyed. The footprint comes
  from approximate base camp and Camp I coordinates.
- `Scripts/build_ice.py` imports the OBJ as `/Game/Generated/S8K_SM_Everest_Icefall`, enables
  Nanite, applies `S8K_M_Ice` and places it. Observed: the OBJ importer negates Y, so the actor
  is scaled (1, -1, 1). Placement checked from the actor bounds.
- **Problem:** in the SceneCapture stills (`Renders/v005` to `v007`) the icefall renders as long
  flat shards. The imported mesh reported only 10,473 vertices at LOD0, so what is drawn is
  Nanite's reduced fallback mesh, not the full geometry. Setting the Nanite fallback to 100 %
  with `StaticMeshEditorSubsystem.set_nanite_settings` did not change the render. Not yet known
  whether SceneCapture2D draws the fallback instead of Nanite, or whether the fallback was not
  rebuilt. Next checks: read the vertex count after the settings change, render through Movie
  Render Queue, and try the mesh with Nanite off.
- Still a heightfield: no overhangs yet. Overhanging seracs, cornices and pinnacles need real
  3D meshes (Geometry Script from Python, or Blender).

How the scripts are run:

- Scripts that finish in one go: `UnrealEditor.exe <uproject> -ExecutePythonScript=<script> -unattended -RenderOffscreen`.
- Scripts that need frames to pass (rendering): `-ExecCmds="py <script>"` without `-unattended`;
  the script quits the editor itself. `-ExecutePythonScript` exits as soon as the script returns.
  `take_high_res_screenshot` wrote nothing offscreen.
- The editor will not start if `Source/` exists and cannot be built, and it caches that in
  `Intermediate/Build` and `Intermediate/TargetInfo.json`.

Owner requirements added 2026-12-29:

- Quality bar: at or beyond the Mt Taranaki 1:1 replica, the NASA-data Unreal scene and
  the OXYGEN II film that were linked as references. "As perfect as possible."
- Atmospheric cinematic fly-throughs, with royalty-free atmospheric music.

## Answers for the cloud session

Observed on this machine, not from documentation:

- **Axes.** +X is east and +Y is south when the heightmap rows are written in file order
  (row 0 = north). Checked in the source data: Lhotse appears as an 8,417 m peak at row 600,
  column 525, about 3 km south and slightly east of the centre, which matches the real layout.
  So local kilometres (x east, y north) map to Unreal as X = x * 100000, Y = -y * 100000.
- **Z convention**, from the 5.9 Python docstrings of `LandscapeEditorSubsystem`: scale X and Y
  are the size of one quad in cm; the representable range is Location.Z +/- 256 * Scale.Z;
  stored values are 32768 + (Height - Location.Z) * 128 / Scale.Z. This matches the arithmetic
  in the `*_unreal.json` files. The native `.r16` file importer was not used, so its byte order
  and row order are still untested; its docstring says `flip_y` is for files whose first row is
  the landscape's maximum-Y edge, which implies row 0 goes to minimum Y (north here) by default.
- **1009 samples** is valid as 16 x 16 components with 1 section of 63 quads. 4033 works as
  32 x 32 components with 2 sections. More source resolution only helps if the data is real;
  see `RESEARCH.md` on the HMA 8 m DEM.
- **Not yet tested:** browser widget transparency, JSON string round trip through a bound
  UFUNCTION, loading the web tool from local files or 127.0.0.1. C++ only started compiling
  at the end of this session.
- **Handoff corrections:** Visual Studio 2022 is not required; Build Tools 2026 with the two
  components above is enough for 5.9. The engine is 5.9, installed under the user profile, not
  `Program Files`.

### Toolchain requirements (Epic's Visual Studio setup page, labelled UE 5.9)

- UE 5.8 and 5.9: Visual Studio 2022 17.14 or later, or Visual Studio 2026 18.0 or later.
  UE 5.7: VS 2022 17.8 or later, VS 2026 experimental. UE 5.6 and older: VS 2022 only.
- MSVC 14.44.35211 minimum, 14.50.35723 recommended. The page says "14.51 is not
  supported", and 14.51 is the only toolset on this machine. For VS 2026 18.10+ it says
  to add the v14.50 LTSC toolset
  (`Microsoft.VisualStudio.Component.VC.14.50.18.0.x86.x64`).
- Windows SDK 10.0.22621 minimum, 10.0.26100 recommended (installed).
- Workloads listed: .NET desktop development, Desktop development with C++,
  Game development with C++.
- The page does not mention the standalone Build Tools product. Whether Unreal's build
  tool accepts Build Tools without the IDE is untested here.

## Landscape convention check for `terrain/unreal/everest_unreal.json`

Checked against Epic's Landscape Technical Guide and the heightmap import page
(both labelled UE 5.9). The JSON belongs to the cloud session, so it is not edited here.

Confirmed by the documentation:

- Height range: 16-bit values span -256 to 255.992 units, multiplied by Z scale, so
  Z scale 100 gives 512 m in total. Z scale = range in metres x 100 / 512. The JSON's
  `z` = (8739 - 3682) x 100 / 512 = 987.695312 follows that rule.
- 1009 x 1009 is a recommended size: 63 quads per section, 2x2 sections per component,
  8x8 components (or 1 section per component, 16x16 components).
- `.r16` 16-bit greyscale is a supported import format. Black is the lowest point.

Not stated in the documentation, so still to confirm after import:

- That value 32768 is zero height. The guide implies a mid-range zero but never gives
  the number. `landscapeLocationZCm` = 621050 (the midpoint of 3682 m and 8739 m)
  depends on it.
- That X/Y scale is centimetres per quad. The pages only say scale is "the distance
  between each vertex".
- Byte order of `.r16`.
- How image rows map to world axes (the JSON's "east on +X, south on +Y").

Test after import: the centre sample should sit at about 8,738 m, and a known feature
(Lhotse to the south, the Western Cwm to the west-south-west) should be on the side
the JSON predicts.
