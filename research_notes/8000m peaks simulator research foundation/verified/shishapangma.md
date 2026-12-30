# Shishapangma (north side: NW face / north ridge, Tibet) - verification notes

Read date: 2026-12-29 (UTC). Every value below was read on a fetched page (curl through the session proxy). "EW" = explorersweb.com, "8K" = www.8000ers.com (Eberhard Jurgalski), "ARN" = www.alanarnette.com, "WP" = en.wikipedia.org (wikitext via `?action=raw`).
People who died in 2023 or later are not named here; events are given by date, place and number. Several fetched pages do name them.
Rows marked *computed* are my arithmetic, not a figure printed on the page.

## Hosts that could not be read

- `publications.americanalpineclub.org` (American Alpine Journal): the proxy refused the connection (HTTP 403 on CONNECT) although the task listed it as reachable. No AAJ page was read. AAJ items are therefore only cited second-hand (EW history article, Wikipedia reference list).
- The Himalayan Database does not cover Shishapangma. `https://www.himalayandatabase.com/scripts/peakxstat.php` with `Peak_ID=SHIS` returned "No Results for SHIS found", and the HDB peak list PDF (June 2026) has no Shishapangma/Xixabangma/Gosainthan entry. So there is no HDB ascent/death table for this peak; Wikipedia's "36 deaths" cites HDB by reference name but the figure could not be reproduced at HDB.
- en.wikipedia.org returned HTTP 429 on the first attempts; the raw wikitext of two articles was read later.

## Pages read

| Key | URL | What it is |
|---|---|---|
| EW-GUIDE | https://explorersweb.com/shishapangma-a-climbers-guide/ | 5 Dec 2022 route guide (interview with a 2010 summiter) |
| EW-HIST | https://explorersweb.com/a-short-history-of-shisha-pangma-and-its-climbing-routes/ | 27 Sep 2024 history and routes |
| EW-PUSH23 | https://explorersweb.com/summit-push-shishapangma/ | 23 Apr 2023 |
| EW-SWIFT23 | https://explorersweb.com/swift-progress-everest-shishapangma/ | 19 Apr 2023 |
| EW-DONG23 | https://explorersweb.com/dong-hong-juan-shishapangma-first-woman/ | 26 Apr 2023 |
| EW-CONTRO23 | https://explorersweb.com/shishapangma-summits-controversy/ | 30 Apr 2023 |
| EW-MISSING | https://explorersweb.com/shishapangma-climbers-missing-in-avalanche/ | 7 Oct 2023 |
| EW-DEAD | https://explorersweb.com/shishpangma-avalanche-two-us-women-dead-missing/ | 7 Oct 2023 |
| EW-CLOSES | https://explorersweb.com/shishapangma-closes/ | 9 Oct 2023 |
| EW-WHAT | https://explorersweb.com/what-happened-shishapangma-climbers-speak/ | 10 Oct 2023 |
| EW-LESSON | https://explorersweb.com/a-hard-lesson-from-shishapangma-leadership-needed/ | 20 Oct 2023 |
| EW-RETURN | https://explorersweb.com/climbers-return-to-shisha-pangma-after-2023-tragedy/ | 16 Feb 2024 |
| EW-UNC0327 | https://explorersweb.com/uncertainty-shisha-pangma/ | 27 Mar 2024 |
| EW-UNC0413 | https://explorersweb.com/shisha-pangma-uncertainty/ | 13 Apr 2024 |
| EW-NOGO24 | https://explorersweb.com/shishapangma-closed-everest-delayed-until-may-7/ | 23 Apr 2024 |
| EW-BODIES | https://explorersweb.com/purja-retrieves-bodies-from-shisha-pangma/ | 18 May 2024 |
| EW-OPENS24 | https://explorersweb.com/shisha-pangma-opens-what-will-happen-with-no-o2-climbers/ | 15 Sep 2024 |
| EW-CTMA | https://explorersweb.com/a-look-at-ctma-rules-for-everests-north-side-shisha-pangma-and-cho-oyu/ | 18 Sep 2024 |
| EW-HOST24 | https://explorersweb.com/a-host-of-climbers-aiming-for-records-arrive-on-shisha-pangma/ | 24 Sep 2024 |
| EW-HIGHRISK | https://explorersweb.com/high-risk-summit-push-begins-on-shisha-pangma/ | 3 Oct 2024 |
| EW-SUMMITS24 | https://explorersweb.com/summits-on-shisha-pangma/ | 4 Oct 2024 |
| EW-MINGMA24 | https://explorersweb.com/mingma-g-on-shisha-pangma-conditions-oxygen-purja-and-more/ (also served at /?p=99222) | 8 Oct 2024 |
| EW-RECORDS24 | https://explorersweb.com/records-on-shisha-pangma-for-guided-climbers/ | 9 Oct 2024 |
| EW-MISSION | https://explorersweb.com/mission-almost-impossible-getting-permission-to-climb-in-tibet/ | 4 Dec 2024 |
| EW-NOSPRING25 | https://explorersweb.com/no-shisha-pangma-no-cho-oyu-this-spring/ | 19 Mar 2025 |
| EW-VISAS25 | https://explorersweb.com/tibet-cho-oyu-teams-received-visas-for-tibet-but-shisha-pangma-cancelled/ | 19 Sep 2025 |
| EW-NO2026 | https://explorersweb.com/no-everest-north-side-cho-oyu-or-shisha-pangma-this-spring/ | 24 Feb 2026 |
| EW-CLOSED26 | https://explorersweb.com/cho-oyu-and-shisha-pangma-closed-again/ | 24 Aug 2026 |
| EW-PETROV | https://explorersweb.com/the-last-days-of-boyan-petrov-on-shishapangma/ | 8 Jun 2018 (spring 2018 participant account) |
| EW-WINTER | https://explorersweb.com/shishapangma-winter-debate/ | 1 Jan 2024 |
| EW-14 | https://explorersweb.com/what-are-the-14x8000ers/ | 27 Apr 2021 |
| 8K-GEN | https://www.8000ers.com/cms/en/8000ers-mainmenu-205.html | General info table of the 14 main 8000ers (height, coordinates, range, prominence) and subsidiary peaks |
| 8K-SHISHA | https://www.8000ers.com/cms/en/shisha-pangma-general-info-198.html | Shisha Pangma page, "Statistics to 31.12.2009!" |
| 8K-FATAL | https://www.8000ers.com/cms/download.html?func=startdown&id=183 | PDF "Fatalities - Shisha Pangma", file date 29 Dec 2009 |
| 8K-ROUTES | https://www.8000ers.com/cms/download.html?func=startdown&id=216 | PDF "Routes - Shisha Pangma" |
| 8K-ASC | https://www.8000ers.com/cms/download.html?func=startdown&id=164 | PDF "Ascents - Shisha Pangma" (main summit list; last rows read are May 2014) |
| 8K-CENTRAL | https://www.8000ers.com/cms/download.html?func=startdown&id=165 | PDF "Shisha Pangma Central DRAFT" |
| 8K-ALL | https://www.8000ers.com/cms/download.html?func=startdown&id=184 | PDF "ALL 8000ers - ASCENTS vs FATALITIES", file date 19 Jun 2008 |
| ARN-SHISHA | https://www.alanarnette.com/alans-climbs/shishapangma/ | Autumn 2007 expedition page and trip report (reached 7,000 m; no summit) |
| WP-SHISHA | https://en.wikipedia.org/wiki/Shishapangma?action=raw | wikitext |
| WP-DEATHS | https://en.wikipedia.org/wiki/List_of_deaths_on_eight-thousanders?action=raw | wikitext, Shishapangma section |
| WP-8000 | https://en.wikipedia.org/wiki/Eight-thousander | rendered article, death-rate table |
| HDB | https://www.himalayandatabase.com/scripts/peakxstat.php (POST Peak_ID=SHIS); https://www.himalayandatabase.com/downloads/HD%20Peak%20List.pdf | coverage check only |

