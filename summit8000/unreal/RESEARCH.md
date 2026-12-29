# Research digest for the Unreal viewer (2026-12-29)

Condensed from two web research passes run by the local PC session. "Sourced" means the
research agent read it on the cited page; "unverified" means it came from forum posts,
search snippets or general knowledge and needs checking in-engine or against photographs.
Nothing here was re-checked a second time.

## 1. Photorealism techniques for Unreal Engine 5.9

Ordered by expected visual gain per effort.

1. **Render through Movie Render Queue / Movie Render Graph, not SceneCapture2D.**
   32 to 64 temporal samples, anti-aliasing None at 8+ samples, Cinematic overrides, linear EXR.
   Python: `MoviePipelineQueueSubsystem`, `allocate_new_job(MoviePipelineExecutorJob)`,
   `render_queue_with_executor(MoviePipelinePIEExecutor)`. Command line:
   `UnrealEditor-Cmd.exe <uproject> <Map> -game -LevelSequence=... -MoviePipelineConfig=...`. Sourced.
   https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-rendering-image-quality-settings-in-unreal-engine
   https://dev.epicgames.com/documentation/en-us/unreal-engine/using-command-line-rendering-with-move-render-queue-in-unreal-engine
2. **Real 8 m elevation: NSIDC HMA_DEM8m_MOS v1** (26-46 N, 67-103 E; free NASA Earthdata
   login; "openly shared, without restriction"; cite Shean 2017, DOI 10.5067/KXOVQ9L172S2).
   Expect voids and noise on shadowed and snow faces; fill from GLO-30. Everest tile coverage
   not confirmed. https://nsidc.org/data/hma_dem8m_mos/versions/1
3. **Physically based sun, sky and exposure**, terrain at true altitude under SkyAtmosphere
   "Planet Top at Absolute World Origin". Sun about 100,000 to 120,000 lux and manual EV100
   around 14 to 15.5 are unverified values. Atmosphere cvars are sourced. (Applied 2026-12-29.)
4. **Sentinel-2 L2A as 10 m macro colour** via Earth Search STAC
   (`https://earth-search.aws.element84.com/v1`, collection `sentinel-2-l2a`, public bucket
   `sentinel-cogs`). Credit: "Contains modified Copernicus Sentinel data [Year]". Use it for
   snowline, rock tint and debris masks, not as raw albedo, because shadows are baked in.
5. **Nanite.** Landscape Nanite is a performance feature only. Runtime tessellation is
   Experimental and has a reported bug (UE-367789) giving wrong displacement direction on
   landscapes with non-uniform scale, which ours has. Safer: tiled Nanite static meshes
   built from the heightfield. Bug status in 5.9 not confirmed.
6. **Path Tracer for hero stills**, hardware ray-traced Lumen for sequences. Software Lumen
   only reaches 200 to 800 m from the camera. Sourced.
7. **Virtual Shadow Map quality**: `r.Shadow.Virtual.ResolutionLodBiasDirectional -1`,
   16 SMRT rays, sun source angle about 0.53 degrees, cloud shadows over 32 km or more. (Applied.)
8. **Megascans surfaces** (reported free on Fab; needs the owner to claim them) in a
   three-scale world-aligned or triplanar material whose far layer is satellite and mask colour.
9. **Gaea 2 erosion** via `Gaea.Swarm.exe`. The free Community edition is capped at 1K builds,
   so a 4033 build needs a paid edition; which editions allow the command line is not confirmed.
10. **Cloud sea, valley haze, and Python-built CineCamera sequences** (24 fps, 180 degree
    shutter, long lenses, focus at infinity). Camera guidance is unverified.

**Music with licences that allow use inside an app:** Kevin MacLeod, incompetech.com, CC BY 4.0
with the credit line the site specifies (sourced). Scott Buckley and Chris Zabriskie are CC BY
with versions not confirmed. Pixabay Music forbids standalone redistribution, so it is fine
in rendered video but a grey area for audio files shipped inside an app.

## 2. What Everest looks like

### Rock units (sourced: Wikipedia geology section, Searle et al., Myrow et al.)

Bedding dips north at less than 15 degrees, so drive bands from a dipping plane, not a flat
altitude. The same band sits several hundred metres lower on the Lhotse Face.

