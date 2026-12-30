# Fine data sources for K2 upper Abruzzi (A) and Khumbu Icefall / Western Cwm (B)

Researched 2026-12-29. Read-only web research; nothing was purchased, no accounts were created, no large files were downloaded.

- **Area A**: K2 Bottleneck, great serac, Shoulder. 35.875 to 35.885 N, 76.510 to 76.525 E (about 1.5 km2). Optional: K2 massif (about 100 km2) and Godwin-Austen Glacier to Concordia.
- **Area B**: Khumbu Icefall and Western Cwm. 27.98 to 28.01 N, 86.85 to 86.93 E (about 26 km2).

How to read the "Confirmed?" notes: **confirmed** means I checked it against the provider's own catalogue, API or file listing today; **inferred** means it follows from a description but I did not see the data; **not confirmed** means I could not establish it.

---

## 1. Headline

| | Area A (K2) | Area B (Khumbu) |
|---|---|---|
| Free elevation finer than 8 m | **None found.** Only the 8 m HMA strips (6 along-track + 2 cross-track strips intersect the box). | **Yes, two sources.** (1) NSIDC `HMA2_DCG_SMB` 2 m DEMs, 2015 and 2016. (2) National Geographic 2019 helicopter lidar on Dryad, CC0. |
| Free imagery finer than 10 m | None | None |
| Cheapest paid route to about 0.5 to 1 m | Buy archive stereo (Pleiades 50 cm from about USD 625, Pleiades Neo 30 cm from about USD 1,060 for the 25 km2 minimum) or an off-the-shelf 50 cm DSM (Vantor Vivid Terrain / Precision3D, about EUR 225 for the 10 km2 minimum on UP42). | Free data probably suffices for elevation. Paid only for 30 to 50 cm imagery (from about USD 310 to 640 for 25 km2). |
| Main blocker | Standard commercial licences do **not** allow the imagery or a DEM derived from it to be put in a public GitHub repository. | Same for any paid imagery. The free data has no such problem. |

---

## 2. Comparison table

Prices are list prices from the named source. "QoR" = quote on request (no public price found).

