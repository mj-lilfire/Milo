# Free terrain elevation and imagery data for the Himalaya/Karakoram, and the Unreal Engine 5 pipeline

Research date: 29 December 2026. Method note: this session's network blocked direct fetches of nsidc.org, dev.epicgames.com and cgchannel.com (DNS refused), so every finding below rests on search-result extracts of the cited pages, not on a full read of them. Where a claim comes only from a forum post or secondary news report, that is stated. Items marked "background knowledge" in the Inferences sections were not verified this session and should be checked before the report relies on them.

## 1. Elevation data: which free DEMs cover the fourteen 8000ers, at what quality and licence?

### Takeaway
Three free global ~30 m DEMs (Copernicus GLO-30, AW3D30, NASADEM) cover all fourteen peaks and all allow commercial use with attribution; the NASA HMA 8 m mosaics are the only free wide-area product finer than 30 m, but they are glacier-targeted, contain voids, and their completeness on the specific Karakoram faces could not be confirmed. Free data finer than 8 m exists only for the Khumbu/Everest area, and the best of it (2019 NatGeo lidar) is licensed for scientific use only.

### Cited Findings

**Copernicus DEM GLO-30**
- Absolute vertical accuracy is under 4 m (90% linear error); relative vertical accuracy is under 2 m on slopes up to 20% and under 4 m on steeper slopes (official dataset description as carried by Earth Engine) — [Google Earth Engine catalogue](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_DEM_GLO30_2024_1)
- It ships with a per-pixel Height Error Mask (standard deviation from interferometric coherence and geometry) and an Edit Data Mask flagging edited pixels, which can be used to locate unreliable cells — [Google Earth Engine catalogue](https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_DEM_GLO30_2024_1)
- Licence: use rights are free of charge, worldwide and unlimited in time, and include reproduction. Distribution or public communication requires a source notice; adapted data needs the notice beginning "produced using Copernicus WorldDEM-30 © DLR e.V. ..." plus a liability disclaimer. No trademark or IPR title is granted — [Licence PDF, Copernicus Data Space](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Data/DEM/resources/license/License-COPDEM-30.pdf)
- The free worldwide GLO-30 licence excludes Armenia and Azerbaijan — [Copernicus Data Space COP-DEM page](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)
- A small subset of tiles covering specific countries is not publicly released; the AWS registry links a list — [AWS Open Data registry](https://registry.opendata.aws/copernicus-dem/)
- Download routes: Copernicus Data Space, AWS Open Data (no login), Earth Engine — [Copernicus Data Space](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM); [AWS](https://registry.opendata.aws/copernicus-dem/)
- A six-DEM comparison against ICESat-2 over the glacierized Tibetan Plateau found TanDEM-X (the radar source of the Copernicus DEM) had serious errors and outliers on steep slopes, and that error grows with slope for all DEMs — [Chen et al., The Cryosphere 16, 197 (2022)](https://tc.copernicus.org/articles/16/197/2022/tc-16-197-2022.pdf)
- A China-wide comparison found Copernicus, NASADEM and AW3D30 had near-identical overall RMSE (about 6.7, 6.6, 6.6 m) and that Copernicus showed the most terrain detail — [Li et al., Int. J. Digital Earth 2022 (DOAJ record)](https://doaj.org/article/9e32aa4d729941c09ef3bc8b23e7effa)

**NASA High Mountain Asia 8 m DEM mosaics (NSIDC HMA_DEM8m_MOS v1)**
- 8 m DEM mosaics of HMA glacier and snow regions generated from very-high-resolution commercial stereo satellite imagery; extent 26–46°N, 67–103°E; source imagery 2002–2016/17, mostly 2013–2016; version 1 is the only release; a free NASA Earthdata login is required — [NSIDC HMA_DEM8m_MOS](https://nsidc.org/data/hma_dem8m_mos/versions/1); [NSIDC along-track product](https://nsidc.org/data/hma_dem8m_at/versions/1)
- Voids occur from clouds, occlusions (surface not visible in both images) and saturated pixels; no-data value is -9999 — [NSIDC along-track user guide](https://nsidc.org/sites/default/files/multi_hma_dem8m_at-v001-userguide_1.pdf)
- The initial archive was limited to images intersecting Randolph Glacier Inventory polygons, with expanded coverage promised for later releases — [NSIDC along-track user guide](https://nsidc.org/sites/default/files/multi_hma_dem8m_at-v001-userguide_1.pdf)
- Areas with more contributing DEM strips have better mosaic accuracy and fewer voids; the user guide includes a strip-count map — [NSIDC mosaic user guide](https://nsidc.org/sites/default/files/hma_dem8m_mos-v001-userguide_1.pdf)
- QuickBird-2 pairs have reduced accuracy (horizontal CE90 23 m) — [NSIDC along-track user guide](https://nsidc.org/sites/default/files/multi_hma_dem8m_at-v001-userguide_1.pdf)
- The underlying programme produced 5,797 DEMs from WorldView-1/2/3 and GeoEye-1 stereo over HMA glaciers, 2007–2018 — [Shean et al., Frontiers in Earth Science 2020](https://www.frontiersin.org/journals/earth-science/articles/10.3389/feart.2019.00363/pdf)

**ALOS World 3D 30 m (AW3D30)**
- ~30 m global DSM derived from JAXA's 5 m World 3D mesh; free of charge for any commercial or non-commercial purpose under JAXA's Terms of Use; current Earth Engine entry is v4.1 — [JAXA AW3D30 page](https://www.eorc.jaxa.jp/ALOS/en/dataset/aw3d30/aw3d30_e.htm); [JAXA terms](https://www.eorc.jaxa.jp/ALOS/en/aw3d30/terms.htm); [Earth Engine v4.1](https://developers.google.com/earth-engine/datasets/catalog/JAXA_ALOS_AW3D30_V4_1)
- Over the glacierized Tibetan Plateau AW3D30 RMSE against ICESat-2 was about 11.3 m with a mean offset of about 2.6 m — [Chen et al. 2022](https://tc.copernicus.org/articles/16/197/2022/tc-16-197-2022.pdf)

**NASADEM / SRTM**
- NASADEM is a reprocessing of SRTM at 1 arc-second, freely available from LP DAAC; reprocessing improved vertical accuracy and reduced voids, with remaining gaps filled from ASTER GDEM, ALOS PRISM and other sources — [NASADEM User Guide](https://lpdaac.usgs.gov/documents/2237/NASADEM_User_Guide_V13.pdf)
- SRTM contains more voids over mountains than ASTER GDEM — [LP DAAC DEM Comparison Guide](https://LPDAAC.USGS.GOV/documents/642/DEM_Comparison_Guide.pdf)
- Over the glacierized Tibetan Plateau NASADEM performed best of six DEMs: mean error about 0.9 m, RMSE 12.6 m (preprint versions disagree on the sign/size of the mean error) — [Chen et al. 2022](https://tc.copernicus.org/articles/16/197/2022/tc-16-197-2022.pdf)

**ASTER GDEM v3**
- Free worldwide from LP DAAC and Japan Space Systems; accuracy 20 m vertical and 30 m horizontal at 95% confidence; void-free except Greenland and Antarctica; optical, so can carry cloud artefacts — [ASTGTM User Guide V3](https://LPDAAC.USGS.GOV/documents/434/ASTGTM_User_Guide_V3.pdf); [NASA Earthdata release note](https://www.earthdata.nasa.gov/news/nasa-meti-release-aster-global-dem-version-3)

**Free higher-resolution Everest/Khumbu data**
- 2019 National Geographic and Rolex Perpetual Planet helicopter lidar of Khumbu Glacier, from the base of the Lhotse Face down to Dugla, flown 27–28 May 2019; one 23.01 GB LAS archive on Dryad; licensed for scientific use with credit to National Geographic and Rolex — [Dryad](https://datadryad.org/dataset/doi:10.5061/dryad.73n5tb2vx)
- The same expedition planned lidar plus drone photogrammetry of Khumbu Glacier and Base Camp at 1–5 cm resolution — [Mapping Mount Everest story map](https://storymaps.arcgis.com/stories/c87bc0a59c0144008e25d50a5dd1b192)
- Pléiades DEM of 23 March 2017, Khumbu region, 4 m posting, UTM45/WGS84, about 91 MB, openly downloadable — [Zenodo 6979691](https://zenodo.org/records/6979691)
- Pléiades Glacier Observatory: 2 m and 20 m DEMs free to registered users under CC-BY-NC; ortho-images need a signed licence — [Berthier et al., The Cryosphere 18, 5551 (2024)](https://tc.copernicus.org/articles/18/5551/2024/)
- Pléiades tri-stereo Khumbu Himal data (2015–2016 acquisitions) published via GFZ Data Services, doi 10.5880/fidgeo.2023.037 — [Remote Sensing 10(10), 1563](https://dx.doi.org/10.3390/rs10101563)
- DEM from 1984 aerial photographs of the Western Cwm — [Zenodo 7529395](https://zenodo.org/records/7529395)

### Inferences
- All fourteen peaks lie inside the HMA 8 m bounding box and inside all three global 30 m DEMs. Being inside the HMA box does not mean there is data: the archive is glacier-targeted and voids come from cloud, occlusion and saturation, which is exactly the condition of steep, shadowed or bright-snow faces. Expect holes on the big walls (Rupal and Diamir faces, K2 flanks, Lhotse and Annapurna south faces, Dhaulagiri) and plan to fill them from GLO-30/AW3D30.
- The licence that blocks a commercial product is not the 30 m data. It is the fine Everest data: Dryad lidar is "scientific use", PGO DEMs are CC-BY-NC. Both are usable while the project is a free non-commercial tool, and both would need permission or removal before any sale.
- GLO-30 and AW3D30 licences as summarised permit redistribution of derived terrain in a shipped product with the required notices. NASADEM/ASTER are US-government-origin products with no licence stated in the catalogues I saw.
- A sensible base is a blend: GLO-30 as the continuous base, AW3D30 (optical) to patch radar layover/shadow cells flagged by the GLO-30 error mask, HMA 8 m wherever it is valid, and Khumbu lidar/Pléiades for Everest. Since no study I found ranks GLO-30 on steep HMA slopes, a slope-binned check against ICESat-2 for each massif is worth doing before choosing.
- Background knowledge, unverified here: all these products are DSMs sampling snow/ice surface at the acquisition date (X-band radar penetrates dry snow by metres), so glacier surfaces such as the Khumbu Icefall are both dated and biased; HMA mosaics are distributed as GeoTIFF tiles in a custom Albers equal-area projection and need reprojection.

### Gaps
- Whether the HMA 8 m mosaic has valid data on each Karakoram 8000er (K2, Broad Peak, Gasherbrum I/II) and Nanga Parbat, and where the voids sit, was not verifiable: nsidc.org was blocked and no source gave per-peak coverage. The strip-count map in the mosaic user guide, or downloading the tiles, answers it.
- HMA 8 m licence wording (NASA open data policy vs. restrictions from the commercial source imagery) not retrieved.
- Stated vertical accuracy of HMA 8 m and of AW3D30 v4.1 not retrieved.
- Exact attribution wording in JAXA's terms and an explicit "no restrictions" statement for NASADEM/ASTER not retrieved.
- Whether any unreleased GLO-30 tiles fall on the peaks: the AWS list was not opened. The only exclusion named in sources is Armenia/Azerbaijan.
- No evidence found of a public NatGeo 2019 photogrammetry DEM or mesh beyond the lidar archive; whether the Pléiades Glacier Observatory site list includes Everest or other 8000ers is unconfirmed.
- No free sub-30 m DEM found for the Karakoram or for the non-Everest Nepal peaks other than HMA 8 m.

## 2. Imagery: free satellite imagery and the licence terms of streamed map services

### Takeaway
Sentinel-2 (10 m) and Landsat are free for commercial use and can be shipped inside a product, but 10–15 m imagery is far too coarse to texture a climber's-eye view. Google Photorealistic 3D Tiles and Bing imagery via Cesium cannot be cached or used offline, so neither can be baked into a shipped game.

### Cited Findings
- Sentinel data are available free of charge to all users including commercial users; users who distribute or communicate the data must state the source (e.g. "Copernicus Sentinel data [year]", or "Contains modified Copernicus Sentinel data [year]" when modified) — [Copernicus Sentinel data licence](https://ads.atmosphere.copernicus.eu/licences/ec-sentinel); [Copernicus Data Space documentation](https://documentation.dataspace.copernicus.eu/Data.html)
- The USGS Sentinel-2 mirror has been decommissioned; download from Copernicus Data Space — [USGS EROS](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-sentinel-2)
- Landsat data are a USGS record in the public domain and remain free and open — [USGS FAQ](https://usgs.gov/faqs/are-landsat-data-cloud-still-considered-be-within-public-domain)
- Google Map Tiles API policy: you must not pre-fetch, index, store or cache content except under limited conditions in the agreement; unauthorised caching, data extraction and offline use are prohibited — [Google Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies)
- Cesium staff confirm caching Google tiles offline, including baking them into a packaged Unreal project, violates Google's terms; a good network connection is required at runtime — [Cesium forum: saving Google map data](https://community.cesium.com/t/saving-google-map-data/31228); [Cesium forum: offline access](https://community.cesium.com/t/seeking-cesium-solutions-for-3d-gis-mapping-in-vr-with-offline-access/36282)
- Google tiles change over time and cannot be pinned to an earlier version — [Cesium forum](https://community.cesium.com/t/google-photorealistic-3d-tiles-changed-over-time-is-there-any-way-to-lock-or-preserve-previous-data/44682)
- Cesium for Unreal must show on-screen credits to comply with Google's terms — [Cesium tutorial](https://cesium.com/learn/unreal/unreal-photorealistic-3d-tiles/)
- Google's 3D terrain is worldwide but 3D surface (photogrammetry) data is limited to mapped coverage areas, described as many of the world's populated areas — [Google 3D coverage page](https://developers.google.com/maps/documentation/javascript/3d/coverage)
- Scraping Bing tiles for offline use violates both Cesium's and Bing's terms; Bing assets from Cesium ion may not be combined with non-Bing imagery or with Google 3D Tiles — [Cesium forum](https://community.cesium.com/t/offline-caching-and-usage/9067); [Cesium content usage and attribution guide](https://cesium.com/learn/ion/content-usage-and-attribution-guide/)
- Cesium assets may not be cached longer than each asset specifies, and using them in software requires an active Cesium ion account — [Cesium content usage and attribution guide](https://cesium.com/learn/ion/content-usage-and-attribution-guide/)
- Downloading Cesium World Terrain for offline use is forbidden by the standard terms, though a commercial licence for a full copy can be bought — [Cesium forum](https://community.cesium.com/t/does-cesium-for-unreal-work-offline/17271)
- Cesium World Terrain is curated from open and commercial sources with resolution varying by region — [Cesium World Terrain](https://cesium.com/platform/cesium-ion/content/cesium-world-terrain/)

### Inferences
- Shippable, free and legally clean imagery is limited to Sentinel-2 and Landsat. At 10 m a pixel covers a whole pitch, so imagery can drive colour, snowline, rock/ice/moraine masks and distant views, while close-range appearance has to come from procedural and scanned materials.
- Streamed Google/Bing layers remain useful in two legal ways: as a live, online-only context layer in the expedition-management mode, and as visual reference for artists. They cannot be the offline terrain of the simulator.
- Outside mapped areas Google's tiles are likely just draped satellite imagery on coarse terrain, so they add little over own-built terrain in the high Himalaya.

### Gaps
- No free sub-5 m imagery source for the region was found. I found no evidence either way on Maxar Open Data, Planet NICFI or declassified imagery covering the peaks.
- Esri World Imagery and Mapbox Satellite terms for game/offline use were not retrieved.
- Whether Google has photogrammetric 3D coverage anywhere near the 8000ers was not confirmed (the coverage map is interactive).
- Current Google Map Tiles pricing and free quota not retrieved.
- Landsat 8/9 15 m panchromatic specifics not sourced this session.

## 3. UE5 pipeline: how to turn this data into photoreal terrain on one RTX 5090 PC

### Takeaway
As of late 2026 the current engine is UE 5.8 (June 2026), the last planned UE5 release, and it adds an experimental true-3D "Mesh Terrain" system that can represent overhangs, which the 2.5D Landscape cannot. The production-safe route today is still an offline-built Landscape or Nanite mesh from processed DEMs plus hand-placed or procedural Nanite meshes for cliffs and ice, with Megascans now free for the surface materials.

### Cited Findings
- UE 5.8 released June 2026 and is the last planned major UE5 release as Epic moves to UE6 — [Epic: Unreal Engine 5.8 is now available](https://www.unrealengine.com/en-US/news/unreal-engine-5-8-is-now-available); [PC Gamer](https://www.pcgamer.com/au/software/unreal-engine-5-8-launches-with-improved-terrain-and-vegetation-tools-a-lumen-lite-option-for-faster-global-illumination-and-for-the-times-we-now-live-in-an-open-standard-plugin-for-llm-systems/)
- Mesh Terrain (5.8, Experimental) is a 3D-mesh terrain system that, unlike the 2.5D heightfield Landscape, can build overhangs, floating islands and tunnels; it can start from an imported mesh or heightmap and interoperates with PCG — [Epic: Unreal Engine 5.8 is now available](https://www.unrealengine.com/en-US/news/unreal-engine-5-8-is-now-available); [80.lv](https://80.lv/articles/unreal-engine-5-8-is-out-today-with-big-optimization-improvements-and-mesh-terrain/)
- Early user reports call Mesh Terrain "very experimental", with shadow artefacts under Nanite and open questions on Runtime Virtual Texture support for overhangs — [UE forum: shadows on mesh terrain](https://forums.unrealengine.com/t/shadows-on-mesh-terrain/2744029); [UE forum: Introduction to Mesh Terrain](https://forums.unrealengine.com/t/knowledge-base-introduction-to-mesh-terrain/2707493)
- UE 5.8 also added a "Lumen Lite" option for faster global illumination — [PC Gamer](https://www.pcgamer.com/au/software/unreal-engine-5-8-launches-with-improved-terrain-and-vegetation-tools-a-lumen-lite-option-for-faster-global-illumination-and-for-the-times-we-now-live-in-an-open-standard-plugin-for-llm-systems/)
- UE 5.7 (November 2025) made the PCG framework and Substrate materials production-ready; Nanite Foliage remained experimental — [Epic: Unreal Engine 5.7 is now available](https://www.unrealengine.com/news/unreal-engine-5-7-is-now-available); [Digital Production](https://digitalproduction.com/2025/11/12/unreal-engine-5-7-foliage-pcg-and-in-editor-ai/)
- Nanite landscape tessellation/displacement has had repeated regressions: reported broken since 5.6, a fix for landscapes over 64 components per proxy in 5.7, displacement pushing the wrong way on landscapes with non-default Z scale (UE-367789, reported still present in 5.8), and a report that displacement working in 5.7.4 fails in 5.8 — [UE forum](https://forums.unrealengine.com/t/is-nanite-tessellation-broken-on-terrain-since-5-6/2163989); [UE forum](https://forums.unrealengine.com/t/nanite-tessellation-pushes-displacement-in-the-wrong-direction-on-landscapes-with-z-scale-ue-367789-still-in-5-8/2845653); [UE forum](https://forums.unrealengine.com/t/nanite-displacement-bugged-in-exact-same-landscape-in-ue-5-8-but-not-in-ue-5-7/2739815)
- Enabling tessellation on a landscape multiplied raster bins about eightfold in one user's test (64 components: 64 to 576 bins) — [UE forum](https://forums.unrealengine.com/t/nanite-landscapes-component-counts-and-performance-overhead/2836494)
- Landscape components max out at 511x511 vertices (255x255 quads, 2x2 subsections); the landscape is then scaled for the desired metres per vertex (forum answer, not Epic documentation) — [UE forum](https://forums.unrealengine.com/t/nanite-landscapes-component-counts-and-performance-overhead/2836494)
- Epic's heightmap import guidance gives Z scale = height in metres x 100 x 0.001953125 (i.e. range in cm / 512) — [Epic: importing and exporting landscape heightmaps](https://dev.epicgames.com/documentation/unreal-engine/importing-and-exporting-landscape-heightmaps-in-unreal-engine)
- A GeoTIFF DEM can be converted to a 16-bit PNG with GDAL Translate, scaling over the raster's real min/max elevation; ENVI .r16 is an alternative output — [Cesium4Unreal community wiki](https://github.com/jgoffeney/Cesium4Unreal/wiki/Height-Maps); [UE forum](https://forums.unrealengine.com/t/attempting-to-import-elevation-data-geotiff-into-unreal-engine-5-5/2118619)
- Houdini Engine for Unreal passes landscapes as heightfield, points or mesh and can convert landscapes to static meshes; Gaea 2 has a Gaea2Unreal bridge, faster Erosion 2 and "Surface" nodes for small-scale erosion detail after generation — [SideFX docs](https://www.sidefx.com/docs/houdini/unreal/landscape/generate.html); [CG Channel on Gaea 2.0](https://www.cgchannel.com/2024/08/quadspinner-releases-gaea-2-0)
- GDC 2023 talk "Creating Realistic Landscapes in Unreal with Houdini" covers this pipeline — [GDC Vault](https://www.gdcvault.com/play/1029010/Creating-Realistic-Landscapes-in-Unreal)
- Megascans: Epic made the library free again in November 2026 (most assets immediately, the remainder by 12 November 2026), with refunds as account credit for purchases after 1 January 2025; secondary reports only — [CG Channel](https://cgchannel.com/2026/11/epic-has-made-megascans-free-again-for-good-this-time); [Digital Production](https://digitalproduction.com/2026/11/13/quixel-megascans-free-again)
- Fab Standard License lets assets, including Megascans, be used in any engine or tool and lets you commercially distribute projects that incorporate them, but not redistribute the source assets; Fab's summary is not binding, the full EULA is — [Epic: Fab launch post](https://www.unrealengine.com/blog/fab-epics-new-unified-content-marketplace-launches-today); [UE forum: Fab licence](https://forums.unrealengine.com/t/fab-license/2693908); [Epic: licenses and pricing in Fab](https://dev.epicgames.com/documentation/en-us/fab/licenses-and-pricing-in-fab)

### Inferences
- Recommended architecture: (a) offline-built terrain as the simulator's ground truth, because it is the only option that works offline, is deterministic for route logic and collision, and is licence-clean; (b) Cesium for Unreal as an optional online globe/context layer in the expedition-management mode, where its georeferencing makes live weather, GPS tracks and camp positions straightforward.
- Heightmap precision is adequate: with 16-bit heights, a massif with 5,000 m of relief has about 7.6 cm vertical steps (5,000 m / 65,536). The resolution limit is the source DEM, not UE.
- Scale is manageable on one PC. A 40 x 40 km massif at 8 m is 5,000 x 5,000 samples; upsampled to 1–2 m for erosion detail it becomes 20–40k samples per side, which must be tiled (World Partition) and is where build time and disk, not GPU, become the constraint. Fourteen massifs should be separate levels rather than one continuous world.
- The 30 m and 8 m data are a skeleton. Everything a climber sees within 100 m must be synthesised: erosion/strata detail from Gaea or Houdini conditioned on the real DEM, then material-level displacement. This is credible landscape reconstruction, not survey truth, and the tool should say so wherever it is used for route decisions.
- Heightmaps cannot hold overhangs, seracs, bergschrunds, crevasse walls or truly vertical faces (one height per XY, and a vertical wall spans zero or one DEM cells). Options: Nanite static meshes placed over the landscape with holes cut beneath; converting steep zones to full 3D meshes in Houdini; or UE 5.8 Mesh Terrain once it matures. Named features (Khumbu Icefall, Hillary Step area, Bottleneck serac, Kinshofer Wall) need hand or procedural modelling from photographs, since no free dataset resolves them outside the Khumbu lidar footprint.
- Given the Nanite landscape displacement bug history, pin an engine version (5.7.x looks safer than 5.8 for this specific feature) and test displacement at the large Z scales real mountains need, since the open bug concerns exactly non-default Z scale.
- Free Megascans removes the main material cost; verify the EULA text directly because the "free for good" news rests on trade-press reports.
- Background knowledge, unverified here: Epic's recommended maximum single Landscape is 8129x8129; Large World Coordinates (double precision, UE 5.0+) remove the old ~20 km world limit; Epic ships a Georeferencing plugin for mapping engine coordinates to a projected CRS; volumetric clouds, Sky Atmosphere, virtual shadow maps and Lumen are the standard stack for high-altitude lighting; Virtual Heightfield Mesh predates Nanite landscape and is largely superseded.

### Gaps
- Epic's documentation could not be opened (dev.epicgames.com blocked), so official figures for recommended/maximum landscape sizes, World Partition landscape regions, Large World Coordinates limits, the Georeferencing plugin and Virtual Heightfield Mesh status are unsourced.
- No sourced information on Cesium for Unreal's collision/physics behaviour, performance against Landscape, or its compatibility with UE 5.8.
- No source found on super-resolution or learned upscaling of real DEMs, or on any established workflow for crevasses, seracs and glacier ice in UE5.
- No VRAM/performance benchmarks for large Nanite terrains on an RTX 5090.
- World Machine not researched; Gaea 2 licence tiers and price not retrieved.
- Epic's own Megascans announcement and the current Fab EULA text were not read directly; the AI-training licence change is reported by CG Channel only.

## 4. What existing products show is achievable from this kind of data

### Takeaway
Products built from global DEMs plus draped imagery look convincing from the air and poor at climbing distance; the only product that looked real at human scale on Everest (Everest VR) did it with bespoke photogrammetry of a few scenes, not with open data.

### Cited Findings
- Everest VR (Sólfar/RVX, 2016, Unreal Engine 4) was built from roughly 300,000 high-resolution photographs via photogrammetry into a point cloud, mesh and textures, with manual texture retouching — [PetaPixel](https://petapixel.com/2015/11/14/300000-high-res-photos-used-to-create-the-ultimate-virtual-reality-everest-climb); [Epic developer interview](https://www.unrealengine.com/developer-interviews/unreal-engine-4-summits-mount-everest); [Road to VR review](https://roadtovr.com/everest-vr-review/)
- Microsoft Flight Simulator streams most terrain and imagery from the cloud; quality is a regional patchwork, and mesh detail on cliffs can be distorted; city photogrammetry does not correct rural mountain profiles (third-party analysis, not Microsoft) — [Fly Away Simulation](https://flyawaysimulation.com/ask/answers/msfs-2024-whole-world-accuracy/)
- Where Microsoft upgraded DEMs (UK and Ireland world update) height data went from about 20 m to about 1–2 m — [Xbox Wire](https://news.xbox.com/2024/07/24/biggest-world-update-ever-microsoft-flight-simulator-best-yet/)
- The Himalaya is served by paid third-party add-ons: Orbx Himalaya and Central Asia Mesh at 10 m from three sources; Karma Studios "Project Nepal: High Himalayas" for MSFS 2024 with high-resolution elevation and hand-sculpted terrain for Everest, Annapurna, Manaslu, Makalu; Aerosoft Mt. Everest Airports Vol. 3 with very-high-resolution Khumbu Glacier and Icefall data — [MSFS forum: Orbx mesh](https://forums.flightsimulator.com/t/release-himalaya-and-central-asia-mesh-orbx/471646); [flightsim.to](https://flightsim.to/news/825/project-nepal-high-himalayas-brings-the-roof-of-the-world-to-msfs-2024); [flightsim.to store](https://flightsim.to/store/product/aerosoft-mt-everest-airports-vol-3-namche-bazaar-to-basecamp)
- A user note on the base sim: satellite photos are stretched over steep mesh, producing blur on mountain faces (pre-2024 post) — [MSFS forum](https://forums.flightsimulator.com/t/himalayas-mountain-range-28-000ft/388760/11)
- FATMAP, the 3D mountain map platform, was shut down by Strava on 1 October 2024; PeakVisor, onX and CalTopo position themselves as replacements — [TechCrunch](https://techcrunch.com/2024/06/26/strava-to-shutter-3d-mapping-platform-fatmap-18-months-after-acquisition); [PeakVisor](https://peakvisor.com/en/news/FATMAP-replacement.html)

### Inferences
- The existence of paid Himalaya mesh add-ons that advertise 10 m data and hand sculpting implies the default flight-sim terrain there is coarser than 10 m, and that even a flight sim needs manual work on Everest. A climbing simulator views the same terrain from 1–100 m, so the detail gap is several orders of magnitude larger.
- The achievable target with free data is "MSFS-add-on quality or better at distance, procedurally plausible up close, hand-built at the named cruxes", with Everest's Khumbu side the one place real sub-metre data exists.
- Stretched-texture blur on steep faces is the visible failure of imagery draping, which supports using triplanar procedural materials driven by slope/altitude/aspect masks instead of draped satellite colour on walls.

### Gaps
- No official statement of MSFS 2020/2024 base DEM source or resolution in the Himalaya was found.
- No sourced information on Google Earth, PeakVisor or 3D RealityMaps data sources and resolution for the 8000ers; RealityMaps/DLR Everest products were not researched successfully.
- No climbing games (e.g. mountaineering sims) were researched for terrain technique.
