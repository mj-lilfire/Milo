# Cho Oyu (Northwest Ridge / West Face, Tibet) - verification notes

Read date: 2026-12-29 (UTC). Every value below was read on a fetched page (curl through the session proxy). "HDB" = the official Himalayan Database Online at www.himalayandatabase.com; its home page states "The data cover all expeditions from 1905 through Spring-Summer 2026". "EW" = explorersweb.com. "ARN" = alanarnette.com.
Rows marked *computed* are my arithmetic over rows of a fetched HDB report, not a figure printed on the page.
No death on Cho Oyu is recorded by HDB after spring 2019, so the 2023-onward naming rule has nothing to apply to here; no dead person is named in this file in any case.

## Pages read

| Key | URL | What it is |
|---|---|---|
| HDB-HOME | https://www.himalayandatabase.com/ | coverage statement |
| HDB-XSTAT | https://www.himalayandatabase.com/scripts/peakxstat.php (POST Peak_ID=CHOY; form at /Online/peakxstat.html) | Peak Expedition Statistical Summary, all years and seasons, 110 season rows 1952 to autumn 2025 |
| HDB-DEAD | https://www.himalayandatabase.com/scripts/peakdead.php (POST Peak_ID=CHOY) | Peak Deaths Report, "Death Count = 52" |
| HDB-SMTR | https://www.himalayandatabase.com/scripts/peaksmtr.php (POST Peak_ID=CHOY, 2014-2025, Season=3 autumn) | Peak Ascents Report, "Ascent Count = 739" |
| HDB-EXP | https://www.himalayandatabase.com/scripts/peakexp.php (POST Peak_ID=CHOY, 2014-2025) | Peak Expeditions Report, "Expedition Count = 161" |
| HDB-rec | https://www.himalayandatabase.com/scripts/getexprecrd.php (POST ExpList=CHOYyysnnYYYY) | Expedition records read: CHOY-143-10, -143-22, -143-28 (2014); -163-01, -163-05, -163-06 (2016); -183-01, -183-03, -183-04 (2018); -193-04 (2019); -233-01, -233-03 (2023); -243-03, -243-05, -243-06, -243-07 (2024); -253-05, -253-06 (2025) |
| EW-ROUTES | https://explorersweb.com/cho-oyus-climbing-routes-from-tibet/ | 23 Sep 2024, route history from Tibet |
| EW-RULES1 | https://explorersweb.com/teams-to-climb-cho-oyu-with-some-strict-rules/ | 12 Sep 2024 |
| EW-RULES2 | https://explorersweb.com/a-look-at-ctma-rules-for-everests-north-side-shisha-pangma-and-cho-oyu/ | 18 Sep 2024 |
| EW-SNOW | https://explorersweb.com/avalanche-risk-high-on-8000m-peaks-after-heavy-snowfall/ | 30 Sep 2024 |
| EW-FIX | https://explorersweb.com/rope-fixers-summit-cho-oyu/ | 4 Oct 2024 |
| EW-VISA | https://explorersweb.com/tibet-cho-oyu-teams-received-visas-for-tibet-but-shisha-pangma-cancelled/ | 19 Sep 2025 |
| EW-20251002 | https://explorersweb.com/cho-oyu-dhaulagiri-summits-as-weather-window-closes/ | 2 Oct 2025 |
| EW-20251013 | https://explorersweb.com/autumn-8000m-roundup-failure-on-makalu-and-dhaulagiri-success-on-cho-oyu/ | 13 Oct 2025 |
| EW-CLOSED | https://explorersweb.com/cho-oyu-and-shisha-pangma-closed-again/ | 24 Aug 2026 |
| EW-PERMIT | https://explorersweb.com/mission-almost-impossible-getting-permission-to-climb-in-tibet/ | 4 Dec 2024 |
| EW-SUMMIT | https://explorersweb.com/2017/05/09/cho-oyu-summit-where-is-it-exactly-2017-05-09-60289/ | 9 May 2017, quoting a 2004 feature |
| ARN-CHO | https://www.alanarnette.com/alans-climbs/cho-oyu/ | first-person account of a September 1998 climb with a guided team |
| WIKI | https://en.wikipedia.org/wiki/Cho_Oyu (raw wikitext, ?action=raw) | index; infobox coordinates; summit-plateau footnotes |
| ALP-GUIDE | https://alpenglowexpeditions.com/blog/guide-the-northwest-ridge-on-cho-oyu | guiding company, 1 May 2024; read by the coordinating session on 30 Dec 2026: ABC 5,650 m, Camp 1 6,400 m, Camp 2 7,000 m |
| SATORI | https://www.satoriadventuresnepal.com/trip/cho-oyu-expedition | guiding company, undated; read the same way: ABC 5,700 m, Camp 1 6,400 m, Camp 2 7,100 m, Camp 3 7,450 m in one place and 7,500 m in another |
| HK-ROUTE | https://himalayaking.com/blogs/cho-oyu-expedition-route-explained-base-camp-to-summit | guiding company, undated; read the same way: Camp 2 7,100 m, Camp 3 7,450 m. Part of the page is copied from another mountain, so it only supports the others |

