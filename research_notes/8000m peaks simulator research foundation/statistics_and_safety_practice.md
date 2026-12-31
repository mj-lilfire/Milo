# Statistical calibration data and expedition safety practice for an 8000m simulator / expedition-safety tool

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The page addresses stay. Quotations from Wikipedia and other open sources stay.

**Research date:** 29 Dec 2026. **Method caveat (applies to every section):** this environment's network policy blocked direct page fetches (himalayandatabase.com, alanarnette.com, pmc.ncbi.nlm.nih.gov, climbing-history.org, lancashire.ac.uk all failed DNS resolution). Every finding below therefore comes from web-search result extracts of the cited pages, not from reading the full page. Figures should be re-verified against the primary page/table before being hard-coded into a model. Where two sources disagree, both are given.

---

## 1. Himalayan Database (HDB) and equivalents for the Karakoram / Tibet-only peaks

### Takeaway
The Himalayan Database is the only expedition-and-member-level dataset good enough to calibrate success/death models, but it covers only Nepal and Nepal-border peaks (8 of the 14: Everest, Kangchenjunga, Lhotse, Makalu, Cho Oyu, Dhaulagiri I, Manaslu, Annapurna I, incl. the Tibet sides of the border peaks). It is free to download but **not open-licensed**: reuse of extracts requires written consent and credit to "The Himalayan Database ©". For the five Pakistan peaks and Shishapangma there is no equivalent row-level public dataset — only 8000ers.com summary tables and scattered secondary counts.

