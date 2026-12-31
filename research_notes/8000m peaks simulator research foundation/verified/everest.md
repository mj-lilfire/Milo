# Everest: verified route research (South Col and North Col)

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The pages were checked on 2026-12-29, as this file already recorded. Quotations from Wikipedia and other open sources stay.

Read date: 29 Dec 2026 (UTC). Every value below was read on the fetched page itself (curl through the session proxy, HTML converted to text). "Current" means the value in `summit8000/data/routes/everest-south-col.json`, `everest-north-col.json` or `peaks.json` before this pass. Nothing under `summit8000/` was edited.

## Pages fetched and read in full

| Key | URL | Page date |
|---|---|---|
| ARN-S | https://www.alanarnette.com/everest/everestsouthroutes.php | live page, (c) 2026 |
| ARN-N | https://www.alanarnette.com/everest/everestnorthroutes.php | live page, (c) 2026 |
| ARN-BTN | https://www.alanarnette.com/2026/12/12/everest-by-the-numbers-2027/ | 12 Dec 2026 |
| ARN-COST | https://www.alanarnette.com/2026/12/22/how-much-does-it-cost-to-climb-everest-2027-edition/ | 22 Dec 2026 |
| ARN-SUM | https://www.alanarnette.com/2026/06/02/everest-2026-season-summary-records-crowds-trash-winds/ | 2 Jun 2026 (updated 4 Jun) |
| EW-S | https://explorersweb.com/everest-from-base-camp-to-summit/ | 1 Apr 2021 (reprint of a c. 2000 account) |
| EW-N | https://explorersweb.com/everest-north-side-climbers-guide/ | 5 Apr 2024 (A. Ballinger interview) |
| EW-TIB1 | https://explorersweb.com/no-everest-north-side-cho-oyu-or-shisha-pangma-this-spring/ | 24 Feb 2026 |
| EW-TIB2 | https://explorersweb.com/everest-season-officially-on-in-nepal-and-off-in-tibet/ | 2 Mar 2026 |
| EW-TIB3 | https://explorersweb.com/cho-oyu-and-shisha-pangma-closed-again/ | 24 Aug 2026 |
| EW-REG | https://explorersweb.com/how-everest-regulations-work/ | 19 Mar 2026 |
| EW-7000 | https://explorersweb.com/new-everest-regulations-you-must-climb-a-7000m-peak-in-nepal-first/ | 16 Feb 2026 |
| EW-CTMA | https://explorersweb.com/a-look-at-ctma-rules-for-everests-north-side-shisha-pangma-and-cho-oyu/ | 18 Sep 2024 |
| WP-EV | https://en.wikipedia.org/wiki/Mount_Everest | read 29 Dec 2026 |
| WP-EBC | https://en.wikipedia.org/wiki/Everest_base_camps | read 29 Dec 2026 |
| WP-SC | https://en.wikipedia.org/wiki/South_Col | read 29 Dec 2026 |
| WP-NC | https://en.wikipedia.org/wiki/North_Col | read 29 Dec 2026 |
| WP-KI | https://en.wikipedia.org/wiki/Khumbu_Icefall | read 29 Dec 2026 |
| WP-HS | https://en.wikipedia.org/wiki/Hillary_Step | read 29 Dec 2026 |
| WP-3S | https://en.wikipedia.org/wiki/Three_Steps | read 29 Dec 2026 |
| PMC-AWS | https://pmc.ncbi.nlm.nih.gov/articles/PMC7756134/ | Matthews et al., iScience 2020 |
| HDB | https://www.himalayandatabase.com/ | home page, Spring-Summer 2026 update |

Not reachable or not useful: operator pages (alpineascents.com, alpineinstitute.com, alpenglowexpeditions.com), mountainproject.com, kathmandupost.com and nepaltrekkingroutes.com are outside the allowed hosts, so everything the route files took from them is still unverified. 8000ers.com Everest page carries only "Statistics to 31.12.2010" and no route data. Arnette's old `?p=` short links (north side closed, Feb 2025 amendment) now redirect to his home page. Wikipedia rate-limited (429) the Western Cwm and Lhotse Face pages. The Himalayan Database home page gives coverage only; per-expedition camp records need the downloadable program.