On 30 Dec 2026 the listed heights of ABC and Camps 1 to 3 were set from these three pages (published plans, not measured) in place of the expedition records in the field table below.

Not reachable: publications.americanalpineclub.org answers every article URL with a redirect to americanalpineclub.org, which this session's network refuses, so no American Alpine Journal page could be read. www.8000ers.com: only the front page was read; the old Cho Oyu page address returned 404 and no Cho Oyu table was found. The six pages listed in the route file's `sources` other than EW-ROUTES and EW-CLOSED (alpenglowexpeditions.com, mountainfyi.com, cs.utah.edu, ai.stanford.edu) are on refused hosts.

## Field table

### peaks.json (cho-oyu)

| Field | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| elevationM | 8188 | 8188 | HDB-rec; EW-ROUTES; WIKI | "CHOY-243-03 Cho Oyu(8188m)"; "At 8,188m, Cho Oyu is the sixth-highest mountain in the world"; "elevation_m = 8188" | confirms |
| elevation (older figure) | - | 8201 m appears in older sources | ARN-CHO; WIKI | "The summit is 26,907 feet or 8,201 meters"; "A 1984 estimate of 8,201 m ... New measurements made in 1996 by the Government of Nepal Survey Department and the Finnish Meteorological Institute ... put the height at 8,188 m" | no change; note only |
| lat | 28.0942 | 28.09417 | WIKI infobox | "coordinates = {{coord\|28\|05\|39\|N\|86\|39\|39\|E\|type:mountain_scale:100000\|format=dms\|display=inline,title}}" and "coordinates_ref = " (empty) | confirms to 4 dp (28 + 5/60 + 39/3600 = 28.09417) |
| lon | 86.6608 | 86.66083 | WIKI infobox | same | confirms to 4 dp. The coordinate carries no citation on Wikipedia, so coordsVerified should stay false; the 309 m gap to the GLO-30 high point is unexplained (see Conflicts) |
| range | Mahalangur Himal | Mahalangur Himal | WIKI | "range = [[Mahalangur Himal]], [[Himalayas]]" | confirms |
| countries | Nepal, China | on the border | EW-ROUTES | "it sits astride the border of Tibet and Nepal" | confirms |

### Route file: waypoints

| Field | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| Chinese (lower) base camp, road head | not a waypoint | 4,800-5,300 m, reached by vehicle from Tingri | HDB-rec 183-01, 193-04, 243-03, 243-07, 253-05; EW-VISA | "CBC(07/09,4800m)"; "BC(11/09,5000m)"; "BC(13/09,4900m)"; "CBC 16/09 5300m Chinese BC"; "Approach: Jeep KTM to Tingri"; "We will spend a couple of days in Tingri and then move to the Chinese [lower] Base Camp" | new: the file has no lower base camp. ARN-CHO gives it as "At 15,500′, BC" (about 4,720 m) |
| Intermediate camp | not a waypoint | 5,400-5,500 m | HDB-rec 183-01, 183-04, 243-07 | "IC(10/09,5425m)"; "IC 09/09 5400m"; "IC 18/09 5500m Army camp (by Jeep)" | new, optional |
| bc.altM (file merges approach base and ABC) | 5650-5700, typ 5700 | ABC 5,650-5,750 m, 5,700 m in 10 of 14 records that give a figure | HDB-rec; EW-RULES2 | "ABC(12/09,5700m)" (193-04); "ABC(09/09,5669m)" (143-10); "ABC(10/09,5650m)" (143-22); "ABC 18/09 5750m" (243-07); "already settled in Advanced Base Camp at 5,700m" | confirms typical 5700; max widens to 5750. This waypoint is the ABC, not the road-head base camp. ARN-CHO: "ABC at 18,500" ft (about 5,640 m) |
| Lake Camp / depot | not a waypoint | 6,000 m | HDB-rec 163-05, 143-22 | "reached lake camp at 6000m"; "IC(1410,6000m)" | new, optional |
| c1.altM | 6400 | 6,400 m in 13 of 14 records that give a figure; one GPS-looking outlier 6,123 m; 20,600 ft in the 1998 account | HDB-rec; ARN-CHO | "C1(18/09,6400m)" (193-04); "C1(14/09,6123m)" (143-10); "there is C1 at 20,600" | confirms 6400 typical; min could be 6280 (20,600 ft) if the 1998 figure is admitted |
| Camp 1.5 (deposit or interim camp above the ice cliff) | not a waypoint | 6,700-6,900 m | HDB-rec 183-01, 183-04, 163-01, 163-06, 143-28 | "C1.5(22/09,6800m)"; "C1.5 18/09 6900m"; "C1.5 15/09 6835m"; "C1.5(21/09,6700m)" | new, optional |
| c2.altM | 7100 | 7,071-7,200 m | HDB-rec | "C2(24/09,7100m)" (193-04); "C2(20/09,7071m)" (143-10); "C2(30/09,7140m)" (163-05); "C2(19/10,7142m)" (143-22); "C2(28/09,7150m)" (183-01); "C2 25/09 7200m" (183-03); "C2(04/10,7200m)" (243-05) | confirms typical 7100; range widens to 7071-7200. ARN-CHO: "a flat section of Cho Oyu at 23,000′" (about 7,010 m) |
| c3.altM | 7400-7500, typ 7400 | 7,350-7,500 m | HDB-rec 163-05, 163-01, 143-10; EW-ROUTES; ARN-CHO | "C3(01/10,7350m)"; "C3 29/09 7350m"; "C3(28/09,7470m)"; "Stangl reached Camp 3 on the normal route at 7,500m"; "Camp 3 at 24,500′" (about 7,470 m) | changes min 7400 -> 7350; max 7500 confirmed |
| c3 usage | implied always used | most teams 2018-2025 used two high camps and went to the summit from Camp 2 | HDB-rec | HiCamps field "2" for 243-03, 243-05, 243-06, 243-07, 253-05, 183-03, 143-28; camp lists "BC(13/09,4900m),ABD(16/09,5700m),C1(30/09,6400m),C2(06/10,7100m),Smt(07/10)"; "Summit team left C2 (7100m) at 12:05 am on 7 Oct" | new flag. Three-camp ascents still occur ("BC,C1,C2,C3,Smt(06/10)", 233-01, 2023). EW-RULES1 still describes "the three high-altitude camps on the normal route" |
| summit.altM | 8188 | 8188 | as above | as above | confirms |
| Summit plateau edge | not a waypoint | about 8,100-8,150 m | HDB-rec 163-01; ARN-CHO | "Mazur reached the plateau at about 8150m and turned back"; "upon reaching the plateau of 26, 600′" (about 8,110 m) | new |
| every waypoint lat/lon except summit | approximate | not found | - | no fetched page states a coordinate for any camp | still unverified |

