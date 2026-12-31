# Shishapangma (north side: NW face / north ridge, Tibet) - verification notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The pages were checked on 2026-12-29, as this file already recorded. Quotations from Wikipedia and other open sources stay.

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

| Field | Value found | Source | Exact quote (open sources); in our words for the five sites | Effect on current data |
|---|---|---|---|---|
| Main summit elevation | 8,027 m | 8K-GEN | in our words, as in the value given; checked against the page on 2026-12-29 | confirms 8027 |
| Main summit elevation | 8,027 m | 8K-SHISHA | 14th in the order of height; the older name Gosainthan is given too; checked against the page on 2026-12-29 | confirms |
| Main summit elevation | 8,027 m | EW-GUIDE | from a heading that has Camp 3 at 7,300 m; checked against the page on 2026-12-29 | confirms |
| Basis of the height | Austrian Alpine Club map | 8K-GEN | from the Austrian Alpine Club map, revised after Chinese maps; checked against the page on 2026-12-29 | new context |
| Summit latitude | 28 deg 21' 09" N = 28.3525 *computed* | 8K-GEN | in our words, as in the value given; checked against the page on 2026-12-29 | confirms stored lat 28.3525 |
| Summit longitude | 85 deg 46' 45" E = 85.7792 *computed* | 8K-GEN | in our words, as in the value given; checked against the page on 2026-12-29 | differs from stored 85.7797 by 0.0005 deg (about 50 m) |
| Summit coordinates (second source) | 28 deg 21' 08" N, 85 deg 46' 47" E = 28.3522, 85.7797 *computed* | WP-SHISHA | "coordinates = {{coord\|28\|21\|08\|N\|85\|46\|47\|E\|type:mountain_scale:100000..." (cited there to Peakware) | stored lon 85.7797 equals this; stored lat does not (28.3525 is the 8K value). The stored pair is a mix of the two sources |
| Range | Jugal Himal | 8K-GEN | in our words, as in the value given; checked against the page on 2026-12-29 | confirms |
| Range | Jugal Himal | EW-HIST | the highest peak of the Jugal Himal, often counted with the Langtang Himal; checked against the page on 2026-12-29 | confirms |
| Country | China (Tibet) only | EW-HIST | no other 8,000 m peak lies wholly in China; checked against the page on 2026-12-29 | confirms |
| Prominence | 2,897 m | 8K-GEN | Jugal Himal; prominence 2897 m; checked against the page on 2026-12-29 | new (EW-HIST prints 2,899 m "according to 8,000ers.com": mismatch with the 8K page itself) |
| Distance to Nepal border | 5 km | WP-SHISHA | "located in south-central Tibet, five kilometres from the border with Nepal" | new context |

### Central summit, ridge, finish variants

| Field | Value found | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|---|
| Central summit height | 8,008 m | 8K-SHISHA | listed as a subsidiary 8,000 m peak; checked against the page on 2026-12-29 | fills the omitted-feature flag (height now sourced) |
| Central summit height | 8,008 m | EW-GUIDE | many expeditions end there because the ridge beyond is long, sharp and often unstable; checked against the page on 2026-12-29 | same |
| Central summit height (other values) | 8,013 m | EW-HIST | 250 m of sharp ridge lie between the two; checked against the page on 2026-12-29 | conflict, see below |
| Central summit height (other values) | 8,012 m | ARN-SHISHA | 26,286 ft against 26,335 ft for the true top; checked against the page on 2026-12-29 | conflict |
| Central summit height (other values) | 8,012 m | EW-PETROV | nobody was on the main summit that season, for avalanche danger and bad conditions; checked against the page on 2026-12-29 | conflict |
| West peak | 7,966 m | 8K-ROUTES | in our words, as in the value given; checked against the page on 2026-12-29 | new |
| Ridge central to main: length | 250 m knife edge | EW-HIST | in our words, as in the value given; checked against the page on 2026-12-29 | new (length) |
| Ridge central to main: time | almost two hours | WP-SHISHA | "the central peak at 8,008 m, which is still almost two hours of dangerous ridge-climbing from the 19 m-higher true summit at 8,027 m" (cited there to AAJ 2021 "The 8000-er Mess", not read) | new, second-hand |
| Three summit points; true summit farthest | yes | EW-GUIDE | in our words, as in the value given; checked against the page on 2026-12-29 | confirms hazard note |
| Foresummit before the central summit | marked by a pointy rock | EW-GUIDE | a pointed rock marks the first foresummit; the going is fair up to the central summit; checked against the page on 2026-12-29 | new feature |
| Rock gendarme where the shortcut leaves the ridge | about 7,700 m | EW-HIGHRISK | the shortcut starts at about 7,700 m; the climber rules it out for many days; checked against the page on 2026-12-29 | new feature altitude |
| Many ascents stop at the central summit | yes, count unknown | 8K-SHISHA | several ascents of it are probably missing from the table; checked against the page on 2026-12-29 | confirms |
| Traverse line used to reach the main summit (Ochoa de Olza variation, 2006; used 2010, 4 Oct 2024, 9 Oct 2024) | leaves the ridge line shortly after C3, traverses under seracs to the East Ridge, gains the summit ridge at a small col metres from the top | EW-GUIDE | in our words, as in the value given; checked against the page on 2026-12-29 | corrects the finish-variant flag: the traverse is the line most recent main-summit ascents used, not a minor alternative |
| Same, 2024 use | Ochoa variation | EW-RECORDS24 | they used the track and rope of a team that had been up before; checked against the page on 2026-12-29 | same |
| Same, described by a second climber | descends slightly from ridge, crosses the upper plateau, climbs to rocks near the summit | EW-LESSON | a little down from the ridge, over the flat upper plateau and up to rocks near the top, which are safer; checked against the page on 2026-12-29 | same |
| 8K route names for the traverses | central traverse to E Ridge 13 Oct 1980; lowest traverse to E Ridge 24 May 2002; lower traverse to E Ridge 3 Oct 2006 | 8K-ROUTES | 13 October 1980, a central traverse; 24 May 2002, the lowest; 3 October 2006, a lower one with three ascents counted; checked against the page on 2026-12-29 | new |
| Couloir/ramp shortcut variant | direct line up a couloir/final ramp to the highest part of the ridge | EW-PUSH23 | more difficult than the start of the ridge, but it ends at the highest point; more and more teams use it; checked against the page on 2026-12-29 | new |
| Expert advice on the north-facing slope in autumn | avoid; use the ridge over the central summit | EW-LESSON | along the ridge, over the central summit and the sharp snow crest; by this climber no line across the north-facing slope is safe; checked against the page on 2026-12-29 | confirms |
| Ridge is not a safe default either | pockets of slab above C3; long, sharp, technical | EW-HIGHRISK | small pockets of dangerous snow can break under climbers in many places above Camp 3; the ridge is long, sharp and technical, hard for big guided groups and beginners; checked against the page on 2026-12-29 | new hazard detail |
| Ridge is hard to fix | yes | EW-HOST24 | people going both ways make it a problem to rope; checked against the page on 2026-12-29 | new |

### Camps and approach

| Field | Value found | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|---|
| Chinese (road-head) base camp | 4,900 m | EW-GUIDE | 4,900 m, by road; the real base camp is a day's walk of 18 km further; checked against the page on 2026-12-29 | fills gap |
| Chinese base camp | 5,000 m / 16,400 ft | ARN-SHISHA | 16,400 ft; 9 miles, 6 hours at the start of the trip and 4 at its end; checked against the page on 2026-12-29 | fills gap; range 4,900-5,000 |
| Chinese base camp | about 5,000 m | WP-SHISHA | "vehicle travel possible to base camp at 5,000 m" | same |
| BC to ABC distance | 18 km / 17 km / 9 miles | EW-GUIDE; EW-PETROV; ARN-SHISHA | 18 km, 17 km and 9 miles in the three sources; checked against the page on 2026-12-29 | new |
| Advanced (climbers') base camp | 5,760 m | EW-GUIDE | in our words, as in the value given; checked against the page on 2026-12-29 | fills gap |
| Advanced base camp | 5,600 m | EW-HOST24; EW-HIGHRISK; ARN-SHISHA | in our words, as in the value given; checked against the page on 2026-12-29 | range 5,600-5,800 |
| Advanced base camp | 5,700 m | EW-PETROV | in our words, as in the value given; checked against the page on 2026-12-29 | same |
| Advanced base camp | 5,800 m | EW-DONG23 | in our words, as in the value given; checked against the page on 2026-12-29 | same |
| Depot / "Los Penitentes" at glacier foot | about 5,900 m (19,000 ft per Arnette) | EW-GUIDE | about 5,900 m, among spikes of hard snow at the glacier's foot; crampons, ice gear and boots were left there; checked against the page on 2026-12-29 | new feature |
| Depot camp | 19,000 ft | ARN-SHISHA | 19,000 ft, on scree at the glacier's edge; checked against the page on 2026-12-29 | same |
| Camp 1 | 6,350 m | EW-GUIDE; EW-HIGHRISK | base camp at 5,760 m in the same heading; checked against the page on 2026-12-29 | confirms 6350 |
| Camp 1 | 6,400 m | ARN-SHISHA; EW-DEAD | in our words, as in the value given; checked against the page on 2026-12-29 | widens to 6,350-6,400 |
| Camp 2 | 6,800 m | EW-GUIDE; EW-HIGHRISK | 6,800 m in both; checked against the page on 2026-12-29 | confirms 6800 |
| Camp 2 | 6,900 m | EW-SWIFT23; EW-MISSING | in our words, as in the value given; checked against the page on 2026-12-29 | widens |
| Camp 2 | 6,700 m | EW-PETROV | 3 May; checked against the page on 2026-12-29 | widens to 6,700-6,900 |
| Camp 2 (outlier) | 7,100 m | ARN-SHISHA | 23,300 ft in the list; the text has nearly 23,000 ft and a camp some hundred feet below the usual one; checked against the page on 2026-12-29 | outlier; see conflicts |
| Camp 3, usual site | 7,300 m | EW-GUIDE; EW-PUSH23 | very strong wind kept one team away from it; it is the last of three camps; checked against the page on 2026-12-29 | confirms typical 7300 |
| Camp 3 | 7,400 m | EW-PETROV; WP-SHISHA | EW-PETROV: gear was brought to 7,400 m; WP: "last seen at Camp 3 (~7,400 m)"; checked against the page on 2026-12-29 | widens |
| Camp 3 | 7,500 m | ARN-SHISHA | in our words, as in the value given; checked against the page on 2026-12-29 | widens to 7,500 |
| Lower top camp ("Camp 2.5") used instead of C3 | about 7,000-7,150 m | EW-RECORDS24; EW-HIGHRISK; EW-PUSH23; EW-DONG23 | about 7,000 m, a little over 7,000 m, 7,150 m and 7,100 m in the four reports; the aim was to do without a third camp; checked against the page on 2026-12-29 | corrects c3-altitude flag: low camp is a repeated practice (Apr 2023, 4 Oct 2024, 9 Oct 2024), not one team; min 7,000 |
| Rock band below C3 | about 250 m high, steep, snow ramp through it; some teams camp below it | EW-GUIDE | 250 m of steep rock with a snow ramp that always leads through it; the climber advises against a camp below it; checked against the page on 2026-12-29 | new named feature; explains the 7,000-7,150 vs 7,300-7,500 split |
| "Camp 4" | mentioned once | EW-LESSON | about half a metre of new snow there, by estimate; checked against the page on 2026-12-29 | unexplained; no other page uses a Camp 4 on this route |
| 1964 first-ascent camps | BC about 5,000 m; Camp 5 at 7,500 m | EW-HIST | base camp north of the peak at about 5,000 m; Camp 5 at 7,500 m; checked against the page on 2026-12-29 | context only |

### Section hazards

| Section | Finding | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|---|
| ABC to C1 | penitentes and seracs on the glacier; crevasses; route wanded | EW-GUIDE | spikes of snow, seracs and crevasses that take time; wands are advised; checked against the page on 2026-12-29 | new (section not in file) |
| ABC to C1 | penitente crossing 1.5 h first time, 45 min later; then about 20 degree snow slope | ARN-SHISHA | an hour and a half the first time, 45 minutes later; a wide, smooth slope of 20 degrees; checked against the page on 2026-12-29 | new |
| ABC to C1 / C1 | wind, ground blizzard, cold | ARN-SHISHA | in our words, as in the value given; checked against the page on 2026-12-29 | new |
| C1 to C2 | crevasses, short fixed ropes across them, about 40 degrees | ARN-SHISHA | 40 degrees, some big crevasses, rope over one group of them, otherwise mostly safe; checked against the page on 2026-12-29 | fills empty hazard list |
| C1 to C2 | climber-triggered avalanche, 5 Oct 2023, party fell 100 m, two buried, no serious injury | EW-LESSON | 5 October; the climbers fell 100 m and nobody was badly hurt; checked against the page on 2026-12-29 | fills empty hazard list (avalanche) |
| C1 to C2 | crevasse falls in the death record | 8K-FATAL; WP-DEATHS | 8K-FATAL: 18 September 1994, a crevasse fall on the north ridge to the Central Peak; "24 April 2016 ... Fall in crevasse" (two deaths, section not stated); checked against the page on 2026-12-29 | supports crevasse hazard on the route; section not given |
| C2 to C3 | gentle until the 250 m rock band below C3; weather the main difficulty | EW-GUIDE | bad weather is the only difficulty until close to Camp 3; checked against the page on 2026-12-29 | fills empty hazard list |
| C2 to C3 | wind strong enough to stop a team below C3 | EW-PUSH23 | very strong wind; checked against the page on 2026-12-29 | wind hazard |
| C2 to C3 | fatal-scale fall during rescue: 150 m fall at 7,300 m on 7 Oct 2023 (survived, skull fracture) | EW-WHAT | in our words, as in the value given; checked against the page on 2026-12-29 | fall hazard at the rock band |
| C3 tent loss | tent blown away at 7,400 m, spring 2018 | EW-PETROV | gusts carried it down the slope; checked against the page on 2026-12-29 | wind |
| Above C3 | route unmarked, crevasses, hard ice, mixed | EW-PETROV | no fixed rope and no clear way; crevasses, icefalls, hard ice and mixed ground; checked against the page on 2026-12-29 | new |
| Above C3, traverse | crevasses under the seracs | EW-GUIDE | crevasses below the seracs need care; otherwise not hard; checked against the page on 2026-12-29 | new crevasse/serac hazard on the traverse |
| Above C3 | wind slab mechanism | EW-LESSON | the slope over 7,300 m does not slide often by itself, but loose grains below the surface can give way under a climber or from the tremor of one coming near; usual in autumn, above all in great cold, with several like accidents; checked against the page on 2026-12-29 | confirms avalanche note |
| Above C3 | wind slab from southerly wind transport | EW-RETURN | steady southern wind builds slabs there; checked against the page on 2026-12-29 | confirms |
| Above C3 | concern band | EW-HIGHRISK | the worry is greatest above 7,700 m; checked against the page on 2026-12-29 | new altitude for the worst band |
| Above C3 | blue ice below the summit in Oct 2023 | EW-WHAT | blue ice without rope, about 350 m below the top; checked against the page on 2026-12-29 | new |
| Whole route | wind | EW-GUIDE; EW-SWIFT23 | the base camp stands on open plains, and the wind hardly stops; checked against the page on 2026-12-29 | confirms wind |
| Whole route | no helicopter rescue in Tibet | EW-MISSING; EW-DEAD | rescue is possible on the ground only; checked against the page on 2026-12-29 | new, safety-relevant |

### Fixed rope

| Finding | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|
| Often climbed almost without rope; 2010 team fixed only the cliff below C3 | EW-GUIDE | a few metres of rope went on the cliff under Camp 3 for the way down; on the summit ridge they moved in roped pairs; checked against the page on 2026-12-29 | fills fixedRope (partial, c2-to-c3) |
| 7 Oct 2023: no ropes fixed; clients short-roped | EW-LESSON | about 50 climbers; teams had meant to put rope up; on steeper ground clients went on a short rope; checked against the page on 2026-12-29 | fixedRope not dependable |
| Oct 2024: ropes fixed on the Ochoa variation by the first team | EW-RECORDS24 | the rope was put up by the team that went first; checked against the page on 2026-12-29 | fixedRope varies by season |
| 2007: short fixed ropes over crevasses C1-C2 | ARN-SHISHA | a small group of crevasses was roped; checked against the page on 2026-12-29 | same |

### Timings

| Field | Value found | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|---|
| BC to ABC | 6 h in, 4 h out | ARN-SHISHA | 9 miles; checked against the page on 2026-12-29 | new |
| ABC to C1 | 8 h first time, 6 h thereafter, 3.7 miles | ARN-SHISHA | in our words, as in the value given; checked against the page on 2026-12-29 | new |
| C1 to C2 hoursUp | 4-5 h (schedule); 4-6 h (trip report) | ARN-SHISHA | 0.6 miles, 4 to 5 hours in the list and 4 to 6 in the text; checked against the page on 2026-12-29 | fills null |
| C2 to C3 hoursUp | 3-5 h | ARN-SHISHA | 0.6 miles; checked against the page on 2026-12-29 | fills null (schedule figure; the author did not climb this leg) |
| C3 to summit hoursUp | 7 h from C3 at 7,500 m | ARN-SHISHA | 0.6 miles; checked against the page on 2026-12-29 | fills null (schedule figure for a 7,500 m camp; not climbed by the author) |
| Summit day from a 7,000 m camp, up | about 14 h | EW-SUMMITS24 | at least 11 climbers, 4 pm Chinese time after some 14 hours; checked against the page on 2026-12-29 | fills summitDay |
| Summit-day start | 2 am to 4 am China time | EW-HIGHRISK | 2 am in one case, 2 to 4 am Chinese time in the other; checked against the page on 2026-12-29 | fills typicalStart (one team, one day) |
| Summit time / descent start | 4 pm summit, descending at 5 pm | EW-SUMMITS24 | in our words, as in the value given; checked against the page on 2026-12-29 | shows a late summit was accepted; no turnaround |
| Summit push from "Camp 2.5", spring 2023 | 22 h | EW-CONTRO23 | in our words, as in the value given; checked against the page on 2026-12-29 | page does not say whether 22 h is up only or the round trip |
| 9 Oct 2024 summit day | high camp about 7,000 m to summit and back to ABC the same day for most | EW-RECORDS24 | nearly all were back at advanced base camp that day; checked against the page on 2026-12-29 | new |
| Non-stop BC push, 6-7 Oct 2023 | 28 h to 7,600 m with one break at C1 | EW-MISSING | most turned back at 7,600 m after 28 hours with one stop, at Camp 1; checked against the page on 2026-12-29 | accident-pattern context |
| C1 can be skipped | yes once acclimatised | EW-GUIDE | Camp 2 is some 500 m higher; checked against the page on 2026-12-29 | new |
| Expedition length | six weeks (2007); 9 Apr-19 May (2024 plan); "around 60 days" was the older norm for an 8000er | ARN-SHISHA; EW-UNC0327 | in our words, as in the value given; checked against the page on 2026-12-29 | new |
| Turnaround time | none found on any page | - | - | still unverified |

### Season and summit dates

| Field | Value found | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|---|
| Seasons used | spring (April-May) and autumn (September-October) | EW-RETURN | cold and little sun keep the danger in the snow for weeks or months in late autumn; April and May are much safer; checked against the page on 2026-12-29 | corrects season.main: not autumn only; spring is the safer season for slab |
| Spring vs autumn | spring icier but safer | EW-HIGHRISK | one climber advises against it in autumn after heavy snow; spring is icier but safer; checked against the page on 2026-12-29 | same |
| Recent summit dates, spring | 26 Apr 2023 | EW-DONG23 | 26 April 2023; three more women were on top that day; checked against the page on 2026-12-29 | summitWindow evidence |
| Recent summit dates, autumn | 4 Oct 2024 and 9 Oct 2024 | EW-SUMMITS24; EW-RECORDS24 | 4 October 2024 at 4 pm Chinese time; 9 October 2024, a whole team; checked against the page on 2026-12-29 | summitWindow evidence |
| Historic main-summit dates | 2 May 1964; 13 Oct 1980; 28 May 1981; 18-19 Sep 1987; 24 May 2002; 3 Oct 2006; 7 May 2005; 1 May 2014 | 8K-ROUTES; 8K-ASC | the ascent list has 1 May 2014 by the traverse and the East Ridge; checked against the page on 2026-12-29 | spring dates late April-late May; autumn dates mid September-mid October |
| 2007 autumn: no main summits | none | ARN-SHISHA | two climbers were on the Central Summit; checked against the page on 2026-12-29 | context |
| 2018 spring: no main summits | none | EW-PETROV | avalanche danger and bad conditions are given as the reasons; checked against the page on 2026-12-29 | context |
| Winter | first calendar-winter ascent 14 Jan 2005 (south face) | EW-WINTER; 8K-ROUTES | 14 January 2005 by EW-WINTER, 15 January 2005 in 8K-ROUTES; checked against the page on 2026-12-29 | one-day conflict between the two pages (14 vs 15 Jan) |

### Oxygen

| Finding | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|
| CTMA rule from autumn 2024: oxygen mandatory above 7,000 m, no solo climbers | EW-OPENS24 | in our words, as in the value given; checked against the page on 2026-12-29 | fills oxygen.typicalUse |
| Wording of the rule | EW-CTMA | the rules ask for oxygen for the whole way above 7,000 m; checked against the page on 2026-12-29 | same |
| Rule not enforced in Oct 2024 | EW-RECORDS24 | two climbers went without; the page finds it odd that the rule was ignored by all; checked against the page on 2026-12-29 | same |
| Historically climbed without oxygen | EW-GUIDE | by a climber of earlier years nobody used it; checked against the page on 2026-12-29 | same |
| Commercial practice 2023 | EW-CONTRO23 | Sherpa guides used it while putting up rope; checked against the page on 2026-12-29 | same |
| Unusually low use in Oct 2023 | EW-WHAT | two climbers used it from Camp 1, which the page finds very unusual on one of the lower peaks; checked against the page on 2026-12-29 | context |
| Permit resume rule | EW-CTMA | earlier ascents may be at most 1,000 m lower than the peak applied for; checked against the page on 2026-12-29 | new access rule |

### October 2023 avalanches (no names)

| Field | Value found | Source | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|---|
| Date | Saturday 7 October 2023 | EW-CLOSES; EW-LESSON | Saturday 7 October 2023; about 50 climbers and guides were on the way up; checked against the page on 2026-12-29 | confirms |
| Number | two separate avalanches; four dead (two clients, two Sherpa guides); several injured | EW-RETURN | two climbers with their guides, in two avalanches close to the top; other Nepalese were hurt; checked against the page on 2026-12-29 | confirms four |
| Altitude | about 7,800 m (above 7,800m) | EW-DEAD | about 7,800 m, in the morning, on the way up; checked against the page on 2026-12-29 | resolves event-altitude-conflict to "about 7,800 m and above"; see conflicts |
| Place | upper north-side slope above C3, on the direct/shortcut lines towards the main summit, not on the ridge | EW-LESSON | the direct way across the slope, which was the part most open to avalanches; checked against the page on 2026-12-29 | new |
| Turn-back point of the rest | 7,600 m; some reached about 7,800 m | EW-LESSON; EW-WHAT | 7,600 m for most; a photograph was taken at 7,800 m; checked against the page on 2026-12-29 | new |
| Interval between the two | about 30 minutes (one witness), *less than an hour* | EW-WHAT; EW-OPENS24 | 30 minutes by one account, less than an hour by the other; checked against the page on 2026-12-29 | corrects the notes' 11 am / 1 pm two-hour gap |
| Time of day | morning; no clock times on any fetched page | EW-DEAD | in our words, as in the value given; checked against the page on 2026-12-29 | the about 11 am and about 1 pm in routes_nepal_tibet.md were not found |
| *80 m below the summit* | not found on any fetched page | - | nearest statement: a climber near 7,700 m saw the top some 350 m higher (EW-WHAT); checked against the page on 2026-12-29 | unverified; do not use |
| People on the mountain | about 50 | EW-RETURN | about 50; checked against the page on 2026-12-29 | confirms |
| Preceding weather | snowfall 4-5 Oct (about 0.5 m high up), then extreme cold and wind; avalanche on 5 Oct below C2; large avalanche the day before | EW-LESSON | snowfall on 4 and 5 October, about half a metre high up by estimate; very cold and windy on the 7th; a large avalanche the day before; checked against the page on 2026-12-29 | accident-pattern detail |
| Human factors | record race between two clients on different teams; no ropes fixed; different radio frequencies; leaders behind; no single leader; push straight from arrival at BC | EW-WHAT; EW-LESSON | different radio frequencies and no common leader; one party had come to base camp on 6 October and started at once; checked against the page on 2026-12-29 | accident-pattern detail |
| Aftermath | mountain closed for the rest of the season | EW-CLOSES | the authorities stopped all activity for unsafe snow and, by climbers' word, closed the mountain for the season; checked against the page on 2026-12-29 | confirms |
| Similar conditions in Oct 2024 | 1-2 m of new snow before the first summit push | EW-HIGHRISK | one to two metres from the middle of the week to Sunday; checked against the page on 2026-12-29 | pattern repeats |

### Known accident pattern (historic)

| Finding | Source | Exact quote (open sources); in our words for the five sites |
|---|---|---|
| Avalanche is the largest single cause in the 8K table to end 2009: 8 avalanche + 4 disappearance (probably avalanche) of 24 *computed from the table* | 8K-FATAL | rows of 22 May 1991 (four, probably an avalanche), 20 September 1991 (two), 5 October 1996 (two) and 5 October 1999 (two), among others; checked against the page on 2026-12-29 |
| Other causes in that table *computed*: fall 4 (one "Fell from SC summit"), crevasse fall 1, disappearance 3, altitude illness/illness/exposure 4 | 8K-FATAL | in our words, as in the value given; checked against the page on 2026-12-29 |
| Deaths on descent to 2008 | 8K-ALL | 274 ascents, three deaths on the descent (1.09 per cent), 23 deaths in all (8.39 per cent); checked against the page on 2026-12-29 |
| Multi-death avalanche dates cluster in late September-early October and on the north slope | 8K-FATAL; EW-LESSON; WP-DEATHS | 8K rows of 4 October 1989, 20 September 1991, 5 October 1996 and 5 October 1999 (south), plus "24 September 2014 ... Avalanche" (two) and "30 September 2016 ... Avalanche" and 7 Oct 2023 (four); checked against the page on 2026-12-29 |
| 2014 avalanche on the normal route | EW-LESSON | in our words, as in the value given; checked against the page on 2026-12-29 |
| Solo disappearance above C3, 3 May 2018 | EW-PETROV; WP-SHISHA | EW: he climbed alone without rope or belay; WP: "disappeared after having been last seen at Camp 3 (~7,400 m)"; checked against the page on 2026-12-29 |
| Underestimation as a cause of failure | EW-GUIDE | the climber says that they took the peak too lightly because it is lower, and came with little time and poorly acclimatised; checked against the page on 2026-12-29 |

### Totals of ascents and deaths (with source date)

| Field | Value | Source and its date | Exact quote (open sources); in our words for the five sites | Effect |
|---|---|---|---|---|
| Main-summit ascents / deaths | 274 ascents, 23 deaths, 8.39 % deaths per ascent, 3 deaths on descent | 8K-ALL, file date 19 Jun 2008 | 274 ascents, three deaths on the descent (1.09 per cent), 23 deaths in all (8.39 per cent); checked against the page on 2026-12-29 | fills gap ("no reliable figures found" in statistics_and_safety_practice.md) |
| Main-summit ascents | 285 | 8K-ROUTES, page says "Statistics to 31.12.2009!" | in our words, as in the value given; checked against the page on 2026-12-29 | fills gap |
| Central-peak-only ascents | 751 route-end ascents plus 46 who traversed on to main = 797 | 8K-ROUTES | in our words, as in the value given; checked against the page on 2026-12-29 | shows central-summit stops outnumber main-summit ascents about 2.6 to 1 to 2009 *computed 751/285* |
| West-peak-only | 3 (5 with traverses) | 8K-ROUTES | three, with two traverses to the Central and Main summits; five in all; checked against the page on 2026-12-29 | context |
| Deaths | 24 | 8K-FATAL, file date 29 Dec 2009 | 24 rows, the last of 15 October 2009; checked against the page on 2026-12-29 | fills gap |
| Ascents / deaths | 302 ascents, 25 deaths, 8.3 % | WP-8000 table "From 1950 to March 2012", attributed there to Jurgalski | "Shishapangma / 302 25 8.3%" | second-hand; no climber death rate (not in HDB) |
| Deaths | 36 | WP-DEATHS, "As of November 2025" | "As of November 2025, Shishapangma has 36 deaths." | latest total found; primary source not reachable (HDB has no Shishapangma data) |
| Central-peak list completeness | not maintained after 2013 | 8K-CENTRAL | nothing was added after 2013, and many Sherpas and others are missing from before; checked against the page on 2026-12-29 | caveat |
| Current total of main-summit ascents | not found | - | - | still unverified |

### Permit closures by season

| Season | Status | Source | Exact quote (open sources); in our words for the five sites |
|---|---|---|---|
| 2020-2022 | closed to foreigners | EW-GUIDE | closed since 2019, written in December 2022; checked against the page on 2026-12-29 |
| Autumn 2019 | closed; one special permit | EW-NOSPRING25 | in our words, as in the value given; checked against the page on 2026-12-29 |
| Spring 2023 | one international team only | EW-PUSH23 | the only foreign expedition in Tibet since 2019, and the only permit of that spring; checked against the page on 2026-12-29 |
| Autumn 2023 | open; closed after 7 Oct | EW-MISSION | permits came back in autumn 2023 for this peak and Cho Oyu; after the accidents the peak was closed for that season and for spring 2024; checked against the page on 2026-12-29 |
| Spring 2024 | closed (one body-recovery permit) | EW-NOGO24; EW-BODIES | closed; other foreign groups were kept out as well; checked against the page on 2026-12-29 |
| Autumn 2024 | open under strict rules; four Nepalese companies | EW-OPENS24; EW-MISSION | open, but with a small number of permits for four Nepalese companies and strict rules; checked against the page on 2026-12-29 |
| Spring 2025 | closed | EW-NOSPRING25 | closed until autumn, with Cho Oyu; checked against the page on 2026-12-29 |
| Autumn 2025 | closed; the single special-permit expedition was cancelled | EW-VISAS25 | the one planned expedition was called off and the peak stayed closed, as the association had first meant; checked against the page on 2026-12-29 |
| Spring 2026 | closed | EW-NO2026 | closed until the authorities finish their inquiry, with Cho Oyu; checked against the page on 2026-12-29 |
| Autumn 2026 | closed | EW-CLOSED26 | closed for autumn, with Cho Oyu; checked against the page on 2026-12-29 |
| Stated reason 2026 | fireworks display near Shigatse, September 2025, and a follow-on corruption investigation | EW-CLOSED26 | in our words, as in the value given; checked against the page on 2026-12-29 |
| Permit fee | US$9,300 per climber, US$4,000 Nepalese staff | EW-CLOSED26 | in our words, as in the value given; checked against the page on 2026-12-29 |
| Commercial price | US$25,000-35,000 | EW-UNC0327 | in our words, as in the value given; checked against the page on 2026-12-29 |

## Conflicts between sources

1. **Summit coordinates.** 8000ers.com gives 28 deg 21' 09" N, 85 deg 46' 45" E (28.3525, 85.7792). Wikipedia gives 28 deg 21' 08" N, 85 deg 46' 47" E (28.3522, 85.7797), cited to Peakware. They are about 60 m apart. The stored pair (28.3525, 85.7797) takes the latitude of one and the longitude of the other. Neither page says which of the summit points on the crest it marks, and peaks.json already records that the DEM cannot separate two high points. I propose the single-source 8000ers pair; positionVerified should stay false until checked against terrain.
2. **Central summit height.** 8,008 m (8000ers.com, EW guide, EW Apr 2023, EW Sep 2024 "secondary summit of 8,008m", Wikipedia) versus 8,013 m (EW history, Sep 2024) versus 8,012 m (Arnette 2007, EW 2018). 8,008 m is the chronicler's figure and the majority; use it and record the others.
3. **Prominence.** 8000ers.com table prints 2897; EW history says "2,899m, according to 8,000ers.com". Use 2,897.
4. **Advanced base camp altitude.** 5,600 m (Arnette, EW 2024 twice), 5,700 m (2018 account), 5,760 m (EW guide), 5,800 m (EW Apr 2023, called "Base Camp"). Store 5,600-5,800.
5. **Chinese base camp altitude.** 4,900 m (EW guide) versus 5,000 m (Arnette, Wikipedia; Arnette's prose also says 16,500 ft).
6. **Camp 2 altitude.** 6,700 / 6,800 / 6,900 m in EW reports; Arnette's table says 7,100 m but his own text puts his camp at "nearly 23,000" ft (about 7,000 m) and calls it "Camp 1.6". The 7,100 m figure looks like the lower top camp that other teams call Camp 2.5 or a low Camp 3. Not used for the C2 range.
7. **Camp 3 altitude and numbering.** 7,300 m "usual" (EW), 7,400 m (2018), 7,500 m (Arnette), and a lower top camp at 7,000-7,150 m that EW itself calls both "Camp 2.5" and Camp 3 at 7,100m. One EW piece mentions a "Camp 4".
8. **Altitude and timing of the 7 Oct 2023 avalanches.** Fetched pages agree on "7,800m" / above 7,800m and "near the summit"; the gap between slides is "30 minutes" (one witness) or less than an hour, and the same witness explicitly rejects "two hours". The research notes' times and places (about 11 am at about 7,800 m, about 1 pm about 80 m below the summit) and the "7,600-8,000 m" band in statistics_and_safety_practice.md were not found on any fetched page; 7,600 m is where most climbers turned round, not where the slides hit.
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
- **Clock times of the two 7 Oct 2023 avalanches and 80 m below the summit**: not on any fetched page.
- **Current totals of main-summit ascents** (latest read figure is 302 to March 2012, second-hand) and a primary source for the 36-death total; HDB does not cover the peak and 8000ers.com tables stop at 2009 (deaths) / 2014 (ascent list).
- **Length of fixed rope in a normal commercial season**: only "some metres" below C3 (2010), none (Oct 2023), and "ropes fixed" on the variation (Oct 2024).
- **Oxygen flow rates and bottle counts**: not found.
- **Weather-window dates**: only individual summit dates; no page states a typical window.
- **American Alpine Journal accounts** (1964 first ascent, 2014 avalanche, "The 8000-er Mess" on the two-hour ridge): host unreachable in this session, so the "almost two hours" central-to-main time is second-hand via Wikipedia.
- **2027 access**: nothing found for Shishapangma; EW-CLOSED26 only reports hope that Everest north reopens in spring 2027.