### Cited Findings
**Content and structure**
- HDB covers every expedition in the Nepal Himalaya; core tables are PEAKS, EXPED (expeditions), MEMBERS, plus literature REFERENCES — [Himalayan Database Guide (PDF)](https://www.himalayandatabase.com/downloads/Himalayan%20Database%20Guide.pdf); [himalayandatabase.com](https://himalayandatabase.com)
- MEMBERS holds one record for each team member and for each hired person with a real part in the expedition — [HD Online Guide (PDF)](https://www.himalayandatabase.com/downloads/HD%20Online%20Guide.pdf)
- The program has lookup functions that decode expedition **termination codes, member death codes, death class codes and injury codes**; table/field names are documented in Appendix B of the Program Guide — [Appendix J – SQL Searches (PDF)](https://www.himalayandatabase.com/downloads/Appendix%20J%20-%20SQL%20Searches.pdf)
- A public data dictionary of an HDB extract (TidyTuesday 2025-01-21) lists expedition-level fields such as TOTMEMBERS, SMTMEMBERS, O2USED, termination_reason, member death counts; the EXPED table holds 11,000+ expeditions with dates, routes, success/failure, oxygen use — [TidyTuesday readme](https://github.com/rfordatascience/tidytuesday/blob/main/data/2025/2025-01-21/readme.md); member-level fields in a 2020 extract include expid, membid, peakid, year, season, sex, age, success — [TidyTuesday 2020 readme](https://github.com/rfordatascience/tidytuesday/blob/main/data/2020/2020-09-22/readme.md)
- Member IDs are per-expedition, not a stable person key (one ID cannot be used to look up all of a person's expeditions) — [tacookson data dictionary](https://github.com/tacookson/data/blob/master/himalayan-expeditions/ref/himalayan-expeditions-tidy-tuesday.md)
- Native format is a Visual FoxPro / DBF application; third parties routinely convert it to SQLite or Oracle — [Peter Hoffmann: Convert the Himalayan Database to SQLite](http://peter-hoffmann.com/2021/convert-the-himalayan-database-to-sqlite.html); [Medium: loading HDB into Oracle](https://medium.com/@designedbybillshop/loading-and-exploring-the-himalayan-database-in-oracle-03b8403cf3ea)
- Scale: ~490 peaks, expeditions from 1905; over 11,300 expedition records on the official summary and almost 12,000 on the independent web interface — [climbing-history.org summary](https://himalayan-database.climbing-history.org/reports/summary); [himalayandatabase.com](https://himalayandatabase.com)

**Coverage**
- Includes Nepal's peaks plus both sides of the border peaks (among them Everest, Cho Oyu, Makalu and Kangchenjunga) and of some smaller ones; coverage stated as 1905 through Spring-Summer 2026 — [The Himalayan Database](https://www.himalayandatabase.com/)
- Does **not** include the Pakistan peaks such as K2 and Nanga Parbat — [Wikipedia: The Himalayan Database](https://en.wikipedia.org/wiki/The_Himalayan_Database)
- Nepal has eight 8000 m peaks (HDB/ExplorersWeb reject Nepal's attempts to count subsidiary tops as extra 8000ers) — [ExplorersWeb](https://explorersweb.com/like-it-or-not-there-are-still-only-eight-8000m-peaks-in-nepal/)

**Version and cadence**
- Updates are published bi-annually; the official downloads page as indexed showed version 2.73 with the update of spring and summer 2024 (38.3 MB zip) — [Downloads & Updates](https://himalayandatabase.com/downloads.html)
- The independent read-only web interface states its data is updated to the **2026-12-08 release (Himal 2.75)**, with an earlier July 2026 release; it says it is not affiliated with the HDB team and uses the data "with their permission" — [climbing-history.org about](https://himalayan-database.climbing-history.org/about). *Conflict:* the official page snapshot (2.73/2024) is older than the release this site reports (2.75/Dec 2026); the search index of the official page may be stale.

**Licence / terms**
- Free download since 1 Nov 2017; reorganised in 2017 as a non-profit corporation, The Himalayan Database; Billi Bierling leads data gathering after Elizabeth Hawley — [Arnette, 2017](https://www.alanarnette.com/blog/?p=27910); [HDB history](https://himalayandatabase.com/history.html)
- Program guide terms (as extracted by search): users may not use extracts, reports or analyses until consent is received (requests to himal@himalayandatabase.com); every extract must give credit to The Himalayan Database, with the copyright sign; copying to a website, or linking from one, needs written permission first; disputes under Michigan, USA courts — [Himalayan Database Guide (PDF)](https://www.himalayandatabase.com/downloads/Himalayan%20Database%20Guide.pdf)

**Karakoram / Tibet-only peaks**
- 8000ers.com (Eberhard Jurgalski and team) is described by Guinness World Records as the main source of altitude statistics for Himalaya and Karakoram; it publishes per-peak ascent and fatality tables in a download section and posted a "2025 Tables Compilation Summary" in April 2026 — [Guinness: 8000ers.com](https://www.guinnessworldrecords.com/records/partners/organisations/8000ers.com); [8000ers.com news](https://www.8000ers.com/cms/news-mainmenu-176.html?lang=de)
- For K2 "there is no official running total"; published totals are compilations — [trekkers.pk K2 death rate](https://trekkers.pk/k2-death-rate/)

### Inferences
- A calibration pipeline can be built directly on HDB for the 8 Nepal/border peaks (member-level age, sex, citizenship, hired flag, oxygen, summit success, death cause/height, plus expedition-level dates, camps, termination reason). For K2, Nanga Parbat, Broad Peak, G-I, G-II and Shishapangma the tool will have to use coarse peak-level priors (8000ers.com tables, Wikipedia death lists) and say so in the UI.
- Shipping HDB data (or derived per-climber tables) inside a distributed product requires explicit written permission; a safer architecture is to ship only model coefficients/aggregates derived with permission and credit, or have users download HDB themselves.
- The independent climbing-history.org interface proves that permissioned third-party reuse is achievable.

### Gaps
- Exact member-level field names (summit time fields, death-cause code list, oxygen climbing/sleeping/medical flags, camp altitudes) could not be read from Appendix B because the PDF could not be fetched. Need direct check.
- Could not confirm from the official site the current version (2.73 vs 2.75) or any explicit commercial-use clause.
- No sources found on Pakistan Alpine Club records, the Alpine Club's Himalayan Index, or their data formats; 8000ers.com tables themselves were not retrieved.

---

## 2. Statistics: per-peak counts, death rates, causes, covariates, trends

### Takeaway
Published "death rates" mix incompatible denominators (deaths per summit vs deaths per person above base camp); a simulator must model **per-attempt** risk, which is roughly 1% per climber above BC on Everest (unchanged since 1990 for first-time members, while summit success doubled), not the 13–20% "deaths per summit" headline numbers for Annapurna/K2/Nanga Parbat. Deaths concentrate on summit day and descent for clients and during route preparation for Sherpas; descent mortality on Everest has fallen about fourfold since 2006.

### Cited Findings
**Per-peak totals — Nepal/border peaks (HDB via independent interface; snapshot date not confirmed, site says data to Dec 2026 release)**

| Peak | Summits | Deaths | Source |
|---|---|---|---|
| Everest | 13,550 | 344 | [climbing-history.org 8000m comparison](https://himalayan-database.climbing-history.org/reports/8000m-peaks) |
| Cho Oyu | 4,056 | 52 | same |
| Manaslu | 3,238 | 90 | same |
| Lhotse | 1,465 | 25 | same |
| Makalu | 886 | 51 | same |
| Dhaulagiri I | 706 | 92 | same |
| Kangchenjunga | 682 | 54 | same |
| Annapurna I | 557 | 75 (3.64% of climbers) | same |

- Everest alternative counts: 13,737 summits by 7,563 individuals and 339 deaths through Dec 2025 — [amarnepal.com](https://amarnepal.com/peaks/everest/by-the-numbers); 14,751 summits and 344 deaths through Dec 2026, of which Nepal side 10,863 summits/234 deaths and Tibet side 3,888 summits/110 deaths — [Arnette, cost article 2027 edition](https://www.alanarnette.com/2026/12/22/how-much-does-it-cost-to-climb-everest-2027-edition/). *Conflict:* 13,550 vs 14,751 summits with the same 344 deaths — different cuts or counting rules; verify.
- Everest spring 2026: 995 summits (971 Nepal, 24 Tibet; China closed Tibet to foreigners) per Arnette's statistics, though his season summary cites 1,008 summits and 495 permits; 5 deaths plus 1 missing Sherpa (2025: same; 2024: 8; 2023: 18) — [Arnette season summary 2026](https://www.alanarnette.com/2026/06/02/everest-2026-season-summary-records-crowds-trash-winds/); Nepal issued a record 492 Everest permits (prior record 479 in 2024) — [Kathmandu Post, 8 May 2026](https://kathmandupost.com/national/2026/05/08/everest-season-sees-historic-permit-surge-testing-nepal-s-crowd-control-plans)
- Annapurna I: 75 deaths / 559 ascents = 13.42% (Guinness citing HDB, Feb 2025) — [Guinness](https://www.guinnessworldrecords.com/world-records/782287-deadliest-himalayan-mountain)
- Normalised Everest fatality rate for people going above base camp ≈ 1.03%, members higher than hired; 181 of 344 Everest deaths (52.6%) occurred without supplemental oxygen — [Arnette, cost article](https://www.alanarnette.com/2026/12/22/how-much-does-it-cost-to-climb-everest-2027-edition/)

**Per-peak totals — Karakoram / other (no single authoritative source; low confidence)**
- K2: ≈964 summits and 92 deaths through 2025 (9.54 per 100 summits); 2025 season ≈42 summits (all in August after weeks of rockfall) and 2 deaths — [trekkers.pk](https://trekkers.pk/k2-death-rate/); [karakoramventure.com](https://karakoramventure.com/k2-death-rate-statistics-savage-mountain/). *Conflict:* Wikipedia's list gave 96 deaths vs ~800 summits as of Aug 2023 — [Wikipedia: List of deaths on eight-thousanders](https://en.wikipedia.org/wiki/List_of_deaths_on_eight-thousanders)
- Historic baseline (March 2012): K2 306 ascents / 81 deaths (~29%… quoted; arithmetic gives ~26%); Nanga Parbat 335 ascents / 68 deaths (~20%) — [NASA Earth Observatory: The Eight-Thousanders](https://science.nasa.gov/earth/earth-observatory/the-eight-thousanders/)
- Nanga Parbat: 31 deaths occurred before the 1953 first ascent; the 20.3% figure is deaths/summits and "is not the probability of dying on a particular expedition" — [globalsummitguide.com](https://globalsummitguide.com/nanga-parbat-death-rate/)

**Per-attempt risk and review estimates**
- Review of quantitative risk estimates: crude mortality ≈1–40 deaths per 1,000 persons above base camp; on 8000 m peaks mortality **during descent from the summit ranges 4–134 per 1,000 summiteers**; summit bid is the most dangerous phase for members, whereas most high-altitude porters die during route preparation; mortality rises with peak altitude for members but not porters; significant decline with calendar year in Nepal and Alaska — [Weinbruch & Nordby 2013, High Alt Med Biol (PubMed)](https://pubmed.ncbi.nlm.nih.gov/24377342/)
- "The Himalaya by the Numbers" (Salisbury & Hawley): member death rates peak at 3.33% for 7500–7999 m peaks and 3.41% for 8000–8499 m peaks, lower on the highest peaks; hired rate peaks at 2.78% in the 8000–8499 m band; the book tabulates causes of death (avalanche, fall, physiological), by summit-bid ascent/descent, time of day and distance from summit — [HBN sample (PDF)](http://www.himalayandatabase.com/downloads/hbnsampl.pdf); [HBN full (PDF)](https://www.himalayandatabase.com/downloads/HimalayaByNbrs.pdf)
- Expedition termination reasons 1950–2006: "Illness, AMS, exhaustion or frostbite" ended 204 expeditions (3.9%) — [HBN (PDF)](https://www.himalayandatabase.com/downloads/HimalayaByNbrs.pdf)

**Everest mortality 1921–2006 (Firth et al., BMJ 2008)**
- 14,138 mountaineers (8,030 climbers, 6,108 Sherpas), 212 deaths; of climbers who died above 8000 m, 56% died descending from the summit and 17% after turning back; profound fatigue and late summit times are early features associated with death; HACE-like symptoms common during descent, HAPE symptoms rare — [Firth et al. BMJ 2008 (PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC2602730); [PubMed](https://pubmed.ncbi.nlm.nih.gov/19074222/)

**Everest update 1921–2024 (Dodge et al., J Physiol, DOI 10.1113/JP290840)**
- Overall mortality above BC fell from 1.4% to 0.7% (P<0.001); spring standard-route climber mortality during summit descent fell from 3.0% (1982–2006) to 0.8% (2007–2024); 2007–2024 descent mortality climbers 0.8% vs Sherpas 0.1%; 76.5% of climbers died on summit day whereas 82.2% of Sherpas died during route preparation — [Dodge et al., J Physiol](https://physoc.onlinelibrary.wiley.com/doi/abs/10.1113/JP290840); [accepted manuscript](https://knowledge.lancashire.ac.uk/id/eprint/59218/1/59218%20Dodge%20et%20al.%20AAM.pdf)

**Success/death covariates (Huey et al.)**
- Huey et al. 2020 PLOS ONE: first-time permitted Everest members, n=5,324 (1,916 in 1990–2005; 3,408 in 2006–2019); summit success rose from ~1/3 to ~2/3; death rate unchanged ≈1%; women 9.1% → 14.6% of climbers; men and women similar odds of success and death; death probability rises at ~60+; a 60-year-old in 2006–19 had the success rate (~40%) of a 40-year-old in 1990–2005; an initial test found no crowding effect on success or death — [PMC7449495](https://pmc.ncbi.nlm.nih.gov/articles/PMC7449495); [UW News](https://washington.edu/news/2020/08/26/mount-everest-summit-success-rates-double-death-rate-stays-the-same-over-last-30-years/)
- Huey et al. 2007 Biology Letters: 2,211 spring climbers 1990–2005; summit probability declines steadily from age 40; death risk roughly flat until 60 then rises sharply; death rate independent of sex — [Huey 2007 (PDF)](http://faculty.washington.edu/hueyrb/EverestAgeGender07.pdf)
- Huey & Eguskitza, JAMA 2000 (vol 284): death during descent from the summit ≈1 in 34 with supplemental oxygen vs 1 in 12 without on Everest, and ≈1 in 5 without oxygen on K2 — [ResearchGate record](https://www.researchgate.net/publication/12428732_Supplemental_Oxygen_and_Mountaineer_Death_Rates_on_Everest_and_K2)
- Westhoff, Koepsell & Littell, BMJ 2012 (Nepal, 1970–spring 2010; 23,995 non-porters on 39,038 climbs, 23,295 on 8000 m peaks): prior Himalayan experience not associated with odds of death (OR 1.00, 95% CI 0.96–1.05); commercial vs traditional OR 0.63 (0.37–1.09, n.s.; raw 0.7% vs 1.7%); year of expedition OR 0.98 per year (0.96–0.99) — [PMC3374484](https://pmc.ncbi.nlm.nih.gov/articles/PMC3374484); [HDB research page](https://www.himalayandatabase.com/Research/Westhoff-BMJ0612.html)

**Causes of death**
- Everest all-time top causes: avalanche 78, fall 72, AMS 38, exhaustion 28, non-AMS illness 27, exposure 26 — [Arnette 2023 season summary](https://www.alanarnette.com/2023/06/02/everest-2023-season-summary-deadest-in-history/); a later breakdown gives avalanche ~77–79 (~23%), falls 78 (~23%), altitude sickness 48 (~14%), exhaustion 32 (~9%) — [kuluarclimbing.com](https://kuluarclimbing.com/en/everest-death-toll/)
- Across Himalayan peaks >6000 m (1950–2009), ~35% of deaths were avalanche and ~8% directly AMS (attributed to Hawley & Salisbury in secondary coverage) — [Loop summary](https://www.loopvanuatu.com/content/science-behind-why-climbing-mount-everest-non-stop-horror-show)
- K2: 13 of 14 then-recent fatalities occurred at or near the Bottleneck (AdventureStats) — [Wikipedia: Bottleneck (K2)](https://en.wikipedia.org/wiki/Bottleneck_(K2))

### Inferences
- Deaths per 100 summits computed from the table above (my arithmetic): Annapurna 13.5, Dhaulagiri 13.0, Kangchenjunga 7.9, Makalu 5.8, Manaslu 2.8, Everest 2.5, Lhotse 1.7, Cho Oyu 1.3; K2 ≈9.5. These are **historical ratios, not individual risk** — they are inflated by early eras and low summit counts, and for Manaslu deflated by mass commercial traffic (and complicated by the fore-summit vs true-summit issue — [ExplorersWeb/Yahoo](https://www.yahoo.com/lifestyle/manaslu-many-really-climbed-234838981.html)).
- Model design implication: hazard should be phase- and role-specific (Sherpa risk in route preparation/icefall; member risk on summit day, mostly descent), era-adjusted (post-2006 descent risk ~0.8% of summiteers on Everest standard routes), with covariates age (≥60 step), oxygen use (roughly 3x descent risk without), and peak-specific objective hazard (avalanche/serac share).
- Experience and commercial status have weak/insignificant measured effects on death once confounders are controlled; the sim should not over-reward "experience" in survival odds, though it clearly affects success.

### Gaps
- No current full 14-peak table from one source was retrievable (8000ers.com tables not fetched). Broad Peak, Gasherbrum I, Gasherbrum II and Shishapangma totals: **no reliable figures found**.
- Per-peak cause-of-death breakdowns for Annapurna, Dhaulagiri, Manaslu, Cho Oyu, Makalu, Kangchenjunga, Lhotse not found in search; they are computable from HDB.
- Effects of team size and season on death/success: no specific published coefficient retrieved (Westhoff adjusts for season; HBN has seasonal tables).
- Arnette's "Everest by the Numbers" page could not be read directly; its 8000er table and member/hired split are unverified.

---

## 3. Timing data: summit times, summit-day duration, turnaround conventions

### Takeaway
The best published evidence (Firth 2008) shows late summit time is strongly associated with death on Everest; survivors mostly top out by around noon to early afternoon. Turnaround times (classically 1–2 pm on Everest) are voluntary operator conventions, not regulations. No published odds ratio by clock hour was found — it must be computed from HDB.

### Cited Findings
- Firth et al.: summit time distribution reported with median 13:00–13:59 (IQR 11:00–11:59 to 16:00–16:59) for a group in the analysis; difference between survivors' and non-survivors' summit times significant (P<0.001); nearly every survivor was on top by about midday or soon after, with risk rising sharply for later times — [Firth BMJ 2008 (HDB copy PDF)](http://www.himalayandatabase.com/downloads/Ever-BMJ1208.pdf). *Note:* the search extract does not make clear whether the 13:00–13:59 median refers to non-survivors (most likely) or all summiteers; verify in the paper.
- HBN analyses time of day and distance from summit for climbing accidents — [HBN sample (PDF)](http://www.himalayandatabase.com/downloads/hbnsampl.pdf)
- 1996: teams left the South Col ~23:30 on 9 May; Hall briefed a 1 pm (worst case 2 pm) turnaround; Boukreev summited 13:07; Hansen reached the summit with Hall ~16:00, two hours past the deadline; both died — [Wikipedia: 1996 disaster](https://en.wikipedia.org/wiki/1996_Mount_Everest_disaster); [Timeline](https://en.wikipedia.org/wiki/Timeline_of_the_1996_Mount_Everest_disaster). Sources disagree on Hall's own summit time (after 14:00 vs 14:30).
- A case analysis states a Camp IV–summit–Camp IV round trip should take no more than 18 hours — [Everest 1996 case analysis (PDF)](https://medheperkosoven.com/wp-content/uploads/2021/01/MOUNT-EVEREST-%E2%80%93-1996-%E2%80%93-CASE-ANALYSIS.pdf)
- The "2 pm rule" is voluntary and not officially enforced — [placesnepal.com](https://www.placesnepal.com/blog/understanding-the-2pm-rule-in-everest) (low-authority source)
- K2 2008: climbers were concerned about reaching the summit too late in the evening and about exposure to icefall in the crowded Bottleneck; ropes were placed too low/insufficient — [Wikipedia: 2008 K2 disaster](https://en.wikipedia.org/wiki/2008_K2_disaster)
- Oxygen arithmetic that bounds summit-day duration: a standard bottle holds ~1,200 L, lasting ~10 h at 2 L/min or ~5 h at 4 L/min — [askmenepal.com](https://askmenepal.com/mount-everest/everest-camp-4-death-zone/) (low-authority)

### Inferences
- In the simulator, the turnaround rule should be a user-set plan parameter whose violation raises descent-in-darkness, oxygen-exhaustion and exhaustion hazards; in the review tool it should be a logged pre-commitment that is compared with actual times in the debrief.
- Modern departures are earlier (evening of the previous day) and oxygen flows higher than in 1996, so pre-2006 summit-time distributions should not be used unadjusted.

### Gaps
- No published distribution of summit-day duration (high camp → summit → high camp) or modern (post-2006) summit-time histograms found; no peak-specific turnaround conventions for the other 13 peaks found in sources. HDB summit-time fields would allow this to be computed.

---

## 4. Safety practice on real expeditions and current regulations

### Takeaway
Real expeditions manage risk through staged acclimatisation (typically three rotations over ~6–8 weeks, or hypoxic-tent "flash" programmes), high staff ratios, shared rope-fixing infrastructure, generous oxygen with reserves, base-camp medical oversight, and commercial weather forecasts — but turnaround and go/no-go rules remain operator policy, not law. Regulation is in flux: Nepal's 2025 amendment (US$15,000 spring Everest royalty, solo ban, 1 guide per 2 climbers on 8000ers) is in force, while the 7,000 m-experience requirement is still only in a bill pending in the lower house as of July 2026.

### Cited Findings
**Acclimatisation and oxygen**
- Typical programme: three structured rotations over 40–50 days before the summit attempt; "climb high, sleep low" over 6–8 weeks — [Mountain Madness Everest](https://everest.mountainmadness.com/trips/mount-everest-2027); [CTSS logistics & risk management](https://climbingthesevensummits.com/everest-climb/logistics-safety-and-risk-management/)
- One operator: ≥3 L/min climbing and 1 L/min sleeping on the summit bid, 11 bottles per climber (8 client + 3 Sherpa); another: up to 4 L/min climbing, 0.5 L/min sleeping at C3 and 1 L/min at C4 — [CTSS](https://climbingthesevensummits.com/everest-climb/logistics-safety-and-risk-management/); [Mountain Madness](https://everest.mountainmadness.com/trips/mount-everest-2027)
- Physiological modelling: 2 L/min at rest keeps inspired PO2 near 50 mmHg even at the summit; ~6 L/min needed for work at ~80% VO2max at the summit — [J Travel Med 2020, rapid ascents/pre-acclimatisation](https://academic.oup.com/jtm/article/27/6/taaa099/5861564?login=true)
- Furtenbach "Flash" tier: hypoxic-tent pre-acclimatisation, unlimited oxygen with regulators up to 8 L/min, published ratio 1 IFMGA/AMGA guide per 4 clients and 2 climbing Sherpas per member (third-party review of company terms) — [uncompromised.travel review](https://uncompromised.travel/expeditions/furtenbach-adventures-review-2026); Furtenbach declines to detail flow rates — [ExplorersWeb](https://explorersweb.com/everest-in-a-week-lukas-furtenbach-enters-the-xenon-debate/)
- Xenon-assisted climb, May 2025: four British ex-soldiers London-to-summit in ~4 days 18 h (per Furtenbach via BBC); efficacy disputed — [Outside](https://www.outsideonline.com/outdoor-adventure/everest/mount-everest-xenon?scope=anon)

**Health monitoring / medical**
- Furtenbach's expedition doctor monitors SpO2 and heart rate in real time (company page also describes live monitoring as an add-on on request; another source calls it standard) — [Furtenbach medicine page](https://www.furtenbachadventures.com/en/medicine/); [Kandoo](https://www.kandooadventures.com/blog/the-technology-taking-time-off-everest-expeditions-1201.html)
- Oximeters are common at base camp and higher camps but not usually while moving on summit day — [ExplorersWeb: Everest Technology](https://explorersweb.com/everest-technology-safety-or-something-else/)
- Everest ER: seasonal tent clinic at Everest BC founded 2003 by Dr Luanne Freer, run by the Himalayan Rescue Association (HRA, founded with the Pheriche aid post in the 1970s); 397 patients in 2018, >60% Sherpas/local workers; HRA quotes 450–650 patients a year — [Wikipedia: Everest ER](https://en.wikipedia.org/wiki/Everest_ER); [phys.org/AFP 2018](https://phys.org/news/2018-06-world-highest-er-everest.html)

**Shared infrastructure**
- SPCC has managed the Khumbu Icefall route since 2003 via the Icefall Doctors (8–10 in 2026), who fix and maintain the route to Camp 2; fee US$600 per climber — [ExplorersWeb: How Everest regulations work](https://explorersweb.com/how-everest-regulations-work/); [Outside](https://www.outsideonline.com/outdoor-adventure/everest/mount-everest-icefall-doctors/); [The Star/AFP 2026](https://www.thestar.com.my/lifestyle/travel/2026/03/27/nepal039s-039icefall-doctors039-fix-everest-route-for-climbing-season)
- Above Camp 2 ropes are fixed by a combined Sherpa team (historically the strongest two from each company); in 2026 an unusually large rope team summited 13 May, with first commercial summits immediately behind — [ExplorersWeb](https://explorersweb.com/how-everest-regulations-work/); [Arnette 2026 summary](https://www.alanarnette.com/2026/06/02/everest-2026-season-summary-records-crowds-trash-winds/)

**Rescue**
- Highest long-line helicopter rescue: ~7,800 m near Everest's South Col (Simone Moro, 2013) — [grough](https://www.grough.co.uk/magazine/2013/05/22/simone-moro-in-highest-ever-everest-helicopter-of-stricken-climber); long-line pickup from Everest Camp III (~7,300 m) by AS350 B3e described as near the limit of Himalayan helicopters — [Outside](https://www.outsideonline.com/outdoor-adventure/everest/mount-everest-camp-iii-helicopter-rescue/?scope=anon); Annapurna 2010 long-line rescue at ~6,950 m — [ExplorersWeb](https://explorersweb.com/annapurna-2010-the-highest-longline-rescue-saves-three/)
- "Most rescue and recovery missions are above 7,000 metres, where helicopters never fly" (rescue expert, on limits of Recco) — [Outside: new rules](https://www.outsideonline.com/outdoor-adventure/everest/new-rules-everest-basecamp/)

**Nepal regulations**
- 2024: tracking devices compulsory for Everest climbers and guides (government-owned, returned after use); reports differ on whether they are GPS chips or passive Recco reflectors — [Kathmandu Post, 7 Mar 2024](https://kathmandupost.com/money/2024/03/07/tracking-chip-now-mandatory-for-everest-aspirants); [Outside](https://www.outsideonline.com/outdoor-adventure/everest/new-rules-everest-basecamp/)
- 2024: Khumbu Pasang Lhamu Rural Municipality requires biodegradable waste ("poo") bags above base camp — [Outside](https://www.outsideonline.com/outdoor-adventure/everest/new-rules-everest-basecamp/)
- Sixth Amendment to the mountaineering regulation (gazetted 3–4 Feb 2025): solo expeditions banned on all 8000 m peaks; one guide for every two climbers on 8000ers; Everest spring royalty US$11,000 → US$15,000 and autumn US$5,500 → US$7,500, new rates effective 1 Sep 2025 — [Kathmandu Post, 5 Feb 2025](https://kathmandupost.com/money/2025/02/05/nepal-bans-solo-expeditions-on-everest-and-other-8000ers); [Tribune India](https://www.tribuneindia.com/news/world/nepals-new-regulation-to-end-solo-expeditions-of-8000ers-and-hike-in-royalty-including-mount-everest-comes-into-effect). Arnette notes the 1:2 ratio waters down an older nominal 1:1 rule — [Arnette, Feb 2025](https://www.alanarnette.com/?p=48599)
- Integrated Tourism Bill: passed the National Assembly unanimously 9 Feb 2026; requires proof of a prior 7,000 m+ ascent in Nepal for an Everest permit, a recent health certificate, mandatory insurance and a permanent environment fund; as of July 2026 it was in House of Representatives committee with 263 amendments filed (some seeking to extend the rule to all 8000ers); ministry target is the spring 2027 season — [Kathmandu Post, 14 Feb 2026](https://kathmandupost.com/money/2026/02/14/upper-house-passes-tourism-bill-with-tougher-everest-rules); [Kathmandu Post, 22 Jul 2026](https://kathmandupost.com/money/2026/07/22/lawmakers-seek-tougher-everest-climbing-rules-with-263-amendments-to-tourism-bill); [ExplorersWeb](https://explorersweb.com/new-everest-regulations-you-must-climb-a-7000m-peak-in-nepal-first/). *Conflict:* many trekking-agency blogs state the 7,000 m rule is already in force; primary reporting says it is not yet law.

**China / Tibet**
- CTMA rules when open: supplemental oxygen mandatory, guided groups only (no independents); fees quoted at US$15,800 per foreign client and US$4,500 per Nepali staff — [ExplorersWeb: A look at China's strict 8,000m rules](https://explorersweb.com/a-look-at-ctma-rules-for-everests-north-side-shisha-pangma-and-cho-oyu/); [ExplorersWeb: permission to climb in Tibet](https://explorersweb.com/mission-almost-impossible-getting-permission-to-climb-in-tibet/)
- 2026: Everest north side closed to foreigners without announcement (permits simply not processed); Cho Oyu and Shishapangma also kept closed to foreigners — [Arnette: North side closed](https://www.alanarnette.com/blog/?p=49130); [Global Rescue/Arnette](https://www.globalrescue.com/common/blog/detail/mount-everest-2026-season-update/); [ExplorersWeb](https://explorersweb.com/?p=116575)

**Pakistan**
- Gilgit-Baltistan notification (Sept 2024): K2 royalty US$5,000 per foreign climber in summer, US$2,500 autumn, US$1,500 winter, replacing the group permit (US$12,000 for 7 + US$3,000 each additional); trekking fee US$300/200/100 by season — [Express Tribune](https://tribune.com.pk/story/2496362/entertainment); [APP](https://app.com.pk/domestic/gb-govt-increases-k2-permit-fees-introduces-new-regulations/). *Conflict:* ExplorersWeb reports the 2026 K2 fee at US$3,500 per person and a tribunal decision to reinstate the old collective system — [ExplorersWeb](https://explorersweb.com/despite-last-years-price-hikes-pakistan-remains-a-bargain-for-high-altitude-mountaineering/)
- Permit applications require member, guide/liaison-officer and porter insurance (2020 guide; dated) — [ExplorersWeb 2020](https://explorersweb.com/2020/05/14/fees-and-paperwork-for-a-karakorum-trek/)

### Inferences
- A management tool that mirrors practice needs: rotation planner with altitude/sleep log; per-person oxygen budget (bottles × 1,200 L vs planned flow and summit-day duration, with reserve); daily health log (SpO2, HR, symptom score); staff ratio and regulatory compliance checklist per country; rescue-feasibility layer (helicopter long-line realistically ≤ ~7,000–7,800 m and weather-dependent; above that, ground rescue only).
- Regulations change yearly and are frequently misreported; the tool should date-stamp every rule and link to the gazette/primary report rather than encode rules as permanent facts.

### Gaps
- No primary source retrieved for: Lake Louise Score use in daily checks, formal go/no-go meeting procedures, radio/satellite communication schedules, crowding-management (staggered summit days) protocols, insurance requirements and amounts, IFMGA/UIAA guidance documents. These are standard practice in my background knowledge but unsourced here.
- CTMA permit cap (~300) and Pakistan rescue-deposit (Askari Aviation) details: not found.
- Nepal's exact tracker technology and whether the mandate extends beyond Everest: unresolved.

---

## 5. Case studies and documented lessons

### Takeaway
The recurring lessons are (1) late summits and unenforced turnaround times (Everest 1996, K2 2008), (2) objective hazard exposure of large numbers of people beneath seracs and loaded slopes (Everest 2014, Manaslu 2012/2022, K2 Bottleneck, Shishapangma 2023), (3) dependence on fixed ropes that can be destroyed or misplaced (K2 2008), and (4) competitive/record or schedule pressure (Shishapangma 2023). Crowding's causal role (Everest 2019, 2023) is contested and not supported statistically by Huey 2020.

### Cited Findings
- **Everest 1996:** turnaround time briefed but not enforced; Hansen summited ~16:00 with Hall; both caught by night and storm above the South Summit — [Wikipedia](https://en.wikipedia.org/wiki/1996_Mount_Everest_disaster)
- **K2, 1–2 Aug 2008:** 11 deaths; serac collapses responsible for at least 8; icefall in the Bottleneck cut the fixed lines, stranding climbers above; late summits and misplaced/insufficient rope contributed; two died before the serac fall — [Wikipedia: 2008 K2 disaster](https://en.wikipedia.org/wiki/2008_K2_disaster)
- **Everest, 18 Apr 2014:** serac collapse from the west shoulder killed 16 Sherpas preparing the route in the Khumbu Icefall; the Icefall Doctors subsequently shortened the route and moved it toward the centre of the icefall — [Wikipedia: 2014 ice avalanche](https://en.wikipedia.org/wiki/2014_Mount_Everest_ice_avalanche); [National Geographic](https://www.nationalgeographic.com/adventure/article/141018-everest-sherpa-avalanche-icefall-tragedy-mountaineering-2015)
- **Everest, 25 Apr 2015:** M7.8 earthquake triggered an avalanche from Pumori into base camp; death toll reported as 19–24 depending on source; climbers above the icefall needed the route rebuilt/helicopter support from Camp I — [Wikipedia: 2015 avalanches](https://en.wikipedia.org/wiki/2015_Mount_Everest_avalanches); [History.com](https://www.history.com/this-day-in-history/april-18/mt-everest-sees-its-single-deadliest-day)
- **Everest 2019:** 11 deaths; Arnette estimated ~5 may have been crowding-related, others say at least 4; guides and Nepali officials dispute crowding as cause; Huey 2020's initial test found no crowding effect — [nepalnews overview](https://english.nepalnews.com/s/tourism/everything-you-need-to-know-about-everest-overcrowding-crisis/); [PMC7449495](https://pmc.ncbi.nlm.nih.gov/articles/PMC7449495)
- **Everest 2023:** record 18 deaths (some counts 17) with a then-record 478 permits; mostly separate incidents (falls, altitude illness, several missing); Arnette argues the cause was not permits or climate but inexperienced clients with low-cost operators; others cite unusually cold, variable weather — [Arnette 2023 summary](https://www.alanarnette.com/2023/06/02/everest-2023-season-summary-deadest-in-history/); [Wikipedia: 2023 deaths](https://en.wikipedia.org/wiki/2023_Mt._Everest_Deaths)
- **Manaslu, 23 Sep 2012:** serac release above Camp 3 (~7,400 m) swept the camp; 11 dead (8 recovered, 3 missing) — [ExplorersWeb](https://explorersweb.com/revisiting-manaslus-two-worst-avalanches-1972-and-2012/). 1972 Manaslu avalanche killed 15 — same source.
- **Manaslu, Sep 2022:** avalanche between Camps 3 and 4 killed Anup Rai and injured others; Hilaree Nelson died in a separate ski-descent accident; a further Sherpa died in an avalanche between C2 and C1; operators including Furtenbach withdrew citing avalanche danger — [Arnette 26 Sep 2022](https://www.alanarnette.com/2022/09/26/autumn-2022-himalayan-season-manaslu-avalanche-injuries-and-one-death/); [haydenrue.com](https://haydenrue.com/mountaineering/deadly-manaslu-avalanche/). Death totals for the 2022 season differ between sources (2 vs 3 avalanche-related).
- **Shishapangma, 7 Oct 2023:** two avalanches at ~7,600–8,000 m killed Anna Gutu and Mingmar Sherpa, and Gina Rzucidlo and Tenjen (Lama) Sherpa; the two Americans were racing to be the first US woman to complete the 14 peaks; ~50 climbers were on the mountain; China then suspended climbing — [ExplorersWeb](https://explorersweb.com/shishpangma-avalanche-two-us-women-dead-missing/); [NBC](https://www.nbcnews.com/news/world/2-american-women-die-climbing-tibet-peak-rcna119630); [Outside: Death on Shishapangma](https://www.outsideonline.com/outdoor-adventure/exploration-survival/death-on-shishapangma?scope=anon)
- **Annapurna region, 14 Oct 2014:** post-cyclone blizzard and avalanches killed at least 43 (mostly trekkers around Thorong La; also a Dhaulagiri base-camp avalanche) — a forecast-dissemination and preparedness failure rather than a climbing accident — [National Geographic](https://www.nationalgeographic.com/culture/article/141015-himalaya-nepal-avalanche-blizzard-deaths-annapurna); [NPR](https://www.npr.org/sections/thetwo-way/2014/10/20/357584654/nepal-ends-rescue-efforts-after-deadly-avalanches-in-himalayas)
- **Nanga Parbat:** 1934 disaster killed 10; Jan 2018 Mackiewicz/Revol made the second winter ascent, Mackiewicz fell ill on descent and died, Revol was rescued by Polish K2 team members (Bielecki, Urubko); Feb–Mar 2019 Nardi and Ballard died on the Mummery Spur; 2013 base-camp terrorist attack killed 10 foreign climbers plus local staff (not a mountaineering accident, usually excluded from climbing statistics) — [AAJ](https://publications.americanalpineclub.org/articles/13201214680); [ExplorersWeb](https://explorersweb.com/gone-but-not-forgotten-daniele-nardi-and-tom-ballard/); [NPR](https://www.npr.org/sections/thetwo-way/2018/01/29/581530678/after-harrowing-weekend-rescue-one-climber-saved-one-lost-to-killer-mountain); [globalsummitguide](https://globalsummitguide.com/nanga-parbat-death-rate/)

### Inferences
- These cases map directly to rehearsable scenarios: late-summit/turnaround breach; fixed-line loss above a choke point; serac/avalanche strike on a camp; mass-casualty at base camp with the route cut; storm on descent; partner incapacitated above helicopter ceiling; competitive pressure on a marginal snowpack.
- Because no formal accident-investigation body exists for the 8000ers, "lessons" are journalistic/analyst consensus, not official findings; the tool should present them as such.

### Gaps
- No formal investigation report located for Shishapangma 2023 or Manaslu 2022. Annapurna I's own avalanche fatality history (e.g., share of deaths by avalanche) not retrieved.

---

## 6. Existing digital tools, decision frameworks and simulations

### Takeaway
Current expedition tech is tracking and telemetry (inReach/MapShare, tracking apps, operator SpO2/HR monitoring, mandated Recco/trackers); there is no established decision-support or training simulator for 8000 m expeditions, and existing Everest "simulator" games are small-team products with unverified realism. Alpine decision frameworks (Munter 3x3/Reduction Method, Snowcard, Stop-or-Go, McCammon's FACETS) are transferable in structure, but avalanche bulletins and the snowpack data they depend on do not exist for the high Himalaya.

### Cited Findings
- Garmin inReach + MapShare: public web map of a tracked user's progress over the Iridium network with messaging; tracking interval depends on plan (default 10 min; inReach Messenger up to 28 days battery at 10-min tracking) — [Garmin MapShare example](https://share.garmin.com/9S945); [Garmin blog](https://www.garmin.com/blog/outdoor/which-inreach-device-is-right-for-you/)
- ZeroSixZero: has an iOS app that turns a phone into a live tracker feeding a ZeroSixZero map, with offline location storage — [App Store listing](https://apps.apple.com/app/zerosixzero/id6742064806)
- FATMAP (3D mapping): acquired by Strava Jan 2023, shutdown announced June 2024, retired 1 Oct 2024; adventures/guidebooks/waypoints not migrated; alternatives cited: CalTopo, onX Backcountry, PeakVisor — [TechCrunch](https://techcrunch.com/2024/06/26/strava-to-shutter-3d-mapping-platform-fatmap-18-months-after-acquisition); [CalTopo blog](https://blog.caltopo.com/2024/09/12/5214/)
- Operator telemetry: Furtenbach real-time SpO2/HR monitoring by expedition doctor; ExplorersWeb questions whether such technology is safety or marketing — [Furtenbach](https://www.furtenbachadventures.com/en/medicine/); [ExplorersWeb](https://explorersweb.com/everest-technology-safety-or-something-else/)
- Munter's "3×3 Filter- und Reduktionsmethode" is a probabilistic decision strategy for avalanche terrain; derivatives (DAV Snowcard, ÖAV Stop or Go) are routinely taught by alpine clubs — [Wikipedia: Werner Munter](https://en.wikipedia.org/wiki/Werner_Munter)
- McCammon's heuristic traps (FACETS): Familiarity, Acceptance, Commitment/consistency, Expert halo, Tracks/scarcity, Social facilitation; a 2026 HCI paper argues technology itself now introduces "human-technology factors" in avalanche safety — [arXiv 2609.07560](https://arxiv.org/pdf/2609.07560)
- Avalanche knowledge in High Mountain Asia: a 2023 review says a comprehensive overview of snow and ice avalanches is lacking; forecasting is limited by sparse stations, lack of real-time dissemination and data gaps; ML avalanche models for the western Himalaya are still validated on Swiss data — [NHESS 2023](https://nhess.copernicus.org/articles/23/2569/2023/nhess-23-2569-2023.html); [Mongabay 2026](https://india.mongabay.com/2026/09/why-is-disaster-risk-increasing-in-the-himalayas-explainer/); [NeurIPS 2026 poster](https://neurips.cc/virtual/2026/163706)
- Third-party avalanche apps that auto-generate go/no-go outputs (e.g., AspectAvy) are controversial; Polish rescuers warned against third-party avalanche apps — [ExplorersWeb](https://explorersweb.com/the-debate-over-third-party-avalanche-apps/)
- Games: "Everest: Real Climbing Simulator" (Steam) claims a 1:1 satellite-derived Everest map; two-person team that ran out of budget; has "Reality" and "Entertainment" modes (the latter with snowmobiles and bears); a real-pace ascent would take ~4 real days; tents, pack preparation and random weather still on the roadmap — [Steam](https://store.steampowered.com/app/3877940/Everest:_Real_Climbing_Simulator/). "Everest VR" (2016): "not really a practical simulation"; OpenCritic 61 — [Common Sense Media](https://www.commonsensemedia.org/game-reviews/everest-vr)

### Inferences
- The gap in the market is real: nothing combines photoreal terrain, calibrated risk models and expedition management. The simulator's realism claims will need independent validation (guides, HRA doctors) to avoid the credibility problems of existing titles.
- Structure worth borrowing: Munter's 3×3 grid (three factors — conditions, terrain, people — at three scales: planning at home, local on-site, the individual slope/decision) fits expedition planning → rotation → summit-push check stages; FACETS can become a structured pre-mortem/debrief checklist ("which traps were active today?").

### Gaps
- Not found: details of ZeroSixZero's expedition-map features, 3D live-tracking products used by Everest operators, aviation-style mountaineering training simulators, reviews of other climbing games (Cairn, Insurmountable, Climber: Sky is the Limit). No source explicitly stating "no avalanche bulletin is issued for Nepal's 8000 m peaks" — strongly implied by the data-scarcity literature but unconfirmed.

---

## 7. Limits, responsibility and disclaimers

### Takeaway
Established avalanche/outdoor-safety software and public bulletins uniformly position themselves as planning and education aids that never replace on-site assessment, training and judgement — and say so in their terms. A statistics-driven 8000 m tool has weaker inputs than those products (no snowpack bulletins, sparse data for 6 of 14 peaks), so it should be framed for planning, briefing, rehearsal, logging and debrief, never as a go/no-go oracle.

### Cited Findings
- White Risk (SLF/Suva) terms: the site and app "do not in any way replace practical avalanche training in the field" and "must not be used as the sole tool for any form of decision-making in avalanche-prone terrain"; publishers accept no liability for direct or indirect damages as far as legally permissible — [White Risk ToS](https://content.whiterisk.ch/en/tos-and-privacy)
- SLF bulletin: using SLF information "does not relieve users of their obligation to assess the avalanche situation for themselves on the ground and to act accordingly" — [SLF: capabilities and limitations](https://www.slf.ch/en/avalanche-bulletin-and-snow-situation/about-the-avalanche-bulletin/capabilities-and-limitations-of-the-avalanche-bulletin/)
- Parks Canada: the bulletin is "not intended to be a replacement for the user's decision making process, judgement, experience, and knowledge" — [Parks Canada disclaimer](https://www.parks.canada.ca/pn-np/mtn/securiteenmontagne-mountainsafety/avalanche/avis-disclaimer); US equivalent — [avalanche.org purpose & liability](https://avalanche.org/purpose-liability/)
- A disclaimer may not be sufficient on its own: other laws (e.g., consumer law) can override a disclaimer/liability clause — [LegalVision (general commentary, Australia)](https://legalvision.com.au/app-terms-and-conditions-disclaimers-and-liability-clause/)
- Statistical limits relevant to honesty: per-summit death ratios are not individual probabilities — [globalsummitguide](https://globalsummitguide.com/nanga-parbat-death-rate/); measured effects of experience and commercial status on survival are not significant — [Westhoff BMJ 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3374484); crowding analysis is only "an initial test" — [Huey 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7449495)
- Technology can itself distort judgement (human-technology factors) — [arXiv 2609.07560](https://arxiv.org/pdf/2609.07560)

### Inferences
- Legitimate uses: route/camp familiarisation, acclimatisation and oxygen-budget planning, team briefings, scenario rehearsal of known accident patterns, pre-mortems, structured logging (health, times, decisions), post-expedition debrief against the plan, displaying professional forecasts alongside the plan.
- Must-not uses: issuing a "go/no-go" or "safe/unsafe" verdict; presenting model fatality probabilities as predictions for a named individual or day; substituting for a contracted meteorologist's forecast, expedition leader/guide judgement, or medical assessment; implying avalanche/serac hazard assessment (no observational basis exists).
- Design consequences: show uncertainty and data provenance per peak (HDB-calibrated vs sparse-data prior); label live weather as model output with source and run time; require acknowledgement screens; keep a decision log that records the human decision-maker; avoid traffic-light summit verdicts (cf. the AspectAvy controversy); get legal review per jurisdiction since disclaimers alone may not protect.

### Gaps
- No case law or regulator guidance specific to mountaineering decision-support software was found; no UIAA/IFMGA statement on digital decision tools retrieved. Skitourenguru's terms not found.