| # | Source | Type | Resolution | Date | Covers A? | Covers B? | Cost | Login | Public repo + commercial use? |
|---|---|---|---|---|---|---|---|---|---|
| 1 | NSIDC HMA_DEM8m_MOS (current) | DEM mosaic | 8 m | 2002 to 2016 blend | Yes (tile-371), confirmed | Yes (tile-677), confirmed | Free | Earthdata | Yes (NASA open data, cite) |
| 2 | NSIDC HMA_DEM8m_AT / _CT strips | DEM strips | 8 m | per strip, 2009 to 2016 | Yes: 6 AT + 2 CT strips, confirmed by footprint | Yes: 23 AT + 20 CT, confirmed by footprint | Free | Earthdata | Yes |
| 3 | **NSIDC HMA2_DCG_SMB** | DEM + velocity | **2 m** | 2015-10/11, 2016-04, 2016-10 | **No** (Nepal only), confirmed | **Yes**, confirmed by footprint and browse image | Free | Earthdata | Yes (explicitly cleared for public release 1 Mar 2024) |
| 4 | **NatGeo/Rolex 2019 Khumbu lidar (Dryad)** | Lidar point cloud (LAS 1.4) | point cloud; sub-metre to about 1 m grid plausible (density not published) | 27 to 28 May 2019 | No | **Yes** (Lhotse Face base to Dugla), coverage of icefall inferred | Free, 23.0 GB zip | Possibly Dryad login for large file | CC0 per Dryad API. Credit requested; usage note says "for scientific use" |
| 5 | PGC EarthDEM 2 m strips | DEM strips | 2 m | 2009 to 2024 | Likely exists, not confirmed | Likely exists, not confirmed | Free if eligible | NASA CSDA approval | **Not available** to the general public; public release needs approval |
| 6 | Pleiades Glacier Observatory (LEGOS) | DSM | about 2 to 4 m | 2016 to 2025 | **No**, confirmed from footprint KML | **No** (nearest sites: Trambau to the west, Makalu/Mera to the south-east), confirmed | Free | Portal login + licence | CC BY-NC: no commercial use |
| 7 | ITS_LIVE v2 velocity | Glacier velocity | 120 m | 1985 to 2022 annual + static | Yes (inside HMA mosaic outline) | Yes (inside HMA mosaic outline) | Free | None (public S3) | Yes (NASA open, cite) |
| 8 | Millan et al. 2022 velocity (Theia) | Glacier velocity | 50 m | 2017 to 2018 | Yes (global), inferred | Yes (global), inferred | Free | Not confirmed | Licence not confirmed |
| 9 | Airbus Pleiades 50 cm archive | Imagery, mono / stereo / tri-stereo | 0.5 m | 2012 onward | Archive existence not confirmed | Archive existence confirmed in general (PGO-era scenes nearby); exact scenes not confirmed | USD 12.50 / 25.00 / 37.50 per km2, min 25 km2 (LAND INFO, Jan 2026) | Reseller account | No public repo. Web display of small extracts only |
| 10 | Airbus Pleiades Neo 30 cm archive | Imagery, mono / stereo / tri-stereo | 0.3 m | 2021 onward | Not confirmed | Not confirmed | USD 22.50 / 42.50 / 55.00 per km2, min 25 km2 (LAND INFO). UP42: from 1,800 credits/km2, min 5 km2 on 2-day delivery | Reseller account | As above |
| 11 | Vantor (Maxar) WorldView / Legion archive | Imagery, mono / stereo | 0.3 to 0.5 m | 2007 onward | Stereo archive exists (the HMA strips were made from it), confirmed indirectly | Same, confirmed indirectly | 30 cm mono USD 25.50, 50 cm mono USD 15.00, 30 cm stereo USD 45.00, 50 cm stereo USD 28.00 per km2; min 25 km2 (LAND INFO) | Reseller account | Internal use by default. Display & Media add-on needed for public display |
| 12 | Vantor Vivid Terrain / Precision3D | Ready-made DSM | 0.5 m, 3 m CE90/LE90 absolute | built from 2007+ archive | "Global" per UP42; quality at K2 not confirmed | "Global"; not confirmed | UP42: 2,250 credits/km2 (DSM), min 10 km2 | UP42 account | Vendor licence; public redistribution not permitted by default |
| 13 | Airbus WorldDEM Neo | Ready-made DSM | 5 m | radar, about 2017 to 2021 | Not confirmed | Not confirmed | UP42: from 750 credits/km2, min 1 km2 | UP42 account | Vendor licence |
| 14 | Airbus Elevation1 / Elevation0.5 | Custom DSM from Pleiades / Pleiades Neo stereo | 1 m / 0.5 m | on order | On order | On order | QoR | Airbus or reseller | Vendor licence |
| 15 | Planet SkySat | Imagery | 0.5 m | 2014 onward | Not confirmed | Not confirmed | QoR. Conflicting minimums published (25 and 100 km2) | Reseller | Vendor licence |
| 16 | New stereo tasking | Imagery | 0.3 to 0.5 m | new | Yes if tasked | Yes if tasked | Pleiades 50 cm stereo USD 36.25/km2 min 100 km2; Pleiades Neo stereo USD 63.75/km2; Vantor 30 cm stereo USD 65/km2 min 50 km2 (LAND INFO) | Reseller | Vendor licence |

UP42 credits: UP42's pricing FAQ says 100 credits = 1 euro (one regional docs page says 1 US dollar; treat as about 1 unit of either). On that basis 1,800 credits/km2 = about EUR 18/km2, 2,250 = about EUR 22.50/km2, 750 = about EUR 7.50/km2.

LAND INFO's sheet says: "Prices subject to change without notice, only valid for North American end-users." A UK or EU buyer should get a quote.

---

## 3. Free sources in detail

