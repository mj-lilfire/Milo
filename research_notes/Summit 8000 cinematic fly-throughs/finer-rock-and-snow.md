# Finer rock and snow at 1 to 18 km, and finer height data

Collected on 31 December 2026 for the K2 quality test. Nothing was bought, downloaded or signed up for.

**How far to trust each line**

- **[A]** Read on the maker's own page (Epic's documentation for Unreal Engine 5.9).
- **[B]** From search results only. The session's network could not open these sites. Open the link before relying on it.
- **[C]** Own knowledge or reasoning, without a source.

## The size that matters

Calculated from our own plans, at the summit's distance:

| Film and moment | One pixel in 4K | One 8 m height cell in 4K | in HD |
|---|---|---|---|
| Shishapangma, opening (17.8 km) | 1.3 m | 6.1 pixels | 3.1 |
| Nanga Parbat, opening (17.8 km) | 1.4 m | 5.8 pixels | 2.9 |
| K2 clear sky, opening (14.6 km) | 1.8 m | 4.4 pixels | 2.2 |
| The same films, second half | 2.5 to 2.9 m | 2.7 to 3.2 pixels | 1.4 to 1.6 |

So 4K alone shows the smooth ground more, not less. What is missing is shape and shading between about 1.5 and 8 m. Finer detail than that is lost at these distances [C].

## Techniques, in the order to try them