### Route file: named features

| Feature | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| Ice cliff above Camp 1: altitude | none given | base about 6,700 m, top 6,750-6,800 m | HDB-rec 183-01, 163-05; ARN-CHO | "reached the base of the ice cliff (about 6700m)"; "reached the top of the ice cliff (6750m) during 3rd rotation"; "reached the top of the ice cliff at 6800m on 17 Sept"; "at almost 22,000′ it presented a stiff challenge" (22,000 ft = 6,706 m) | fills: the file had no altitude |
| Ice cliff: height and angle | "150 m ice wall or ... steep 20-30 m climb" | height not confirmed on any fetched page; the HDB base and top figures are 50-100 m apart | HDB-rec; ARN-CHO | as above; "A 30 degree icewall requires you to jumar up fixed ropes" | neither the 150 m nor the 20-30 m wording could be read (source hosts refused). 30 degrees is one 1998 climber's description and reads low for a feature that needs ascenders |
| Ice cliff: historical | - | 1952 party stopped by an ice cliff above 6,650 m | WIKI (cites Hillary 1955) | "stopped due to technical difficulties and avalanche danger at an ice cliff above 6650 m" | supports the altitude |
| Ice cliff: who fixes it | - | CTMA rope team fixes Camp 1 to Camp 2; operators fix above | HDB-rec 243-07; EW-RULES1 | "Chinese fixed from C1 to C2. The rest of the route was fixed by the different operators on the mountain."; "The CTMA team will be in charge of leading the way and fixing ropes up the route." | new |
| Yellow Band: altitude | "about 7,500 m" (from 24,600 ft) | above Camp 3, about one hour's climb from it; one account gives 25,500 ft (about 7,770 m) | ARN-CHO; HDB-rec 163-06 | "Our progress came to a halt after only one hour at the yellow band – a 100′ limestone wall that runs throughout the Himalayas at 25,500′"; "assist her in getting down to C3 (dependent abseil on the Yellow Band)" | conflict with 7,500 m: see Conflicts. It lies above Camp 3 (7,350-7,500 m), so 7,500 m is its lower limit at best |
| Yellow Band: size | none | about 30 m (100 ft) of limestone; one team recorded 400 m of fixed rope for it | ARN-CHO; HDB-rec 183-01 | "a 100′ limestone wall"; "Fixed rope: Yellow Band 400m" | fills |
| Yellow Band: condition | - | can be snow-covered; queues form | HDB-rec 243-07; ARN-CHO | "It was snowy. Yellow band covered in snow."; "The other expeditions were having trouble scaling the wall ... I never really got too cold except while waiting at the yellow band" | new hazard note (queue, cold while waiting) |
| Summit plateau: crossing time | not sourced | 10-20 minutes on hard snow up to 2-3 hours | EW-SUMMIT; WIKI note (Horrell 2014) | "the actual plateau may take up to 2 hours to traverse, down to 20 minutes if the snow is hard and you’re fast"; "Once you reach the plateau there is still missing at least half an hour (depending on the snow conditions) or more to reach the highest point"; "Most of the teams reaching Cho Oyu plateau need more than one hour to reach the summit"; "it took us almost three hours walking on that flat, cold surface before we reached the actual summit"; "they still have to walk for 15 minutes across the summit plateau until they can see the Gokyo Lakes in Nepal" | fills (length in metres not found) |
| True summit: how identified | not sourced | no cairn; prayer flags on the plateau do not mark it; seeing Everest is not sufficient, the usual tests are seeing Everest with Lhotse and Nuptse and, further on, the Gokyo lakes | WIKI; EW-SUMMIT | "It has a broadly flat summit plateau with no [[cairn]] (the traditional [[prayer flag]]s on Cho Oyu's summit plateau do not mark the \"technical\" summit)"; "There is a large plateau and from the lower edge you can see Everest but are most definitely not at the summit, it is still further up the ridge ... you must be able to see Everest AND the lakes of the Gokyo valley, to be on the summit"; "the highest point is a place on the plateau towards its southeastern side from where you finally can see the horseshoe Nuptse-Lhotse-Everest"; "almost everybody leave objects on an ice monticle where the summit is supposed to be" | fills. In cloud none of the visual tests work: "I could see nothing but clouds, even if the sky was clear on the plateau itself" |

