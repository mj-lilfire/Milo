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

## Inputs already in the repo

- `summit8000/terrain/unreal/everest_1009.r16`: Everest heightmap, 1009 x 1009,
  16-bit little-endian, 32 km square centred on the summit, from Copernicus GLO-30 (30 m).
- `summit8000/terrain/unreal/everest_unreal.json`: Landscape scale and offset values
  with the arithmetic. Its `conventionVerified` is false: the scale convention, axis
  orientation and valid Landscape sizes were written from memory. Check them against
  Epic's documentation, then confirm after import that the summit sits at the centre
  at about 8,738 m (the DEM value; the real height is 8,849 m) and that north is where
  the JSON says.
- `summit8000/tools/build_terrain.py`: rebuilds terrain for any peak at other sizes.
- `summit8000/data/routes/everest-south-col.json` and `data/peaks.json`: route waypoints
  (lat/lon, altitude ranges). Positions are approximate and flagged unverified.
- `summit8000/tools/previs/blender_previs_scene.py`: the Blender script behind the
  stills on the concept boards. Reference only (paths point at a scratch folder).
  Its useful ideas: sharpen the 30 m terrain, add rock-band terracing on steep faces,
  put snow where slope is under about 50 degrees, and a cloud deck near 5,500-6,400 m.

Local coordinates used everywhere: kilometres, x east, y north, origin at the summit.

## What to build, in order

1. Confirm the installed Unreal version and that a C++ project compiles from the command line.
2. Create the project in `summit8000/unreal/` and drive it with editor Python or
   commandlets so the owner does not have to learn the editor.
3. Import the Everest heightmap as a Landscape at true scale, no vertical exaggeration.
4. Sky, sun and atmosphere for high altitude, with time-of-day control; volumetric cloud.
5. Rock, snow and ice materials driven by slope, altitude and aspect. Free scanned
   materials (Megascans via Fab) need the owner to accept the licence in their Epic account.
6. Draw the South Col route and camps from the route JSON on the terrain.
7. Render stills from the two board viewpoints (west of the Western Cwm at about 9,600 m
   looking east-south-east; above Kala Patthar at about 6,750 m looking east), look at
   them, and iterate. Show the owner and ask for their reaction to realism.
8. Later: a free-fly review camera, weather scenarios from forecast data, the other 13 peaks.

## Known limits to keep honest

- 30 m data gives correct mountain shapes, not climbing-scale detail. Crevasses, seracs,
  rock steps and overhangs need separate meshes; the Landscape system cannot do overhangs.
- The research notes report open bugs in Nanite landscape displacement on landscapes with
  non-default Z scale (unverified). Test before relying on it.
- Free data only. Google photoreal 3D tiles and Bing imagery cannot be cached or shipped.
  Sentinel-2 (10 m) is the free imagery that can be used for colour, with attribution.
- Higher-resolution Khumbu data exists but is licensed for scientific or non-commercial
  use: fine for the owner's own tool, a blocker for a commercial release.
- Copernicus attribution is required wherever the terrain is shown; the exact wording in
  the terrain JSON is partly from memory and flagged.
- Do not put names of people reported killed in recent accidents into any file.
- Say plainly what was built, what was only written, and what was not tested.
