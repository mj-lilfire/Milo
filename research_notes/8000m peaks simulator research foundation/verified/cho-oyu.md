# Cho Oyu (Northwest Ridge / West Face, Tibet) - verification notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The pages were checked on 2026-12-29, as this file already recorded. Quotations from Wikipedia and other open sources stay.

Read date: 2026-12-29 (UTC). Every value below was read on a fetched page (curl through the session proxy). "HDB" = the official Himalayan Database Online at www.himalayandatabase.com; its home page states that the data run from 1905 to spring and summer 2026. "EW" = explorersweb.com. "ARN" = alanarnette.com.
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

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| elevationM | 8188 | 8188 | HDB-rec; EW-ROUTES; WIKI | HDB record CHOY-243-03 and EW give 8,188 m, sixth in the order of height; "elevation_m = 8188"; checked against the page on 2026-12-29 | confirms |
| elevation (older figure) | - | 8201 m appears in older sources | ARN-CHO; WIKI | ARN gives 26,907 ft or 8,201 m; "A 1984 estimate of 8,201 m ... New measurements made in 1996 by the Government of Nepal Survey Department and the Finnish Meteorological Institute ... put the height at 8,188 m"; checked against the page on 2026-12-29 | no change; note only |
| lat | 28.0942 | 28.09417 | WIKI infobox | "coordinates = {{coord\|28\|05\|39\|N\|86\|39\|39\|E\|type:mountain_scale:100000\|format=dms\|display=inline,title}}" and "coordinates_ref = " (empty) | confirms to 4 dp (28 + 5/60 + 39/3600 = 28.09417) |
| lon | 86.6608 | 86.66083 | WIKI infobox | same | confirms to 4 dp. The coordinate carries no citation on Wikipedia, so coordsVerified should stay false; the 309 m gap to the GLO-30 high point is unexplained (see Conflicts) |
| range | Mahalangur Himal | Mahalangur Himal | WIKI | "range = [[Mahalangur Himal]], [[Himalayas]]" | confirms |
| countries | Nepal, China | on the border | EW-ROUTES | in our words, as in the value given; checked against the page on 2026-12-29 | confirms |

### Route file: waypoints

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| Chinese (lower) base camp, road head | not a waypoint | 4,800-5,300 m, reached by vehicle from Tingri | HDB-rec 183-01, 193-04, 243-03, 243-07, 253-05; EW-VISA | single records: 4,800 m (7 September), 4,900 m, 5,000 m, 5,300 m; by jeep from Kathmandu to Tingri, with a stop of two days there; checked against the page on 2026-12-29 | new: the file has no lower base camp. ARN-CHO gives it as "At 15,500′, BC" (about 4,720 m) |
| Intermediate camp | not a waypoint | 5,400-5,500 m | HDB-rec 183-01, 183-04, 243-07 | records of 5,400, 5,425 and 5,500 m; the last is an army camp reached by jeep; checked against the page on 2026-12-29 | new, optional |
| bc.altM (file merges approach base and ABC) | 5650-5700, typ 5700 | ABC 5,650-5,750 m, 5,700 m in 10 of 14 records that give a figure | HDB-rec; EW-RULES2 | records of 5,650, 5,669, 5,700 and 5,750 m; checked against the page on 2026-12-29 | confirms typical 5700; max widens to 5750. This waypoint is the ABC, not the road-head base camp. ARN-CHO: "ABC at 18,500" ft (about 5,640 m) |
| Lake Camp / depot | not a waypoint | 6,000 m | HDB-rec 163-05, 143-22 | two records; checked against the page on 2026-12-29 | new, optional |
| c1.altM | 6400 | 6,400 m in 13 of 14 records that give a figure; one GPS-looking outlier 6,123 m; 20,600 ft in the 1998 account | HDB-rec; ARN-CHO | single records: 6,400 m (193-04), 6,123 m (143-10); checked against the page on 2026-12-29 | confirms 6400 typical; min could be 6280 (20,600 ft) if the 1998 figure is admitted |
| Camp 1.5 (deposit or interim camp above the ice cliff) | not a waypoint | 6,700-6,900 m | HDB-rec 183-01, 183-04, 163-01, 163-06, 143-28 | records of 6,700, 6,800, 6,835 and 6,900 m; checked against the page on 2026-12-29 | new, optional |
| c2.altM | 7100 | 7,071-7,200 m | HDB-rec | record by record: 7,100 m (193-04), 7,071 (143-10), 7,140 (163-05), 7,142 (143-22), 7,150 (183-01), 7,200 (183-03 and 243-05); checked against the page on 2026-12-29 | confirms typical 7100; range widens to 7071-7200. ARN-CHO: a flat place at 23,000 ft (about 7,010 m) |
| c3.altM | 7400-7500, typ 7400 | 7,350-7,500 m | HDB-rec 163-05, 163-01, 143-10; EW-ROUTES; ARN-CHO | 7,350 m twice, 7,470 m, 7,500 m (one climber of 2001), 24,500 ft in the 1998 account; checked against the page on 2026-12-29 | changes min 7400 -> 7350; max 7500 confirmed |
| c3 usage | implied always used | most teams 2018-2025 used two high camps and went to the summit from Camp 2 | HDB-rec | seven records have two high camps; one list runs 4,900, 5,700, 6,400 and 7,100 m with the top on 7 October; a party left C2 at 12:05 am that day; checked against the page on 2026-12-29 | new flag. Three-camp ascents still occur ("BC,C1,C2,C3,Smt(06/10)", 233-01, 2023). EW-RULES1 still describes three high camps |
| summit.altM | 8188 | 8188 | as above | as above | confirms |
| Summit plateau edge | not a waypoint | about 8,100-8,150 m | HDB-rec 163-01; ARN-CHO | one climber turned back at about 8,150 m; the 1998 account has 26,600 ft; checked against the page on 2026-12-29 | new |
| every waypoint lat/lon except summit | approximate | not found | - | no fetched page states a coordinate for any camp | still unverified |

