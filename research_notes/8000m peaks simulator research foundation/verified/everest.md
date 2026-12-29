# Everest: verified route research (South Col and North Col)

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

| Field | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| bc altM | 5,364 flat (flagged unsourced) | 5,364 m | WP-EBC | "South Base Camp is in Nepal at an altitude of 5,364 metres (17,598 ft) (28°0′26″N 86°51′34″E ...)" (cites Reynolds, Everest: A Trekker's Guide, Cicerone 2006, p. 231, not reachable) | Confirms typical; now sourced, but only to an index page citing a guidebook |
| bc altM | same | 5,334 m | ARN-S | "Base Camp: 17,500′ / 5,334m" | Changes: add min 5,334 |
| bc altM | same | 5,400 m | EW-S | "Base Camp 5,400 m/17,700 ft" | Changes: add max 5,400 |
| bc altM | same | 5,380 m | WP-EV | "Base Camp at 5,380 m (17,700 ft) on the south side of Everest" | Inside proposed range |
| bc lat/lon | 28.0026, 86.8528 | 28.00722, 86.85944 | WP-EBC | "28°0′26″N 86°51′34″E / 28.00722°N 86.85944°E" | Changes; about 0.8 km from the stored point. Arc-second precision; the camp itself stretches along the glacier and moves yearly |
| c1 altM | 6,065 flat | 5,943 m | ARN-S | "C1: 19,500′ / 5,943m – 3-6 hours, 1.62 miles" | Changes: the research note credited 6,065 m to Arnette, but his page says 5,943 m |
| c1 altM | same | 6,065 m | WP-EV | "Above the icefall is Camp I at 6,065 metres (19,900 ft)." | Confirms typical (Wikipedia, not Arnette) |
| c1 altM | same | 6,100 m | EW-S | "Icefall 5,500m-6,100m/18,000 ft-20,000 ft." | Changes: max 6,100 |
| c2 altM | 6,400 flat | 6,400 m | ARN-S; EW-S | "C2: 21,000′ / 6,400m – 2-3 hours, 1.74 miles"; "Camp 2 6,400m/21,000 ft." | Confirms |
| c2 altM | same | 6,500 m | WP-EV | "Camp II or Advanced Base Camp (ABC) is established at 6,500 m (21,300 ft)" | Changes: max 6,500. ARN-SUM also writes "Camp 2 (21,500 feet)" |
| c3 altM | 7,162 / 7,400 / typ 7,200 | 7,162 m | ARN-S | "C3: 23,500′ / 7,162m – 3-7 hours, 1.64 miles"; "In 2011, there were three “Camp 3’s” ranging from 23,500 to 24,000′." | Confirms min |
| c3 altM | same | 7,470 m | WP-EV | "Camp III, located on a small ledge at 7,470 m (24,500 ft)" | Changes: max 7,470. Typical 7,200 is not on any fetched page |
| c4 altM | 7,925 flat | 7,986 m and 8,016 m | ARN-S | "South Col: 26,201′ / 7,986m – 1 hour or less"; "South Col (26,300’/8,016 m)"; "Geneva Spur: 26,000′ / 7,924m – 1-2 hours" | Changes: 7,925 m is Arnette's Geneva Spur figure, not his South Col figure |
| c4 altM | same | 7,906 m | WP-SC | "Elevation 7,906 m (25,938 ft)" | Changes: min 7,906 |
| c4 altM | same | 7,945 m | PMC-AWS | "Observed air pressure at the South Col automatic weather station (7,945 m) on Mt Everest (Matthews et al., 2020)" | Changes: typical 7,945 (instrument site on the col, the only surveyed-instrument figure found) |
| c4 altM | same | 7,920 / 7,900 / 8,000 m | WP-EV; EW-REG; EW-S | "Camp IV on the South Col at 7,920 m (26,000 ft)"; "Camp 4, on the other hand, is at 7,900m"; "Camp 4, the Death Zone 8,000m/26,000 ft." | Inside proposed range 7,906-8,016 |
| c4 lat/lon | 27.9739, 86.9306 | 27.97500, 86.932083 | WP-SC | geo tag "27.97500; 86.932083" | Changes (about 170 m) |
| balcony altM | 8,382 flat | 8,382 m | ARN-S | "Balcony: 27,500′ / 8,382m – 3-6 hours" | Confirms |
| balcony altM | same | 8,430 m; 8,400 m | PMC-AWS; WP-EV | "Estimated air pressure at the Balcony (8,430 m) compared with observed air pressure at the Balcony AWS"; "“The Balcony” at 8,400 m (27,600 ft)" | Changes: max 8,430 |
| south-summit altM | 8,690 flat | 8,690 m | ARN-S | "South Summit: 28,500′ / 8,690m – 3-5 hours" | Confirms current |
| south-summit altM | same | 8,750 m | WP-EV | "At 8,750 m (28,700 ft), a small table-sized dome of ice and snow marks the South Summit." | Changes: max 8,750. A 60 m disagreement; Arnette's own text says the rest "seemed much more than 500′ gain" |
| hillary-step altM | 8,770 flat | 8,770 m | ARN-S | "Hillary Step: 28,740′ / 8,770m – 45 minutes to 1 hour" | Confirms |
| hillary-step altM | same | 8,790 m | WP-HS; WP-EV | "a 40-foot (12 m) vertical rock face that sat 8,790 metres (28,839 ft) above sea level" | Changes: max 8,790 |
| hillary-step lat/lon | 27.987, 86.9255 | 27.9871066, 86.9256306 | WP-HS | geo tag "27.9871066; 86.9256306" | Confirms (about 15 m) |
| summit altM / peaks elevationM | 8,848.86 | 8,848.86 m | WP-EV | "jointly announced by the two countries that the new official height is 8,848.86 metres (29,031.7 ft)" | Confirms |
| summit lat/lon (both routes, peaks.json) | 27.9881, 86.925 | 27.98833, 86.92528 | WP-EV | "Coordinates: 27°59′18″N 86°55′31″E / 27.98833°N 86.92528°E" | Changes by about 37 m; arc-second precision only |
| khumbu-icefall hoursUp | 4-8 | 3-6 (4-6 usual) plus 0.5-1 h to camp; 5-8 / 3-5 | ARN-S; EW-S | "It usually takes four to six hours to cover the 1.62 miles"; "Camp 1 is still another half to full hour from here."; "(Climb time: 5-8 hours not acclimatized, 3-5 hours after acclimatization)" | Changes: 3-8 |
| khumbu-icefall hazard note "glacier moves roughly 1 m per day" | attributed to ExWeb | 0.9-1.2 m/day | WP-KI | "The Khumbu Glacier moves an estimated 0.9 to 1.2 m (3 to 4 ft) down the flank of Mt. Everest every day." | Confirms the figure, changes the source (not on the ExWeb page) |
| khumbu-icefall hazard note "leave base camp around 4-5 am" | same | same | EW-S | "Climb the Icefall early in the morning. Climbers usually head out at 4 to 5 am. Don’t leave BC later than 6 am." | Confirms |
| khumbu-icefall severity basis | "widely considered most hazardous" | same | ARN-S; WP-KI; ARN-BTN | "More people have died in the Icefall than anywhere else on Everest’s south side in recent years. In 2014 an ice serac released off the West Shoulder of Everest onto the Khumbu Icefall, killing 16 Sherpas"; "regarded as one of the most dangerous sections of the South Col route"; "icefall collapses for 19" (all-time deaths by cause) | Confirms |
| western-cwm hoursUp | null | 2-3 h | ARN-S | "It takes about 2–3 hours to walk from C1 to C2 and it can be extremely hot." | Fills |
| western-cwm hazards | empty | crevasses; avalanche from the walls; heat | ARN-S; EW-S | "This area is heavily crevassed, and smart teams rope up or always stay clipped into the fixed rope."; "Temperatures can easily reach 100 degrees Fahrenheit."; "Stay away from the walls, they avalanche frequently." | Fills (heat has no hazard type in the schema; carried in a note) |
| western-cwm fixedRope | null | true | ARN-S | "There are normally five to eight ladders in this area along with a fixed rope." | Fills |
| khumbu-icefall fixedRope | null | true | EW-REG | "the Icefall Doctors have started their dangerous task of fixing a route across the Khumbu Icefall ... all Everest climbers will have to use the fixed ropes" | Fills |
| lhotse-face-lower hoursUp | null | 3-7 h | ARN-S | "C3: 23,500′ / 7,162m – 3-7 hours, 1.64 miles" (a caption on the same page says "3–6 hours") | Fills |
| lhotse-face-lower hazards | fall 2 | fall (fatal), rock and ice fall, queues | ARN-S; EW-S | "It is not uncommon for someone to die on the Face. The steep angle and hard ice make it difficult to get a grip with their crampons."; "By steep, I mean 40 to 50 degrees."; "Occasionally, you hear a howling sound and watch rocks catapulting down the wall. Blocks of ice sometimes come falling behind climbers." | Confirms fall; adds rockfall |
| lhotse-face-lower / -upper fixedRope | null | true | ARN-S | "Climbers must be clipped into the fixed line at all times— even while at Camp 3." | Fills |
| lhotse-face-upper hoursUp | null | 3-6 h | ARN-S | "Route from Camp 3 to the South Col ... 3–6 hours, 0.8 miles one way." (list: Yellow Band 1-3 h, Geneva Spur 1-2 h, South Col 1 hour or less) | Fills |
| lhotse-face-upper crowding | none | jam at the Yellow Band | ARN-S | "A jam usually occurs in this area if several teams are going for the summit on the same day." | New hazard |
| lhotse-face-upper oxygen note | "Most climbers start supplemental oxygen around C3" | same, historically | ARN-S | "This is the first time most climbers start to use bottled oxygen." | Confirms as older practice; see oxygen row |
| south-col-to-balcony hoursUp | 3-6 | 3-6 | ARN-S | "Balcony: 27,500′ / 8,382m – 3-6 hours" | Confirms |
| balcony-to-south-summit hoursUp | 3-5 | 3-5 | ARN-S | "South Summit: 28,500′ / 8,690m – 3-5 hours" | Confirms |
| balcony-to-south-summit crowding | 2 | bottlenecks at the slabs | ARN-S | "Also, this section can create long bottlenecks both going up and descending." | Confirms |
| south-summit-to-hillary-step hoursUp | null | 0.75-1 h | ARN-S | "Cornice Traverse: 28,740′ / 8,760m – 15 minutes"; "Hillary Step: 28,740′ / 8,770m – 45 minutes to 1 hour" | Fills. WP-HS gives an older, slower figure: "about two hours from the South Summit to the Step, one to two hours to climb it" |
| south-summit-to-hillary-step exposure | 3 | most exposed part of the route | ARN-S | "This is the most exposed section of a Southeast Ridge climb. On one side, it is 8,000 ft down the southwest face, and on the other, the Kangshung face, an 11,000 ft drop." | Confirms |
| Hillary Step changed since 2015 | flagged "reported" | confirmed | EW-S; WP-HS | "the 2015 earthquake in Nepal drastically altered the Hillary Step"; "The rock face was destroyed by the April 2015 Nepal earthquake." | Confirms |
| hillary-step-to-summit hoursUp | null | 20-30 min | WP-HS; ARN-S | "a further 20 minutes from its top to the summit of Everest"; "Hillary Step – Summit: 30 minutes" (one climber, 21 May 2011) | Fills, thin evidence |
| summitDay.typicalStart | "very early ..." | before midnight, about 11 pm | ARN-S; EW-S; WP-EV | "The summit bid starts before midnight"; "Around 11 pm, we put on the final gear and step out in the night."; "climbers begin their summit push around midnight, with hopes of reaching the summit ... within 10 to 12 hours" | Changes to a sourced statement |
| summitDay.hoursRoundTrip | null | 9-18 h | ARN-S | "Most climbers will take 9 to 18 hours for the round-trip climb from the South Col. My total time was 11 hours" | Fills. EW-S: ascent "(Climbing time: 8-16 hours)", descent "(Climbing time: 4-8 hours)" |
| descent times | null | 3-7 h to South Col; 3 h to C2; 4 h to BC | ARN-S | "Return to South Col: 3-7 hours"; "Return to C2: 3 hours"; "Return to Base Camp: 4 hours" | New information; does not map onto per-section hoursDown |
| descent risk | "late-descent exhaustion ... dominate" | descent has highest incident rate | ARN-S; EW-S | "the return climb can be dangerous and has the highest incident rate due to climbers letting their guard down, fatigue, or weather conditions that developed during the day"; "Most accidents occur upon climbing down." | Confirms |
| summitDay.turnaround | "about 2 pm" | not found | none | no fetched page states a turnaround time for this route | Still unverified |
| oxygen.typicalUse | "Most start at C3 (~7,300 m); by 2025 many from C2 ..." | start as low as C2, 4-8 L/min now standard | ARN-COST; ARN-BTN | "Higher supplemental oxygen flow rates of 4 to 8 liters per minute became standard, starting as low as Camp 2 on the Nepalese side"; "supplemental oxygen starting at lower altitude (6,000m vs 7,000m) at higher rates (4-6 lpm vs 2 lpm)"; "98.5% of all Everest summiteers use supplemental oxygen" | Changes the flow figures; the stored 0.5-1 and 2-3+ L/min are operator figures from unreachable pages |
| season.summitWindow | "mid to late May" | mid-May; 2026: about 80% of summits 17-26 May | ARN-BTN; ARN-SUM | "In mid-May each year, the jet stream moves north, causing the winds to calm and temperatures to warm enough for people to try to summit. This is called the ‘summit window’. There is a similar period each fall in November."; "roughly 80% of this year’s 1,008 summits occurring between May 17th and May 26th, consistent with historical trends" | Confirms; adds an autumn statement (Arnette says November) |
| season.notes expedition length | "60-75 days standard, about 40 on rapid" | two months down to two weeks; average 37 days; permit now 55 days | ARN-S; ARN-COST | "reduced the length of expeditions from two months to as little as two weeks, with the average expedition length on either side in Spring around 37 days"; "The same round of changes cut the length of a climbing permit from 75 days to 55." | Changes |
| season.notes "Camp 1 used on rotations" | implied | Camp 1 rarely used | EW-S | "Camp 1 is rarely used these days" | New caveat |
| flag season-2026 (icefall delay about 19 days, open 28-29 Apr) | unverified | stoppage "almost two weeks"; route found 26 Apr 2026 vs 10 Apr in 2025 | ARN-SUM | "So they stopped working – for almost two weeks"; "Last year, 2025, the Icefall was fixed by April 10. Now it was April 26." | Partly confirms: a serac block delayed the route; the 19-day and 28-29 April figures (Kathmandu Post) were not readable |
| 2026 season end | not stored | ladders out 29 May | ARN-SUM | "The Icefall Doctors announced they would remove the ladders in the Icefall on May 29" | New |
| 2026 rope fixing | not stored | rope team summit 13 May; EOAN's own team from C2 up | ARN-SUM; EW-REG | "An unusually large and strong Sherpa team reached the summit on May 13."; "This year, the EOAN will provide its own team of rope fixers." | New |

## 2. North Col route: field table

| Field | Current | Value found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| bc altM | 5,180 flat | 5,200 m | ARN-N; WP-EBC infobox | "Base Camp: 17,060′ / 5,200m"; "Elevation 5,200 metres (16,900 ft)" | Changes: max 5,200 |
| bc altM | same | 5,180 m | WP-EV | "setting up base camp at 5,180 m (16,990 ft) on a gravel plain just below the glacier" | Confirms typical |
| bc altM | same | 5,150 m | WP-EBC | "North Base Camp is in Tibet at 5,150 metres (16,900 ft)" | Changes: min 5,150 |
| bc altM | same | 5,500 m | EW-N | "Approach to Base Camp (5,500m)" | Outlier, see conflicts |
| bc lat/lon | 28.1415, 86.8515 | 28.14139, 86.85139 | WP-EBC | "28°8′29″N 86°51′5″E / 28.14139°N 86.85139°E (North Base Camp)" | Confirms (about 15 m) |
| interim altM | 6,190 flat | 5,800 m | ARN-N | "Interim Camp: 19,000′ / 5,800m – 5 to 6 hours (first time)" | Changes. The stored 6,190 m (20,300 ft) is not on the live page. 5,800 m agrees with the terrain model reading of about 5,875 m at the stored position, which removes the 300 m mismatch |
| interim altM | same | about 6,100 m | WP-EV | "climbers ascend the medial moraine of the east Rongbuk Glacier up to the base of Changtse, at around 6,100 m (20,000 ft)" | Changes: max 6,100 (Wikipedia's "Camp II", a higher intermediate site) |
| interim role | camp | optional, 1-2 nights, first trip only | EW-N; ARN-N | "The first trip from BC to ABC often features a one to two-night stay in an intermediate camp."; "It normally takes 2 days for the first trip to ABC, stopping at an interim camp. Once acclimatized, the trek takes 1 day." | New |
| abc altM | 6,490 flat | 6,492 m | EW-N | "BC to Advanced Base Camp (6,492m)" | Confirms typical |
| abc altM | same | 6,400 m; 6,500 m | ARN-N; WP-EV | "Advanced Base Camp: 21,000′ / 6,400m – 6 hours (first time)"; "Camp III (ABC – Advanced Base Camp) is situated below the North Col at 6,500 m (21,300 ft)" | Changes: range 6,400-6,500 |
| abc position | 28.025, 86.945 (general knowledge) | described, no coordinates | ARN-N | "ABC is on the northwestern side moraine of the East Rongbuk Glacier, under the slopes of Changtse." | Not verified; no coordinates on any fetched page |
| BC to ABC distance | not stored | 22 km / 25 km | ARN-N; EW-N | "From BC to ABC it is about 12 miles (22km) of rugged hiking on boulders, ice, and snow."; "the 25km trip" | New |
| c1 altM | 7,010 flat | 7,020 m | ARN-N; WP-NC | "North Col or C1: 23,000′ / 7,020m – 4 to 6 hours (first time)"; "Elevation 7,020 m (23,030 ft)" | Changes: typical 7,020 |
| c1 altM | same | 7,000 m; 7,010 m | EW-N; WP-EV | "ABC (6,492m) to Camp 1 (7,000m): The North Col"; "the North Col at 7,010 m (23,000 ft)" | Range 7,000-7,020 |
| c1 lat/lon | 28.0163, 86.9232 (terrain fit) | 28.01583, 86.92500 | WP-NC | geo tag "28.01583; 86.92500" | Differs by about 185 m; see conflicts |
| c2 altM | 7,545 / 7,800 / typ 7,700 | 7,550 m; 7,544 m; tents 7,600-7,800 | ARN-N; EW-N | "Camp 2: 24,750′ / 7,550m – 5 hours"; "Camp 1 (7,000m) to Camp 2 (7,544m)"; "Camp 2 spreads over a wide area, and the tents are pitched just under 7,600m to 7,800m." | Confirms the range (min 7,544); the spread is real, not a source error. Typical 7,700 still not a sourced figure |
| c2 altM | same | 7,775 m | WP-EV | "Camp V at around 7,775 m (25,500 ft)" | Inside range |
| c3 altM | 8,200 / 8,300 / typ 8,300 | 8,300 m | ARN-N; EW-N | "Camp 3: 27,200′ / 8,300m – 4 to 6 hours"; "Camp 2 (7,544m) to Camp 3 (8,300m)" | Confirms typical and max |
| c3 altM | same | 8,230 m | WP-EV; WP-NC | "the site of Camp VI at 8,230 m (27,000 ft)" | Changes: min 8,230 (the stored 8,200 comes from an unreachable operator PDF) |
| first-step altM | 8,500 flat | 8,564 m | ARN-N; WP-3S | "First Step: 28,100′ / 8,564m"; "located at altitudes of 8,564 metres (28,097 ft), 8,610 metres (28,250 ft), and 8,710 metres (28,580 ft)" | Changes: typical 8,564 |
| first-step altM | same | 8,501-8,534 m | WP-EV | "the base of the First Step: ascending from 8,501 to 8,534 m (27,890 to 28,000 ft)" | Changes: min 8,501 |
| second-step altM | 8,577 flat | 8,577 m | ARN-N | "Second Step: 28,140′ / 8,577m – 1 hour or less" | Confirms |
| second-step altM | same | 8,610 m; 8,577-8,626 m | WP-3S; WP-EV | "The Second Step is a steep section at an altitude of 8,610 m with a climbing height of 40 metres"; "the Second Step, ascending from 8,577 to 8,626 m" | Changes: max 8,626 (base to top) |
| third-step altM | 8,690 flat | 8,690 m | ARN-N | "Third Step: 28,500′ / 8,690m – 1 to 2 hours" | Confirms |
| third-step altM | same | 8,710 m | WP-3S | as above | Changes: max 8,710 |
| Mushroom Rock | not stored | 8,549 m, 2 h from C3, oxygen swap | ARN-N | "Mushroom Rock: 28,047′ / 8,549m – 2 hours from C3"; "Oxygen is swapped here." | New waypoint candidate |
| bc-to-interim hoursUp | null | 5-6 h | ARN-N | "Interim Camp: 19,000′ / 5,800m – 5 to 6 hours (first time)" | Fills |
| interim-to-abc hoursUp | null | 6 h | ARN-N | "Advanced Base Camp: 21,000′ / 6,400m – 6 hours (first time)" | Fills |
| abc-to-north-col hoursUp | null | 4-6 h (first time); 4-7; 2-6 | ARN-N; EW-N | "North Col or C1: 23,000′ / 7,020m – 4 to 6 hours (first time)"; "It takes between 4 to 7 hours to reach the North Col depending on acclimatization and weather."; "The trip from ABC to Camp 1 takes two to six hours." | Fills: 2-7 |
| abc-to-north-col hazards | empty | steep 60 degree section, crevasses, seracs | ARN-N; EW-N | "one steep section of 60 degrees that will feel vertical ... A few ladders may be placed over deep crevasses."; "One must be aware of some seracs along the way, although Ballinger himself has never seen ice fall from these seracs." | Fills |
| bc-to-interim / interim-to-abc hazards | empty | rough moraine, no technical hazard stated | ARN-N; EW-N | "rugged hiking on boulders, ice, and snow"; "They day hike to over 6,000m in sneakers on easy trails."; "Half an hour from ABC, the glacier begins, and the walking turns into mountaineering." | Altitude gain only; no objective hazard sourced |
| north-col-to-c2 hoursUp | 5-5 | 3-5; 5; 4 (6 without oxygen) | ARN-N; EW-N | "It should take about 3 to 5 hours to reach C2."; "The move can take some four hours — six for those without supplemental O2." | Changes: 3-6 |
| north-col-to-c2 wind | 3 | confirmed | ARN-N; EW-N | "this section is known for high winds"; "It can get really windy there so it’s wise to check conditions before venturing on that part of the ridge" | Confirms |
| c2-to-c3 hoursUp | 4-8 | 4 with oxygen, 8 without; 4-6; 3-6 | EW-N; ARN-N | "For no-O2 climbers, it is a slow eight-hour day ... It can be done in some four hours."; "Camp 3: 27,200′ / 8,300m – 4 to 6 hours"; "Climbers will take 3 to 6 hours to reach C3." | Confirms |
| c2-to-c3 wind note | "Exposed rocky ridge" | confirmed | ARN-N | "The climb is extremely windy, and the tents are on small rock ledges" | Confirms |
| c3 vs south top camp | "higher than the south side top camp" | 300 m higher | EW-N | "Camp 3 is 300m higher than the last camp on the South Side" | Confirms |
| c3-to-first-step hoursUp | 1-2 | no figure for this segment | ARN-N | only "Mushroom Rock: 28,047′ / 8,549m – 2 hours from C3" (Mushroom Rock lies beyond the First Step) | Not confirmed; the stored segment split does not match the page |
| first-to-second-step hoursUp | 1-2 | 1 h or less from Mushroom Rock | ARN-N | "Second Step: 28,140′ / 8,577m – 1 hour or less" | Changes: max 1 |
| second-step hazard | fall 3, "hardest of the three" | crux, ladder, exposure, delays | ARN-N; EW-N | "The 2nd Step is the crux of the climb with the Chinese Ladder ... near-vertical 30′ ladder. This section is very exposed with a 10,000′ vertical drop."; "This brief section is notorious for long delays, thus increasing the chance of frostbite or AMS."; "Without the ladders, the Second Step would be a 5.10" | Confirms; adds crowding/delay |
| second-to-third-step hoursUp | 1-2 | 1-2 | ARN-N | "Third Step: 28,500′ / 8,690m – 1 to 2 hours" | Confirms |
| third-step-to-summit hoursUp | 3-3 | 2 + 1 | ARN-N | "Summit Pyramid: 2 hours"; "Summit: 29,032′ / 8,848m – 1 hour" | Confirms (a sum of two quoted figures) |
| third-step-to-summit hazard | exposure 3 | confirmed | ARN-N | "It is narrow with 10,000′ drop-offs on both sides"; "Slope angles range from 30 to 60 degrees." | Confirms |
| summitDay.hoursRoundTrip | 13-17 (calculated) | 12-16 | ARN-N | "Now the climbers have spent 8 to 10 hours to summit. It will take another 4 to 6 to return to C3." | Changes to a quoted pair. The list on the same page says "Return to Camp 3: 7-8 hours" |
| summit ascent time with oxygen | not stored | 4-6 h | EW-N | "The trip from Camp 3 to the summit can take four to six hours for climbers on oxygen" | New; much faster than Arnette's 8-10 h |
| summitDay.typicalStart | null | about 10 pm (9 pm for no-oxygen climbers) | ARN-N; EW-N | "start for the summit around 10:00PM"; "before leaving for the summit at around 9 pm" | Fills |
| summitDay.turnaround | null | not found | none | none | Still unverified |
| descent practice | not stored | never a second night at C3; most reach North Col | EW-N | "team members never, ever have to spend a second night in Camp 3"; "The vast majority make it all the way down to the North Col that day."; "Attention is required on the three Steps, which must be rappeled down." | New |
| oxygen.typicalUse | null | on oxygen from Camp 1 on the summit push; rule: above 7,000 m | EW-N; EW-CTMA; ARN-N | "when the climbers return to Camp 1, preparing to move toward the summit, they will overnight there, sleeping on oxygen. From there, they are on bottled oxygen all the way to the top."; "The document is clear: “Oxygen must be used throughout the journey above 7,000m.”"; "Above 8,000 m, most climbers now sleep on supplemental oxygen." | Fills; the CTMA rule is now read on the ExplorersWeb page that quotes the document (Sep 2024), no longer second-hand in the notes |
| fixedRope, ABC upward | null | true | EW-N | "(The entire route is fixed from ABC to the summit.)" | Fills for abc-to-north-col and above |
| season | summitWindow null | no north-specific dates | ARN-N | schedule only: "April 16 – May 27 – Climbing Period (Camps 2 & 3, Summit)"; "average expedition length on the Tibet side in Spring around 37 days" | Window still unverified |
| north side character | wind and cold signature | confirmed | ARN-COST; EW-N | "The North is colder, windier, and dustier; some feel technically harder since you climb on more exposed rock."; "the North Side route follows ridges, so anything falling down the mountain falls away from the climbers" | Confirms |
| CTMA entry rules | not stored | 7,000 m experience, 1:1 support, guided only | EW-N; EW-CTMA; ARN-COST | "They must have reached 7,000m before attempting Everest. There is also a mandatory 1:1 client-high altitude worker ratio."; "Current Chinese regualtions require non-chinese nationals to have a 7,000 meter peak and Chinese nationals an 8,000 meter peak" | New |
| CTMA fee | $15,800 / $4,500 (notes) | same | EW-TIB3; ARN-COST | "Currently, the fees are $15,800 for foreign clients and $4,500 each for Nepalese staff"; "$15,800 to $18,000 per person for a team permit of 4 or more" | Confirms |
| rescue, north | not stored | no helicopter rescue | ARN-COST | "Helicopter rescue is usually not permitted but is expected to begin in the next few years, possibly by 2028." | New |

## 3. Nepal regulation status (as read, with dates)

| Item | Found | Source and date | Exact quote |
|---|---|---|---|
| Spring royalty | US$15,000 per climber, in force | ARN-COST, 22 Dec 2026 | "UPDATE: Nepal did increase the Everest climbing permit fee from $11,000 to $15,000 in September 2025."; "Nepal permits $15,000 for each climber, regardless of team size" |
| Guide ratio | 1 guide per 2 climbers on 8,000 m peaks, Feb 2025 amendment; enforcement uncertain | ARN-COST, 22 Dec 2026 | "A February 2025 amendment tightened the rule, requiring at least one guide for every two climbers on 8,000-meter peaks. It is unclear how consistently this is enforced." |
| Solo | not allowed | ARN-COST | "Officially, no. The Nepal Ministry of Tourism and Chinese Mountaineering Association (CMA) requires every climber to hire a Sherpa/Tibetan Guide." |
| Permit length | 75 to 55 days | ARN-COST | "cut the length of a climbing permit from 75 days to 55" |
| 7,000 m prior ascent in Nepal | NOT law as of 22 Dec 2026. Passed the upper house 9 Feb 2026 only | ARN-COST, 22 Dec 2026; EW-7000, 16 Feb 2026 | "No, as of this post’s publication in December 2026. Nepal’s proposed Tourism Bill 2081 includes a requirement to have previously summited a mountain higher than 7,000 meters in Nepal ... The National Assembly passed the bill on February 9, 2026. However, according to the official parliamentary record, passage by the House of Representatives and final authentication have not been recorded."; "The bill now moves to the House of Representatives ... That means the bill will not take effect this season." |
| Other fixed costs | $600 icefall fee; about $200 rope fee; $4,000 waste deposit; 8 kg waste carry-down | EW-REG, 19 Mar 2026; EW-7000 | "the Icefall route fee for 2026 is $600 per climber"; "around $200 per climber"; "each climber (or a local hired for the task) must retrieve 8kg of garbage from the higher camps, including at least 2kg from above Camp 2" |
| Helicopters | no descent shortcuts on Everest | EW newregs (https://explorersweb.com/everest-climbers-about-to-arrive-as-new-regs-kick-in/, 27 Mar 2026) | "After a 2024 directive from Nepal’s Supreme Court ... such helicopter shortcuts are not permitted on Everest. Airlifts should only be authorized for the urgent medical evacuation" |

The July 2026 "263 amendments" status and the 3-4 Feb 2025 gazette date in the research notes come from the Kathmandu Post, which could not be fetched; the Arnette December 2026 statement is later and supersedes them for the question "is it law".

## 4. Tibet closure, 2026

| Date of page | Found | Exact quote |
|---|---|---|
| 24 Feb 2026 (EW-TIB1) | Outfitters told by CTMA that the north side will not open in spring; cause given as the investigation after a fireworks display near Shigatse in Sept 2025; Cho Oyu and Shishapangma also closed | "outfitters have been informed by the China-Tibet Mountaineering Association (CTMA) that Everest North Side will not be open to climbing this spring. A second source has confirmed that several outfitters have received a letter confirming the CMTA’s decision." |
| 2 Mar 2026 (EW-TIB2) | An operator published the closure announcement | "14 Peaks Expedition has posted the official announcement of Tibet’s closure today." |
| 2 Jun 2026 (ARN-SUM) | Closed to non-Chinese climbers; one Chinese team climbed | "With only a couple of weeks’ notice, China closed its side of Tibet for unknown reasons. One unverified rumor said it was due to a fireworks display." |
| 24 Aug 2026 (EW-TIB3) | Autumn 2026: Cho Oyu and Shishapangma stay closed; no Everest permits seen; reopening for spring 2027 expected, not confirmed | "As for Everest, there is no sign that any expedition has obtained a special permit for this fall season ... Outfitters are confident the mountain will reopen by spring 2027, but nothing can be taken for granted with Tibet." |
| 22 Dec 2026 (ARN-COST) | No confirmation for 2027 | "China closed the north side to foreign climbers in 2026 with only a couple of weeks’ notice. As of this writing, I have seen no official confirmation that it will open to foreigners in 2027." |

So the stored flag is confirmed for spring 2026 and, for Everest, effectively for autumn 2026. The words "no official statement found" should be softened: ExplorersWeb reports a CTMA letter to outfitters and an operator's posted announcement, but no CTMA or government statement was read directly.

## 5. Everest totals

Source: ARN-BTN (12 Dec 2026), stated as Himalayan Database figures "through December 2026". HDB home page confirms coverage "from 1905 through Spring-Summer 2026".

| Figure | Value | Exact quote |
|---|---|---|
| Summits, all routes | 14,751 | "there have been 14,751 summits of Everest, members and hired, from 1922 through December 2026" |
| Different people | 8,053 | "those 14,751 summits were accomplished by only 8,053 different people" |
| Members / hired summits | 7,085 / 7,666 | "7,085 were by members (clients) and 7,666 by hired climbers" |
| Deaths | 344 (210 members, 134 hired) | "Through December 2026, 344 people have died on Everest, including 210 members and 134 hired workers." (covers "all deaths on Everest, both while climbing and at or on the way to Base Camp") |
| Death rate above BC | 1.03% (members 1.30%, hired 0.77%) | "resulting in a death rate of 1.03% among those who attempted to reach the summit. Westerners die at a higher rate (1.30%) compared to Hired (0.77%)." |
| Nepal side | 10,863 summits, 234 deaths | "The Nepalese side has seen 10,863 summits with 234 deaths through December 2026 or 2.15%, a rate of 1.02." |
| Tibet side | 3,888 summits, 110 deaths | "The Tibetan side has seen 3,888 summits with 110 deaths through December 2026 or 2.83%, a rate of 1.05." |
| Without oxygen | 226 summits; 181 of 344 deaths | "226 climbers (members and hired) summited without supplemental oxygen through December 2026, about 1.53%"; "out of 344 deaths, 181, or 52.6%" (ARN-COST) |
| 2000-2026 | 13,582 summits, 174 deaths, rate 0.72% | "From 2000 through 2026, Everest recorded 13,582 summits and 174 deaths ... the normalized death rate declined to approximately 0.72%." |
| Causes, all-time | avalanche 77, fall 76, altitude illness 67, exhaustion 32, exposure 27, icefall collapse 19 | "avalanches have accounted for 77 deaths, falls for 76, altitude-sickness-related causes for 67, exhaustion for 32, exposure for 27, and icefall collapses for 19" |
| Spring 2026 | 995 summits (971 Nepal, 24 Tibet); 395 members with 576 Sherpas on the Nepal side | "The spring 2026 season produced 995 summits, including 971 from Nepal and 24 from Tibet" |
| Spring 2026 deaths | five deaths and one person missing (later found alive, per the 4 June update) | "there were five fatalities and one missing Sherpa, the same as 2025 but down from the eight deaths in 2024 and eighteen in 2023" |
| Spring 2026 deaths by place (no names) | 3 May: one death at about 5,200 m on the approach to Base Camp. 10 May: one death between Base Camp and Camp 1. 11 May: one fatal fall at about 7,000 m on the Lhotse Face just below Camp 3. 22 May: two deaths on descent after summiting. 29 May: one person missing near Camp 3, found alive on 4 June after a crevasse fall near Camp 1 | ARN-SUM list "Everest – Five (four climbing) Deaths, 1 Missing" |
| 2026 permits | 495 | "record numbers of permits (495) and summits (1,008), including 274 on a single day" |

## 6. Conflicts between sources

1. South base camp altitude: 5,334 m (Arnette), 5,364 m (Wikipedia base-camps article), 5,380 m (Wikipedia Everest article), 5,400 m (ExplorersWeb), "approximately 5,500 m" (Wikipedia Everest, waste section). A 66 m spread among the route sources. The camp lies along a sloping glacier, so a range is the honest encoding.
2. Camp 1 south: Arnette 5,943 m against Wikipedia 6,065 m and ExplorersWeb's 6,100 m top of the icefall. The earlier research note attributed 6,065 m to Arnette; that is wrong.
3. South Col: 7,906 m (Wikipedia), 7,920 m (Wikipedia Everest), 7,945 m (weather station, PMC), 7,986 m and 8,016 m (Arnette, same page), 7,900 m and 8,000 m (ExplorersWeb). The stored 7,925 m matches only Arnette's Geneva Spur line (7,924 m).
4. South Summit: 8,690 m (Arnette) against 8,750 m (Wikipedia). Hillary Step: 8,770 m against 8,790 m. Balcony: 8,382 m against 8,400 m and 8,430 m (weather station).
5. Arnette's south page is internally inconsistent in three places: South Col 7,986 m vs 8,016 m; Lhotse Face C2-C3 "3-7 hours" vs "3–6 hours"; Cornice Traverse and Hillary Step both shown at 28,740 ft but 8,760 m and 8,770 m.
6. Spring 2026 summits: 995 (Arnette, Himalayan Database, Dec 2026) against 1,008 (Arnette's own season summary, June 2026). The December figure is the later, database-based one.
7. Tibet 2026 Chinese team: "24 of 28 members reaching the summit" (ARN-BTN) against "25 of the 28 summitted" (ARN-SUM).
8. North base camp: 5,150 m and 5,200 m inside the same Wikipedia article; 5,180 m (Wikipedia Everest); 5,200 m (Arnette); 5,500 m (ExplorersWeb heading, probably a different site or a rounding).
9. Interim Camp: 5,800 m (Arnette live page) against the stored 6,190 m, which is on no fetched page, and Wikipedia's "around 6,100 m" for an intermediate camp at the base of Changtse. Different expeditions use different sites.
10. ABC north: 6,400 m (Arnette), 6,492 m (ExplorersWeb), 6,500 m (Wikipedia).
11. North summit-day duration: Arnette's list (2 h + 1 h + 1-2 h + 2 h + 1 h up, "Return to Camp 3: 7-8 hours") against his own text ("8 to 10 hours to summit ... another 4 to 6 to return") against Ballinger ("four to six hours for climbers on oxygen").
12. Arnette's north page calls the top camp both "Camp 3: 27,200′ / 8,300m" and "Camp 4 (27,390'/8,300m)", and describes an intermediate "Camp 3" equal to the South Col in altitude; ExplorersWeb says nobody uses the extra camp now.
13. North Col position: Wikipedia 28.01583, 86.92500 against the terrain-fitted 28.0163, 86.9232 (about 185 m apart). Wikipedia gives whole arc-seconds; the terrain fit picks the lowest crest point. Neither is a surveyed camp position.
14. Icefall 2026 delay: "almost two weeks" stoppage and a route found on 26 April (Arnette) against the stored "about 19 days, opening around 28-29 April" (Kathmandu Post, unread). Compatible if the full route to Camp 2 opened two or three days after the bypass was found, but not confirmed.
15. Autumn window: Arnette says "a similar period each fall in November"; the route file mentions autumn in general terms only. No second source read.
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
