# Production brief: Summit 8000 Unreal viewer

Written 2026-12-29 from the owner's checklist. Each section says what is **decided**,
what is **proposed** by the PC session and awaiting the owner's yes, and what is **needed
from the owner**. Proposed values are starting points, not sourced facts, unless marked.
Sources for the sourced items are in `RESEARCH.md`.

Purpose reminder: this is a planning, briefing and debrief tool. Synthetic detail must
never be presented as the real mountain. Every still and film carries the data credits.

## 1. Visual references and moodboard

- **Decided:** quality bar is the Mt Taranaki 1:1 replica, the NASA-data lunar scene and the OXYGEN II film.
- **Proposed:** a reference board in `Reference/` (git-ignored; licences vary), one folder per
  shot, each image with its source URL and licence in `Reference/sources.csv`. Starting set,
  all Wikimedia Commons or NASA: `Everest kalapatthar.jpg` (SW face from Kala Patthar),
  `Everest North Face toward Base Camp Tibet Luca Galuzzi 2006.jpg`, `Mount Everest as seen
  from Drukair2 PLW edit.jpg` (aerial from the south), `Looking At Mount Pumori From Khumbu
  Icefall.jpg`, ISS066-E-86253 (near-nadir), ISS022-E-37302 (Everest, Lhotse, Western Cwm).
  CC BY-SA images are look-only reference, never textures.
- **Needed from the owner:** approval to download those files, plus any photos, film stills or
  grades the owner wants matched. Each render is then judged side by side with its reference
  for framing, contrast and palette.

### Baseline taken from the Mt Taranaki reference film (viewed 2026-12-29)

The minimum the viewer has to reach, from watching "UNREAL ENGINE 5: Mt Taranaki 1:1 Replica"
(youtube.com/watch?v=BA0OEo4im8I). Observations from six frames, not measurements:

1. **Light does most of the work.** Nearly every shot is at a low sun angle: warm gold on lit
   faces, cool blue in shadow, long shadows that reveal every ridge.
2. **Depth through atmosphere.** Receding ridges fade in clear steps into warm haze; mist sits
   in gullies and drifts across slopes; the far distance dissolves instead of ending.
3. **Real cloud.** Layered, wispy, lit from below and tinted by the sun, at several heights,
   with thin wisps crossing in front of the mountain.
4. **Fine erosion detail.** Slopes are covered in sharp, branching gullies and ribs down to
   the metre scale. Snow is a thin, broken dusting that follows that detail exactly.
5. **Surface cover.** Vegetation, scree and bare rock change with altitude; nothing is one flat colour.
6. **Foreground and framing.** Establishing shots have a foreground (grass, water with a
   reflection) and a composed frame; aerial shots fly close to the slope with motion blur.
7. **A colour grade.** Rich contrast and a deliberate warm/cool palette.

Where pass 13/14 stands against it: light is flat midday or washed out; haze is a uniform
slab with a hard horizon; cloud is missing; terrain is soft with blobby detail; snow edges
are 10 m satellite pixels; no foreground; no grade. None of the seven is met yet.

## 2. Camera, lens and shot list

- **Proposed camera:** CineCameraActor, full-frame 36 x 24 mm filmback, 16:9 delivery
  (2.39:1 crop optional for film), 24 fps, 180 degree shutter (motion blur amount 0.5),
  focus at infinity, f/8. Depth of field is negligible at these distances and is not faked.
  Light film grain in the grade only.
- **Proposed shot list for Everest** (positions in local km, x east, y north, origin at the summit):

| ID | Shot | Camera position, altitude | Lens | Type |
|---|---|---|---|---|
| EV010 | Kala Patthar classic: SW face over the West Shoulder, Nuptse wall, icefall | (-9.5, 0.8), 5,650 m | 50 mm | still + slow push |
| EV020 | Western Cwm from the west, high | (-7.5, -0.5), 9,600 m | 35 mm | still + orbit |
| EV030 | Khumbu Icefall, low oblique | (-5.5, -1.5), 5,900 m | 85 mm | still + rise |
| EV040 | Lhotse Face blue ice and South Col | (-3.0, -1.5), 7,400 m | 100 mm | still + track |
| EV050 | North Face from the Rongbuk valley | (7.0, 16.5), 5,400 m | 70 mm | still |
| EV060 | Summit ridge and plume, air-to-air | (-1.5, -1.0), 9,000 m | 200 mm | still + arc |
| EV070 | Kangshung (east) face at sunrise | (8.0, -1.0), 7,000 m | 50 mm | still |
| EV080 | Route fly-through, base camp to summit along the South Col route | follows the route JSON | 24 to 50 mm | 60 to 90 s film |

  EV010 and EV020 are the two board viewpoints already rendering. EV050 is at the edge of the
  32 km terrain square and may need a wider terrain build.