### Route file: named features

| Feature | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| Ice cliff above Camp 1: altitude | none given | base about 6,700 m, top 6,750-6,800 m | HDB-rec 183-01, 163-05; ARN-CHO | base about 6,700 m; top 6,750 m on a third rotation and 6,800 m on 17 September; nearly 22,000 ft in the 1998 account; checked against the page on 2026-12-29 | fills: the file had no altitude |
| Ice cliff: height and angle | *150 m ice wall or ... steep 20-30 m climb* | height not confirmed on any fetched page; the HDB base and top figures are 50-100 m apart | HDB-rec; ARN-CHO | one page gives 30 degrees, climbed on fixed rope; checked against the page on 2026-12-29 | neither the 150 m nor the 20-30 m wording could be read (source hosts refused). 30 degrees is one 1998 climber's description and reads low for a feature that needs ascenders |
| Ice cliff: historical | - | 1952 party stopped by an ice cliff above 6,650 m | WIKI (cites Hillary 1955) | "stopped due to technical difficulties and avalanche danger at an ice cliff above 6650 m" | supports the altitude |
| Ice cliff: who fixes it | - | CTMA rope team fixes Camp 1 to Camp 2; operators fix above | HDB-rec 243-07; EW-RULES1 | by one record the association's team did C1 to C2 and the operators the rest; by a news page it leads the way and puts up the rope; checked against the page on 2026-12-29 | new |
| Yellow Band: altitude | "about 7,500 m" (from 24,600 ft) | above Camp 3, about one hour's climb from it; one account gives 25,500 ft (about 7,770 m) | ARN-CHO; HDB-rec 163-06 | a limestone wall of about 100 ft; people needing help abseil it on the way down; checked against the page on 2026-12-29 | conflict with 7,500 m: see Conflicts. It lies above Camp 3 (7,350-7,500 m), so 7,500 m is its lower limit at best |
| Yellow Band: size | none | about 30 m (100 ft) of limestone; one team recorded 400 m of fixed rope for it | ARN-CHO; HDB-rec 183-01 | in our words, as in the value given; checked against the page on 2026-12-29 | fills |
| Yellow Band: condition | - | can be snow-covered; queues form | HDB-rec 243-07; ARN-CHO | teams waited there and one climber got cold only in that queue; checked against the page on 2026-12-29 | new hazard note (queue, cold while waiting) |
| Summit plateau: crossing time | not sourced | 10-20 minutes on hard snow up to 2-3 hours | EW-SUMMIT; WIKI note (Horrell 2014) | 20 minutes to two hours by one page, at least half an hour by a second, more than an hour for most by a third, almost three hours by a climber, 15 minutes until the Gokyo Lakes come into sight by a fifth; the article figure is in the value column; checked against the page on 2026-12-29 | fills (length in metres not found) |
| True summit: how identified | not sourced | no cairn; prayer flags on the plateau do not mark it; seeing Everest is not sufficient, the usual tests are seeing Everest with Lhotse and Nuptse and, further on, the Gokyo lakes | WIKI; EW-SUMMIT | "It has a broadly flat summit plateau with no [[cairn]] (the traditional [[prayer flag]]s on Cho Oyu's summit plateau do not mark the \"technical\" summit)"; the other pages: Everest can be seen from the plateau's lower edge, well short of the top; the test is Everest with the Gokyo lakes, or with Lhotse and Nuptse, from the southeastern side; people leave things on a small mound of ice taken for the summit; checked against the page on 2026-12-29 | fills. In cloud none of the visual tests work: one climber saw only clouds although it was clear on the plateau |