### 3.1 NSIDC HMA 8 m strips (HMA_DEM8m_AT, HMA_DEM8m_CT), Shean 2017
- **What**: the individual stereo-pair DEMs that the current 8 m mosaic was blended from. Source imagery GeoEye-1, QuickBird-2, WorldView-1/2/3 at about 0.5 m.
- **Is there a 2 m HMA version for K2?** No. I searched NASA CMR: the only 2 m HMA collections are `HMA2_DCG_SMB` (Nepal, see 3.2) and two Chamoli (India) disaster composites. No 2 m product covers K2.
- **Strips over area A (confirmed by CMR footprint search, box 76.50 to 76.53 E, 35.87 to 35.89 N)**:
  - `HMA_DEM8m_AT_20101013_0552_1030010007867000_1030010007797100.tif` (8 MB)
  - `HMA_DEM8m_AT_20101101_0602_1030010007367000_10300100077FE400.tif` (11 MB)
  - `HMA_DEM8m_AT_20110802_0609_103001000C798400_103001000C660B00.tif` (12 MB)
  - `HMA_DEM8m_AT_20150204_0540_103001003D8C1600_103001003DA63900.tif` (103 MB)
  - `HMA_DEM8m_AT_20151008_0547_10500100019E3000_10500100019E3200.tif` (15 MB)
  - `HMA_DEM8m_AT_20160926_0551_1040010021988000_1040010022219B00.tif` (39 MB; its western edge is at about 76.52 E so it only clips the box)
  - `HMA_DEM8m_CT_20091103_0546_10504100020D0700_1050410002149000.tif` (14 MB)
  - `HMA_DEM8m_CT_20101013_0553_103001000658A000_103001000735BB00.tif` (10 MB)
- **Sharper or more complete than the mosaic?** Not confirmed. The mosaic is a blend of these strips, so a single clean strip can be crisper (no averaging of mis-registered or different-date surfaces) but will have more holes. I looked at the public hillshade previews (about 60 m per pixel): the steep south and east faces of K2 are dark in all of them, and at that scale I could not tell shadow from missing data. The 2010-11-01 and 2011-08-02 strips look the most complete around the summit; the 2015-02-04 (winter) and 2016-09-26 strips look poor there. This needs a real test with the GeoTIFFs. Honest expectation: a modest gain at best; still 8 m posting.
- **Strips over area B**: 23 AT + 20 CT (confirmed). Superseded for B by 3.2.
- **Access**: https://nsidc.org/data/hma_dem8m_at/versions/1 and https://nsidc.org/data/hma_dem8m_ct/versions/1 . Direct files under `https://data.nsidc.earthdatacloud.nasa.gov/nsidc-cumulus-prod-protected/HMA/HMA_DEM8m_AT/1/YYYY/MM/DD/<name>.tif`. Free NASA Earthdata login required. Hillshade previews are public with no login under `.../nsidc-cumulus-prod-public/...<name>_hs_az315.png`.
- **Licence**: NASA open data policy; no redistribution restriction; citation requested. Derived products can go in a public repository and a commercial product.

### 3.2 NSIDC HMA2_DCG_SMB: 2 m DEMs for six debris-covered glaciers in Nepal (area B only)
- **What**: 2 m DEMs plus surface velocity (VX, VY, VM) and mass-balance rasters, from WorldView-1/2/3 and GeoEye-1 stereo. DOI 10.5067/DARPX4AR2OYO. EPSG:32645.
- **Granules that cover B (confirmed by CMR footprint)**:
  - `HMA2_DCG_SMB_ILS_ANNUAL_...` (Imja-Lhotse Shar): footprint 86.800 to 86.991 E, 27.882 to 28.033 N. **Covers the whole of box B.** DEMs dated 2015-10-02 and 2016-10-29. Granule 965 MB.
  - `HMA2_DCG_SMB_KHU_ANNUAL_...` (Khumbu): 86.742 to 86.907 E, 27.859 to 28.033 N. Covers the icefall and the lower Cwm, stops at 86.907 E. DEMs 2015-11-02 and 2016-10-25. Granule 583 MB.
  - `HMA2_DCG_SMB_BCN_SEASONAL_...`: same footprint as KHU, DEMs 2015-11-02, 2016-04-22 (pre-monsoon, climbing season), 2016-10-25. Granule 1,080 MB.