### Route file: sections, hazards and timings

| Field | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| lower BC to ABC | none | about 6 h, 15 miles, on foot with yaks (1998); a road now reaches an intermediate camp | ARN-CHO; HDB-rec 243-07 | "It took about six hours to trek the 15 miles to ABC at 18,500"; "IC 18/09 5500m Army camp (by Jeep)" | new, single report |
| bc-to-c1 hoursUp | null | 3-5 h plus about 1 h for the final scree slope | ARN-CHO | "It takes 3 to 5 hours over very rocky terrain in which you carry heavy loads ... The 1,000 scree hill takes another hour to overcome." | fills-null (single 1998 report, load-carrying). Whether the hour is inside the 3-5 h is not clear from the text, so 3-6 h |
| bc-to-c1 hazards | [] | loose scree slope, icy after snowfall; avalanche deaths recorded at 6,000 m | ARN-CHO; HDB-DEAD | "a steep hill appears covered with tiny, gravel sized pebbles that move with each step. If it had snowed, they are covered with ice."; "2000 Aut Sep 20 ... Avalanche (6000m)" (three rows) | fills. HDB does not say on which route the 2000 avalanche happened |
| c1-to-c2 hoursUp | null | no number: "most of the day" | ARN-CHO | "The climb from C1 to C2 is the most difficult technically on Cho Oyu. It requires most of the day" | stays null |
| c1-to-c2 hazards | fall on ice cliff | adds avalanche after heavy snowfall, and crevasses near Camp 2 | EW-SNOW; HDB-rec 243-03; HDB-DEAD | "the mountain is loaded with two meters of fresh snow. Guides still have to fix ropes on the upper sections of the route and will likely have to re-fix some areas between Camp 1 and Camp 2"; "Great conditions after a difficult season with a considerable avalanche hazard"; "2011 Aut Sep 26 ... Avalanche (6400m)"; "2019 Spr Apr 29 ... Crevasse (7200m)"; "2002 Spr May 14 ... Crevasse (6800m)" | new hazards |
| c1-to-c2 fixedRope | true | true | HDB-rec 243-07 | "Chinese fixed from C1 to C2" | confirms |
| c2-to-c3 hoursUp | null | about 4 h | ARN-CHO | "The climb to C3 was not too bad and we arrived in about 4 hours." | fills-null, single 1998 report |
| c2-to-c3 hazards | altitude above 7,100 m | no further hazard text found | - | - | unchanged |
| c3-to-summit hoursUp | 6-6 (one 2001-02 report) | 4.5-9 h | HDB-rec 143-10, 163-05, 163-01 | "The summit party left C3 at 1:30 am (NST) on 29 September ... All reached the summit between 6:00 and 8:00 am"; "between 6:30 and 8:30 am. Summit team left C3 at 2 am."; "at 10 am. Summit team ... left C3 at 1 am. They were behind the rope fixing Sherpas." | changes: 4.5-6.5 h for two guided teams on oxygen, 9 h for a team held behind the rope fixers. The 6 h figure sits inside the range |
| Camp 2 to summit direct (no Camp 3) | not in file | 4.2-8.6 h; typical 6-8.5 h | HDB-rec | "left C2 at 1:30 am on 25 Sept, summited at 9:30 am" (8 h); "left C2 (7100m) at 12:05 am on 7 Oct, summited at 8:30 am" (8 h 25); "left C2 at 12:10 am on 5 Oct, summited at 6:30 an (NST)" (6 h 20); "at 7:30 am (NST). Team left C2 at 1 am." (6 h 30); "between 8 am and 9 am ... Summit team left C2 at 2 am" (6-7 h); "the team left C2 at 12:30 am ... at 6:30 am" (6 h); "at 4:15 am ... at 6 am. Summit team left C2 at 12:05 am" (4 h 10 to 5 h 55); "set off from C2 at 12:30 am, on the summit at 9:07 am (Nepali time)" (8 h 37); "set off from C2 at 1:30 am, on the top at 8 am" (6 h 30); "left C2 at 11:20 pm ... at 7:45 am" (8 h 25) | new. All these parties were on oxygen from Camp 2 or lower |
| c3-to-summit hoursDown | null | summit to Camp 2 about 4 h; summit to ABC same day arriving 13:30-19:30 | HDB-rec 243-07, 183-01, 243-05, 183-03, 183-04, 143-10 | "at 7:30 am (NST) ... stayed at summit 20 min and descended to C2 where they arrived at noon"; "Members descended to C2, where they arrived at 1 pm"; "summited at 6:30 ... stayed 20 minutes, then descended to ABC arriving at 4:30 pm"; "descended to ABC, where they arrived at 6:30 pm"; "Rogers and Phunuru were in ABC at 1:30 pm" | fills partly: summit to Camp 2, not summit to Camp 3 |
| time on summit | none | 20-45 minutes | HDB-rec | "stayed 30 minutes"; "stayed 20 minutes"; "spent about 45 minutes on the summit" | new |
| c3-to-summit fixedRope | true (Yellow Band only) | Yellow Band confirmed; whole-route totals of 800-3,000 m recorded by individual teams | HDB-rec 183-01, 183-04, 163-01, 183-03 | "Fixed rope: Yellow Band 400m"; "Fixed rope: 800m"; FixdRope "2800" (163-01); FixdRope "3000" (183-03) | confirms Yellow Band; extent above it still not stated |
| c3-to-summit hazards: Yellow Band at about 7,500 m | as stated | see features table | - | - | note wording changes |
| c3-to-summit hazards: altitude | above 7,500 m | deaths at or above 7,500 m: 13 of 52 (*computed*) | HDB-DEAD | rows with "(7500m)" to "(8150m)" | supports severity |

