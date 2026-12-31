# Makalu (Makalu La / NW Ridge) - verification notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The pages were checked on 2026-12-29, as this file already recorded. Quotations from Wikipedia and other open sources stay.

Read date: 2026-12-29 (UTC). Every value below was read on a fetched page (curl through the session proxy). "HDB" = the official Himalayan Database Online at www.himalayandatabase.com, which states that the online data show its latest update, that of spring and summer 2026. "EW" = explorersweb.com.
Rows marked *computed* are my arithmetic over rows of a fetched HDB report, not a figure printed on the page.
People who died in 2023 or later are not named here; events are given by date, place and number.

## Pages read

| Key | URL | What it is |
|---|---|---|
| HDB-PEAKLIST | https://www.himalayandatabase.com/downloads/HD%20Peak%20List.pdf | HDB peak list (June 2026) |
| HDB-XSTAT | https://www.himalayandatabase.com/scripts/peakxstat.php (POST Peak_ID=MAKA; form at /Online/peakxstat.html) | Peak Expedition Statistical Summary, all years/seasons |
| HDB-SMTR | https://www.himalayandatabase.com/scripts/peaksmtr.php (POST Peak_ID=MAKA, 2016-2026) | Peak Ascents Report |
| HDB-DEAD | https://www.himalayandatabase.com/scripts/peakdead.php (POST Peak_ID=MAKA) | Peak Deaths Report |
| HDB-16101 | https://www.himalayandatabase.com/scripts/getexprecrd.php (POST ExpList=MAKA161012016) | Expedition record MAKA-161-01, spring 2016 |
| HDB-22102 | https://www.himalayandatabase.com/scripts/getexprecrd.php (POST ExpList=MAKA221022022) | Expedition record MAKA-221-02, spring 2022 |
| HDB-HOME | https://www.himalayandatabase.com/ and /online.html | coverage statement |
| EW-GUIDE | https://explorersweb.com/makalu-a-climbers-guide/ | 1 Apr 2022 route guide (Nepali guide interviewed) |
| EW-20220509 | https://explorersweb.com/adrian-ballinger-skies-makalu/ | 9 May 2022 |
| EW-20220510 | https://explorersweb.com/makalu-fkt-ecuadorians-climb-in-17h-18m/ | 10 May 2022 |
| EW-20220511 | https://explorersweb.com/summit-night-in-nepal-makalu-kangchenjunga-everest/ | 11 May 2022 |
| EW-20220512 | https://explorersweb.com/summit-day-on-everest-makalu-and-kangchenjunga/ | 12 May 2022 |
| EW-20240504 | https://explorersweb.com/makalu-summits-2/ | 4 May 2024 |
| EW-20240411 | https://explorersweb.com/makalu-summits/ | 11 Apr 2024 |
| EW-20250506 | https://explorersweb.com/dramatic-no-oxygen-ascent-of-makalu/ | 6 May 2025 |
| EW-20250508 | https://explorersweb.com/summit-action-on-makalu-as-climbers-reach-camp-3/ | 8 May 2025 |
| EW-20260112 | https://explorersweb.com/winter-makalu-team-ready-for-summit-push/ | 12 Jan 2026 |
| EW-20260131 | https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/ | 31 Jan 2026 |
| EW-20260418 | https://explorersweb.com/summits-on-annapurna-dhaulagiri-and-makalu/ | 18 Apr 2026 |
| EW-20260713 | https://explorersweb.com/nightmare-experience-climber-abandoned-by-local-guide-on-makalu-losing-fingers-to-frostbite/ | 13 Jul 2026 |
| EW-20260910 | https://explorersweb.com/pair-launches-rare-alpine-style-attempt-on-makalu/ | 10 Sep 2026 |
| ARN-47880 | https://www.alanarnette.com/?p=47880 | "Everest 2025: Weekend Update May 4" |
| ARN-2022 | https://www.alanarnette.com/2022/05/09/everest-2022-alpenglow-makalu-success-avalanche-death-on-lhotse/ | 9 May 2022 |
| WIKI | https://en.wikipedia.org/wiki/Makalu | index; infobox |