- **Quality (confirmed from the public browse PNGs)**: the Western Cwm floor, the icefall, base camp and the Khumbu tongue have valid data. There are holes on the steepest ground: the Nuptse north wall, the Lhotse Face, the Everest summit pyramid and south-west face, and a patch at the foot of the icefall on the Nuptse side. Those holes should be filled from the lidar (3.3) or the 8 m mosaic.
- **Velocity**: the VX/VY rasters give flow direction for the Khumbu at far finer scale than ITS_LIVE. Their grid spacing is not stated on the landing page (not confirmed).
- **Access**: https://nsidc.org/data/hma2_dcg_smb/versions/1 . Files at `https://data.nsidc.earthdatacloud.nasa.gov/nsidc-cumulus-prod-protected/HMA/HMA2_DCG_SMB/1/2015/10/02/HMA2_DCG_SMB_ILS_ANNUAL_DEM_20161029T0451Z_V01.0.tif` and similar. Earthdata login.
- **Licence**: NASA open data. The record states it "was granted permission for public release on 1 March 2024" under the NRO EOCL programme. Public repo and commercial use are fine; cite the dataset.

### 3.3 National Geographic and Rolex Perpetual Planet Everest Expedition 2019: helicopter lidar of the Khumbu Glacier
- **Published?** Yes. Dryad, DOI 10.5061/dryad.73n5tb2vx, "High resolution lidar data of the Khumbu glacier", A. Tait (National Geographic Society), published 2020-10-29. https://datadryad.org/dataset/doi:10.5061/dryad.73n5tb2vx
- **What**: Riegl VQ-480II airborne lidar flown 27 to 28 May 2019, up to 530 m above ground, operated up to 6,400 m. LAS 1.4, strip-aligned, ground control applied.
- **Coverage**: "from the base of the Lhotse Face in the Western Cwm to the trekking village of Dugla". The icefall and base camp lie between those end points, so coverage of B is **inferred, not confirmed** (no footprint is published; you only find out by opening the file).
- **Resolution**: point density is not published. The usage note warns of "sparser point density in some of the snow and ice areas". A 0.5 to 1 m grid on rock and debris and roughly 1 to 2 m on clean snow is a reasonable expectation, not a confirmed figure.
- **Size**: one file, `Nat_Geo_Everest_LiDAR.zip`, 23.01 GB (23,014,880,075 bytes).
- **Licence**: Dryad's API reports CC0-1.0 (public domain dedication). The authors' usage note says the data "are provided for scientific use and should credit the National Geographic and Rolex's Perpetual Planet Everest Expedition and National Geographic Society". CC0 legally permits commercial use and redistribution; the note is a request. Recommended: credit as asked, and consider a courtesy email to National Geographic before a commercial launch.
- **Photogrammetry from the same expedition** (base camp and the wider massif, shown in the "Mapping Mount Everest" story map): I found **no public release** of the photogrammetric model or imagery.

### 3.4 Other Everest surveys checked
- **2020 China / Nepal height survey**: airborne gravity (12,700 km2), GNSS and levelling. No public DEM or lidar release found.
- **King et al. 2020 (One Earth)**, St Andrews dataset DOI 10.17630/b453ff7d-7cd0-45cf-b31e-50847227b60c, and King's Khumbu 1984 to 2015 record on Zenodo: these are elevation-change (difference) grids, not a standalone fine DEM. Not useful for terrain.
- **Kraaijenbrink / Immerzeel UAV surveys** (Zenodo 3824264, CC BY 4.0, 20 cm DEMs): Langtang and Lirung glaciers only. Not Khumbu.
- **Pritchard et al. 2026 (ESSD 18, 199)**: helicopter radar ice thickness for Khumbu, UK Polar Data Centre DOI 10.5285/e39647f5-fb72-4d16-acbd-9784ed2167b8. Not a surface DEM.
- **OpenTopography**: no Khumbu, Everest, K2 or Baltoro high-resolution dataset found. Its only Nepal community dataset is terrestrial lidar of 2015 landslides near Kathmandu. Its global DEMs (Copernicus 30 m, etc.) are coarser than what the project already has.

### 3.5 K2 / Baltoro research DEMs
- Searched Zenodo, PANGAEA and the literature for Pleiades, SPOT or WorldView DEMs of K2, the Baltoro or the Godwin-Austen Glacier. **None found** as a public dataset.
- DLR (German Aerospace Center) built a K2 model in 2010 to 2011 from specially tasked WorldView-2 tri-stereo for the Kaltenbrunner expedition, with 3D RealityMaps. The model exists but I found no public download and no published licence terms. It would be a direct enquiry to DLR EOC or 3D RealityMaps (QoR).

