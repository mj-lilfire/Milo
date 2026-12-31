# Eight 8,000 m peaks (Nepal / Tibet / Sikkim): visual research for terrain, materials and ice geometry

Peaks covered: Kangchenjunga, Lhotse, Makalu, Cho Oyu, Dhaulagiri I, Manaslu, Annapurna I, Shishapangma.
Research session date: 2026-12-29. Everest is covered elsewhere.

## How to read this file

Every claim carries one of these labels.

| Label | Meaning |
|---|---|
| **[S]** | Sourced: I read it on the cited page during this session (the URL follows the group of claims). |
| **[C]** | Computed by me (great-circle distance and bearing, MGRS tile, sun azimuth, unit conversion). Inputs are stated. |
| **[U]** | Unverified: from a search-result snippet I did not open, from general knowledge, or an inference. Do not treat as fact; check before building on it. |
| **[D]** | Design recommendation (art direction sheets only): my synthesis for the material author. The basis of each row is tagged S or U. |

Important limits of this research:

- **I did not view any photographs.** Image entries come from Wikimedia Commons API metadata (file name, pixel size, licence field, author field). Colour statements are therefore taken from written sources where labelled [S]; every other colour statement is [U] and must be checked against the listed images before a material is signed off.
- No images or datasets were downloaded. Licence fields were read from the Commons API, not from each file page; confirm on the file page before use (Flickr and Panoramio imports in particular should show a passed licence review).
- Face steepness is only quoted where a source gives it. For every other face, derive mean slope and aspect from the 30 m DEM; that is more reliable than any prose figure.
- Line of sight from viewpoints was not computed (no DEM used here). "What is visible" is [S] only where a source says so.
- Feet were converted to metres by me ([C]) where the source used feet.
- No names of people killed on these mountains are included.

---

## 0. Cross-cutting facts for all eight peaks

### 0.1 Geological framework

- [S] The Greater Himalayan (High Himalayan Crystalline) Sequence is a roughly 30 km thick belt of medium- to high-grade metasedimentary rock intruded by Ordovician (c. 500 Ma) and early Miocene (c. 22 Ma) granites. The Tethys Himalaya above it is weakly metamorphosed sediment, Upper Proterozoic to Eocene. The South Tibetan Detachment (STD) usually separates the two.
  Source: https://en.wikipedia.org/wiki/Geology_of_the_Himalayas
- [S] Everest reference column, which is the nearest fully described section to Lhotse, Makalu and Cho Oyu: Qomolangma Formation (summit to about 8,600 m), grey to dark grey or white Ordovician limestone; Yellow Band (about 8,200 to 8,600 m), Middle Cambrian marble that weathers yellowish brown, interbedded with phyllite; lower North Col Formation (about 7,000 to 8,200 m), dark schist and phyllite with minor marble, base at the Lhotse detachment; Rongbuk Formation (below about 7,000 m), sillimanite-grade schist and gneiss intruded by leucogranite sills and dykes from 1 cm to 1,500 m thick.
  Source: https://en.wikipedia.org/wiki/Mount_Everest (Geology section)
- [U] Practical colour reading for materials: gneiss and schist are dark grey to near black with brown weathering; leucogranite is pale cream to light grey, pinkish where weathered, and shows as light sills and dykes cutting dark gneiss ("zebra" walls); Tethyan limestone is grey to bluish grey with buff/yellow dolomitic bands and visible bedding. Check against the images listed per peak.

### 0.2 Snowline and equilibrium line altitude (ELA)

- [S] Debris-free glaciers in eastern Nepal had ELAs (taken from the 1992 snowline) from about 5,300 m in Langtang to about 5,600 m in Khumbu. Debris-covered glaciers have higher ELAs than debris-free ones. Method: toe-to-headwall altitude ratio on an inventory of 1,116 glaciers (Kayastha & Harrison 2008, Annals of Glaciology 48).
  Source: https://www.cambridge.org/core/product/A057F604EF503444797F9CDB9CE12708/core-reader
- [S] Trishuli basin (between Manaslu and Shishapangma): end-of-season snowline altitude 2000 to 2016 ranged 5,395 to 5,565 m, mean 5,444 m. Monsoon moisture falls mostly on southern slopes; snowline altitudes on the Tibetan Plateau side are higher, reaching 6,581 m.
  Source: https://www.frontiersin.org/articles/10.3389/feart.2019.00220
- [S] Manaslu region: median glacier elevation 5,800 m in 2019, mean glacier slope 26 degrees, 13.6% of glacier area debris-covered.
  Source: https://www.frontiersin.org/articles/10.3389/feart.2021.767317
- [U] Near Everest the ELA rises northward at about 7 m per km across the range because precipitation falls off to the north (Williams 1983, USGS; seen only as a search snippet, page returned empty). A "climatic ELA of 5,560 m" for avalanche-fed glaciers of the Kangchenjunga massif (1990 GeoJournal paper) was also seen only as a snippet.
- [D] Working rule for materials until per-glacier data is pulled from RGI: permanent snow/firn above about 5,400 to 5,600 m on south (Nepal) aspects; above about 5,900 to 6,200 m on dry Tibetan aspects; bare glacier ice between the snowline and the upper limit of debris; debris cover on valley tongues below.

### 0.3 Atmosphere, wind, plume and light

- [S] Winter study (1 Nov 2020 to 31 Mar 2021, Himawari-8): Everest produced a plume on 44% of visible days, average duration about 12 hours. Cho Oyu, Lhotse and Makalu also produced plumes; Lhotse's was sometimes larger than Everest's. Summit winds were mainly from the west to north-west, plumes streamed downwind (typically eastward, some into Tibet), occurred with summit winds of about 50 knots or more, were absent at sunrise, formed late morning to early afternoon and dissipated by evening. They are condensation (banner) clouds, not blown snow. Article licence CC BY 4.0.
  Source: https://acp.copernicus.org/articles/22/7995/2022/
- [S] Jet-stream winds hit the Everest summit region; typical winds about 160 km/h; climbing windows fall in spring and autumn when the monsoon is starting or ending.
  Source: https://en.wikipedia.org/wiki/Mount_Everest
- [S] Cloud sea: the 1955 Kangchenjunga party recorded a sea of cloud at about 20,000 ft ([C] about 6,100 m) below the summit in late May. NASA's December 2019 Kangchenjunga photo shows low cloud lying on the valley floors with the peaks clear above.
  Sources: https://www.himalayanclub.org/hj/19/3/kangchenjunga-climbed/ ; https://science.nasa.gov/earth/earth-observatory/sunlit-peaks-in-the-himalayas-146499
- [S] Daily cycle on a big south wall (Lhotse South Face, April): morning sun on the face releases rockfall; afternoons bring cloud, fog, wind, snowfall and avalanches; the face goes quiet around midnight.
  Sources: https://americanalpineclub.org/publications/aaj/a-look-into-the-future-lhotses-south-face/ ; https://himalayanclub.org/hj/47/3/south-face-of-lhotse-1990/
- [S] In clear pre-monsoon air southerly winds push cloud streamers up the valleys onto the Tibetan Plateau; the plains to the south normally carry a grey haze layer.
  Source: https://science.nasa.gov/earth/earth-observatory/himalayas-near-and-far-147980/
- [S] Alpenglow: with the sun about 2 degrees above the horizon the upper peaks glow gold while valleys are already dark; snow strengthens the effect.
  Source: https://science.nasa.gov/earth/earth-observatory/alpenglow-bathes-himalayas-in-gold/
- [C] Sun geometry at latitude 28.2 N: around 1 May sunrise azimuth about 73 degrees, sunset about 287 degrees, noon elevation about 77 degrees. Around 25 October sunrise about 104 degrees, sunset about 256 degrees, noon elevation about 50 degrees. So in spring, north-east and even north-north-east faces get first light and north-west faces get last light; in autumn the sun stays south of east-west all day, so true north faces are in shade all day and south-east / south-west faces take the warm light.
- [U] Typical afternoon convective build-up starts in the valleys mid-morning, with cloud base commonly 4,000 to 5,500 m on the Nepal side, and is much weaker on the Tibetan side. No quantitative source was found this session.

### 0.4 Satellite and inventory data (all peaks)

**Sentinel-2 tiles (MGRS), computed from the summit coordinates in the brief.** [C] Method: WGS84 to UTM to MGRS 100 km square; checked against Everest = 45RVL. Sentinel-2 tiles are 109.8 km wide, so a point within about 9.8 km of a square's west or north edge also appears in the neighbouring tile.

| Peak | Tile of summit [C] | Position in square [C] | Also needed [C] |
|---|---|---|---|
| Kangchenjunga | 45RXL | 13 km E, 65 km N | 45RWL for the far western glaciers (Jannu side) |
| Lhotse | 45RVL | 93 km E, 93 km N | 45RVM (summit also falls in its overlap strip); 45RWL for Kangshung side |
| Makalu | 45RWL | 9 km E, 85 km N | 45RVL (summit lies in its eastern overlap strip) |
| Cho Oyu | 45RVM | 67 km E, 8 km N | 45RVL for the Ngozumpa glacier and all of the south side |
| Dhaulagiri I | 44RQS | 44 km E, 77 km N | none for the massif itself |
| Annapurna I | 44RQS | 76 km E, 67 km N | 45RTM is not needed (summit is about 10 km west of its edge) |
| Manaslu | 45RTM | 62 km E, 61 km N | none |
| Shishapangma | 45RUM | 80 km E, 37 km N | none |

- [D] Best months: October to early December for minimum cloud and minimum seasonal snow (true bedrock and bare-ice colour); late April to May for the pre-monsoon look. Avoid June to September. The 1992 snowline survey above was a post-monsoon measurement ([S], same Kayastha & Harrison source).
- [S] Sentinel data is provided on a "free, full and open" basis through the Copernicus Data Space Ecosystem under the Legal Notice on Copernicus Sentinel Data. The terms page itself does not spell out commercial use or attribution wording.
  Source: https://dataspace.copernicus.eu/terms-and-conditions
- [U] The standard credit line is "Contains modified Copernicus Sentinel data [year]" and commercial use is permitted by the Legal Notice. Read the Legal Notice before shipping.
- [U] Landsat 8/9 scenes are US public domain (credit "USGS/NASA Landsat"); WRS-2 path/rows are roughly 139/41 (Kangchenjunga), 140/41 (Lhotse, Makalu, Cho Oyu), 141/40 (Shishapangma, Manaslu), 142/40 (Annapurna, Dhaulagiri). The USGS licence page returned empty this session and path/rows are from memory; confirm in EarthExplorer.

**NASA astronaut photography.**
- [S] Record URL pattern, verified on one ID: `https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?mission=ISS066&roll=E&frame=86248` (ISS066-E-86248: 4 Dec 2021 05:55 GMT, Nikon D5, 400 mm, sun elevation 37 degrees, azimuth 179 degrees, centre about 27.94 N 86.97 E).
  Source: https://eol.jsc.nasa.gov/SearchPhotos/photo.pl?mission=ISS066&roll=E&frame=86248
- [S] NASA imagery is generally not subject to US copyright; NASA should be credited as the source; commercial use must not imply NASA endorsement; NASA logos are protected; third-party material marked with another copyright holder is excluded.
  Source: https://www.nasa.gov/nasa-brand-center/images-and-media/
- [S] Earth Observatory credit wording used on these pages: "provided by the ISS Crew Earth Observations Facility and the Earth Science and Remote Sensing Unit, Johnson Space Center".
  Source: https://science.nasa.gov/earth/earth-observatory/sunlit-peaks-in-the-himalayas-146499

**Glacier outlines, DEM, debris and lake datasets.**

| Dataset | What | Status / licence |
|---|---|---|
| Randolph Glacier Inventory 7.0 (NSIDC-0770, DOI 10.5067/F6JMOVY5NAVZ) | One outline per glacier, about year 2000, shapefile + CSV hypsometry | [S] NASA Earth science data product; the NSIDC page states no licence text. [U] All eight peaks fall in region 15 South Asia East; subregion 15-01 Central Himalaya for Dhaulagiri to Cho Oyu/Lhotse/Makalu, and 15-02 East Himalaya possibly for Kangchenjunga (snippet only; the region page redirected). Source: https://nsidc.org/data/nsidc-0770/versions/7 |
| HMA 8 m DEM mosaics (HMA_DEM8m_MOS v1, DOI 10.5067/KXOVQ9L172S2) | 8 m DEM from WorldView/GeoEye/QuickBird stereo, 2002 to 2016, GeoTIFF | [S] Bounding box 26 to 46 N, 67 to 103 E, which contains all eight peaks, but the product only covers "glacier and snow regions" and has gaps; per-peak coverage was not checked. [U] Openly shared under NASA EOSDIS data policy, Earthdata login needed, cite Shean (2017). Source: https://nsidc.org/data/hma_dem8m_mos/versions/1 |
| Scherler, Wulf & Gorelick 2018 supraglacial debris cover (GFZ, DOI 10.5880/GFZ.3.3.2018.005) | Debris-cover polygons per RGI region | [U] CC BY 3.0 per a metadata record seen as a snippet; landing page timed out. |
| Racoviteanu et al. 2015, The Cryosphere 9, 505 | Kangchenjunga-Sikkim glacier outlines and change 1962 to 2006 | [S] Article CC BY 3.0. Source: https://tc.copernicus.org/articles/9/505/2015/ |
| Lamsal et al. 2017, The Cryosphere 11, 2815 | Kanchenjunga Glacier DEM differencing 1975 to 2010 | [S] Article CC BY 3.0. Source: https://tc.copernicus.org/articles/11/2815/2017/ |
| Manaslu glaciers 1970 to 2019 (Frontiers in Earth Science 2021) | Outlines, debris, ponds, ice cliffs | [S] Article read; licence statement was in the unread part of the page. [U] Frontiers articles are normally CC BY. Source: https://www.frontiersin.org/articles/10.3389/feart.2021.767317 |
| ICIMOD glacier and glacial-lake inventories of Nepal; Shugar et al. 2020 global glacial lakes | Lake outlines, glacier outlines | [U] Not opened this session; licences not confirmed. |