### Route file: sections, hazards and timings

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| lower BC to ABC | none | about 6 h, 15 miles, on foot with yaks (1998); a road now reaches an intermediate camp | ARN-CHO; HDB-rec 243-07 | 15 miles to ABC at 18,500 ft; the camp at 5,500 m is reached by jeep; checked against the page on 2026-12-29 | new, single report |
| bc-to-c1 hoursUp | null | 3-5 h plus about 1 h for the final scree slope | ARN-CHO | very rocky ground with heavy loads; checked against the page on 2026-12-29 | fills-null (single 1998 report, load-carrying). Whether the hour is inside the 3-5 h is not clear from the text, so 3-6 h |
| bc-to-c1 hazards | [] | loose scree slope, icy after snowfall; avalanche deaths recorded at 6,000 m | ARN-CHO; HDB-DEAD | small loose stones that move underfoot; three deaths of 20 September 2000 were in an avalanche at 6,000 m; checked against the page on 2026-12-29 | fills. HDB does not say on which route the 2000 avalanche happened |
| c1-to-c2 hoursUp | null | no number: most of the day | ARN-CHO | the page finds this the technically hardest part of the peak; checked against the page on 2026-12-29 | stays null |
| c1-to-c2 hazards | fall on ice cliff | adds avalanche after heavy snowfall, and crevasses near Camp 2 | EW-SNOW; HDB-rec 243-03; HDB-DEAD | two metres of new snow had to be reckoned with, and rope below Camp 2 put up again; deaths by avalanche at 6,400 m (26 September 2011) and in crevasses at 7,200 m (29 April 2019) and 6,800 m (14 May 2002); checked against the page on 2026-12-29 | new hazards |
| c1-to-c2 fixedRope | true | true | HDB-rec 243-07 | in our words, as in the value given; checked against the page on 2026-12-29 | confirms |
| c2-to-c3 hoursUp | null | about 4 h | ARN-CHO | in our words, as in the value given; checked against the page on 2026-12-29 | fills-null, single 1998 report |
| c2-to-c3 hazards | altitude above 7,100 m | no further hazard text found | - | - | unchanged |
| c3-to-summit hoursUp | 6-6 (one 2001-02 report) | 4.5-9 h | HDB-rec 143-10, 163-05, 163-01 | 1:30 am with tops from 6 to 8 am; 2 am with tops from 6:30 to 8:30 am; 1 am with the top at 10 am, behind the rope team; checked against the page on 2026-12-29 | changes: 4.5-6.5 h for two guided teams on oxygen, 9 h for a team held behind the rope fixers. The 6 h figure sits inside the range |
| Camp 2 to summit direct (no Camp 3) | not in file | 4.2-8.6 h; typical 6-8.5 h | HDB-rec | the ten starts lie between 11:20 pm and 2 am and the tops between 4:15 and 9:30 am; checked against the page on 2026-12-29 | new. All these parties were on oxygen from Camp 2 or lower |
| c3-to-summit hoursDown | null | summit to Camp 2 about 4 h; summit to ABC same day arriving 13:30-19:30 | HDB-rec 243-07, 183-01, 243-05, 183-03, 183-04, 143-10 | 20 minutes on top and C2 at noon; C2 at 1 pm; ABC at 1:30, 4:30 and 6:30 pm by others; checked against the page on 2026-12-29 | fills partly: summit to Camp 2, not summit to Camp 3 |
| time on summit | none | 20-45 minutes | HDB-rec | 20, 30 and about 45 minutes in three records; checked against the page on 2026-12-29 | new |
| c3-to-summit fixedRope | true (Yellow Band only) | Yellow Band confirmed; whole-route totals of 800-3,000 m recorded by individual teams | HDB-rec 183-01, 183-04, 163-01, 183-03 | 400 m on the Yellow Band in one record; totals of 800, 2,800 and 3,000 m in others; checked against the page on 2026-12-29 | confirms Yellow Band; extent above it still not stated |
| c3-to-summit hazards: Yellow Band at about 7,500 m | as stated | see features table | - | - | note wording changes |
| c3-to-summit hazards: altitude | above 7,500 m | deaths at or above 7,500 m: 13 of 52 (*computed*) | HDB-DEAD | rows with heights from 7,500 to 8,150 m; checked against the page on 2026-12-29 | supports severity |