## Field table

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| peaks.json elevationM | 8485 | 8485 | HDB-PEAKLIST; HDB-16101; WIKI | HDB's peak list and its record 161-01 have 8,485 m; "Elevation 8,485 m (27,838 ft)"; checked against the page on 2026-12-29 | confirms |
| peaks.json elevationM (dissent) | 8485 | 8,463 | EW-GUIDE; EW-20260910 | in our words, as in the value given; checked against the page on 2026-12-29 | conflict, see below; no change |
| peaks.json lat | 27.8897 | 27.88972 | WIKI infobox | "Coordinates 27°53′23″N 87°05′20″E / 27.88972°N 87.08889°E" | confirms (to 4 dp) |
| peaks.json lon | 87.0886 | 87.08889 | WIKI infobox | same | changes: 87.0886 -> 87.0889 (about 30 m east). Wikipedia gives no citation for the coordinate; coordsVerified should stay false |
| peaks.json range | Mahalangur Himal | Mahalangur | WIKI | "It is located in the Mahalangur Himalayas 19 km (12 mi) southeast of Mount Everest, on the China-Nepal border" | confirms range and countries |
| route name | Makalu La / Northwest Ridge (French Route) | Makalu La-NW Ridge | HDB-16101, HDB-22102 (route field); EW-GUIDE | EW calls it the French Route after the first ascent of 1955; checked against the page on 2026-12-29 | confirms |
| route-naming flag | *one describes the 1955 line as north face and northeast ridge* | same | WIKI | "The French team climbed Makalu by the north face and northeast ridge, via the saddle between Makalu and Kangchungtse (the Makalu-La), establishing the standard route." | confirms flag. EW-20260112 adds a third wording, with a fourth camp somewhere on the north ridge |
| bc altM | 4850 | 4,800 / 4,850 / 5,100 (HDB sub-teams); 5,200; 5,250 | HDB-16101; HDB-22102; EW-20250506; EW-GUIDE | records of 4,800 m (two), 4,850 and 5,100 m; EW has a base camp at 5,200 m that is little used, and one at 5,250 m on the moraine of the Barun Glacier, west of the peak; checked against the page on 2026-12-29 | 4850 is one sub-team's figure; widen to 4800-5100, see BC naming conflict |
| abc altM | 5650 | 5,700 (most); 5,650 (two 2016 sub-teams); 5,500; 6,100 | HDB-16101; HDB-22102; EW-20240504; EW-20260112; EW-20250506 | records of 5,700 m (24 and 18 April) and 5,650 m; EW reports of 5,700, 5,500 and 6,100 m; checked against the page on 2026-12-29 | changes typical 5650 -> 5700; range 5650-5700 (5,500 and 6,100 are single outliers) |
| crampon point | not in file | 5,800 m | HDB-22102; EW-GUIDE | 90 minutes from base camp over stones and scree; checked against the page on 2026-12-29 | new information |
| c1 altM | 6150 | 6,100 / 6,150 / 6,300 | HDB-16101; HDB-22102; EW-GUIDE | records of 6,100, 6,150 and 6,300 m; checked against the page on 2026-12-29 | 6150 confirmed as one value; widen to 6100-6300. Several 2016 sub-teams list no C1 at all (ABC -> C2) |
| c2 altM | 6550 | 6,600 (most); 6,550; 6,500; 6,600-6,800 | HDB-16101; HDB-22102; EW-GUIDE; EW-20260112; EW-20260713 | records of 6,600 m (two) and 6,550 m; EW reports of 6,500, 6,600 and 6,600 to 6,800 m; checked against the page on 2026-12-29 | changes typical 6550 -> 6600; range 6500-6800 |
| c3 (Makalu La) altM | 7400-7450, typ 7400 | 7,400 / 7,450 / 7,500; tracker 7,389; 7,250 (outlier) | HDB-16101; HDB-22102; EW-20260112; EW-20240504; EW-20220509; EW-20260713; EW-GUIDE | records of 7,400, 7,450 (two) and 7,500 m; EW: usually about 7,400 m on the broad col between the main summit and Makalu II; one tracker showed 7,389 m; a camp at 7,500 m; the guide's 7,250 m; checked against the page on 2026-12-29 | confirms typical 7400; raise max 7450 -> 7500 |
| c3 is on Makalu La | yes | yes | EW-GUIDE; EW-20260112 | the col lies between the main peak and Makalu II; checked against the page on 2026-12-29 | confirms |
| c4 altM | 7600-7700, typ 7600 | 7,600 / 7,650 / 7,700 / 7,800; some 200m higher than C3; 7,400 (outlier) | HDB-16101; HDB-22102; EW-20220511; EW-GUIDE | records of 7,600, 7,650, 7,700 (two) and 7,800 m; EW: at the foot of the French Couloir, some 200 m above Camp 3; the guide's 7,400 m; checked against the page on 2026-12-29 | raise max 7700 -> 7800; typical 7650 (three of six HDB values) |
| french-couloir foot altM | 7900-8200, typ 7900 | 7,900 (one HDB sub-team); about 8,200 (EW guide); 8,250 high point described elsewhere as at the French Couloir | HDB-16101; EW-GUIDE; HDB-22102 + EW-20220512; EW-20220510 | HDB-16101: given up at 7,900 m at the couloir's foot because it was late; EW-GUIDE: glacier up to the couloir at about 8,200 m; HDB-22102: one climber got to 8,250 m and grew too cold, where EW has the turn-back at the couloir; EW-20220510: past 8,200 m at sunrise; checked against the page on 2026-12-29 | disagreement confirmed and not resolved; two independent accounts point to about 8,200 m, one to 7,900 m. Timing evidence (2016, no-O2 strong climber): C4 at 4 am and the couloir's foot at about 8 am, i.e. about 4 h above a 7,600-7,700 m C4, which fits 8,200 m better than 7,900 m. Proposed typical 8200, min kept at 7900 |
| french couloir character | mixed rock and ice, difficult sections | same | EW-GUIDE; HDB-22102 | mixed ground, hard in places, up to the summit ridge; an abseil of 60 m on rock half way; checked against the page on 2026-12-29 | confirms |
| summit ridge / foresummit | "Summit ridge" exposure only | false summit precedes true summit | EW-GUIDE; HDB-16101; HDB-22102 | EW-GUIDE: the true top is about 120 m further and some mistake the first one for it; HDB-16101: a rope was put on the last traverse; HDB-22102: the ridge is technical and its conditions were hard; checked against the page on 2026-12-29 | new flag |
| Camp 3 skipped in 2025 (season.notes) | *In 2025 almost no team slept at Camp 3.* | NOT about Makalu | ARN-47880 | the page is an Everest update of 4 May 2025; its sentence on Camp 3 is about Everest teams that use oxygen from Camp 2. On Makalu it says only that the rope is up to the top, that summit pushes should start soon, and that 66 foreigners in six teams have permits; checked against the page on 2026-12-29 | **corrects: misattributed, remove** |
| Do teams use Camp 3? | (see above) | Yes, C3 is used by every account read; what varies is whether Camp 4 is used | EW-GUIDE; EW-20220511; EW-20220509; EW-20250508; EW-20250506; EW-20260713; HDB-16101 | EW-GUIDE: strong climbers start from Camp 3, most prefer a fourth camp; EW-20220511: some skip Camp 4; EW-20220509: one camp a day; EW-20250508: two nights at Camp 3 and a visit to Camp 4; EW-20250506: Camp 4 on 3 May; HDB-16101: lists with and without Camp 4; checked against the page on 2026-12-29 | corrects: variant is "summit from C3 vs from C4" |
| summitDay.typicalStart | *before midnight from Camp 3 (single example)* | example not on the cited page; many sourced departures | EW-20240504 (cited page) | the page has one group on top at 7:20 am and a Camp 3 at 7,400 m, and neither a 9:10 am, a midnight nor 7,450 m; checked against the page on 2026-12-29 | the single example is unverified at its cited URL |
| summit-day departures | - | C3 5:30 pm, 8 pm, 8:30 pm, 2:30 am (2016); C4 9 pm (2016); C3 2 am (2022, O2); C4 8 pm (2022, no O2); C3 9 pm, C4 8 pm, 6 pm (2022) | HDB-16101; HDB-22102; EW-20220511 | HDB-16101: 8:30 pm on 22 May, 8 and 5:30 pm, 2:30 am from C3 and 9 pm from C4; HDB-22102: 2 am from C3 and 8 pm on 23 May from C4; EW-20220511: 9, 8 and 6 pm; checked against the page on 2026-12-29 | fills: evening start (about 18:00-21:00) from C3 or C4 is the common pattern; 02:00-02:30 starts by fast parties |
| summit-day durations | hoursRoundTrip null | C3-top-C3: nearly 23 hours (no O2, 2016); about 14 h (fast no-O2, 2016); C4-top-C4: about 19 h (O2 user, 2016), 23 h (no O2, 2025); C3 to top about 7 h (O2, fast, breaking trail, 2022) | HDB-16101; EW-20250506; HDB-22102 + EW-20220509 | HDB-16101: C3 again at 7 pm after almost 23 hours; C3 at 2:30 am, top after 12 h 10 min, C3 at 16:30; C4 at 9 pm and again at about 4 pm; EW-20250506: 23 hours; HDB-22102 with EW-20220509: 2 am, tops between 8:30 and 9 am; checked against the page on 2026-12-29 | fills null: 14-23 h (four data points) |
| summit time of day (*computed*) | - | spring 2016-2026, 440 timed ascents of 550: earliest 01:05, 10th pct 05:00, quartile 06:30, median 08:35, 3rd quartile 10:20, 90th pct 13:00, latest 17:40; 74 at/after 12:00, 36 at/after 14:00 | HDB-SMTR | 554 ascents in the report for those years; each row has date and time, for example 09:30 on 12 May 2016; checked against the page on 2026-12-29 | new; times include rope-fixing teams (e.g. 4:40 pm in EW-20240411 and 5:40 pm in EW-20260418) |
| summitDay.turnaround | null | no turnaround rule found on any page | - | related only: HDB-16101 has a party stopping at 7,900 m because it was late in the day; EW-20220510 has climbers told from base camp that they were a little late; checked against the page on 2026-12-29 | still a gap |
| season.main | spring (pre-monsoon) | spring | HDB-XSTAT (*computed*) | 398 expeditions, 187 successful (47.0 per cent); 2,387 members, 2,201 of them above base camp, 1,250 hired; 574 and 402 on top; 34 and 20 dead; checked against the page on 2026-12-29 | confirms; autumn has produced no ascent since 2016 (one party had the whole peak to itself, as is common then, EW-20260910) |
| season.summitWindow | *May (... inference; no dated window sourced)* | May, with rope-fixing summits from mid-April | HDB-SMTR (*computed*) | Spring ascents 2016-2026 by date: April 39; 1-10 May 145; 11-20 May 245; 21-31 May 110; June 11 (500 of 550 in May). Earliest 10 April (2025), latest 5 June (2023). First-ascent dates per year: 12 May 2016, 11 May 2017, 3 May 2018, 14 May 2019, 9 May 2022, 13 May 2023, 11 Apr 2024, 10 Apr 2025, 18 Apr 2026 | fills: sourced window |
| season.notes "35-day itinerary" | one operator | not checkable | - | alpenglowexpeditions.com is not an allowed host | unverified. HDB-16101 header gives arrival 2016-04-20, departure 2016-05-30, total days "40" for one 2016 expedition |
| oxygen.typicalUse | Alpenglow 2026 packet claims | not checkable at source; HDB gives usage share and examples | HDB-SMTR (*computed*); HDB-22102; HDB-16101 | from 7,500 m to the top (2022 leader); from C2 to the top and back to C2; from C4 and back; a flow of 1.5 litres; checked against the page on 2026-12-29 | operator claims stay unverified; add sourced share |
| fixed rope, whole route | "throughout" (operator) | fixed to summit by a rope team early each season, but with gaps | EW-20240504; EW-20240411; HDB-16101; ARN-47880 | EW-20240504: the rope had been up for weeks; EW-20240411: eight rope fixers on top at 4:40 pm; HDB-16101: an agency's Sherpas roped the whole peak; ARN-47880 as well; checked against the page on 2026-12-29 | confirms in general |
| fixedRope french-couloir-to-summit | null | not reliably fixed at the time of the first pushes | HDB-22102; HDB-16101; ARN-2022; EW-20250508 | HDB-22102: the rope ended below the couloir's top, and 300 m were added for the rest and the ridge; HDB-16101: none from the couloir's foot, then 350 m up to the ridge; ARN-2022: a team roped on from where the fixed line ended; EW-20250508: most turned back because the ropes lay under snow; checked against the page on 2026-12-29 | confirms flag and the null |
| fixedRope c3-to-c4 | true | partial; plateau is wanded, not roped | EW-GUIDE; EW-20260713 | EW-GUIDE: flat but very windy, in parts with bamboo wands only, and one can get lost without them; EW-20260713: the fixed line ended at 7,600 m, which made the way down awkward; checked against the page on 2026-12-29 | **corrects: true -> null (partial)** |
| fixedRope abc-to-c1 | true | from about 5,900 m | EW-GUIDE | flat ice with a few crevasses to about 5,900 m, then much steeper; the camp stands on a plateau over the 200 m headwall; checked against the page on 2026-12-29 | confirms |
| fixedRope bc-to-abc | null | partly | EW-20250506 | crevasses and steep ice on the way; checked against the page on 2026-12-29 | note: that article's "ABC at 6,100m" may be what others call C1, so left null |
| hazards abc-to-c1 | [] | crevasses; steep ice; 200 m headwall | EW-GUIDE | as above | fills |
| hazards c1-to-c2 | [] | steep, soft snow, crevasses; avalanche hit C2 in April 2026 | EW-GUIDE; EW-20260418 | steep throughout, with soft snow and crevasses; the avalanche sentence stands in the paragraph on Dhaulagiri and is not used; checked against the page on 2026-12-29 | fills (crevasse, fall) |
| hoursUp c1-to-c2 | null | 2-3 h | EW-GUIDE | at an ordinary pace; checked against the page on 2026-12-29 | fills |
| hoursUp c2-to-c3 | null | 6-8 h | EW-GUIDE | for an average climber; checked against the page on 2026-12-29 | fills |
| hazards c2-to-c3 | altitude only | two rock bands, mixed ground, seracs, avalanche, wind on the La | EW-GUIDE; EW-20260112; HDB-16101; HDB-DEAD | EW-GUIDE: flat at first, then steeper and more technical, over two rock bands, with mixed ground and seracs; EW-20260112: small avalanches on the rocks and wind of about 100 km/h on the La; HDB-16101: a climber stopped with fluid on the lungs below the upper rock band; HDB-DEAD: an avalanche at 7,100 m on 9 May 2026, one death on the way down; checked against the page on 2026-12-29 | fills |
| hazards c3-to-c4 | altitude only | wind exposure; navigation in poor visibility | EW-GUIDE; EW-20240504; HDB-DEAD | EW-20240504: very strong wind from 7,000 m up, with tents damaged; HDB-DEAD: two deaths on 15 January 2026, a disappearance at 7,400 m and a fall at 7,500 m; checked against the page on 2026-12-29 | fills |
| hoursUp c3-to-c4 / c4-to-couloir | null | 1.5 h and about 4 h (one fast no-O2 climber, 2016) | HDB-16101 | 2:30 am from C3, 4 am at C4, 20 minutes of rest, the couloir's foot at about 8 am; checked against the page on 2026-12-29 | single data point; proposed as fills with min=max, flag as single example |
| descent | hoursDown null | summit to C3 about 4.3 h (same climber); summit to ABC 8.5 h (speed pair) | HDB-16101; EW-20220510 | C3 at 16:30 after the top in 12 h 10 min; 8 h 30 min for the pair; checked against the page on 2026-12-29 | notes only |
| speed reference | - | ABC to summit 17 h 18 min, 25 h 48 min round trip, no O2 (9-10 May 2022) | HDB-22102; EW-20220510 | no oxygen and no Sherpas; above 8,000 m 100 m an hour or less; checked against the page on 2026-12-29 | notes only |
| totals: ascents | notes: 886 (mirror, undated) | 976 ascents (574 member + 402 hired) through Spring-Summer 2026 | HDB-XSTAT | the column heads are expeditions, successes, members, members and hired above base camp, successes and deaths; checked against the page on 2026-12-29 | **changes 886 -> 976** (ascents, not individuals) |
| totals: deaths | notes: 51 | 54 (34 members + 20 hired) through Spring-Summer 2026 | HDB-XSTAT; HDB-DEAD | in our words, as in the value given; checked against the page on 2026-12-29 | **changes 51 -> 54** |
| totals: expeditions | - | 398 expeditions, 187 successful (47.0 %); 2,201 members and 1,250 hired above BC | HDB-XSTAT | same totals row | new |
| deaths per 100 ascents (*computed*) | notes: 5.8 | 54 / 976 = 5.5 | HDB-XSTAT | - | changes; all routes, all eras |
| individuals who summited | - | 891 people (as of Jan 2026) | EW-20260131 | two of the 891 were there in winter; checked against the page on 2026-12-29 | different measure (people, not ascents); the article's own source is not stated |
| cause of death, all routes (*computed* from 54 rows) | "not found" | Fall 13; AMS 12; Illness (non-AMS) 7; Other 6; Exposure/Frostbite 3; Avalanche 3; Disappearance 3; Exhaustion 3; Falling Rock/Ice 2; Crevasse 1; Unknown 1 | HDB-DEAD | the rows end with cause and height, for example a fall at 8,010 m and an avalanche at 4,850 m; checked against the page on 2026-12-29 | fills a gap in statistics notes. Not split by route |
| death altitude bands, all routes (*computed*) | *no sourced accident-location data* | at/above 8,000 m: 14; 7,500-7,999: 8; 7,000-7,499: 8; 6,000-6,999: 10; below 6,000: 7; altitude recorded as 0: 7 | HDB-DEAD | as above | fills. 2016-2026 rows (11 deaths): illness at 6,600 m x3 and 5,700 m x1; AMS at 6,400, 6,700, 7,500, 8,120 m; exhaustion at 8,200 m x2 (2019); disappearance 7,400 m and fall 7,500 m (Jan 2026); avalanche 7,100 m (May 2026) |
| *one of the safest* claim | - | guide opinion | EW-GUIDE | a guide thinks it one of the safest 8,000 m peaks, because avalanches are not common, though still a technical one; checked against the page on 2026-12-29 | opinion; HDB shows 3 avalanche deaths in 54, one in May 2026 on the normal route altitude band |
| first ascent | - | 15 May 1955 | WIKI | "Makalu was first summited on May 15, 1955, by Lionel Terray and Jean Couzy of a French expedition led by Jean Franco." | context |
| approach / helicopter use | - | helicopters reach ABC | EW-20240504; HDB-22102; EW-GUIDE | in our words, as in the value given; checked against the page on 2026-12-29 | context; EW-20260713: casualty "airlifted from Camp 2 (6,600m)" |
| 2025 permits | - | 66 foreigners, six teams (as of 4 May 2025); table row "Makalu 7 60 17 77" | ARN-47880 | quoted | context |