### Route file: summit day, season, oxygen, clock

| Field | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| summitDay.typicalStart | null | 23:20-02:00 from Camp 2 (two-camp plan); 01:00-02:00 from Camp 3 | HDB-rec (as quoted above); ARN-CHO | "left C2 at 12:05 am"; "left C2 at 2 am"; "left C3 at 1:30 am (NST)"; "Abut 1:00AM, Heather called out for us to prepare for the summit bid" | fills-null |
| summit arrival clock time | none | median 08:45, middle half 07:30-09:30, 10th-90th percentile 06:33-10:15 (*computed*, 537 timed China-side autumn ascents 2014-2025) | HDB-SMTR | Time column, e.g. "2014 Aut\|Sep 27\|16:15" | new |
| summitDay.hoursRoundTrip | null | Camp 2 to summit and back to Camp 2: 11-13 h | HDB-rec 243-07, 183-01, 163-06 | "Team left C2 at 1 am ... descended to C2 where they arrived at noon" (11 h); "Summit team left C2 at 2 am ... descended to C2, where they arrived at 1 pm" (11 h); "left C2 at 11:20 pm ... descended to C2, where they arrived at 12:30 pm" (13 h 10, with an ill climber) | fills-null, with the basis stated (from Camp 2, on oxygen). No Camp 3 round trip was found; one 2016 party left Camp 3 at 01:00 and reached Camp 2 between 18:00 and 21:00 |
| summitDay.turnaround | null | noon, one guided team, 1998 | ARN-CHO | "I was keenly aware of our turn around time of noon and it was approaching 11:00 as we made slow progress up the final slope to the summit plateau"; "It soon became clear that I would not make the true summit ... by the turnaround time, so upon reaching the plateau of 26, 600′, Heather and I returned to C3" | fills-null as a single dated report; no current operator rule found |
| latest recorded summit times | - | ascents logged as late as 16:15 and 18:30 | HDB-SMTR; EW-ROUTES (1996 north ridge) | "Sep 27\|16:15"; "left their high bivouac at 7,500m at 9 am and topped out at 6 pm the same day" | context for a turnaround rule; not a recommendation |
| season.main | autumn, by inference | autumn carries 74% of all ascents, spring 25% (*computed*: Aut 3,183, Spr 1,091, Win 18, Sum 10, of 4,302) | HDB-XSTAT | season rows; "Totals\|1362\|866\|63.6\|7607\|7243\|2610\|2936\|1366\|42\|10" | confirms, now sourced. Spring is a real second season historically (e.g. "2011 Spr\|17\|8\|47.1"), with lower success |
| season.summitWindow | null | 23 Sep to 14 Oct; 685 of 739 autumn ascents 2014-2025 (93%) fall 25 Sep to 7 Oct, and 30 Sep is the single commonest day (154) (*computed*) | HDB-SMTR | "Ascent Count = 739"; per-year spans: 2014 27 Sep-6 Oct; 2016 30 Sep-7 Oct; 2017 30 Sep; 2018 26-29 Sep; 2019 23-25 Sep; 2020 30 Sep; 2023 29 Sep-7 Oct; 2024 4-9 Oct; 2025 30 Sep-1 Oct and 13-14 Oct | fills-null |
| season notes: 2024 | - | eight days of storm, about 2 m of new snow before the window; rope fixers summited 4 Oct, clients 5-9 Oct | EW-SNOW; EW-FIX; HDB-SMTR | "after eight days of stormy weather, the mountain is loaded with two meters of fresh snow"; "The Sherpa rope-fixing team summited Cho Oyu today" | new |
| season notes: 2025 | - | two windows: 30 Sep-1 Oct, then 13-14 Oct after heavy snow | EW-20251002; EW-20251013; HDB-rec 253-05 | "A first group of climbers summited Cho Oyu yesterday"; "The Madison Mountaineering team also reached the top today"; "Lots of snow at the start of October, once the snow stopped, the wind picked up. Wind blew much of the snow away, making for good conditions" | new |
| season notes: expedition length | "about 30 days" | 20-29 days base camp to departure | HDB-rec | BCdate/Termdate "2024-09-13"/"2024-10-10", Totdays "27" (243-03); "2018-09-07"/"2018-09-27" (183-03, 20 days); "2014-09-04"/"2014-10-03" (143-10, 29 days); "2025-09-26"/"2025-10-16" (253-05, 20 days after trekking in Langtang to acclimatise) | broadly confirms; the 30-day itinerary page itself was not readable |
| season notes: start date | - | autumn expeditions start at the beginning of September | EW-CLOSED | "Those expeditions were supposed to start at the beginning of September." | new |
| oxygen.typicalUse | null | 630 of 739 autumn ascents 2014-2025 used oxygen, 96 did not, 13 unknown; in 2024-2025, 119 of 122 used it (*computed*) | HDB-SMTR | Oxy column | fills-null |
| oxygen: where it is started | - | from Camp 2 by most guided teams; some members from Camp 1; older three-camp teams from Camp 3 | HDB-rec | "Oxygen: C2 to top to C2 by all members and Sherpas" (243-07); "Taken and used from C1 to the summit and down to C1/C2 by members. From C2 to the summit and down to C2/C1 by Sherpas" (253-05); "Oxygen: From 6700m to top to 7000m" (193-04); "Taken and used from C3 to top to C3 by members and Sherpas" (163-05) | fills-null |
| oxygen: rule | - | since autumn 2024 the CTMA requires oxygen above 7,000 m and bans solo climbing | EW-RULES1; EW-RULES2; EW-ROUTES | "Supplementary O2 is mandatory from 7,000m up."; "No solo climbers on the mountain."; "The document is clear: “Oxygen must be used throughout the journey above 7,000m.”"; "every foreign climber needs to be “accompanied by a professional mountain guide”" | new flag |
| oxygen: sleeping | - | used for sleeping at Camp 3 (1998) | ARN-CHO | "Borge and I slept with oxygen that night" | note |
| utcOffsetMinutes | 480 | civil time of Tibet is China time; not restated on a fetched page | - | - | unchanged |
| utcOffsetBasis: which clock teams keep | "sometimes keep Nepal time ... not recorded here" | teams reporting to HDB give summit-day times in Nepal Standard Time (UTC+05:45) | HDB-rec 143-10, 243-05, 243-07, 253-05 | "left C3 at 1:30 am (NST)"; "summited at 6:30 an (NST)"; "at 7:30 am (NST)"; "on the summit at 9:07 am (Nepali time) ... to C1 for the night at 6:30 pm (Nepali time)" | changes the basis text: Nepal time is the clock in the records read (US, Austrian and New Zealand operators, Nepal-staffed). No record read states Beijing time. The HDB Time column is unlabelled |
| access 2026 | flag "unverified, search extracts only" | closed to foreign teams spring and autumn 2026 | EW-CLOSED | "the China-Tibet Mountaineering Association (CTMA) will keep Cho Oyu and Shisha Pangma closed to climbers this fall season"; "the same reason that the Chinese government kept Everest’s north side closed to foreign teams this past spring season" | confirms; the flag can drop "unverified". HDB-XSTAT has no 2026 row, consistent with this |
| access pattern | - | open autumn 2023, 2024, 2025 on the Tibet side | HDB-EXP; EW-PERMIT | "2023 Aut\|China\|...\|NW side\|Success"; "The first permits were finally granted in the fall of 2023 for Cho Oyu and Shisha Pangma" | new |
| permit fee | - | US$9,300 per foreign climber, US$4,000 per Nepali staff (2026 quote) | EW-CLOSED | "Cho Oyu and Shishapangma are $9,300 each, and $4,000 for Nepalese staff, Climbalaya confirmed." | note |
| "most straightforward and least hazardous" | flag | same sense | EW-CLOSED; EW-RULES1; WIKI | "the route from Tibet, on the north side of the mountain, is safer and more straightforward"; "Cho Oyu is considered one of the safest, easiest 8,000’ers when climbing on the normal route" | confirms the comparative wording |
| share of ascents on the normal route | - | all but under 100 | EW-ROUTES | "Of all the ascents of Cho Oyu, less than 100 have taken place on routes other than the normal one." | new |