## 1. South Col route: field table

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| bc altM | 5,364 flat (flagged unsourced) | 5,364 m | WP-EBC | "South Base Camp is in Nepal at an altitude of 5,364 metres (17,598 ft) (28°0′26″N 86°51′34″E ...)" (cites Reynolds, Everest: A Trekker's Guide, Cicerone 2006, p. 231, not reachable) | Confirms typical; now sourced, but only to an index page citing a guidebook |
| bc altM | same | 5,334 m | ARN-S | 17,500 ft; checked against the page on 2026-12-29 | Changes: add min 5,334 |
| bc altM | same | 5,400 m | EW-S | in our words, as in the value given; checked against the page on 2026-12-29 | Changes: add max 5,400 |
| bc altM | same | 5,380 m | WP-EV | "Base Camp at 5,380 m (17,700 ft) on the south side of Everest" | Inside proposed range |
| bc lat/lon | 28.0026, 86.8528 | 28.00722, 86.85944 | WP-EBC | "28°0′26″N 86°51′34″E / 28.00722°N 86.85944°E" | Changes; about 0.8 km from the stored point. Arc-second precision; the camp itself stretches along the glacier and moves yearly |
| c1 altM | 6,065 flat | 5,943 m | ARN-S | 19,500 ft; 3 to 6 hours, 1.62 miles; checked against the page on 2026-12-29 | Changes: the research note credited 6,065 m to Arnette, but his page says 5,943 m |
| c1 altM | same | 6,065 m | WP-EV | "Above the icefall is Camp I at 6,065 metres (19,900 ft)." | Confirms typical (Wikipedia, not Arnette) |
| c1 altM | same | 6,100 m | EW-S | the icefall is given as 5,500 to 6,100 m; checked against the page on 2026-12-29 | Changes: max 6,100 |
| c2 altM | 6,400 flat | 6,400 m | ARN-S; EW-S | 21,000 ft; 2 to 3 hours, 1.74 miles; checked against the page on 2026-12-29 | Confirms |
| c2 altM | same | 6,500 m | WP-EV | "Camp II or Advanced Base Camp (ABC) is established at 6,500 m (21,300 ft)" | Changes: max 6,500. ARN-SUM also writes "Camp 2 (21,500 feet)" |
| c3 altM | 7,162 / 7,400 / typ 7,200 | 7,162 m | ARN-S | 23,500 ft; 3 to 7 hours, 1.64 miles; in 2011 three sites between 23,500 and 24,000 ft were in use; checked against the page on 2026-12-29 | Confirms min |
| c3 altM | same | 7,470 m | WP-EV | "Camp III, located on a small ledge at 7,470 m (24,500 ft)" | Changes: max 7,470. Typical 7,200 is not on any fetched page |
| c4 altM | 7,925 flat | 7,986 m and 8,016 m | ARN-S | 26,201 ft in one list and 26,300 ft in another; the Geneva Spur is given as 26,000 ft, 1 to 2 hours; checked against the page on 2026-12-29 | Changes: 7,925 m is Arnette's Geneva Spur figure, not his South Col figure |
| c4 altM | same | 7,906 m | WP-SC | "Elevation 7,906 m (25,938 ft)" | Changes: min 7,906 |
| c4 altM | same | 7,945 m | PMC-AWS | "Observed air pressure at the South Col automatic weather station (7,945 m) on Mt Everest (Matthews et al., 2020)" | Changes: typical 7,945 (instrument site on the col, the only surveyed-instrument figure found) |
| c4 altM | same | 7,920 / 7,900 / 8,000 m | WP-EV; EW-REG; EW-S | ARN gives 7,900 m on one page and 8,000 m on another; "Camp IV on the South Col at 7,920 m (26,000 ft)"; checked against the page on 2026-12-29 | Inside proposed range 7,906-8,016 |
| c4 lat/lon | 27.9739, 86.9306 | 27.97500, 86.932083 | WP-SC | geo tag "27.97500; 86.932083" | Changes (about 170 m) |
| balcony altM | 8,382 flat | 8,382 m | ARN-S | 27,500 ft; 3 to 6 hours; checked against the page on 2026-12-29 | Confirms |
| balcony altM | same | 8,430 m; 8,400 m | PMC-AWS; WP-EV | "Estimated air pressure at the Balcony (8,430 m) compared with observed air pressure at the Balcony AWS"; "“The Balcony” at 8,400 m (27,600 ft)" | Changes: max 8,430 |
| south-summit altM | 8,690 flat | 8,690 m | ARN-S | 28,500 ft; 3 to 5 hours; checked against the page on 2026-12-29 | Confirms current |
| south-summit altM | same | 8,750 m | WP-EV | "At 8,750 m (28,700 ft), a small table-sized dome of ice and snow marks the South Summit." | Changes: max 8,750. A 60 m disagreement; Arnette's own text says that the rest felt like far more than 500 ft |
| hillary-step altM | 8,770 flat | 8,770 m | ARN-S | 28,740 ft; 45 minutes to an hour; checked against the page on 2026-12-29 | Confirms |
| hillary-step altM | same | 8,790 m | WP-HS; WP-EV | "a 40-foot (12 m) vertical rock face that sat 8,790 metres (28,839 ft) above sea level" | Changes: max 8,790 |
| hillary-step lat/lon | 27.987, 86.9255 | 27.9871066, 86.9256306 | WP-HS | geo tag "27.9871066; 86.9256306" | Confirms (about 15 m) |
| summit altM / peaks elevationM | 8,848.86 | 8,848.86 m | WP-EV | "jointly announced by the two countries that the new official height is 8,848.86 metres (29,031.7 ft)" | Confirms |
| summit lat/lon (both routes, peaks.json) | 27.9881, 86.925 | 27.98833, 86.92528 | WP-EV | "Coordinates: 27°59′18″N 86°55′31″E / 27.98833°N 86.92528°E" | Changes by about 37 m; arc-second precision only |
| khumbu-icefall hoursUp | 4-8 | 3-6 (4-6 usual) plus 0.5-1 h to camp; 5-8 / 3-5 | ARN-S; EW-S | 1.62 miles; half an hour to an hour more to Camp 1; 5 to 8 hours for people not yet acclimatised, 3 to 5 afterwards; checked against the page on 2026-12-29 | Changes: 3-8 |
| khumbu-icefall hazard note *glacier moves roughly 1 m per day* | attributed to ExWeb | 0.9-1.2 m/day | WP-KI | "The Khumbu Glacier moves an estimated 0.9 to 1.2 m (3 to 4 ft) down the flank of Mt. Everest every day." | Confirms the figure, changes the source (not on the ExWeb page) |
| khumbu-icefall hazard note *leave base camp around 4-5 am* | same | same | EW-S | 6 am is given as the latest; checked against the page on 2026-12-29 | Confirms |
| khumbu-icefall severity basis | *widely considered most hazardous* | same | ARN-S; WP-KI; ARN-BTN | "regarded as one of the most dangerous sections of the South Col route"; ARN: no place on the south side has had more deaths lately; a serac from the West Shoulder killed 16 Sherpas in 2014; 19 deaths of all time are put down to the icefall's collapses; checked against the page on 2026-12-29 | Confirms |
| western-cwm hoursUp | null | 2-3 h | ARN-S | it can be very hot; checked against the page on 2026-12-29 | Fills |
| western-cwm hazards | empty | crevasses; avalanche from the walls; heat | ARN-S; EW-S | the advice is to rope up or stay clipped and to keep away from the walls, where avalanches are frequent; up to 100 °F; checked against the page on 2026-12-29 | Fills (heat has no hazard type in the schema; carried in a note) |
| western-cwm fixedRope | null | true | ARN-S | five to eight ladders as a rule; checked against the page on 2026-12-29 | Fills |
| khumbu-icefall fixedRope | null | true | EW-REG | the Icefall Doctors put it up and every climber has to use it; checked against the page on 2026-12-29 | Fills |
| lhotse-face-lower hoursUp | null | 3-7 h | ARN-S | 1.64 miles; a caption on the same page has 3 to 6 hours; checked against the page on 2026-12-29 | Fills |
| lhotse-face-lower hazards | fall 2 | fall (fatal), rock and ice fall, queues | ARN-S; EW-S | 40 to 50 degrees of hard ice on which crampons hold badly; deaths there are not rare; stones and blocks of ice come down now and then; checked against the page on 2026-12-29 | Confirms fall; adds rockfall |
| lhotse-face-lower / -upper fixedRope | null | true | ARN-S | also at Camp 3 itself; checked against the page on 2026-12-29 | Fills |
| lhotse-face-upper hoursUp | null | 3-6 h | ARN-S | 0.8 miles; Yellow Band 1 to 3 hours, Geneva Spur 1 to 2 hours, South Col an hour or less; checked against the page on 2026-12-29 | Fills |
| lhotse-face-upper crowding | none | jam at the Yellow Band | ARN-S | it forms when several teams go for the summit on one day; checked against the page on 2026-12-29 | New hazard |
| lhotse-face-upper oxygen note | *Most climbers start supplemental oxygen around C3* | same, historically | ARN-S | in our words, as in the value given; checked against the page on 2026-12-29 | Confirms as older practice; see oxygen row |
| south-col-to-balcony hoursUp | 3-6 | 3-6 | ARN-S | 27,500 ft; checked against the page on 2026-12-29 | Confirms |
| balcony-to-south-summit hoursUp | 3-5 | 3-5 | ARN-S | 28,500 ft; checked against the page on 2026-12-29 | Confirms |
| balcony-to-south-summit crowding | 2 | bottlenecks at the slabs | ARN-S | both on the way up and down; checked against the page on 2026-12-29 | Confirms |
| south-summit-to-hillary-step hoursUp | null | 0.75-1 h | ARN-S | the cornice traverse takes 15 minutes, the step 45 minutes to an hour; checked against the page on 2026-12-29 | Fills. WP-HS gives an older, slower figure: "about two hours from the South Summit to the Step, one to two hours to climb it" |
| south-summit-to-hillary-step exposure | 3 | most exposed part of the route | ARN-S | 8,000 ft of drop on the southwest side and 11,000 ft on the Kangshung side; checked against the page on 2026-12-29 | Confirms |
| Hillary Step changed since 2015 | flagged "reported" | confirmed | EW-S; WP-HS | "The rock face was destroyed by the April 2015 Nepal earthquake."; ARN says the same in substance; checked against the page on 2026-12-29 | Confirms |
| hillary-step-to-summit hoursUp | null | 20-30 min | WP-HS; ARN-S | ARN gives 20 minutes from the step's top, and 30 minutes for one climber on 21 May 2011; the article figure is in the value column; checked against the page on 2026-12-29 | Fills, thin evidence |
| summitDay.typicalStart | "very early ..." | before midnight, about 11 pm | ARN-S; EW-S; WP-EV | ARN: before midnight, about 11 pm in one account; the article has starts near midnight with 10 to 12 hours to the top; checked against the page on 2026-12-29 | Changes to a sourced statement |
| summitDay.hoursRoundTrip | null | 9-18 h | ARN-S | the author needed 11 hours; checked against the page on 2026-12-29 | Fills. EW-S: ascent "(Climbing time: 8-16 hours)", descent "(Climbing time: 4-8 hours)" |
| descent times | null | 3-7 h to South Col; 3 h to C2; 4 h to BC | ARN-S | in our words, as in the value given; checked against the page on 2026-12-29 | New information; does not map onto per-section hoursDown |
| descent risk | *late-descent exhaustion ... dominate* | descent has highest incident rate | ARN-S; EW-S | the reasons given are lost attention, tiredness and weather that has built up during the day; checked against the page on 2026-12-29 | Confirms |
| summitDay.turnaround | "about 2 pm" | not found | none | no fetched page states a turnaround time for this route | Still unverified |
| oxygen.typicalUse | *Most start at C3 (~7,300 m); by 2025 many from C2 ...* | start as low as C2, 4-8 L/min now standard | ARN-COST; ARN-BTN | flow before was about 2 litres a minute, from 7,000 m; 98.5 per cent of all summiters used oxygen; checked against the page on 2026-12-29 | Changes the flow figures; the stored 0.5-1 and 2-3+ L/min are operator figures from unreachable pages |
| season.summitWindow | mid to late May | mid-May; 2026: about 80% of summits 17-26 May | ARN-BTN; ARN-SUM | the jet stream moves north then and it gets calmer and warmer; a like period comes in November; 2026 had 1,008 ascents; checked against the page on 2026-12-29 | Confirms; adds an autumn statement (Arnette says November) |
| season.notes expedition length | *60-75 days standard, about 40 on rapid* | two months down to two weeks; average 37 days; permit now 55 days | ARN-S; ARN-COST | in our words, as in the value given; checked against the page on 2026-12-29 | Changes |
| season.notes *Camp 1 used on rotations* | implied | Camp 1 rarely used | EW-S | in our words, as in the value given; checked against the page on 2026-12-29 | New caveat |
| flag season-2026 (icefall delay about 19 days, open 28-29 Apr) | unverified | stoppage almost two weeks; route found 26 Apr 2026 vs 10 Apr in 2025 | ARN-SUM | in our words, as in the value given; checked against the page on 2026-12-29 | Partly confirms: a serac block delayed the route; the 19-day and 28-29 April figures (Kathmandu Post) were not readable |
| 2026 season end | not stored | ladders out 29 May | ARN-SUM | the date was announced by the Icefall Doctors; checked against the page on 2026-12-29 | New |
| 2026 rope fixing | not stored | rope team summit 13 May; EOAN's own team from C2 up | ARN-SUM; EW-REG | the rope team was unusually large; the operators' association supplies its own team; checked against the page on 2026-12-29 | New |

## 2. North Col route: field table

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Result |
|---|---|---|---|---|---|
| bc altM | 5,180 flat | 5,200 m | ARN-N; WP-EBC infobox | ARN gives 17,060 ft or 5,200 m; "Elevation 5,200 metres (16,900 ft)"; checked against the page on 2026-12-29 | Changes: max 5,200 |
| bc altM | same | 5,180 m | WP-EV | "setting up base camp at 5,180 m (16,990 ft) on a gravel plain just below the glacier" | Confirms typical |
| bc altM | same | 5,150 m | WP-EBC | "North Base Camp is in Tibet at 5,150 metres (16,900 ft)" | Changes: min 5,150 |
| bc altM | same | 5,500 m | EW-N | in our words, as in the value given; checked against the page on 2026-12-29 | Outlier, see conflicts |
| bc lat/lon | 28.1415, 86.8515 | 28.14139, 86.85139 | WP-EBC | "28°8′29″N 86°51′5″E / 28.14139°N 86.85139°E (North Base Camp)" | Confirms (about 15 m) |
| interim altM | 6,190 flat | 5,800 m | ARN-N | 19,000 ft; 5 to 6 hours the first time; checked against the page on 2026-12-29 | Changes. The stored 6,190 m (20,300 ft) is not on the live page. 5,800 m agrees with the terrain model reading of about 5,875 m at the stored position, which removes the 300 m mismatch |
| interim altM | same | about 6,100 m | WP-EV | "climbers ascend the medial moraine of the east Rongbuk Glacier up to the base of Changtse, at around 6,100 m (20,000 ft)" | Changes: max 6,100 (Wikipedia's "Camp II", a higher intermediate site) |
| interim role | camp | optional, 1-2 nights, first trip only | EW-N; ARN-N | two days on the first trip, one day later; checked against the page on 2026-12-29 | New |
| abc altM | 6,490 flat | 6,492 m | EW-N | in our words, as in the value given; checked against the page on 2026-12-29 | Confirms typical |
| abc altM | same | 6,400 m; 6,500 m | ARN-N; WP-EV | ARN gives 21,000 ft or 6,400 m, 6 hours the first time; "Camp III (ABC – Advanced Base Camp) is situated below the North Col at 6,500 m (21,300 ft)"; checked against the page on 2026-12-29 | Changes: range 6,400-6,500 |
| abc position | 28.025, 86.945 (general knowledge) | described, no coordinates | ARN-N | on the northwest moraine of the East Rongbuk Glacier under Changtse; checked against the page on 2026-12-29 | Not verified; no coordinates on any fetched page |
| BC to ABC distance | not stored | 22 km / 25 km | ARN-N; EW-N | 12 miles by the page, over boulders, ice and snow; another page has 25 km; checked against the page on 2026-12-29 | New |
| c1 altM | 7,010 flat | 7,020 m | ARN-N; WP-NC | ARN gives 23,000 ft or 7,020 m, 4 to 6 hours the first time; "Elevation 7,020 m (23,030 ft)"; checked against the page on 2026-12-29 | Changes: typical 7,020 |
| c1 altM | same | 7,000 m; 7,010 m | EW-N; WP-EV | EW gives ABC at 6,492 m and Camp 1 at 7,000 m; "the North Col at 7,010 m (23,000 ft)"; checked against the page on 2026-12-29 | Range 7,000-7,020 |
| c1 lat/lon | 28.0163, 86.9232 (terrain fit) | 28.01583, 86.92500 | WP-NC | geo tag "28.01583; 86.92500" | Differs by about 185 m; see conflicts |
| c2 altM | 7,545 / 7,800 / typ 7,700 | 7,550 m; 7,544 m; tents 7,600-7,800 | ARN-N; EW-N | 24,750 ft, 5 hours; the tents are spread over a wide area; checked against the page on 2026-12-29 | Confirms the range (min 7,544); the spread is real, not a source error. Typical 7,700 still not a sourced figure |
| c2 altM | same | 7,775 m | WP-EV | "Camp V at around 7,775 m (25,500 ft)" | Inside range |
| c3 altM | 8,200 / 8,300 / typ 8,300 | 8,300 m | ARN-N; EW-N | 27,200 ft, 4 to 6 hours; the way starts at 7,544 m; checked against the page on 2026-12-29 | Confirms typical and max |
| c3 altM | same | 8,230 m | WP-EV; WP-NC | "the site of Camp VI at 8,230 m (27,000 ft)" | Changes: min 8,230 (the stored 8,200 comes from an unreachable operator PDF) |
| first-step altM | 8,500 flat | 8,564 m | ARN-N; WP-3S | ARN gives 28,100 ft or 8,564 m; "located at altitudes of 8,564 metres (28,097 ft), 8,610 metres (28,250 ft), and 8,710 metres (28,580 ft)"; checked against the page on 2026-12-29 | Changes: typical 8,564 |
| first-step altM | same | 8,501-8,534 m | WP-EV | "the base of the First Step: ascending from 8,501 to 8,534 m (27,890 to 28,000 ft)" | Changes: min 8,501 |
| second-step altM | 8,577 flat | 8,577 m | ARN-N | 28,140 ft, an hour or less; checked against the page on 2026-12-29 | Confirms |
| second-step altM | same | 8,610 m; 8,577-8,626 m | WP-3S; WP-EV | "The Second Step is a steep section at an altitude of 8,610 m with a climbing height of 40 metres"; "the Second Step, ascending from 8,577 to 8,626 m" | Changes: max 8,626 (base to top) |
| third-step altM | 8,690 flat | 8,690 m | ARN-N | 28,500 ft, 1 to 2 hours; checked against the page on 2026-12-29 | Confirms |
| third-step altM | same | 8,710 m | WP-3S | as above | Changes: max 8,710 |
| Mushroom Rock | not stored | 8,549 m, 2 h from C3, oxygen swap | ARN-N | 28,047 ft; checked against the page on 2026-12-29 | New waypoint candidate |
| bc-to-interim hoursUp | null | 5-6 h | ARN-N | 19,000 ft, for the first time; checked against the page on 2026-12-29 | Fills |
| interim-to-abc hoursUp | null | 6 h | ARN-N | 21,000 ft, for the first time; checked against the page on 2026-12-29 | Fills |
| abc-to-north-col hoursUp | null | 4-6 h (first time); 4-7; 2-6 | ARN-N; EW-N | 2 to 6 hours by EW, 4 to 7 by a second page, depending on weather and acclimatisation; checked against the page on 2026-12-29 | Fills: 2-7 |
| abc-to-north-col hazards | empty | steep 60 degree section, crevasses, seracs | ARN-N; EW-N | ladders may lie over deep crevasses; an expedition leader has never seen ice fall from the seracs there; checked against the page on 2026-12-29 | Fills |
| bc-to-interim / interim-to-abc hazards | empty | rough moraine, no technical hazard stated | ARN-N; EW-N | some walk to above 6,000 m in light shoes; the glacier starts half an hour before ABC; checked against the page on 2026-12-29 | Altitude gain only; no objective hazard sourced |
| north-col-to-c2 hoursUp | 5-5 | 3-5; 5; 4 (6 without oxygen) | ARN-N; EW-N | six hours without oxygen by EW; checked against the page on 2026-12-29 | Changes: 3-6 |
| north-col-to-c2 wind | 3 | confirmed | ARN-N; EW-N | the advice is to look at the conditions before going on that part of the ridge; checked against the page on 2026-12-29 | Confirms |
| c2-to-c3 hoursUp | 4-8 | 4 with oxygen, 8 without; 4-6; 3-6 | EW-N; ARN-N | 27,200 ft; checked against the page on 2026-12-29 | Confirms |
| c2-to-c3 wind note | "Exposed rocky ridge" | confirmed | ARN-N | the tents stand on small ledges of rock; checked against the page on 2026-12-29 | Confirms |
| c3 vs south top camp | *higher than the south side top camp* | 300 m higher | EW-N | in our words, as in the value given; checked against the page on 2026-12-29 | Confirms |
| c3-to-first-step hoursUp | 1-2 | no figure for this segment | ARN-N | only Mushroom Rock is timed, two hours from C3, and it lies past the First Step; checked against the page on 2026-12-29 | Not confirmed; the stored segment split does not match the page |
| first-to-second-step hoursUp | 1-2 | 1 h or less from Mushroom Rock | ARN-N | 28,140 ft; checked against the page on 2026-12-29 | Changes: max 1 |
| second-step hazard | fall 3, *hardest of the three* | crux, ladder, exposure, delays | ARN-N; EW-N | a ladder of 30 ft, almost upright, above a drop of 10,000 ft; long waits there raise the risk of frostbite and altitude sickness; without the ladder it would be 5.10; checked against the page on 2026-12-29 | Confirms; adds crowding/delay |
| second-to-third-step hoursUp | 1-2 | 1-2 | ARN-N | 28,500 ft; checked against the page on 2026-12-29 | Confirms |
| third-step-to-summit hoursUp | 3-3 | 2 + 1 | ARN-N | two hours for the summit pyramid and one to the top; checked against the page on 2026-12-29 | Confirms (a sum of two quoted figures) |
| third-step-to-summit hazard | exposure 3 | confirmed | ARN-N | narrow, with 10,000 ft on both sides and slopes of 30 to 60 degrees; checked against the page on 2026-12-29 | Confirms |
| summitDay.hoursRoundTrip | 13-17 (calculated) | 12-16 | ARN-N | 8 to 10 hours up and 4 to 6 back to C3; checked against the page on 2026-12-29 | Changes to a quoted pair. The list on the same page says "Return to Camp 3: 7-8 hours" |
| summit ascent time with oxygen | not stored | 4-6 h | EW-N | for climbers with oxygen; checked against the page on 2026-12-29 | New; much faster than Arnette's 8-10 h |
| summitDay.typicalStart | null | about 10 pm (9 pm for no-oxygen climbers) | ARN-N; EW-N | one page has 10 pm, the other about 9 pm; checked against the page on 2026-12-29 | Fills |
| summitDay.turnaround | null | not found | none | none | Still unverified |
| descent practice | not stored | never a second night at C3; most reach North Col | EW-N | most go down to the North Col the same day; the three Steps are abseiled; checked against the page on 2026-12-29 | New |
| oxygen.typicalUse | null | on oxygen from Camp 1 on the summit push; rule: above 7,000 m | EW-N; EW-CTMA; ARN-N | sleep at Camp 1 is already on oxygen; most now also sleep with it above 8,000 m; checked against the page on 2026-12-29 | Fills; the CTMA rule is now read on the ExplorersWeb page that quotes the document (Sep 2024), no longer second-hand in the notes |
| fixedRope, ABC upward | null | true | EW-N | from ABC to the top; checked against the page on 2026-12-29 | Fills for abc-to-north-col and above |
| season | summitWindow null | no north-specific dates | ARN-N | a schedule has 16 April to 27 May for the upper camps and the summit, and about 37 days for a spring trip; checked against the page on 2026-12-29 | Window still unverified |
| north side character | wind and cold signature | confirmed | ARN-COST; EW-N | colder, windier and dustier than the south, with more bare rock; on a ridge falling things go past the climbers; checked against the page on 2026-12-29 | Confirms |
| CTMA entry rules | not stored | 7,000 m experience, 1:1 support, guided only | EW-N; EW-CTMA; ARN-COST | one high-altitude worker for each client; Chinese citizens need an 8,000 m peak; checked against the page on 2026-12-29 | New |
| CTMA fee | $15,800 / $4,500 (notes) | same | EW-TIB3; ARN-COST | 4,500 dollars for each Nepalese worker; 15,800 to 18,000 a person for a team of four or more by another line; checked against the page on 2026-12-29 | Confirms |
| rescue, north | not stored | no helicopter rescue | ARN-COST | a start is expected in some years, perhaps by 2028; checked against the page on 2026-12-29 | New |

## 3. Nepal regulation status (as read, with dates)

| Item | Found | Source and date | Exact quote (open sources); in our words for the five sites |
|---|---|---|---|
| Spring royalty | US$15,000 per climber, in force | ARN-COST, 22 Dec 2026 | 15,000 dollars since September 2025, up from 11,000, whatever the size of the team; checked against the page on 2026-12-29 |
| Guide ratio | 1 guide per 2 climbers on 8,000 m peaks, Feb 2025 amendment; enforcement uncertain | ARN-COST, 22 Dec 2026 | by an amendment of February 2025, one guide for two climbers on 8,000 m peaks; how far it is enforced is not clear; checked against the page on 2026-12-29 |
| Solo | not allowed | ARN-COST | not allowed: Nepal and the Chinese association both ask for a guide; checked against the page on 2026-12-29 |
| Permit length | 75 to 55 days | ARN-COST | in our words, as in the value given; checked against the page on 2026-12-29 |
| 7,000 m prior ascent in Nepal | NOT law as of 22 Dec 2026. Passed the upper house 9 Feb 2026 only | ARN-COST, 22 Dec 2026; EW-7000, 16 Feb 2026 | not yet law in December 2026: the bill was through the National Assembly on 9 February 2026, the House of Representatives had not on record; it asks for a 7,000 m peak in Nepal and did not apply to that season; checked against the page on 2026-12-29 |
| Other fixed costs | $600 icefall fee; about $200 rope fee; $4,000 waste deposit; 8 kg waste carry-down | EW-REG, 19 Mar 2026; EW-7000 | 600 dollars a climber for the icefall in 2026; about 200 more; 8 kg of rubbish to be brought down from the higher camps, 2 kg of it from above Camp 2; checked against the page on 2026-12-29 |
| Helicopters | no descent shortcuts on Everest | EW newregs (https://explorersweb.com/everest-climbers-about-to-arrive-as-new-regs-kick-in/, 27 Mar 2026) | by a 2024 order of the Supreme Court flights over the icefall are allowed for urgent medical evacuation only; checked against the page on 2026-12-29 |

The July 2026 "263 amendments" status and the 3-4 Feb 2025 gazette date in the research notes come from the Kathmandu Post, which could not be fetched; the Arnette December 2026 statement is later and supersedes them for the question "is it law".

## 4. Tibet closure, 2026

| Date of page | Found | Exact quote (open sources); in our words for the five sites |
|---|---|---|
| 24 Feb 2026 (EW-TIB1) | Outfitters told by CTMA that the north side will not open in spring; cause given as the investigation after a fireworks display near Shigatse in Sept 2025; Cho Oyu and Shishapangma also closed | by EW, the Chinese-Tibetan association told outfitters that the north side stays closed that spring; a second source spoke of a letter to several of them; checked against the page on 2026-12-29 |
| 2 Mar 2026 (EW-TIB2) | An operator published the closure announcement | by EW, one operator published the official announcement that day; checked against the page on 2026-12-29 |
| 2 Jun 2026 (ARN-SUM) | Closed to non-Chinese climbers; one Chinese team climbed | by ARN, the closure came with a couple of weeks' notice and without a stated reason; a rumour about fireworks was not confirmed; checked against the page on 2026-12-29 |
| 24 Aug 2026 (EW-TIB3) | Autumn 2026: Cho Oyu and Shishapangma stay closed; no Everest permits seen; reopening for spring 2027 expected, not confirmed | by EW, no special permit for autumn was known; outfitters expect a reopening by spring 2027, without certainty; checked against the page on 2026-12-29 |
| 22 Dec 2026 (ARN-COST) | No confirmation for 2027 | by ARN, closed to foreigners in 2026 at short notice; no official word that 2027 will be open; checked against the page on 2026-12-29 |

So the stored flag is confirmed for spring 2026 and, for Everest, effectively for autumn 2026. The words "no official statement found" should be softened: ExplorersWeb reports a CTMA letter to outfitters and an operator's posted announcement, but no CTMA or government statement was read directly.

## 5. Everest totals

Source: ARN-BTN (12 Dec 2026), stated as Himalayan Database figures "through December 2026". HDB home page confirms coverage from 1905 through Spring-Summer 2026.

| Figure | Value | Exact quote (open sources); in our words for the five sites |
|---|---|---|
| Summits, all routes | 14,751 | 14,751 ascents from 1922 to December 2026, members and hired staff; checked against the page on 2026-12-29 |
| Different people | 8,053 | 8,053 people made them; checked against the page on 2026-12-29 |
| Members / hired summits | 7,085 / 7,666 | 7,085 by members and 7,666 by hired climbers; checked against the page on 2026-12-29 |
| Deaths | 344 (210 members, 134 hired) | 344 deaths to December 2026, 210 members and 134 hired, counting also those at base camp and on the way there; checked against the page on 2026-12-29 |
| Death rate above BC | 1.03% (members 1.30%, hired 0.77%) | 1.03 per cent of those who tried for the summit; 1.30 for Westerners, 0.77 for hired staff; checked against the page on 2026-12-29 |
| Nepal side | 10,863 summits, 234 deaths | 10,863 ascents and 234 deaths to December 2026 (2.15 per cent; rate 1.02); checked against the page on 2026-12-29 |
| Tibet side | 3,888 summits, 110 deaths | 3,888 ascents and 110 deaths to December 2026 (2.83 per cent; rate 1.05); checked against the page on 2026-12-29 |
| Without oxygen | 226 summits; 181 of 344 deaths | 226 people to December 2026, about 1.53 per cent; 181 of the 344 deaths, 52.6 per cent (ARN-COST); checked against the page on 2026-12-29 |
| 2000-2026 | 13,582 summits, 174 deaths, rate 0.72% | 13,582 ascents and 174 deaths from 2000 to 2026; the rate fell to about 0.72 per cent; checked against the page on 2026-12-29 |
| Causes, all-time | avalanche 77, fall 76, altitude illness 67, exhaustion 32, exposure 27, icefall collapse 19 | avalanche 77, fall 76, altitude sickness and the like 67, exhaustion 32, exposure 27, collapse in the icefall 19; checked against the page on 2026-12-29 |
| Spring 2026 | 995 summits (971 Nepal, 24 Tibet); 395 members with 576 Sherpas on the Nepal side | 995 ascents, 971 from Nepal and 24 from Tibet; checked against the page on 2026-12-29 |
| Spring 2026 deaths | five deaths and one person missing (later found alive, per the 4 June update) | five dead and one Sherpa missing; as many as in 2025, against eight in 2024 and 18 in 2023; checked against the page on 2026-12-29 |
| Spring 2026 deaths by place (no names) | 3 May: one death at about 5,200 m on the approach to Base Camp. 10 May: one death between Base Camp and Camp 1. 11 May: one fatal fall at about 7,000 m on the Lhotse Face just below Camp 3. 22 May: two deaths on descent after summiting. 29 May: one person missing near Camp 3, found alive on 4 June after a crevasse fall near Camp 1 | the page's list has five deaths, four of them while climbing, and one person missing; checked against the page on 2026-12-29 |
| 2026 permits | 495 | 495 permits and 1,008 ascents, both records, 274 on one day; checked against the page on 2026-12-29 |

## 6. Conflicts between sources

1. South base camp altitude: 5,334 m (Arnette), 5,364 m (Wikipedia base-camps article), 5,380 m (Wikipedia Everest article), 5,400 m (ExplorersWeb), "approximately 5,500 m" (Wikipedia Everest, waste section). A 66 m spread among the route sources. The camp lies along a sloping glacier, so a range is the honest encoding.
2. Camp 1 south: Arnette 5,943 m against Wikipedia 6,065 m and ExplorersWeb's 6,100 m top of the icefall. The earlier research note attributed 6,065 m to Arnette; that is wrong.
3. South Col: 7,906 m (Wikipedia), 7,920 m (Wikipedia Everest), 7,945 m (weather station, PMC), 7,986 m and 8,016 m (Arnette, same page), 7,900 m and 8,000 m (ExplorersWeb). The stored 7,925 m matches only Arnette's Geneva Spur line (7,924 m).
4. South Summit: 8,690 m (Arnette) against 8,750 m (Wikipedia). Hillary Step: 8,770 m against 8,790 m. Balcony: 8,382 m against 8,400 m and 8,430 m (weather station).
5. Arnette's south page is internally inconsistent in three places: South Col 7,986 m vs 8,016 m; Lhotse Face C2-C3 "3-7 hours" vs "3–6 hours"; Cornice Traverse and Hillary Step both shown at 28,740 ft but 8,760 m and 8,770 m.
6. Spring 2026 summits: 995 (Arnette, Himalayan Database, Dec 2026) against 1,008 (Arnette's own season summary, June 2026). The December figure is the later, database-based one.
7. Tibet 2026 Chinese team: 24 of 28 members on top (ARN-BTN) against 25 of 28 (ARN-SUM).
8. North base camp: 5,150 m and 5,200 m inside the same Wikipedia article; 5,180 m (Wikipedia Everest); 5,200 m (Arnette); 5,500 m (ExplorersWeb heading, probably a different site or a rounding).
9. Interim Camp: 5,800 m (Arnette live page) against the stored 6,190 m, which is on no fetched page, and Wikipedia's "around 6,100 m" for an intermediate camp at the base of Changtse. Different expeditions use different sites.
10. ABC north: 6,400 m (Arnette), 6,492 m (ExplorersWeb), 6,500 m (Wikipedia).
11. North summit-day duration: Arnette's list (2 h + 1 h + 1-2 h + 2 h + 1 h up, "Return to Camp 3: 7-8 hours") against his own text (8 to 10 hours up and 4 to 6 back) against Ballinger (four to six hours with oxygen).
12. Arnette's north page calls the top camp both "Camp 3: 27,200′ / 8,300m" and "Camp 4 (27,390'/8,300m)", and describes an intermediate "Camp 3" equal to the South Col in altitude; ExplorersWeb says nobody uses the extra camp now.
13. North Col position: Wikipedia 28.01583, 86.92500 against the terrain-fitted 28.0163, 86.9232 (about 185 m apart). Wikipedia gives whole arc-seconds; the terrain fit picks the lowest crest point. Neither is a surveyed camp position.
14. Icefall 2026 delay: almost two weeks stoppage and a route found on 26 April (Arnette) against the stored "about 19 days, opening around 28-29 April" (Kathmandu Post, unread). Compatible if the full route to Camp 2 opened two or three days after the bypass was found, but not confirmed.
15. Autumn window: Arnette says that a like period comes each November; the route file mentions autumn in general terms only. No second source read.
16. Wikipedia Hillary Step timing (pre-2015: two hours South Summit to Step, one to two hours to climb it) against Arnette (45 minutes to 1 hour to reach it). The older figure describes queueing at the intact step.

## 7. Still unverified, and why

- South-side turnaround time ("2 pm rule"): no fetched page states one. The cited sources are on hosts this session cannot reach.
- North-side turnaround time: not stated on any fetched page.
- Camp 3 south typical 7,200 m and Camp 2 north typical 7,700 m: editorial picks inside sourced ranges; no page gives them.
- Camp 3 north minimum of 8,200 m: from the Alpenglow 2026 trip packet (host refused). Lowest value read is 8,230 m.
- Oxygen flow examples 0.5-1 L/min sleeping and 2-3+ L/min climbing: operator pages not reachable. Arnette gives 4-8 L/min as the current standard.
- Waypoint coordinates with no fetched source: south Camp 1, Camp 2, Camp 3, Balcony, South Summit; north Interim Camp, ABC, Camp 2, Camp 3 and the three Steps. Wikipedia gives coordinates only for the summit, both base camps, South Col, North Col, Hillary Step and the Khumbu Icefall (27.99583, 86.87278). All Wikipedia coordinates are arc-second or index-level values, not surveyed camp positions, so positionVerified should stay false until checked against the terrain model.
- Per-section descent times on both routes: only aggregate return times are published.
- Hours for South Summit to Hillary Step and Hillary Step to summit rest on one climber's 2011 timings plus a route list; treat as indicative.
- North c3-to-first-step time: the source gives C3 to Mushroom Rock (beyond the First Step) as 2 hours, not the stored segment.
- North-side summit window dates: nothing north-specific found.
- Hazards on bc-to-interim and interim-to-abc: pages describe rough moraine walking and altitude gain only; no accident data read.
- Accident locations by route section: needs the Himalayan Database download; the website has no per-expedition pages.
- Whether Tibet opens to foreign teams in spring 2027: unconfirmed as of 22 Dec 2026.
- Whether the Tourism Bill passed the House of Representatives after 22 Dec 2026, and the 263-amendment report: Nepali parliamentary and press sites not reachable.
- The 2014 and 2015 event details in Wikipedia's Khumbu Icefall article and the Sixth Amendment gazette text were not followed to their own citations.
- Severity scores remain editorial.