**Wikimedia Commons rule used below.** "May be used" = Commons licence field reads CC0, Public domain, or CC BY (attribution required, state changes). "Reference only" = CC BY-SA (share-alike would attach to derived textures) or anything unclear. All file data: [S] Commons API, queried this session. File page = `https://commons.wikimedia.org/wiki/File:` + file name.

---

## 1. Kangchenjunga (8,586 m)

### 1.1 Faces and ridges

- [S] Five summits: Main 8,586 m (27 deg 42' 10.8" N, 88 deg 08' 53.5" E); Yalung Kang / West 8,505 m; Central 8,482 m; South 8,494 m; Kangbachen 7,903 m.
- [S] The main ridge runs NNE to SSW and is crossed by an east-west ridge, making a "giant cross". North: Kirat Chuli, Gimmigela, to Jongsang La. East ridge (Sikkim) toward Siniolchu. South: Kabru I to III and the Singalila Ridge (3,000 to 3,500 m). West ridge ends at Kumbhakarna (Jannu). Sixteen peaks over 7,000 m in the Kangchenjunga Himal.
- [S] Four main glaciers radiate NE (Zemu), SE (Talung), NW (Kangchen/Kangchenjunga), SW (Yalung).
- [S] Yalung (south-west) face is about 3,000 m high. The Great Shelf is a large sloping plateau at about 7,500 m covered by a hanging glacier. The route is almost entirely snow and glacier with one icefall; a small amount of rock on the summit ridge.
  Source for the above: https://en.wikipedia.org/wiki/Kangchenjunga
- [S] Yalung face detail from the first-ascent account (feet converted [C]): Lower Icefall about 2,000 ft (610 m) high, chaotic active blocks; Western Rock Buttress with rounded crest "the Hump"; Upper Icefall about 3,500 ft (1,070 m) of smooth glistening ice walls alternating with snow ledges; Great Shelf, an ice terrace across the face at about 24,000 ft (7,300 m), deep soft snow; the Gangway, a steep snow ramp above the Shelf toward the west ridge; the Sickle, a crescent of rock beside it that is visible from Darjeeling; camp below a vertical ice cliff at 25,300 ft (7,710 m); summit is a snow cone about 5 ft above rock.
  Source: https://www.himalayanclub.org/hj/19/3/kangchenjunga-climbed/
- [S] Modern description of the same face: steep snow ramps up to 50 degrees bypass the icefall to a saddle (Camp 1, 6,000 to 6,200 m); flat crevassed glacier plateau about 1.5 km long; a serac barrier in steps of 30 to 50 m between about 6,200 and 7,200 m; Great Shelf plateau with camps at 6,800 to 7,200 m and about 7,400 m; summit couloir about 700 m long at 45 to 50 degrees on hard snow; upper face vertical technical rock with mixed ground; summit is a roughly 10 m tower with a flat granite platform. Base camp 5,400 m on dry grassy ground.
  Source: https://explorersweb.com/kangchenjunga-a-climbers-guide/
- [S] North (north-west) face above the Kangchenjunga Glacier: about two miles (3,200 m) high without a break: cliffs one above another, rock walls and hanging glaciers; every line is exposed to rockfall, ice fall or avalanche. Dangerous ice cliffs low on the face on the way to Camp II (6,400 m); steep ice-and-rock flank to the north ridge; rock step at about 7,300 m; a large plateau below the summit pyramid at about 7,450 m; summit cone of rock walls, about 50 degree snow ramps and granite buttresses; final 100 m on the west ridge. Base camp at Pang Pema, 5,000 m, beside the Kangchenjunga Glacier.
  Source: https://americanalpineclub.org/publications/aaj/kangchenjungas-north-face/
- [U] North face terraces are usually described as three stacked ice terraces with ice cliffs between; "Ice Building" and "Rock Band" at about 6,800 m and a north col near 6,900 m appear in Alpine Journal / AAJ reports seen only as snippets.
- [S] South-east face is the one seen from Goecha La (4,940 m). North-east spur (Sikkim side) is a difficult ridge.
  Sources: https://en.wikipedia.org/wiki/Goecha_La (API extract) ; https://en.wikipedia.org/wiki/Kangchenjunga

Season: [S] the Yalung route is snow and ice throughout in April to May, with waist-deep snow on the Shelf. [U] In October to November the lower rock buttresses and the Sickle carry less snow and the upper ice is harder and bluer.

### 1.2 Geology and colour

- [S] The Kangchenjunga massif is made of massive sills, sub-horizontal to gently north-dipping sheets, of leucogranite, which extend west at least to Jannu; the whole section from Yoksam to Kangchenjunga is migmatite or leucogranite, above sillimanite-grade gneiss; the STD above dips north at a very low angle (Searle & Szulc 2005, J. Asian Earth Sci. 25, 173).
  Source: https://ora.ox.ac.uk/objects/uuid:edcfae65-5e28-4ffe-8da0-d1212c43398a
- [S] Colour from text: rock near the summit described as "red-brown, buttressing the steep snow slopes" (1955 account); "granite buttresses" on the north-side summit cone (1989 account); flat granite summit platform.
  Sources: himalayanclub.org HJ 19/3 and AAJ north face URLs above; explorersweb guide above.
- [D] Bedding/sheeting: render near-horizontal to gently north-dipping pale sheets (basis S) with red-brown weathering on sun-facing rock (basis S) and darker migmatitic gneiss bands below about 7,000 m (basis U).

### 1.3 Glaciers and ice

- [S] Glaciers spread above about 5,000 m; glacierised area about 314 km2; 120 glaciers in the Kangchenjunga Himal, 17 debris-covered. (Wikipedia)
- [S] Wider Kangchenjunga-Sikkim region: 1,463 km2 of glacier in 2000; about 11% debris-covered; supraglacial lakes cover about 5.8% of the debris-covered area; clean glaciers lost about 34% of area 1962 to 2006 against about 22% for debris-covered ones.
  Source: https://tc.copernicus.org/articles/9/505/2015/
- [S] Zemu Glacier (east/north-east, Sikkim): about 26 km long, largest in the Eastern Himalaya, thick debris with small lakes, lower 18 km is ablation zone, lateral moraine ridges average about 150 ft (46 m) high.
  Source: https://en.wikipedia.org/wiki/Zemu_Glacier
- [S] Kanchenjunga Glacier (north-west): strong surface lowering over the debris-covered tongue and slight thickening in the accumulation area 1975 to 2010; lowering is greater where supraglacial ponds are denser; six tributaries.
  Source: https://tc.copernicus.org/articles/11/2815/2017/
- [U] Debris mantle runs from the terminus to about 19 km up-glacier (about 15 km2) on Kanchenjunga Glacier (snippet from the same paper's preprint).
- [S] Yalung Glacier (south-west): approach is four days over broken moraine and debris-covered ice; frequent avalanches from the Talung side; about 48 avalanches counted in 24 hours at base camp; a hanging glacier on the Talung face sheds ice clouds. The Yalung Glacier is visible in shadow in ISS061-E-92131.
  Sources: HJ 19/3 above; NASA EO URL in 0.3.
- [U] Lengths of the Yalung, Kangchenjunga and Talung glaciers were not found in a readable source; take them from RGI.
- Wet/dry contrast: [S] the area is in the south-east Asian monsoon regime (Wikipedia). [U] It is the wettest of the eight peaks; all four sides are heavily glaciated and fluted, with no dry "Tibetan" side.

### 1.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| Pangpema (north base camp) | [S] 5,000 m (AAJ 1989) | about 10.9 km, bearing 145 degrees (SE); viewpoint coordinates approximate [U] 27.783 N 88.083 E | [S] North face visible from Pangpema (Wikipedia) |
| Oktang (Yalung side) | [U] about 4,730 m | about 15 km, bearing 34 degrees (NE); coordinates approximate [U] 27.59 N 88.06 E | [U] Yalung face, Great Shelf, all main summits |
| Goecha La | [S] 4,940 m | 11.3 km, bearing 339 degrees | [S] South-east face |
| Tiger Hill, Darjeeling | [S] 2,590 m | 79.9 km, bearing 350 degrees | [S] Everest and Kangchenjunga together |
| Sandakphu | [S] 3,636 m | 67.9 km, bearing 12 degrees | [S] Entire Kangchenjunga range plus Everest, Lhotse, Makalu |
| Pelling | [S] 2,150 m | 58.1 km, bearing 1 degree | [U] South face panorama |

Coordinates for the last four are from the Wikipedia API ([S]); sources: en.wikipedia.org pages for Goecha La, Tiger Hill (Darjeeling), Sandakphu, Pelling.

### 1.5 Atmosphere and light

- [S] Spring weather on the Yalung face: continuous snowfall at base in April; westerly depressions; a 60-hour blizzard; winds 40 to 50 knots; wind shifting south-west as the monsoon approaches; cloud sea at about 6,100 m. (HJ 19/3)
- [S] North side, spring: winds from the east, then south-west; snow starting about 10 a.m. on summit day; about 1 m of new snow overnight in early May. (AAJ 1989)
- [S] December sunset light: peaks warm red-orange, low cloud on valley floors. (NASA EO ISS061-E-92131)
- [C] From Darjeeling/Tiger Hill (looking north) the visible south and south-east faces take sunrise light from the right (east) in both seasons; the north-west face above Pangpema gets direct sun only late in the day in spring and almost none in late autumn.

### 1.6 Imagery

- Sentinel-2: 45RXL (plus 45RWL). [C]
- NASA: ISS061-E-92131, "Sunlit Peaks in the Himalayas", 16 Dec 2019, Nikon D5, 500 mm. https://science.nasa.gov/earth/earth-observatory/sunlit-peaks-in-the-himalayas-146499 [S]. Also ISS053-E-357550 (Everest and Kangchenjunga, 11 Dec 2017, 500 mm): https://science.nasa.gov/earth/earth-observatory/an-astronauts-view-of-the-himalayas-144355 [S].
- Commons categories: https://commons.wikimedia.org/wiki/Category:Kangchenjunga ; https://commons.wikimedia.org/wiki/Category:Glaciers_of_Kangchenjunga ; https://commons.wikimedia.org/wiki/Category:Zemu_Glacier ; https://commons.wikimedia.org/wiki/Category:Kangchenjunga_by_viewpoint

May be used (credit as shown) [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Kangchenjunga Nepal.jpg | 9536x2560 | CC BY 2.0 | Bruno Rijsman |
| Kanchenjunga from Pelling.jpg | 6016x4000 | CC BY 4.0 | Sudipto2cool |
| The Kangchenjunga.jpg | 5874x2287 | CC BY 4.0 | Sudipto2cool |
| Kangchenjunga at Night.jpg | 6016x4000 | CC BY 4.0 | Sudipto2cool |
| Iss061e092131 lrg.jpg | 4760x3173 | Public domain | NASA (ISS061-E-92131) |
| Kangchenjunga as Seen as Secretary Kerry Flies From Tbilisi to Hanoi (31426066374).jpg | 4858x3238 | Public domain | U.S. Department of State |
| ISS022-E-24383 - View of Earth.jpg (Zemu, Talung, Goecha La side) | 4288x2848 | Public domain | NASA JSC |
| The Kangchenjunga from darjeeling.jpg | 3427x1634 | CC BY 4.0 | Istiakuddin Ahmed |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Mt. Kanchenjunga WLB IMG 1674.jpg | 6000x4000 | CC BY-SA 4.0 | Thamblyok |
| The peaks of kanchunjangha.jpg | 4608x3456 | CC BY-SA 4.0 | Abhishek Dey |
| Glacial field at the foot of the Kanchenjunga.jpg | 4208x3120 | CC BY-SA 4.0 | Laluttam |
| Kanchenjunga range viewed from Hanuman Tok temple, Gangtok, Sikkim, India.jpg | 4842x2043 | CC BY-SA 2.0 | Dinesh Valke |
| Round Kangchenjunga; a narrative of mountain travel and exploration (1903) (14773328102).jpg | 4180x1689 | "No restrictions" (Flickr Commons; treat as unclear) | D. W. Freshfield, 1903 |

### 1.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| > 8,300 m | all | > 45 deg | Red-brown to pale granite buttresses and towers, wind-scoured, thin snow in cracks; summit snow cone on rock | S |
| 7,600 to 8,300 m | SW | 45 to 50 deg | Hard snow couloir (the Gangway) with the dark rock crescent of the Sickle to its left | S |
| 7,200 to 7,600 m | SW | < 20 deg | Great Shelf: broad snow plateau on a hanging glacier, crevasse field at its lip, ice cliff edge below | S |
| 6,200 to 7,200 m | SW | 35 to 60 deg | Stepped serac barrier / Upper Icefall: 30 to 50 m blue ice walls alternating with snow ledges | S |
| 5,500 to 6,200 m | SW | mixed | Lower Icefall (about 600 m of chaotic blocks) flanked by rock buttresses; avalanche cones | S |
| 5,000 to 7,500 m | NW (north face) | 45 to 70 deg | Overlapping rock cliffs with hanging glaciers and ice cliffs between; three stacked ice terraces; snow plateau near 7,450 m | S (terrace count U) |
| 5,000 to 7,000 m | all | > 55 deg | Dark migmatitic gneiss with pale leucogranite sheets, near-horizontal to gently north-dipping; fluted snow where slope allows | S geology, U colour |
| snowline (about 5,500 m) to 5,000 m | valley floors | < 15 deg | Bare glacier ice passing down into debris | U |
| < 5,000 m | Yalung, Kangchenjunga, Zemu, Talung tongues | < 10 deg | Thick grey-brown debris cover, supraglacial ponds with ice cliffs, lateral moraine ridges about 45 m high (Zemu), grassy ablation valleys | S |

Separate ice geometry needed: Great Shelf hanging-glacier front (ice cliff several hundred metres wide); Upper Icefall serac steps; Lower Icefall; north face ice cliffs and terrace fronts (three bands); hanging glacier on the Talung face above the Yalung; the vertical ice cliff near 7,700 m; bergschrunds under the Gangway and north face; cornices on the summit ridge between Main, Central and South; ice cliffs around ponds on the Zemu and Kanchenjunga tongues.

---

## 2. Lhotse (8,516 m)

### 2.1 Faces and ridges

- [S] Summits on the main ridge: Lhotse Main 8,516 m; Lhotse Middle 8,414 m; Lhotse Central II 8,372 m; Lhotse Shar 8,383 m. Prominence only 610 m because of the high South Col. Lhotse is the apex of the Everest horseshoe (Everest north, Nuptse west).
- [S] West face (the Lhotse Face, in the Western Cwm): a 1,125 m wall of glacial blue ice at 40 to 50 degrees with occasional 80 degree bulges, interrupted by two rock features, the Yellow Band and the Geneva Spur. The standard route leaves the Everest route at the Yellow Band and finishes up the narrow Reiss couloir.
- [S] North-east face: icy, unclimbed. South and north-east faces have "tremendous vertical relief".
  Source: https://en.wikipedia.org/wiki/Lhotse
- [S] South Face: about 3,000 m high; base camp at 4,900 m about half an hour above Chukhung. Lower part: big snowfields, steep ramps, vertical pitches, a canyon-like couloir. Middle: a steep snowfield rising to nearly 8,000 m under a large triangular rock face; a snow ridge on a rocky feature called the "Telescope"; rock step near 7,800 m. Top: rock pillar from 8,200 m with a vertical step of about 60 m of rock with snow and poor ice, then a saddle and snowfield to the summit. The lower half is the most dangerous (avalanche, rock and ice fall).
  Sources: https://americanalpineclub.org/publications/aaj/a-look-into-the-future-lhotses-south-face/ ; https://himalayanclub.org/hj/47/3/south-face-of-lhotse-1990/
- [U] Other figures for the South Face: about 3,300 m high, "blackish rock furrowed by ice channels" (search snippets, not opened).
- [S] Lhotse Shar is a steep pyramid with exposed rock bands and avalanche terrain on every side; its south-eastern flank is the usual route; the connecting ridge to the main summit is extremely difficult.
  Source: https://en.wikipedia.org/wiki/Lhotse_Shar
- [C] Lhotse summit is 3.05 km from Everest's summit on bearing 164 degrees; Makalu is 17.3 km away on bearing 118 degrees.

Season: [S] the Lhotse Face is blue ice (Wikipedia). [U] In April to May it usually carries a snow cover with ice showing in the steeper bulges; in October to November it is harder, bluer and more rock shows in the Yellow Band and Reiss couloir. [U] The South Face is mostly dark rock with snow ramps and ice runnels in both seasons; more snow plastered on it post-monsoon.

### 2.2 Geology and colour

- [S] From the adjacent Everest column: Yellow Band, Middle Cambrian marble weathering yellowish brown, at about 8,200 to 8,600 m on Everest; dark phyllite and schist (lower North Col Formation / "Everest Series") from about 7,000 to 8,200 m; Lhotse detachment at its base; Rongbuk Formation gneiss with pale leucogranite sills below about 7,000 m.
  Source: https://en.wikipedia.org/wiki/Mount_Everest
- [S] The Yellow Band crosses the Lhotse Face as a named rock section on the standard route (Wikipedia, Lhotse). A Commons file documents it: "Everest Lhotse Gelbes Band.JPG".
- [U] On Lhotse the Yellow Band dips gently north and sits lower on the Lhotse Face (roughly 7,600 to 7,800 m) than on Everest's north side; the summit block is dark Everest Series schist rather than grey Qomolangma limestone; the South Face exposes black gneiss with light leucogranite sills in its lower half. The Searle et al. (2003) abstract page that would confirm this returned 404.

### 2.3 Glaciers and ice

- [S] West: head of the Khumbu Glacier in the Western Cwm below the Lhotse Face.
- [S] South: the Chukhung valley lies below Lhotse and Nuptse "by the Lho Glacier and the Nup Glacier" (Lhotse and Lhotse Nup glaciers), with the Imja glaciers to the east.
  Source: https://en.wikipedia.org/wiki/Chukhung (API extract)
- [S] Lhotse Shar Glacier flows south-west and merges with Imja Glacier about 3.5 km above the terminus. Imja Tsho: surface about 5,004 to 5,010 m, 2,000 m long, 650 m wide, 1.3 km2, mean depth 41.6 m, max 90.5 m; grew from ponds of about 0.03 km2 in 1962 to 1.055 km2 in 2009; held by a terminal moraine; outlet built and over 4 million m3 drained in 2016. Imja Glacier terminus about 5,100 m.
  Source: https://en.wikipedia.org/wiki/Imja_Tsho
- [U] Imja Tsho 1.35 km2 by 2013; dam is a 700 m by 600 m ice-cored, debris-covered former tongue; Lhotse Glacier has an expanding near-terminus lake and many supraglacial ponds and ice cliffs (Bolch 2016, Zeller 2024; snippets only).
- [U] North-east: Kangshung Glacier (Tibet) below the unclimbed NE face.
- [S] South-side ELA about 5,600 m (Khumbu, debris-free glaciers, 1992). (Kayastha & Harrison URL in 0.2)
- [U] Lhotse and Lhotse Nup glaciers are avalanche-fed from the South Face, with fluted snow aprons, large avalanche cones and a bergschrund along the wall foot; tongues are fully debris-covered below about 5,300 m.

### 2.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| Chukhung Ri | [U] about 5,550 m; coordinates approximate 27.935 N 86.875 E | about 6.5 km, bearing 63 degrees | [U] Full South Face and Lhotse Shar |
| Chukhung village | [U] about 4,730 m; [S] coordinates | 8.8 km, bearing 44 degrees | [S] below the southern slopes of Lhotse and Nuptse |
| South Face base camp | [S] 4,900 m | not computed (no coordinates) | [S] exposed to afternoon wind |
| Island Peak summit | [U] 6,189 m; [S] coordinates | 4.6 km, bearing 358 degrees | Commons: SummitIslandPeak.jpg panorama |
| Imja Tsho | [S] 5,004 m | 7.1 km, bearing 4 degrees | Lhotse Shar above the lake |
| Dingboche | [U] about 4,400 m | 14.4 km, bearing 53 degrees | |
| Tengboche | [S] 3,867 m | 21.7 km, bearing 50 degrees | classic Nuptse-Everest-Lhotse view |
| Gokyo Ri | [S] 5,357 m | 24.6 km, bearing 90 degrees | Lhotse Face in profile |

### 2.5 Atmosphere and light

- [S] Daily cycle on the South Face as in 0.3. [S] Lhotse produces its own banner cloud, sometimes larger than Everest's, streaming east in west to north-west winds.
- [C] The South Face (faces south to south-south-west) is lit all day in both seasons; warmest sunset light on its western half in autumn (sunset azimuth 256 degrees). The Lhotse Face (west-facing) is in shade until late morning and takes last light. Commons has "Sunset Over Lhotse.jpg" and "Sunrise Over Lhotse from Tengboche Monastery.jpg" as references.

### 2.6 Imagery

- Sentinel-2: 45RVL (also 45RVM overlap; 45RWL for Kangshung). [C]
- NASA: ISS066-E-86248 (4 Dec 2021, 400 mm; record URL in 0.4) [S]; ISS022-E-37302 and ISS022-E-37303 (21 Jan 2010, Everest-Lhotse-Nuptse-Western Cwm crops on Commons) [S]; ISS066-E-86251 crop naming Lhotse, Imja Tsho, Kangshung Glacier [S].
- Commons categories: https://commons.wikimedia.org/wiki/Category:Lhotse ; https://commons.wikimedia.org/wiki/Category:Mountaineering_on_Lhotse ; https://commons.wikimedia.org/wiki/Category:Imja_Tsho

May be used [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Icimod9 3521617480.jpg | 7465x2740 | CC BY 2.0 | Etter Studio |
| Icimod6 3520799999.jpg (Imja Tsho area) | 7465x2740 | CC BY 2.0 | Etter Studio |
| ISS066-E-86248 - View of Earth.jpg | 5568x3712 | Public domain | NASA JSC |
| Lhotse-Lhotse Shar 8516m-8393m.jpg | 3000x4000 | CC BY 2.0 | lluis Cabarrocas Ribas |
| Lhotse, 8,516 m (27,940 ft), Lhotse's Western Face.jpg | 3024x4032 | CC0 | Reenabhattimountaineer |
| Western Cwm - 14th May 2011.jpg | 4000x3000 | CC BY 2.0 | Moving Mountains Trust |
| ISS022-E-37302 - View of Earth - Mount Everest - Lhotse - Nuptse - Western Cwm - Everest West Shoulder (cropped).jpg | 3983x2813 | Public domain | NASA JSC |
| Nepal - Island Peak - 002 - Sunrise striking Lhotse Shar (497816735).jpg | 2592x1944 | CC BY 2.0 | McKay Savage |
| Imja Tsho, Nepal.jpg | 2400x2400 | Public domain | Jesse Allen (NASA) |
| Everest Lhotse Makalu sunset.jpg | 3072x2304 | CC BY 2.0 | Lindsey Nicholson |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| SummitIslandPeak.jpg | 16006x3788 | CC BY-SA 4.0 | Doc James |
| Nuptse and Lhotse reflection.jpg | 6000x4000 | CC BY-SA 4.0 | Nirojsedhai |
| Sunset Over Lhotse.jpg | 5300x3785 | CC BY-SA 4.0 | Rohit Sharma |
| Sunrise Over Lhotse from Tengboche Monastery.jpg | 4658x3634 | CC BY-SA 4.0 | Rohit Sharma |
| Everest Lhotse Gelbes Band.JPG | 4752x3168 | CC BY-SA 3.0 | Superikonoskop |
| Nepal 2018-03-30 (40182442140).jpg | 6000x3875 | CC BY-SA 2.0 | Guillaume Baviere |

### 2.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| 8,200 to 8,516 m | S | > 60 deg | Dark rock pillar with a 60 m vertical step, thin snow, poor grey ice; narrow corniced summit crest | S |
| 8,000 to 8,516 m | W | 45 to 60 deg | Reiss couloir: narrow snow/ice gully between dark rock walls | S (width U) |
| 7,500 to 8,200 m | S | 45 to 55 deg | Steep snowfield under a large triangular dark rock face; snow ramps; avalanche runnels | S |
| about 7,600 to 7,800 m | W | 40 to 50 deg | Yellow Band: yellow-brown marble band, gently north-dipping bedding, a few tens of metres thick, with snow on ledges | S unit and colour; altitude and dip U |
| 6,700 to 7,900 m | W | 40 to 50 deg, bulges to 80 | Lhotse Face: hard blue glacier ice, thin snow veneer in spring, horizontal crevasses and serac bulges; Geneva Spur as a dark rock rib at top left | S |
| 5,500 to 7,500 m | S | > 55 deg | Blackish gneiss/schist with pale leucogranite sills, vertical ice runnels, hanging snowfields, fluting | U (snippet + Everest column) |
| 5,200 to 5,600 m | S wall foot | 25 to 40 deg | Avalanche cones and fluted snow apron, continuous bergschrund | U |
| 5,000 to 5,300 m | S valley | < 10 deg | Lhotse / Lhotse Nup / Lhotse Shar tongues: grey debris, ponds, ice cliffs; Imja Tsho (milky grey-turquoise, 2 km by 0.65 km) with calving front | S lake, U tongue detail |
| < 5,000 m | valley | any | Moraine ridges, outwash, alpine turf | U |

Separate ice geometry needed: Lhotse Face ice bulges and crevasses (shared with Everest set); Reiss couloir ice; South Face runnels and hanging snowfields; wall-foot bergschrund and avalanche cones; Lhotse Shar Glacier icefall; Imja calving front and floating ice; ice cliffs around supraglacial ponds on Lhotse Glacier; cornices on the Lhotse Main to Shar ridge; NE face seracs above the Kangshung.

---

## 3. Makalu (8,485 m)

### 3.1 Faces and ridges

- [S] Isolated four-sided pyramid 19 km south-east of Everest. Kangchungtse (Makalu II) 7,678 m about 3 km NNW; Chomo Lonzo 7,804 m about 5 km NNE across a broad plateau; a saddle of about 7,200 m joins those two. Relief above the Arun valley 30 km east exceeds 7,000 m. Routes: north face and north-east ridge (French 1955 normal route via Makalu La), south-east ridge, south face, south pillar, West Pillar (1971), west face (1997), north-west side.
  Source: https://en.wikipedia.org/wiki/Makalu
- [S] Normal route: base camp 5,250 m on the Barun Glacier moraine on the west side; flattish ice to about 5,900 m then a 200 m headwall to Camp 1 (6,100 m); Camp 2 6,500 m; two rock bands; Camp 3 on the Makalu La (about 7,250 m in this source); Camp 4 at 7,400 m on a wide, very wind-exposed plateau; glacier to the French Couloir at about 8,200 m (mixed rock and ice); summit ridge with a foresummit about 120 m before the top.
  Source: https://explorersweb.com/makalu-a-climbers-guide/
- [U] Makalu La is more often quoted as about 7,400 m.
- [S] West Face: 3,163 m high from about 5,800 m. Steep-to-overhanging glacier 5,800 to 6,100 m; ice fields at 35 to 45 degrees from 6,100 to 6,500 m; a wide bergschrund at about 6,500 m with an overhanging upper lip; 50 to 55 degree mixed rock and ice to 7,400 m with ice-polished slabs and icy gullies at 6,700 to 6,800 m and "black rocks" about 6,900 m; headwall 7,400 to about 8,000 m at 70 to 75 degrees, vertical from 7,400 to 7,600 m, loose and holdless; joins the West Pillar at about 8,000 m. Base camp 4,500 m below the south face.
  Source: https://americanalpineclub.org/publications/aaj/the-west-face-of-makalu/
- [S] A hanging glacier meets the final rock face of the West Face at about 23,000 ft ([C] 7,010 m).
  Source: https://www.summitpost.org/mountain/rock/150293/makalu.html
- [S] West Pillar (feet converted [C]): base camp about 5,210 m; a ramp of polished metamorphic gneiss under the lowest glacier tongue; Camp 1 5,900 m; an ice ridge about 1 mile long with seracs and a razor crest often about 60 degrees, ending on a broad plateau at 6,550 m; then twisting ridge with short steep icefields and rock bands to Camp 3 at 7,375 m; a vertical buttress of blank granite walls, blocky gullies and mixed ground; final ridge of snow gullies, granite blocks and short towers to a sharp corniced crest joining the south-east ridge at about 8,320 m. The West Face drops about 10,000 ft (3,050 m) below.
  Source: https://www.himalayanclub.org/hj/37/7/makalu-west-pillar/
- [C] Makalu is 17.3 km from Lhotse (bearing 118 degrees from Lhotse).

Season: [S] spring storms at base left only inches of snow that melted quickly; hurricane-force wind strips the upper mountain (HJ 37/7). [U] Makalu is the rockiest-looking of the eight in both seasons: the West Face headwall and pillar are bare rock year-round; snow lies on the north-west glacier slopes, the Makalu La plateau and south-face icefields.

### 3.2 Geology and colour

- [S] The Makalu leucogranite is a multiphase intrusion forming the structurally highest foliation-parallel sheets at the top of the Greater Himalayan Sequence: garnet-tourmaline-muscovite(-biotite) leucogranite, locally with coarse cordierite; a cordierite-bearing sheet overlies "normal" tourmaline granite sheets; feeder dykes cut up from the sillimanite-grade Barun gneiss below; main phase 24 to 21 Ma (Streule et al. 2010, Tectonics 29).
  Source: https://ora.ox.ac.uk/objects/uuid:f7f8583b-3a77-48ba-be79-b0d24699740b
- [S] Text colour/rock evidence: polished metamorphic gneiss at the pillar base; "blank granite walls" and granite blocks high on the pillar (HJ 37/7); rock described as black at about 6,900 m on the West Face (AAJ).
- [U] A 1956 description calls it a tourmaline-rich light granite injecting black gneisses below (snippet). The upper pyramid is widely described as pink-red granite ("the big pink": a Commons file is titled "Pink on the big pink.jpg"); verify hue from that image.
- [D] Render: pale pink-cream granite above about 7,000 to 7,400 m (basis S for rock type, U for hue); dark Barun gneiss below with light dykes rising into it (basis S); foliation-parallel sheeting, gently dipping (basis S).

### 3.3 Glaciers and ice

- [S] The Barun valley is a glacier valley starting at the foot of Makalu, wholly inside Makalu Barun National Park; base camp sits on Barun Glacier moraine. (Wikipedia; explorersweb)
- [S] Commons ISS crops name: Lower Barun Glacier, Barun Pokhari lake, Chamlang Glacier, Chago, Kangchungtse, Kangshung Glacier.
- [U] Lower Barun lake: about 2.7 km long, 600 m wide, about 4,500 m altitude, moraine-dammed, calving front, area up 86% from 1979 to 2018 (ICIMOD and Gurung et al. 2021, snippets; the ICIMOD page opened had no figures).
- [U] Chago Glacier drains the north-west cirque below Makalu La and Kangchungtse into Tibet (Kama valley); the east and north-east flanks drain to the Kangshung/Kama system; upper Barun and Barun glaciers are debris-covered tongues with ponds. Lengths not found; use RGI.
- [S] Park precipitation 1,000 to 4,000 mm per year (summitpost).
- [U] ELA about 5,600 to 5,700 m on the south side by analogy with Khumbu.

### 3.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| Makalu base camp (lower) | [U] about 4,870 m; coordinates approximate 27.83 N 87.08 E | about 6.7 km, bearing 8 degrees | [S] a base camp at 4,500 m lies beneath the south face (AAJ) |
| Advanced base camp | [S] 5,250 m (explorersweb) to 5,300 m (AAJ) | not computed | west side on Barun moraine; West Face and Pillar above |
| Shershong | [U] about 4,630 m; coordinates approximate 27.80 N 87.09 E | about 10 km, bearing 359 degrees | [U] south face and SE ridge |
| Island Peak summit | [U] 6,189 m | 15.5 km, bearing 103 degrees | Commons: "Makalu from Island Peak.jpg" |
| Mera Peak | [U] 6,476 m | 29.6 km, bearing 47 degrees | Commons panoramas from Mera |
| Sandakphu | [S] 3,636 m | 125.3 km, bearing 314 degrees | [S] Makalu visible with Everest and Lhotse |
| Tingri | [U] about 4,300 m | 90.1 km, bearing 148 degrees | [S] Tingri is known for views of Everest, Lhotse, Makalu and Cho Oyu |

### 3.5 Atmosphere and light

- [S] Hurricane-force winds on the West Pillar; Camp 4 plateau very exposed to wind; Makalu produces a banner cloud in winter westerlies. (HJ 37/7; explorersweb; ACP 2022)
- [S] Sunrise over Everest is seen from the upper West Pillar (HJ 37/7), i.e. the west side is in shadow at dawn.
- [C] West Face and Pillar take afternoon and sunset light (sunset azimuth 287 degrees in May, 256 degrees in late October); the east face and SE ridge take sunrise.

### 3.6 Imagery

- Sentinel-2: 45RWL and 45RVL. [C]
- NASA: ISS064-E-35738 (20 Feb 2021; crop names Makalu, Barun Pokhari, Lower Barun Glacier, Baruntse); ISS056-E-201412 (9 Sep 2018; Makalu, Chomo Lonzo, Kangshung Glacier); ISS066-E-86211, -86219, -86245, -86248 (4 Dec 2021). URL pattern in 0.4. [S] (IDs from Commons metadata)
- Commons categories: https://commons.wikimedia.org/wiki/Category:Makalu ; https://commons.wikimedia.org/wiki/Category:Barun_Valley ; https://commons.wikimedia.org/wiki/Category:Makalu_Barun_National_Park ; https://commons.wikimedia.org/wiki/Category:Chomo_Lonzo

May be used [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| ISS064-E-35738 - View of China.jpg | 5568x3712 | Public domain | NASA JSC |
| ISS056-E-201412 - View of Himalayas - Makalu - Chomo Lonzo - ... (cropped).jpg | 3466x2467 | Public domain | NASA JSC |
| ISS066-E-86219 - View of Earth.jpg | 5568x3712 | Public domain | NASA JSC |
| 2024-03-10 Lhotse, Everest, Makalu and Chomo Lonzo seen from Singalila National Park.jpg | 5760x3840 | CC BY 4.0 | Alexkom000 |
| Pink on the big pink.jpg | 3072x2304 | CC BY 2.0 | Lindsey Nicholson |
| Makalu from Island Peak.jpg | 2592x1944 | CC BY 2.0 | mckaysavage |
| 8.463m Makalu Himalaya Mountain Flights Nepal - panoramio.jpg | 2400x1800 | CC BY 3.0 | Hiroki Ogawa |
| Mera Peak Panorama Nepal.JPG | 3638x1755 | Public domain | Andrewgrandison |
| EverestMosaic.jpg | 10800x2780 | Public domain | NASA |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Panorama from Mera Peak summit with captions.jpg | 13409x3680 | CC BY-SA 4.0 | Shrisainis |
| Makalu CU.jpg | 4320x3240 | CC BY-SA 2.0 | Craig Taylor |
| Makalu and Chamlang.jpg | 4320x3240 | CC BY-SA 2.0 | Craig Taylor |
| Mount Makalu, Himalayas ESA395402.jpg | 4056x3362 | CC BY-SA 3.0 IGO | European Space Agency |
| Himalayan Wilderness.jpg | 6016x4016 | CC BY-SA 4.0 | Pravin Mishra |

### 3.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| 8,200 to 8,485 m | N / NW | 45 to 60 deg | French Couloir: mixed pale rock and ice; knife-edge snow summit ridge with foresummit 120 m short of top | S |
| 7,400 to 8,000 m | W | 70 to 90 deg | Headwall: bare pale pink-cream granite, smooth holdless slabs, loose blocks, almost no snow | S (hue U) |
| 7,250 to 7,500 m | NW (Makalu La) | < 15 deg | Wide wind-scoured snow/ice plateau, sastrugi, bare blue ice patches | S (ice patches U) |
| 6,500 to 7,400 m | W | 50 to 55 deg | Mixed dark and light rock with ice gullies, ice-polished slabs, "black rocks" band near 6,900 m; hanging glacier lip near 7,000 m | S |
| 6,100 to 6,500 m | W | 35 to 45 deg | Clean ice fields; big bergschrund at 6,500 m with overhanging upper lip | S |
| 5,800 to 6,100 m | W | steep to overhanging | Glacier front / icefall, serac wall | S |
| 5,900 to 7,400 m | W Pillar crest | 40 to 60 deg | Ice arete with serac humps for 1.6 km, then granite buttress with short icefields | S |
| 5,900 to 7,250 m | NW (normal route) | 20 to 45 deg | Crevassed glacier, 200 m headwall, two rock bands | S |
| 4,500 to 5,800 m | W / S base | < 30 deg | Polished dark gneiss ramps, boulder and scree, Barun moraine with ice on its sides | S |
| < 5,300 m | Barun valley | < 10 deg | Debris-covered tongue, ponds, Lower Barun lake with calving front | U (lake figures snippet) |

Separate ice geometry needed: West Face hanging glacier and lower steep-to-overhanging glacier front; the 6,500 m bergschrund; West Pillar ice arete with serac humps; French Couloir ice; Makalu La plateau crevasses; corniced summit ridge and SE ridge; Chago side seracs; Lower Barun calving front; south-face icefields.

---

## 4. Cho Oyu (8,188 m)

### 4.1 Faces and ridges

- [S] On the China-Nepal border about 20 km west of Everest, westernmost major peak of the Khumbu section. Nangpa La, a glaciated pass, lies a few km west (5,716 m per the Cho Oyu article; 5,806 m per the Nangpa La article, an unresolved conflict). Standard route: north-west ridge with moderate slopes, a snow/ice/glacier climb. An ice cliff above 6,650 m stopped the 1952 reconnaissance. Summit plateau broad and nearly flat; the true summit is about 15 minutes' walk across it; Everest is visible from the plateau and the Gokyo Lakes only from the true summit. South-east face extremely difficult (1978); south-west face soloed 1994; north face first climbed 1988.
  Sources: https://en.wikipedia.org/wiki/Cho_Oyu ; https://en.wikipedia.org/wiki/Nangpa_La (API extract)
- [S] Normal route detail: moderate moraine walk from ABC, then a short steep loose scree slope (snow or ice depending on season) to Camp 1; snow and ice above; an icefall/ice cliff at about 6,700 m between Camps 1 and 2 is the main crux; a rock band above Camp 3 at about 7,600 m is the second.
  Source: https://www.summitpost.org/mountain/rock/150294/cho-oyu.html
- [S] Ice wall about 150 ft high ([C] about 45 m); Yellow Band at about 24,600 ft ([C] 7,500 m); summit plateau reached at about 8,000 m; long steep snow slopes between camps; very hot on the lower climbs; heavy autumn snow can stop climbing.
  Source: https://www.alanarnette.com/climbs/chooyufaq.php
- [S] Palung La, 6,500 m, is the start of the north ridge (45 to 75 degrees). A north-east face variant has powder snow on steep rock and big seracs. Camp 3 at 7,500 m.
  Source: https://explorersweb.com/cho-oyus-climbing-routes-from-tibet/
- [U] Camp altitudes commonly quoted: ABC 5,650 to 5,700 m, Camp 1 6,400 m, Camp 2 7,100 m, Camp 3 7,450 m (snippets).
- [U] The south side above the Ngozumpa glacier is a 3,000 m wall of rock ribs, hanging glaciers and seracs; no readable source gave its dimensions.
- [C] Cho Oyu is 30.5 km from Lhotse on bearing 299 degrees.

Season: [S] the scree below Camp 1 is bare or snow/ice depending on season (summitpost). [U] The north-west side is snow-covered in both seasons with the Yellow Band and rock band showing as broken tan-yellow rock; autumn is the main season and has deeper snow.

### 4.2 Geology and colour

- [U] No source describing Cho Oyu's summit geology was found. Snippet evidence: the Everest-area leucogranite sheets and bounding faults (Lhotse Detachment, Khumbu Thrust) have been mapped west to Cho Oyu and the Ngozumpa glacier.
- [S] The climbing "Yellow Band" at about 7,500 m is a named feature (Arnette). [U] It is probably the same yellowish marble/calc-silicate horizon as on Everest, at lower altitude here.
- [D] Render: upper mountain dark schist/phyllite with a yellow-buff band near 7,500 to 7,600 m (basis S for existence, U for lithology); dark gneiss with pale leucogranite sills on the south wall and around Ngozumpa (basis U); grey-brown scree and moraine below 6,400 m on the Tibetan side (basis S).

### 4.3 Glaciers and ice

- [S] Ngozumpa Glacier (south, Nepal): 36 km long, flows from below Cho Oyu, described as the longest in the Himalaya; meltwater pools on its surface; "Spillway lake" is growing and could reach about 6 km by 1 km by 100 m deep.
  Source: https://en.wikipedia.org/wiki/Ngozumpa_glacier
- [S] Gokyo Ri is on the west side of the Ngozumpa glacier; Gokyo Lakes lie at 4,700 to 5,000 m.
  Sources: https://en.wikipedia.org/wiki/Gokyo_Ri ; https://en.wikipedia.org/wiki/Gokyo_Lakes (API extracts)
- [S] Commons file names document the debris-covered surface: "Big old Ngozumpa.jpg", "Crossing Ngozumpa Glacier.jpg", "Ngozumpa glacier viewed from Gokyo.jpg".
- [U] The 1954 base camp was at about 5,500 m on the Gyabrag Glacier (north-west, Tibet); Palung Glacier drains the north side below Palung La; Nangpa Glacier lies under the Nangpa La (snippets/general knowledge). Lengths not found.
- [S] Tibetan-side snowlines are higher than Nepal-side (Trishuli study, 0.2). [U] Expect clean, white, little-debris ice with ice pinnacles on the north-west glaciers, against heavy debris on the Ngozumpa.

### 4.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| Gokyo Ri | [S] 5,357 m | 15.0 km, bearing 352 degrees | South face up the Ngozumpa; Commons "Cho Oyu from Gokyo Ri" files |
| Gokyo village | [S] 4,750 m | 15.9 km, bearing 348 degrees | |
| Tingri (Gangga) | [U] about 4,300 m | 54.4 km, bearing 175 degrees | [S] north side visible from the Tingri to base camp drive |
| Nangpa La | [S] 5,716 or 5,806 m | 7.3 km, bearing 102 degrees | west face / NW ridge |
| Kala Patthar | [U] about 5,640 m | 19.8 km, bearing 304 degrees | |

### 4.5 Atmosphere and light

- [S] Pre-monsoon conditions can change within half an hour; post-monsoon is more stable with clear skies but storms can be severe; constant wind and cold. (summitpost) [S] Cho Oyu produces a winter banner cloud. (ACP 2022)
- [C] The north-west face takes afternoon and sunset light; from Gokyo Ri (looking north) the south face is side-lit from the east at sunrise and from the west at sunset, and front-lit at midday in autumn (noon sun elevation about 50 degrees).

### 4.6 Imagery

- Sentinel-2: 45RVM (summit, north) and 45RVL (Ngozumpa, south). [C]
- NASA: ISS056-E-201409 (9 Sep 2018, Cho Oyu crop); ISS066-E-86203, -86263, -86267 (4 Dec 2021; crop names Gyachung Kang, Cho Oyu, Ngozumpa Glacier); ISS022-E-24373, -24389, -24390 (12 Jan 2010); ISS022-E-85135 (7 Mar 2010). [S] (IDs from Commons metadata)
- Commons categories: https://commons.wikimedia.org/wiki/Category:Cho_Oyu ; https://commons.wikimedia.org/wiki/Category:Mountaineering_at_Cho_Oyu

May be used [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| ISS056-E-201409 - View of Earth - Himalayas - Cho Oyu (cropped).jpg | 5224x1662 | Public domain | NASA JSC |
| ISS066-E-86203 - View of Earth.jpg | 5568x3712 | Public domain | NASA JSC |
| Nepal - Sagamartha Trek - Cho Oyu and prayer flags from Gokyo Ri (493502192).jpg | 5293x1751 | CC BY 2.0 | McKay Savage |
| Nepal - Sagamartha Trek - Cho Oyu from Gokyo Ri (493560441).jpg | 3992x1901 | CC BY 2.0 | McKay Savage |
| Cho Oyu - North face.jpg | 3264x2448 | CC BY 2.0 | Steve Hicks |
| Big old Ngozumpa.jpg | 3072x2304 | CC BY 2.0 | Lindsey Nicholson |
| Gokyo Lakes, Langponga Tsho, Nepal, Himalayas.jpg | 4032x2688 | CC BY 4.0 | Vyacheslav Argenberg |
| Cho Oyu Camp I.jpg | 2592x1944 | CC BY 2.0 | Dirk Groeger |
| Geology of Everest region, 1921.jpg (historic geological map) | 6084x3888 | Public domain | A. M. Heron |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Gokyo surroundings-54-Ngozumpa-Gletscher-Berge-2007-gje.jpg | 7370x2273 | CC BY-SA 4.0 | Gerd Eichmann |
| Sommet du Ngozumpa tse.jpg | 10847x1263 | CC BY-SA 4.0 | Gozitano |
| Crossing Ngozumpa Glacier.jpg | 4608x3456 | CC BY-SA 4.0 | DARIO SEVERI |
| Ngozumpa glacier viewed from Gokyo.jpg | 4256x2832 | CC BY-SA 3.0 | Cooper7979 |
| Cho Oyu.jpg | 3840x2880 | CC BY-SA 3.0 | Mark Horrell |
| Flight Kathmandu-Himalayas-12-2014-gje.jpg | 5184x3456 | CC BY-SA 4.0 | Gerd Eichmann |

### 4.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| 8,000 to 8,188 m | top | < 10 deg | Broad near-flat snow plateau several hundred metres across, wind-packed snow and sastrugi, no distinct summit point; true top at the far (south-east) edge where Gokyo comes into view | S (dimension U) |
| 7,500 to 7,700 m | NW | 35 to 50 deg | Yellow-buff broken rock band with snow on ledges | S (hue U) |
| 6,800 to 8,000 m | NW | 25 to 40 deg | Long uniform snow slopes, wind slab, occasional crevasse | S |
| 6,600 to 6,750 m | NW ridge | 60 to 90 deg | Ice cliff / serac barrier about 45 m high, blue-white ice | S |
| 5,700 to 6,400 m | NW | 30 to 40 deg | Loose grey-brown scree slope (snow-covered post-monsoon) | S |
| 5,300 to 5,700 m | NW valleys | < 10 deg | Gyabrag Glacier: clean white ice with ice pinnacles, thin medial moraines, dry brown Tibetan hills around | U |
| 5,200 to 8,000 m | S / SE / SW | > 50 deg | Dark rock ribs with pale sills, hanging glaciers, serac walls, fluted snow, avalanche cones onto the upper Ngozumpa | U |
| 4,700 to 5,200 m | S valley | < 5 deg | Ngozumpa tongue: continuous grey debris, dozens of turbid ponds with bare ice cliffs, Spillway lake near terminus, turquoise Gokyo lakes in the west lateral trough | S |

Separate ice geometry needed: the 6,650 to 6,700 m ice cliff; crevasses on the upper NW slopes; summit plateau edge cornices; south-face hanging glaciers and serac bands; Gyabrag ice pinnacles (instanced); Ngozumpa pond ice cliffs (instanced); Nangpa La glacier crevasse field; north-east face seracs.

---

## 5. Dhaulagiri I (8,167 m)

### 5.1 Faces and ridges

- [S] Rises 7,000 m above the Kali Gandaki, 30 km to the south-east. South and west faces each rise over 4,000 m. Annapurna I is 34 km east across the Kali Gandaki gorge ([C] 33.6 km, bearing 109 degrees). North-east ridge is the normal route; north-west ridge (the "Pear" buttress on the north face); south face unclimbed in full and visible from Poon Hill; west face climbed 1984; south-west ridge/buttress; south-east ridge; east face. Visible from northern Bihar in clear weather.
  Source: https://en.wikipedia.org/wiki/Dhaulagiri
- [S] Five sharp ridges. Base camp 4,700 m on the glacier below the north face. Climbers call one rock wall the "Eiger", after the Swiss north face, and the way over the glacier passes below it. In spring its lower part is under snow; autumn shows more bare rock, and the crevasses are open. An icefall follows. The saddle between Dhaulagiri and Tukuche is at about 5,600 m in this source; Camp 1 5,900 m; the NE ridge starts wide and rounded and sharpens; Camp 2 about 6,600 m; Camp 3 about 7,300 m where the NE and east ridges merge; a 500 to 600 m icefield traverse on the north face; a 45 degree couloir to the summit ridge; a rocky western foresummit that is mostly rock even in spring; the main summit at least 100 m beyond.
  Source: https://explorersweb.com/dhaulagiri-climbing-guide/
- [S] 1973 account (feet converted [C]): north-east col 19,300 ft (5,880 m); the north-east spur is wide enough to count as a face, steep in places, and only becomes a true crest above about 7,900 m; a 50 ft rock band at about 7,470 m with couloirs past it; upper ridge a narrow snow crest with gendarmes; the summit is a plain, flat place of sedimentary rock. The upper Mayangdi valley is flat, broad and deep with hanging glaciers about 4,000 ft (1,200 m) above each flank that shed ice avalanches. The Eiger is a steep rock buttress on the north flank; one dangerous icefall is bypassed across its slopes. South-east ridge: a rib of hard ice with 55 to 60 degree sides; an hourglass couloir of about 760 m at 50 to 65 degrees with a bergschrund at its base.
  Source: https://americanalpineclub.org/publications/aaj/dhaulagiri-1973/
- [U] Chhonbardan Glacier above base camp is climbed through a serac cascade about 700 m high (outfitter text, snippet).

Season: [S] spring: lower Eiger snow-covered; autumn: more rock, open crevasses (explorersweb). [U] The south face is a banded rock wall with snow on ledges and ice runnels in both seasons.

### 5.2 Geology and colour

- [S] The summit rock is limestone and dolomite laid down on an ocean floor, as on Everest. (Wikipedia) [S] Summit is a platform of sedimentary rock. (AAJ 1973)
- [U] The "Dhaulagiri Limestone" is a synonym of the Ordovician Nilgiri Limestone: thick-bedded, bluish-grey, impure limestone; a light-coloured carbonate band was once taken as its top (Fuchs 1967; search snippets of a lexicon entry and review papers, not opened).
- [S] Regional Tethyan column in the adjacent Kali Gandaki: Annapurna ("Yellow") Formation / Larjung series, calcareous schist and phyllite; Nilgiri Formation, grey micritic limestone grading up into pink dolomitic sandstone and calcareous shale; about 400 m of quartzite capping the Ordovician; Silurian-Devonian "Sombre Formation" of dolomite, black shale and limestone; north-verging folds are prominent.
  Source: https://virtualexplorer.com.au/article/2014/337/the-deepest-canyon-of-the-earth/tethyan.sedimentary.html
- [D] Render the upper 2,000 to 3,000 m as clearly bedded grey to blue-grey limestone with buff-yellow dolomitic bands and occasional dark shale bands, beds dipping north (basis S for lithology, U for dip and band positions); darker gneiss and marble only low on the south side (basis U).

### 5.3 Glaciers and ice

- [S] Mayangdi (Myagdi) Glacier on the north side with base camp; one dangerous icefall; hanging glaciers on both valley flanks. (AAJ 1973; explorersweb) [S] Commons has a category "Ice cliffs of the Dhaulagiri massif".
- [U] Chhonbardan Glacier lies between Dhaulagiri and Tukuche Peak and feeds north-east; the East Dhaulagiri icefall hangs above the Kali Gandaki near Kalopani/Larjung; the south face feeds small avalanche-cone glaciers. Lengths not found; use RGI.
- [U] ELA about 5,400 to 5,600 m by analogy with the Trishuli and eastern Nepal figures in 0.2.
- Wet/dry: [U] south side is fully monsoon-exposed; the north side around French Pass and Hidden Valley is in partial rain shadow (dry brown slopes, thin snow).

### 5.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| Poon Hill | [U] about 3,210 m; [S] coordinates | 38.0 km, bearing 330 degrees | [S] south face visible; overlooks Annapurna and Dhaulagiri ranges |
| Dhaulagiri base camp (north) | [S] 4,700 m; coordinates approximate [U] 28.735 N 83.50 E | about 4.3 km, bearing 186 degrees | north face, Eiger, icefall |
| French Pass | [U] about 5,360 m; coordinates approximate 28.775 N 83.535 E | about 9.6 km, bearing 204 degrees | [U] NE ridge and north face, Tukuche Peak |
| Jomsom | [S] about 2,700 m | 24.9 km, bearing 247 degrees | [S] Dhaulagiri and Nilgiri form the backdrop |
| Muktinath | [U] about 3,800 m | 39.1 km, bearing 250 degrees | Commons: views of Dhaulagiri and Tukuche with ice cliffs |
| Sarangkot (Pokhara) | [S] 1,600 m | 68.4 km, bearing 318 degrees | [S] panoramic view including Dhaulagiri |

### 5.5 Atmosphere and light

- [S] Wind: gusts of 80 mph in late April and a storm with gusts reported at 200 mph that pinned climbers for 60 hours; four feet of snow overnight in one storm. (AAJ 1973)
- [S] Moisture funnels up the Kali Gandaki valley, giving many snowy days in spring on nearby Manaslu; the same corridor separates Dhaulagiri and Annapurna. (explorersweb Manaslu guide)
- [C] From Poon Hill (looking north-north-west) the south and south-east faces are lit from the right at sunrise in both seasons; Commons "Dhaulagiri goldtop.JPG" and "Dhaulagiri morning.JPG" (public domain) are first-light references. The north face is shaded most of the day in autumn.

### 5.6 Imagery

- Sentinel-2: 44RQS. [C]
- NASA: ISS056-E-201411 (9 Sep 2018; Dhaulagiri I, Tukuche Peak, Dhaulagiri II to V); ISS026-E-21545 (3 Jan 2011; Annapurna I, Nilgiri, Kali Gandaki gorge, Dhaulagiri Himal). [S] (IDs from Commons metadata)
- Commons categories: https://commons.wikimedia.org/wiki/Category:Dhaulagiri ; https://commons.wikimedia.org/wiki/Category:Ice_cliffs_of_the_Dhaulagiri_massif ; https://commons.wikimedia.org/wiki/Category:Mountaineering_at_Dhaulagiri

May be used [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Poon Hill Panorama.jpg | 16572x2490 | CC BY 2.0 | Stefan |
| Histan Mandali 33200, Nepal - panoramio (18).jpg | 9518x6195 | CC BY 3.0 | JJ Jones |
| Dhaulagiri, face sud.JPG | 4724x3543 | CC0 | Royonx |
| Kaligandaki valley, mt.Dhaulagiri - panoramio.jpg | 4608x3456 | CC BY 3.0 | Aleksandr Pushkin (author field in Cyrillic) |
| ISS056-E-201411 - View of Nepal - ... - Dhaulagiri I - Tukuche Peak - ... (cropped).jpg | 5250x1543 | Public domain | NASA JSC |
| Dhaulagiri goldtop.JPG | 3264x2448 | Public domain | BlazedHawk |
| Dhaulagiri morning.JPG | 3264x2448 | Public domain | BlazedHawk |
| View of Dhaulagiri in Nepal.jpg | 3635x1969 | CC BY 4.0 | Simon Matzinger |
| Dhaulagri NE 2.jpg | 3072x2048 | CC BY 2.0 | Vyacheslav Argenberg |
| Dhaulagiri, Himalaya, Nepal.jpg | 3072x2048 | CC BY 4.0 | Vyacheslav Argenberg |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Dhaulagir Himal View Between Marpha Lete, Mustang.jpg | 16320x12240 | CC BY-SA 4.0 | Saddam19 |
| Morning panoramic view from Poonhill.jpg | 13799x5231 | CC BY-SA 4.0 | Solundir |
| Dhaulagiri (left) and Tukuche (right) as seen from Muktinath.jpg | 5184x3888 | CC BY-SA 4.0 | David Abercrombie |
| Mount Dhaulagiri.jpg | 6000x4000 | CC BY-SA 4.0 | Susan Paudel |
| Dhaulagiri peak.jpg | 6000x4000 | CC BY-SA 3.0 | Yash Bhattarai |
| MustangandDhaulagiri.jpg | 5854x3904 | CC BY-SA 4.0 | Photo Saurav |

### 5.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| 7,900 to 8,167 m | summit ridge | narrow | Snow crest with rock gendarmes; rocky western foresummit of bare bedded limestone; summit a flat rock platform | S |
| 7,300 to 7,900 m | N / NE | 40 to 50 deg | Icefield traverse, 45 degree snow couloirs between bedded rock ribs, 15 m rock band | S |
| 5,900 to 7,300 m | NE ridge | 30 to 50 deg | Broad rounded snow ridge sharpening upward, serac blocks, wind slab on the east side | S |
| about 5,600 to 5,900 m | NE col | < 10 deg | Wide flat glacier saddle between Dhaulagiri and Tukuche, crevassed | S |
| 4,700 to 5,600 m | N | 20 to 70 deg | Icefall beside the "Eiger" rock buttress (dark, near-vertical, snow-plastered base in spring, bare in autumn) | S |
| 4,000 to 8,000 m | S and W | > 55 deg, 4,000 m high | Grey to blue-grey bedded limestone wall with buff bands, snow on ledges, ice runnels, hanging ice patches, avalanche cones at foot | S height and lithology; U detail |
| 5,500 to 7,500 m | E / SE | 50 to 65 deg | Ice ribs with 55 to 60 degree flanks, hourglass couloir, hanging icefall toward the Kali Gandaki | S ribs; U icefall |
| < 5,000 m | Mayangdi valley | < 10 deg | Flat, broad glacier trough with rubble cover, hanging glaciers 1,200 m above both walls | S |
| N of French Pass | N | gentle | Dry brown scree and thin snow (rain shadow) | U |

Separate ice geometry needed: Mayangdi icefall by the Eiger; Chhonbardan serac cascade (about 700 m, U); hanging glaciers on both Mayangdi valley walls; East Dhaulagiri icefall; NE ridge seracs and cornices; SE ridge ice ribs and hourglass-couloir bergschrund; ice cliffs visible from Muktinath (see Commons category); south-face hanging ice and avalanche cones.

---

## 6. Manaslu (8,163 m)

### 6.1 Faces and ridges

- [S] In the Mansiri Himal, about 64 km east of Annapurna ([C] 72.6 km from the brief's coordinates, bearing 94 degrees). Long ridges with valley glaciers approaching from all directions; three sides fall in steps to terraces. Easiest route is a snow/ice climb on the north-east face; south-west face first climbed 1972; the south face is reported as the hardest side; east summit ("pinnacle") 7,894 m. A sharp corniced ridge separates the false summit from the true summit. Larkya La (5,106 m) to the north. Neighbours: Himalchuli 7,893 m, Ngadi Chuli 7,871 m.
  Source: https://en.wikipedia.org/wiki/Manaslu
- [S] Normal route: Samagaon 3,530 m; base camp 4,800 m (post-monsoon: rock with snow patches and rain pools); moraine, then a long glacier steepening to a col; Camp 1 5,500 m; between Camp 1 and Camp 2 (6,250 m) the hardest glacier ground: seracs, deep crevasses and steep steps of ice that need ladders and have become harder as the glacier shrinks; Camp 3 6,800 m on a small col with a pinnacle behind; then an oblique line across the NE face past seracs, the main avalanche zone, to the large shoulder; Camp 4 7,500 m on a flat shoulder; gentle slopes for about 600 m; a first flat "false summit"; about 150 m of sharper ridge; a foresummit with prayer flags; a final exposed section of about 20 m to the small true summit. In spring there is little snow at the top, rotten rock on the sunny south side and snow on the shady north side; in autumn more snow.
  Source: https://explorersweb.com/manaslu-a-climbers-guide/
- [U] "Naike Col" (about 5,600 m, between Manaslu and Naike Peak, site of Camp 1), "North Col" (about 7,100 m) and the true-summit ridge survey published by 8000ers.com and AAJ: names and numbers from snippets or memory only; the pages opened did not use those names. The true summit is said to be 3 to 6 m higher than the foresummits depending on snow.

Season: [S] as above (spring: rock showing at the summit; autumn: snowier, also the main climbing season, with heavy avalanche hazard after storms).

### 6.2 Geology and colour

- [U] The upper mountain is the Manaslu leucogranite, a large Miocene pluton built of stacked sills. Its relation to the Tethyan sediments is disputed: early work had it intruding up into Tethyan rocks with a contact aureole; Searle & Godin (2003) put it wholly within the Greater Himalayan Sequence below the detachment. No contact altitude was found. All from search snippets; the paper page returned 403.
- [S] Text colour evidence is limited to crumbling rock on the summit's south side (explorersweb).
- [D] Render pale grey-cream granite for exposed rock above about 6,000 m, with darker metasediment/gneiss screens (basis U). Confirm against "Manaslu (26,758 feet) (6344830076).jpg" and "Ngadi Chuli and Manaslu.jpg".

### 6.3 Glaciers and ice

- [S] Manaslu Glacier (north-east): descends from the peak to a heavily crevassed, avalanche-prone snout at about 4,110 m; average slope about 30 degrees; the snout now hangs about 600 m above Birendra Tal on a bedrock step sloping about 39 degrees. Birendra Tal: about 3,600 m, end-moraine dam, area 0.27 km2 (1973), 0.11 km2 (1988), about 0.25 km2 (2000), 0.24 km2 (19 April 2024); outlet a V-shaped channel 30 to 50 m wide and over 700 m long. An ice avalanche from the snout entered the lake in April 2024 and caused a flood.
  Source: https://www.icimod.org/cryosphere-water/insights-behind-the-unexpected-flooding-in-the-budhi-gandaki-river-gorkha-nepal/
- [S] Conflict: Wikipedia's Birendra Lake page gives the lake elevation as about 4,500 m; the ICIMOD figure of about 3,600 m is the one to use.
- [S] Thulagi Glacier (south-west): 22.3 km2 in 2019, retreated about 1,500 m since 1970, average slope 27 degrees; Thulagi Lake grew from 0.46 to 0.92 km2. Regional figures: 274 glaciers, 531.6 km2, 13.6% debris-covered, median elevation 5,800 m. Ponkar Glacier (north-west of the massif): 51.2 km2, 13.3 km2 debris-covered, terminus 3,651 m, 156 ice cliffs and 123 ponds in 2019.
  Source: https://www.frontiersin.org/articles/10.3389/feart.2021.767317
- [S] Avalanches destroyed Pung-gyen monastery in 1954 (i.e. the Punggen valley on the east side is avalanche-swept). Permanent snow line above 5,000 m; annual rainfall about 1,900 mm, mostly June to September. (Wikipedia)
- [U] Punggen (Pungen) Glacier drains the east face cirque between Manaslu and Ngadi Chuli; debris-covered tongue. No figures found.

### 6.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| Samagaon | [S] 3,530 m | 11.1 km, bearing 205 degrees | NE face, east pinnacle; Commons close-up from Samagaun |
| Lho | [U] about 3,180 m; coordinates approximate 28.575 N 84.70 E | about 13.8 km, bearing 258 degrees | [U] classic twin-horn view: main summit and east pinnacle |
| Birendra Tal | [S] about 3,600 m | 8.3 km, bearing 232 degrees | hanging glacier snout above the lake |
| Manaslu base camp | [S] 4,800 m; coordinates approximate | about 6.7 km, bearing 213 degrees | icefall between Camps 1 and 2 |
| Larkya La | [S] 5,106 m | 13.4 km, bearing 162 degrees | north side |

### 6.5 Atmosphere and light

- [S] Spring brings heavy snowfall as moisture funnels up the Kali Gandaki; post-monsoon avalanches after storms are the main hazard. (explorersweb) [S] Rainfall about 1,900 mm, mostly monsoon. (Wikipedia)
- [C] The NE face and east pinnacle seen from Lho and Samagaon take first light (sunrise azimuth 73 degrees in May, 104 degrees in late October) and are in shade by mid-afternoon; a Commons file "Shadow of Mt.Manaslu.jpg" shows the summit shadow at dawn.

### 6.6 Imagery

- Sentinel-2: 45RTM. [C]
- NASA: ISS064-E-12602 (15 Dec 2020). [S] (ID from Commons metadata)
- Commons categories: https://commons.wikimedia.org/wiki/Category:Manaslu ; https://commons.wikimedia.org/wiki/Category:Mountaineering_at_Manaslu ; https://commons.wikimedia.org/wiki/Category:Birendra_Lake

May be used [S] (only three found; this is the thinnest permissive set of the eight):

| File | Size | Licence | Author |
|---|---|---|---|
| Ngadi Chuli and Manaslu.jpg | 5712x4284 | CC BY 2.0 | National Snow and Ice Data Center |
| Manaslu (26,758 feet) (6344830076).jpg | 5616x3395 | CC BY 2.0 | David Wilkinson |
| ISS064-E-12602 - View of Nepal.jpg | 5568x3712 | Public domain | NASA JSC |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Birendra lake and Mt. Manaslu.jpg | 13537x5995 | CC BY-SA 4.0 | Sangyam adventurer |
| Manaslu range.jpg | 9000x6008 | CC BY-SA 4.0 | Samdesherpa |
| Mount Manaslu (8,163 m) close-up view from Samagaun, Gorkha, Nepal.jpg | 8479x5653 | CC BY-SA 4.0 | Sunuwargr |
| Camp 3 of Mt. Manslu.jpg | 6439x4293 | CC BY-SA 4.0 | AngeliSherpa |
| Summit of Mt. Mansalu.jpg | 5708x3805 | CC BY-SA 4.0 | AngeliSherpa |
| Shadow of Mt.Manaslu.jpg | 5395x3597 | CC BY-SA 4.0 | AngeliSherpa |
| Mt. Manaslu range.jpg | 6000x4000 | CC BY-SA 4.0 | Lokendrabadu |

### 6.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| 8,100 to 8,163 m | summit ridge | knife-edge | Series of small snow foresummits, 150 m sharp crest, final 20 m exposed tip; corniced; rotten pale rock exposed on the south side in spring, snow on the north side | S |
| 7,500 to 8,100 m | NE | < 25 deg | Wide gentle snow slopes of the summit plateau/shoulder, wind-packed | S |
| 6,800 to 7,500 m | NE | 30 to 45 deg | Open avalanche slopes with scattered serac bands, oblique crevasses | S |
| about 7,000 to 7,894 m | E | > 60 deg | East pinnacle: a separate sharp rock-and-ice horn standing off the plateau edge | S height; U detail |
| 5,500 to 6,250 m | NE | 30 to 60 deg | Icefall: steep ice steps, deep crevasses, leaning seracs | S |
| 4,800 to 5,500 m | NE | 15 to 30 deg | Long glacier ramp to a col, moraine below; base camp on rock with snow patches | S |
| 4,110 to 4,800 m | NE | about 30 deg | Manaslu Glacier lower tongue: heavily crevassed, ending as a hanging front | S |
| 3,600 to 4,110 m | NE | about 39 deg | Bare ice-polished bedrock step, 600 m high, with avalanche debris streaks | S |
| 3,600 m | valley | flat | Birendra Tal, 0.22 to 0.25 km2, milky turquoise-grey, end-moraine dam with a 30 to 50 m wide V notch | S (colour U) |
| 4,000 to 7,500 m | S / SW | > 50 deg | Steep rock and ice walls above Thulagi Glacier and lake; pale granite | S glacier; U rock |

Separate ice geometry needed: Camp 1 to Camp 2 icefall; hanging snout of Manaslu Glacier above Birendra Tal; serac bands on the NE face; summit-ridge cornices; ice on the east pinnacle; Punggen glacier headwall seracs (U); Thulagi calving front; pond ice cliffs on debris-covered tongues.

---

## 7. Annapurna I (8,091 m)

### 7.1 Faces and ridges

- [S] Summits: Main 8,091 m; Central 8,051 m; East about 8,047 m. South face about 3,000 m high. First ascent by the north face; the north-east face is given as the easiest standard route.
  Source: https://en.wikipedia.org/wiki/Annapurna
- [S] South Face (1970 route; feet converted [C]): base camp 4,300 m, about three miles from the foot of the face, reached up the Annapurna Glacier from the Sanctuary. A rognon (rock island) at 4,900 m; a col at 6,100 m; the Ice Ridge from 6,100 to 6,600 m, very narrow with cornices on one side and rock on the other; the Ice Wall from about 6,800 m, steepening from 45 degrees to vertical; a bergschrund at 6,930 m at the foot of the Rock Band; the Rock Band from 6,930 to 7,540 m at about 50 degrees; the Flat Iron rock feature near 7,300 m; a snowfield about 7,600 m; an ice plateau, a snow ridge, then a 240 m cliff of mixed ice and rock to the top. Average slope 55 degrees from the col to the top of the Rock Band.
  Source: https://en.wikipedia.org/wiki/1970_British_Annapurna_South_Face_expedition
- [S] North face (1950 route): base camp 4,400 m by the North Annapurna Glacier; Camp I about 5,100 m on the glacier; Camp II 5,900 m on a plateau; an avalanche corridor crossed to Camp III among seracs at 6,600 m; Camp IV at 7,200 m below the Sickle, "a curving cliff of ice"; a gully through the Sickle to snowfields; Camp V 7,500 m; a final couloir to the summit. The face is relatively low-angled with no rock climbing, but extremely avalanche-prone. The north-west spur is steep rock and ice. The "Great Barrier" is a wall of mountains looping north of Annapurna past Tilicho lake; the Nilgiris form the ridge to the west above the Miristi Khola gorge.
  Source: https://en.wikipedia.org/wiki/1950_French_Annapurna_expedition
- [S] Dutch Rib (1977): a steep, characteristic rib, knife-edged in places, rising from the glacier plateau above Camp 2 (5,800 m) to the serac field left of the Sickle; top of the rib about 6,400 to 6,500 m; gentler slopes above. The Sickle area is extremely dangerous for avalanches.
  Source: https://himalayan-database.climbing-history.org/expedition/ANN177301/1977
- [S] 1978 account: base camp about 4,420 m on flat moraine beside the North Annapurna Glacier; the 1950 line runs directly below the Sickle glacier and its falling ice; the Dutch Rib is a narrow ice-and-rock rib, very steep at its foot; an avalanche about two miles wide fell from a 7,000 m peak onto the glacier; above 7,300 m the ice gives way to snow; rock bands under the summit are low-angled sandstone; the summit ridge is narrow and windy with three or four bumps.
  Source: https://www.himalayanclub.org/hj/38/8/women-on-annapurna/
- [S] Current normal route: base camp 4,000 m on grass or pebbles; Camp 1 5,000 m; a large crevassed snow plateau to Camp 2 5,700 m; the crux from 5,700 to 6,600 m passes under overhanging seracs along the Sickle, across a bergschrund, then up ramps of 45 to 55 degrees with short steps of about 70 degrees; Camp 4 7,000 m; upper slopes 40 to 45 degrees; a col between the main and eastern summits.
  Source: https://explorersweb.com/annapurna-a-climbers-guide/
- [U] North-west face and east ridge (the long ridge over Roc Noir, Glacier Dome): not covered by any page opened.

Season: [S] post-monsoon the Dutch Rib carried 2 to 5 ft of loose powder. [U] The South Face Rock Band is bare in both seasons; the lower ice ridge and upper snowfields are whiter post-monsoon.

### 7.2 Geology and colour

- [S] The massif is a stack of Paleozoic sedimentary and metasedimentary rock several kilometres thick dipping steeply north; the summit is formed by the Nilgiri Formation, whose upper layers include Ordovician limestone; the Tethyan sequence is about 11 km thick. (Wikipedia, Annapurna)
- [S] Formation colours from the Kali Gandaki section: Annapurna "Yellow" Formation (calcareous schist and phyllite); Nilgiri Formation grey micritic limestone grading up to pink dolomitic sandstone; black schist of the Sanctuary Formation low down; about 400 m of quartzite above. (virtualexplorer URL in 5.2)
- [S] Rock bands just below the summit on the north side are low-angled sandstone. (HJ 38/8)
- [D] Render: north-dipping grey limestone and yellow-buff calc-schist bands on the upper mountain; the South Face Rock Band as a steep banded yellow-brown to grey wall cut across bedding (basis S for units, U for exact hue); black schist and darker gneiss in the lower Sanctuary walls (basis S unit, U position).

### 7.3 Glaciers and ice

- [S] South: the Annapurna Glacier (South Annapurna Glacier) fills the Sanctuary below the South Face; the Sanctuary is an oval glacial basin above 4,000 m, 40 km north of Pokhara, entered only by the Modi Khola gorge between Hiunchuli and Machapuchare.
  Sources: 1970 expedition page above; https://en.wikipedia.org/wiki/Annapurna_Sanctuary (API extract)
- [S] North: North Annapurna Glacier, with base camp on its moraine, swept by avalanches from the face and neighbouring peaks. (HJ 38/8; 1950 page)
- [U] Lengths, debris extent and ELA for these two glaciers were not found; the Lovell et al. Annapurna Conservation Area glacier study (Remote Sensing 2019) was not opened. Use RGI. Expect ELA near 5,400 to 5,500 m (Trishuli figure in 0.2).
- Wet/dry: [U] the Sanctuary side is among the wettest places in Nepal; north of the Great Barrier (Tilicho, Manang, Mustang) is dry.

### 7.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| Annapurna (South) Base Camp, Sanctuary | [S] above 4,000 m ([U] 4,130 m) | 9.3 km, bearing 323 degrees | South Face full height; Commons ABC panoramas |
| 1970 South Face base camp | [S] 4,300 m | not computed | about three miles from the face |
| North base camp | [S] 4,000 to 4,400 m; coordinates approximate [U] 28.66 N 83.80 E | about 7.4 km, bearing 164 degrees | north face, Sickle, Dutch Rib |
| Poon Hill | [U] about 3,210 m | 25.3 km, bearing 30 degrees | [S] Annapurna, Annapurna South, Machapuchare visible |
| Tilicho Lake | [S] 4,919 m | 11.1 km, bearing 197 degrees | Great Barrier wall; Commons "View on Annapurna I, Tilicho and Nilgiri" |
| Sarangkot | [S] 1,600 m | 41.9 km, bearing 340 degrees | [S] panoramic Himalayan views |

### 7.5 Atmosphere and light

- [S] Monsoon typically ends mid-September but a major storm can hit late September; cloud often swirls around the upper mountain and the south face; storms dropping about a foot of snow per hour at Camp 2. (HJ 38/8)
- [C] The South Face takes sun all day; from the Sanctuary base camp (looking north-west) sunrise light arrives from behind the right shoulder in spring and strikes the face obliquely. The north face is in shade most of the day in late October (sun never north of east-west).

### 7.6 Imagery

- Sentinel-2: 44RQS. [C]
- NASA: ISS056-E-201410 (9 Sep 2018; Annapurna I, Gangapurna, Tilicho Peak, Nilgiri, Kali Gandaki, Dhaulagiri); ISS026-E-21545 (3 Jan 2011). [S] (IDs from Commons metadata)
- Commons categories: https://commons.wikimedia.org/wiki/Category:Annapurna_I ; https://commons.wikimedia.org/wiki/Category:1970_Annapurna_south_face_expedition ; https://commons.wikimedia.org/wiki/Category:1950_French_Annapurna_expedition

May be used [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Annapurna Base Camp PANO 20180327 074437.jpg | 6652x3168 | CC0 | Ermakae |
| Base of Mount Annapurna. 2017-01-17 (Unsplash).jpg | 6000x4000 | CC0 | Aaron Benson |
| Annapurna Base Camp, Ghandruk, Nepal.jpg | 5184x3456 | CC0 | Rosan Harmens |
| View on Annapurna I, Tilicho and Nilgiri (16038918236).jpg | 5472x3648 | CC BY 2.0 | Jean-Marie Hullot |
| Mt.Annapurna, Miristi Khola valley - panoramio.jpg | 4608x3456 | CC BY 3.0 | Aleksandr Pushkin (author field in Cyrillic) |
| ISS056-E-201410 - View of Nepal - Annapurna I - Gangapurna - Tilicho Peak - Nilgiri Himal ... (cropped).jpg | 5186x2002 | Public domain | NASA JSC |
| ANNAPURNA DESDE CAMPAMENTO BASE - panoramio.jpg | 4288x2848 | CC BY 3.0 | Manuel Velazquez |
| Annapurna I, south face.jpg | 2048x1536 | Public domain | KarimRi |
| Ghandruk 33700, Nepal - panoramio (7).jpg | 8149x5456 | CC BY 3.0 | JJ Jones |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Annapurna Sanctuary Panorama May 2013.jpg | 16274x4341 | CC BY-SA 3.0 | Mike Pinkowish |
| Annapurna Massif-IMG 5221-Pano.jpg | 14134x5032 | CC BY-SA 4.0 | Bijay Chaurasia |
| Annapurna 1 from NE-E.jpg | 6000x4000 | CC BY-SA 4.0 | Theprotrekker |
| Mt. Annapurna Sunrise.jpg | 6048x4024 | CC BY-SA 4.0 | Shedeur |
| Annapurna Base Camp View.jpg | 6000x4000 | CC BY-SA 4.0 | MarijaGrujovska |
| Morning panoramic view from Poonhill.jpg | 13799x5231 | CC BY-SA 4.0 | Solundir |

### 7.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| 7,850 to 8,091 m | S | > 60 deg | 240 m cliff of mixed ice and banded rock; narrow corniced summit ridge with three or four bumps linking Main, Central, East | S |
| 7,540 to 7,850 m | S | 30 to 45 deg | Snowfield, ice plateau and snow ridge | S |
| 6,930 to 7,540 m | S | about 50 deg | Rock Band: banded yellow-brown / grey sedimentary rock, snow on ledges, Flat Iron prow near 7,300 m | S (hue U) |
| 6,600 to 6,930 m | S | 45 to 90 deg | Ice Wall with bergschrund at its top edge | S |
| 6,100 to 6,600 m | S | knife-edge | Ice Ridge: thin fluted arete, cornices one side, rock the other | S |
| 4,300 to 6,100 m | S | 30 to 50 deg | Glacier slopes, rognon rock island at 4,900 m, avalanche cones | S |
| 7,200 to 8,091 m | N | 40 to 45 deg | Open snowfields, low-angled sandstone bands near the top, final couloir | S |
| 6,600 to 7,300 m | N | cliff | The Sickle: curved ice cliff (serac wall) across the face with a gully through it; debris fan below | S |
| 5,800 to 6,500 m | N | 45 to 70 deg | Dutch Rib: narrow ice-and-rock rib, knife-edged, avalanche gullies on both sides | S |
| 5,000 to 5,800 m | N | < 20 deg | Crevassed snow plateau, constantly dusted by avalanche powder | S |
| 4,000 to 5,000 m | N valley | < 15 deg | North Annapurna Glacier tongue with moraine, rock slabs on its left bank, grass at base camp | S |
| 3,700 to 4,300 m | Sanctuary floor | < 10 deg | Debris-covered South Annapurna Glacier in a deep trench between sharp lateral moraines; grass and boulder flats outside | U |

Separate ice geometry needed: the Sickle ice cliff; serac field left of the Sickle; Dutch Rib ice crest; avalanche corridor debris; South Face Ice Ridge, Ice Wall and its bergschrund; summit cornices; north-west spur ice; hanging glaciers on the Great Barrier and on the Sanctuary walls; lateral-moraine trench of the South Annapurna Glacier.

---

## 8. Shishapangma (8,027 m)

### 8.1 Faces and ridges

- [S] Entirely in Tibet (Nyalam County), about 5 km from the Nepal border; highest peak of the Jugal Himal. Relief is less dramatic than other 8,000 m peaks because it stands on the dry north side of the crest. Main summit 8,027 m; central summit 8,008 m, about two hours of ridge away; west peak 7,966 m. South-west face: about 2,200 m of ascent at about 50 degrees, with couloirs and buttresses (right-hand couloir 1982, central buttress 1989, others). Normal route traverses the north-west face and the north-east ridge and face; vehicles reach base camp at 5,000 m.
  Source: https://en.wikipedia.org/wiki/Shishapangma
- [S] Massif about 10 km by 12 km above a grassy plain. Summit ridge about 2 km long with west, central and east (main) summits; the central summit is a corniced sharp point with no room to stand; the main summit ridge is about 1,400 m long, heavily corniced and drops steeply south. North-east ridge sharp and exposed with mixed pitches, a gendarme and rock bands. South-east ridge about 8 km long over Pungpa Ri (7,445 m). West ridge to Langtang Ri (7,239 m) and Porong Ri (7,292 m). Molamenqing / Phola Gangchen (7,716 m) about 2 km east; Yebokangal Ri (twin peaks, 7,365 m) about 2.5 km north-east. A northern couloir below the north face is a choke point for falling ice and rock.
  Source: https://himalayanclub.org/hj/63/14/shishapangma/
- [S] Normal route: roadside (Chinese) base camp 4,900 to 5,000 m on barren windy plains; advanced base camp 5,600 to 5,760 m on the lateral moraine, about 18 km away; penitentes ("Los Penitentes") at about 5,900 m at the foot of the glacier; Camp 1 6,300 to 6,350 m on a crevassed snowfield; Camp 2 6,800 m on a nearly flat snowfield; a rock band about 250 m high, usually with a snow ramp, just below Camp 3 (7,200 to 7,400 m, a wind-swept ice terrace on the NE ridge); then a long knife-edge between the central and main summits, or a traverse left below many seracs across the north face to a small col beside the main summit.
  Sources: https://explorersweb.com/shishapangma-a-climbers-guide/ ; HJ 63/14 above
- [S] 1983 account: base camp 5,000 m on a broad flat alluvial plain by a river, no foothills between it and the mountain; grass and gravel slopes; Camp at 5,300 m near the glacier terminus; advance base 5,700 m after moraine on the glacier's west side; a "benign" icefall; a heavily crevassed 25 to 30 degree slope to a broad plateau at 6,250 m that acts as a wind tunnel; a 30 to 40 degree headwall; an ice-and-snow corridor to 6,900 m; an upper headwall of 40 to 45 degrees to 7,300 m; final slopes 40 to 50 degrees in deep snow.
  Source: https://americanalpineclub.org/publications/aaj/shisha-pangma-first-american-ascent/
- [C] Shishapangma is 91 km from Cho Oyu on bearing 289 degrees.

Season: [U] the north side is dry: thin snow and much bare ice, scree and penitentes in both seasons, more so in autumn after monsoon melt and winter wind; the south-west face holds more snow and ice.

### 8.2 Geology and colour

- [U] The Shisha Pangma leucogranite pluton lies immediately below the Shisha Pangma Detachment, a low-angle north-dipping strand of the STD that places Paleozoic black slates over sillimanite-grade pelites and calc-silicates; the granite has a foliated biotite-rich phase and a later tourmaline-muscovite phase, about 17.3 Ma (Searle et al. 1997, J. Geology 105). Search snippet only; the abstract page returned 403.
- [S] Text sources opened describe the rock only as "mixed" with ice and mention a 250 m rock band and a pointed rock foresummit; no colour is given.
- [D] Render: pale leucogranite in the south-west face and lower south side (basis U); dark slate/phyllite and tan weathered sediment in the upper north side and summit ridge rock bands, north-dipping (basis U); ochre-brown moraine and gravel plains to the north (basis S for the plain, U for hue).

### 8.3 Glaciers and ice

- [S] North: Shishapangma Glacier with large ice pinnacles, hanging seracs, icefalls and an avalanche-prone central tributary below Porong Ri; Yebokangal (Yebakongal, "Yabukangala") Glacier east of Yebokangal Ri, crossed at its foot on the normal approach. South: Nyanang Phu Glacier and valley, reached from Nyalam.
  Sources: HJ 63/14 ; AAJ 1983 (URLs above)
- [S] Commons ISS crop titles name: Yebokangal Glacier, Fuqu Glacier, Langtang Glacier, Gangxi Co and Langjang lakes.
- [U] Dasuopu Glacier on the northern flank was ice-cored at about 7,000 to 7,200 m; a branch retreated about 4 m per year 1968 to 1997 (snippets).
- [S] Snowline on the Tibetan side of this part of the range is higher than on the Nepal side, with values reaching above 6,000 m (Trishuli study in 0.2). [S] Lake Pelku (Paiku), 4,591 m, 27 km long, lies to the north and collects glacier melt.
  Sources: 0.2 ; https://en.wikipedia.org/wiki/Lake_Pelku (API extract) ; NASA EO ISS053-E-357550 page in 1.6
- [D] North side: clean white glaciers with penitente and ice-pinnacle fields between about 5,500 and 6,000 m, little debris, small proglacial lakes; south side: steeper, wetter, with debris-covered Nyanang Phu tongue (basis S for pinnacles, U for the rest).

### 8.4 Viewpoints

| Viewpoint | Altitude | Distance / bearing to summit [C] | Notes |
|---|---|---|---|
| North (Chinese) base camp | [S] 4,900 to 5,000 m; coordinates approximate [U] 28.52 N 85.72 E | about 19.6 km, bearing 163 degrees | [S] north/north-west face visible; no foothills in between |
| North advanced base camp | [S] 5,600 to 5,760 m; coordinates approximate [U] 28.43 N 85.74 E | about 9.5 km, bearing 156 degrees | ice pinnacles in the foreground |
| Kyanjin Ri (Langtang) | [U] about 4,770 m; coordinates approximate 28.222 N 85.567 E | about 25 km, bearing 55 degrees | [U] summit is largely hidden behind the Langtang border peaks; verify line of sight with the DEM |
| Nyalam | [S] 3,750 m | 29.2 km, bearing 318 degrees | approach to the south side |
| Tingri | [U] about 4,300 m | 85.1 km, bearing 253 degrees | [S] Shishapangma is visible from the Tingri to Kathmandu road on a clear day |
| Lake Pelku | [S] 4,591 m | 65.6 km, bearing 163 degrees | [U] classic lake-and-range view |

### 8.5 Atmosphere and light

- [S] Jet-stream winds that persist for days; the mountain has local weather of its own; base camp plains often very windy; in 1983 a week of superb clear weather in mid-September followed by ten cold, windy, overcast days. (HJ 63/14; explorersweb; AAJ)
- [S] View from the summit: Tibetan plateau north; Jugal and Langtang Himal south; Everest, Lhotse, Cho Oyu, Makalu east. (HJ 63/14)
- [U] Tibetan-side air is drier and clearer, with deep blue sky, hard shadows, less afternoon cumulus and frequent lenticular/banner clouds.
- [C] The north-west face seen from base camp takes afternoon and sunset light in spring (sunset azimuth 287 degrees); in late October the sun stays south, so the north side is back-lit and shadowed most of the day, with rim light on the summit ridge.

### 8.6 Imagery

- Sentinel-2: 45RUM. [C]
- NASA: ISS075-E-277453 and ISS075-E-277615 (8256x5504 originals; crops name Shishapangma, Phola Gangchen, Pungpa Ri, Nyanang Ri, Langtang Glacier); ISS061-E-148217, -148219, -148226 (28 Jan 2020); ISS022-E-7191 (6 Dec 2009; Yebokangal Glacier, central and west summits); ISS022-E-24367, -24368 (12 Jan 2010); ISS048-E-13044 (25 Jun 2016). [S] (IDs from Commons metadata) ISS075-E-267074 alpenglow over the Nepal-China border, 13 Nov 2026: https://science.nasa.gov/earth/earth-observatory/alpenglow-bathes-himalayas-in-gold/ [S].
- Commons categories: https://commons.wikimedia.org/wiki/Category:Shishapangma ; https://commons.wikimedia.org/wiki/Category:Mountaineering_at_Shishapangma

May be used [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| ISS075-E-277453 - View of India.jpg | 8256x5504 | Public domain | NASA JSC |
| ISS075-E-277615 - View of China and Nepal - Shishapangma - Phola Gangchen ... (cropped).jpg | 4613x3612 | Public domain | NASA JSC |
| ISS022-E-7191 - View of China - Yebokangal Glacier - Shishapangma Central and West ... (cropped).jpg | 2439x2365 | Public domain | NASA JSC |
| ISS061-E-148226 - View of Earth.jpg | 5568x3712 | Public domain | NASA JSC |
| SHISHA PANGMA - panoramio.jpg | 4288x2848 | CC BY 3.0 | Manuel Velazquez |
| SHISHA PANGMA DESDE LA CARRETERA HACIA NEPAL - panoramio.jpg | 4288x2848 | CC BY 3.0 | Manuel Velazquez |
| Shishapangma7.jpg | 3888x2592 | CC BY 2.0 | Vijay Duvvuri |
| Labuche Kang and Shishapangma from Cho Oyu.jpg | 2592x1944 | CC BY 2.0 | Dirk Groeger |
| 8,013m Shishapangma Tibet China ... - panoramio.jpg | 2400x1800 | CC BY 3.0 | Hiroki Ogawa |

Reference only [S]:

| File | Size | Licence | Author |
|---|---|---|---|
| Shishapangma in clouds.jpg | 4365x1764 | CC BY-SA 4.0 | Bernard Gagnon |
| ShishapangmaandGangBenchen.jpg | 3072x2048 | CC BY-SA 3.0 | GerthMichael |
| Himalayas (42253272705).jpg | 4608x2590 | CC BY-SA 2.0 | Sarunas Burdulis |
| Climbing on Mt Xixabangma.jpg | 2604x3903 | CC BY-SA 4.0 | Bamberini8 |
| Shisha longue vue.jpg | 3264x2203 | CC BY-SA 4.0 | Groupe militaire de haute montagne |
| Shisha grimpe.jpg | 2520x3528 | CC BY-SA 4.0 | Groupe militaire de haute montagne |

### 8.7 Art direction sheet [D]

| Altitude band | Aspect | Slope | Render | Basis |
|---|---|---|---|---|
| 7,950 to 8,027 m | summit ridge | knife-edge | 1.4 to 2 km corniced snow crest: west peak 7,966 m, central 8,008 m (sharp corniced point), main 8,027 m; sheer drop to the south | S |
| 7,300 to 8,000 m | N / NW | 40 to 50 deg | Snow and ice face with many seracs, deep wind-affected snow, small col by the main summit | S |
| 7,000 to 7,300 m | N | 45 to 60 deg | Rock band about 250 m high with a snow ramp through it; dark rock | S (colour U) |
| 6,250 to 6,900 m | N | < 15 deg, headwalls 30 to 45 | Broad snow plateau and corridor between the main peak and Yebokangal Ri, wind-scoured, crevassed | S |
| 5,900 to 6,250 m | N | 25 to 30 deg | Heavily crevassed glacier slope, small icefall | S |
| 5,500 to 5,950 m | N valley | < 10 deg | Penitentes and ice pinnacles on clean white ice, lateral moraine walkway on the west side | S |
| 4,900 to 5,500 m | N | < 5 deg | Barren ochre-brown gravel plain and grass, braided river, no foothills; small proglacial lakes | S (hue U) |
| 5,800 to 8,000 m | SW | about 50 deg, 2,200 m | Couloirs and buttresses: pale granite ribs with ice gullies and snow slopes | S geometry; U rock |
| < 5,500 m | S (Nyanang Phu) | < 10 deg | Debris-covered tongue, moraine, wetter alpine valley | U |

Separate ice geometry needed: penitente / ice-pinnacle fields on the Shishapangma and Yebokangal glaciers (instanced, heights not sourced); north-face serac maze; summit-ridge cornices (double cornices likely); hanging seracs and icefalls on the Shishapangma Glacier; the lower "benign" icefall; south-west face couloir ice and bergschrund; Dasuopu high glacier saddle (U); proglacial lake ice.

---

## 9. Gaps and weak points (read before building)

1. **No image was viewed.** All colour work marked [U] needs a human or a vision pass over the listed files.
2. **Glacier lengths, debris limits and per-glacier ELAs** are sourced only for Zemu (26 km), Ngozumpa (36 km), Imja Tsho, Manaslu Glacier snout, Thulagi and Ponkar. Yalung, Kangchenjunga, Talung, Lhotse, Lhotse Shar, Barun, Chago, Gyabrag, Palung, Mayangdi, Chhonbardan, Punggen, both Annapurna glaciers, Yebokangal and Nyanang Phu need RGI 7.0 attributes.
3. **Geology is weak for Cho Oyu (nothing sourced), Manaslu and Shishapangma (snippets only), and the Lhotse-specific position of the Yellow Band.** Paywalled or blocked: Searle et al. 2003 (Everest massif), Searle & Godin 2003 (Manaslu), Searle et al. 1997 (Shishapangma).
4. **Face-by-face height and mean slope** are sourced for: Kangchenjunga SW (3,000 m), Lhotse W (1,125 m, 40 to 50 degrees) and S (3,000 m), Makalu W (3,163 m, by section), Dhaulagiri S and W (over 4,000 m), Annapurna S (3,000 m, 55 degrees in the middle), Shishapangma SW (2,200 m, 50 degrees). Everything else must come from the DEM.
5. **Viewpoint coordinates marked "approximate"** (Pangpema, Oktang, Chukhung Ri, Makalu camps, Shershong, Dhaulagiri base camp, French Pass, Lho, Manaslu and Annapurna north base camps, Shishapangma camps, Kyanjin Ri) are from memory; distances from them are good to perhaps 1 to 2 km. No line-of-sight test was run.
6. **Named features not confirmed on an opened page:** Manaslu "Naike Col" and "North Col" altitudes; Kangchenjunga north col and three-terrace description; Makalu La at 7,400 m (one source implies about 7,250 m); Chhonbardan serac cascade height; Dasuopu details.
7. **Conflicts found:** Nangpa La 5,716 m vs 5,806 m (two Wikipedia pages); Birendra Tal 3,600 m (ICIMOD) vs 4,500 m (Wikipedia); Makalu 8,485 m (Wikipedia) vs 8,463 m (older sources); Shishapangma central summit 8,008 m vs 8,013 m; Dhaulagiri NE col 5,600 m vs 5,880 m; debris-covered glacier area loss 22% vs 14% within the same Racoviteanu paper page.
8. **Licences not confirmed on a primary page:** Sentinel attribution wording, Landsat public-domain statement and path/rows, RGI 7.0 licence, HMA DEM use terms, Scherler debris dataset, ICIMOD inventories, Shugar lakes. Commons licences were read from API metadata only.
9. **Atmosphere:** cloud-base altitude and afternoon build-up timing have one historical data point (cloud sea about 6,100 m, Kangchenjunga, late May 1955) and qualitative climbing accounts; no quantitative climatology was found. Plume behaviour is well sourced for winter only.
10. **Manaslu** has only three permissively licensed high-resolution files on Commons; consider commissioning or licensing imagery.