### Totals and accident pattern

| Field | Current (notes) | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| ascents, all routes, all time | 4,056 (mirror site, undated) | 4,302 = 2,936 member + 1,366 hired ascents, through autumn 2025 | HDB-XSTAT | "Totals\|1362\|866\|63.6\|7607\|7243\|2610\|2936\|1366\|42\|10" (columns: Exped Total, Exped Succ, Pct Succ, Total Mbrs, Mbrs AbvBC, Hired AbvBC, Mbrs Succ, Hired Succ, Mbrs Dead, Hired Dead) | changes 4,056 -> 4,302 (sum is mine). These are ascents, not individual people |
| deaths | 52 | 52 = 42 members + 10 hired | HDB-DEAD; HDB-XSTAT | "Death Count = 52"; totals row above | confirms |
| deaths per 100 ascents | 1.3 | 1.21 (*computed* 52 / 4,302) | - | - | changes slightly |
| deaths per person above base camp | - | 0.53% (*computed* 52 / (7,243 + 2,610)) | HDB-XSTAT | totals row | new |
| expeditions | - | 1,362, of which 866 successful (63.6%) | HDB-XSTAT | totals row | new |
| most recent death | - | spring 2019 (29 April 2019, crevasse, 7,200 m, one hired climber); none recorded autumn 2019 to autumn 2025 | HDB-DEAD; HDB-XSTAT | "2019 Spr\|Apr 29\|...\|Crevasse (7200m)"; "2025 Aut\|7\|6\|85.7\|50\|50\|46\|45\|46\|0\|0" | new |
| cause of death (*computed* from 52 rows) | not sourced | fall 15; AMS 11; illness (non-AMS) 10; avalanche 9; exhaustion 2; crevasse 2; unknown 2; falling rock/ice 1 | HDB-DEAD | Cause of Death column, e.g. "Fall (7400m)", "AMS (8150m)" | fills the gap in the notes |
| altitude of death (*computed*) | not sourced | below 6,400 m: 12; 6,400-7,099 m: 17; 7,100-7,499 m: 10; 7,500 m and above: 13 | HDB-DEAD | altitude in brackets after the cause | fills |
| deaths after summiting | - | 10 of 52 carry the summit mark | HDB-DEAD | Smt column "Y" | new |
| oxygen status of the dead | - | 41 "No", 9 "Y", 2 blank | HDB-DEAD | Oxy column | new. Most deaths predate the oxygen rule and many were below the altitude where oxygen is started |
| deaths by decade (*computed*) | - | 1950s 5; 1960s 2; 1980s 5; 1990s 14; 2000s 19; 2010s 7; 2020s 0 | HDB-DEAD | Yr/Seas column | new |
| deaths by season (*computed*) | - | autumn 24, spring 23, winter 4, summer 1 | HDB-DEAD | Yr/Seas column | new: spring has a quarter of the ascents but nearly half the deaths |
| largest single events | - | 2 Oct 1959, avalanche, four dead at 6,900-7,100 m; 20 Sep 2000, avalanche, three dead at 6,000 m | HDB-DEAD; WIKI | "1959 Aut\|Oct 02\|...\|Avalanche (7100m)"; "1959 Four members are killed in an avalanche during a failed international women's expedition" | new |
| recent autumn success | - | 2023 autumn 6 of 7 expeditions; 2024 7 of 8; 2025 6 of 7 | HDB-XSTAT | "2023 Aut\|7\|6\|85.7\|53\|53\|17\|43\|18\|0\|0"; "2024 Aut\|8\|7\|87.5\|34\|34\|35\|21\|33\|0\|0"; "2025 Aut\|7\|6\|85.7\|50\|50\|46\|45\|46\|0\|0" | new |

