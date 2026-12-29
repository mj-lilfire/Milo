# Western five 8,000 m peaks: K2, Broad Peak, Gasherbrum I, Gasherbrum II, Nanga Parbat

Visual and physical reference for terrain, material and ice-geometry authoring. Research session: 2026-12-29.

## How to read this file

Every claim carries one of these labels.

| Label | Meaning |
|---|---|
| **[S]** | Sourced: read on the cited page (or in the cited PDF's extracted text) during this session. |
| **[S*]** | Seen only in a search-result summary of the cited page, not on the page itself. Treat as weaker than [S]. |
| **[C]** | Computed by me from stated inputs (geodesy, trigonometry, date arithmetic). If an input is unverified the result is marked "[C from U]". |
| **[U]** | Unverified: general knowledge or my inference, not confirmed on a page this session. Do not treat as fact. |

Things to know before relying on it:

- **I did not look at any photograph.** Web pages were read as text. Every colour statement is either a geologist's written description [S] or my inference [U]. No colour here is a measured photo sample. Section 0.7 says how to close that gap.
- **Route altitudes disagree between sources** by 100-300 m (camps move year to year, and sources round). Where they disagree both figures are given.
- **Commons licences** are what the Wikimedia Commons API returned on 2026-12-29. Check the file page before shipping anything; a wrong licence tag on Commons is the uploader's error but your liability.
- No names of people killed in recent accidents are included. Historic feature names (Mummery Rib, Merkl Gully, Welzenbach Couloir, Gilkey Memorial) are kept because they are the place names.

---

## 0. Shared regional reference

### 0.1 Positions and tiles

| Peak | Lat, Lon (given) | UTM 43N easting / northing [C] | Sentinel-2 MGRS tile [C] |
|---|---|---|---|
| K2 | 35.8825 N, 76.5133 E | 636,597 / 3,971,974 | **43SFV** |
| Broad Peak | 35.8136 N, 76.5653 E | 641,414 / 3,964,405 | **43SFV** |
| Gasherbrum I | 35.7244 N, 76.6964 E | 653,430 / 3,954,708 | **43SFV** |
| Gasherbrum II | 35.7583 N, 76.6533 E | 649,468 / 3,958,401 | **43SFV** |
| Nanga Parbat | 35.2375 N, 74.5892 E | 462,622 / 3,899,459 | **43SDU** (summit is 0.5 km from the tile's north edge) and **43SDV** |

- All four Karakoram peaks fall in one tile, 43SFV, well inside it (36-53 km from the west edge, 55-72 km from the south edge) [C].
- Nanga Parbat's summit sits at northing 3,899,459, i.e. 541 m south of the 43SDU/43SDV boundary [C]. Sentinel-2 tiles overlap their neighbours by roughly 10 km [U], so both tiles should contain the summit; **use 43SDU for the Rupal (south) side and 43SDV for the Rakhiot side, Fairy Meadows and the Indus** [C].
- Tile IDs were computed with a standard WGS84 UTM/MGRS routine, not confirmed against the Copernicus tiling grid. A search for "43SFV" plus Baltoro returned no page naming the tile [S*]. Confirm in the Copernicus Browser before bulk download.

Inter-peak geometry [C]: K2 to Broad Peak 9.0 km at 148 deg; K2 to Gasherbrum II 18.7 km at 137 deg; K2 to Gasherbrum I 24.1 km at 137 deg; Broad Peak to Gasherbrum II 10.0 km at 128 deg; Gasherbrum I to Gasherbrum II 5.4 km at 314 deg; K2 to Nanga Parbat 188.5 km at 248 deg.

### 0.2 The Baltoro glacier system (shared by the four Karakoram peaks)

Geometry and budget:
- Length 62 km from Conway Saddle (6,200 m) to the snout near Paiju (3,400 m); average width 2.1 km, up to 3.1 km at Gore I; mean slope 3.9% [S].
- Glacier area 524 km2 plus 351 km2 of additional accumulation area; drainage area about 1,500 km2 [S]. A second study gives 660 km2 for glacier plus tributaries and a 62 km centre line, with the main tongue running east to west from Concordia (4,600 m) to a terminus at 3,410 m [S].
- Godwin-Austen Glacier and Baltoro South Glacier converge at Concordia to form the main tongue; 12 further tributaries join below [S].
- Type: "firn-kettle" glacier; firn basins only 5-8 km long, about 10% of glacier length; firn area 29% of glacier area [S]. Meaning for rendering: most of what the camera sees is ablation zone fed by avalanches off the walls.
- Ice thickness at Concordia 858 +/- 50 m (1954 gravity survey) [S].
- Surface velocity: annual mean about 95 +/- 20 m/yr at Concordia; summer maximum 58.5 cm/day just below Concordia [S].
- Source: Mayer et al. 2006, Annals of Glaciology 43 — https://www.cambridge.org/core/product/15D82A0F246442DDBD05B3DEA3585B20/core-reader ; Gibson et al. 2017, Journal of Maps 13(2) (CC BY 4.0) — https://eprints.whiterose.ac.uk/109557/9/Changes%20in%20glacier%20surface%20cover%20on%20Baltoro%20glacier%20Karakoram%20north%20Pakistan%202001%202012.pdf

Debris cover:
- About 38% of the glacier area is debris-covered (+/-5%), about 33% bare ice [S].
- Debris-covered below about 5,000 m, "initially by medial moraines, then gradually increasing to a uniform cover across the entire surface" [S*]. Debris fraction exceeds 50% a few km below the equilibrium line and reaches 70-90% below about 5,000 m; from Urdukas down almost the whole surface is debris, with ponds, streams and bare ice only a few per cent [S].
- Thickness: 0.3 m to more than 1.5 m at the snout, thinning up-glacier; 20-30 cm on the debris-covered flow bands near K2 base camp [S]. Another source gives about 3 m at the terminus [S].
- The debris units keep "distinct margins in the upper and mid-sections of the main glacier tongue, converging to a massive debris unit in the lower 10 km"; they are "initially separated by debris-free ice, but converge below Concordia"; moraines widen with distance from source [S]. **This is the sourced basis for the striped look at Concordia: parallel rock-colour bands with clean white ice between them.**
- Debris lithology by area (2012): gneiss 52.9%, granite 29.8%, schist 11.8%, metasediment 5.5%. The metasediment band comes from "a small exposure of metamorphosed limestone near the headwall" of Baltoro South Glacier and does not reach the terminus [S].
- Sources as above (Mayer 2006; Gibson 2017).

Supraglacial ponds and ice cliffs:
- Ponds counted on ASTER imagery: 234 (0.66 km2) in August 2001, 404 (1.79 km2) in 2004, 570 (2.04 km2) in August 2012 [S]. Ponds cluster in the convergence area below Concordia and where the tongue is constricted; ice cliffs commonly accompany ponds [S].
- Source: Gibson et al. 2017 (URL above).

Ice sails (the white pinnacles on the Baltoro):
- Clean-ice mounds 5-20 m high occur over much of the ablation area, individually identifiable from the Liligo region up to a few km above Gore I [S, Mayer 2006].
- Dedicated study: they "can grow to heights of over 25 m"; photographed examples on Baltoro are about 10-12 m, with one over 25 m [S].
- Shape: clean white ice with flat faces and sharp ridges, rarely more than six ridges per sail; mean face inclination about 55 deg, steepest on north aspects; a basal apron 50-100 cm high, most prominent on north faces; north-side bases sit a few metres higher than south-side bases [S].
- Where: a 7.5-10 km long band between about 4,400 m and 4,100 m (sails around 4,250 m), starting about 3 km downstream of the medial-moraine bands. Debris is about 4 cm thick where sails first appear and about 13 cm where they die out [S].
- Lifetime and motion: 90 sails tracked June 2001 to June 2014 moved about 1,350 m down-glacier; ages in the decaying zone about 75 years [S].
- Other Karakoram glaciers with sails include Urdok (around 4,600 m) [S]. Diemberger describes "ice-towers" up to 15 or more yards high on the approach up the K2 (north) Glacier [S].
- Sources: Evatt et al. 2017, "The secret life of ice sails", Journal of Glaciology 63 (CC BY 4.0) — https://www.cambridge.org/core/product/AB8554CFFE284C14FD83BC2D8EEDB2E5/core-reader ; https://himalayanclub.org/hj/40/4/k2-from-china-the-route-of-routes/

Equilibrium line / snowline:
- Not measured in the field. Values adopted from Wissmann (1959): **5,300 m for the Godwin-Austen branch, 5,500 m for Baltoro south** [S, Mayer 2006].
- Kuhle gives a present Karakoram ELA of about 5,000-5,400 m [S*] — https://www.uni-goettingen.de/de/document/download/47603341b54ef9d05604a6aad7a88373.pdf/The%20pleistocene%20glaciation%20in%20the%20Karakoram-mountains%20Reconstruction%20of%20past%20glacier%20extensions%20and%20ice%20thicknesses.pdf
- A modelling paper quotes a Baltoro ELA of 5,769 m falling to 5,679 m in a scenario [S*] — https://link.springer.com/article/10.1007/s42452-021-04470-2
- Working rule for materials [C]: late-summer firn line at 5,300 m on north and east aspects, 5,500 m on south and west aspects, with a 150 m dither band.

Ogives: I found no sourced statement of ogives on the Baltoro or its tributaries. [U]

### 0.3 Climate and light, Karakoram

- Western disturbances are most common December to March and bring rain to the foothills and snow to the mountains; the subtropical jet's mean winter position is "very slightly to the south of the mountain ranges" [S]. Share of Karakoram winter snowfall from western disturbances is put at about 65% [S*].
- Source: Hunt et al. 2025, Weather and Climate Dynamics 6 (CC BY 4.0) — https://wcd.copernicus.org/articles/6/43/2025/ ; https://meetingorganizer.copernicus.org/EGU25/EGU25-14227.html
- Precipitation about 1,600 mm/yr at 6,100 m in the accumulation area, estimated 2,500 mm/yr at 8,000 m; mean daytime temperature at K2 base camp 8 July to 4 August 2004 was 2.1 C [S, Mayer 2006]. Mean daytime relative humidity on the debris-covered Baltoro in July 2004: 50% [S, Evatt 2017].
- Most K2 ascents are in July and August; on the 1902 expedition only 8 of 68 days were clear [S] — https://en.wikipedia.org/wiki/K2
- Storm direction: on K2's north side "dark clouds moved in from Pakistan to the southwest" [S, Diemberger, URL above]. The gap between K2 and Broad Peak "acts as a narrow window ... creating a funnel effect" for wind at the Abruzzi Camp 3 [S] — https://summitpost.org/the-abruzzi-spur-south-east-ridge/159540
- Winter summit winds: average about 100 km/h on K2 versus 150 km/h on Everest; climbing-season about 55 km/h [S*] — https://explorersweb.com/climbing-everest-k2-winter/
- **Summit plume direction: no source found.** With prevailing westerlies the plume should stream toward the east to north-east [U]. Treat as an art assumption.
- **Monsoon:** I found no page stating how little monsoon reaches the central Karakoram. The brief's "westerly-dominated, little monsoon" is consistent with the winter-snow sources above but is [U] as a quantitative claim.
- Typical fair-weather cloud behaviour (valley cloud building in the afternoon, banner clouds on the big peaks): [U].

Sun geometry [C], latitude 35.2-35.9 N:

| Date | Sunrise azimuth | Sunset azimuth | Noon sun elevation |
|---|---|---|---|
| 21 June | 61 deg (ENE) | 299 deg (WNW) | 78 deg |
| 20 July | 64 deg | 296 deg | 75 deg |
| Equinox | 90 deg | 270 deg | 54-55 deg |
| 20 January | 115 deg (ESE) | 245 deg (WSW) | 34-35 deg |
| 21 December | 119 deg | 241 deg | 31 deg |

These are flat-horizon values; real first and last light is later and earlier because of surrounding ridges. One measured check: astronaut photo ISS022-E-98262 (16 March 2010, 08:41 GMT) records sun elevation 46 deg, azimuth 218 deg [S] — https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?mission=ISS022&roll=E&frame=98262

### 0.4 Satellite imagery and its terms

| Product | Coverage here | Licence / required credit | Status |
|---|---|---|---|
| Sentinel-2 L2A, 10 m | 43SFV (Karakoram four); 43SDU + 43SDV (Nanga Parbat) [C] | Free, full and open; reproduction, distribution, adaptation and modification permitted. Credit: "Copernicus Sentinel data [Year]", or "Contains modified Copernicus Sentinel data [Year]" if altered [S] | Legal notice read: https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice |
| Landsat 5/7/8/9, 15-30 m | WRS-2 path 148 row 35 for the Baltoro; path 149 row 35/36 (possibly 150/35) for Nanga Parbat [U — could not confirm on any page; a neighbouring Karakoram study uses 147/35 [S*]] | US Government public domain; credit USGS/NASA [U — terms not read this session] | Confirm path/row in USGS EarthExplorer |
| EO-1 ALI natural colour, one frame per peak (NASA "The Eight-Thousanders") | K2, Broad Peak, Gasherbrum II: files dated day 338 of 2011 = 4 December 2011 [C]; Gasherbrum I: day 244 of 2012 = 31 August 2012 [C]; Nanga Parbat: 3 March 2013 [S*] | Credit as printed: "NASA Earth Observatory images by Jesse Allen and Robert Simmon, using EO-1 ALI data from the NASA EO-1 team, archived on the USGS Earth Explorer" [S]. NASA material generally not copyrighted [S, see below] | https://science.nasa.gov/earth/earth-observatory/the-eight-thousanders |
| Landsat 7 ETM+ of Nanga Parbat, 30 September 2001 | Whole massif, pan-sharpened to 15 m | "NASA image created by Jesse Allen, Earth Observatory", data from University of Maryland Global Land Cover Facility [S] | https://science.nasa.gov/earth/earth-observatory/nanga-parbat-pakistan-6726/ |
| EarthKAM STS099.ESC.02130147, 14 February 2000 | Baltoro and K2 region, winter | "Annotations by Robert Simmon, NASA GSFC, image from EarthKAM" [S] | https://science.nasa.gov/earth/earth-observatory/karakoram-range-pakistan-515/ |

EO-1 ALI image file names on the NASA page [S]: `K2_ali_2011338.jpg`, `broadpeak_ali_2011338.jpg`, `gasherbrum2_ali_2011338.jpg`, `gasherbrum1_ali_2012244.jpg`, `nangaparbat_ali_2013062.jpg`. Note the three December 2011 frames are early-winter, low-sun images: good for relief and shadow study, poor for summer snowline.

Best months (reasoned, partly sourced):
- Baltoro: the Gibson study chose late-August ASTER scenes (29 Aug 2001, 14 Aug 2004, 20 Aug 2012) for low cloud and comparable seasonal state [S]. CNES published a Sentinel-2 view of K2 dated 19 October 2020 [S*] — https://cnes.fr/geoimage/pakistan-inde-chine-massif-k2-glacier-siachen-conflits-frontaliers-affrontements-militaires-toit . **Recommendation [C]: late August to early October for minimum seasonal snow and clearest debris stripes; February to March for a full-winter reference.**
- Nanga Parbat: "Due to monsoonal influences, most summer images of the study area are cloud- or snow-covered"; the authors used end-of-ablation-period scenes only [S]. NASA's reference Landsat frame is 30 September, "near the end of summer, when most of the year's snowmelt had already occurred" [S]. **Recommendation [C]: mid-September to mid-October.**
- Sources: Gibson 2017 (URL above); Nüsser and Schmidt 2021 — https://lib.icimod.org/records/s9syn-cz124/files/HimalDoc2021_GlacierChangesOnTheNangaParbat.pdf

Astronaut photography. Terms [S]: NASA does not license its material and generally does not object to reproduction; do not imply endorsement; acknowledge NASA; credit line "Image courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center", with the photo number and eol.jsc.nasa.gov — https://eol.jsc.nasa.gov/FAQ/default.htm

| Photo ID | Date | Subject as catalogued | URL pattern |
|---|---|---|---|
| ISS022-E-98262 [S] | 16 Mar 2010, 08:41 GMT; Nikon D2Xs, 400 mm; looking north-west | K2, Godwin-Austen Glacier, Savoia Glacier; also Broad Peak, Kharut Kangri, North Gasherbrum Glacier (Commons crop titles) | https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?mission=ISS022&roll=E&frame=98262 |
| ISS022-E-98261 [S, Commons metadata] | 16 Mar 2010 | Godwin-Austen Glacier, Broad Peak, Gasherbrum IV, Marble Peak, K2 | same pattern, frame=98261 [U: page not opened] |
| ISS022-E-98260 [S, Commons metadata] | 16 Mar 2010 | Gasherbrum I, South Gasherbrum Glacier, Abruzzi Glacier, Urdok Glacier, Sia Kangri | frame=98260 [U] |
| ISS022-E-98263 [S, Commons metadata] | 16 Mar 2010 | Gasherbrum II, North Gasherbrum Glacier, Chagarlung icefall, Urdok Glacier, Gasherbrum I | frame=98263 [U] |
| ISS022-E-98258 / 98259 [S, Commons metadata] | 16 Mar 2010 | Concordia; upper Baltoro, Gasherbrum IV-VI, West and South Gasherbrum Glaciers | frames 98258, 98259 [U] |
| ISS022-E-98255 / 98256 / 98257 [S, Commons metadata] | 16 Mar 2010 | Lower and middle Baltoro, Liligo, Trango, Mitre Peak | frames 98255-98257 [U] |
| ISS002-E-7793 [S, Commons metadata] | 27 Jun 2001 | K2, Baltoro, Gasherbrum, Siachen — a summer frame | https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?mission=ISS002&roll=E&frame=7793 [U] |

The ISS022 run is one pass in mid-March: full winter snow, sun from the south-south-west. It is the best single public-domain source for how the four Karakoram peaks and their glaciers sit together, but it shows winter state. I found **no astronaut photograph of Nanga Parbat** on NASA Earth Observatory; the EO items for that peak are Landsat and EO-1 [S*].

### 0.5 Elevation and glacier datasets

| Dataset | What it gives | Licence / terms | Source |
|---|---|---|---|
| High Mountain Asia 8-meter DEM Mosaics, V1 (HMA_DEM8m_MOS; Shean) | 8 m DEM from GeoEye-1, QuickBird-2, WorldView-1/2/3 stereo; bounds 26-46 N, 67-103 E; imagery 28 Jan 2002 to 24 Nov 2016; GeoTIFF; DOI 10.5067/KXOVQ9L172S2 [S] | Openly shared without restriction under EOSDIS data-use guidance; free Earthdata login needed [S*]. Processing was limited to images intersecting RGI glacier polygons (stated for the companion cross-track product) [S*] | https://nsidc.org/data/hma_dem8m_mos/versions/1 |
| Randolph Glacier Inventory 7.0 | Glacier outlines targeting year 2000. All five peaks are in **region 14, South Asia West**: subregion 14-02 Karakoram, 14-03 West Himalaya (Nanga Parbat) [S*] | Site footer CC BY 4.0 [S]; a Copernicus document also states CC BY 4.0 [S*]. Cite: RGI 7.0 Consortium 2023, DOI 10.5067/f6jmovy5navz [S] | https://rgidata.org/ ; download https://nsidc.org/data/nsidc-0770 |
| Scherler et al. 2018 supraglacial debris cover | Global debris-cover extents for RGI glaciers | CC BY 3.0 per the B2FIND record [S*] — check the GFZ landing page | https://b2find.eudat.eu/dataset/85903ddb-e47d-5856-917e-27912f407756 |
| Herreid and Pellicciotti 2020 | Debris-cover shapefiles per RGI region | Licence not confirmed [U] | https://zenodo.org/record/3866466 |
| Gibson et al. 2017 Baltoro map | 2012 geomorphological map: debris units by lithology, ponds, mass-movement deposits | CC BY 4.0 [S] | URL in 0.2 |
| Rounce et al. 2021 debris thickness | Distributed debris thickness | Hosting and licence not found [U] | — |

**Caveat on the 8 m DEM:** the NSIDC page lists no gap information and I could not see the coverage map [S: absence noted]. Stereo-derived DEMs normally have voids on steep shadowed faces and fresh snow [U]. Expect to fall back to the 30 m model on exactly the faces that matter most (K2 north and west, Rupal). Check coverage per tile before planning around it.

### 0.6 Wikimedia Commons starting points

Category URLs (all exist per the Commons API on 2026-12-29 [S]):
- https://commons.wikimedia.org/wiki/Category:K2 (78 files; subcategories Abruzzi Spur, K2 Base Camp, Bottleneck (K2), Godwin-Austen glacier, Historical images of K2, Summit of K2)
- https://commons.wikimedia.org/wiki/Category:Broad_Peak (55 files)
- https://commons.wikimedia.org/wiki/Category:Gasherbrum (23 files; subcategories for I to VI)
- https://commons.wikimedia.org/wiki/Category:Gasherbrum_I (18) and https://commons.wikimedia.org/wiki/Category:Gasherbrum_II (18)
- https://commons.wikimedia.org/wiki/Category:Baltoro_Glacier (102) and https://commons.wikimedia.org/wiki/Category:Concordia_(Karakoram) (31)
- https://commons.wikimedia.org/wiki/Category:Nanga_Parbat (131), with subcategories Nanga Parbat (Rupal face) 29, (Diamir face) 21, (Rakhiot face) 139, (aerial views) 24, (Fairy Meadows view) 165, (Karakoram Highway view) 18, Rakhiot Glacier 35

### 0.7 Closing the colour gap

Because no image was viewed, the fastest way to turn the [U] colour entries into fact is: load the permissive-licence files listed per peak, sample mid-tone rock in sun and in shade, and overwrite the art-direction tables. The geologists' written colours ([S]) are the anchors; the photographs set value and saturation.

---

## 1. K2 (8,611 m)

Height 8,611 m; a 2014 measurement gave 8,609.02 m [S] — https://en.wikipedia.org/wiki/K2

### 1.1 Faces and ridges

Overall form:
- "A consistently steep pyramid, dropping quickly in almost all directions"; over 3,000 m above most of the surrounding glacier floors; in most directions more than 2,800 m of relief in under 4,000 m horizontally [S]. That is a mean slope of at least 35 deg [C].
- North side is steepest: over 3,200 m above the K2 (Qogir) Glacier in 3,000 m horizontal [S], a mean of 47 deg [C]. Diemberger calls it "the 3600 m high north face" [S].
- Sources: https://en.wikipedia.org/wiki/K2 ; https://himalayanclub.org/hj/40/4/k2-from-china-the-route-of-routes/

| Feature | Aspect | Height / altitudes | Mean steepness | Summer surface | Winter surface |
|---|---|---|---|---|---|
| Abruzzi Spur (SE ridge; standard route) | SE, above Godwin-Austen Glacier [S] | Spur proper starts 5,400 m (advanced base) [S]; to summit = 3,211 m [C] | From K2 base camp about 33 deg overall [C from U coords]; snowfields near Camp 3 are 25-40 deg [S] | "Alternating rock ribs, snow and ice fields" with technical rock at House's Chimney and the Black Pyramid [S] | [U] more bare rock and hard ice where wind strips snow; deep drift on the Shoulder |
| House's Chimney | on Abruzzi Spur | about 6,600 m; about 30 m tall [S]; between lower Camp 2 (6,570 m) and upper Camp 2 (6,700 m) [S] | Near vertical crack in a rock wall; 5.6 / 4c free [S] | Rock, festooned with old ropes and a ladder [S] | [U] same, iced |
| Black Pyramid | on Abruzzi Spur, below Camp 3 | Camp 2 at 6,700 m to Camp 3 at 7,250 m [S]; one source gives a 366 m buttress [S*] | "A mix of rock and ice with near vertical climbing" [S] | Dark rock buttress with ice [S for rock and ice; "dark" is from the name, U] | [U] |
| The Shoulder | SE, glacier shelf | 7,800 m [S]; highest camp "just below 8,000 m" [S]; Camp 4 placed 7,500-8,000 m [S] | Low angle [U] | Snow [S: "exposed slopes lead to the visible Shoulder"] | Snow, wind-scoured [U] |
| Bottleneck couloir | SE side, directly under the summit ice cliff | 8,200 m [S]; another source 8,300 m [S]; 400 m below the summit [S] | 50-60 deg, steepening to 60 deg just below the ice field [S]; about 100 m long [S] | Narrow snow and ice couloir; "live ice" possible when cold and windy [S] | Hard blue ice [U] |
| Serac band above the Bottleneck | "an ice cliff to the east of the summit" [S] | at about 8,200-8,300 m; height not stated on any page read. A collapse about 2001 is recorded [S] | Overhanging the couloir [S] | Blue-white glacier ice wall [U for colour] | same |
| Bottleneck traverse | leftward under the ice cliff | 100 m traverse at the bottom of the ice field [S] | steep [S] | Ice and snow | same |
| South-south-east spur (Cesen / Basque route) | SSE | joins the Abruzzi at the Shoulder [S] | — | Pillar between the Abruzzi Spur and the Polish line; avoids the Black Pyramid [S] | — |
| South Face (Polish line / Central Rib) | S | joins the Abruzzi about 300 m below the summit [S] | "Extremely exposed" [S] | "Snow-covered cliffs", a gully called the Hockey Stick; "full of seracs" [S] | — |
| South-west Pillar (Magic Line) | SSW | — | Very technical, second-hardest route [S] | Rock pillar [U for detail] | — |
| West Ridge | W, from the Negrotto Glacier | — | — | "Unpredictable bands of rock and snowfields" [S] | — |
| West Face | W, above the Savoia Glacier | Base camp 5,000 m; main feature a mixed rock buttress from **6,500 m to 7,850 m**; a vertical rock step at 8,500 m; Camp 7 at 8,400 m [S]; face given as about 8,500 ft (2,600 m) high [S*] | Lower rock wall "as hard as Jannu" [S] | Snow slopes at the base, then mixed rock buttress; "rock crevasses and snow-covered couloirs" [S]; chest-deep snow near 8,500 m [S] | — |
| North-west Face / NW Ridge | NW (China) | — | — | "Chaotic rock and snowfields all the way to the summit" [S] | — |
| North Ridge | N (China) | Lower base about 3,800 m, upper base about 5,000 m, Camp 1 5,800 m, ridge camp 7,000 m, camp 7,600 m, tent site near 8,000 m ("Eagle's Nest" 7,900 m per Wikipedia), bivouac 8,200 m on the hanging glacier [S] | "Long, steep rock ridge" [S]; mean about 47 deg [C] | "Long steep traverses over ice-slabs, rocks and snowfields"; towers of "pale yellow crystalline limestone, with vertical drops in between"; a "terribly steep snowfield" [S] | — |
| North summit hanging glacier | N, between the north and north-east ridges | around 8,000-8,200 m | — | "Attached like a balcony between two ridges ... on to the summit pyramid", capped by a huge serac; slide-prone traverse to a snow couloir [S] | — |
| North-east Ridge | NE | joins the upper Abruzzi [S] | — | "Long and corniced", multiple ice cornices [S] | — |
| East Face | E | — | — | Unclimbed because of "the instability of its ice and snow formations" [S]; "enormous avalanches sweeping off the east face of K2 and the west face of Broad Peak, some sweeping right across the Godwin-Austen glacier" (June 1985 eyewitness) [S] | — |

Sources for this table: https://en.wikipedia.org/wiki/K2 ; https://en.wikipedia.org/wiki/House%27s_Chimney ; https://en.wikipedia.org/wiki/Bottleneck_(K2) ; https://summitpost.org/the-abruzzi-spur-south-east-ridge/159540 (author states the description is secondhand, 2003) ; https://explorersweb.com/second-seven-summits-k2/ ; https://americanalpineclub.org/publications/aaj/asia-pakistan-baltoro-muztagh-other-k2-west-face/ ; https://himalayanclub.org/hj/40/4/k2-from-china-the-route-of-routes/ ; https://www.mef.org.uk/uploads/uploads/MEF-85-10.pdf (Searle, 1985 expedition report).

Gaps: no source read gives the height of the summit serac band, an East Face height, or slope angles for the Black Pyramid. Winter surface states are all [U].

### 1.2 Geology and colour

- Rock is the **K2 gneiss**, part of the Karakoram Metamorphic Complex: a mix of orthogneiss and biotite-rich paragneiss [S].
- South and south-east face: strongly foliated plagioclase-hornblende gneiss and biotite-hornblende-K-feldspar orthogneiss, cut by garnet-mica leucogranite dykes [S]. Rendering consequence [C]: dark to mid grey foliated host rock with thin pale cross-cutting dykes.
- Paragneiss includes clinopyroxene-hornblende psammites, garnet-diopside marbles and biotite-graphite phyllites [S].
- Near the Gilkey Memorial above base camp on the south spur: thin impure marbles with quartzites and mica schists interbanded in the orthogneiss [S].
- Lamprophyre dykes cut the gneiss on the south spur of K2 and on Broad Peak's west face [S]. Desio describes the Broad Peak equivalents as black veins several metres wide [S, section 2.2].
- Age 115-120 Ma (Ar/Ar); protolith a Cretaceous granite [S].
- A fault separates the east face from limestones and slates on Skyang Kangri [S].
- North ridge towers: "pale yellow crystalline limestone" that "reflect the light with a bright yellow colour" in afternoon sun [S, Diemberger — an eyewitness climber, not a geologist; this does not match the "all gneiss" summary and may describe marble bands].
- Foliation orientation on K2: "strongly foliated" only; no dip or strike found [S: absence].
- Sources: https://en.wikipedia.org/wiki/K2 (citing Searle and others) ; https://himalayanclub.org/hj/40/4/k2-from-china-the-route-of-routes/ ; https://www.himalayanclub.org/hj/39/19/geological-notes-on-the-falchan-kangri-broad-peak-8047-m-in-karakoram
- Colour summary: no written colour for the K2 gneiss was found. "Dark grey-brown gneiss with pale dykes; darker on the Black Pyramid" is [U] until sampled from photographs.

### 1.3 Glaciers and ice

| Glacier | Position | Character |
|---|---|---|
| Godwin-Austen | Flows south from K2's south and east flanks between K2 and Broad Peak to Concordia [S] | Length not stated on any page read; K2 base camp to Concordia is about 10-11 km straight-line [C from U coords]. Debris bands 20-30 cm thick near K2 base camp, clean ice between [S]. ELA 5,300 m [S]. Swept by avalanches from both walls [S] |
| Savoia | West side, below the west face [S] | West-face routes start on "snow slopes above the Savoia Glacier" [S]. No length or cover data found |
| Negrotto | Under the west ridge [S] | No data found |
| K2 (Qogir) Glacier | North side, China [S] | More than 15 miles (24 km) of "gravel-fields, stones, ice-humps, ice-slabs, ice-towers" on the approach; ice towers to 15 yards or more; glacier front ledge about 4,000 m [S] |
| Baltoro | South, from Concordia | See 0.2. K2 is 12 km north of the main tongue [S] |

Sources: https://en.wikipedia.org/wiki/Godwin-Austen_Glacier ; Mayer 2006 and Gibson 2017 (0.2) ; Diemberger (URL above) ; AAJ west face (URL above).

Hanging ice: summit ice cliff above the Bottleneck (south-east); balcony hanging glacier under the summit on the north side; unstable ice on the east face [all S, above]. Bergschrunds: none specifically sourced for K2 [U].

### 1.4 Viewpoints

Distances and bearings are from the viewpoint to the K2 summit [C]. Elevation angle includes earth-curvature and refraction correction.

| Viewpoint | Coordinates / altitude | Distance | Bearing to summit | Elevation angle | What shows |
|---|---|---|---|---|---|
| Concordia | 35.733 N, 76.517 E; 4,691 m [S] (other sources 4,600 m [S]) | 16.6 km | 359 deg (due north) | 13 deg | South face and south-west pillar straight up the Godwin-Austen Glacier, Abruzzi Spur as the right skyline [U for which features]; Broad Peak at 26 deg, 9.9 km |
| K2 base camp | about 35.835 N, 76.508 E, about 5,150 m [U] | 5.3 km | 5 deg | 33 deg | Foreshortened south face; Gilkey Memorial "above Base Camp on the south spur" [S] |
| Broad Peak base camp | about 35.803 N, 76.527 E [U]; 4,850-4,900 m [S] | 8.9 km | 352 deg | 23 deg | The classic full south-face view [U] |
| Gondogoro La | 35.6525 N, 76.4744 E; 5,585 m, route crosses at about 5,618 m [S] | 25.8 km | 8 deg | 6.6 deg | K2, Broad Peak, Gasherbrum I-IV all visible [S] |
| Chinese upper base, north side | about 5,000 m [S]; coordinates not found | — | — | — | North ridge and north face [S] |

Sources: https://en.wikipedia.org/wiki/Concordia_(Karakoram) ; https://en.wikipedia.org/wiki/Gondogoro_Pass ; https://explorersweb.com/broad-peak-a-climbers-guide/

### 1.5 Light

- Sunrise azimuth 61-64 deg in July [C]: first light on the north-east ridge, east face and the Abruzzi Spur's east flank [C].
- Sunset azimuth 296-299 deg [C]: last light on the west face, north-west face and summit pyramid; from Concordia the south face is side-lit from the left at evening [C].
- North face: at the high camp "the afternoon sun shines straight into it" [S, Diemberger].
- Mid-winter sun rises at 115-119 deg and reaches only 31-35 deg at noon [C]: north and north-west faces get almost no direct sun.

### 1.6 Usable imagery

May be used as texture or reference in a possibly commercial tool (CC0, public domain, CC BY) — licence as returned by the Commons API [S]:

| File (Commons) | Pixels | Author | Licence / credit |
|---|---|---|---|
| File:Marble, K2, Broad.jpg | 10240 x 2800 | simonsimages | CC BY 2.0 — credit author and licence |
| File:K2 from SE.jpg | 3144 x 4143 | Vittorio Sella, 1909 | Public domain |
| File:Upper part of K2.jpg | 3008 x 2000 | Maria Ly | CC BY 2.0 |
| File:Picture of K2.jpg | 3008 x 2000 | Maria Ly | CC BY 2.0 |
| File:K2, Mount Godwin Austen, Chogori, Savage Mountain.jpg | 3008 x 2000 | not returned by API | CC BY 2.0 — find author on file page |
| File:K2 Peak.jpg | 2912 x 1936 | Sonic Velvet | Public domain (uploader's dedication) |
| File:ISS022-E-98262 - View of Pakistan and China - Karakoram - K2 - Angelus Savoia Glacier - Godwin Austen Glacier (cropped).jpg | 1924 x 2063 | NASA JSC Earth Science and Remote Sensing Unit | Public domain; NASA credit line (0.4) |
| File:K2 2006b.jpg and File:K2 2006.jpg | 1600 x 1200 | Svy123 | CC BY 3.0 |
| File:K2 East Face 1909.jpg | 1464 x 2169 | Luigi Amedeo, Duke of the Abruzzi | Public domain |
| File:K2 summit 1954.jpg | 5409 x 7246 | Achille Compagnoni | Public domain |
| File:Txu-oclc-224096150-ni43-4.jpg (1:250,000 map sheet NI 43-4) | 5385 x 4098 | US Defense Mapping Agency | Public domain |
| File:Map India and Pakistan 1-250,000 Tile NI 43-4 Chulung.jpg | 5000 x 3791 | US Army Map Service, 1955 | Public domain |

Reference only (CC BY-SA — share-alike would attach to derived textures):

| File | Pixels | Author | Licence |
|---|---|---|---|
| File:K2 Mega Pano (Aerial).jpg / File:K2 Aerial Panorama.jpg | 23923 x 6266 | Khankayani512 | CC BY-SA 4.0 |
| File:K2 day.jpg | 6580 x 5508 | Mamaev Andrei | CC BY-SA 3.0 |
| File:The Mighty K2 PAkistan.jpg | 5809 x 3878 | Maqsood aktar | CC BY-SA 4.0 |
| File:Hello K2 - Flickr - zmotoly.jpg | 5760 x 3840 | Molly Tolzmann | CC BY-SA 2.0 |
| File:K2 from Concordia - 3.jpg, File:K2 View from Concordia.jpg | 5184 x 3456 | Sallahuddin shah | CC BY-SA 4.0 |
| File:Last Light on the King.jpg | 5186 x 3457 | Muhammadbinmasood | CC BY-SA 4.0 |
| File:Chogori.jpg | 4000 x 3000 | Zacharie Grossen | CC BY-SA 4.0 |

Satellite: Sentinel-2 43SFV; EO-1 ALI `K2_ali_2011338.jpg`; ISS022-E-98262 (0.4).

### 1.7 Art direction sheet — K2

Built from the sourced facts above; the zone boundaries and all colours are my proposal [C/U]. Firn line per 0.2.

| Altitude band | Aspect | Slope | Render |
|---|---|---|---|
| 4,600-5,000 m, valley floor | any | under 10 deg | Godwin-Austen Glacier: longitudinal stripes, debris bands 20-30 cm thick (gneiss-dominated grey-brown, with granite-pale and dark schist bands) alternating with clean white-blue ice; melt ponds and small ice cliffs near Concordia |
| 5,000-5,400 m, glacier margin and wall foot | S, SE, W | 10-35 deg | Lateral moraine, scree cones, avalanche-debris fans of dirty snow against the wall foot; bergschrund line where snow apron meets rock [U] |
| 5,400-6,500 m | S, SE (Abruzzi lower) | 35-50 deg | Rock ribs of foliated dark gneiss with thin pale leucogranite dykes, snow and ice fields between ribs; loose scree on ledges |
| 6,500-7,300 m | SE (House's Chimney, Black Pyramid) | 50-80 deg | Mostly bare dark rock, near-vertical steps, ice smears in cracks and gullies; snow only on ledges |
| 6,500-7,850 m | W | 55-80 deg | Continuous mixed rock buttress, snow in couloirs only |
| 7,300-8,000 m | SE (Shoulder) | 15-40 deg | Continuous wind-packed snow shelf, sastrugi, crevasses at the convex roll |
| 8,000-8,300 m | SE | 50-60 deg | Bottleneck: narrow snow/ice couloir, grey-blue ice showing through in the throat; rock walls either side |
| 8,200-8,350 m | SE to E | vertical to overhanging | Summit serac wall: separate mesh (see below) |
| 8,300-8,611 m | all | 30-45 deg | Summit snow dome and snowfield, cornices to the north-east |
| 5,000-7,000 m | N, NW | 45-60 deg | Ice slabs, steep snowfields, rock ridges; pale yellow limestone-like towers on the north ridge crest |
| 7,900-8,300 m | N | 30-50 deg | Balcony hanging glacier with terminal serac |
| 5,000-8,000 m | E, NE | 45-60 deg | Heavily iced: hanging glaciers, fluted snow, avalanche-polished runnels; NE ridge double-corniced |
| above firn line (5,300 m N/E, 5,500 m S/W) | any | under 40 deg | Permanent snow and firn |
| below firn line | any | under 30 deg, off-glacier | Bare rock, scree, moraine; no vegetation at this altitude [U] |

Separate ice geometry needed for K2:
1. Summit serac wall above the Bottleneck (overhanging; the DEM cannot represent it).
2. Bottleneck couloir walls and the 100 m traverse ledge.
3. North-side balcony hanging glacier and its terminal serac.
4. East-face hanging glaciers and serac fronts (count and position need photo reference).
5. NE ridge cornices.
6. Bergschrunds at the foot of the south face, the Abruzzi Spur and the west face.
7. Godwin-Austen Glacier surface: crevasse fields, ice cliffs, ponds.
8. Baltoro ice sails between 4,400 and 4,100 m (visible only in wide shots down-glacier of Concordia).
9. K2 (north) Glacier ice towers up to about 14 m.

---

## 2. Broad Peak (8,051 m)

Heights in sources: 8,051 m [S, Wikipedia]; 8,047 m [S, ExplorersWeb, Desio]. Balti name Falchan Kangri [S].

### 2.1 Faces and ridges

- Lies about 8 km from K2 [S]; 9.0 km at 148 deg from K2's summit [C]. Between the Godwin-Austen Glacier (west) and the North Gasherbrum Glacier (east) [S].
- Summit ridge: "over 1.5 kilometres" long [S, Wikipedia]; "about 2 km" [S, NASA]. "Three main peaks of which the southern is the highest" [S, Desio].
- Summits [S, Wikipedia]: Main 8,051 m; Rocky Summit (forepeak) 8,028 m; Central 8,011 m; North 7,490 m; Kharut Kangri 6,942 m.
- Sources: https://en.wikipedia.org/wiki/Broad_Peak ; https://science.nasa.gov/earth/earth-observatory/the-eight-thousanders ; Desio 1983 (URL in 1.2)

| Feature | Aspect | Height / altitudes | Mean steepness | Summer surface | Winter surface |
|---|---|---|---|---|---|
| West face and west spur (normal route) | W to WSW, above the Godwin-Austen Glacier | Base camp 4,850-4,900 m; Camp 1 5,500 m (small plateau); Camp 2 6,100 m (cut into the slope); Camp 3 6,900-7,200 m [S]. Base to summit about 3,200 m [C] | About 41 deg from base camp to summit [C from U coords] | Lower route "mainly snowy ramps"; a rocky face to the right "releases rockfall constantly"; Camp 1 to 2 "mixed snow and rock slope" then a traverse along a rock face with steep gullies; "unstable, dry rock low on the mountain" in hot seasons [S] | [U] |
| Upper couloir to the col | W | Camp 3 to col | "Increasingly narrow couloir"; last 50-60 m a gully of ice-covered rock; very avalanche-prone near 7,600 m [S] | Snow couloir, iced rock at the top [S] | [U] |
| The col (saddle) | between Main and Central summits | **7,600 m** [S, ExplorersWeb]; 7,800 m implied by another report [S*] | — | "Snow-filled, saddle-shaped low point" [S, NASA] | snow |
| Summit ridge, col to Rocky Summit to Main | runs roughly N-S [U] | 7,600/7,800 m to 8,028 m to 8,051 m | "Undulating, alternating rock, snow, and windswept cornices"; a short rocky passage near the summit; the ridge drops after the forepeak then rises, about an hour [S] | Mixed rock and snow, corniced [S] | [U] |
| South-west face | SW | — | — | 1957 first ascent line per NASA [S]; a new SW-face route in 2013 [S] | — |
| East face | E, to the North Gasherbrum Glacier | — | "Descends steeply" [S, Desio]; no geology or route data | — | — |
| North side | N | Northern limit a saddle at the head of the Kharut glacier; Windy Gap 6,111 m lies east of K2 and north of Broad Peak [S] | — | — | — |

Sources: https://explorersweb.com/broad-peak-a-climbers-guide/ ; https://en.wikipedia.org/wiki/Broad_Peak ; Desio 1983.

West-face avalanches reach across the Godwin-Austen Glacier [S, Searle 1985 report, URL in 1.1].

### 2.2 Geology and colour (Desio 1983 — the best colour source in this file)

- At 5,800 m near Camp 1 on the west spur: "multicoloured conglomerate with liver-red arenaceous schistose cement and flattened limestone pebbles", and "variegated white and red waxy subcrystalline limestone" with calcite veinlets [S]. **Red and white banding low on the west spur is sourced.**
- Black veins "several metres wide" on the western flank: blackish "baltorite" rich in black mica, inclined upward from left to right [S] (the lamprophyre dykes of 1.2).
- Summit area, 8,030-8,047 m: grey sandstone and a "whitish, deeply weathered" feldspar-quartz rock, assigned to the Khalkhal formation [S].
- Upper massif basement, "Falchan gneiss": light grey-green quartz-feldspar gneiss forming much of the top of the north summit, appearing "light green" from a distance; fine-grained biotite gneiss compared with K2 gneiss [S].
- North-west side contact zone: breccia of grey limestone blocks in K2-type gneiss; "grey strongly laminated calc-schist and limestone" of the Savoia formation; thin yellowish and grey folded limestone [S].
- Western spur: Savoia limestone against Khalkhal sandstone and light green phyllite, with two faults parallel to bedding [S].
- South side (toward Concordia): slate and green sandstone at the end of the south spur; light-coloured marbles then black slates "similar to Marble Peak"; black biotite schists and marbles; dark grey Permian limestones; quartz-diorite intruding much of the southern and central massif [S].
- Structure: an antiform sharing a NW-SE axial trend with Gasherbrum I; an "ice blanket" hides detail; no dips or strikes given [S].
- Source: https://www.himalayanclub.org/hj/39/19/geological-notes-on-the-falchan-kangri-broad-peak-8047-m-in-karakoram

### 2.3 Glaciers and ice

- West: Godwin-Austen Glacier (1.3). East: North Gasherbrum Glacier, Shaksgam basin [S]. North: Kharut glacier, tributary of the Godwin-Austen [S]. South: "South Falchan glacier" with three moraines — right mainly marble and limestone (pale), centre diorite (grey), left black biotite schist and marble [S, Desio]. A "Broad Peak Glacier" is labelled on NASA's Concordia image [S] — https://en.wikipedia.org/wiki/Concordia_(Karakoram)
- "Broken, unstable glacier" for about an hour between base camp and the start of the route [S, ExplorersWeb].
- Hanging glaciers and serac bands on the west face: not described on any page read [U]. The 1985 report of large avalanches off the west face [S] implies them.

### 2.4 Viewpoints

| Viewpoint | Distance | Bearing to main summit | Elevation angle | What shows |
|---|---|---|---|---|
| Concordia (35.733 N, 76.517 E, 4,691 m) [S coords] | 9.9 km [C] | 26 deg [C] | 19 deg [C] | Whole west face and the three-summit skyline, left to right North, Central, Main [U for order as seen] |
| Broad Peak base camp (about 35.803 N, 76.527 E, 4,850 m) [U coords] | 3.7 km [C from U] | 71 deg | 41 deg | Foreshortened west face directly above |
| K2 base camp (about 35.835 N, 76.508 E) [U coords] | 5.7 km [C from U] | 115 deg | 27 deg | North-west profile, North and Central summits prominent |
| Gondogoro La (5,585 m) [S coords] | 19.7 km [C] | 25 deg | 7 deg | Distant, with K2 to its left [S that it is visible] |

### 2.5 Light

West face faces the afternoon sun: sunset azimuth about 296-299 deg in July [C], so the face is front-lit and warm at evening from Concordia, and in shadow at sunrise (sun at 61-64 deg, behind the mountain) [C]. A public-domain 1909 Sella plate is titled "sunset at Broad Peak" [S, Commons title].

### 2.6 Usable imagery

Permissive [S, Commons API]:

| File | Pixels | Author | Licence |
|---|---|---|---|
| File:Marble, K2, Broad.jpg | 10240 x 2800 | simonsimages | CC BY 2.0 |
| File:Broad Peak and Gasherbrum IV.jpg | 4272 x 2848 | Black Zero | CC BY 2.0 |
| File:Broad Peak.JPG | 3360 x 2240 | Flothias | Public domain |
| File:ISS022-E-98261 - View of Earth - Karakoram - Godwin-Austen Glacier - Gasherbrum IV - Broad Peak - Marble Peak - Khal Khal Glacier - Praqpa Kangri II - Angel Sar - K2 (cropped).jpg | 3717 x 2102 | NASA JSC | Public domain |
| File:ISS022-E-98262 - View of China and Pakistan - Karakoram - Kharut Kangri - Broad Peak - North Gasherbrum Glacier - Godwin-Austen Glacier (cropped).jpg | 2420 x 1862 | NASA JSC | Public domain |
| File:Vittorio Sella sunset at Broad Peak in Karakoram mountain range 1909.jpg | 1819 x 1229 | Vittorio Sella | Public domain |
| File:Broad Peak in July 2006.jpg, File:BP 1.jpg, File:BP 2.jpg, File:BP 3.jpg | 1600 x 1200 | Svy123 | CC BY 3.0 |
| File:Images de l'Himalaya, encyclopédie Alpina illustrée 18-19plancheXVIII-XIX.jpg | 3716 x 2500 | Vittorio Sella | Public domain |

Reference only: File:Broad Peak from Concordia.jpg, File:Broad Peak and K2.jpg, File:Broad Peak - Gasherbrum IV.jpg (5184 x 3456, Sallahuddin shah, CC BY-SA 4.0); File:Aerial view of Baltoro range.jpg (5616 x 3656, Tariq hameed sulemani, CC BY-SA 4.0); File:The two Eight Thousanders, K2 & Broad Peak.jpg (4288 x 2064, Anees Javaid, CC BY-SA 3.0).

Satellite: Sentinel-2 43SFV; EO-1 ALI `broadpeak_ali_2011338.jpg`.

### 2.7 Art direction sheet — Broad Peak

| Altitude band | Aspect | Slope | Render |
|---|---|---|---|
| 4,800-5,000 m | W foot | under 15 deg | Broken dry glacier and moraine at the wall foot; striped Godwin-Austen ice beyond |
| 5,000-5,600 m | W | 35-50 deg | Snow ramps between dry, loose rock; rockfall-scarred face to the right of the route; scree fans |
| 5,600-6,200 m | W | 40-55 deg | **Colour band:** liver-red conglomerate and variegated white-and-red limestone, cut by black dykes several metres wide rising left to right; snow in gullies |
| 6,200-7,200 m | W | 35-50 deg | Mixed snow and pale grey limestone/calc-schist ribs; hanging snowfields; avalanche-polished gullies |
| 7,200-7,600 m | W | 40-55 deg | Narrowing snow couloir, iced rock at the exit |
| 7,600-7,800 m (col) | — | under 20 deg | Snow saddle |
| 7,600-8,051 m ridge | crest | undulating | Alternating rock and snow with cornices; summit rocks grey sandstone and whitish weathered rock; north summit block light grey-green gneiss |
| S and SW spurs, 5,000-6,500 m | S, SW | 35-60 deg | Light marble over black slate, green sandstone, grey diorite |
| E face | E | steep | No data: default to heavily glaciated snow and ice wall [U] |

Separate ice geometry needed: summit-ridge cornices; serac fronts and hanging snowfields on the west face (positions from photos); the broken glacier at the route foot; bergschrund at the west-face base; col wind-scoop.

---

## 3. Gasherbrum I / Hidden Peak (8,080 m)

Height 8,080 m [S, Wikipedia]; 8,068 m in Desio and in Wikipedia's Gasherbrum history table [S]. "Hidden Peak" because it stays partly hidden behind the other Gasherbrums from the Baltoro [S].

### 3.1 Faces and ridges

- Sits "along the same horseshoe-shaped ridge" as Gasherbrum II; the ridge encircles "a bowl-shaped mass of ice" that "flows into Baltoro Glacier" (the South Gasherbrum Glacier cwm) [S, NASA].
- "Broad, snow-covered summit" [S, NASA]; summit ridge "knife-sharp and corniced, with a void on both sides" [S, ExplorersWeb].
- Steeper than Gasherbrum II but a more direct line [S].
- Sources: https://science.nasa.gov/earth/earth-observatory/the-eight-thousanders ; https://explorersweb.com/gasherbrum-i-a-climbers-guide/ ; https://en.wikipedia.org/wiki/Gasherbrum_I

| Feature | Aspect | Height / altitudes | Mean steepness | Summer surface | Winter |
|---|---|---|---|---|---|
| South Gasherbrum Glacier icefall (shared with G II) | flows SW from the cwm | Base camp 5,000 m to Camp 1 at 5,900-6,000 m [S] | — | "An ever-changing labyrinth" of ice blocks and crevasses, threatened by avalanches from G I and G V; "can be as dangerous as Everest's Khumbu Icefall" in some seasons; snow bridges weaken from 9 am [S] | [U] |
| Upper cwm, Camp 1 to Gasherbrum La | — | Camp 1 5,900-6,000 m; Gasherbrum La **6,600 m** [S*] with Camp 2 at 6,450-6,500 m just below [S] | Steepens near the col where "the glacier breaks" [S] | Crevassed glacier, more crevasses in recent years [S] | [U] |
| Japanese Couloir (normal route) | N to NW side, above the Gasherbrum La | From Camp 2 (6,500 m) to Camp 3 at 7,000-7,100 m [S] | Ski-descent report: 6,400-7,000 m averages about 50 deg with sections to 55 deg [S*] | "An ice couloir that narrows and steepens" to a rocky spur requiring scrambling [S] | [U] |
| Upper slopes, Camp 3 to summit | N/NW | 7,100 m to 8,080 m | 50-55 deg just below the final ridge [S] | "Snowy cone that narrows toward the summit ridge"; icy snow ramps above a vertical serac [S] | [U] |
| From Camp 1 to summit overall | — | 2,180 m rise | about 35 deg [C from U coords] | — | — |
| IHE (Roch) ridge | SW side per NASA: first ascent followed "a ridge on the southwest face" [S] | — | — | Deep snow on the summit approach in 1958 [S] | — |
| North-west face | NW | — | — | 1975 alpine-style route; 1985 solo new route [S] | — |
| South-west face | SW | — | — | New route 2017, six days alpine style [S] | — |
| South ridge | S | — | — | First passed 1980 [S] | — |
| East side | E, toward the Urdok Glacier | base to summit | "dipping moderately" beds [S] | Thick beds of light-coloured limestone or dolomite from base to summit [S, Desio] | — |

### 3.2 Geology and colour (Desio 1984)

- Whole mountain: "light-coloured limestones folded into an antiform, with secondary folds and faults" [S].
- East side from base to summit: thick beds of "light coloured limestones or dolomites", dipping moderately [S].
- Base: a "very dark coloured rock", probably black slates or gneiss [S].
- West side: **red and grey breccia and conglomerate** (Urdok Conglomerate), which sheds blocks into the left moraine of the South Gasherbrum Glacier; northern outliers of multicoloured breccia and conglomerate [S].
- Antiform axis trends NW-SE, shared with Broad Peak [S].
- No bed thicknesses or strike values given [S].
- Source: https://www.himalayanclub.org/hj/40/23/geological-notes-on-the-gasherbrums-ridge-in-the-karakoram-range
- Gasherbrum diorite is described elsewhere as a distinct unit next to the Karakoram fault [S*] — https://earth.web.ox.ac.uk/node/3826641

### 3.3 Glaciers and ice

- South Gasherbrum Glacier: drains the cwm between G I, G II, G III-VI; left moraine carries "huge grey and red calcareous breccia blocks, yellowish arenaceous limestone, and dioritic fragments", grey limestone predominant; right moraine is quartz diorite from the Gasherbrum IV walls [S, Desio]. **So the two lateral moraines differ in colour: left grey-red-yellow, right uniform grey.**
- Abruzzi Glacier: tributary of the Baltoro at the head of the valley; base camp sits on a long moraine beside it [S] — https://en.wikipedia.org/wiki/Gasherbrum_II ; https://explorersweb.com/gasherbrum-ii-a-climbers-guide/
- Urdok Glacier to the east (China side), Sia Kangri to the south-east: named in ISS022-E-98260 catalogue titles [S].
- ELA for the Baltoro south branch 5,500 m [S, 0.2]. Base camp at 5,000 m is therefore below the firn line; Camp 1 at 5,900 m is above it [C].
- Lengths of the South Gasherbrum and Abruzzi glaciers: not found.

### 3.4 Viewpoints

| Viewpoint | Distance | Bearing to G I | Elevation angle | Notes |
|---|---|---|---|---|
| Gasherbrum base camp (about 35.693 N, 76.648 E, 5,000 m) [U coords; altitude S] | 5.6 km [C from U] | 52 deg | 29 deg | "Hidden Peak and Baltoro Kangri are visible from Base Camp, but the G II summit usually is not" [S] |
| Camp 1 in the cwm (about 35.730 N, 76.663 E, 5,900 m) [U coords] | 3.1 km [C from U] | 102 deg | 35 deg | North-west side and Japanese Couloir |
| Concordia [S coords] | 16.3 km [C] | 93 deg | 12 deg | Largely hidden behind Gasherbrum IV-VI [S for "hidden"] |
| Gondogoro La [S coords] | 21.6 km [C] | 68 deg | 6.5 deg | Visible [S] |

### 3.5 Light

Sunrise at 61-64 deg strikes the east side and summit first; the north-west side and Japanese Couloir stay shaded until late morning and take evening light (sunset 296-299 deg) [C]. The cwm is a heat trap by 9 am [S for snow-bridge timing].

### 3.6 Usable imagery

Commons holds only 18 files for this peak and **I could find only three permissive ones naming it**; the brief's "six per peak" is not achievable from Commons under permissive licences. Supplement with the shared Gasherbrum-group and ISS files.

Permissive [S]:

| File | Pixels | Author | Licence |
|---|---|---|---|
| File:Gasherbrum ISS022-E-98260.jpg | 4288 x 2848 | NASA | Public domain |
| File:ISS022-E-98260 - View of Pakistan - Karakoram - Gasherbrum I - South Gasherbrum Glacier - Abruzzi Glacier - Urdok Glacier (cropped).jpg | 2020 x 1978 | NASA JSC | Public domain |
| File:Gasherbrum group summits and glaciers marked.jpg | 4240 x 2807 | NASA; derivative by Rupert Pupkin | Public domain |
| File:ISS022-E-98263 - View of Earth - Karakoram - Urdok Glacier - Gasherbrum I - Chagarlung icefall (cropped).jpg | 1521 x 2196 | NASA JSC | Public domain |
| File:ISS022-E-98260 - View of Earth - Karakoram - Sia Kangri - Urdok III - Urdok I - Abruzzi Glacier - Gasherbrum I South (cropped).jpg | 2355 x 1716 | NASA JSC | Public domain |
| File:Gasherbrum group.JPG | 3360 x 2240 | Florian Ederer | CC BY 2.5 |
| File:Map India and Pakistan 1-250,000 Tile NI 43-4 Chulung.jpg | 5000 x 3791 | US Army Map Service | Public domain |

Reference only: File:Gasheberum-1.jpg (5152 x 3864), File:Gasherberum series.jpg and File:The glistering glacier in karakuram.jpg (4128 x 2322), all Ammar Hassan, CC BY-SA 4.0; File:Gasherbrum I.jpg (1800 x 1552, OLderman, 1958, CC BY-SA 3.0); File:Gasherbrum I SW.jpg (1600 x 1200, MustafaAldahabi, CC BY-SA 4.0); File:Hidden-Peak.jpg (846 x 604, Olaf Rieck, CC BY-SA 3.0).

Satellite: Sentinel-2 43SFV; EO-1 ALI `gasherbrum1_ali_2012244.jpg` (31 August 2012 — the only late-summer frame of the four Karakoram ALI images, so the best of them for snowline).

### 3.7 Art direction sheet — Gasherbrum I

| Altitude band | Aspect | Slope | Render |
|---|---|---|---|
| 5,000-5,200 m | valley | under 10 deg | Abruzzi Glacier moraine ridge (base camp), debris-striped ice |
| 5,000-5,900 m | SW-flowing icefall | 15-35 deg, chaotic | Icefall: seracs, ice blocks, open crevasses, avalanche debris from G I and G V flanks |
| 5,900-6,500 m | cwm floor | under 15 deg | Flat white firn basin with long crevasses; glacier "breaks" below the col |
| 6,500-7,100 m | N/NW | 50-55 deg | Japanese Couloir: narrowing ice gully between rock walls, rocky spur at the top |
| 7,100-8,080 m | N/NW | 45-55 deg | Snow cone, icy ramps, serac step below; knife-edge corniced summit ridge |
| base to summit | E | 35-50 deg | Thick-bedded light limestone/dolomite, pale cream to light grey, moderate dip; snow on ledges picks out the bedding |
| lower west flank | W, SW | 40-60 deg | Red and grey breccia and conglomerate |
| wall foot | any | — | Very dark slate or gneiss band at the base |

Separate ice geometry needed: the South Gasherbrum icefall (largest single ice asset for G I and G II); crevasse field below the Gasherbrum La; the serac step under the upper snow ramps; summit-ridge cornices; avalanche cones on the cwm floor; bergschrund at the couloir base.

---

## 4. Gasherbrum II (8,035 m)

Height 8,035 m, with 8,034 m also given in the same article [S] — https://en.wikipedia.org/wiki/Gasherbrum_II . About 10 km south-east of K2 per NASA [S*]; 18.7 km by my calculation from the given coordinates [C] — the NASA figure looks wrong.

### 4.1 Faces and ridges

| Feature | Aspect | Height / altitudes | Steepness | Summer surface | Winter |
|---|---|---|---|---|---|
| South-west ridge / spur (normal route; 1956 first ascent "up the south face along the southwest ridge" [S]) | SW, rising from the cwm | Camp 1 5,900-6,000 m; Camp 2 6,400-6,550 m; Camp 3 6,900-7,000 m; Camp 4 7,300-7,500 m [S] | From Camp 1 to summit about 33 deg overall [C from U coords] | Listed as a snow/ice climb [S] | [U] |
| Banana Ridge | on the SW spur, Camp 1 to Camp 2 | 6,000-6,400 m | "Icy sections and steep, exposed climbing"; "a proper, serious ice climb" without fixed rope [S] | "A curved snowy ridge", the route's most characteristic feature; line shifts yearly; small snow saddle beside a rock pinnacle near Camp 2 [S] | [U] |
| Face between Camps 2 and 3 | SW | 6,400-7,000 m | steep, avalanche-prone [S] | Crevassed snow face [S] | [U] |
| Rocky spur to Camp 4 | SW | 7,000-7,400 m | — | "Hard snow ramp" then a rocky spur [S] | [U] |
| **Summit pyramid** | — | base about 7,400-7,700 m to 8,035 m [C from camp altitudes] | Traverse is "long, partly on steep terrain" [S] | Normal route "traverses horizontally under its base" (avalanche-exposed), reaches "a tiny saddle", then turns up "the back of the pyramid" on mixed ground: "exposed ice, frozen snow, and sometimes soft snow over hard ice" [S] | [U] |
| Final ridge | E side of the pyramid [U for bearing] | last 70 m | "Knife edge of about 70 m, all icy or frozen snow"; small wind-sheltered basin at the true summit [S] | Snow/ice arête | [U] |
| North face | N (China) | — | — | First climbed 2007 with about 1,200 m of fixed rope [S] | — |
| West face | W | — | — | Climbed 2018 [S] | — |
| Ski line | SW ridge | from 7,500 m (1984); from about 8,000 m (2023) [S] | skiable, so mostly under about 50 deg [C] | continuous snow | — |

Sources: https://explorersweb.com/gasherbrum-ii-a-climbers-guide/ ; https://en.wikipedia.org/wiki/Gasherbrum_II ; https://science.nasa.gov/earth/earth-observatory/the-eight-thousanders ; camp ranges also from operator pages seen only in search summaries [S*].

### 4.2 Geology and colour

- **No source read describes Gasherbrum II's rock specifically.** Desio's 1984 note names it only in a height list [S: absence].
- Regional statement: the main limestone mass "compos[es] the whole of the main ridge of the Gasherbrum range" and links Gasherbrum IV to Gasherbrum I [S*].
- Neighbours, for analogy: Gasherbrum IV probably light-coloured thick-bedded Triassic Aghil Limestone, with dark quartz diorite to the north of a vertical contact on its west wall; Gasherbrum V summit grey limestone weathering yellowish, over black slates and dark sandstone, with white or light-grey limestone and black shale intercalations dipping 45-50 deg and steepening to near vertical at the ridge [S].
- Source: https://www.himalayanclub.org/hj/40/23/geological-notes-on-the-gasherbrums-ridge-in-the-karakoram-range
- **The brief's "banded summit rock" is therefore [U] for G II itself.** A banded look (pale limestone with dark shale or slate interbeds, yellowish weathering) is geologically consistent with the neighbours [C from S], but which bands sit where on the pyramid must come from photographs. The 2019 summit photo and the "summit stone" file on Commons (4.6) are the place to look.

### 4.3 Glaciers and ice

Shares the South Gasherbrum Glacier, its icefall and cwm with Gasherbrum I (3.3). North side drains to the North Gasherbrum Glacier; the "Chagarlung icefall" lies between G II and the Urdok side [S, ISS022-E-98263 catalogue title]. From the summit the Abruzzi and South Gasherbrum glaciers are both visible [S].

### 4.4 Viewpoints

| Viewpoint | Distance | Bearing to G II | Elevation angle | Notes |
|---|---|---|---|---|
| Gasherbrum base camp (about 35.693 N, 76.648 E, 5,000 m) [U coords] | 7.3 km [C from U] | 4 deg | 23 deg | Summit "usually is not" visible from base camp [S] |
| Camp 1 (about 35.730 N, 76.663 E, 5,900 m) [U coords] | 3.3 km [C from U] | 344 deg | 33 deg | Full SW spur, Banana Ridge and pyramid |
| Concordia [S coords] | 12.7 km [C] | 77 deg | 15 deg | Behind Gasherbrum IV; pyramid tip may show [U] |
| Gondogoro La [S coords] | 20.0 km [C] | 54 deg | 7 deg | Visible [S] |
| K2 base camp [U coords] | 15.7 km [C from U] | 123 deg | 10 deg | — |

### 4.5 Light

South-west spur and pyramid west side are lit from late morning through sunset (296-299 deg in July) [C]; the horizontal traverse under the pyramid is in shade early [C]. From the summit, Broad Peak and K2 lie to the north-west, Baltoro Kangri to the south [S for visibility].

### 4.6 Usable imagery

Again thin on Commons (18 files). Permissive [S]:

| File | Pixels | Author | Licence |
|---|---|---|---|
| File:ISS022-E-98263 - View of Earth - Karakoram - Gasherbrum II - North Gasherbrum Glacier - Chagarlung icefall - Urdok Glacier - Gasherbrum I - Nakpo Kangri (cropped).jpg | 3141 x 2543 | NASA JSC | Public domain |
| File:Gasherbrum group westfaces annotated.jpg | 3072 x 2048 | Florian Ederer | Public domain (author's release) |
| File:Gasherbrum group.JPG | 3360 x 2240 | Florian Ederer | CC BY 2.5 |
| File:Gasherbrum ISS022-E-98260.jpg | 4288 x 2848 | NASA | Public domain |
| File:Gasherbrum group summits and glaciers marked.jpg | 4240 x 2807 | NASA; derivative | Public domain |
| File:ISS022-E-98259 - View of Pakistan - Karakoram - upper Baltoro Glacier - Gasherbrum V - Gasherbrum VII - Twins - West Gasherbrum Glacier - Gasherbrum IV - South Gasherbrum Glacier (cropped).jpg | 1784 x 2004 | NASA JSC | Public domain |
| File:Gasherbrum IV and V.jpg | 4272 x 2848 | Black Zero | CC BY 2.0 |
| File:Images de l'Himalaya, encyclopédie Alpina illustrée 06-07plancheVI-VII.jpg | 3710 x 2500 | Vittorio Sella, 1909 | Public domain |

Reference only: File:Cim del G2.jpg (4000 x 3000, CC BY-SA 4.0); File:Gasherbrum II summit stone Serhan Pocan.JPG (3296 x 2472, Ertly, CC BY-SA 3.0 — a hand specimen of summit rock, useful for colour); File:Vladyslav-Terzyul-Gasherbrum II.jpg (3576 x 2356, CC BY-SA 4.0); File:View from Gasherbrum II to Broad Peak and K2.jpg (1776 x 877, Syed Hasan Shabbar, CC BY-SA 4.0); File:Gondogoro La.jpg (5472 x 3648, Muhammadbinmasood, CC BY-SA 4.0); two 2006 glacier and Camp 1 photos by Catalina Quesada Castro (1536 x 2048, CC BY-SA 4.0).

Satellite: Sentinel-2 43SFV; EO-1 ALI `gasherbrum2_ali_2011338.jpg`.

### 4.7 Art direction sheet — Gasherbrum II

| Altitude band | Aspect | Slope | Render |
|---|---|---|---|
| 5,000-5,900 m | icefall | chaotic | As G I (shared asset) |
| 5,900-6,000 m | cwm floor | flat | White firn, crevasses, tent-scale flatness |
| 6,000-6,400 m | SW (Banana Ridge) | 40-55 deg | Curved snow arête with blue-ice patches on the steep side; one rock pinnacle near the top |
| 6,400-7,000 m | SW | 35-50 deg | Crevassed snow face, slab-avalanche crowns |
| 7,000-7,400 m | SW | 40-50 deg | Hard snow ramp, then a rock spur (pale limestone, snow-dusted) |
| 7,400-7,900 m | pyramid base, S/SW | 35-45 deg | Smooth snow apron crossed by the traverse line; rock of the pyramid above it |
| 7,700-8,035 m | pyramid | 50-65 deg [U] | **Layered rock with snow on the ledges**: pale grey to cream limestone with darker interbeds and yellowish weathering [U, by analogy with G IV and G V]; back side mixed ice and frozen snow |
| last 70 m | crest | knife edge | Ice/snow arête, small summit hollow |
| N face | N | steep | Ice and snow wall above the North Gasherbrum Glacier [U] |

Separate ice geometry needed: South Gasherbrum icefall (shared); Banana Ridge crest and its ice flank; crevasses on the Camp 2 to 3 face; bergschrund under the pyramid traverse; summit arête; Chagarlung icefall on the north-east side if the camera goes round.

---

## 5. Nanga Parbat (8,126 m)

Height 8,126 m; prominence 4,608 m; westernmost 8,000 m peak, just south-east of the northernmost bend of the Indus [S] — https://en.wikipedia.org/wiki/Nanga_Parbat . Note it is in the Himalaya, not the Karakoram; "less than 75 km to the south of the Karakoram range, from which it is separated by the Indus river" [S, Nüsser and Schmidt 2021].

### 5.1 Faces and ridges

Massif form:
- "The core of Nanga Parbat is a long ridge trending southwest-to-northeast", "composed of ice and rock", with three primary faces: Diamir, Rakhiot, Rupal [S].
- The massif rises more than 7,000 m above the Indus gorge and more than 4,500 m above the Rupal valley [S]. In places the Indus is more than 7 km below the summit [S].
- Sources: https://en.wikipedia.org/wiki/Nanga_Parbat ; Nüsser and Schmidt 2021 (URL in 0.4)

| Feature | Aspect | Height / altitudes | Mean steepness | Summer surface | Winter |
|---|---|---|---|---|---|
| **Rupal Face** | S / SE [S] | About 4,600 m, from the Rupal valley at 3,500 m to the summit [S]; base camp near Latobo "at around 3500 metres", "the lowest base camp for any 8000-metre peak" [S] | About 43 deg overall [C from U coords]; "does not have a vast horizontal distance from base camp and is fairly straight up" [S] | "Steep icefields, rocky buttresses, and avalanche-prone slopes" [S]; NASA calls it the "generally snow-free south face" that gives the "naked mountain" its name, and "the world's largest rock wall" [S]; "exposed rock buttresses" [S] | Winter attempts used the Schell route, reaching 7,000-7,400 m; "high winds, blizzards, and zero visibility" [S] |
| Messner route (SSE spur) on the Rupal Face | SSE | Camp 1 5,280 m, Camp 2 6,090 m, Welzenbach Couloir base 6,400 m [S*], Merkl Icefield tent site 6,750 m [S*], Camp 5 7,200 m, Merkl Gully about 7,300 m, bivouac 7,925 m [S] | — | Icefields linked by gullies; "hard, brittle ice" in the Merkl Gully [S] | — |
| Central Pillar (2005) | S | last camp 7,400 m; joins Messner line at 7,900 m [S] | — | Hanging glacier, an icy ramp at about 7,400 m, loose rock [S] | — |
| South-east Pillar | SE, right side of the face | reaches the 8,042 m south summit [S] | — | Heavy rock and ice fall [S] | — |
| Schell route | SW side, via the Mazeno Col (about 6,940 m) and the south-west ridge [S] | Camp 3 6,800 m, Camp 4 7,125 m [S] | — | Notorious rockfall late in the season; "settee-sized boulders" at about 5,100 m [S] | — |
| **Mazeno Ridge** | runs WSW from the summit; divides the Diamir and Rupal sides [S] | About 10 km long with several subsidiary peaks [S]; reaches 7,000 m before the col [S]; "7000 m class" peaks [S] | — | "An overgrown version of Aonach Eagach ... much higher, longer and more technical" [S] | — |
| **Diamir Face** | W / NW [S] | "Over 4000 metres" high; base camp 4,100 m (other reports 4,150-4,250 m [S*]), rising "almost straight out of the rough grass meadows" with "no long, crevasse-strewn approach" [S] | About 31 deg overall [C from U coords] | See Kinshofer rows below | "Excessive cold"; winter ascents went this way [S] |
| Kinshofer route, lower | W, left side of the face, "climbing a buttress ... to avoid avalanche-prone hanging glaciers" [S] | Camp 1 4,800-4,900 m at the toe of the central rock buttress (avalanche and rockfall-prone) [S]; **Kinshofer Gully about 1,000 m** of snow and ice, up to 50 deg [S: "steepened to as much as 50 degrees", 1961 account]; **Kinshofer Wall about 200 m** ("500-foot rock step" in 1962), "loose, overhanging and strenuous" [S]; Camp 2 5,800-6,000 m above the wall [S] | 50 deg ice, then vertical to overhanging rock | Snow/ice gully strafed by rockfall after dawn; loose rock wall hung with old ropes and ladders [S] | — |
| Kinshofer route, upper | W | Mixed ground to the "Second Icefield" / Kinshofer Icefield (polished ice); shelf at about 6,300 m; exposed site at 6,500 m; traverse right to Camp 4 at **7,100 m**, "tucked into a flat spot among crevasses" at the foot of "the final trapezoid summit mass" [S] | — | Ice fields, crevasses, avalanche exposure from above [S] | — |
| Summit trapezoid, west side | W | 7,100 m to 8,126 m, about 1,000 m [S] | — | "This final west-facing slope does not get any sun until the afternoon"; deep snow, loads heavily in afternoon storms [S] | — |
| Bazhin hollow / basin | high W side | "3-mile-broad" hollow; Bazhin Gap 25,630 ft (7,812 m) [S]; 7,830 m in another source [S] | gentle | Snow basin | — |
| Mummery Rib | centre of the Diamir Face | — | — | Central buttress [S] | — |
| **Rakhiot Face / flank** | N to NE [S] | Rises about 7,000 m from the Indus to the summit in 25 km [S] = 16 deg mean [C]; the 2008 direct route is 3,000 m at 70-80 deg in places [S] | — | "Snowy, and guarded by a broad barrier of seracs" [S]; "in shadow to the north" on NASA's March image [S]; "avalanche-prone seracs and crevasses"; a 300 m ice tower at 6,300 m on the 1995 line [S] | — |
| Buhl route (1953), over Rakhiot Peak | N then along the E ridge | Base camp 3,967 m; Camp 2 6,200 m on the glacier; Camp 4 6,700 m under Rakhiot Peak; Camp 5 about 6,950 m; Rakhiot Peak 7,070 m [S] | — | Glacier terraces, then a long snow ridge [S] | — |
| **Silver Saddle (Silbersattel)** | on the E ridge, halfway between Rakhiot Peak and the summit [S] | 7,400 m and 7,450 m both given in one article [S]; 7,451 m [S*] | — | Snow col between Silberzacken (7,597 m) and the south-east peak (7,600 m) [S] | — |
| Silver Plateau | behind the saddle | mouth at about 7,350 m [S*] | near level [U] | Wind-packed snow plateau [U] | — |
| North Peak | 3 km N of the main summit [S] | 7,816 m [S] | — | From Fairy Meadows this is the peak "often mistaken for the summit"; the true summit is hidden behind it and the Silver Saddle [S] | — |
| Shoulder and summit | — | Foresummit above the Bazhin Gap 7,850 m; shoulder 8,070 m, then a difficult rock section; summit has a small ice cap [S] | — | Rock and snow | — |
| Rakhiot Peak, Chongra, Ganalo | N rim | Rakhiot Peak 7,070 m; Chongra 6,830 m; Ganalo 6,606 m [S] | — | — | — |

Sources: https://en.wikipedia.org/wiki/Nanga_Parbat ; https://en.wikipedia.org/wiki/Rupal_Face ; https://explorersweb.com/a-history-of-climbing-on-nanga-parbats-rupal-face/ ; https://explorersweb.com/a-climbing-history-of-nanga-parbats-deadly-rakhiot-face/ ; Hinkes, Alpine Journal 1999 — https://www.alpinejournal.org.uk/Contents/Contents_1999_files/AJ%201999%2034-38%20Hinkes%20Nanga%20Parbat.pdf ; Himalayan Journal vol. 25 — https://himalayanclub.org/hj/25/14/the-diamir-face-of-nanga-parbat ; https://www.summitpost.org/nanga-parbat/150276 ; https://science.nasa.gov/earth/earth-observatory/the-eight-thousanders ; Schmidt and Nüsser 2009 — https://www.cambridge.org/core/product/502A3526C257785AEF2B0B49FDEE9578/core-reader

Conflict to note: NASA's text places the Diamir face "to the east" [S]; every other source and the mountain's geometry put it on the west. Use west.

### 5.2 Geology and colour

- The massif is mainly metasedimentary paragneiss with a belt of augen orthogneiss (the "Nanga Parbat Gneisses"); the central augen gneiss is reinterpreted as a deformed, metamorphosed tonalite/granitoid; leucogranite sheets and larger intrusions are widespread; local migmatites near the summit area in the Tato region [S*] — https://see.leeds.ac.uk/structure/virtualfield/background.htm (page itself failed to load: expired certificate).
- Structure: an elongate upright antiform trending north-south [S*].
- Rupal Face: "the NW-dipping fabric is continuous throughout the Rupal Face; biotite gneiss dips ~43NW at the summit of Nanga Parbat" [S*] — https://www.atmos.albany.edu/geology/theses/EdwardsPhDalltxtfigs.pdf . **This is the one sourced foliation attitude: layering dips about 43 deg to the north-west, so on the south-facing Rupal wall the bands should run across the face rising toward the east (right) [C].**
- South-west margin (Diamir valley): Indian cover sequence of carbonates, amphibolites and metapelites a few hundred metres thick; Jalhari biotite granite and granitic/porphyroclastic gneiss; main fabrics trend N to NNE; cover overturned (SE-dipping) in the Diamir valley; a 5 km wide N-S, west-vergent reverse shear zone; monazite ages 3-9 Ma [S] — https://www.atmos.albany.edu/geology/webpages/4faculty/kidd/3nangap/geology97.html
- Raikot Fault bounds the massif on the north-west, with the Nanga Parbat metamorphic rocks in the hanging wall [S, same page].
- Guinness cites uplift of about 7 mm per year [S, Wikipedia].
- **Colour: no source read describes rock colour.** Biotite gneiss with leucogranite sheets implies grey to dark grey-brown rock with pale streaks [U]. NASA's Landsat caption gives the valleys as "arid brown land" and the glaciers as "grayish-white" [S] — https://science.nasa.gov/earth/earth-observatory/nanga-parbat-pakistan-6726/

### 5.3 Glaciers and ice

Inventory (2019): 92 glaciers and perennial snowfields over 0.01 km2, total 299.6 km2; 27 are debris-covered; debris covers 67.9 km2 = 22.6% of glacier area (15% in 1934, 23% in 2019); mean glacier slope 28 deg; debris-covered tongues lie on slopes under 10 deg; almost 50% of ice area lies between 4,000 and 5,500 m; only 14 valley glaciers reach below 4,000 m [S].

The big valley glaciers are "largely sustained by avalanches" carrying ice and snow from accumulation to ablation zones "over long vertical distances" (Turkestan and Mustagh types). Small clean-ice cirque glaciers and "hanging glaciers in niches" also occur [S].

| Glacier | Side | Size | Altitude range | Cover and features |
|---|---|---|---|---|
| Raikot (Rakhiot) | N | 15.9 km, 42.3 km2 [S] (15 km, 39 km2 in the 2009 paper [S]) | Tongue to 3,180 m [S] | Partly debris-covered (under 25%); debris on the western side and the lowest 1.5 km; **lower icefall between 4,000 and 4,500 m, slopes over 30 deg**; low-gradient firn above 5,200 m; ablation zone about 10 km long, 900 m wide, under 10 deg; ponds up to 1,200 m2 on the terminus; a triangular debris patch of 0.108 km2 that moved 1.8 km in 1992-2007; fed mainly by snow and ice avalanches [S] |
| Diamir | W | 14.3 km, 42.7 km2 [S] | — | Not analysed in detail in either paper [S]. A second "Diama" glacier north of it is used by recent routes [S*] |
| Rupal (Toshain) | S, head of the Rupal valley | 16.6 km, 46.1 km2; the largest [S] | From Toshain Peak (6,270 m) and Laila Peak (5,971 m) | The only "Alpine" type: fed mainly by snowfall, not avalanches [S]. Note it drains the peaks opposite, not the Rupal Face itself |
| Bazhin (Bizhin) | S, directly under the Rupal Face | 20.2 km2 [S] | 3,340 m to the summit at 8,126 m: 4,760 m of range, the largest on the massif; median 5,110 m; mean slope 25 deg [S] | "Turkestan" type. Upper catchment "steep rock walls" joined to the tongue by **three ice streams that act as avalanche tracks**; avalanche deposits of more than 2 km2 at about 3,900 m, starting up to 3,000 m higher; a clean avalanche-fed "Firnkessel" at the head of the tongue; whole glacier 26% debris-covered but **the tongue is completely debris-covered**; the Rupal River tunnels under the right side of the snout [S] |
| Chungphar (Chungphare) | SE | 23.3 km2 [S] | 2,910 m (lowest on the massif) to 7,030 m; median 4,690 m; mean slope 28 deg [S] | Two ice streams joining at about 3,300 m; 24% debris-covered; clean-ice/debris boundary at 3,700 m in 2020; **ogives on the orographic-right ice stream**, already drawn in 1856; lateral and "sliding" moraines both sides [S] |
| Tap | S | 3.5 km2 [S] | 3,610 to 8,020 m | 17% debris; sits on a pedestal moraine with a 0.08 km2 proglacial lake about 50 m above the valley floor [S] |
| Shaigiri | S (west end of Rupal valley) | 6.2 km2 [S] | Firnkessel at about 5,000 m | Pedestal glacier curving east; debris-covered tongue (22% of the glacier) [S] |
| Sachen | E | — | median about 4,000 m [S] | — |
| Ganalo | N | — | — | Crossed between Beyal and the north base camp [S, SummitPost] |

Sources: Nüsser and Schmidt 2021, Science of the Total Environment 785 (CC BY-NC-ND 4.0 — facts may be cited; figures may not be reused commercially or modified) — https://lib.icimod.org/records/s9syn-cz124/files/HimalDoc2021_GlacierChangesOnTheNangaParbat.pdf ; Schmidt and Nüsser 2009, Journal of Glaciology 55 — https://www.cambridge.org/core/product/502A3526C257785AEF2B0B49FDEE9578/core-reader

Other ice: Latbo, a glacial lake near the base of the Rupal Face above a seasonal shepherds' village [S, Wikipedia]. A hanging glacier on Rakhiot Peak released the 1937 avalanche, which ran 1,200 m across a flat terrace [S].

**Snowline / ELA: not found.** Neither glacier paper states one. Indirect evidence [S]: Raikot firn above 5,200 m; Shaigiri Firnkessel at about 5,000 m; clean/debris boundary on Chungphar at 3,700 m. Working rule [C from S]: firn line 4,900-5,100 m on north aspects, 5,200-5,400 m on south aspects. Label [U] as an ELA value.

### 5.4 Viewpoints

| Viewpoint | Coordinates / altitude | Distance | Bearing to summit | Elevation angle | What shows |
|---|---|---|---|---|---|
| Fairy Meadows | 35.3869 N, 74.5842 E; about 3,300 m [S] | 16.6 km [C] | 178 deg (due south) [C] | 16 deg [C] | Rakhiot face and glacier; **the visible "summit" is the North Peak (7,816 m)**, true summit hidden behind it and the Silver Saddle [S]. Foreground: pine, spruce and fir forest (Pinus wallichiana, Picea smithiana, Abies pindrow), birch and willow scrub higher, juniper on south slopes [S] |
| Beyal camp / View Point | Beyal 3,500 m, View Point 3,667 m [S]; coordinates about 35.355 N, 74.585 E [U] | 13.0 km [C from U] | 178 deg | 19 deg | Closer on the Raikot icefall |
| Rakhiot (north) base camp, 1953 | 3,967 m [S]; coordinates not found | — | — | — | — |
| Rupal / Herrligkoffer base camp near Latobo | about 3,500 m [S]; about 35.196 N, 74.608 E [U] | 4.9 km [C from U] | 340 deg | 43 deg | The Rupal Face straight overhead — extreme foreshortening |
| Tarashing | about 35.217 N, 74.717 E, about 2,900 m [U] | 11.9 km [C from U] | 281 deg | 24 deg | East end of the Rupal wall, Chongra and Rakhiot Peak [U] |
| Diamir base camp | 4,100 m [S]; about 35.245 N, 74.515 E [U] | 6.8 km [C from U] | 97 deg | 30 deg | Whole Diamir face, Mummery Rib centre, Kinshofer line on the left [S for layout] |
| Karakoram Highway viewpoint (Indus valley near Thalichi/Jaglot) | about 35.62 N, 74.62 E, about 1,250 m [U] | 42.5 km [C from U] | 184 deg | 9 deg | North flank with 6,900 m of relief; Commons has a category of 18 files for this view [S] |
| Raikot Bridge (start of the Fairy Meadows track) | about 35.492 N, 74.592 E, about 1,200 m [U] | 28.2 km [C from U] | 180 deg | 14 deg | — |
| Deosai, Sheosar Lake | about 34.99 N, 75.24 E, about 4,140 m [U] | 65.4 km [C from U] | 295 deg | 3 deg | Distant massif across the plateau, reflected in the lake (Commons files titled so [S]) |

Sources: https://en.wikipedia.org/wiki/Fairy_Meadows ; https://www.summitpost.org/nanga-parbat/150276 ; Hinkes AJ 1999 ; https://explorersweb.com/a-climbing-history-of-nanga-parbats-deadly-rakhiot-face/

### 5.5 Atmosphere and light

- "Transitional position ... between monsoonal influences in summer and winter precipitation dominated by western disturbances", with "arid valley floors" and "regular snowfall throughout the year" on the higher ridges [S, Nüsser and Schmidt 2021]. **Unlike the Baltoro peaks, summer monsoon cloud is normal here**: "most summer images of the study area are cloud- or snow-covered" [S].
- Precipitation 126 mm/yr at Bunji (1,372 m), 516 mm/yr at Astor (2,394 m), about 2,300 mm/yr estimated at 5,500 m [S, Schmidt and Nüsser 2009]. So render the Indus gorge as desert and the upper mountain as heavily snow-loaded.
- Diamir side: afternoon white-out storms "set in a pattern", clearing in the evening; storms and cloud banks roll in from the west [S, Hinkes; Himalayan Journal 25].
- Diamir upper slopes get no sun until afternoon; by 6 pm base camp and the valley are in deep shade while the summit holds alpenglow at 6:30 pm in late July [S, Hinkes].
- Rakhiot face: in shadow on NASA's 3 March image [S]; with sunrise at 61-64 deg in summer it catches early light on its north-east-facing parts and is back-lit by midday [C].
- Rupal Face: south-facing, sunlit most of the day year-round; in winter (noon sun 31-35 deg) it is the only face with sustained direct sun [C].
- Winds on the Rupal side up to about 160 km/h in one 1988 storm [S].

### 5.6 Usable imagery

Permissive [S, Commons API]:

| File | Pixels | Author | Licence |
|---|---|---|---|
| File:Nanga Parbat, Gilgit-Baltistan, berg, Nanga Parbat, 0964.b.1055.tif | 6285 x 4952 | John Törnquist, 20th century | CC0 |
| File:Nanga Parbat, berg, 0964.b.1054.tif | 6209 x 4914 | John Törnquist | CC0 |
| File:Nanga Parbat, berg, snö, Nanga Parbat, 0964.b.1023.tif | 4876 x 6209 | John Törnquist | CC0 |
| File:Nanga Parbat, Pakistan, Image of the Day DVIDS843821.jpg | 3000 x 3000 | NASA (Glenn Research Center upload) | Public domain |
| File:Nanga parbat.jpg (in the Rupal-face category) | 3008 x 2000 | Maria Ly | CC BY 2.0 |
| File:Wingseat view of mountains in the region of Skardu.jpg (aerial) | 3008 x 2000 | Maria Ly | CC BY 2.0 |
| File:ApproachingNangaParbat.JPG (Rakhiot side panorama) | 3652 x 900 | Waqas.usman | CC BY 2.5 |
| File:Nanga Parbat Route 1934 crop.jpg | 3458 x 2462 | Uli Wieland, 1934 | Public domain |
| File:Nanga Parbat 01.jpg to File:Nanga Parbat 05.jpg | 1440 x 1920 / 1920 x 1440 | Moskenes | CC BY 4.0 |
| File:Nanga Parbat East Ridge.jpg; File:Chongra Ridge.jpg | 1536 x 1330; 1420 x 744 | Daniel Martin | CC BY 3.0 |
| File:NP 1.jpg | 1600 x 1200 | Svy123 | CC BY 3.0 |
| File:Nanga Parbat - panoramio.jpg (Diamir side) | 1600 x 1200 | Raki_Man | CC BY 3.0 |
| File:Images de l'Himalaya, encyclopédie Alpina illustrée 02-03plancheII-III.jpg | 3698 x 2500 | "Pini" | Public domain |

The three CC0 Törnquist scans are the largest unrestricted files for any of the five peaks, but they are 20th-century photographs: use for form, not for colour or current ice extent.

Reference only (CC BY-SA):

| File | Pixels | Author | Licence | View |
|---|---|---|---|---|
| File:Nanga Parbat from 21,000 ft (Aerial).jpg | 7360 x 4912 | Khankayani512 | CC BY-SA 4.0 | Aerial, Diamir/Rakhiot |
| File:Nanga Parbat from Babusar Pass (Aerial View).jpg | 7360 x 4912 | Khankayani512 | CC BY-SA 4.0 | Aerial |
| File:Sunset over Killer Mountain - Nanga Parbat (8,126 metr).jpg | 7360 x 4660 | Shahbaz Aslam | CC BY-SA 4.0 | Rakhiot face, sunset |
| File:Fairy meadows & Killer Mountain - Nanga Parbat (8,126 metr).jpg | 7067 x 4526 | Shahbaz Aslam | CC BY-SA 4.0 | Fairy Meadows |
| File:Nanga Parbat (Diamir), Base Camp Rupal Face.jpg | 5483 x 4000 | Maariz Ansari | CC BY-SA 4.0 | Rupal Face from base |
| File:Nanga Parbat (Diamir) Rupal Face.jpg | 4000 x 6000 | Maariz | CC BY-SA 4.0 | Rupal Face |
| File:Sunset at Nanga Parbat Rupal Base Camp.JPG | 5688 x 3792 | Muhammad Ashar | CC BY-SA 3.0 | Rupal, evening |
| File:Nanga Parbat, pohled na Diamirskou stěnu.jpg | 4240 x 2832 | Marek Matlovič | CC BY-SA 4.0 | Diamir Face |
| File:Nanga Parbat Base Camp Diamir glacier.jpg | 4000 x 3000 | Nikky77777 | CC BY-SA 3.0 | Diamir glacier |
| File:Nanga Parbat and Karakaram Highway.jpg | 6000 x 4000 | Ijlalahmed | CC BY-SA 4.0 | KKH view |
| File:Sheosar Lake with reflection of majestic Nanga Parbat.jpg | 5468 x 3251 | Akbar Khan Niazi | CC BY-SA 4.0 | Deosai |

Satellite: Sentinel-2 43SDU and 43SDV, mid-September to mid-October; Landsat 7 `nangaparbat_l7_2001273_lrg.jpg` (30 Sept 2001); EO-1 ALI `nangaparbat_ali_2013062.jpg` (3 March 2013, late winter). RGI region 14-03. No astronaut photo located.

### 5.7 Art direction sheet — Nanga Parbat

Zone boundaries and colours are my proposal [C/U] built on the sourced facts above.

| Altitude band | Aspect | Slope | Render |
|---|---|---|---|
| 1,100-2,500 m (Indus gorge, lower Raikot and Astor valleys) | any | any | Arid brown rock and scree, almost no vegetation; river terraces |
| 2,900-3,700 m, glacier tongues | N (Raikot), S (Bazhin, Chungphar) | under 10 deg | Fully debris-covered ice: grey-brown rubble, hummocks, small ponds, exposed dirty ice cliffs; Chungphar right-hand stream shows arc-shaped ogive bands |
| 3,000-3,700 m, valley sides | N side | 10-35 deg | Conifer forest and meadow (Fairy Meadows); birch and willow scrub near the upper limit; lateral moraine crests bare |
| 3,400-3,600 m | Rupal valley floor | flat | Grass meadows, shepherd settlement, Latbo lake, big lateral moraines |
| 3,700-4,500 m | N (Raikot) | over 30 deg at 4,000-4,500 m | Clean white ice appearing above the debris; **Raikot icefall** as chaotic seracs |
| 3,900-4,200 m | S, under the Rupal Face | under 15 deg | Bazhin Firnkessel: clean avalanche snow and ice fan of more than 2 km2 fed by three chutes |
| 4,100-4,800 m | W (Diamir foot) | 15-35 deg | Grass meeting moraine and bare glacier ice directly; avalanche cones |
| 4,800-5,800 m | W | 45-50 deg | Kinshofer Gully: snow and ice couloir with rockfall streaks, beside the central rock buttress |
| 5,600-5,800 m | W | 80 deg to overhanging | Kinshofer Wall: about 200 m of loose rock (grey-brown gneiss, U) |
| 5,800-7,100 m | W | 40-55 deg | Ice fields with polished blue-grey ice, snow shelves, crevasses; hanging glaciers to the right (centre of face) |
| 7,100-8,126 m | W | 35-45 deg | Trapezoid summit mass: broad snow slopes, deep and wind-loaded; rock steps near the top; small summit ice cap |
| 3,500-5,500 m | S (Rupal Face lower) | 40-55 deg | Rock buttresses and gullies; avalanche chutes polished and striped; little permanent snow below about 5,200 m |
| 5,500-7,400 m | S | 45-60 deg | Alternating icefields (Welzenbach, Merkl) and banded gneiss buttresses; foliation bands rising to the right; hanging glacier on the central pillar; narrow ice gully (Merkl Gully) at 7,300 m |
| 7,400-8,126 m | S | 50-65 deg | Rock and ice headwall, mostly bare rock in late summer ("naked mountain") |
| 4,500-7,000 m | N / NE (Rakhiot) | 30-50 deg in steps | Stacked glacier terraces separated by serac walls; continuous snow; "broad barrier of seracs" |
| 7,000-7,450 m | E ridge | crest | Long snow ridge over Rakhiot Peak to the Silver Saddle between two rock horns |
| 7,350-7,800 m | Silver Plateau | under 10 deg | Wide wind-scoured snow plateau, sastrugi |
| Mazeno Ridge, 6,500-7,100 m | crest, 10 km | serrated | Rock and snow teeth, cornices to one side |

Separate ice geometry needed for Nanga Parbat:
1. Raikot icefall, 4,000-4,500 m.
2. Rakhiot-face serac barrier and glacier terraces (several stacked walls); the Rakhiot Peak hanging glacier.
3. Diamir-face hanging glaciers either side of the Mummery Rib; the Kinshofer and Second Icefields; crevasse field at 7,100 m.
4. Rupal Face: Merkl and Welzenbach icefields, the central-pillar hanging glacier, the three Bazhin avalanche chutes and their deposit fan.
5. Bazhin Glacier snout with the river tunnel; Chungphar ogives (decal or displacement); Tap Glacier pedestal moraine and lake.
6. Debris-covered tongues of Raikot, Bazhin, Chungphar with ponds and ice cliffs.
7. Silver Saddle cornices and the Mazeno Ridge cornices.
8. Summit ice cap; bergschrunds at the base of each face.

---

## 6. What is weak or missing

- **Colour.** Only Broad Peak and the Gasherbrum group have geologist-written colours (Desio). K2 has one climber's remark (yellow limestone on the north ridge). Nanga Parbat has none. No photograph was examined.
- **Gasherbrum II rock.** Nothing specific; "banded summit rock" is unconfirmed.
- **Serac and face dimensions.** No height for the K2 summit serac, the K2 east face, the Broad Peak west-face seracs, or any Nanga Parbat serac wall except one 300 m ice tower.
- **Face slope angles.** Almost all means are my trigonometry from two points, several of which use approximate base-camp coordinates.
- **Glacier lengths** for Godwin-Austen, Savoia, Abruzzi, South Gasherbrum, K2 (north) Glacier: not found.
- **ELA for Nanga Parbat**: not found; inferred from firn altitudes. Baltoro ELA is a 1959 estimate, not a measurement.
- **Ogives and bergschrunds** on the Karakoram glaciers: not sourced.
- **Summit plume direction and monsoon share in the Karakoram**: not sourced.
- **Winter surface state of every face**: unsourced.
- **Landsat path/row**: unconfirmed. **Sentinel tile IDs**: computed, not confirmed.
- **Base-camp coordinates** other than Concordia, Gondogoro La and Fairy Meadows are approximations.
- **Sources that failed**: USGS Professional Paper 1386-F Pakistan chapter (HTTP 403) — it has Landsat index maps and glacier descriptions; the K2/Everest ERA5 weather paper on PubMed Central (bot check); the Leeds Nanga Parbat virtual field trip (expired certificate); ScienceDirect (403, but the same paper was read from ICIMOD).
- **Astronaut photos**: only ISS022-E-98262's catalogue page was opened; the other frame IDs come from Commons file titles.
- **Commons coverage** is poor for Gasherbrum I and II; fewer than six permissive files name either peak directly.