### 3.6 PGC EarthDEM
- 2 m strips, 363,560 strips dated 2009 to 2024 in the October 2025 release, 60 S to 60 N.
- **Not public for this region.** PGC: release of non-polar DEMs derived from Maxar imagery is limited "to federal employees/contractors and federally-funded researchers", verified by NASA CSDA. The only public subset is the North American Great Lakes.
- Even with access, NASA states public release of Vantor-derived material needs approval. Not a route for a commercial product unless the owner has a US federal research affiliation.

### 3.7 Pleiades Glacier Observatory (CNES / LEGOS)
- DSMs of 140 glacier sites, CC BY-NC 4.0, portal https://a2s-dissemination.u-strasbg.fr , guide at https://www.legos.omp.eu/pgo/get-data/ .
- I parsed the published footprint KMLs (476 files). **No site covers K2 or the Karakoram near it. No site covers box B**: the nearest are Trambau (ends at 86.76 E), Makalu (starts at 86.877 E but only up to 27.966 N) and Mera (further south).
- Non-commercial licence would rule it out anyway.

### 3.8 Glacier velocity (flow direction)
- **ITS_LIVE v2** (NSIDC-0776 v2): **120 m** confirmed, annual mosaics 1985 to 2022 plus a static climatology. High Mountain Asia is one mosaic named `RGI14A` (it contains 421 datacubes; both K2 and Khumbu fall inside its outline; I did not check per-pixel validity).
  - Public, no login: `https://its-live-data.s3.amazonaws.com/velocity_mosaic/v2/static/cog/ITS_LIVE_velocity_120m_RGI14A_0000_v02_vx.tif` and `..._vy.tif` (about 755 MB each, cloud-optimised so a small window can be read without downloading the whole file), `..._v.tif` (702 MB).
  - Annual: `.../velocity_mosaic/v2/annual/ITS_LIVE_velocity_120m_RGI14A_2022_v02.nc` (1.3 GB).
  - Browser: https://nsidc.org/apps/itslive/ . Project: https://its-live.jpl.nasa.gov/ .
  - Caveat: 120 m is about the width of the Bottleneck serac itself and a third of the icefall's width. Fine for the Godwin-Austen, Baltoro and Khumbu trunk; too coarse for the serac.
- **Finer, Khumbu**: the VX/VY rasters inside `HMA2_DCG_SMB` (3.2), 2015 to 2016.
- **Finer, both**: Millan et al. 2022, 50 m, 2017 to 2018, DOI 10.6096/1007, tiles at https://maps.theia-land.fr . Licence not confirmed.

### 3.9 Free imagery finer than 10 m: none usable
- **ESA Third Party Missions** (Pleiades, Pleiades Neo, SPOT, WorldView): free, but only by accepted research project proposal, for R&D, with ESA minimums of 25 km2 archive / 100 km2 new. Not for a commercial product.
- **USGS declassified** (Corona, Hexagon): public domain, roughly 2 to 9 m, black and white film from the 1960s to 1980s, needs heavy geometric correction. Stated from general knowledge; I did not search EarthExplorer for scenes over either area.
- **Esri World Imagery / Wayback, Google, Bing**: sub-metre in places, but the terms forbid extracting, caching or redistributing the pixels or deriving datasets from them. Not usable.
- **Planet NICFI**: tropical-forest basemaps at about 4.8 m; the public programme ended in January 2025, was non-commercial only, and never covered the Karakoram. Not usable.
- **Maxar Open Data (Nepal earthquake 2015)**: catalogue is CC BY-NC; Everest coverage not confirmed. Not usable commercially.

---

## 4. Paid sources in detail

### 4.1 Worked costs at list price (LAND INFO, January 2026, USD, North American end users)