## 3. Scale, units and build boundary

- **Decided:** 1 Unreal unit = 1 cm; Z = altitude above sea level; +X east, +Y south; the summit
  is at X = 0, Y = 0. No vertical exaggeration, ever. Shared coordinates with the web tool are
  local km (x east, y north) and metres.
- **Decided:** terrain is a 32 km square at 7.94 m per sample. Heights are the 30 m source plus
  synthetic detail of up to about 46 m.
- **Proposed "build only what the camera sees" rule:** hero geometry (crevasses, seracs, ice
  cliffs, rock steps, tents) is built only inside the frustum of a shot on the shot list and
  within 3 km of its camera; everything else stays as terrain plus material. Meshes sit on
  the terrain with their base sunk 0.5 to 2 m, never floating. Each hero area is listed in
  section 6 before it is built.

## 4. Lighting and atmosphere

- **Decided (applied):** physically based sun at 110,000 lux with a 0.53 degree disc, manual
  exposure near EV100 14, SkyAtmosphere with the planet top at the world origin so the sky
  darkens with altitude, real-time sky light, volumetric cloud. No practical light sources
  except optional head torches and tents on a pre-dawn summit-push shot.
- **Proposed lighting states**, each a named preset the scripts can switch between:

| Preset | Sun elevation, azimuth | Sky and weather | Haze |
|---|---|---|---|
| `clear_morning` | 25 degrees, 110 (ESE) | clear, cloud sea filling valleys below about 5,000 m | light valley haze |
| `clear_afternoon` | 21 degrees, 248 (WSW) | clear, building valley cloud | light |
| `golden_hour` | 4 degrees, 255 | clear above, warm low light on the Nuptse wall and SW face | medium |
| `jetstream` | 30 degrees, 180 | clear, summit plume blowing east, spindrift on ridges | very light |
| `incoming_weather` | 20 degrees, 240 | high cirrus, lenticular cap, cloud rising to 6,500 m | heavy |
| `predawn_push` | -6 degrees | deep blue twilight, stars, head torches on the route | none |

  Real sun positions for a chosen date and time can replace these (computed from the summit
  latitude and longitude); weather presets will later come from forecast data.

## 5. Materials and surfaces

- **Decided:** rock units follow the sourced geology (Qomolangma limestone, Yellow Band,
  North Col Formation, Rongbuk gneiss with leucogranite sheets) on a bedding plane dipping north.
- **Proposed PBR rules:** base colour never above 0.9 (snow 0.8 to 0.9) and never below 0.03;
  roughness always varied by at least +/- 0.1 across a surface; rock gets dust and thin snow in
  ledges, damp darkening below melting snow, lichen-free above 5,500 m; snow gets wind crust,
  sastrugi, avalanche debris and dirty bands; ice gets subsurface colour, cracks and trapped debris.
  Three detail scales blended by camera distance so nothing tiles.
- **Naming:** assets `S8K_<Type>_<Peak>_<Name>` with types `M` material, `MI` instance, `T` texture,
  `SM` static mesh, `SEQ` sequence, `MRQ` render preset. Example `M_S8K_Terrain` is to be renamed
  `S8K_M_Everest_Terrain` at the next material rebuild. Shots use the IDs in section 2.

## 6. Glacier and ice features to build

Every item needs both geometry and shading; the 30 m data contains none of them. "Accurate"
means placed from real outlines or data; "plausible" means procedurally generated to look right.