## Field table

"Current" = value in `summit8000/data/routes/shishapangma-north.json` or the `shishapangma` entry of `peaks.json`.

### Summit, elevation, coordinates

| Field | Value found | Source | Exact quote | Effect on current data |
|---|---|---|---|---|
| Main summit elevation | 8,027 m | 8K-GEN | "SHISHA PANGMA / 8027 / Chn (Tb)" | confirms 8027 |
| Main summit elevation | 8,027 m | 8K-SHISHA | "Shisha Pangma (earlier name Gosainthan, Chinese Xixabangma, 8027 m) is the fourteenth highest mountain on our planet." | confirms |
| Main summit elevation | 8,027 m | EW-GUIDE | "Routes from Camp 3 (7,300m) to the main summit (8,027m)" | confirms |
| Basis of the height | Austrian Alpine Club map | 8K-GEN | "The altitude of Shisha Pangma was taken from the Austrian Alpine Club map, it was revised recently also on Chinese maps!" | new context |
| Summit latitude | 28 deg 21' 09" N = 28.3525 *computed* | 8K-GEN | "28°21'09\" / N" | confirms stored lat 28.3525 |
| Summit longitude | 85 deg 46' 45" E = 85.7792 *computed* | 8K-GEN | "85°46'45\" / E" | differs from stored 85.7797 by 0.0005 deg (about 50 m) |
| Summit coordinates (second source) | 28 deg 21' 08" N, 85 deg 46' 47" E = 28.3522, 85.7797 *computed* | WP-SHISHA | "coordinates = {{coord\|28\|21\|08\|N\|85\|46\|47\|E\|type:mountain_scale:100000..." (cited there to Peakware) | stored lon 85.7797 equals this; stored lat does not (28.3525 is the 8K value). The stored pair is a mix of the two sources |
| Range | Jugal Himal | 8K-GEN | "NH / JUGAL HIMAL" | confirms |
| Range | Jugal Himal | EW-HIST | "It's also the highest mountain of the Jugal Himal range, commonly considered an extension of the Langtang Himal massif." | confirms |
| Country | China (Tibet) only | EW-HIST | "the only 8,000m peak located entirely in Chinese territory" | confirms |
| Prominence | 2,897 m | 8K-GEN | "JUGAL HIMAL / 2897 / 36,09" | new (EW-HIST prints 2,899 m "according to 8,000ers.com": mismatch with the 8K page itself) |
| Distance to Nepal border | 5 km | WP-SHISHA | "located in south-central Tibet, five kilometres from the border with Nepal" | new context |

### Central summit, ridge, finish variants

| Field | Value found | Source | Exact quote | Effect |
|---|---|---|---|---|
| Central summit height | 8,008 m | 8K-SHISHA | "Subsidiary 8000 m-peak: Shisha Pangma Central-Peak (8008 m)" | fills the omitted-feature flag (height now sourced) |
| Central summit height | 8,008 m | EW-GUIDE | "until the central summit (8,008m). That is the end point for many expeditions, happy to have passed the 8,000m mark but not willing to deal with the long, often unstable knife-edge that leads to the highest point of the mountain." | same |
| Central summit height (other values) | 8,013 m | EW-HIST | "The central summit is at 8,013m, separated by a 250m knife-edged ridge." | conflict, see below |
| Central summit height (other values) | 8,012 m | ARN-SHISHA | "Shishapangma has a false summit at 26,286' or 8012m but we wanted to go for the true summit at 26,335' or 8027m." | conflict |
| Central summit height (other values) | 8,012 m | EW-PETROV | "the only ones to reach Central Peak (8012m) this season. None succeeded on the main peak (8027m) because of the high avalanche risk and the bad overall conditions." | conflict |
| West peak | 7,966 m | 8K-ROUTES | "West Peak (route end only) ... N Face, Right hand couloir to West-Peak 7966" | new |
| Ridge central to main: length | 250 m knife edge | EW-HIST | "separated by a 250m knife-edged ridge" | new (length) |
| Ridge central to main: time | almost two hours | WP-SHISHA | "the central peak at 8,008 m, which is still almost two hours of dangerous ridge-climbing from the 19 m-higher true summit at 8,027 m" (cited there to AAJ 2021 "The 8000-er Mess", not read) | new, second-hand |
| Three summit points; true summit farthest | yes | EW-GUIDE | "Shishapangma has three distinctive summit points, and the true summit is the furthest away from that route." | confirms hazard note |
| Foresummit before the central summit | marked by a pointy rock | EW-GUIDE | "The going is usually okay past the first foresummit (marked by a pointy rock, Pasaban explained) and until the central summit (8,008m)." | new feature |
| Rock gendarme where the shortcut leaves the ridge | about 7,700 m | EW-HIGHRISK | "the shortcut from a rock gendarme at around 7,700m toward the main summit of Shisha Pangma ... 'is an absolute NO-GO for the next many days.'" | new feature altitude |
| Many ascents stop at the central summit | yes, count unknown | 8K-SHISHA | "Nowadays there are difficulties to know all ascents of the Central-Peak. The table shows all ascents known today, but there must be several more." | confirms |
| Traverse line used to reach the main summit (Ochoa de Olza variation, 2006; used 2010, 4 Oct 2024, 9 Oct 2024) | leaves the ridge line shortly after C3, traverses under seracs to the East Ridge, gains the summit ridge at a small col metres from the top | EW-GUIDE | "turn left before the ridge, shortly after leaving Camp 3. You then traverse under a maze of seracs and find a way toward the East Ridge (there are several possible variations). The East Ridge ends close to the main summit." and "We got to the summit ridge at the same small col that climbers reach from the South Face, just metres away from the peak's highest point." | corrects the finish-variant flag: the traverse is the line most recent main-summit ascents used, not a minor alternative |
| Same, 2024 use | Ochoa variation | EW-RECORDS24 | "They followed the Inaki Ochoa de Olza variation to the summit, following the trail and the ropes fixed by the previous summiters, led by Imagine Nepal." | same |
| Same, described by a second climber | descends slightly from ridge, crosses the upper plateau, climbs to rocks near the summit | EW-LESSON | "that route goes down a bit from the ridge, crosses the flat upper plateau, and then goes up straight to some rocky sections near the summit, which are safer" | same |
| 8K route names for the traverses | "central traverse to E Ridge" 13 Oct 1980; "lowest traverse to E Ridge" 24 May 2002; "lower traverse to E Ridge" 3 Oct 2006 | 8K-ROUTES | "2 a 13. 10. 1980 central traverse to E Ridge 8027" / "2 b 24. 05. 2002 lowest traverse to E Ridge" / "2 c 03. 10. 2006 lower traverse to E Ridge 8027 3 OCHOA DE OLZA" | new |
| Couloir/ramp shortcut variant | direct line up a couloir/final ramp to the highest part of the ridge | EW-PUSH23 | "they may climb a variation route, up one of the couloirs leading to the highest sections of the summit ridge. This option is increasingly popular among expeditions on the normal route. Although harder than the first part of the ridge, it leads directly to the highest point." | new |
| Expert advice on the north-facing slope in autumn | avoid; use the ridge over the central summit | EW-LESSON | "You need to stick to the classic route that goes up the summit ridge, across the central summit, and on the knife-sharp snow crest to the main peak. 'You have to avoid the north-facing slope altogether,' he says. 'There is no safe route across it.'" | confirms |
| Ridge is not a safe default either | pockets of slab above C3; long, sharp, technical | EW-HIGHRISK | "there are many spots above Camp 3 where small pockets of dangerous snow could fail under the weight of climbers" and "the ridge is long, sharp and technical: 'Not very user-friendly for large guided groups and inexperienced climbers'" | new hazard detail |
| Ridge is hard to fix | yes | EW-HOST24 | "Climbers must then walk the long, knife-edge ridge (which is a problem to fix, especially with climbers coming and going)." | new |

### Camps and approach

| Field | Value found | Source | Exact quote | Effect |
|---|---|---|---|---|
| Chinese (road-head) base camp | 4,900 m | EW-GUIDE | "there is a Chinese Base Camp at 4,900m, which can be reached by road, then an Advanced Base Camp one day's hike (18km) away. This is the actual climbers' Base Camp." | fills gap |
| Chinese base camp | 5,000 m / 16,400 ft | ARN-SHISHA | "base camp (BC) 5000m, 16,400 feet: BC – ABC 9 miles, 6 hours start of trip, 4 hours end of trip" | fills gap; range 4,900-5,000 |
| Chinese base camp | about 5,000 m | WP-SHISHA | "vehicle travel possible to base camp at 5,000 m" | same |
| BC to ABC distance | 18 km / 17 km / 9 miles | EW-GUIDE; EW-PETROV; ARN-SHISHA | "one day's hike (18km) away"; "even the trek between the two base camps is 17 kilometers!"; "BC – ABC 9 miles" | new |
| Advanced (climbers') base camp | 5,760 m | EW-GUIDE | "Climbers' guide: The approach trek and Base Camp (5,760m)" | fills gap |
| Advanced base camp | 5,600 m | EW-HOST24; EW-HIGHRISK; ARN-SHISHA | "Advanced Base Camp (5,600m) at the foot of Shisha Pangma"; "remains in Advanced Base Camp at 5,600m"; "Advanced base camp (ABC) 5600m, 18,375 feet" | range 5,600-5,800 |
| Advanced base camp | 5,700 m | EW-PETROV | "(Advanced Base Camp was at 5700m)" | same |
| Advanced base camp | 5,800 m | EW-DONG23 | "Kristin Harila is already in Base Camp at 5,800m." | same |
| Depot / "Los Penitentes" at glacier foot | about 5,900 m (19,000 ft per Arnette) | EW-GUIDE | "an easy walk to what we called \"Los Penitentes\" at about 5,900m. It's filled with these hard snow formations at the foot of the glacier ... There, we left a depot with our crampons, ice gear, and expedition boots." | new feature |
| Depot camp | 19,000 ft | ARN-SHISHA | "an interim camp named Depot camp. It sat at the edge of the Glacier and on the sloping scree of a hillside ... It was at 19,000." | same |
| Camp 1 | 6,350 m | EW-GUIDE; EW-HIGHRISK | "Base Camp (5,760m) to Camp 1 (6,350m)"; "retreated to Camp 1 at 6,350m" | confirms 6350 |
| Camp 1 | 6,400 m | ARN-SHISHA; EW-DEAD | "C1 6400m, 21,000 feet"; "already at 6,400m (the altitude of Camp 1)" | widens to 6,350-6,400 |
| Camp 2 | 6,800 m | EW-GUIDE; EW-HIGHRISK | "Camp 1 (6,350m) to Camp 2 (6,800m)"; "in Camp 2 at around 6,800m" | confirms 6800 |
| Camp 2 | 6,900 m | EW-SWIFT23; EW-MISSING | "moved to Camp 2 at 6,900m yesterday"; "at 6,900m, close to Camp 2" | widens |
| Camp 2 | 6,700 m | EW-PETROV | "On May 3, we were at Camp 2 (6700m)." | widens to 6,700-6,900 |
| Camp 2 (outlier) | 7,100 m | ARN-SHISHA | "C2 7100m, 23,300 feet" but the same page says "Two nights at Camp 2, nearly 23,000 ... the camp we established was referred to as Camp 1.6 since it was few hundred feet of the normal Camp 2" | outlier; see conflicts |
| Camp 3, usual site | 7,300 m | EW-GUIDE; EW-PUSH23 | "Camp 2 (6,800m) to Camp 3 (7,300m)"; "unable to reach Camp 3's usual location at 7,300m because of very high winds" and "Shishapangma's normal route usually involves three camps, the last at around 7,300m." | confirms typical 7300 |
| Camp 3 | 7,400 m | EW-PETROV; WP-SHISHA | "the Sherpas delivered equipment to Camp 3 (7400m)"; "last seen at Camp 3 (~7,400 m)" | widens |
| Camp 3 | 7,500 m | ARN-SHISHA | "C3 7500m, 24,600 feet" | widens to 7,500 |
| Lower top camp ("Camp 2.5") used instead of C3 | about 7,000-7,150 m | EW-RECORDS24; EW-HIGHRISK; EW-PUSH23; EW-DONG23 | "left from what Uta Ibrahimi calls Camp 2.5 on her InReach texts, located at some 7,000m. The strategy was to skip a third camp to speed up the push"; "Our team is at our high camp, which is at just over 7,000m (23,000 ft)"; "moved up to 7,150m — their highest point so far"; "has stopped at Camp 3 at 7,100m" | corrects c3-altitude flag: low camp is a repeated practice (Apr 2023, 4 Oct 2024, 9 Oct 2024), not one team; min 7,000 |
| Rock band below C3 | about 250 m high, steep, snow ramp through it; some teams camp below it | EW-GUIDE | "Just before Camp 3, the terrain gets steep and the route surmounts a rocky band some 250m high ... Some teams set Camp 3 below that section, but I do not recommend it." and "a convenient snow ramp always leads up the rocky barrier" | new named feature; explains the 7,000-7,150 vs 7,300-7,500 split |
| "Camp 4" | mentioned once | EW-LESSON | "we estimate that there was about half a meter at Camp 4 and above" | unexplained; no other page uses a Camp 4 on this route |
| 1964 first-ascent camps | BC about 5,000 m; Camp 5 at 7,500 m | EW-HIST | "the expedition established a base camp north of the peak, at around 5,000m" and "on the way to Camp 5 at 7,500m" | context only |

### Section hazards

| Section | Finding | Source | Exact quote | Effect |
|---|---|---|---|---|
| ABC to C1 | penitentes and seracs on the glacier; crevasses; route wanded | EW-GUIDE | "you find your way through more penitentes and seracs. It is wise, says Pasaban, to use bamboo wands to mark the way." and "The only obstacles are some crevasses, which take time to go around." | new (section not in file) |
| ABC to C1 | penitente crossing 1.5 h first time, 45 min later; then about 20 degree snow slope | ARN-SHISHA | "It took about an hour and half for that first trip." / "crossed the penitentes together in a reasonable 45 minutes" / "a wide section of the mountain that was smooth on a 20 degree angle" | new |
| ABC to C1 / C1 | wind, ground blizzard, cold | ARN-SHISHA | "the winds were now creating ground blizzards" | new |
| C1 to C2 | crevasses, short fixed ropes across them, about 40 degrees | ARN-SHISHA | "The terrain was similar to our climb to Camp 1 but at a 40 degree angle. There were a few crevasses ... Fixed ropes were set across a small band of these" and "It was generally safe to Camp 2 but there were some big crevasses." | fills empty hazard list |
| C1 to C2 | climber-triggered avalanche, 5 Oct 2023, party fell 100 m, two buried, no serious injury | EW-LESSON | "The first big warning sign came on Oct. 5, when climbers heading to Camp 2 triggered a big avalanche. They fell 100m, but luckily no one was badly hurt." | fills empty hazard list (avalanche) |
| C1 to C2 | crevasse falls in the death record | 8K-FATAL; WP-DEATHS | "18. 09. 1994 N ridge to Central-Peak Fall in crevasse"; "24 April 2016 ... Fall in crevasse" (two deaths, section not stated) | supports crevasse hazard on the route; section not given |
| C2 to C3 | gentle until the 250 m rock band below C3; weather the main difficulty | EW-GUIDE | "Any hardship comes only from bad weather until nearly Camp 3." | fills empty hazard list |
| C2 to C3 | wind strong enough to stop a team below C3 | EW-PUSH23 | "unable to reach Camp 3's usual location at 7,300m because of very high winds" | wind hazard |
| C2 to C3 | fatal-scale fall during rescue: 150 m fall at 7,300 m on 7 Oct 2023 (survived, skull fracture) | EW-WHAT | "I had a 150m fall at 7,300m while rescuing" | fall hazard at the rock band |
| C3 tent loss | tent blown away at 7,400 m, spring 2018 | EW-PETROV | "Boyan's tent wasn't there any more; the strong wind gusts had carried it down the slopes." | wind |
| Above C3 | route unmarked, crevasses, hard ice, mixed | EW-PETROV | "The mountain there is really wild – there are no fixed ropes, no obvious route." and "The route was full of crevasses, icefalls, hard ice and mixed areas." | new |
| Above C3, traverse | crevasses under the seracs | EW-GUIDE | "That section requires some attention to avoid crevasses under the seracs, but it is otherwise not difficult" | new crevasse/serac hazard on the traverse |
| Above C3 | wind slab mechanism | EW-LESSON | "The gigantic slope above 7,300m on Shishapangma's north face is not steep enough to regularly avalanche naturally ... However, when disturbed by the added weight of a climber, or even through the vibrations of approaching climbers, the faceted snow can collapse and begin to slide" and "This is typical in autumn, especially when it is very cold, and there have been several similar accidents like these." | confirms avalanche note |
| Above C3 | wind slab from southerly wind transport | EW-RETURN | "its final slopes are avalanche-prone because of wind slabs formed by the relentless, southern winds" | confirms |
| Above C3 | concern band | EW-HIGHRISK | "I'm more than a bit concerned about the safety of the climbers when they go above Camp 3 and especially above 7,700m." | new altitude for the worst band |
| Above C3 | blue ice below the summit in Oct 2023 | EW-WHAT | "I looked up to the summit, some 350m above. It was blue ice, with no ropes, so difficult." | new |
| Whole route | wind | EW-GUIDE; EW-SWIFT23 | "Base Camp's location on the barren Tibetan plains means that it is often very windy."; "one of the typical aspects of Shishapangma: the relentless wind" | confirms wind |
| Whole route | no helicopter rescue in Tibet | EW-MISSING; EW-DEAD | "There is no helicopter rescue service for Shishapangma."; "There is no rescue helicopter service in Tibet. All rescue attempts must be done on the ground." | new, safety-relevant |

### Fixed rope

| Finding | Source | Exact quote | Effect |
|---|---|---|---|
| Often climbed almost without rope; 2010 team fixed only the cliff below C3 | EW-GUIDE | "Shishapangma has so few technical difficulties that it can often be done without ropes ... 'We only fixed some metres of rope on the cliff below Camp 3, in order to ease our descent in case conditions worsened ... On the summit ridge, we roped up in pairs and climbed together'" | fills fixedRope (partial, c2-to-c3) |
| 7 Oct 2023: no ropes fixed; clients short-roped | EW-LESSON | "There were about 50 climbers involved in the summit push and very few ropes. Teams had planned to fix some, but in the end, no one did ... When the terrain steepened, they progressed short-roped." | fixedRope not dependable |
| Oct 2024: ropes fixed on the Ochoa variation by the first team | EW-RECORDS24 | "following the trail and the ropes fixed by the previous summiters, led by Imagine Nepal" | fixedRope varies by season |
| 2007: short fixed ropes over crevasses C1-C2 | ARN-SHISHA | "Fixed ropes were set across a small band of these" | same |

### Timings

| Field | Value found | Source | Exact quote | Effect |
|---|---|---|---|---|
| BC to ABC | 6 h in, 4 h out | ARN-SHISHA | "BC – ABC 9 miles, 6 hours start of trip, 4 hours end of trip" | new |
| ABC to C1 | 8 h first time, 6 h thereafter, 3.7 miles | ARN-SHISHA | "ABC – C1 3.7 miles, 8 hours first time, 6 hours thereafter (one way)" | new |
| C1 to C2 hoursUp | 4-5 h (schedule); 4-6 h (trip report) | ARN-SHISHA | "C1 – C2 .6 miles, 4-5 hours" and "After four to six hours we arrived at the next camp." | fills null |
| C2 to C3 hoursUp | 3-5 h | ARN-SHISHA | "C2 – C3 .6 miles, 3-5 hours" | fills null (schedule figure; the author did not climb this leg) |
| C3 to summit hoursUp | 7 h from C3 at 7,500 m | ARN-SHISHA | "C3 – Summit .6 miles, 7 hours" | fills null (schedule figure for a 7,500 m camp; not climbed by the author) |
| Summit day from a 7,000 m camp, up | about 14 h | EW-SUMMITS24 | "A group of at least 11 climbers summited Shisha Pangma at 4 pm Chinese time, some 14 hours after they launched their summit push from 7,000m." | fills summitDay |
| Summit-day start | 2 am to 4 am China time | EW-HIGHRISK | "We will start 2 am tomorrow" and "team leader Mingma G is setting off between 2 am and 4 am Chinese time (GMT+8)" | fills typicalStart (one team, one day) |
| Summit time / descent start | 4 pm summit, descending at 5 pm | EW-SUMMITS24 | "Tracee Metcalfe's tracker shows her descending from the summit at 5 pm Chinese time." | shows a late summit was accepted; no turnaround |
| Summit push from "Camp 2.5", spring 2023 | 22 h | EW-CONTRO23 | "the summit push took 22h from what she called Camp 2.5" | page does not say whether 22 h is up only or the round trip |
| 9 Oct 2024 summit day | high camp about 7,000 m to summit and back to ABC the same day for most | EW-RECORDS24 | "Nearly everyone who summited today made it back to Advanced Base Camp." | new |
| Non-stop BC push, 6-7 Oct 2023 | 28 h to 7,600 m with one break at C1 | EW-MISSING | "After 28 hours with only a break in Camp 1, most climbers retreated from 7,600m" | accident-pattern context |
| C1 can be skipped | yes once acclimatised | EW-GUIDE | "Once acclimatized, teams can just skip Camp 1 on their final rotations and go all the way to Camp 2, some 500m higher." | new |
| Expedition length | six weeks (2007); 9 Apr-19 May (2024 plan); "around 60 days" was the older norm for an 8000er | ARN-SHISHA; EW-UNC0327 | "The six week expedition was my fifth climb on an 8000m mountain."; "Climbalaya's expedition to Shisha Pangma runs between April 9 and May 19." | new |
| Turnaround time | none found on any page | - | - | still unverified |

### Season and summit dates

| Field | Value found | Source | Exact quote | Effect |
|---|---|---|---|---|
| Seasons used | spring (April-May) and autumn (September-October) | EW-RETURN | "generally speaking, Shisha Pangma is much safer to climb in April-May than it is in September/October. The very cold temperatures of late autumn and the almost complete lack of sunshine on the slope preserve this particular avalanche danger in the snowpack, sometimes for weeks or months." | corrects season.main: not autumn only; spring is the safer season for slab |
| Spring vs autumn | spring icier but safer | EW-HIGHRISK | "Dujmovits believes that Shishapangma's normal route should not be attempted in autumn after a heavy snowfall. The route is icier but safer in spring." | same |
| Recent summit dates, spring | 26 Apr 2023 | EW-DONG23 | (dated 26 Apr 2023) "the three other women who stood on the summit of Shishapangma today" | summitWindow evidence |
| Recent summit dates, autumn | 4 Oct 2024 and 9 Oct 2024 | EW-SUMMITS24; EW-RECORDS24 | (dated 4 Oct 2024) "summited Shisha Pangma at 4 pm Chinese time"; (dated 9 Oct 2024) "reported 100% summit success today" | summitWindow evidence |
| Historic main-summit dates | 2 May 1964; 13 Oct 1980; 28 May 1981; 18-19 Sep 1987; 24 May 2002; 3 Oct 2006; 7 May 2005; 1 May 2014 | 8K-ROUTES; 8K-ASC | route table rows quoted above; "GHEICHISAZ Azim IRN 01. 05. 2014 NE Face - Lower to Central traverse - E Ridge" | spring dates late April-late May; autumn dates mid September-mid October |
| 2007 autumn: no main summits | none | ARN-SHISHA | "Fall of 2007 was another season that few climbers (two to be exact) stood on the Central Summit and none on the Main (true) summit." | context |
| 2018 spring: no main summits | none | EW-PETROV | "None succeeded on the main peak (8027m) because of the high avalanche risk and the bad overall conditions." | context |
| Winter | first calendar-winter ascent 14 Jan 2005 (south face) | EW-WINTER; 8K-ROUTES | "Morawski and Moro stood on the summit some weeks later, on Jan. 14"; "15. 01. 2005 First winter ascent" | one-day conflict between the two pages (14 vs 15 Jan) |

### Oxygen

| Finding | Source | Exact quote | Effect |
|---|---|---|---|
| CTMA rule from autumn 2024: oxygen mandatory above 7,000 m, no solo climbers | EW-OPENS24 | "no solo climbers and supplementary oxygen is mandatory from 7,000m" | fills oxygen.typicalUse |
| Wording of the rule | EW-CTMA | "The document is clear: 'Oxygen must be used throughout the journey above 7,000m.'" | same |
| Rule not enforced in Oct 2024 | EW-RECORDS24 | "Two of the climbers proceeded without supplementary oxygen ... It does seem odd that everyone has ignored the rules against no-O2 climbing established by the China-Tibet Mountaineering Association at the beginning of the season." | same |
| Historically climbed without oxygen | EW-GUIDE | "'In my time, no one [used O2 on Shishapangma],' she said." | same |
| Commercial practice 2023 | EW-CONTRO23 | "Sherpa guides fixed ropes and used supplementary O2." | same |
| Unusually low use in Oct 2023 | EW-WHAT | "both ... were on oxygen when they arrived at Camp 1. It's very unusual to use oxygen this low, especially on lesser 8,000'ers like 8,027m Shishapangma." | context |
| Permit resume rule | EW-CTMA | "Previous ascents can be no more than 1,000m lower than the peak they want to attempt." | new access rule |

### October 2023 avalanches (no names)

| Field | Value found | Source | Exact quote | Effect |
|---|---|---|---|---|
| Date | Saturday 7 October 2023 | EW-CLOSES; EW-LESSON | "the events of Saturday, Oct. 7 on Shishapangma"; "On Oct. 7, about 50 commercial climbers and their guides hurried up Shishapangma." | confirms |
| Number | two separate avalanches; four dead (two clients, two Sherpa guides); several injured | EW-RETURN | "The pair died in two separate avalanches near the summit, along with their sherpa guides" and "Other Nepalese were injured in the accidents" | confirms four |
| Altitude | about 7,800 m ("above 7,800m") | EW-DEAD | "All the victims were caught in a series of avalanches that struck this morning at 7,800m while they were on their way to the summit." and "at least two avalanches hit the climbing route when two American women climbers along with their guides reached above 7,800m." | resolves event-altitude-conflict to "about 7,800 m and above"; see conflicts |
| Place | upper north-side slope above C3, on the direct/shortcut lines towards the main summit, not on the ridge | EW-LESSON | "They went straight into the most avalanche-prone sections." and "took the direct route to the main summit" / "changed course and went across the slope, straight up, until the avalanche swallowed them" | new |
| Turn-back point of the rest | 7,600 m; some reached about 7,800 m | EW-LESSON; EW-WHAT | "Almost all the climbers turned back at 7,600m"; "took a photo of where, at 7,800m, they turned around" | new |
| Interval between the two | about 30 minutes (one witness), "less than an hour" | EW-WHAT; EW-OPENS24 | "that didn't happen two hours later, but just 30 minutes after the first one"; "Less than an hour after ... a second avalanche killed" | corrects the notes' 11 am / 1 pm two-hour gap |
| Time of day | morning; no clock times on any fetched page | EW-DEAD | "struck this morning" | the "about 11 am" and "about 1 pm" in routes_nepal_tibet.md were not found |
| "80 m below the summit" | not found on any fetched page | - | nearest statement: EW-WHAT "the summit, some 350m above" from a climber near 7,700 m | unverified; do not use |
| People on the mountain | about 50 | EW-RETURN | "Overall, around 50 climbers were on the mountain on Oct. 7." | confirms |
| Preceding weather | snowfall 4-5 Oct (about 0.5 m high up), then extreme cold and wind; avalanche on 5 Oct below C2; large avalanche the day before | EW-LESSON | "There was snow falling at altitude from Oct. 4 to Oct. 5 ... we estimate that there was about half a meter at Camp 4 and above. On the morning of Oct. 7, it was extremely cold and windy on the upper slopes" and "there had been a large avalanche the previous day" | accident-pattern detail |
| Human factors | record race between two clients on different teams; no ropes fixed; different radio frequencies; leaders behind; no single leader; push straight from arrival at BC | EW-WHAT; EW-LESSON | "the teams used different radio frequencies"; "There was no leader up there"; "reached Shishapangma Base Camp on Oct. 6 and started right away" | accident-pattern detail |
| Aftermath | mountain closed for the rest of the season | EW-CLOSES | "the Chinese authorities have halted all activity on the mountain 'due to unsafe snow conditions.' Climbers say that China has decided to close the mountain for the season." | confirms |
| Similar conditions in Oct 2024 | 1-2 m of new snow before the first summit push | EW-HIGHRISK | "From the middle of last week until Sunday, one to two meters of new snow fell on Shisha Pangma" | pattern repeats |

### Known accident pattern (historic)

| Finding | Source | Exact quote |
|---|---|---|
| Avalanche is the largest single cause in the 8K table to end 2009: 8 avalanche + 4 "disappearance (probably avalanche)" of 24 *computed from the table* | 8K-FATAL | rows 2, 4-7, 8-9, 12, 14-15, 18-19, e.g. "22. 05. 1991 N ridge to Central-Peak Disappearance (probably avalanche)" (four on one day), "20. 09. 1991 Chinese traverse Avalanche" (two), "05. 10. 1996 Chinese traverse Avalanche" (two), "05. 10. 1999 SW Face right hand couloir Avalanche" (two) |
| Other causes in that table *computed*: fall 4 (one "Fell from SC summit"), crevasse fall 1, disappearance 3, altitude illness/illness/exposure 4 | 8K-FATAL | "Altitude Edema", "Exposure", "Fall", "Fall in crevasse", "Illness", "AMS", "Disappearance" |
| Deaths on descent to 2008 | 8K-ALL | "SHISHA PANGMA 274 3 1,09 23 8,39" (3 fatalities on descent) |
| Multi-death avalanche dates cluster in late September-early October and on the north slope | 8K-FATAL; EW-LESSON; WP-DEATHS | 4 Oct 1989, 20 Sep 1991, 5 Oct 1996, 5 Oct 1999 (south), plus "24 September 2014 ... Avalanche" (two) and "30 September 2016 ... Avalanche" and 7 Oct 2023 (four) |
| 2014 avalanche on the normal route | EW-LESSON | "In 2014, he explained, Sebastian Haag and Andrea Zambaldi died in an avalanche on the normal route." |
| Solo disappearance above C3, 3 May 2018 | EW-PETROV; WP-SHISHA | "Boyan was climbing solo, with no rope or belay." / "disappeared after having been last seen at Camp 3 (~7,400 m)" |
| Underestimation as a cause of failure | EW-GUIDE | "The main reason for the failures was that we underestimated the peak. Since it was lower and theoretically easy, we always went there with little time, poorly acclimatized" |

### Totals of ascents and deaths (with source date)

| Field | Value | Source and its date | Exact quote | Effect |
|---|---|---|---|---|
| Main-summit ascents / deaths | 274 ascents, 23 deaths, 8.39 % deaths per ascent, 3 deaths on descent | 8K-ALL, file date 19 Jun 2008 | "SHISHA PANGMA 274 3 1,09 23 8,39" with columns "TOTAL ASCENTS / FATALITIES ON DESCENT / Asc./desc. fatal. Rate / TOTAL DEATHS / Asc./total fatal. Ratio" | fills gap ("no reliable figures found" in statistics_and_safety_practice.md) |
| Main-summit ascents | 285 | 8K-ROUTES, page says "Statistics to 31.12.2009!" | total line "285" under the main-summit routes | fills gap |
| Central-peak-only ascents | 751 route-end ascents plus 46 who traversed on to main = 797 | 8K-ROUTES | "751 / plus traverses to Main 46 / 797" | shows central-summit stops outnumber main-summit ascents about 2.6 to 1 to 2009 *computed 751/285* |
| West-peak-only | 3 (5 with traverses) | 8K-ROUTES | "3 / plus traverses to Central and Main 2 / 5" | context |
| Deaths | 24 | 8K-FATAL, file date 29 Dec 2009 | numbered rows 1-24, last "24 PIANTONI ... 15. 10. 2009" | fills gap |
| Ascents / deaths | 302 ascents, 25 deaths, 8.3 % | WP-8000 table "From 1950 to March 2012", attributed there to Jurgalski | "Shishapangma / 302 25 8.3%" | second-hand; no climber death rate (not in HDB) |
| Deaths | 36 | WP-DEATHS, "As of November 2025" | "As of November 2025, Shishapangma has 36 deaths." | latest total found; primary source not reachable (HDB has no Shishapangma data) |
| Central-peak list completeness | not maintained after 2013 | 8K-CENTRAL | "No additions done after 2013, also many missing Sherpa identities and other nationalities before. It's just a subsidiary peak, that's why!" | caveat |
| Current total of main-summit ascents | not found | - | - | still unverified |

### Permit closures by season

| Season | Status | Source | Exact quote |
|---|---|---|---|
| 2020-2022 | closed to foreigners | EW-GUIDE | "Closed to foreigners since 2019" (written Dec 2022) |
| Autumn 2019 | closed; one special permit | EW-NOSPRING25 | "a special Shisha Pangma permit that he obtained in the autumn of 2019" |
| Spring 2023 | one international team only | EW-PUSH23 | "The team is the only international expedition to climb in Tibet since 2019 and is the only one with a permit for this spring." |
| Autumn 2023 | open; closed after 7 Oct | EW-MISSION | "The first permits were finally granted in the fall of 2023 for Cho Oyu and Shisha Pangma, but ... prompted the CTMA to swiftly close the peak, not just for the rest of that season but for the spring of 2024 too." |
| Spring 2024 | closed (one body-recovery permit) | EW-NOGO24; EW-BODIES | "Shisha Pangma will not open to climbers this spring"; "China had closed Shisha Pangma to all other foreign groups this spring." |
| Autumn 2024 | open under strict rules; four Nepalese companies | EW-OPENS24; EW-MISSION | "Shisha Pangma is open for foreign expeditions this fall"; "Only four Nepalese companies received a limited number of permits in fall, under a strict set of rules." |
| Spring 2025 | closed | EW-NOSPRING25 | "The China Tibet Mountaineering Association has decided to keep Shisha Pangma and Cho Oyu closed to foreign expeditions until the fall." |
| Autumn 2025 | closed; the single special-permit expedition was cancelled | EW-VISAS25 | "the only Shisha Pangma expedition this season will not take place, and the mountain will remain closed to foreign expeditions. That was the China-Tibet Mountaineering Association's original plan" |
| Spring 2026 | closed | EW-NO2026 | "Cho Oyu and Shisha Pangma will also be closed while local authorities finish their investigation." |
| Autumn 2026 | closed | EW-CLOSED26 | "both Cho Oyu and Shisha Pangma will remain closed for the fall 2026 season" |
| Stated reason 2026 | fireworks display near Shigatse, September 2025, and a follow-on corruption investigation | EW-CLOSED26 | "a controversial fireworks display. The display near Shigatse ... in September 2025 triggered a major backlash" |
| Permit fee | US$9,300 per climber, US$4,000 Nepalese staff | EW-CLOSED26 | "Cho Oyu and Shishapangma are $9,300 each, and $4,000 for Nepalese staff, Climbalaya confirmed." |
| Commercial price | US$25,000-35,000 | EW-UNC0327 | "a commercial climb costs $25,000 to $35,000" |

## Conflicts between sources

1. **Summit coordinates.** 8000ers.com gives 28 deg 21' 09" N, 85 deg 46' 45" E (28.3525, 85.7792). Wikipedia gives 28 deg 21' 08" N, 85 deg 46' 47" E (28.3522, 85.7797), cited to Peakware. They are about 60 m apart. The stored pair (28.3525, 85.7797) takes the latitude of one and the longitude of the other. Neither page says which of the summit points on the crest it marks, and peaks.json already records that the DEM cannot separate two high points. I propose the single-source 8000ers pair; positionVerified should stay false until checked against terrain.
2. **Central summit height.** 8,008 m (8000ers.com, EW guide, EW Apr 2023, EW Sep 2024 "secondary summit of 8,008m", Wikipedia) versus 8,013 m (EW history, Sep 2024) versus 8,012 m (Arnette 2007, EW 2018). 8,008 m is the chronicler's figure and the majority; use it and record the others.
3. **Prominence.** 8000ers.com table prints 2897; EW history says "2,899m, according to 8,000ers.com". Use 2,897.
4. **Advanced base camp altitude.** 5,600 m (Arnette, EW 2024 twice), 5,700 m (2018 account), 5,760 m (EW guide), 5,800 m (EW Apr 2023, called "Base Camp"). Store 5,600-5,800.
5. **Chinese base camp altitude.** 4,900 m (EW guide) versus 5,000 m (Arnette, Wikipedia; Arnette's prose also says 16,500 ft).
6. **Camp 2 altitude.** 6,700 / 6,800 / 6,900 m in EW reports; Arnette's table says 7,100 m but his own text puts his camp at "nearly 23,000" ft (about 7,000 m) and calls it "Camp 1.6". The 7,100 m figure looks like the lower top camp that other teams call Camp 2.5 or a low Camp 3. Not used for the C2 range.
7. **Camp 3 altitude and numbering.** 7,300 m "usual" (EW), 7,400 m (2018), 7,500 m (Arnette), and a lower top camp at 7,000-7,150 m that EW itself calls both "Camp 2.5" and "Camp 3 at 7,100m". One EW piece mentions a "Camp 4".
8. **Altitude and timing of the 7 Oct 2023 avalanches.** Fetched pages agree on "7,800m" / "above 7,800m" and "near the summit"; the gap between slides is "30 minutes" (one witness) or "less than an hour", and the same witness explicitly rejects "two hours". The research notes' "about 11 am at about 7,800 m and about 1 pm about 80 m below the summit" and the "7,600-8,000 m" band in statistics_and_safety_practice.md were not found on any fetched page; 7,600 m is where most climbers turned round, not where the slides hit.
9. **Which finish is safer.** One 14x8000er guide says avoid the north-facing slope altogether and take the ridge over the central summit in autumn; the 2024 first-summit leader said the traverse variation was "very safe" that October, and a 2023 witness thought the Ochoa line might have been safer than the lines taken. The traverse has been the line of every reported main-summit commercial ascent in 2023-2024.
10. **First winter ascent date.** 14 Jan 2005 (EW, Wikipedia) versus 15 Jan 2005 (8000ers routes table).
11. **Death totals** are from different dates and compilers and do not reconcile exactly: 23 (8K, Jun 2008), 24 (8K, Dec 2009), 25 (WP table, Mar 2012), 36 (WP list, Nov 2025). 24 to end 2009 plus the WP-listed later deaths (2013 one, 2014 two, 2016 three, 2018 one, 2023 four = 11) gives 35 *computed*, one short of 36.
12. **A date slip in one EW piece.** EW-MINGMA24 gives "Nov. 9, 2023, just days before" the 2023 attempt, which cannot be right for an October climb; ignored.

## Still unverified, and why

- **Turnaround time**: no page states a turnaround practice for this route. The one timed commercial summit day read (4 Oct 2024) reached the top at 4 pm after about 14 h and started down at 5 pm.
- **Round-trip summit-day hours**: only ascent time (14 h from 7,000 m) and an ambiguous "22h" push are sourced; no descent time from summit to top camp.
- **hoursDown for every section**: none found.
- **C2-C3 and C3-summit times** rest on one operator schedule from 2007 that its author did not climb; C3-summit 7 h is from a 7,500 m camp.
- **Waypoint lat/lon for all camps, ABC, depot and the central summit**: no fetched page gives coordinates for any of them.
- **Which crest point the published summit coordinates mark** (two sources about 60 m apart; DEM ambiguous).
- **Clock times of the two 7 Oct 2023 avalanches and "80 m below the summit"**: not on any fetched page.
- **Current totals of main-summit ascents** (latest read figure is 302 to March 2012, second-hand) and a primary source for the 36-death total; HDB does not cover the peak and 8000ers.com tables stop at 2009 (deaths) / 2014 (ascent list).
- **Length of fixed rope in a normal commercial season**: only "some metres" below C3 (2010), none (Oct 2023), and "ropes fixed" on the variation (Oct 2024).
- **Oxygen flow rates and bottle counts**: not found.
- **Weather-window dates**: only individual summit dates; no page states a typical window.
- **American Alpine Journal accounts** (1964 first ascent, 2014 avalanche, "The 8000-er Mess" on the two-hour ridge): host unreachable in this session, so the "almost two hours" central-to-main time is second-hand via Wikipedia.
- **2027 access**: nothing found for Shishapangma; EW-CLOSED26 only reports hope that Everest north reopens in spring 2027.