### Route file: summit day, season, oxygen, clock

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| summitDay.typicalStart | null | 23:20-02:00 from Camp 2 (two-camp plan); 01:00-02:00 from Camp 3 | HDB-rec (as quoted above); ARN-CHO | 12:05 and 2 am from C2, 1:30 am from C3; about 1 am in the 1998 account; checked against the page on 2026-12-29 | fills-null |
| summit arrival clock time | none | median 08:45, middle half 07:30-09:30, 10th-90th percentile 06:33-10:15 (*computed*, 537 timed China-side autumn ascents 2014-2025) | HDB-SMTR | the time stands in a column of the report, for example 16:15 on 27 September 2014; checked against the page on 2026-12-29 | new |
| summitDay.hoursRoundTrip | null | Camp 2 to summit and back to Camp 2: 11-13 h | HDB-rec 243-07, 183-01, 163-06 | 1 am to noon, 2 am to 1 pm, 11:20 pm to 12:30 pm; checked against the page on 2026-12-29 | fills-null, with the basis stated (from Camp 2, on oxygen). No Camp 3 round trip was found; one 2016 party left Camp 3 at 01:00 and reached Camp 2 between 18:00 and 21:00 |
| summitDay.turnaround | null | noon, one guided team, 1998 | ARN-CHO | it was near 11 am on the last slope; the climber turned round at the plateau, 26,600 ft; checked against the page on 2026-12-29 | fills-null as a single dated report; no current operator rule found |
| latest recorded summit times | - | ascents logged as late as 16:15 and 18:30 | HDB-SMTR; EW-ROUTES (1996 north ridge) | 27 September; the 6 pm case left a bivouac at 7,500 m at 9 am; checked against the page on 2026-12-29 | context for a turnaround rule; not a recommendation |
| season.main | autumn, by inference | autumn carries 74% of all ascents, spring 25% (*computed*: Aut 3,183, Spr 1,091, Win 18, Sum 10, of 4,302) | HDB-XSTAT | 1,362 expeditions, 866 successful (63.6 per cent); 7,607 members, 7,243 above base camp, 2,610 hired above base camp; checked against the page on 2026-12-29 | confirms, now sourced. Spring is a real second season historically (e.g. "2011 Spr\|17\|8\|47.1"), with lower success |
| season.summitWindow | null | 23 Sep to 14 Oct; 685 of 739 autumn ascents 2014-2025 (93%) fall 25 Sep to 7 Oct, and 30 Sep is the single commonest day (154) (*computed*) | HDB-SMTR | in our words, as in the value given; checked against the page on 2026-12-29 | fills-null |
| season notes: 2024 | - | eight days of storm, about 2 m of new snow before the window; rope fixers summited 4 Oct, clients 5-9 Oct | EW-SNOW; EW-FIX; HDB-SMTR | the storm lasted eight days; checked against the page on 2026-12-29 | new |
| season notes: 2025 | - | two windows: 30 Sep-1 Oct, then 13-14 Oct after heavy snow | EW-20251002; EW-20251013; HDB-rec 253-05 | two teams were on top on following days; snow at the start of October was then blown off by the wind; checked against the page on 2026-12-29 | new |
| season notes: expedition length | "about 30 days" | 20-29 days base camp to departure | HDB-rec | dates of four records: 13 September to 10 October 2024, 7 to 27 September 2018, 4 September to 3 October 2014, 26 September to 16 October 2025; checked against the page on 2026-12-29 | broadly confirms; the 30-day itinerary page itself was not readable |
| season notes: start date | - | autumn expeditions start at the beginning of September | EW-CLOSED | in our words, as in the value given; checked against the page on 2026-12-29 | new |
| oxygen.typicalUse | null | 630 of 739 autumn ascents 2014-2025 used oxygen, 96 did not, 13 unknown; in 2024-2025, 119 of 122 used it (*computed*) | HDB-SMTR | Oxy column | fills-null |
| oxygen: where it is started | - | from Camp 2 by most guided teams; some members from Camp 1; older three-camp teams from Camp 3 | HDB-rec | 243-07: from C2 and back to C2 for all; 253-05: members from C1, Sherpas from C2; 193-04: from 6,700 m, down to 7,000 m; 163-05: from C3 and back; checked against the page on 2026-12-29 | fills-null |
| oxygen: rule | - | since autumn 2024 the CTMA requires oxygen above 7,000 m and bans solo climbing | EW-RULES1; EW-RULES2; EW-ROUTES | every foreign climber must also have a professional guide; checked against the page on 2026-12-29 | new flag |
| oxygen: sleeping | - | used for sleeping at Camp 3 (1998) | ARN-CHO | two climbers of that party; checked against the page on 2026-12-29 | note |
| utcOffsetMinutes | 480 | civil time of Tibet is China time; not restated on a fetched page | - | - | unchanged |
| utcOffsetBasis: which clock teams keep | *sometimes keep Nepal time ... not recorded here* | teams reporting to HDB give summit-day times in Nepal Standard Time (UTC+05:45) | HDB-rec 143-10, 243-05, 243-07, 253-05 | records say NST or Nepali time beside the clock times; checked against the page on 2026-12-29 | changes the basis text: Nepal time is the clock in the records read (US, Austrian and New Zealand operators, Nepal-staffed). No record read states Beijing time. The HDB Time column is unlabelled |
| access 2026 | flag *unverified, search extracts only* | closed to foreign teams spring and autumn 2026 | EW-CLOSED | the association kept Shishapangma closed too; the north side of Everest was closed the spring before; checked against the page on 2026-12-29 | confirms; the flag can drop "unverified". HDB-XSTAT has no 2026 row, consistent with this |
| access pattern | - | open autumn 2023, 2024, 2025 on the Tibet side | HDB-EXP; EW-PERMIT | the first permits came in autumn 2023, for this peak and Shishapangma; checked against the page on 2026-12-29 | new |
| permit fee | - | US$9,300 per foreign climber, US$4,000 per Nepali staff (2026 quote) | EW-CLOSED | in our words, as in the value given; checked against the page on 2026-12-29 | note |
| *most straightforward and least hazardous* | flag | same sense | EW-CLOSED; EW-RULES1; WIKI | both pages call the Tibet side safer and simpler, and one of the easiest 8,000 m normal routes; checked against the page on 2026-12-29 | confirms the comparative wording |
| share of ascents on the normal route | - | all but under 100 | EW-ROUTES | the page says fewer than 100 of all ascents; checked against the page on 2026-12-29 | new |