| Feature | Where on Everest | Technique | Accurate or plausible |
|---|---|---|---|
| Glacier extents | all | Randolph Glacier Inventory 7.0 outlines as masks | accurate outline |
| Debris cover, ponds, ice cliffs | Khumbu tongue, 4,900 to 5,200 m | published debris and pond maps where licences allow, else Sentinel-2; scattered boulder meshes; pond water planes | accurate extent, plausible detail |
| Medial and lateral moraines | Khumbu, Rongbuk | ridge geometry from outlines; scree material | accurate position |
| Icefall seracs and crevasses | Khumbu Icefall, 5,400 to 6,065 m | procedural crevasse field from flow direction and strain, displaced Nanite meshes for serac blocks | plausible only: it moves about 1 m a day |
| Transverse and marginal crevasses | Western Cwm | procedural, aligned across the flow | plausible |
| Bergschrunds | base of the Lhotse Face and other headwalls | spline-placed gap mesh where glacier meets wall | plausible position |
| Blue ice walls | Lhotse Face, 6,700 to 7,800 m | ice material with subsurface, fracture normals, snow patches | accurate extent by aspect and slope |
| Hanging glaciers and serac walls | Kangshung face, Nuptse, West Shoulder | cliff-top ice meshes with fractured fronts, avalanche cones below | plausible |
| Ice flutings and runnels | shaded steep faces | displacement aligned down the fall line | plausible |
| Cornices | summit ridge, overhanging east | spline-extruded meshes (the Landscape cannot overhang) | plausible |
| Ice pinnacles | Rongbuk and East Rongbuk, about 5,800 m | scattered fin meshes on the glacier mask | plausible |
| Summit plume and spindrift | summit and ridges, blowing east | volumetric or particle plume | plausible |

Ice shading needs: subsurface or translucent blue in fresh fractures, white bubbly ice and
grey dirty ice variants, wet sheen in sun, refrozen melt streaks, snow dusting on ledges.

## 7. Asset manifest

What exists today (nothing else may be referenced):

- Engine: `C:\\Users\\matth\\Epic Games\\UE_5.9` (5.9.0). Plugins on: PythonScriptPlugin, EditorScriptingUtilities.
- Project content: `/Game/Maps/Everest`, `/Game/Materials/M_S8K_Terrain`, `/Game/Generated/T_Everest_Masks`.
- Data: `summit8000/terrain/unreal/<peak>_1009.r16` and `<peak>_unreal.json`; `Generated/everest_4033.f32`, `everest_masks.png`.
- No Megascans, no sky plugin, no third-party packs are installed. Blender is not installed.

**Needed from the owner** before these can be used:

- Megascans snow, rock, ice and scree surfaces: claim on Fab in the Epic account, then say which were added.
- Ultra Dynamic Sky: a paid Fab product. The built-in SkyAtmosphere and Volumetric Cloud are in
  use now; buy it only if the built-in sky falls short after the cloud and haze work.
- NASA Earthdata login for the HMA 8 m elevation data.
- Blender, if hero ice and rock meshes should be modelled there; otherwise they are generated in Python.

## 8. Render and output targets

- **Proposed:** stills 3840 x 2160 (7680 x 4320 for hero frames); film 3840 x 2160 at 24 fps.
  Movie Render Queue with 32 to 64 temporal samples for film; Path Tracer for hero stills.
  Output 16-bit EXR, linear, ACEScg via OCIO, plus a graded sRGB PNG or MP4 for review.
  Passes: beauty, depth, world normal, object/material ID, cryptomatte, sky and cloud separately.
- **Decided:** versioning. Every render run writes to a new `Renders/vNNN/` folder with a
  `manifest.json` (date, shot IDs, scripts' settings). Nothing in an existing version folder
  is ever overwritten.

## 9. Review loop and state log

- `NOTES.md` is the state log: what is built, what is untested, how to run it. Updated every session.
- `RESEARCH.md` holds sourced findings. This file holds the brief.
- Review loop: after each pass the PC session shows the owner the new stills beside the
  references and lists what is still wrong; the owner's reaction decides the next pass.
  Close-ups (EV030, EV040), any people or tents, and all audio need the owner's explicit sign-off.
- Music: royalty-free with a licence that allows use inside an app, such as CC BY 4.0, credited in the tool.

## 10. Tooling

- In-engine: Lumen for previews, Path Tracer and Movie Render Queue for finals, all driven by
  editor Python scripts in `Scripts/`.
- Unreal 5.9 ships a `ModelContextProtocol` plugin (Experimental). Not enabled or tested; the
  current command-line script route works without it.
- Blender bridge: optional, not set up.