## Conflicts between sources

1. **Base Camp naming and height.** HDB records use BC 4,800-5,100 m and ABC 5,650-5,700 m, with "Hillary BC (ABC)" (HDB-22102). EW-GUIDE calls the 5,250 m camp "Base Camp ... usually called Hillary Base Camp" and has no ABC. EW-20250506 puts BC at 5,200 m and ABC at 6,100 m. EW-20260713 writes "Base Camp (5,700m)". EW-20260112 has ABC at 5,500 m. The working camp from which climbing starts is the roughly 5,700 m site; what it is called differs. The route file's BC 4,850 / ABC 5,650 pair is one 2016 sub-team's figures.
2. **Camp 3 height.** 7,250 m (EW-GUIDE) vs 7,400-7,500 m (HDB, all other EW pieces). The guide's 7,250 is the outlier.
3. **Camp 4 height.** 7,400 m (EW-GUIDE) vs 7,600-7,800 m (HDB) vs some 200m higher than C3 (EW-20220511). The guide's C4 equals everyone else's C3; its camp heights above C2 look shifted about 150-300 m low.
4. **Foot of the French Couloir.** 7,900 m (HDB-16101, one team's termination note) vs about 8,200m (EW-GUIDE) vs a climber who "reached 8250m" described by EW as turning back at the French Couloir. Also EW-20220511 puts C4 at the couloir's foot, which is loose wording (C4 is 7,600-7,800 m). Not resolved.
5. **Summit elevation.** 8,485 m (HDB, Wikipedia, most EW pieces) vs 8,463 m (EW-GUIDE, EW-20220510 photo caption, EW-20260910).
6. **Ridge name.** "NW Ridge" (HDB, EW-GUIDE) vs "north face and northeast ridge" (Wikipedia) vs "north ridge" (EW-20260112).
7. **Totals.** 976 ascents / 54 deaths (HDB official, Spring-Summer 2026) vs 886 / 51 in the existing notes (third-party mirror, undated) vs "891 people" (EW, Jan 2026; individuals). The mirror figure is superseded.
8. **Fixed rope.** the whole mountain (HDB-16101) and, by the operator, throughout, vs the same record's statement that the couloir had no rope from its foot up, the 2022 record, and wanded-only plateau between C3 and C4 (EW-GUIDE, EW-20260713).
9. **Safety characterisation.** Guide: avalanches are rare vs HDB: 3 avalanche deaths, the latest on 9 May 2026 at 7,100 m.

## Errors found in the existing notes / data

- routes_nepal_tibet.md line 254 and season.notes: *Makalu practice shift (2025): almost no team sleeps at C3; O2 from C2* cites ARN-47880. That page is an Everest update and the sentence is about Everest Camp 3 on the Lhotse Face / North Col. It does not describe Makalu.
- routes_nepal_tibet.md line 142 and summitDay.typicalStart: *left C3 (7,450 m) before midnight, summit at 9:10 am* cites EW-20240504. Those words and numbers are not on that page. The nearest sourced match is HDB-22102 (C3 7,450 m, Team left C3 at 2 am, summit time field "09:00"), which is not "before midnight".
- routes_nepal_tibet.md line 54 cites EW-20260112 for *C4 sits ~200 m above C3 at the base of the French Couloir*. That page does not say it; the sentence is on EW-20220511.
- routes_nepal_tibet.md line 53 cites EW-20250508 for C3 at 7,400-7,450 m; that page gives no camp altitude. 7,400 is on EW-20240504, EW-20250506 and EW-20260112; 7,450 is in HDB-16101/22102.

## Still unverified, and why

- Summit lat/lon against a survey source or the terrain model: only Wikipedia's uncited infobox coordinate was readable. www.8000ers.com did not resolve ("Could not resolve host").
- All waypoint lat/lon other than the summit: no fetched page states coordinates for any camp.
- Alpenglow 2026 packet claims (35-day itinerary, oxygen above 7,000 m, O2 from C2, high-flow sleeping at C3, ropes "throughout"): alpenglowexpeditions.com is not an allowed host.
- The J. Milne 2001 account (C4 about 7,700 m): jmilne.org not allowed. 7,700 m is independently supported by HDB-16101.
- American Alpine Journal: publications.americanalpineclub.org redirects (301) to americanalpineclub.org, which the proxy refuses; no AAJ page could be read. HDB-22102 lists "AAJ, 97:342 (2023)" as a reference.
- Turnaround time: none stated on any page read.
- hoursUp for bc-to-abc and abc-to-c1, and every hoursDown: not found (only "A 90-minute walk from BC ... to Crampon Point").
- c3-to-c4 and c4-to-couloir times rest on one fast no-O2 climber in 2016.
- Death statistics are for all routes and all eras; a normal-route-only split was not extracted.
- The spring 2026 HDB counts are from the Spring-Summer 2026 update; autumn 2026 and winter 2026-27 are not yet in it.
- Hazard severity numbers remain editorial.