| # | Technique | Trust and source | Needs | Risk of inventing terrain |
|---|---|---|---|---|
| 1 | Let the path tracer see the full geometry. By default it uses a simplified stand-in for Nanite meshes; `r.RayTracing.Nanite.Mode 1` traces the real ones and is called experimental. Users report trouble with it in 5.6 and 5.7 [B] | [A] [Epic, Path Tracer](https://dev.epicgames.com/documentation/en-us/unreal-engine/path-tracer-in-unreal-engine); [B] [forum](https://forums.unrealengine.com/t/nanite-support-with-path-tracing/2689505) | free | none |
| 2 | Displacement of 1 to 3 m. A Landscape can have Nanite displacement, but Epic does not say whether it shows in path-traced pictures: test one still. Baking it into a mesh avoids the question | [A] [Epic, Nanite](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine), [Nanite with Landscapes](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-nanite-with-landscapes-in-unreal-engine) | free, much memory | medium |
| 3 | Detail steered by the measured slope and water flow instead of plain noise | [B] [Grenier and others, 2024](https://diglib.eg.org/handle/10.1111/cgf14992); article CC BY-NC, no code licence found | free, own code | medium: plausible, not measured |
| 4 | Heights refined from shading in several satellite pictures with different sun. Free 10 m pictures cannot give detail finer than 10 m | [B] [Ames Stereo Pipeline, Earth example](https://stereopipeline.readthedocs.io/en/latest/examples/sfs_earth.html) | tool free, fine pictures paid | low to medium: snow brightness can pass for shape |
| 5 | Photographs matched to the ground and projected onto it, as for the film Everest (2015), whose makers worked from thousands of photographs | [B] [fxguide](https://www.fxguide.com/fxfeatured/how-the-everest-vfx-team-scaled-new-heights/), [AWN](https://www.awn.com/vfxworld/framestore-conquers-everest) | photographs with fitting licences, much hand work | low for shape; the light in the photograph may clash with ours |
| 6 | Snow as its own layer moved by wind and slides: thin on ribs, deep in gullies | [B] [Cordonnier and others, 2018](https://www.cs.purdue.edu/homes/bbenes/papers/Cordonnier18EG.pdf) | free, own code | low: snow changes, rock does not |
| 7 | Snow material. Subsurface is supported in the path tracer, Substrate only at a first level [A]. Fine fresh snow is brighter, old coarse snow darker, most of all in the near infrared; light goes some 6 to 12 cm deep [B]. At our distance brightness and roughness matter more than glow [C] | [A] Epic, Path Tracer; [B] [The Cryosphere, 2022](https://tc.copernicus.org/articles/16/4343/2022/) | free | none |
| 8 | Real snow relief as surface texture, from drone surveys near Davos | [B] [EnviDat](https://www.envidat.ch/dataset/136c1593-6dae-49bd-8072-83673413ca8a), open data (ODbL); read the licence first | free | low as texture only |
| 9 | Rock detail in layers that follow the real beds: strata and erosion, coarse first, then finer | [B] [Houdini documentation](https://www.sidefx.com/docs/houdini/heightfields/erosion.html) | Houdini, paid (price not checked), or own code | high if it carves the real shape |
| 10 | Light and air: reference atmosphere, true multiple scattering in cloud (`r.PathTracing.CloudMultipleScatterMode 2`, slower), low side sun, haze growing with distance | [A] Epic, Path Tracer; the cloud setting comes from a machine summary of that page, so check it | free, render time | none |

**Limit for anything we add [C]:** detail between 1.5 and 8 m stays under about 3 m, never touches summit, route or skyline, and the credit keeps saying that fine rock and snow detail is illustrative.

## Height data finer than 8 m

| Data | Detail | Licence | Price | Our peaks | Trust |
|---|---|---|---|---|---|
| [Pléiades Glacier Observatory](https://tc.copernicus.org/articles/18/5551/2024/), 140 glacier sites; [data](https://doi.org/10.25577/313a-a978) | 2 m | CC BY-NC: non-commercial only | free, registration needed | not known; the site list is in table A1 of the article | [B] |
| [EarthDEM](https://www.pgc.umn.edu/data/earthdem) | 2 m | only for users funded by the US government | - | not open to us | [B] |
| [NASA / NSIDC HMA2_DCG_SMB](https://nsidc.org/data/hma2_dcg_smb/versions/1) | 2 m | free account; terms not read | free | six glaciers in Nepal, not the peaks | [B] |
| [DLR](https://www.dlr.de/en/eoc/latest/news/2011/virtual-flight-around-k2) with 3D RealityMaps, 2011 | about 0.5 m; for K2 2 m in height | DLR pictures CC BY 3.0; no terms found for the height data | on request | Everest and K2 exist | [B] |
| [AW3D Standard](https://www.aw3d.jp/en/products/standard/) | 2.5 m | commercial | from 5 USD per km² in a [2019 announcement](https://www.restec.or.jp/en/notice/notice_year_2019/tfk9i20000000qb4.html); minimum 400 km², so about 2,000 USD if still valid | said to be worldwide | [B] |
| [AW3D Enhanced](https://www.aw3d.jp/en/products/enhanced/) | 0.5, 1 or 2 m | commercial | on request; minimum 25 km² | made to order after a feasibility check | [B] |
| [Airbus WorldDEM Neo](https://skywatch.com/geospatial-data-providers/airbus/) | 5 m | commercial | 10 USD per km², minimum 100 km², so about 1,000 USD (June 2026) | not checked | [B] |
| Airbus Elevation, new acquisition (same page) | 1 m or 0.5 m | commercial | about 64 or 103 USD per km², minimum 100 km², so about 6,400 or 10,300 USD | needs clear sky | [B] |
| Pléiades Neo stereo pictures only (same page) | pictures of 0.3 m | commercial | about 43 USD per km² from the archive, minimum 25 km², so about 1,060 USD, plus making the model | archive not checked | [B] |
| [Vantor](https://vantor.com/legal/), formerly Maxar | 0.5 m | commercial; media use to be agreed | on request | not checked | [B] |

All prices are indicative; totals are our own multiplication. Steep walls and shadows leave holes in every satellite model [C]. Before any purchase, get it in writing that films on YouTube, still pictures and an app showing the shape are covered.

**Open question:** whether the films are commercial. It decides whether the free non-commercial 2 m data may be used at all.