### Totals and accident pattern

| Field | Current (notes) | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| ascents, all routes, all time | 4,056 (mirror site, undated) | 4,302 = 2,936 member + 1,366 hired ascents, through autumn 2025 | HDB-XSTAT | 1,362 expeditions, 866 successful; 7,607 members, 7,243 of them above base camp, 2,610 hired; 42 members and 10 hired died; checked against the page on 2026-12-29 | changes 4,056 -> 4,302 (sum is mine). These are ascents, not individual people |
| deaths | 52 | 52 = 42 members + 10 hired | HDB-DEAD; HDB-XSTAT | in our words, as in the value given; checked against the page on 2026-12-29 | confirms |
| deaths per 100 ascents | 1.3 | 1.21 (*computed* 52 / 4,302) | - | - | changes slightly |
| deaths per person above base camp | - | 0.53% (*computed* 52 / (7,243 + 2,610)) | HDB-XSTAT | totals row | new |
| expeditions | - | 1,362, of which 866 successful (63.6%) | HDB-XSTAT | totals row | new |
| most recent death | - | spring 2019 (29 April 2019, crevasse, 7,200 m, one hired climber); none recorded autumn 2019 to autumn 2025 | HDB-DEAD; HDB-XSTAT | the 2025 autumn row has no death; checked against the page on 2026-12-29 | new |
| cause of death (*computed* from 52 rows) | not sourced | fall 15; AMS 11; illness (non-AMS) 10; avalanche 9; exhaustion 2; crevasse 2; unknown 2; falling rock/ice 1 | HDB-DEAD | for example a fall at 7,400 m and altitude sickness at 8,150 m; checked against the page on 2026-12-29 | fills the gap in the notes |
| altitude of death (*computed*) | not sourced | below 6,400 m: 12; 6,400-7,099 m: 17; 7,100-7,499 m: 10; 7,500 m and above: 13 | HDB-DEAD | altitude in brackets after the cause | fills |
| deaths after summiting | - | 10 of 52 carry the summit mark | HDB-DEAD | in our words, as in the value given; checked against the page on 2026-12-29 | new |
| oxygen status of the dead | - | 41 "No", 9 "Y", 2 blank | HDB-DEAD | Oxy column | new. Most deaths predate the oxygen rule and many were below the altitude where oxygen is started |
| deaths by decade (*computed*) | - | 1950s 5; 1960s 2; 1980s 5; 1990s 14; 2000s 19; 2010s 7; 2020s 0 | HDB-DEAD | Yr/Seas column | new |
| deaths by season (*computed*) | - | autumn 24, spring 23, winter 4, summer 1 | HDB-DEAD | Yr/Seas column | new: spring has a quarter of the ascents but nearly half the deaths |
| largest single events | - | 2 Oct 1959, avalanche, four dead at 6,900-7,100 m; 20 Sep 2000, avalanche, three dead at 6,000 m | HDB-DEAD; WIKI | "1959 Four members are killed in an avalanche during a failed international women's expedition"; HDB: 2 October 1959, avalanche at 7,100 m; checked against the page on 2026-12-29 | new |
| recent autumn success | - | 2023 autumn 6 of 7 expeditions; 2024 7 of 8; 2025 6 of 7 | HDB-XSTAT | members and hired staff on top: 17 of 53 and 18 in 2023 by the row, 21 and 33 in 2024, 45 and 46 in 2025; checked against the page on 2026-12-29 | new |