| Altitude on the summit massif | Unit | Render |
|---|---|---|
| about 8,600 m to summit | Qomolangma Formation limestone | mid-grey, thin-bedded slabs |
| 8,200 to 8,600 m | Yellow Band marble | tan to yellowish brown, thin dark interbeds |
| 7,000 to 8,200 m | North Col Formation phyllite and schist | dark grey to black-brown (colour unverified) |
| below about 7,000 m | Rongbuk Formation gneiss with leucogranite sills | dark rock cut by cream to white sheets, 1 cm to 1,500 m thick |

### Surface zones (structure sourced; seasonal snow cover and exact colours unverified)

| Zone | Altitude | Render |
|---|---|---|
| Summit cap and ridge | 8,750 to 8,849 m | wind-packed snow over ice, cornices overhanging east, plume blowing east |
| South Col | about 7,900 m | scoured rubble and slabs, patches of bare blue-grey ice |
| Geneva Spur | 7,600 to 7,900 m | black rock rib, thin snow |
| Lhotse Face (faces west) | 6,700 to 7,800 m | hard glacial blue ice, 40 to 50 degrees, bulges to 80 |
| Western Cwm | 6,065 to 6,700 m | bright white névé, long crevasses, avalanche cones at the sides |
| Khumbu Icefall | 5,400 to 6,065 m | chaotic white-to-blue seracs and open crevasses |
| Debris-covered Khumbu tongue | 4,900 to 5,200 m | grey-brown boulders over ice, turquoise ponds, dark ice cliffs |
| Kangshung (east) face | 5,500 to 8,800 m | mostly snow and ice, hanging glaciers, avalanche runnels |
| Rongbuk glaciers | 5,500 to 6,300 m | rows of blue-white ice pinnacles rising from grey moraine |
| North-side valley floor | 5,000 to 5,300 m | dry grey-brown gravel plain |

Snow or equilibrium line: about 5,500 to 5,600 m on the south side (sources disagree);
higher on the north side (about 6,200 m or more, unverified). Summit winds blow from the west.

### Viewpoints (distances and bearings computed from approximate coordinates, about +/- 1 km)

| Viewpoint | Altitude | To the summit |
|---|---|---|
| Kala Patthar | 5,545 to 5,643 m | about 9.5 km, bearing 095 |
| Gokyo Ri | 5,357 m | about 24 km, bearing 083 |
| North base camp | 5,180 m | about 18 km, bearing 157 |
| Rongbuk Monastery | about 5,000 m | about 25 km, bearing 157 |
| Tengboche | about 3,867 m | about 23 km, bearing 043 |

## 3. Imagery and data that may be used

Not legal advice; the linked licence pages are the authority.

| Source | Use as texture/data | Credit |
|---|---|---|
| Sentinel-2 (Copernicus) | yes | "Contains modified Copernicus Sentinel data [Year]" |
| Landsat 8/9 (USGS) | yes, public domain | "Landsat image courtesy of the U.S. Geological Survey" |
| NASA Earth Observatory / ISS photos | yes unless a page marks third-party copyright | NASA |
| HMA 8 m DEM (NSIDC) | yes | Shean (2017), DOI 10.5067/KXOVQ9L172S2 |
| Randolph Glacier Inventory 7.0 | yes, CC BY 4.0 | RGI 7.0 Consortium (2023) |
| OpenStreetMap outlines | yes, ODbL | OpenStreetMap, with licence link |
| Wikimedia Commons CC0 / CC BY photos | yes | author and licence |
| Wikimedia Commons CC BY-SA photos | reference only | derivative textures would have to be BY-SA |
| National Geographic 2019 Khumbu lidar | reference only | "scientific use" wording; licence not confirmed |
| Planet NICFI, Maxar, Pléiades | no | non-commercial or commercial |
| Google and Bing imagery | no | excluded |

Sentinel-2 tiles for Everest by the agent's own grid calculation, not confirmed in the
browser: 45RVL (south side), 45RVM (north side), 45RWL / 45RWM (Makalu, east).

The other thirteen peaks were covered more briefly (shape, rock type, signature faces and
glaciers); that table was not copied here and should be re-run when each peak is built.
