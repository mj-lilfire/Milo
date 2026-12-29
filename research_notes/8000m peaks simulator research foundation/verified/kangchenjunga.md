# Kangchenjunga, SW (Yalung) Face: verification notes

Research date: 29 Dec 2026 (UTC). Every value in the tables below was read on a page fetched directly in this session (curl through the session proxy). Nothing here comes from search snippets.

Files checked: `summit8000/data/routes/kangchenjunga-sw-face.json`, the `kangchenjunga` entry in `summit8000/data/peaks.json`. Neither was edited.

## Sources fetched and read

| Tag | Page | Notes |
|---|---|---|
| EW-GUIDE | https://explorersweb.com/kangchenjunga-a-climbers-guide/ | ExplorersWeb, 3 Oct 2021, A. Benavides, route described by N. Meroi and R. Benet (no-O2 ascent 2014). Full text read. |
| HDB-PEAK | https://www.himalayandatabase.com/scripts/getpeaklist.php (POST Peak_ID=KANG, form at /Online/getpeak.html) | Himalayan Database Online, data to Spring-Summer 2026 update. |
| HDB-XSTAT | https://www.himalayandatabase.com/scripts/peakxstat.php (POST Peak_ID=KANG, form at /Online/peakxstat.html) | Peak Expedition Statistical Summary, 72 year/season rows 1905-2026 plus Totals row. |
| HDB-MSTAT | https://www.himalayandatabase.com/scripts/peakmstat.php (POST Peak_ID=KANG) | Peak Member Statistical Summary by citizenship, Totals row. |
| HDB-DEAD | https://www.himalayandatabase.com/scripts/peakdead.php (POST Peak_ID=KANG) | Peak Deaths Report, "Death Count = 54". Only aggregates used here, no names. |
| HDB-EXP | https://www.himalayandatabase.com/scripts/getexprecrd.php (POST ExpList=<id>; list from getexplist.php, form at /Online/getexp.html) | All 28 expedition records 2022-2026 fetched (KANG-221-01 ... KANG-261-04). |
| HDB-HOME | https://www.himalayandatabase.com/ | "The data cover all expeditions from 1905 through Spring-Summer 2026". |
| WP-KANG | https://en.wikipedia.org/wiki/Kangchenjunga | Infobox, peak table, climbing history. Tertiary; used as an index. |
| WP-1955 | https://en.wikipedia.org/wiki/1955_British_Kangchenjunga_expedition | Camp table (feet, converted to metres on the page), summit account. |
| EW-70 | https://explorersweb.com/the-70th-anniversary-of-the-first-ascent-of-kangchenjunga/ | 25 May 2025. |
| EW-BAN | https://explorersweb.com/indian-politician-wants-to-ban-climbing-on-sacred-kangchenjunga/ | 4 Jun 2025. |
| EW-1995 | https://explorersweb.com/triumph-and-tragedy-on-kangchenjunga-1995/ | 18 Dec 2025. |
| EW-2026a/b/c | https://explorersweb.com/summits-ahead-on-kangchenjunga-czechs-climb-makalu-ii/ (15 May 2026), https://explorersweb.com/kangchenjunga-summit-push-aborted/ (19 May 2026), https://explorersweb.com/surprise-midnight-summits-on-kangchenjunga/ (20 May 2026) | Spring 2026 season reports. |
| ARN-2022 | https://www.alanarnette.com/2022/05/05/everest-2022-worlds-third-highest-peak-kangchenjunga-sees-multiple-summits/ | 5 May 2022. |
| 8000ERS-2008 | https://www.8000ers.com/cms/download.html?func=startdown&id=184 (PDF "ALL 8000ers - ASCENTS vs FATALITIES", file date 19 Jun 2008) | Historic snapshot only. Site notice forbids republishing its tables; one line cited as a dated data point. |

Not reachable (so everything attributed to them in the JSON stays unverified at source):
- `publications.americanalpineclub.org/articles/12195605400` (AAJ 1956) returns HTTP 301 to `americanalpineclub.org/publications/aaj/kangchenjunga/`, a host this session refuses. Not retried.
- expeditions-unlimited.com, inalto.org, rolwalingexcursion.com, adventure14summit.com, globalsummitguide.com, climbing-history.org mirror: hosts not allowed.
- en.wikipedia.org raw/API endpoints and a second batch of article fetches returned HTTP 429 (rate limit); `List_of_deaths_on_eight-thousanders` and `Eight-thousander` were not read.
- 8000ers.com: no Kangchenjunga route or coordinate page found; only the list/download index.
- alanarnette.com 2026 recap: connection reset.

## Field table

"Current" = value in the JSON today. Result: CONFIRMS / CHANGES / FILLS / NEW.

### Peak record and summit