| Purchase | Area billed | Mono | Stereo | Tri-stereo |
|---|---|---|---|---|
| Area A, Pleiades 50 cm archive | 25 km2 minimum | 312.50 | 625.00 | 937.50 |
| Area A, Pleiades Neo 30 cm archive | 25 km2 minimum | 562.50 | 1,062.50 | 1,375.00 |
| Area A, Vantor 50 cm archive (pan-sharpened) | 25 km2 minimum | 375.00 | 700.00 | n/a |
| Area A, Vantor 30 cm archive (pan-sharpened) | 25 km2 minimum | 637.50 | 1,125.00 | n/a |
| K2 massif 100 km2, Pleiades 50 cm archive | 100 km2 | 1,250 | 2,500 | 3,750 |
| K2 massif 100 km2, Pleiades Neo 30 cm archive | 100 km2 | 2,250 | 4,250 | 5,500 |
| K2 massif 100 km2, Vantor 30 cm archive | 100 km2 | 2,550 | 4,500 | n/a |
| Area B (about 26 km2), Pleiades Neo 30 cm archive | 26 km2 | 585 | 1,105 | 1,430 |
| Area B, Vantor 30 cm archive | 26 km2 | 663 | 1,170 | n/a |
| New tasking, Pleiades 50 cm | 100 km2 minimum | 2,125 | 3,625 | 6,250 |
| New tasking, Pleiades Neo 30 cm | 100 km2 minimum (per UP42) | 3,250 | 6,375 | 8,250 |
| New tasking, Vantor 30 cm | 25 km2 mono / 50 km2 stereo | 812.50 | 3,250 | n/a |

Notes from the same sheet: Vantor "80% High Demand uplift for 30 cm ... in select geographies" may apply; Vantor default licence is single user, internal; Airbus default licence is "Standard or Background", 30% uplift for both; Airbus offers a 50% education discount and Vantor 30% (not applicable to a commercial buyer). Tasking over 8,000 m peaks will attract "challenging tasking" uplifts and long waits for a cloud-free, low-shadow pass.

Smaller minimums exist elsewhere:
- UP42, Pleiades Neo archive: from 1,800 credits/km2 with a 5 km2 minimum on 2-day "integrated" delivery (0.1 km2 on 10-minute delivery; 25 km2 for HD15 and non-integrated). So area A as mono imagery could be about 5 km2 x EUR 18 = **about EUR 90**. Whether stereo pairs can be ordered at that minimum is not confirmed.
- UP42, Vantor imagery: 1 km2 minimum chargeable area. Vantor's own developer docs also state 1 km2 for archive. Price per km2 on UP42 not retrieved.
- SkyWatch lists Maxar 30 cm "from $19.00 per sq. km" (page date unclear).
- SkyFi: "archive starts at 1 km2"; its August 2025 sheet (seen only in a search snippet, PDF link now dead) listed a stereo-derived DSM at USD 215/km2 with a 25 km2 minimum. Unverified.

### 4.2 Ready-made elevation
- **Vantor Vivid Terrain / Precision3D 50 cm DSM**: UP42 lists DSM 2,250, DTM 2,700, bundle 3,600 credits/km2; AOI 10 to 1,000 km2; minimum charge 10 km2; 3 m CE90 absolute, 1 m relative; "global". So about **EUR 225 for the minimum 10 km2 around the Bottleneck**, about EUR 2,250 for the 100 km2 massif. Not confirmed: whether a tile actually exists over K2's summit and how it looks on near-vertical ice (multi-view stereo from space usually smears or holes exactly there). Ask for a sample or preview before paying.
- **Airbus WorldDEM Neo 5 m DSM**: from 750 credits/km2, minimum 1 km2 (UP42). Radar-derived; 5 m is only a small step from the current 8 m and radar suffers layover on steep faces. Not recommended.
- **Airbus Elevation1 / Elevation0.5** (custom DSM from Pleiades / Pleiades Neo stereo): no public price. QoR.
- **Apollo Mapping** announced (April 2026 blog) a new, smaller minimum order for 50 cm Vantor Vivid Terrain DEMs; I could not open the page (HTTP 403), so the figure is not confirmed.
- **Do it yourself**: buy archive stereo or tri-stereo (4.1) and compute a 1 m DEM with the open-source NASA Ames Stereo Pipeline, the same method Shean used for the HMA DEMs. Cheapest route to a 1 m DEM of area A: Pleiades 50 cm archive stereo, USD 625. The resulting DEM is still bound by the imagery licence (4.3).