Accident pattern in words: falls are the largest single cause and cluster high (12 of the 15 falls are at 7,000 m or above, *computed*), which matches the ice cliff, the Yellow Band and the slopes below the plateau. Altitude illness and other illness together account for 21 of 52 and occur at every level from the roadhead (one at 4,800 m, one recorded at 0 m after evacuation) to 8,150 m. Avalanche deaths are concentrated in two events and one 2011 death at Camp 1 height. No death is recorded on the Tibet side since foreign teams returned in 2023.

## Conflicts between sources

1. Summit position. Wikipedia's infobox (28°05′39″N 86°39′39″E, no citation) matches the stored 28.0942, 86.6608. The project's own GLO-30 check puts the only clear high point 309 m away at 28.09694, 86.66028. No fetched page resolves this. The summit is a broad plateau whose highest point is described as towards the south-eastern side, so a 300 m disagreement between a rounded-to-the-arcsecond coordinate and a 30 m DEM is plausible either way.
2. Yellow Band altitude. Stored note: about 7,500 m (from a 24,600 ft figure on an unreadable page). ARN-CHO: 25,500 ft (about 7,770 m), one hour above a Camp 3 at 24,500 ft (about 7,470 m). One hour of climbing at that altitude does not gain 300 m, so the 25,500 ft figure is probably high; the HDB records only place the band above Camp 3 (7,350-7,500 m). A defensible statement is "starts shortly above Camp 3, roughly 7,500-7,700 m".
3. Ice cliff size. Stored: "150 m ice wall" or "20-30 m". Fetched pages give only base about 6,700 m and top 6,750-6,800 m (50-100 m of height gain across the feature) and one "30 degree" description. None of the three agree and none measures the steep step itself.
4. Ascent totals. Notes: 4,056 summits (third-party HDB interface, undated). Official HDB online: 2,936 + 1,366 = 4,302 ascents through autumn 2025. Deaths agree at 52. The gap is probably an older snapshot.
5. Number of high camps. EW (Sep 2024) describes "three high-altitude camps on the normal route"; HDB records for 2018-2025 show most commercial teams using two and going for the summit from Camp 2. The route file models Camp 3 as a fixed stage.
6. Camp 1 altitude. 6,400 m in almost every record; 6,123 m in one 2014 record that also gives unrounded figures for every other camp (4,968, 5,669, 7,071, 7,470); 20,600 ft (about 6,280 m) in the 1998 account.
7. Camp 2 altitude. 7,071 to 7,200 m across records; the 1998 account says 23,000 ft (about 7,010 m).
8. Base camp naming. "BC" in HDB means the Chinese road-head camp at 4,800-5,300 m; the file's "bc" waypoint at 5,650-5,700 m is what every record calls ABC.
9. Clock. The file stores UTC+08:00 (civil time). The expedition records read give times in Nepal Standard Time. A plan built on reported start and summit times must know which clock the times are in; the difference is 2 h 15 min.
10. Elevation. 8,188 m (HDB, EW, Wikipedia, 1996 survey) against 8,201 m (ARN-CHO and older literature). 8,188 m stands.
11. Death rate. Notes computed 1.3 per 100 summits from 4,056; on the official total it is 1.21.