| Field | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| peaks.json elevationM; summit altM | 8586 | 8586 m | HDB-PEAK | "KANG Kangchenjunga, 8586m, Kangchenjunga-Janak" | CONFIRMS |
| same | 8586 | 8,586 m | EW-GUIDE | "Kangchenjunga (8,586m), the third highest peak on Earth" | CONFIRMS |
| peaks.json lat | 27.7025 | 27.70250 N | WP-KANG infobox (cites Peaklist.org, Jurgalski/de Ferranti/Maizlish) | "27°42′09″N 88°08′48″E / 27.70250°N 88.14667°E" | CONFIRMS lat |
| peaks.json lon | 88.1475 | 88.14667 E | WP-KANG infobox; same figure on WP-1955 | same quote | CHANGES lon by 0.00083 deg (about 80 m). 88.1475 appears on no fetched page |
| alt. coordinate | - | 27.703000 N, 88.1482000 E | WP-KANG peak table, row "Kangchenjunga Main" | "27°42′10.8″N 88°08′53.52″E / 27.703000°N 88.1482000°E" | CONFLICT inside Wikipedia (about 150 m from the infobox point). See Conflicts |
| range | "Kangchenjunga Himal" | HDB region name "Kangchenjunga-Janak"; Wikipedia "a section of the Himalayas, the Kangchenjunga Himal" | HDB-PEAK; WP-KANG | "Its summit lies at 8,586 m (28,169 ft) in a section of the Himalayas, the Kangchenjunga Himal" | CONFIRMS |
| countries | Nepal, India | Main summit on the border | WP-KANG | "with the West and Kangbachen peaks located in Nepal's Taplejung District and the Main, Central and South peaks directly on the border" | CONFIRMS |
| first ascent | (notes: 1955) | 25 May 1955, 14:45 | WP-1955 | "It was 14:45 on 25 May 1955." | CONFIRMS |

### Camp altitudes (SW Face)

HDB camp lists, all "Route1: SW Face", standard route flag set:

| Exped ID (season) | BC | C1 | C2 | C3 | C4 | Quote ("Camp Sites" / "Route Details") |
|---|---|---|---|---|---|---|
| KANG-221-01 (Spr 2022) | 5500 | 6240 | 6350 | 6836 | 7325 | "BC(04/04,5500m),C1(6240m),C2(09/04,6350m),C3(20/04,6836m),C4(06/05,7325m),Smt(07/05)" |
| KANG-221-04 (Spr 2022) | 5500 | 6200 | 6220 | 6900 | 7350 | "BC(21/04,5500m),C1(24/04,6200m),C2(25/04,6220m),C3(07/05,6900m),C4(08/05,7350m),Smt(09/05)" |
| KANG-221-05 (Spr 2022) | 5500 | 6240 | 6220 | 6836 | 7325 | "BC(26/04,5500m),C1(6240m),C2(03/05,6220m),C3(10/05,6836m),C4(11/05,7325m),Smt(12/05)" |
| KANG-221-07 (Spr 2022, no O2, no hired) | 5200 | 6000 | 6000 | 6800 | 7200 | "BC(14/04,5200m),C1(18/04,6000m),C2(19/04,6000m),C3(24/04,6800m),C4(06/05,7200m),Smt(07/05)" |
| KANG-221-08 (Spr 2022) | 5500 | skipped | 6220 | 6836 | 7325 | "BC(11/05,5500m),C2(11/05,6220m),C3(12/05,6836m),C4(13/05,7325m),Smt(14/05)" |
| KANG-221-09 (Spr 2022) | 5500 | 6240 | 6220 | 6836 | 7325 | "BC(06/05,5500m),C1(07/05,6240m),C2(09/05,6220m),C3(10/05,6836m),C4(11/05,7325m),Smt(12/05)" |
| KANG-221-03 (Spr 2022) | - | - | - | - | 7400 | "began his summit push from camp 4 7400m" |
| KANG-231-01 (Spr 2023) | 5200 | - | - | - | 7500 | "BC(20/04,5200m),C1,C2,C3,C4(13/05,7500m),Smt(25/05)" |
| KANG-231-02 (Spr 2023) | 5500 | 6200 | 6200 | 6900 | 7300 | "BC 22/04 5500m / C1 27-28/04 6200m ... C2 06/05 6200m ... C3 12/05 6900m"; "touched C4 7300m" |
| KANG-241-02 (Spr 2024) | 5400 (also 5446, 5600) | 6240 | 6200-6220 | 6836-6900 | 7200 lower, 7250 upper | "BC(18/04,5400m),C2(6200m),C3(6900m),C4(7200m),Smt(27/05,08/06)"; "C4 25/05 7200m (lower C4 site)"; "upper C4 (7250m)" |

