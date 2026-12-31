# Annapurna I, north face: verification notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The pages were checked on 2026-12-29, as this file already recorded. Quotations from Wikipedia and other open sources stay.

Research date: 29 Dec 2026. Every value below was read on a fetched page (curl through the session proxy), not on a search snippet.
Scope: `summit8000/data/routes/annapurna-north-face.json` and the `annapurna-i` entry (index 9) of `summit8000/data/peaks.json`.
People killed in 2023 or later are not named here; where a quoted source names them the names are replaced by `[...]`.

## Sources actually read

| Tag | Page | Status |
|---|---|---|
| HDB-X | Himalayan Database Online, Peak Expedition Statistical Summary, ANN1, all years (form at https://www.himalayandatabase.com/Online/peakxstat.html, result from `scripts/peakxstat.php`). Data through Spring-Summer 2026 per the HDB home page | read |
| HDB-M | HDB Online, Peak Member Statistical Summary, ANN1 (https://www.himalayandatabase.com/Online/peakmstat.html) | read |
| HDB-D | HDB Online, Peak Deaths Report, ANN1, 75 rows (https://www.himalayandatabase.com/Online/peakdead.html) | read |
| HDB-E | HDB Online, Peak Expeditions Report ANN1 2010-2026 and 47 individual expedition records (https://www.himalayandatabase.com/Online/getexp.html, IDs quoted per row) | read |
| HDB-P | HDB Online peak record ANN1 (https://www.himalayandatabase.com/Online/getpeak.html) | read |
| HBN | The Himalaya by the Numbers 1950-2024, 3rd ed. (https://www.himalayandatabase.com/downloads/HimalayaByNbrs%20(1950-2024).pdf) | read (pdftotext) |
| EW-G | ExplorersWeb, "Annapurna: A Climbers' Guide", 20 Apr 2022 (https://explorersweb.com/annapurna-a-climbers-guide/) | read |
| EW-10 | ExplorersWeb, "The 8,000m Season Is Only 10 Days Away. First Up: Annapurna", 12 Mar 2026 (https://explorersweb.com/the-8000m-season-is-only-10-days-away-first-up-annapurna/) | read |
| EW-AV | ExplorersWeb, "Avalanche During Annapurna Summit Wave", 7 Apr 2025 (https://explorersweb.com/avalanche-during-annapurna-summit-wave/) | read |
| EW-MS | ExplorersWeb, "Annapurna: Two Sherpas Missing, Climbers Stranded in Camp 3", 7 Apr 2025 (https://explorersweb.com/annapurna-two-sherpas-missing-climbers-stranded-in-camp-3/) | read |
| EW-RF | ExplorersWeb, "Climbers Reflect on Annapurna Drama...", 11 Apr 2025 (https://explorersweb.com/climbers-reflect-on-annapurna-drama-inexperienced-crowds-and-unclear-rescue-priorities/) | read |
| EW-26a | ExplorersWeb, "Annapurna Summit Push, Eight Without O2", 13 Apr 2026 (https://explorersweb.com/annapurna-summit-push-eight-without-o2/) | read |
| EW-26b | ExplorersWeb, "Annapurna: Rescues, O2, and Illness", 20 Apr 2026 (https://explorersweb.com/annapurna-rescues-o2-and-illness/) | read |
| EW-LL | ExplorersWeb, "Annapurna, 2010: The Highest Longline Rescue Saves Three", 3 Sep 2026 (https://explorersweb.com/annapurna-2010-the-highest-longline-rescue-saves-three/) | read |
| WP-A | Wikipedia "Annapurna", raw wikitext (https://en.wikipedia.org/w/index.php?title=Annapurna&action=raw) | read |
| WP-8 | Wikipedia "Eight-thousander", raw wikitext (https://en.wikipedia.org/w/index.php?title=Eight-thousander&action=raw) | read |
| 8K | 8000ers.com, General Info, Geographical facts of the Main 8000ers (https://www.8000ers.com/cms/en/8000ers-mainmenu-205.html) and the Annapurna I page (https://www.8000ers.com/cms/en/annapurna-i-general-info-186.html) | read |
| - | Alan Arnette, 7 Apr 2025 post (cited in the route file) | NOT read: the server returned a bot-check page ("One moment, please...") |
| - | AAJ 1979 American Women's expedition article (cited in the route file) | NOT read: publications.americanalpineclub.org answers 301 to americanalpineclub.org, which this session's network refuses |
| - | peregrinetreks.com, himalayan-database.climbing-history.org (cited in the route file) | NOT read: hosts not allowed |

## Field table

"Current" is the value in the data files today. Verdict: CONFIRMS, CORRECTS, FILLS (was null/empty), NEW.

### Peak identity and coordinates

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| elevationM | 8091 | 8091 m | HDB-P; 8K; WP-A | HDB-P and the 8K table give 8091 m; WP-A: "elevation_m = 8091"; checked against the page on 2026-12-29 | CONFIRMS |
| summit lat/lon | 28.5961 N, 83.8203 E | 28°35'46"N 83°49'13"E = 28.59611, 83.82028 | WP-A | "coordinates = {{coord\|28\|35\|46\|N\|83\|49\|13\|E\|type:mountain_region:NP_scale:100000\|format=dms\|display=inline,title}}" (the infobox field `coordinates_ref` is empty, so Wikipedia gives no citation for it) | CONFIRMS to 4 decimals |
| summit lat/lon (second source) | same | 28°35'45"N 83°49'15"E = 28.59583, 83.82083 | 8K | row of the table of geographical facts; height 8091 m, prominence 2984 m; checked against the page on 2026-12-29 | Differs by 1" lat and 2" lon (about 30 m N-S, 55 m E-W). See Conflicts |
| range | Annapurna Himal | Annapurna Himal | HDB-P; 8K | in our words, as in the value given; checked against the page on 2026-12-29 | CONFIRMS |
| prominence (not in file) | - | 2984 m | 8K; WP-A | WP-A: "prominence_m = 2984"; the 8K table agrees; checked against the page on 2026-12-29 | NEW (optional) |
| waypoint lat/lon for BC, C1, C2, high camp | general-knowledge values | none found | - | No fetched page states camp coordinates | STILL UNVERIFIED |

### Camp altitudes (north face normal route)

HDB expedition records carry a "Camp Sites" line per expedition. The modern values are tightly clustered and differ from the file.

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| bc altM | 4600 / 4600 / 4600 | 4,200 m in almost every modern HDB record (range 4,050-4,200); ExplorersWeb says 4,000 m; 1977-1980 Dutch Rib teams 4,330-4,400 m | HDB-E ANN1-211-03; ANN1-171-01; ANN1-783-01; EW-G | full 2021 camp list: base 4,200 m (4 April), C1 5,080 m, C2 5,560 m, C3 6,413 m, C4 6,986 m, top on 16 April; checked against the page on 2026-12-29 | CORRECTS. 4,600 m appears on no fetched page |
| c1 altM | 5030 / 5200 / 5100 | 5,000-5,200 m; modal values 5,000, 5,050, 5,066, 5,080, 5,100, 5,200. Outliers: 4,800 (one 2024 report), 4,900 (1979) | HDB-E ANN1-211-05, -211-02, -231-01; EW-G; HDB-E ANN1-783-01 | 2024 to 2016 dates run from 25 March to 5 April; the 1978 C1 is the 16,500 ft figure the notes took from AAJ 1979; checked against the page on 2026-12-29 | CONFIRMS typical 5,100 and max 5,200; min should be 5,000 |
| c2 altM | 5650 / 6200 / 5650 | 5,400-5,700 m; modal 5,500 (most 2019-2026 records), also 5,515, 5,540, 5,560, 5,585, 5,600, 5,700 | HDB-E ANN1-261-01, -231-02, -161-01; EW-G; ANN1-783-01 | single records: 2026 5,500 m; 2023 5,400 m (12 March); 2016 5,700 m; 1978 5,640 m; EW-G 5,700 m; checked against the page on 2026-12-29 | CORRECTS max. No fetched page puts a normal Camp 2 at 6,200 m; EW-G uses 6,200 m only for a forced bivouac above C2, where a very tired party pitched its tent on exposed ground. One 2023 team abandoning the normal route logged "C2 07/04 6000m" |
| Camp 3 (not a waypoint today) | omitted, *no altitude is sourced* | 6,200-6,600 m, modal 6,400 and 6,500 (also 6,413, 6,425, 6,430, 6,450, 6,330; "lower C3" 6,300-6,330 in 2023; 6,780 in 2017) | HDB-E ANN1-211-03, -251-01, -261-04; EW-G; EW-RF | EW-G gives 6,600 m; EW-RF puts its Camp 3 tent at 6,400 m, about 1,700 m under the top; checked against the page on 2026-12-29 | FILLS: Camp 3 can now be a waypoint |
| high-camp (Camp 4) altM | 7100 / 7400 / 7200 | 6,700-7,300 m. 2010-2019: 6,950-7,200 (C4B 7,300 once). 2021: 6,986. 2022: 6,800. 2023: 6,700. 2024: 6,700 and 7,100 (two tent sites). 2025: 6,970 (private no-O2 camp only). 2026: 6,750-6,900 | HDB-E ANN1-101-04, -161-01, -161-03, -211-03, -221-01, -231-06, -251-04, -261-02; EW-G; EW-LL | two climbers of 2025 slept at 6,900 m, higher than the rest at 6,750 m; EW-G finds 7,000 m low enough to sleep well; EW-LL gives 6,950 m; checked against the page on 2026-12-29 | CORRECTS. 7,400 m as a normal-route high camp appears on no fetched modern record; 7,300-7,600 m are the C5/C6 of the 1977-1980 six-camp expeditions ("C5(14/10,7375m)" 1978; "C5(28/04,7300m),C6(29/04,7500m)" 1980) |
| "2025 teams summited from C3" | flag text | Confirmed, with one exception | EW-AV; HDB-E ANN1-251-03, -251-04 | EW-AV: crevasses and ice held up the rope, so the leaders gave up a fourth camp; that makes summit day longer, with a start in the afternoon and a night of climbing. HDB: three high camps on all six 2025 records. The exception was a small C4 at almost 7,000 m by two climbers without oxygen, who found the way from C3 too long; checked against the page on 2026-12-29 | CONFIRMS (source changed from Arnette, unread, to EW-AV and HDB) |
| 2026 camp pattern | not in file | Four camps again; O2 users went from C3, no-O2 from C4 | HDB-E ANN1-261-02; EW-26a | all four 2026 records list four high camps; checked against the page on 2026-12-29 | NEW |
| summit altM | 8091 | 8091 | as above | | CONFIRMS |
| Dutch Rib camps, historical | notes only | 1977 first ascent of the rib: BC 4,400, C1 5,100, C2 5,800, C3A 6,300, C3B 6,500, C4 6,850, C5 7,350. 1978: BC 4,330, C1 5,030, C2 5,640, C3 6,400, C4 7,010, C5 7,375 | HDB-E ANN1-773-01, ANN1-783-01 | dates of the 1977 camps run from 6 September to 11 October; top on 13 October; checked against the page on 2026-12-29 | CONFIRMS the notes' 5,650 m (5,640) for older Dutch Rib expeditions |
| French 1950 camps | not in file | C1 5,100, C2 5,900, C3 6,600, C4 6,900, C4B 7,160, C5 7,500 | HDB-E ANN1-501-01 | base camp at 5,000 m on 18 May; top on 3 June; checked against the page on 2026-12-29 | NEW (context) |

### Route line options

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| French, German, Dutch Rib lines exist between C2 and C3 | season.notes | Confirmed | EW-G | EW: an Italian pair preferred the French line, two others thought the German one safer; picture captions show the Dutch Rib in blue and the French line in red; checked against the page on 2026-12-29 | CONFIRMS |
| Upper mountain options | not in file | Two finishes from C4 | EW-G | the French line goes level at 7,800 m and gets technical and exposed higher up; the German line goes to the col east of the main summit and along the ridge, longer but less technical; checked against the page on 2026-12-29 | NEW |
| *modern teams usually take the German route or the Dutch Rib* | season.notes | Not found on any fetched page. HDB labels almost every 2010-2026 expedition simply "N Face"; exceptions "N Face (east of Dutch Rib)" (2010), "N Face (German route)" (2010), the N Face by the German line of 1980, left of the rib (2011), "N Face (Dutch Rib)" (2019, the Seven Summit Treks group) | HDB-E expedition list; EW-LL | in our words, as in the value given; checked against the page on 2026-12-29 | STILL UNVERIFIED as a general statement |
| Dutch Rib character | hazard note | Knife-edge rib chosen to stay out of Sickle avalanches; 45-55 degree ice | HDB-E ANN1-773-01, ANN1-783-01, ANN1-793-01 | 1977 party: avalanches all night, none of which reached the rib; 1979 party: C4 at 21,300 ft at the rib's top, under the upper glacier plateau; checked against the page on 2026-12-29 | CONFIRMS, adds detail |
| Technical difficulty C2-C3 (German line) | not in file | 45-55 degree ramps, short 70 degree steps | EW-G | in our words, as in the value given; checked against the page on 2026-12-29 | NEW |

### Hazards by section

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| bc-to-c1 hazards | empty | Rockfall on the lower traverse; otherwise benign | EW-G | the traverse leads to a place called Crampon Point; then an easy and fairly safe walk uphill; checked against the page on 2026-12-29 | FILLS |
| c1-to-c2 hazards | avalanche sev 2, *The approach by the Dutch Rib crosses several avalanche paths* | Crevassed plateau; avalanches reach the C1-C2 ground and Camp 2 itself | EW-G; HDB-E ANN1-783-01; ANN1-231-05 | EW-G: a very large plateau full of crevasses; Camp 2 is wide and on snow but not very safe. 1978: a big avalanche on 6 September at 10:45 am flattened tents at C1. 2023: an avalanche took a tent left at the upper site, and the party went down to the lower C2 at 5,500 m; checked against the page on 2026-12-29 | CONFIRMS avalanche, ADDS crevasse. The wording about "the Dutch Rib approach" belongs to C2-C3, not C1-C2: the rib starts above C2 |
| c2-to-high-camp: avalanche funnel | avalanche sev 3 | Confirmed | EW-10; EW-G | EW-10: seracs above feed a couloir whose foot the normal route crosses. EW-G: the route crosses toward the face under the overhanging seracs of the Sickle, below a cone-shaped couloir with a large serac; checked against the page on 2026-12-29 | CONFIRMS |
| c2-to-high-camp: April 2025 avalanche | *a fatal avalanche struck above Camp 2 in April 2025* | 7 April 2025, about noon, about 5,600 m, between C2 and C3; two hired staff carrying oxygen were killed (not found) | HDB-D; HDB-E ANN1-251-04; EW-MS | HDB-E has the avalanche coming from above Camp I at about noon while oxygen was being carried up; EW-MS gives the same height and hour; checked against the page on 2026-12-29 | CONFIRMS and sharpens (date, time, altitude, count) |
| c2-to-high-camp: serac / falling ice | serac sev 3 | Confirmed, with two dated strikes | EW-G; EW-AV; EW-LL | EW-G: pieces of ice fall all the time and can set off avalanches. EW-AV: on 4 April a piece of serac hit a climber on head and hand. EW-LL: on 16 April rock or ice struck Camp 3; checked against the page on 2026-12-29 | CONFIRMS |
| c2-to-high-camp: crevasse | not in file | Crevasses on the rappels between C3 and C2 | HDB-E ANN1-231-03 | the fall was at 6,000 m, on an abseil with a rope that was too short; the climber was brought out alive after three nights; checked against the page on 2026-12-29 | NEW |
| C3 to C4 | not a section | Short, less serac-exposed, avalanche-prone when loaded | EW-G | 400 m of height, not straight, between seracs and crevasses to the left; the slope is steep enough to slide when loaded with new snow; checked against the page on 2026-12-29 | NEW |
| high-camp-to-summit: altitude note *lots of oxygen, little acclimatisation* | altitude sev 3 | Supported in substance by 2025 and 2026 reports; the exact phrase was not found (it is from the unread Arnette post) | HDB-E ANN1-251-06; EW-RF; EW-26b | one party had been up to C2 only once; EW-RF had time for one rotation and did not feel well acclimatised; checked against the page on 2026-12-29 | CONFIRMS in substance |
| high-camp-to-summit: *A 1979 leader judged there is probably no truly safe route* | avalanche sev 2 | Confirmed on the HDB record (autumn 1979 Dutch Rib expedition, three members killed in camp) | HDB-E ANN1-793-01 | in our words, as in the value given; checked against the page on 2026-12-29 | CONFIRMS. It is a whole-mountain remark, not specific to the summit section |
| high-camp-to-summit: cold / frostbite | not in file | Repeated frostbite on summit pushes | HDB-E ANN1-231-06, ANN1-261-02, ANN1-261-04; EW-26b | a big toe (second degree) and three fingers of a right hand; two climbers reported a wind chill of -40 °C, which the source could not confirm; checked against the page on 2026-12-29 | NEW |
| high-camp-to-summit: crowding | not in file | Queue below summit in 2026; long lines in 2025 | HDB-E ANN1-261-02; EW-AV | the queue was in the last 300 m, with hours of waiting; EW-AV has long lines on the ropes; checked against the page on 2026-12-29 | NEW |
| high-camp-to-summit: fall / unroped ground | not in file | Gaps in the fixed line high up; falls are the second cause of death | HDB-E ANN1-261-03, ANN1-251-05; HDB-D | a short piece at about 7,700 m had no rope; on the second push of 2025 it ended at about 7,600 m; 18 of 75 deaths are falls, two of them on 25 March 2015 at 7,400 m; checked against the page on 2026-12-29 | NEW |
| Summit ridge | not in file | 15-20 minutes along the ridge, unroped in 2017 | EW-G | the climbers thought this part safe enough without a rope; checked against the page on 2026-12-29 | NEW |
| Descent weather | not in file | Storm descent C4 to C2 in avalanche conditions (2017) | EW-G | in our words, as in the value given; checked against the page on 2026-12-29 | NEW |

### Fixed rope

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| fixedRope (all sections null) | null | Ropes along the whole route in recent commercial seasons; upper part fixed just ahead of the summit push | EW-10 | the reason given is the crevassed ground; the upper part has lately been roped just before the clients go up; checked against the page on 2026-12-29 | FILLS (qualitative) |
| Fixed rope metres | gap | HDB "Fixed Rope (m)" field: 4000 (2018, a single team that fixed the route), 1800 (2010), 200-250 (small 2010/2017 teams); 0 on most records, meaning not recorded | HDB-E ANN1-181-01, ANN1-101-02 | in our words, as in the value given; checked against the page on 2026-12-29 | NEW, low confidence as a route total |
| 2025 rope fixing | flag | Fixed to C3 (6,500 m) on 19 Mar 2025; to summit 6 Apr on the third attempt | HDB-E ANN1-251-01; EW-RF | EW-RF: the push began at once after the rope was up, four weeks after the rope team first came; checked against the page on 2026-12-29 | CONFIRMS |

### Summit day

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| typicalStart | *midnight; one operator quotes summit between 7 and 10 am* | From C4 (6,700-7,000 m): midnight (2017, 2025 no-O2); 7:30-9 pm (2019, 2023, 2024, 2026). From C3 (about 6,400 m) with oxygen: 4-7:20 pm the evening before (2023, 2025, 2026) | EW-G; HDB-E ANN1-251-04, -261-02, -261-03, -231-06, -241-01, -251-06, -261-01, -251-05; EW-AV | single records: 7:30 pm on 17 April, 8 pm with the top at 6:24 am, 8:25 pm on 13 April; from C3 7:20 pm on 6 April, 7 pm on 17 April with the top at 6:32 am and C3 again at 12:30 pm, about 5 pm from 6,700 m, and 4 pm (EW-AV); checked against the page on 2026-12-29 | CORRECTS: midnight is one case; evening starts dominate |
| Summit times recorded | "7 to 10 am" (operator) | 06:24 to 16:30. 2025 HDB team times: 07:50, 08:22, 08:38, 10:10, 15:00. 2026: 06:24, 06:25, 06:32, 09:00, 10:00, 10:15, 14:00. 2023: 07:00, 09:00, 09:20, 11:15, 11:35, 12:00, 15:30. 2021: 13:00-14:00. 2019: 15:00-16:00. 2010: 13:30, 16:00 | HDB-E Smt/HP Time fields and reports | the record of 16 April 2021 has 13:00; checked against the page on 2026-12-29 | CORRECTS: 7-10 am is the fast end only |
| hoursRoundTrip | 9 / 13 | From C4: 14 h (2025, no O2: 00:00 up, 10:30 summit, 14:00 C4); 16 h (2023: 20:00, 08:00, 12:00); about 20 h (2024 no O2: 20:25, 10:45, 16:00-17:00); 21 h (2023: 20:00, 10:00, 17:00); about 23 h (2019: 20:40, 16:00, 20:00). From C3: 17.5 h (2026 with O2); 18 h (2026: 18:00, 09:00, 12:00); 19.7 h (2025: 19:20, 09:15, 15:00); 22 h (2023: 19:00, 12:00, 17:00); 24 h (2026: 18:30, 10:00, 18:30) | HDB-E ANN1-251-04, -231-06, -241-01, -241-02, -191-01, -261-01, -261-04, -251-06, -231-02; EW-RF | 10 minutes on top in the 14-hour case; from C3 one party left at 6:30 pm, was on top at 10 am and back at 6:30 pm; EW-RF: top shortly before 9:20 am, C3 at about 3 pm; checked against the page on 2026-12-29 | CORRECTS: no fetched record shows a 9-13 h round trip |
| Ascent time C4 to summit | null (hoursUp) | 10 to 14.5 h in most records (10 h 2017 and 2023; 10.4 and 11 h 2026 with O2; 10.5 h 2025 no O2; 12-14 h 2023; 14.3 h 2024 no O2); 17-19 h in the slow 2019 push. One no-O2 rate: 100 m/h | EW-G; HDB-E | EW-G: 1,000 m of height at 100 m an hour, top at 10 am; one late 2023 party took 14 hours from C3; checked against the page on 2026-12-29 | FILLS |
| Descent summit to C4 | null (hoursDown) | 3.5 h (2025), 4 h (2019, 2023), 4.5 h (2023), 5.5 h (2024), 7 h (2023) | HDB-E as above | two climbers left the top at 11:20 am and were at the upper C4 at about 5 pm; checked against the page on 2026-12-29 | FILLS |
| Other camp-to-camp times | null | Only scattered: BC to C3 direct in 9 h (acclimatised pair, 2023); C4 7,000 m to C2 in 2 h and BC by 1:30 pm (2019); C4 to BC 13 h (2024); summit to BC in one push arriving 8:47 pm after a 6:24 am summit (2026) | HDB-E ANN1-231-05, -191-01, -241-02, -261-03 | BC to C3 on 15 April; from C4 at 7 am, C2 at 9 am, BC by 1:30 pm the same day; checked against the page on 2026-12-29 | PARTIAL: no BC-C1, C1-C2, C2-C3 ascent times found |
| turnaround | *some operators pre-define 10-11 am (low-reliability source)* | No fetched page states a turnaround time. Recorded behaviour contradicts a 10-11 am cut-off as general practice: summits logged at 14:00 (2021, 2026), 15:00-16:00 (2019), 15:30 (2023), 16:00 (2010). Individual turn-backs were personal decisions at 18:00 at 6,800 m (2025), 21:00 at 6,600 m (2025), 05:00 at 7,500 m for cold (2026), 15:00 at 7,900 m for weather (2025) | HDB-E ANN1-251-03, -251-06, -261-02, -251-05, -231-01; EW-LL | one climber turned back at 6 pm at about 6,800 m because of the conditions and the length of the day, another at 5 am at 7,500 m, a third at 7,900 m at 3 pm in bad weather; EW-LL: start at 2 am on 27 April, top at 4 pm; checked against the page on 2026-12-29 | STILL UNVERIFIED as a rule; the 10-11 am figure should stay flagged and not be used as a default |

### Oxygen

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| typicalUse start altitude | *no start altitude or flow rates sourced* | Most start at Camp 3 (about 6,400 m); a few from Camp 2; some from C4 or from 6,800-7,700 m | EW-RF; HDB-E ANN1-251-06, -231-02, -261-04, -211-02 | at least two people were seen with masks from Camp 2; other records have oxygen from C3 to top and back to C3, from 6,800 m, from 7,200 m with 7,500 m on the way down, and from C4 (2021); checked against the page on 2026-12-29 | FILLS start altitude |
| Share using oxygen | not in file | 2025: 40 with, 5 without. 2010: 23 of 26 summiters without. 2026: 8 of 27 foreign permit holders planned no-O2, four succeeded without | EW-26a; EW-LL; EW-26b | the 2025 figures are the database's as given by the site; 2010 and 2026 as in the value column; checked against the page on 2026-12-29 | NEW |
| Flow rates | not sourced | Not found | - | - | STILL UNVERIFIED |

### Season

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| season.main | spring (pre-monsoon) | Spring carries nearly all modern activity and success: member ascent rate 32.2% spring, 8.9% autumn, 4.0% winter (1950-2024). Since 2019 every successful expedition is spring | HBN ascent-rate-by-season table; HDB-X | members above base camp and ascents: 792 and 255 in spring, 549 and 49 in autumn, 151 and 6 in winter; HBN notes higher autumn death rates here and on Kangchenjunga for members and hired staff alike; checked against the page on 2026-12-29 | CONFIRMS |
| season.summitWindow | *early to mid April; first 8000 m peak of the spring season (2025 summits on 6-7 April)* | HDB team summit dates: 2025: 6-7 Apr. 2026: 18-19 Apr. 2024: 12-14 Apr. 2023: 15-17 Apr (plus one on 5 Jun). 2022: 28 Apr. 2021: 16 Apr. 2019: 23 Apr. 2018: 13 May. 2017: 11 May. 2016: 30 Apr-1 May. 2010: 17 and 27 Apr | HDB-E Smt/HP Date fields; EW-10; HDB-E ANN1-251-01 | records of 6 April 2025, 18 April 2026, 28 April 2022 and 13 May 2018; EW-10 says that commercial teams start their spring here; HDB calls it the first 8,000 m summit of spring 2025; checked against the page on 2026-12-29 | CORRECTS: commercial window 2021-2026 is 6-28 April; small independent teams 2016-2018 summited 30 April-13 May |
| Base camp arrival / expedition length | not in file | Teams reach BC 7-30 March (most 20-30 March); 3-4 weeks if pre-acclimatised | HDB-E Arrived BC fields; EW-10 | one operator began on 22 March and reckoned 35 days, or three to four weeks for clients who come acclimatised and meet good weather; checked against the page on 2026-12-29 | NEW |
| Camp 1 usage | not in file | Often skipped after the first rotation | EW-G | it serves the first rotation and the carrying of loads; most pass it by later, also on the summit push; checked against the page on 2026-12-29 | NEW |
| Helicopter use | not in file | Resupply of camps and airlifts from C3/C4 are routine | EW-10; EW-26b | EW-10: helicopters supply the four camps and take down the sick and injured, or people who wish to avoid the most dangerous part; EW-26b finds airlifts from higher camps common; checked against the page on 2026-12-29 | NEW |

### Totals and fatality rate, by measure

| Measure | Value | Period / source date | Source | Exact quote (open sources); in our words for the five sites | Relation to current notes |
|---|---|---|---|---|---|
| Expeditions, successes | 270 expeditions, 109 successful (40.4%) | 1950 through Spring 2026 | HDB-X Totals row | 270 expeditions, 109 successful (40.4 per cent); 1,690 members, 1,589 of them above base camp, 828 hired above base camp; ascents 354 by members and 259 by hired; deaths 55 and 20; checked against the page on 2026-12-29 | NEW |
| Ascents (summit successes) | 613 = 354 members + 259 hired | through Spring 2026 | HDB-X; HDB-M | summits 280 by men and 74 by women among members, 259 by hired staff; deaths 52 men and 3 women among members, 20 hired; checked against the page on 2026-12-29 | Updates 559 |
| Deaths | 75 = 55 members + 20 hired | through Spring 2026 | HDB-D; HDB-X | in our words, as in the value given; checked against the page on 2026-12-29 | CONFIRMS 75 |
| Deaths per 100 ascents (broad ratio, all deaths over all summit successes) | 12.2% (75/613, my division of the HDB totals) | through Spring 2026 | HDB-X | as above | Supersedes 13.42% |
| Same ratio as published | 13.42% (75 deaths, 559 ascents) | stated "As of February 2025" by Wikipedia citing Guinness | WP-A | "As of February 2025, its fatality rate was 13.42% (75 deaths from 559 ascents), according to [[Guinness World Records]]" | CONFIRMS the notes' figure, but see Conflicts: 75 and 559 are the HDB totals through spring 2025, not February 2025 |
| Same ratio, older data | 31.9% (61 deaths, 191 ascents) | 1950 to March 2012, Jurgalski / 8000ers.com via The Economist | WP-8 | table header "From 1950 to March 2012"; row "Annapurna I ... 191 ... 61 ... 31.9% ... 4.05%"; footnote: "This should not be mistaken as being a '''death rate''' ... it includes '''all''' deaths from '''all''' activities undertaken above base camp" | CONFIRMS the notes' 31.9% and fixes its definition and date |
| Member death rate (deaths per member above base camp) | 3.67% (55 of 1,497) | 1950-2024 | HBN Table D-3 | 260 expeditions; members 55 deaths among 1,497 (3.67); hired 18 among 727 (2.48); together 73 among 2,224 (3.28); checked against the page on 2026-12-29 | Close to the notes' "75 (3.64% of climbers)"; exact basis of 3.64% and of 557 not found |
| Hired death rate | 2.48% (18 of 727) | 1950-2024 | HBN Table D-3 | same row | NEW |
| All persons above BC | 3.28% (73 of 2,224) | 1950-2024 | HBN Table D-3 | HBN: members' rates of 2.94 on Kangchenjunga, 2.99 on Dhaulagiri and 3.67 on Annapurna, much above the others; checked against the page on 2026-12-29 | NEW |
| Member death rate, updated | 3.46% (55 of 1,589) | through Spring 2026, my division of HDB-X totals | HDB-X | Totals row above | NEW |
| Older member rate | 4.05% | 1950-2009, HBN 2011 edition as cited by Wikipedia | WP-8 | "HDB estimates the probability of death for a climber attempting the summit of an eight-thousander is still highest for Annapurna I (4%)" | context |
| Member death rate by season | spring 2.53% (20/792), autumn 5.46% (30/549), winter 3.31% (5/151) | 1950-2024 | HBN Table D-12 | members above base camp and deaths: spring 792 and 20 (2.53), autumn 549 and 30 (5.46), winter 151 and 5 (3.31); checked against the page on 2026-12-29 | NEW |
| Member avalanche death rate by season | spring 1.14% (9/792), autumn 2.91% (16/549), winter 1.33% (2/151) | 1950-2024 | HBN Table D-24 | in our words, as in the value given; checked against the page on 2026-12-29 | NEW (fills the notes' gap on avalanche share) |
| Cause of death, all 75 | Avalanche 39 (52%); Fall 18; Falling rock/ice 4; Crevasse 4; AMS 3; Unknown 2; Icefall collapse 1; Exhaustion 1; Disappearance 1; Illness non-AMS 1; Other 1 (my count of the HDB-D rows) | through Spring 2026 | HDB-D | each row of the report ends with the cause and the height, for example an avalanche at 6,700 m; checked against the page on 2026-12-29 | NEW |
| Deaths by season | autumn 40, spring 30, winter 5 (my count) | through Spring 2026 | HDB-D | - | NEW |
| Deaths since 2015 (count only) | 2 on 25 Mar 2015 (falls, 7,400 m, after summiting); 1 on 23 May 2019 (AMS, 7,550 m, after summiting); 1 on 17 Apr 2023 (AMS, 6,700 m, after summiting); 2 on 7 Apr 2025 (avalanche, 5,600 m) | HDB-D | "2023 Spr / Apr 17 / ... AMS (6700m)" | NEW |
| Era split (my sums of HDB-X season rows; not a published table) | 1950-1989: 32 member deaths / 518 above BC = 6.2%. 1990-2009: 13 / 593 = 2.2%. 2010-2026: 10 / 478 = 2.1%, hired 3 / 415 = 0.7%, 13 deaths against 456 ascents. 2021-2026: 1 / 263 members, 2 / 281 hired, 315 ascents | HDB-X | season rows, e.g. "2025 Spr 6 6 100.0 66 66 63 23 22 0 2" | NEW, derived |
| Record seasons | 2021: 67 summits (EW-G: *a record 67 climbers reached the summit*; HDB-X 2021 Spr: 36 members + 31 hired = 67). 2023: 83 (36 + 47). 2025: 45 (23 + 22), *a record number of permits ... 66 at last count* (EW-RF; HDB-X total members 66). 2026: 54 (21 + 33) | HDB-X; EW-G; EW-RF | as quoted | NEW |
| "Most dangerous" ranking today | Nanga Parbat has overtaken Annapurna on the deaths-per-summit list | EW-10 | in our words: the new logistics have brought many more ascents, so that Nanga Parbat leads the list again; checked against the page on 2026-12-29 | NEW |

## Conflicts between sources

1. Summit coordinates. Wikipedia 28°35'46"N 83°49'13"E against 8000ers.com 28°35'45"N 83°49'15"E. The stored 28.5961, 83.8203 equals the Wikipedia value. The two differ by about 60 m, well under the uncertainty of any camp position, but neither page states a datum or survey source, and the Wikipedia infobox carries no reference for it. The summit is a ridge with several tops (Wikipedia Eight-thousander: "false summits on Annapurna I (a long ridge with multiple summits)"), so the point should still be snapped to the highest cell of the terrain model.
2. Base camp altitude. ExplorersWeb guide 4,000 m; HDB records 4,050-4,200 m (overwhelmingly 4,200); 1977-1980 teams 4,330-4,400 m and planning notes "usual site about 4500m"/"4800m". The stored 4,600 m matches none of them.
3. Camp 2. ExplorersWeb 5,700 m; HDB mostly 5,500 m. Both are inside 5,400-5,700. The stored upper bound of 6,200 m is not a Camp 2 on any fetched page.
4. Camp 3. ExplorersWeb 6,600 m; HDB 6,200-6,500 m (6,780 once, 2017). In 2023 several reports distinguish a "lower C3" at 6,300-6,330 m.
5. High camp. Older notes 7,100-7,400 m against HDB 2021-2026 at 6,700-6,986 m. The trend is downward: Camp 4 has moved from about 7,100 m (2016) to 6,700-6,900 m (2023-2026), and in 2025 it was not placed at all by the agencies.
6. Camp numbering. One 2016 Korean record numbers the camps differently ("C1(25/03,5800m),C2(04/04,6400m),C3(15/04,7000m)"), and one 2025 record has an obvious entry error ("C2(03/04,6500m),C3(05/04,6500m)"). Both were excluded from the ranges.
7. 2025 avalanche location. HDB text has "above Camp I|" (a typing error; reads as Camp II given "+5600 meters"); other HDB reports and ExplorersWeb say between C2 and C3. HDB lists the death altitude as 5,600 m, which is at or just above a 5,500 m Camp 2. One witness was coming down from C3, at 5,700 m, when the avalanche came.
8. Date stamp of the 13.42% figure. Wikipedia says "As of February 2025" (citing a Guinness page it dates 7 February 2026). But 559 ascents and 75 deaths equal the HDB totals only after spring 2025 is included (HDB through 2024: 514 ascents and 73 deaths; spring 2025 added 45 ascents and 2 deaths). So the figure is an HDB-through-2025 number; "February 2025" is wrong or refers to something else. The Guinness page itself was not reachable.
9. HBN expedition count: Table D-3 gives 260 expeditions for 1950-2024, Appendix row gives 265. Members above BC (1,497) and deaths (55 + 18) agree between the two.
10. 2017 summit date inside the ExplorersWeb guide: the text says the team summited on 11 May, a photo caption says 7 May. HDB has 11 May 2017 (09:30).
11. 2025 summit start from C3 quoted by one HDB report as "Camp 3 (6700m)" and dated "March 6/7"; the same record's member report gives C3 at 6,400 m and the summit date is 7 April.
12. Fatality measure. 31.9% (to March 2012), 13.42% (through 2025) and 12.2% (through spring 2026) are the same broad ratio at different dates, falling because 422 of the 613 ascents came after 2012 with few deaths. 3.67% is a different measure (member deaths per member above base camp). They must never be shown side by side without the label.

## Still unverified, and why

- Camp latitude/longitude for BC, C1, C2, C3, C4: no fetched page gives coordinates. They stay approximate.
- Camp-to-camp ascent times for BC-C1, C1-C2, C2-C3, C3-C4: not stated on any fetched page (only the scattered descent and through-push times listed above).
- A fixed turnaround time: none found. The 10-11 am figure remains single-sourced to an unread low-reliability site.
- Oxygen flow rates and bottle counts: not found.
- Total metres of fixed rope on the modern route: only one team figure (4,000 m, 2018).
- *Modern teams usually take the German route or the Dutch Rib*: not found; HDB route labels do not distinguish the lines in most years. The route file's source for this (the 2010 longline article) says only that one 2010 team climbed just east of the Dutch Rib.
- The Alan Arnette 7 April 2025 post (bot-check page) and the AAJ 1979 article (redirects to a refused host) were not read. Their claims used in the file are now supported from HDB and ExplorersWeb instead, except the exact phrase on much oxygen and little acclimatisation.
- peregrinetreks.com (6,200 m Camp 2, 7-10 am summit) and himalayan-database.climbing-history.org were not reachable. The HDB mirror's content was checked on the official HDB site instead.
- The Guinness page behind 13.42% and the notes' "557 ascents / 3.64% of climbers" row: not reachable; nearest verified figures are 559 ascents and 3.67%.
- 8000ers.com route, nation and fatality tables for Annapurna are PDF downloads with "Statistics to 31.12.2009!"; not opened, superseded by HDB.
- Hazard severity numbers (1-3) remain an editorial encoding.
- True-summit issue: only the general Wikipedia sentence was read; Jurgalski's Annapurna summit-ridge report was not.