## Still unverified, and why

- Summit lat/lon against a survey-grade source: only Wikipedia's uncited infobox coordinate was readable; the 309 m DEM offset is unexplained.
- Lat/lon of every camp and of the ice cliff, Yellow Band and plateau edge: no fetched page states a coordinate.
- Height and angle of the ice cliff's steep step; the "150 m" and "20-30 m" figures come from pages on refused hosts.
- Yellow Band altitude to better than "above Camp 3"; grade of the step.
- Length of the summit plateau in metres; only crossing times were found.
- Camp 1 to Camp 2 time in hours (only "most of the day").
- Camp 3 to summit and back to Camp 3 as a round trip; found only Camp 2 round trips and one-way Camp 3 times.
- A current operator turnaround time; the only figure is noon, from one guided team in 1998.
- Whether CTMA or liaison officers enforce any cut-off time on Cho Oyu.
- Which clock the unlabelled HDB Time column uses for all rows; four records say NST, the rest say nothing.
- Chinese civil time (UTC+08:00) was not restated on a fetched page; it is general knowledge.
- The 30-day and 35-day operator itineraries, the 2026 operator oxygen plan (above 7,000 m, sleeping at Camp 3) and the "6 h" 2001-02 report: source hosts refused.
- Any American Alpine Journal text: the AAJ host redirects to a refused host.
- 8000ers.com tables for Cho Oyu: not located.
- Route attribution of individual deaths (normal route versus other routes, Tibet versus Nepal side): the deaths report read here has no route column.
- Wind and temperature climatology for the window: not researched here.
- Nepal-side SSW ridge camp list: out of scope for this route file and not read.