### 4.3 Licence limits (this is the decision that matters)
- **Vantor / Maxar**: default is the Internal Use licence (one organisation, no sharing of data). Public web display is allowed only in a "secure, non-extractable, non-downloadable format". A **Display & Media** option broadens publishing rights for about a 20% surcharge (figure from a European Space Imaging summary) and requires on-image attribution. The licence texts I found are dated 2021; confirm current terms.
- **Airbus**: Standard licence allows internal use and posting an **extract** on a website with credit; older versions cap an extract at 1024 x 1024 pixels, the January 2026 Pleiades Neo version at 2048 x 2048. My recollection, not confirmed today, is that Airbus treats a DEM computed from its stereo as a product derivative that stays under the licence, not as a free "derivative work". Ask the reseller in writing.
- **Consequences for this project**:
  1. Neither vendor's standard licence permits committing the imagery, an orthomosaic, or a DEM derived from it to a **public GitHub repository**. Keep such data out of the repo (private storage, git-ignored, fetched by a script that needs the owner's credentials).
  2. Showing rendered views, stills and video from the viewer in a commercial product is the normal use case for a display-type licence, with attribution. Shipping the raw textures and heightmaps inside a downloadable app is redistribution and needs explicit written permission (expect a multi-user or OEM uplift, QoR).
  3. Only the free NASA and Dryad data (sections 3.1 to 3.3, 3.8) can be redistributed publicly.

---

## 5. Ranked recommendation

### Area A: K2 Bottleneck, serac, Shoulder
1. **Free, do first**: download the eight 8 m strips listed in 3.1 (about 210 MB total) and compare each against the mosaic over the Bottleneck. Start with `20110802` and `20101101`. Expect a small gain at most. Add ITS_LIVE vx/vy for the Godwin-Austen flow direction.
2. **Best paid value**: run a free archive search (LAND INFO search.landinfo.com needs no login; Airbus OneAtlas; UP42 catalogue) for **stereo or tri-stereo** over 35.88 N 76.51 E, summer, high sun, low off-nadir. If a good Pleiades 50 cm tri-stereo exists: about USD 940 for 25 km2, giving a 1 m DEM plus a 50 cm ortho. Pleiades Neo 30 cm tri-stereo: about USD 1,375. Tri-stereo matters here because two-view stereo loses the back of steep faces.
3. **Quick alternative**: Vivid Terrain / Precision3D 50 cm DSM, about EUR 225 for 10 km2, but only after seeing a preview over the summit.
4. **Whole massif and Godwin-Austen to Concordia**: not cheap at 30 cm (USD 4,250 to 5,500 per 100 km2 in stereo). Recommend staying on the free 8 m + Sentinel-2 there, or SPOT 6/7 1.5 m mono at USD 2.50/km2 (USD 250 per 100 km2) for a sharper drape.
5. **Realistic limit**: no satellite product will resolve the overhanging serac face well; it is near-vertical and seen almost edge-on from orbit. The eventual fix for that one feature is ground or drone photogrammetry (expedition photos, summit-day footage) fused onto the satellite DEM, which the owner would own outright.

### Area B: Khumbu Icefall and Western Cwm
1. **Free, do first**: `HMA2_DCG_SMB` ILS DEM of 2016-10-29 (whole box) and the BCN DEM of 2016-04-22 (climbing-season surface for the icefall), 2 m. About 1 to 2 GB of downloads. This alone is a 4x linear improvement on the current data.
2. **Free, best detail**: the 2019 National Geographic lidar (23 GB, CC0). Grid at 0.5 to 1 m, use it where it has points, fall back to the 2 m DEM, then the 8 m mosaic. Needs the owner's go-ahead for the 23 GB download and a decision on the "scientific use" note.
3. **Paid, only for imagery**: 30 cm archive mono over about 26 km2: Pleiades Neo about USD 585, Vantor about USD 663. Pick a date near the DEM date if possible; the icefall moves roughly a metre a day, so imagery and elevation from different years will not line up crevasse for crevasse.
4. Flow direction: VX/VY from `HMA2_DCG_SMB`; ITS_LIVE for the regional picture.

---

## 6. What needs the owner to pay or sign