Accident pattern in words: falls are the largest single cause and cluster high (12 of the 15 falls are at 7,000 m or above, *computed*), which matches the ice cliff, the Yellow Band and the slopes below the plateau. Altitude illness and other illness together account for 21 of 52 and occur at every level from the roadhead (one at 4,800 m, one recorded at 0 m after evacuation) to 8,150 m. Avalanche deaths are concentrated in two events and one 2011 death at Camp 1 height. No death is recorded on the Tibet side since foreign teams returned in 2023.

## Conflicts between sources

1. Summit position. Wikipedia's infobox (28°05′39″N 86°39′39″E, no citation) matches the stored 28.0942, 86.6608. The project's own GLO-30 check puts the only clear high point 309 m away at 28.09694, 86.66028. No fetched page resolves this. The summit is a broad plateau whose highest point is described as towards the south-eastern side, so a 300 m disagreement between a rounded-to-the-arcsecond coordinate and a 30 m DEM is plausible either way.
2. Yellow Band altitude. Stored note: about 7,500 m (from a 24,600 ft figure on an unreadable page). ARN-CHO: 25,500 ft (about 7,770 m), one hour above a Camp 3 at 24,500 ft (about 7,470 m). One hour of climbing at that altitude does not gain 300 m, so the 25,500 ft figure is probably high; the HDB records only place the band above Camp 3 (7,350-7,500 m). A defensible statement is that it starts shortly above Camp 3, roughly 7,500-7,700 m.
3. Ice cliff size. Stored: "150 m ice wall" or "20-30 m". Fetched pages give only base about 6,700 m and top 6,750-6,800 m (50-100 m of height gain across the feature) and one "30 degree" description. None of the three agree and none measures the steep step itself.
4. Ascent totals. Notes: 4,056 summits (third-party HDB interface, undated). Official HDB online: 2,936 + 1,366 = 4,302 ascents through autumn 2025. Deaths agree at 52. The gap is probably an older snapshot.
5. Number of high camps. EW (Sep 2024) describes three high camps; HDB records for 2018-2025 show most commercial teams using two and going for the summit from Camp 2. The route file models Camp 3 as a fixed stage.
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
- Camp 1 to Camp 2 time in hours (only most of the day).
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