| Waypoint | Current min/max/typical | Value found | Source | Quote | Result |
|---|---|---|---|---|---|
| bc | 5100 / 5100 / 5100 | 5,400 m (EW); 5200-5500 m (HDB, 5500 in 6 of 9 records with a figure) | EW-GUIDE; HDB-EXP | "Base Camp (5,400m) to Camp 1 (6,000-6,200m)"; HDB rows above | CHANGES. 5,100 m is on no fetched page (its source inalto.org is unreachable). Proposed 5200 / 5500 / 5500 |
| bc (1955, same site at Pache's Grave) | - | 18,100 ft = 5,500 m | WP-1955 | "Base 18,100 5,500 23 April at Pache's Grave" | supports 5500 |
| c1 | 6000 / 6200 / 6100 | 6,000-6,200 m (EW); 6000, 6200, 6240 (HDB) | EW-GUIDE; HDB-EXP | "Camp 1 (6,000-6,200m)"; "Most teams build their Camp 1 right on the saddle, while others push further and descend to the glacier" | CONFIRMS range; max extends to 6240; typical 6200-6240 not the 6100 midpoint |
| c2 | 6400 / 6400 / 6400 | approx. 6,400 m (EW heading) but 6,200 m tent in the same article; HDB 6000-6350, 6220 in 4 records, 6200 in 2 | EW-GUIDE; HDB-EXP | "Camp 2 (approx. 6,400m)"; "On that 1.5km-long shelf, there is no one spot for Camp 2"; "Looking back from the Italians' tent at 6,200m on the plateau" | CHANGES: single value 6400 is the top of the observed range, not typical. Proposed 6000 / 6400 / 6220 |
| c2 "no fixed site" (name) | yes | yes | EW-GUIDE | "there is no one spot for Camp 2. Rather, each expedition estimates distances and strength, and pitches its tents somewhere on the plateau, fairly close to the face that rises at the end of it" | CONFIRMS |
| c1 and c2 can coincide | - | C1 and C2 at same altitude; C1 often skipped | HDB-EXP KANG-231-02, KANG-241-02 | "C1 and C2 were at the same altitude"; "team never slept at C1" | NEW |
| c3 | 6800 / 7200 / 7150 | 6,800-7,200 m (EW); HDB 6800, 6836 (x4), 6900 (x3) | EW-GUIDE; HDB-EXP | "Camp 2 to Camp 3 (6,800-7,200m)"; "We pitched our Camp 3 well up the Great Shelf, but other expeditions had set theirs lower down, at about 6,800m" | CONFIRMS range. CHANGES typical: 7,150 m (Rolwaling Excursion, unreachable) is not supported; all 8 HDB records 2022-2024 with a figure sit at 6800-6900. Proposed typical 6850 |
| c4 | 7500 / 7600 / 7550 | EW heading 7,500-7,600 m but body text "usually around 7,400m"; HDB 7200-7500, 7325 in 4 records | EW-GUIDE; HDB-EXP | "Camp 3 to Camp 4 (7,500-7,600m)"; "it's just walking until Camp 4, which is usually around 7,400m. Although Meroi and Benet pitched their higher camp some 200m higher" | CHANGES. Proposed 7200 / 7600 / 7350. 7,550 m (Adventure 14 Summit, unreachable) not supported |
| c4 has lower and upper sites | - | lower 7200, upper 7250 (2024) | HDB-EXP KANG-241-02 | "C4 25/05 7200m (lower C4 site)"; "The reason why they summited from lower C4 was that the Sherpas did not want to move to upper C4" | NEW |
| number of high camps | "3-4" (season.notes) | 4 in 22 of 25 records with a count; 3, 2 and 1 for speed ascents | HDB-EXP (HiCamps field) | "High Camps 4"; KANG-231-05 "BC(16/05),C2(16/05),C4(17/05),Smt(18/05)" | CONFIRMS, refine: 4 is standard, fewer only on fast pushes |
| Great Shelf altitude (flag "gap") | not sourced | about 7,200 m (SE end) to 7,800 m (NW end); "around 7,500 m" | WP-1955; WP-KANG | "the Great Shelf - a snow shelf cutting across the Yalung Face from about 23,500 feet (7,200 m) in the southeast to 25,500 feet (7,800 m) in the northwest"; "a large sloping plateau at around 7,500 m (24,600 ft), covered by a hanging glacier" | FILLS gap (tertiary source) |
| Gangway altitude (flag "gap") | not sourced | foot about 7,700 m; midpoint about 8,200 m | WP-1955 camp table | "Camp 5 25,300 7,700 13 May ledge below ice cliff at foot of 'Sickle' and 'Gangway'"; "Camp 6 26,900 8,200 24 May small site dug out halfway up 'Gangway'" | FILLS gap (tertiary source) |
| Summit couloir | - | 700 m long, 45-50 deg | EW-GUIDE | "You start up a 700m-long couloir of 45-50º hard snow leading to the rocky face" | NEW |
| Summit feature | - | 10 m tower with flat granite platform | EW-GUIDE | "It's a 10m-tall tower ending in a flat granite platform" | NEW |
| Snow-to-rock transition | - | about 8,350 m | HDB-EXP KANG-221-05 | "Fixed rope: 100m on the descent around 8350m (where snow turns to rock)" | NEW |

Section name check: the JSON calls c1-to-c2 "(shelf)" and c3-to-c4 "(Great Shelf)". EW uses "plateau"/"shelf" for the C1-C2 glacier plateau and reserves "Great Shelf" for the plateau above the serac barrier where C3/C4 sit. Consistent with the JSON.

### Section hazards

| Section | Current hazards | What the fetched pages say | Source / quote | Result |
|---|---|---|---|---|
| bc-to-c1 | avalanche 2, serac 2 (editorial placement) | Route deliberately avoids the icefall; 700 vertical m of snow ramps to 50 deg; then a 200 m descent from the saddle to the glacier | EW-GUIDE: "The route goes up the slopes on the west in order to avoid the Kangchenjunga Glacier's icefall. 'There are 700 vertical metres of medium-difficult terrain, mainly steep (up to 50º) snow ramps'"; "From that point, there are some 200 vertical meters to go, back down to the Kangchenjunga Glacier" | CHANGES: serac not supported here; "fall" (steep snow) is. Avalanche on these slopes: 1955 account reports "the depth of snow and the severe avalanches" between Camp 1 and Camp 2 after storm (WP-1955), so avalanche after snowfall is supported |
| c1-to-c2 | avalanche 2, serac 2 | Flat, crevassed plateau | EW-GUIDE: "The next section crosses an immense plateau, on flatter yet crevassed terrain" | CHANGES: crevasse is the stated hazard; serac not stated |
| c2-to-c3 | avalanche 2, serac 2 | Serac barrier 6,200-7,200 m, climbed in 30-50 m steps; a large crevasse opened near lower C3 in 2024 | EW-GUIDE: "The hardest parts are where seracs cannot be avoided and must be climbed"; "these sections are short: 30 to 50m each. They form a sort of gigantic stair from 6,200 to 7,200m". HDB KANG-241-02: "next to lower C3 there was a big crevasse which had opened a few weeks earlier" | CONFIRMS serac here; add crevasse |
| c3-to-c4 | exposure 2 (whiteout navigation), altitude 2 | Easiest section; navigation in whiteout; crevasses on the Shelf | EW-GUIDE: "The route from Camp 3 to Camp 4 is the easiest of the whole climb"; "This is no problem in good weather, but difficult in a whiteout, both on the way up and on the way down"; "it was inside a crevasse". HDB KANG-241-02 (descent, about 7,600 m): "he saw the trail and a big crevasse" | CONFIRMS |
| summit-day altitude note "Over 1,000 m of gain above about 7,600 m" | - | Gain is about 1,000 m only from a 7,600 m camp; from the usual 7,200-7,400 m C4 it is about 1,190-1,390 m | EW-GUIDE: "it's nearly 1,000 vertical metres from the summit down to Camp 4"; HDB C4 altitudes above | CHANGES wording |
| summit-day exposure note "wrong-couloir route-finding errors occurred in 2022" | 2022 | 2012 (wrong couloir, three climbers on the central point); 2022 (team lost the way twice, turned at 8,400 m); 2023 (rope-fixing team took wrong turn in the Gangway, reached 8,100 m) | EW-GUIDE: "returned with him to Kangchenjunga in 2012 ... On summit day, the two Italians and Colibasanu chose the wrong couloir. Peter Hamor reached the main summit, while the other three found themselves on the lower central point". HDB KANG-221-01: "The team led by Mingma G lost the way twice, but when they found the way it was already too late. They turned back at about 3 pm". HDB KANG-231-02: "the crew took the wrong turn in the Gangway starting on the 2003 route ... reaching a high point of 8100m" | CHANGES: the guide's wrong-couloir event is 2012, not 2022; 2022 and 2023 are separate documented navigation errors |
| summit-day terrain | fall 2 | Mainly rock with ice and mixed; several Grade III passages; descent technical and exposed | EW-GUIDE: "The imposing last section of Kangchenjunga is mainly on rock, with some ice and mixed sections"; "There are several Grade III passages"; "It's demanding, technical, and exposed, especially if there are no fixed ropes" | CONFIRMS; supports raising fall to 3 (editorial) |
| summit-day rockfall/icefall | not listed | Climber struck by ice on ascent and by a rock after a 30 m tumble at about 8,400 m (non-fatal, 9 May 2022) | HDB KANG-221-04: "On the ascent Boogaard was hit by a piece of ice in his left eye"; "at about 8400m, Boogaard tumbled down for about 30m. He was followed by a rock that also tumbled down and hit him in the face" | NEW: rockfall hazard on summit day |
| summit-day cold | cold 3 | Frostbite on summit pushes; 2 deaths 2019 coded Exposure/Frostbite at 8,300 and 8,450 m | HDB KANG-221-01: "got frostbitten during the first summit push"; KANG-221-07: "turned back due to coldness and light frostbite"; HDB-DEAD rows "Exposure/Frostbite (8450m)", "Exposure/Frostbite (8300m)" | CONFIRMS |
| summit-day wind | not listed | Wind stopped the 14-18 May 2026 push; rope fixers turned at 8,200 m | EW-2026b: "strong winds above 7,000m cut this attempt short, forcing everyone to descend"; "has turned around at 8,200m" | NEW: wind hazard |
| summit-day benightment | "documented" | Arrivals back at C4 at 6 pm, midnight, and a forced bivouac at 7,600 m | EW-GUIDE: "It's not uncommon for climbers to reach Camp 4 at night"; HDB KANG-221-04: "They reached C4 at midnight"; KANG-241-02: "forced me to stop for a night bivouac at 7600m" | CONFIRMS |
| HACE/HAPE | altitude 3 | 2 members with cerebral oedema at about 8,000 m (9 May 2022, both recovered); pulmonary symptoms at BC | HDB KANG-221-04: "reached about 8000m; however, they both had cerebral edema and descended at about 3 am"; "two days later he woke up with pink foam on his mouth" | CONFIRMS |

Death profile, whole peak, all routes, 1905-2026 (HDB-DEAD, "Death Count = 54"; my tally of the "Cause of Death" column): Fall 24, Avalanche 8, AMS 7, Illness (non-AMS) 4, Disappearance 3, Exhaustion 3, Exposure/Frostbite 2, Other 2, Falling Rock/Ice 1. By altitude in that column: 26 at or above 8,000 m, 4 at 7,000-7,999 m, 22 below 7,000 m, 2 with no altitude. 16 of the 54 had summited ("Smt = Y"). 42 of 54 are marked "Oxy = No".

Deaths 2013-2026 (date, cause, altitude only): 20 May 2013 five deaths, all after summiting (Fall 7600 m, Fall 8000 m, Fall 8200 m, Fall 8300 m, Exhaustion 8300 m); 15-16 May 2019 three (Disappearance 8560 m at 18:30, Exposure/Frostbite 8450 m, Exposure/Frostbite 8300 m); 5 May 2022 one (AMS 8200 m); 25 May 2023 one (AMS 8400 m, after summiting, no oxygen); 10 May 2025 one (Exhaustion 7800 m). None in 2024 or 2026. All 11 at or above 7,600 m, which supports the JSON's statement that the summit day dominates accidents. It does not support placing avalanche/serac severity 2 on the lower sections from recent data: none of the 8 avalanche deaths falls in 2010-2026.

### Timings

| Field | Current | Value found | Source | Quote | Result |
|---|---|---|---|---|---|
| summitDay.typicalStart | null | 6 pm to 9 pm from C4 the evening before (commercial, with O2); midnight (2014, no O2) | HDB-EXP; EW-2026c; EW-GUIDE | KANG-221-01: "started their summit push at 9 pm"; KANG-221-05: "left for the summit at 8:30 pm"; KANG-221-04: "left at 6 pm on 08/05 and the second summit team ... left at 8 pm"; KANG-221-07: "Summit team left C4 at 9 pm on 6 May"; KANG-241-02: "From upper C4 everyone started summit push at 6 pm"; "the team left C4 at 6:55 pm"; EW-2026c: "departed from Camp 4 at approximately 6:30 pm on May 19"; EW-GUIDE: "We left at midnight" | FILLS |
| C4 to summit, with O2 | not held | about 7 to 16 h (9 pm to 4:07-7:23 am; 8:30 pm to 7:30 am; 6/8 pm to 8:00-10:25 am; 6 pm to 9:30-10:30 am or 12:25 pm) | HDB-EXP | KANG-221-01: "between 4:07 am to 7:23 am, entire team ... made it to summit"; KANG-221-05: "Smt 12/05 by all members and Sherpas at 7:30 am"; KANG-221-04: "at 8 am ... at 8:54 am ... at 9:55 am ... at 10:25 am"; KANG-241-02: "at 9:30-10:30 am ... at 12:25 pm" | NEW |
| C4 to summit, no O2 | not held | 16 to 21 h | HDB-EXP | KANG-221-07: "left C4 at 9 pm on 6 May. Colibansanu summited at 13:15 on 7 May"; KANG-241-02: "started from 7200m at 6:55 PM and, after climbing all night, reached the highest point of Kanchenjunga 20 hours later (last 100 vertical m took us 5 hours)"; KANG-221-03: "about 8:30 pm local time ... began his summit push from camp 4 7400m ... At about local time 5:17 pm, he arrived his highest point" | NEW |
| summitDay.hoursRoundTrip | 15-20 | 18 h C4-summit-C4 (2014, no O2, no fixed rope). With O2: left 8:30 pm, summit 7:30 am, in C2 (not C4) by about 7 pm = 22.5 h to C2; left 9 pm, summit 7 am, in BC 8 pm = 23 h to BC. Slow/injured parties 28-30 h back to C4 | EW-GUIDE; HDB-EXP | EW: "We left at midnight and we came back from the summit to our C4 tent at 6 pm"; KANG-221-05: "descended to C2, where they arrived at about 7 pm"; KANG-221-01: "descended to BC, where they arrived at 8 pm"; KANG-221-04: "They reached C4 at midnight" (left 6-8 pm the previous day) | CONFIRMS 15-20 h as a C4-to-C4 range (one exact data point, 18 h). The operator page behind 15-20 h is unreachable. The 10-14 h alternative is not supported by any fetched page |
| summitDay.turnaround | null | No stated standard. Observed: turned at about 3 pm at 8,400 m (26 Apr 2022); 1955 pair set 15:00 as the latest summit time; summits as late as 14:45 and 17:17 led to a bivouac / near collapse | HDB-EXP; WP-1955 | KANG-221-01: "They turned back at about 3 pm and descended to C4"; WP-1955: "they had to reach the summit by 15:00 to avoid an emergency bivouac on the way down" | STILL NULL (no operator practice read); observations recorded as a flag |
| bc-to-c1 | null | no time found; 700 vertical m then 200 m down | EW-GUIDE | see hazards | STILL UNVERIFIED |
| c1-to-c2 hoursUp | null | 30-40 min when C1 and C2 are both at 6,200 m | HDB-EXP KANG-231-02 | "From C1 to C2 is a very short distance, needing 30-40 minutes of climbing only" | FILLS (single report; applies to the low-C2 layout only) |
| BC to C3 direct | not held | about 8 h (acclimatised, summit push) | HDB-EXP KANG-221-01 | "the team left BC on 05/05 and ascended directly to C3. They took about 8 hrs to get there" | NEW |
| C3 to C4 | null | no hours found; same-day C3 to C4 arriving early afternoon | HDB-EXP KANG-221-05; KANG-221-01 | "Team reached C4 at about 1 pm on 11/05"; "On 06/05 they reached C4 in the afternoon" | STILL UNVERIFIED as hours |
| descent C4 to BC | null | 5 h (one strong climber); summit to BC same day is done | HDB-EXP KANG-241-02 | "Oswald descended to BC from C4 in 5 hours"; "Others summitted between 9:30 and 10:30 am, and down to BC same day" | NEW |
| approach | not held | 5-6 days trek, or helicopter to BC (from Seram/Tseram) | EW-GUIDE; HDB-EXP | "it still takes five to six days to reach Base Camp"; "Groups now skip the walk and take a helicopter to Base Camp instead"; HDB "Approach: Helicopter to BC" | NEW |
| push length BC to summit | not held | 2-4 days (3 nights typical: C2, C3, C4); 2026 climber planned "four to six days" | HDB-EXP; EW-2026a | KANG-221-08: "BC(11/05,5500m),C2(11/05,6220m),C3(12/05,6836m),C4(13/05,7325m),Smt(14/05)"; EW: "would need four to six days to reach the top" | NEW |
| expedition length | not held | BC arrival to summit 16-39 days for full expeditions (33, 18, 16, 23, 35, 39); 3-6 days for pre-acclimatised arrivals | HDB-EXP (Smt/HP Days field) | "Smt/HP Days 33" (KANG-221-01), 18, 16, 23, 35, 39 | NEW |

### Season and summit window

| Field | Current | Value found | Source | Quote | Result |
|---|---|---|---|---|---|
| season.main | "spring (March-May)" | Spring; BC arrivals 4-26 April, summits in May, exceptionally early June | HDB-EXP | BC dates above; summit dates below | CHANGES months: no fetched record shows March activity on the mountain; activity is April-May |
| share of activity in spring | - | 169 of 204 expeditions; 711 of 741 ascents (425 member + 286 hired) | HDB-XSTAT (my sum of the per-season rows; Totals row: "Totals 204 136 66.7 1413 1327 936 449 292 37 17") | row examples: "2025 Spr 6 6 100.0 79 77 93 59 57 1 0" | NEW. Autumn: 29 expeditions, 27 ascents, last autumn attempts 2021 (2 expeditions, 0 summits). Winter: 3 expeditions, 3 ascents. Summer: 3 expeditions (1905-1931), 0 ascents |
| season.summitWindow | null | 2022: 5, 7, 9, 12, 14 May. 2023: 18, 25 May, 1 June. 2024: 27 May, 8 June. 2025: 10, 18, 19-20, 23, 24 May. 2026: 20, 23, 26 May | HDB-EXP "Camp Sites" lines | "Smt(05/05,12/05)"; "Smt(25/05,01/06)"; "Smt(27/05,08/06)"; "Smt(10,18,24/05)"; "Smt(19-20/05)"; "Smt(20,23,26/05)" | FILLS: earliest 5 May, latest 8 June, 17 of 19 distinct summit days fall 5-27 May (the others: 1 June 2023, 8 June 2024) |
| 2026 season detail | - | first summits just after midnight 20 May 2026; earlier push 14-18 May stopped by wind | EW-2026c; EW-2026b | "reached the top of 8,586m Kangchenjunga just after midnight"; "From May 14 to 18, our small group attempted to summit Kangchenjunga, but strong winds above 7,000m cut this attempt short" | cross-checks HDB 20 May 2026 |
| weather windows | - | rare in the region | EW-2026b | "the next suitable weather window. 'Something that is, generally speaking, a rare occurrence in the Kangchenjunga region,'" | NEW (qualitative) |
| historic autumn/winter | - | autumn 1995 ascents 5 and 14 Oct; first winter ascent 11 Jan 1986 | EW-1995; WP-KANG | "On October 14, they summited via Loretan's route in six hours"; "First winter ascent 11 January 1986" | context |
| permits | - | 68 foreign permits spring 2022; 78 spring 2025 | ARN-2022; EW-BAN | "Nepal issued 68 permits to foreigners for Kanchenjunga, 8586-meters, this spring"; "78 permits were granted to foreigners this season" | NEW |

### Oxygen and fixed rope

| Field | Current | Value found | Source | Quote | Result |
|---|---|---|---|---|---|
| oxygen.typicalUse | null | Used climbing by 23 of the 24 successful 2022-2026 records ("O2 Climbing / Used" ticked); one team none. Start point varies: C2, C3 or C4 | HDB-EXP | KANG-221-01: "Taken and used from C4 to top to C4 by Khan / Taken and used from C2 to top by others"; KANG-221-05: "Oxygen: Taken and used from C3 to top to C3 by members and Sherpas"; KANG-221-04: "Oxygen: Taken and used from C4 to top to C4 by members and Sherpas" | FILLS. Flow rates not found |
| no-O2 ascents exist | - | yes (2014 guide authors; 2022 Slovak-Romanian team; 2024 ski team) | EW-GUIDE; HDB-EXP | "All their attempts were without supplementary oxygen"; "The whole expedition was executed without supplementary oxygen and without personal support from Sherpas" | context |
| fixedRope bc-to-c1 | null | fixed by larger teams | EW-GUIDE | "Sherpas with bigger teams always fix that section" | FILLS true |
| fixedRope c2-to-c3 | null | steeper serac steps fixed | EW-GUIDE | "Commercial teams fix the steeper sections" | FILLS true |
| fixedRope c3-to-c4 and summit day | null | In commercial seasons rope runs from C4 to the top (and in 2014 "all the way down from Camp 4"); 5,000-6,000 m of rope in all. But fixing is often late or incomplete: 2022 new rope only to 8,400 m with old rope above; 2024 fixed only to 7,500-7,700 m until 8 June; 2026 fixing stopped at 8,200 m on 18 May | EW-GUIDE; HDB-EXP; EW-2026b | "there were ropes all the way down from Camp 4, probably 5,000 to 6,000m of rope in all"; "Pioneer only fixed to 8400m. The rest was from the previous year"; "Ropes were fixed only to 7600-7700m"; "has turned around at 8,200m" | FILLS true for summit-day with a flag that completeness is season-dependent. c1-to-c2 not stated |
| HDB "Fixed Rope (m)" field | - | 0 in all 28 records (field not populated) | HDB-EXP | "Fixed Rope (m)" value 0 | no data |

### Tradition of stopping short of the true summit

| Claim | Source | Quote | Result |
|---|---|---|---|
| 1955 party stopped about five feet below the top by agreement with Sikkim | WP-1955 | "the climbers deliberately stopped about five feet below the summit"; "the actual summit was just 20 feet (6 m) away and five feet (1.5 m) higher up" | CONFIRMS the tradition's origin |
| The promise | WP-KANG | "They stopped just short of the true summit, keeping a promise given to Tashi Namgyal, the Chogyal of the Kingdom of Sikkim, that the top of the mountain would remain inviolate" | CONFIRMS (WP-1955 says the compromise was reached with the Dewan, i.e. prime minister; see Conflicts) |
| Practice later abandoned by most | EW-BAN | "For years, subsequent expeditions followed that tradition, but this sign of respect was eventually abandoned. Nowadays, climbers focus instead on ensuring that they reach the true summit of Kangchenjunga, which is easy to mistake for other points on its jagged ridge" | NEW: the tool must not assume modern parties stop short |
| Some still stop short | EW-GUIDE | "Some climbers diplomatically stay away from this highest point, out of respect for the people of Sikkim, for whom the mountain is sacred. 'I stopped just a couple of steps before the highest point,' said Meroi" | NEW |
| Sikkim side closed | EW-BAN; WP-KANG | "Climbing Kangchenjunga from the Sikkim route has not been an option since 2000, when all ascents from Sikkim were officially banned"; "The Indian side of the mountain is off limits to climbers" | NEW (fills the notes gap on Sikkim-side status) |
| 2025 call to extend the ban to Nepal routes | EW-BAN | "Tamang wants the ban to extend to the entire mountain, including the routes in Nepal, not just from Sikkim. While the measure is unlikely to succeed" | NEW (access-risk flag) |
| Summit identification risk | EW-GUIDE; EW-BAN | "the other three found themselves on the lower central point"; "easy to mistake for other points on its jagged ridge" | supports the route-finding hazard |

### Totals with source date

| Metric | Current notes value | Value found | Source and date | Quote | Result |
|---|---|---|---|---|---|
| Deaths, main peak, all routes | 54 (climbing-history.org mirror) | 54 (37 members + 17 hired) | HDB-DEAD, HDB-XSTAT; data through Spring-Summer 2026 update | "Death Count = 54"; "Totals 204 136 66.7 1413 1327 936 449 292 37 17" | CONFIRMS |
| Ascents, main peak | 682 "summits" | 741 ascents (449 member + 292 hired) | HDB-XSTAT, HDB-MSTAT; through Spring-Summer 2026 | same Totals row; HDB-MSTAT "Totals 1180 177 1112 159 384 65 292 32 5 17" (384 M + 65 F = 449) | CHANGES: 682 does not match the primary source. Likely an older snapshot or a different counting rule on the mirror; 741 minus the 2025 and 2026 ascents (116 + 46) is 579, so 682 is not simply a one-season lag. See Conflicts |
| Expeditions | - | 204 total, 136 successful (66.7%) | HDB-XSTAT | Totals row | NEW |
| Members above BC | - | 1,327 members, 936 hired | HDB-XSTAT | Totals row | NEW |
| Deaths per 100 ascents (my arithmetic) | 7.9 | 54 / 741 = 7.3 | derived | - | CHANGES. Member death rate above BC: 37 / 1,327 = 2.8%; hired 17 / 936 = 1.8% |
| Recent era 2019-2026 (my sum of rows) | - | 366 ascents (174 member + 192 hired), 6 deaths, all members | HDB-XSTAT rows 2019 Spr to 2026 Spr | "2019 Spr 6 6 100.0 33 30 41 28 39 3 0"; "2022 Spr 10 10 100.0 69 66 71 44 46 1 0"; "2023 Spr 5 4 80.0 45 44 53 17 19 1 0"; "2024 Spr 3 1 33.3 36 34 42 5 6 0 0"; "2025 Spr 6 6 100.0 79 77 93 59 57 1 0"; "2026 Spr 3 3 100.0 36 35 43 21 25 0 0" | NEW |
| Historic snapshot | - | 209 ascents, 40 deaths, 8 on descent | 8000ERS-2008 (file date 19 Jun 2008) | "KANGCHENJUNGA 209 8 3,83 40 19,14" | context only; superseded |
| Pre-1995 | - | 122 summiters before autumn 1995, 52 without oxygen; 33 deaths by Feb 1995 | EW-1995 (citing HDB) | "From then until the start of autumn 1995, 122 climbers had summited the mountain. Of those, 52 did so without supplemental oxygen"; "By February 1995, 33 people had died on its slopes" | context |

Note: HDB peak ID KANG is the main summit only. Yalung Kang (West), Central and South have their own peak IDs and are not in these totals. HDB data are not open-licensed; reuse of extracts needs consent and credit to "The Himalayan Database".

## Conflicts between sources

1. Summit coordinates. Wikipedia infobox (citing Peaklist.org): 27°42′09″N 88°08′48″E = 27.70250, 88.14667. Wikipedia's own peak table, "Kangchenjunga Main": 27.703000, 88.1482000. About 150 m apart. The JSON holds 27.7025, 88.1475, whose longitude matches neither. No primary survey source (Survey of Nepal/India, 8000ers.com, Peakbagger) was reachable. Neither value should be marked verified until checked against the terrain model.
2. Base Camp altitude. 5,400 m (EW-GUIDE), 5,500 m (most HDB records and the 1955 table), 5,200 m (two HDB records), 5,446 m and 5,600 m (two reporters in the same 2024 HDB record). The JSON's 5,100 m is 100-400 m below all of them.
3. Camp 4 altitude inside one article. EW-GUIDE heading "Camp 3 to Camp 4 (7,500-7,600m)" and "Summit day (7,600m to 8,586m)" against its body text "Camp 4, which is usually around 7,400m". HDB 2022-2024 records give 7,200-7,500 m, mostly 7,325-7,350 m. The headings describe the authors' own high camp ("some 200m higher"), not the usual site.
4. Camp 2 altitude. EW heading "approx. 6,400m" against the authors' own tent "at 6,200m on the plateau" and HDB 6,000-6,350 m.
5. Camp 3 typical. Operator figure 7,150 m (unreachable) against eight HDB records at 6,800-6,900 m. EW says both are used.
6. Total ascents. 682 (research notes, third-party mirror, snapshot date unknown) against 741 (Himalayan Database Online, Spring-Summer 2026). Deaths agree at 54.
7. Fatality rate claim. WP-KANG: "Since the 1990s, more than 20% of people have died while climbing Kanchenjunga's main peak". HDB gives 37 member deaths in 1,327 members above base camp over the whole record (2.8%) and 54 deaths per 741 ascents (7.3 per 100). The Wikipedia sentence is not supported and should not be used.
8. Who received the 1955 promise. WP-KANG: the Chogyal, Tashi Namgyal. WP-1955: Evans "went to Gangtok to visit the Dewan (prime minister) with whom he reached a compromise". EW-70: "as Evans had promised the Sikkimese prime minister".
9. How far short. "about five feet below the summit" (WP-1955 text), "to within 10 ft of the summit" (Doug Scott, quoted on WP-1955), "some meters short" (EW-BAN).
10. Second ascent. WP-KANG lists the 1979 North Ridge climb as "The third ascent"; EW-70 places the second ascent in spring 1977 by an Indian Army team from Sikkim. Consistent with each other; noted because some sources call 26 May 1955 the second ascent.
11. Summit-day wrong couloir year. The JSON says 2022 citing EW-GUIDE; that article (published 2021) describes 2012. HDB separately documents navigation errors in April 2022 and May 2023.
12. 1995 "Camp 2 at 7,200m" (EW-1995) uses a different camp numbering (two-camp alpine push), not the commercial numbering.

## Still unverified, and why

- Waypoint lat/lon for BC, C1, C2, C3, C4: no fetched page gives coordinates for any camp. They remain general-knowledge placements; `positionVerified` must stay false.
- Summit lat/lon: two Wikipedia values disagree (conflict 1); no primary geodetic source reachable.
- Camp-to-camp times BC to C1, C2 to C3, C3 to C4, and all `hoursDown`: no fetched page states them. Only BC to C3 direct (about 8 h), C1 to C2 (30-40 min, low-C2 layout) and C4 to BC descent (5 h) were found.
- Turnaround time: no operator or guide statement found. Only two observations (3 pm turn-back in 2022; 15:00 cut-off in 1955).
- Oxygen flow rates and cylinder counts: not found.
- Fixed rope on c1-to-c2 and c3-to-c4 as separate statements, and metres per section: not found beyond "5,000 to 6,000m of rope in all" (2014).
- The 15-20 h figure as an operator statement (expeditions-unlimited.com) and the 10-14 h alternative (globalsummitguide.com): hosts refused; only the EW 18 h data point supports the range.
- BC 5,100 m (inalto.org), C3 7,150 m (rolwalingexcursion.com), C4 7,550 m (adventure14summit.com): hosts refused; none of the three figures appears on any page read.
- AAJ 1956 description of the Gangway and Sickle: publications.americanalpineclub.org redirects to a refused host. The Gangway/Sickle description here rests on Wikipedia's 1955 expedition article (which cites Evans and Band).
- Hazard severities 1-3: editorial encodings; no source gives a severity scale.
- Technical grade for the route: only "several Grade III passages" on the summit rock (EW-GUIDE). No overall alpine grade found.
- Cause-of-death split for the SW Face alone: HDB-DEAD covers all routes on the main peak; route attribution would need each expedition record.
- Why the mirror's 682 differs from HDB's 741: mirror not reachable.
- 8000ers.com per-peak ascent list for Kangchenjunga (cited by Wikipedia as "List of Kangchenjunga ascents", 2008): not located on the reachable index.
- Weather thresholds for the summit window (wind speed, jet-stream timing): nothing Kangchenjunga-specific read.
