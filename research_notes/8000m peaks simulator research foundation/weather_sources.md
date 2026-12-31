# Free live and historical weather data for the fourteen 8000 m peaks, and how it compares with professional expedition forecasting

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The page addresses stay. Quotations from Wikipedia and other open sources stay.

> **Verification note (read first).** Research date: 29 Dec 2026. Every direct page fetch in this environment failed (hosts not in the session's network allowlist: www.ecmwf.int, open-meteo.com, essd.copernicus.org, pmc.ncbi.nlm.nih.gov, www.alanarnette.com). All findings below therefore come from **search-engine result summaries of the cited pages, not from reading the full pages**. Numbers that matter for licensing or engineering (rate limits, licence wording, level lists, retention) should be re-checked on the primary page before being built into the product. Where sources conflicted, or where a fact could only be recalled and not sourced, it is listed under Gaps rather than as a finding.

---

## 1. Live forecast models and aggregator APIs (what is free, at what resolution, and which give 300-400 hPa wind/temperature)

### Takeaway
ECMWF open data (IFS + AIFS, 0.25°, CC-BY-4.0, commercial use allowed) and NOAA GFS (0.25°, four runs/day to 384 h) are the two free raw sources that carry wind and temperature at 400/300/250 hPa, the levels that bracket 7000-8850 m. Open-Meteo is the easiest free aggregator and exposes pressure-level variables, but its free API is non-commercial only with stated caps of 10,000 calls/day, 5,000/hour, 600/minute; Windy and Meteoblue free tiers are not usable for a production tool.

### Cited Findings

**ECMWF open data (IFS and AIFS)**
- The open IFS and AIFS subset is free of charge; use is governed by CC-BY-4.0 plus the ECMWF Terms of Use; redistribution and commercial use are allowed with attribution. — [ECMWF open data](https://ecmwf.int/en/forecasts/datasets/open-data); [ECMWF AIFS machine learning data](https://www.ecmwf.int/en/forecasts/datasets/aifs-machine-learning-data)
- IFS and AIFS open data are disseminated on a regular 0.25° x 0.25° grid. — [ECMWF open data](https://ecmwf.int/en/forecasts/datasets/open-data); [AIFS Single, Set IX](https://www.ecmwf.int/node/29159)
- ECMWF documentation pages state a finer 0.1° IFS open-data tier published alongside the 0.25° data (IFS streams only; AIFS remains 0.25°), arriving about two hours after the 0.25° data, with a change date of 20 October 2026. Not confirmed as live. — [ECMWF Confluence](https://confluence.ecmwf.int/x/LHX2Kw); [ECMWF open data](https://ecmwf.int/en/forecasts/datasets/open-data)
- Open-data pressure levels listed: 1000, 925, 850, 700, 600, 500, 400, 300, 250, 200, 150, 100, 50 hPa. One ECMWF page says a 10 hPa level was added after IFS Cycle 50r1 (13 May 2026). — [ECMWF open data](https://ecmwf.int/en/forecasts/datasets/open-data); [ECMWF Confluence](https://confluence.ecmwf.int/x/19v9Kw)
- IFS and AIFS both run four cycles per day (00, 06, 12, 18 UTC). AIFS Single and AIFS ENS products are listed at 6-hourly steps to 360 h in GRIB2. — [AIFS Single, Set IX](https://ecmwf.int/en/forecasts/datasets/set-ix); [ECMWF node 29159](https://www.ecmwf.int/node/29159)
- The deterministic AIFS has been operational since 25 February 2025; it was upgraded from AIFS Single v1.1 to v2 on 12 May 2026, and the ensemble to AIFS ENS v2 the same day. — [ECMWF AIFS machine learning data](https://www.ecmwf.int/en/forecasts/datasets/aifs-machine-learning-data)
- Open-data retention on the ECMWF portal is short: one page says the most recent 12 forecast runs (about 2-3 days), another says about 4 days. — [ECMWF open data](https://ecmwf.int/en/forecasts/datasets/open-data); conflicting figure on [ECMWF Confluence](https://confluence.ecmwf.int/x/K6b9Kw)
- ECMWF previously announced "a much larger open dataset" release. — [ECMWF news](https://www.ecmwf.int/node/28999)

**NOAA GFS / GEFS**
- NOMADS lists a 0.25° GFS product in GRIB2 with cycles at 00, 06, 12, 18 UTC; 0.25° data are 3-hourly to 384 h, with a 1-hourly variant to 120 h; 0.5° is also 3-hourly to 384 h. — [NCEP GFS products on NOMADS](https://www.nco.ncep.noaa.gov/pmb/products/gfs/nomads/); [NOMADS](https://nomads.ncep.noaa.gov)
- GFS 0.25° and 0.5° analysis and forecast data are in the AWS Open Data Registry via the NOAA Big Data / NODD programme; the older `noaa-gfs-pds` bucket holds a rolling ~four-week archive. — [NOAA GFS on AWS](https://docs.opendata.aws/noaa-gfs-pds/readme.html); [AWS Marketplace listing](https://aws.amazon.com/marketplace/pp/prodview-2pnoecccoe7zm)
- A long historical archive of 0.25° GFS forecast grids exists at NCAR (ds084.1). — [NCAR RDA ds084.1](https://rda.ucar.edu/datasets/ds084-1)
- NOMADS also lists a GFS Ensemble (GEFS) 0.5° product. — [NOMADS](https://nomads.ncep.noaa.gov)
- Open-Meteo's ensemble documentation lists NOAA GFS Ensemble 0.25° with 31 members, 10-day length (at that resolution), updated every 6 hours. — [Open-Meteo Ensemble API](https://open-meteo.com/en/docs/ensemble-api)

**DWD ICON**
- DWD offers weather and climate data free of charge on its Open Data server without registration, with terms on DWD's copyright page. — [opendata.dwd.de README](https://opendata.dwd.de/README.txt)
- Third parties describe the DWD data licence differently: "German Government Open Data License" on one dataset mirror, CC BY 4.0 with source acknowledgement in another library's documentation. — [Open Climate Fix ICON mirror](https://huggingface.co:443/datasets/openclimatefix/dwd-icon-global); [wetterdienst docs](https://wetterdienst.readthedocs.io/en/latest/data/provider/dwd/index.html)
- ICON-EPS is listed by Open-Meteo at ~13 km, 40 members, 7.5-day range; ICON-EU-EPS at ~6.5 km with 40 members (Europe only, not relevant to High Asia). — [Open-Meteo Ensemble API](https://open-meteo.com/en/docs/ensemble-api)

**Open-Meteo (aggregator)**
- The free API is for non-commercial use only, with no service guarantee; the terms table lists commercial use as not allowed on the free tier. — [Open-Meteo pricing](https://open-meteo.com/en/pricing); [Open-Meteo terms](https://open-meteo.com/en/terms)
- Stated free-tier limits: fewer than 10,000 API calls per day, 5,000 per hour, 600 per minute; rate limits are applied by IP address and application. — [Open-Meteo terms](https://open-meteo.com/en/terms)
- Data are licensed CC BY 4.0 (attribution required); server source code is AGPLv3, so the API can be self-hosted. — [Open-Meteo GitHub README](https://github.com/open-meteo/open-meteo/blob/main/README.md)
- Paid tiers are Standard, Professional and Enterprise; historical, climate, ensemble and satellite-radiation data require Professional or higher for commercial customers. — [Open-Meteo pricing](https://open-meteo.com/en/pricing)
- Pressure-level variables are available (temperature, wind speed/direction, geopotential height, vertical velocity); the API configurator shows an approximate height for each level. GFS wind is supplied as U/V and converted by the API. — [Open-Meteo upper-air announcement](https://openmeteo.substack.com/p/upper-air-weather-forecasts-via-api); [Open-Meteo GFS API](https://open-meteo.com/en/docs/gfs-api); [Open-Meteo DWD API](https://open-meteo.com/en/docs/dwd-api)
- Important catch: Open-Meteo's ECMWF IFS HRES 9 km product has **no pressure-level fields**; ECMWF pressure-level data come only from the 0.25° open-data models. — [Open-Meteo ECMWF API](https://open-meteo.com/en/docs/ecmwf-api)
- The `elevation` parameter drives statistical downscaling: by default a 90 m digital elevation model is used, it can be overridden (the docs give matching mountain peaks as the example), and `&elevation=nan` disables downscaling and returns the grid-cell average height. — [Open-Meteo forecast docs](https://open-meteo.com/en/docs)
- Open-Meteo also offers a Historical Forecast API (archived model runs) and a Google WeatherNext API page. — [Open-Meteo Historical Forecast API](https://open-meteo.com/en/docs/historical-forecast-api); [Open-Meteo WeatherNext](https://open-meteo.com/en/docs/google-weathernext-api)

**Windy, Meteoblue, mountain-forecast.com, Meteoexploration**
- Windy Point Forecast API: the free trial is for development only, returns randomly shuffled and slightly modified data, and is capped at 500 requests/day; the Professional plan is €990/year with 10,000 requests/day; the ECMWF model is excluded from point forecasts for licensing reasons. — [Windy Point Forecast API pricing](https://api.windy.com:443/point-forecast/pricing)
- Meteoblue's free weather API is a one-year renewable trial aimed at non-commercial uses (website integration, home automation, hackathons). Published allowances conflict between Meteoblue pages (5,000 API calls; 10 million credits; 15 million credits). — [Meteoblue free weather API](https://content.meteoblue.com/en/business-solutions/weather-apis/free-weather-api); [Meteoblue docs](https://docs.meteoblue.com/en/weather-apis/free-weather-api/overview); [Meteoblue pricing](https://business.meteoblue.com/pricing)
- Meteoblue publishes multi-model comparison pages for point locations. — [Meteoblue multimodel](https://www.meteoblue.com/en/weather/forecast/multimodel/mountain_colombia_3674272)
- mountain-forecast.com: no official method statement was found. A Windy community poster says it "allegedly" uses ECMWF and GFS plus custom modelling "with hit-or-miss results" (unconfirmed, forum opinion). A guide-service review says it gives temperatures and weather at several elevation bands out to about six days and is "notoriously inaccurate" for cloud cover. — [Windy community thread](https://community.windy.com/topic/16438/forecasts-at-high-elevation-in-mountains-seem-inconsistent); [American Alpine Institute](https://www.alpineinstitute.com/the-professional-lowdown-on-mountain-weather-sources-benefits-limitations-and-application-of-each/)
- Meteoexploration publishes free forecast tables for Everest summit and Everest base camp with fields including freezing level, snow limit, wind and precipitation. — [Meteoexploration Everest](https://www.meteoexploration.com/en/forecasts/Everest/?lang=en); [Meteoexploration Everest BC](https://www.meteoexploration.com/en/forecasts/EverestBC/?lang=en)
- Alan Arnette notes that some free Everest forecast sites use only one forecast model. — [Alan Arnette, free vs paid forecasts 2017](https://www.alanarnette.com/2017/04/06/everest-2017-free-paid-weather-forecasts/)

### Inferences
- For a tool that may later be shared or sold, the clean licensing path is to ingest ECMWF open data (CC-BY-4.0, commercial allowed) and NOAA GFS/GEFS directly, or to self-host the AGPLv3 Open-Meteo server, rather than depend on Open-Meteo's hosted free API, whose terms exclude commercial use. For a personal, free tool the hosted API is acceptable and its limits (10,000 calls/day) far exceed what 14 peaks need.
- Summit-level forecasts should be built from pressure-level fields (wind, temperature, geopotential height at 500/400/300/250 hPa) interpolated to the true summit height using geopotential height, not from "surface" fields, because Open-Meteo's highest-resolution ECMWF product lacks pressure levels and model surfaces sit far below real summits (see section 6).
- Because ECMWF's own portal keeps only ~2-4 days of runs, any forecast-verification or "what did the forecast say on day X" replay feature needs the tool to archive runs itself from day one (or use Open-Meteo's Historical Forecast API / the AWS mirrors).
- Windy's free tier is unusable for anything safety-related because it deliberately perturbs the data.

### Gaps
- Could not read the ECMWF open-data page directly: the exact parameter list on pressure levels, dissemination latency in hours after run time, whether the 0.1° tier is live, the number of ENS members in open data, and cloud mirror locations (AWS/Azure/Google) are unverified here.
- The exact GFS pressure-level list in the 0.25° pgrb2 files and the US-government public-domain status of GFS data were not confirmed by any retrieved source (only an NCEP FNL product description listing 26 levels from 1000 to 10 hPa was found — [NCAR RDA d083003](https://rda.ucar.edu/datasets/d083003)).
- DWD ICON global open-data specifics (pressure levels, forecast length, exact licence text) were not confirmed.
- Open-Meteo: the exact list of pressure levels per model, the ECMWF ENS member count, and paid plan prices were not retrieved. A "300,000 calls/month" figure appears only on third-party sites and seems to be the daily cap multiplied out.
- No authoritative description of how mountain-forecast.com generates summit forecasts was found.

---

## 2. Historical data for season replay: ERA5, ERA5-Land, HAR v2, and validation against high-altitude stations

### Takeaway
ERA5 (0.25°, hourly, 37 pressure levels, 1940 to about 5 days ago, free via the Copernicus CDS) is the practical backbone for replaying any season on all fourteen peaks; it reproduces South Col air pressure almost perfectly (r = 0.995) but, like every gridded product, does not capture local winds in complex terrain. HAR v2 (10 km WRF downscaling of ERA5) does better on wind seasonality in the Khumbu but is less convenient to obtain and its current period and licence need checking.

### Cited Findings
- ERA5 hourly data on pressure levels: 0.25° x 0.25° regular grid, 37 pressure levels from 1000 to 1 hPa, hourly, 1940 to present, distributed through the Copernicus Climate Data Store. — [CDS ERA5 pressure levels](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-pressure-levels)
- ERA5 single-level (surface) hourly data also run from 1940 to present. — [CDS ERA5 single levels](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-single-levels)
- CDS now also offers an ERA5 hourly **time-series** product on pressure levels (point extraction), and derived daily statistics (updated daily with a 6-day delay). — [CDS ERA5 pressure-level time series](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-pressure-levels-timeseries); [CDS ERA5 daily statistics](https://cds.climate.copernicus.eu/datasets/derived-era5-pressure-levels-daily-statistics)
- ERA5 daily updates arrive about 5 days behind real time as the preliminary ERA5T stream. An ECMWF/C3S metadata record describes the ERA5 licence as "CC BY (only attribution requested)". — [ECMWF ERA5 record](https://www.ecmwf.int/node/37468)
- ERA5-Land: native resolution 9 km, regridded by CDS to 0.1° x 0.1°, coverage from 1950 to about 5 days before present (ERA5-Land-T synchronised with ERA5T). It is a land-surface product, separate from the pressure-level product. — [ECMWF ERA5-Land](https://www.ecmwf.int/en/era5-land); [CDS ERA5-Land](https://cds.climate.copernicus.eu/datasets/reanalysis-era5-land)
- Open-Meteo's Historical Weather API serves ERA5 at 0.25° from 1940, and its docs advise using ERA5 or ERA5-Land exclusively for climate-change studies. — [Open-Meteo Historical Weather API](https://open-meteo.com/en/docs/historical-weather-api)
- ERA5 hourly pressure-level data are also catalogued in Google Earth Engine. — [Earth Engine catalogue](https://developers.google.com/earth-engine/datasets/catalog/ECMWF_ERA5_HOURLY_PRESSURE_LEVELS?hl=en)
- HAR v2 is a WRF 4.1 dynamical downscaling forced by ERA5, with nested 30 km and 10 km domains (only the 10 km domain is published), hourly output in compressed NetCDF-4, covering the Tibetan Plateau and surrounding ranges. Primary reference: Wang, Tolksdorf, Otto and Scherer (2020), Int. J. Climatol. 41(1), 743-762, DOI 10.1002/joc.6686. — [TU Berlin HAR](https://www.tu.berlin/en/go149332/); [EGU2020 abstract](https://meetingorganizer.copernicus.org/EGU2020/EGU2020-8756.html)
- The 2020 EGU abstract describes HAR v2 as "freely available upon request"; an older slide deck gives 2004-2018 as the available period at that time. — [EGU2020 abstract](https://meetingorganizer.copernicus.org/EGU2020/EGU2020-8756.html); [GFZ slide deck](https://gfzpublic.gfz-potsdam.de/pubman/item/item_5003826_1/component/file_5003913/wang_har.pdf)
- A NASA/NSIDC High Mountain Asia 4 km dynamically downscaled dataset exists for 2000-2015. — [data.gov HMA 4 km](https://catalog.data.gov/dataset/high-mountain-asia-4-km-dynamically-downscaled-meteorological-data-2000-2015-v001)
- Validation in the Khumbu (Khadka et al. 2022, J. Appl. Meteorol. Climatol.; stations at 4,260-6,352 m): both HAR v2 and ERA5-Land resolve mesoscale processes; HAR v2 performs slightly better, especially for wind speed, and only HAR v2 captures wind-speed seasonality; neither captures local-scale wind well over complex terrain; air temperature is the best-captured variable with a persistent cold bias (weaker over clean-ice glaciers). — [IRD record](https://www.documentation.ird.fr/hor/fdi:010086045/bib); [HAL record](https://hal-insu.archives-ouvertes.fr/insu-03859269)
- ERA5 air pressure at the South Col (7,945 m) correlates with station observations at r = 0.995 with minimal bias (Matthews et al. 2020, iScience). — [PMC7756134](https://pmc.ncbi.nlm.nih.gov/articles/PMC7756134)
- A 2026 Earth System Science Data paper (Khadka et al.) on the Everest station network includes a comparison of South Col observations with ERA5. — [ESSD 18, 7253, 2026](https://essd.copernicus.org/articles/18/7253/2026/essd-18-7253-2026.html)
- The 2020 BAMS paper (Matthews et al., DOI 10.1175/BAMS-D-19-0198.1) gave the first evaluation of numerical weather forecasts at almost 8,000 m and used model output statistics to reduce forecast error. — [Loughborough repository](https://repository.lboro.ac.uk/articles/journal_contribution/Going_to_Extremes_Installing_the_World_s_Highest_Weather_Stations_on_Mount_Everest/12356279)

### Inferences
- For season replay, ERA5 pressure-level wind/temperature/geopotential at 500-250 hPa interpolated to camp and summit heights gives a defensible "free-air" reconstruction for every 8000er back to 1940 (so 1996 Everest, 1986 and 2008 K2, etc. are all replayable). Pressure is the most trustworthy replayed variable; summit-ridge gusts and local snowfall are the least.
- The new CDS point time-series product should make per-peak extraction far cheaper than downloading gridded cubes.
- HAR v2 is worth using only if finer near-surface fields (valley winds, precipitation at camps) are wanted; it does not remove the need to tell users that local wind is unresolved.
- The published idea of model output statistics (training a correction from station observations onto model output) is directly reusable: the Everest station archive (section 3) can calibrate ERA5/forecast output at South Col and near-summit heights, but no comparable calibration data exist for most other 8000ers.

### Gaps
- Exact ERA5 licence wording on the CDS dataset page was not read (CDS moved ERA5 to CC-BY-4.0 according to an ECMWF metadata record; confirm on the dataset page). CDS requires a free account and API key; request quotas were not verified.
- South Col-specific ERA5 wind and temperature bias figures (ESSD 2026 Section 5; BAMS 2020) could not be retrieved.
- HAR v2 current temporal coverage, download method and licence were not confirmed.
- No published validation of reanalysis against station data at or above 7,000 m on K2 or other Karakoram peaks was found.

---

## 3. Observations: Everest stations, Pyramid, K2/Baltoro stations, real-time feeds

### Takeaway
The only sustained weather observations above 7,900 m anywhere are the National Geographic/Rolex Perpetual Planet stations on Everest's Nepal side; a quality-controlled archive from six stations (Phortse 3,810 m to Bishop Rock 8,810 m) was published in 2026 on Zenodo. The South Col station has the longest still-running record; the upper stations have gappy records, and nothing comparable exists high on K2 or any other 8000er.

### Cited Findings
- The network was installed on the Nepal side between 2019 and 2025 as part of the National Geographic and Rolex Perpetual Planet Everest expeditions; the 2026 ESSD paper presents quality-controlled data from six stations from Phortse (3,810 m) to Bishop Rock (8,810 m), archived at Zenodo DOI 10.5281/zenodo.18849098. — [ESSD 18, 7253, 2026](https://essd.copernicus.org/articles/18/7253/2026/essd-18-7253-2026.html)
- The original 2019 network had five stations including the then two highest on Earth, at 8,430 m (Balcony) and 7,945 m (South Col). — [Loughborough repository, BAMS 2020](https://repository.lboro.ac.uk/articles/journal_contribution/Going_to_Extremes_Installing_the_World_s_Highest_Weather_Stations_on_Mount_Everest/12356279)
- The Balcony station was toppled by extreme winds and anchor failure in January 2020, leaving the upper ~900 m unmonitored; South Col wind measurements ceased around the same time. In May 2022 a new station was installed at Bishop Rock and the Balcony station was removed; the South Col station was upgraded. — [NOAA repository, BAMS 2022 "Weather Observations Reach the Summit of Mount Everest"](https://repository.library.noaa.gov/view/noaa/54014); [National Geographic](https://www.nationalgeographic.com/environment/article/perpetual-planet-next-gen-weather-station-installed-near-everests-summit)
- South Col provides the longest-running and still operational record; Balcony and Bishop Rock lack long-term continuity because of frequent environmental disruptions. — [ESSD 18, 7253, 2026](https://essd.copernicus.org/articles/18/7253/2026/essd-18-7253-2026.html)
- The National Geographic Society data page lists download links for all six stations and points to NatGeo.com/Everest for the latest hourly data. — [National Geographic Society Everest weather data](https://www.nationalgeographic.org/society/Everest-weather-data/)
- Before these stations, forecast performance on Everest's upper slopes was "almost unknown" for lack of surface observations (BAMS 2022). — [NOAA repository](https://repository.library.noaa.gov/view/noaa/54014)
- EvK2CNR deployed an automatic weather station at the Pyramid laboratory (5,035 m) in 1994, and states it earlier installed a station on the South Col at about 8,000 m. — [ESSD 18, 7253, 2026 (PDF)](https://essd.copernicus.org/articles/18/7253/2026/essd-18-7253-2026.pdf); [SHARE GeoNetwork](https://geoportal.mountaingenius.org/geonetwork/srv/api/records/483ca568-49bd-4253-8376-0ee491e24838)
- EvK2CNR's SHARE network metadata catalogue lists Baltoro-area stations at Askole, Urdukas and Concordia; a Pakistani newspaper reported a SHARE station at K2 Base Camp described as the fourth in the Baltoro area with real-time monitoring (installation date not shown in the snippet). One catalogue record for Pyramid lists use limitation "No conditions apply". — [SHARE GeoNetwork](https://geoportal.mountaingenius.org/geonetwork/srv/api/records/1999e25d-7b57-4b3e-8243-6258fce4ae64); [Express Tribune](https://tribune.com.pk/story/729748/entertainment)

### Inferences
- A live "observed vs forecast" panel is realistic only for Everest (South Col, possibly Bishop Rock when transmitting). For the other thirteen peaks the tool will be showing model output with no ground truth, and should say so.
- The Zenodo archive is the right calibration and validation set for both the forecast feed and the replay mode on Everest/Lhotse, and by cautious extension for Makalu and Cho Oyu, which sit in the same large-scale flow.

### Gaps
- Current (late 2026) operational/transmitting status of each Everest station, the data licence on Zenodo, and whether there is a machine-readable real-time feed (as opposed to a web page) were not confirmed.
- No evidence was found of a National Geographic station on K2; current status and data access for the EvK2CNR K2 Base Camp / Concordia stations are unknown. No sustained station above base-camp height on any Karakoram 8000er was found.
- Chinese-side (north) Everest stations installed in 2022 up to about 8,800 m were not researched and no source was retrieved.

---

## 4. Key meteorology: jet stream, summit windows, pressure, thresholds

### Takeaway
Summit weather on the Himalayan 8000ers is governed by the subtropical jet: it sits over the range in winter, moves north in May (opening the pre-monsoon window), and Bay of Bengal cyclones often trigger that shift. On K2 and the Karakoram peaks the usable window is typically the last two weeks of July and fails entirely in roughly four seasons out of ten. Summit air pressure varies enough (about 324 hPa winter mean to 339 hPa monsoon mean, with swings near 20 hPa in five days) to change the effective altitude by hundreds of metres.

### Cited Findings
- In winter the jet stream sits near the Himalaya; between late December and end of February the Everest summit averages three days in four with hurricane-force (75 mph) or stronger winds. The jet drifts north in spring and winds diminish; May is the main window. — [Weather Underground, weather of the summit of Everest](https://www.wunderground.com/blog/weatherhistorian/extreme-weather-the-weather-of-the-summit-of-mt-everest.html); [Weatherzone](https://weatherzone.com.au/news/summiting-everest-weathers-narrow-window-of-opportunity/1889912)
- During the climbing months of May and October the summit temperature averages about -25 to -27 °C (-13 to -17 °F); a summit wind estimate of 175 mph (78 m/s) is cited for February 2004. — [Weather Underground](https://www.wunderground.com/blog/weatherhistorian/extreme-weather-the-weather-of-the-summit-of-mt-everest.html)
- Storms and cyclones in the Bay of Bengal have been a primary driver of pushing the jet stream away from Everest's summit, producing suitable summit days. — [Alan Arnette, Jetstream Update](https://www.alanarnette.com/blog/?p=49386)
- In 2021 cyclones Tauktae and Yaas disrupted the season; a few teams still went to the top while many abandoned. — [OnlineKhabar](https://english.onlinekhabar.com/deadliest-mountain-tragedies-of-nepal.html)
- Window length varies sharply by year: 2018 and 2022 had very long windows; in 2023 a tight window pushed hundreds of climbers into simultaneous attempts on 22 May with bottlenecks. — [Outside](https://www.outsideonline.com/outdoor-adventure/everest/mount-everest-deadly-traffic-jams-2023?scope=anon); [Alan Arnette 2023](https://www.alanarnette.com/2023/05/03/everest-2023-cho-oyu-summits-and-everest-weather/)
- Thresholds in use: reporting treats about 30 mph as the working summit limit (e.g. a 2026 update calling 19 May the best day while still expecting 30-35 mph gusts); a 2019 ridge was described via forecast winds below 30 km/h at 9,000 m. — [Alan Arnette, 18 May 2026](https://www.alanarnette.com/2026/05/18/everest-2026-weather-alert-and-more-summits/); [ExplorersWeb](https://explorersweb.com/everest-winds-forecast/)
- Wind chill adds little beyond about 40 mph, which is common on the summit. — [Weather Underground](https://www.wunderground.com/blog/weatherhistorian/extreme-weather-the-weather-of-the-summit-of-mt-everest.html)
- Summit air pressure: radiosonde-based monthly means are about 324 hPa in winter and 339 hPa in the monsoon. South Col (7,945 m) observations ranged from about 358 hPa (January 2020) to 387 hPa (June 2019), with a swing of nearly 20 hPa within five days in February 2020. — [Matthews et al. 2020, iScience, PMC7756134](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7756134/)
- The same study puts the minimum pressure for an oxygenless ascent at about 302 hPa, and the perceived summit elevation differs by 737 m between pressure extremes relative to average May pressure. — [Eos](https://eos.org/articles/mount-everest-can-sometimes-feel-lower-than-k2)
- Moore and Semple: summit pressure changes as small as 4 hPa are argued to be physiologically relevant; the 1996 storm had a summit pressure drop of about 8 mbar, linked to jet streaks; the 1924 Mallory/Irvine storm showed an 18 mbar drop at base camp, estimated at about 8 mbar at the summit. — [PMC3707097](https://pmc.ncbi.nlm.nih.gov/articles/PMC3707097); [Science News](https://www.sciencenews.org/article/killer-weather-mount-everest); [ScienceDaily](https://www.sciencedaily.com/releases/2010/08/100802080157.htm)
- Karakoram: the best climbing weather is usually the last two weeks of July, sometimes from mid-July into early August; windows occur before the monsoon reaches its northern limit in Pakistan and as it retreats. — [ExplorersWeb, Understanding Summer Weather in the Karakorum](https://explorersweb.com/understanding-summer-weather-in-the-karakorum/)
- Between 1986 and 2016, 12 years (39%) had no K2 summits because of poor weather in the second half of July. — [ExplorersWeb, What Will Happen on K2 This Season?](https://explorersweb.com/what-will-happen-on-k2-this-season/)
- Jet influence is also the limiting factor in K2 windows (a 2025 dispatch: window 26-29 July with jet influence pushing gusts near threshold). — [Alan Arnette, K2 2025](https://www.alanarnette.com/2025/07/20/k2-2025-coverage-death-summits-and-progress/)
- At 5,000 m on Broad Peak mean daily highs reach about 8 °C at the end of July. — [ExplorersWeb](https://explorersweb.com/understanding-summer-weather-in-the-karakorum/)

### Inferences
- The tool should display barometric pressure and a derived "effective altitude" alongside wind and temperature; pressure is both physiologically meaningful and the variable free models reproduce best.
- A falling summit pressure trend of several hPa is a usable storm precursor signal to flag (consistent with the 1996 and 1924 analyses).
- Go/no-go thresholds should be configurable rather than hard-coded: published reporting uses roughly 30 mph (about 50 km/h) as the upper limit and 30 km/h as a good day, but no authoritative standard was found.
- For the simulator, window scarcity on K2 (no window in ~39% of seasons) and year-to-year window length on Everest are season-defining mechanics that ERA5 replay can reproduce faithfully.

### Gaps
- No authoritative, sourced table of go/no-go wind, temperature and wind-chill thresholds was found; figures above come from season reporting.
- Monsoon onset dates, the post-monsoon (autumn) window, and the specific mechanics of Karakoram westerly disturbances were not sourced in this pass.
- Peak-specific climatology for the other eleven 8000ers (Kangchenjunga, Makalu, Cho Oyu, Dhaulagiri, Manaslu, Nanga Parbat, Annapurna, Gasherbrum I/II, Broad Peak, Shishapangma, Lhotse) was not researched individually.
- Winter wind maxima quoted on commercial trekking sites (e.g. "285 km/h") were not treated as reliable.

---

## 5. Professional expedition forecasting: who, what they add, cost, failures

### Takeaway
Most leading teams pay a human forecaster who compares several models, removes known biases, and sends short decision-oriented messages by satellite text; the value added is interpretation and tailoring, not secret data. Prices are modest relative to expedition cost (Everest Weather "from $75" per forecast; Arnette budgets $0-$1,000), and the best-documented failure (1996) was a forecast that was issued but not acted on.

### Cited Findings
- Michael Fagin (Everest Weather, everestweather.com, Redmond, Washington) has provided Everest expedition forecasts since 2003 and, with associates, covers the Himalaya, Karakoram and other major ranges; forecasts "start at $75". — [ExplorersWeb, Weather Wizards of the Greater Ranges](https://explorersweb.com/high-altitude-forecasting-the-weather-wizards-of-the-greater-ranges/)
- Fagin reviews six forecast models each morning and applies experience to filter out bias; his site argues that automatic models miss the larger picture. — [Alan Arnette, free vs paid forecasts 2017](https://www.alanarnette.com/2017/04/06/everest-2017-free-paid-weather-forecasts/); [ExplorersWeb](https://explorersweb.com/high-altitude-forecasting-the-weather-wizards-of-the-greater-ranges/)
- Expeditions and individuals hire Fagin each spring for daily forecasts for Everest and other Himalayan peaks; he names the lack of real-time observations as the main obstacle. — [Scientific American Q&A](https://www.scientificamerican.com/article/meet-mount-everest-s-meteorologist-q-a/)
- Karl Gabl (Austria) has forecast for climbers including Thomas Huber and David Lama on Denali, in Peru and in the Himalaya, sending simple good/bad reports by satellite text and flagging high winds or extreme cold. — [ExplorersWeb](https://explorersweb.com/high-altitude-forecasting-the-weather-wizards-of-the-greater-ranges/)
- Marc De Keyser's expedition weather service is sold as an included item in operator price sheets. — [Mountain Professionals price sheet](https://www.mtnprofessionals.com/_files/ugd/6d9d36_7199943a9ae84ba7a0faf7bbc249850e.pdf)
- Meteotest (Bern) states its forecasts inform decisions "to the peaks of the Himalayas", including Everest questions. — [Meteotest](https://meteotest.ch/en/division/wetterprognose)
- Alan Arnette's Everest cost breakdown lists weather forecasting at $0 to $1,000; most top teams pay for a professional forecast. — [Alan Arnette, cost to climb Everest](https://www.alanarnette.com/?p=48861); [Alan Arnette 2017](https://www.alanarnette.com/2017/04/06/everest-2017-free-paid-weather-forecasts/)
- Forecasts conflict in practice: in one season some forecasts suggested a long window while other models predicted rising winds, and the winds won; jet-stream position changes unpredictably day to day. — [ExplorersWeb](https://explorersweb.com/everest-would-be-summiters-continue-despite-high-winds/); [ExplorersWeb](https://explorersweb.com/everest-route-opens-but-weather-window-closes/)
- 1996: Graham Ratcliffe documented that forecasts delivered to expedition leaders including Rob Hall and Scott Fischer before 10 May predicted a major storm developing after 8 May and peaking on 11 May; why they proceeded cannot be resolved. — [Wikipedia mirror, 1996 Mount Everest disaster](https://static.hlt.bme.hu/semantics/external/pages/Hillary_Step/en.wikipedia.org/wiki/1996_Mount_Everest_disaster.html)
- October 2014: a snowstorm and avalanches killed 43 trekkers and climbers on the Annapurna Circuit and at base camps. — [Wikiwand, mountaineering disasters by death toll](https://www.wikiwand.com/en/articles/List_of_mountaineering_disasters_by_death_toll)
- The Kathmandu Post has argued for formal climate/weather services for the Everest economy. — [Kathmandu Post](https://kathmandupost.com/columns/2023/05/27/climate-services-for-a-resilient-everest-economy)

### Inferences
- What a human forecaster adds is reproducible in part by software: multi-model comparison (IFS, AIFS, GFS, ICON), ensemble spread, bias correction against station data, and plain-language summaries. What is not reproducible is judgement about pattern evolution (cyclone tracks, jet buckling) and accountability; the tool should be positioned as a review and cross-check aid, not a replacement for a paid forecaster on a real summit push.
- The 1996 case shows the product risk is as much presentation and decision discipline as forecast skill: the tool should log what forecast was available at each decision point, which is also exactly what an expedition safety review needs.

### Gaps
- No verified details were retrieved for Chris Tomer (Tomer Weather Solutions), Meteoexploration's paid services, or Marc De Keyser's Weather4Expeditions pricing and methods; Meteotest's expedition service pricing is unknown. Current Everest Weather pricing beyond "from $75" is unconfirmed.
- The 2014 Annapurna storm's link to Cyclone Hudhud and whether warnings reached trekkers was not confirmed in retrieved sources.
- No documented, sourced case of a professional forecast being outright wrong (as opposed to ignored or conflicting) was found in this pass.

---

## 6. Model limitations in complex terrain and what uncertainty to show

### Takeaway
Free global models at 0.25° (about 25-28 km) cannot represent an 8000 m summit: the model's terrain is far lower and smoother than reality, so summit conditions must be inferred from free-air pressure-level data, and local winds, convection and snowfall amounts are not reliably captured. Before the Everest stations existed, forecast skill on the upper mountain was essentially unmeasured.

### Cited Findings
- Each model's orography is coarse, so a point forecast is tied to the model's own surface elevation, not the true summit height; models cannot be queried at a precise ground elevation. — [Windy community thread](https://community.windy.com/topic/16438/forecasts-at-high-elevation-in-mountains-seem-inconsistent)
- Open-Meteo applies statistical downscaling using a 90 m elevation model by default and lets the user set elevation explicitly "to correctly match mountain peaks", or disable it to get the grid-cell average height. — [Open-Meteo docs](https://open-meteo.com/en/docs)
- Neither ERA5-Land (9 km) nor HAR v2 (10 km) captures local-scale wind well over complex terrain in the Khumbu; temperature carries a cold bias. — [IRD record, Khadka et al. 2022](https://www.documentation.ird.fr/hor/fdi:010086045/bib)
- Forecast performance on Everest's upper slopes was "almost unknown" before the stations; the 2022 BAMS paper asks how well summit-ridge winds are captured by forecasts; the 2020 paper showed model output statistics reduce forecast error at the South Col. — [NOAA repository](https://repository.library.noaa.gov/view/noaa/54014); [Loughborough repository](https://repository.lboro.ac.uk/articles/journal_contribution/Going_to_Extremes_Installing_the_World_s_Highest_Weather_Stations_on_Mount_Everest/12356279)
- mountain-forecast.com is described by a guide service as notoriously inaccurate for cloud cover. — [American Alpine Institute](https://www.alpineinstitute.com/the-professional-lowdown-on-mountain-weather-sources-benefits-limitations-and-application-of-each/)
- Free ensemble sources available for spread: GEFS 31 members (0.25°, 10 days), ICON-EPS 40 members (~13 km, 7.5 days), ECMWF IFS ensemble at 0.25°, and AIFS ENS. — [Open-Meteo Ensemble API](https://open-meteo.com/en/docs/ensemble-api); [ECMWF AIFS data](https://www.ecmwf.int/en/forecasts/datasets/aifs-machine-learning-data)

### Inferences
- Recommended uncertainty display for each camp/summit height: ensemble median with 10-90% band for wind speed, temperature and pressure; probability of exceeding the user's wind threshold per 6 h block; agreement/disagreement between independent models (IFS, AIFS, GFS, ICON); and run-to-run consistency (how much today's forecast for day X changed from yesterday's).
- Lead-time honesty: show deterministic values only for the first few days and switch to probabilities beyond; label snowfall and cloud as low-confidence at all lead times.
- Always show the model grid-cell elevation versus the real summit/camp elevation and the method used to bridge the gap (pressure-level interpolation), so reviewers can see that "summit wind" is a free-air estimate. Ridge-crest speed-up and lee effects mean real gusts can exceed the free-air value.
- In replay mode, label all values as reanalysis reconstructions, with station observations overlaid where they exist (Everest only, 2019 onward).

### Gaps
- No quantitative skill-versus-lead-time figures for summit wind forecasts on any 8000er were retrieved (the BAMS 2020/2022 and ESSD 2026 papers contain them but could not be read).
- No published assessment of AIFS (machine-learning) forecast skill for upper-level winds over High Asia was found.
- Convection and snowfall-amount errors in the Himalaya/Karakoram were not quantified from sources in this pass.