| Item | Pay? | Sign / accept? |
|---|---|---|
| NSIDC HMA strips and HMA2_DCG_SMB 2 m DEMs | No | Free NASA Earthdata account (the project presumably already has one) |
| NatGeo 2019 lidar (Dryad) | No | Possibly a free Dryad login for the 23 GB file. Owner to decide on credit wording and whether to notify National Geographic |
| ITS_LIVE | No | Nothing |
| Millan 50 m velocity | No | Licence to be read before use |
| PGC EarthDEM | No | NASA CSDA eligibility + EULA. Owner almost certainly not eligible |
| ESA Third Party Missions | No | Research proposal; non-commercial. Not suitable |
| Pleiades Glacier Observatory | No | CC BY-NC licence; no coverage anyway |
| Any Airbus imagery or elevation (Pleiades, Pleiades Neo, SPOT, WorldDEM Neo, Elevation1/0.5) | **Yes** | **Airbus EULA** via reseller account (UP42, LAND INFO, Apollo, SkyWatch, SkyFi) |
| Any Vantor/Maxar imagery or Vivid Terrain / Precision3D | **Yes** | **Vantor EULA**, plus Display & Media add-on for public display |
| Planet SkySat | **Yes** | Planet EULA via reseller |
| New tasking | **Yes** (USD 3,000+) | As above |
| DLR / 3D RealityMaps K2 model | Probably | Direct enquiry |

Owner decisions:
1. Is the product allowed to depend on data that cannot live in the public repository? If not, area A stays at 8 m.
2. Budget ceiling for area A (about USD 625 to 1,400 for stereo, or about EUR 225 for a ready-made DSM).
3. Go-ahead for the 23 GB lidar download and the attribution approach.
4. Whether to buy 30 cm imagery for B (about USD 600) once the free 2 m DEM is in and judged.

---

## 7. Not confirmed (plainly)

- Whether any single 8 m strip is actually better than the mosaic on the Bottleneck (needs the GeoTIFFs).
- Whether the lidar covers every part of the icefall, and its point density.
- Whether archive **stereo** from Pleiades, Pleiades Neo or Legion exists over area A with usable sun and snow conditions. Requires a catalogue search.
- Whether Vivid Terrain / Precision3D has valid data on K2's summit pyramid.
- Current exact wording of Airbus and Vantor licences on DEMs derived from stereo and on shipping data inside an app.
- Prices for Airbus Elevation1/0.5, SkySat, Precision3D outside UP42, and all non-North-American reseller pricing.
- Grid spacing of the velocity rasters in `HMA2_DCG_SMB`; licence of the Millan 50 m velocity.
- LAND INFO's web pricing page and Apollo Mapping's blog returned HTTP 403; LAND INFO figures come from its January 2026 PDF, which I did read in full.

## 8. Sources

- NASA CMR granule search (queried directly): https://cmr.earthdata.nasa.gov/search/
- https://nsidc.org/data/hma_dem8m_at/versions/1 , https://nsidc.org/data/hma_dem8m_ct/versions/1 , https://nsidc.org/data/hma2_dcg_smb/versions/1
- https://datadryad.org/dataset/doi:10.5061/dryad.73n5tb2vx (and Dryad API record for the licence and size)
- https://www.pgc.umn.edu/data/earthdem , https://registry.opendata.aws/pgc-earthdem/
- https://www.legos.omp.eu/pgo/get-data/ (footprint KMLs: http://etienne.berthier.free.fr/PGO/PGO_all_validated_images.zip)
- https://its-live.jpl.nasa.gov/ , https://nsidc.org/data/NSIDC-0776 , public bucket listing `its-live-data/velocity_mosaic/v2/`
- https://www.theia-land.fr (Millan et al. 2022, DOI 10.6096/1007)
- https://landinfo.com/wp-content/uploads/Imagery_LandInfo_202601-1.pdf
- https://docs.up42.com/data/pleiades-neo , https://docs.up42.com/data/catalog-min-charges , https://docs.up42.com/data/vivid-terrain , https://docs.up42.com/data/worlddem-neo , https://up42.com/pricing
- https://developers.maxar.com/docs/ordering/guides/archive-ordering , https://maxar.com/legal/display-media-license , https://www.euspaceimaging.com/internal-use-license-summary/
- https://space-solutions.airbus.com/legal/licences/ , https://earth.esa.int/eogateway/documents/d/earth-online/spot-pleiades-data-terms-of-applicability
- https://essd.copernicus.org/articles/18/199/2026/ , https://www.dlr.de/en/eoc/latest/news/2011/virtual-flight-around-k2
- https://www.globalforestwatch.org/blog/data-and-tools/planet-imagery-changes-gfw (NICFI end)
