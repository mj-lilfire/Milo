# Lhotse (West Face / Lhotse Couloir) — verification notes

Fetched and read 2026-12-29 (UTC). Every row below was read on the fetched page itself, not from a search snippet. "Current" = value in `summit8000/data/routes/lhotse-west-face.json` or the lhotse entry of `summit8000/data/peaks.json`.

Source keys

| Key | URL | Page date |
|---|---|---|
| WP-L | https://en.wikipedia.org/wiki/Lhotse | live page |
| WP-EV | https://en.wikipedia.org/wiki/Mount_Everest | live page |
| WP-BC | https://en.wikipedia.org/wiki/Everest_base_camps | live page |
| WP-KI | https://en.wikipedia.org/wiki/Khumbu_Icefall | live page |
| WP-8K | https://en.wikipedia.org/wiki/Eight-thousander | live page |
| AA-S | https://www.alanarnette.com/everest/everestsouthroutes.php | undated route page |
| AA-26 | https://www.alanarnette.com/2026/01/28/comparing-the-routes-of-everest-2026-edition/ | 2026-01-28 |
| AA-14 | https://www.alanarnette.com/blog/2014/04/09/everest-2014-lhotse-gaining-attention/ | 2014-04-09 |
| AA-L | https://www.alanarnette.com/climbs/lhotse.php | 2015/2016 climb plan |
| XW-70 | https://explorersweb.com/the-70th-anniversary-of-the-first-ascent-of-lhotse/ | 2026-05-18 |
| XW-ZI | https://explorersweb.com/bartek-ziemskis-cool-take-on-his-mind-blowing-ski-descent-of-lhotse/ | 2026-05-14 |
| XW-SK | https://explorersweb.com/extreme-skier-to-attempt-no-oxygen-climb-and-ski-descent-of-lhotse/ | 2026-04-21 |
| XW-OP | https://explorersweb.com/everest-lhotse-open-summit-pushes/ | 2024-05-07 |
| XW-WS | https://explorersweb.com/lhotse-wingsuit-update/ | 2024-05-17 |
| XW-18 | https://explorersweb.com/top-10-expeditions-of-2018-6-skiing-the-dream-line-on-lhotse/ | 2018-12-26 |
| XW-21a | https://explorersweb.com/one-more-summit-day-on-everest-no-luck-on-lhotse/ (now titled "Updated: More Summits on Everest; No Go on Lhotse") | 2021-06-01 |
| XW-21b | https://explorersweb.com/everest-more-summits/ | 2021-05-31 |
| XW-EV | https://explorersweb.com/everest-from-base-camp-to-summit/ | 2021-04-01 (republished older guide) |
| XW-25 | https://explorersweb.com/everest-135-sunday-summits-two-dead-on-lhotse-wind-alert/ | 2025-05-19 |
| HDB | https://www.himalayandatabase.com/ (home, downloads) | "Spring-Summer 2026 update" |
| HDB-MS | https://www.himalayandatabase.com/scripts/peakmstat.php (POST Peak_ID=LHOT; form at /Online/peakmstat.html) | live query 2026-12-29 |
| HDB-PD | https://www.himalayandatabase.com/scripts/peakdead.php (POST Peak_ID=LHOT, 1950-2026; form at /Online/peakdead.html) | live query 2026-12-29 |
| HDB-26 | https://www.himalayandatabase.com/2026%20Season%20Lists/2026%20Spring%20A25.html to A29.html | Spring 2026 season list |

## 1. Field table

### Peak (peaks.json)

| Field | Current | Found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| elevationM | 8516 | 8,516 m | WP-L (infobox note) | "An elevation of 8,501 m (27,890 ft) is sometimes given, but official Nepalese and Chinese mapping agree on 8,516 m (27,940 ft)." | Confirms |
| elevationM | 8516 | 8,516 m | XW-70 | "the first ascent of 8,516m Lhotse, the world's fourth-highest mountain" | Confirms |
| elevationM | 8516 | 8516 m | AA-L | "Lhotse 27,940 feet 8516 meters" | Confirms |
| lat / lon | 27.9617 / 86.9333 | 27.9617 N, 86.9333 E | WP-L (infobox) | "Coordinates27°57′42″N 86°56′00″E / 27.9617°N 86.9333°E" | Confirms the stored figure. Caveat: the page carries no citation for the coordinates (category "Coordinates on Wikidata"), DMS is to whole seconds (about 30 m), and this is very likely the same origin as the "general knowledge" value, so it is agreement with one tertiary source, not independent verification. Leave `coordsVerified` false until checked on the terrain model. |
| range | Mahalangur Himal | Mahalangur Himal | XW-70 | "Lhotse lies in the Mahalangur Himal section of the Himalaya, on the border between Nepal's Solokhumbu District and China's Tibet Autonomous Region." | Confirms range and countries |
| prominence (not stored) | - | 610 m | WP-L | "Prominence610 m (2,000 ft)" | New, optional |

### Waypoints

| Field | Current | Found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| bc altM | 5364 | 5,364 m | WP-BC | "South Base Camp is in Nepal at an altitude of 5,364 metres (17,598 ft) (28°0′26″N 86°51′34″E / 28.00722°N 86.85944°E" | Confirms typical |
| bc altM | 5364 | 5,334 m | AA-S, AA-26 | "Base Camp: 17,500′ / 5,334m" | Lower bound differs by 30 m |
| bc altM | 5364 | 5,400 m | XW-EV | "Base Camp 5,400 m/17,700 ft" | Upper bound; BC is a long strip on moving ice |
| bc lat/lon | 28.0026 / 86.8528 | 28.00722 / 86.85944 | WP-BC | as above | Changes: stored point is about 0.8 km from the Wikipedia point (my estimate). BC sprawls along the glacier, so either may be inside the camp; still needs terrain check |
| c1 altM | 6065 | 6,065 m | WP-EV | "Above the icefall is Camp I at 6,065 metres (19,900 ft)." | Confirms typical |
| c1 altM | 6065 | 5,943 m | AA-S, AA-26 | "C1: 19,500′ / 5,943m – 3-6 hours, 1.62 miles" | Conflict: Arnette gives 5,943 m. The earlier research note paired "6,065 m" with "19,500 ft" and cited Arnette; the Arnette page actually says 5,943 m. Propose min 5943 |
| c1 altM | 6065 | 6,100 m | XW-EV | "Icefall 5,500m-6,100m/18,000 ft-20,000 ft." ; "Camp 1, Valley of Silence 6,100m-6,400m" | Upper bound |
| c1 use | - | rarely used now | XW-EV | "Today, Camp 1 is rarely used because of its exposure to avalanches coming down the Western Shoulder." | New flag |
| c2 altM | 6400 | 6,400 m | AA-S | "C2: 21,000′ / 6,400m – 2-3 hours, 1.74 miles" | Confirms |
| c2 altM | 6400 | 6,500 m | WP-EV | "Camp II or Advanced Base Camp (ABC) is established at 6,500 m (21,300 ft)" | Upper bound differs by 100 m |
| c3 altM min | 7162 | 7,162 m | AA-S | "C3: 23,500′ / 7,162m – 3-7 hours, 1.64 miles" | Confirms min |
| c3 altM range | 7162-7400 | 23,500-24,000 ft (2011) | AA-S | "In 2011, there were three "Camp 3's" ranging from 23,500 to 24,000′." | Supports a spread; metric upper not stated |
| c3 altM max | 7400 | 7,470 m | WP-EV | "up to Camp III, located on a small ledge at 7,470 m (24,500 ft)" | Changes max to 7470 |
| c3 altM | - | 6,955 m / 7,500 m (1956 camps) | XW-70 | "They established Camp 4 at 6,955m on the first terrace ... At 7,500m, they reached Camp 5." | Historical only |
| c4 altM (Lhotse high camp) | 7800-8000, typical 7900 (placeholder) | 7,850 m | AA-L | "We will make camp at 25,750 feet or 7850 meters on the snow covered steep slopes of Lhotse. It is almost 2,200 feet to the summit on 50 to 60 degree slopes." | Changes typical to 7850 |
| c4 altM | same | 7,850 m | AA-14 | "The sustained angle from Camp 4 on Lhotse (7850m) is a challenge." | Second statement of 7,850 m |
| c4 altM min | 7800 | 7,800 m ("lower" C4) | XW-OP | "He reached the "lower" Camp 4 (7,800m) on Lhotse yesterday." | Confirms min |
| c4 altM max | 8000 | not found | - | - | The 8,000 m upper bound was not found on any fetched page (inalto.org and issuu.com are not reachable) |
| c4 historical | - | 7,925 m (1956 Camp 6) | XW-70 | "Camp 6 was placed higher, near 7,925m, close to the Geneva Spur above the Yellow Band." | Historical only |
| summit altM | 8516 | 8,516 m | WP-L | see peak table | Confirms |
| waypoint lat/lon c1-c4 | general knowledge | not found | - | - | No fetched page states camp coordinates. WP gives Western Cwm 27.98083 N 86.89806 E and South Col 27.97500 N 86.932083 E as nearby reference points only |

### Where the Lhotse line leaves the Everest South Col line

| Statement | Source | Exact quote |
|---|---|---|
| At the Yellow Band above C3 | WP-L | "The Lhotse standard climbing route follows the same path as Everest's South Col route up to the Yellow Band beyond Camp 3. After the Yellow Band, the routes diverge with climbers bound for Everest taking a left over the Geneva Spur up to the South Col, while Lhotse climbers take a right further up the Lhotse face." |
| Cross the Yellow Band, then right | AA-L | "Once leaving the Camp 3 at 23,500 feet on the Lhotse Face, I will cross the Yellow Band and then turn right continuing straight up the Face instead of contouring across the Geneva Spur to the South Col" |
| At the Yellow Band | AA-14 | "The route to Everest and Lhotse follows the same path from Everest Base Camp to the Yellow Band. There it diverges going straight up to the Lhotse High Camp and on to the summit." |
| At Camp 3 | XW-70 | "climbers share the same route through the Western Cwm and up the steep, 1,125m-high icy wall of the Lhotse Face until Camp 3. From there, Everest turns left (to the north) toward the South Col, while Lhotse continues straight up the final couloir." |
| At Camp 4 (loose) | XW-SK | "until Camp 4, he will have to deal with the crowds heading up neighboring Everest. The two mountains share the same route until that point." |
| Yellow Band altitude (Everest line) | AA-S | "Yellow Band: 24,500′ / 7,467m – 1-3 hours" |

Reading: three first-hand or encyclopaedic statements put the split just after the Yellow Band (about 7,467 m on Arnette's Everest table), which is above Camp 3. The two ExplorersWeb statements are summary-level and contradict each other. Proposed wording for the divergence flag: "best-supported: after crossing the Yellow Band above Camp 3 (about 7,470 m); summary sources say 'at Camp 3' or 'at Camp 4'". No page gives a surveyed altitude for the junction.

### Lhotse Couloir (Reiss Couloir)

| Field | Current | Found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| name "Reiss couloir" | used | used | WP-L | "The last part to the summit leads through the narrow "Reiss couloir" until the Lhotse main peak is reached." | Confirms the name (Wikipedia only; Arnette and ExplorersWeb say "Lhotse Couloir") |
| rockfall hazard | severity 3, "reported as intense in a dry season, reduced by fresh snow", cited to XW-21a | rockfall is a stated hazard | AA-14 | "Lhotse involves some serious rock climbing with deadly rock fall danger. The final climb to the main summit of Lhotse is through a 500 foot narrow gully that often sheds rocks, large and small." | Confirms rockfall as the characteristic hazard |
| rockfall, party-induced | - | yes | AA-14 | "Going up he was behind a group that accidentally kicked rocks dangerous towards them, not uncommon." | New detail: rockfall is often climber-triggered from parties above |
| rockfall | - | yes | XW-18 | "The upper couloir looks like death on a stick: perilously steep, icy and prone to rockfall." | Confirms |
| rockfall, loose walls | - | yes | AA-14 | "Walls on either side with loose rock and ice keep you on your toes." | Confirms |
| rockfall source citation | XW-21a | NOT on that page | XW-21a | Page text has no mention of rockfall or dry conditions; it says "there could have been an avalanche, though there are no reports of injuries" | Changes: the cited URL does not support the "intense in a dry season / reduced by fresh snow" wording. Re-source to AA-14 and XW-18. The dry-year link is supported indirectly by AA-14 ("especially in low snow years") and XW-ZI (rock exposed until snowfall filled the couloir) |
| rockfall in fatality record | - | none recorded | HDB-PD | 25 deaths on LHOT 1950-2026 by cause: Fall 8, Avalanche 6, AMS 6, Exhaustion 3, Disappearance 1, Exposure/Frostbite 1 (my tally of the report rows) | No Lhotse death is classed as falling rock or ice in the Himalayan Database. Severity 3 for rockfall is editorial and not backed by fatality data; falls and altitude illness dominate above 7,400 m |
| couloir length | "about 600 m" | 700 m vertical from summit | XW-18 | "From the summit, the narrow, steep and rocky chute drops 700m at an average incline of 45 to 50 degrees, into an open face of around 1,400m that finishes at the head of the Western Cwm." | Changes 600 to about 700 m (single source; the 600 m figure was not found on a fetched page) |
| couloir length (narrow gully) | - | 500 ft | AA-14 | "through a 500 foot narrow gully" | Refers to the narrow upper gully only, not the whole couloir |
| couloir entrance altitude | not stored | about 400 ft above C4 (7,850 m) | AA-L | "we will climb about 400 feet eventually reaching the bottom of the Lhotse Couloir, a narrow, rock filled gully that leads to the summit that is only 9 feet wide in some spots." | Derived (my arithmetic): 7,850 m + 122 m gives about 7,970 m for the foot of the couloir, top at 8,516 m. XW-18's 700 m drop from the summit gives 8,516 - 700 = about 7,816 m. The two do not agree; treat the couloir as roughly 7,800-8,000 m to 8,516 m. No page states the altitude range directly |
| couloir angle | "~50 degree, uncorroborated" | 45-50 deg average; 50-60 deg | XW-18; XW-70; AA-L | "average incline of 45 to 50 degrees"; "The couloir was hard snow at 50° to 60°. A reddish rock band crossed it."; "almost 2,200 feet to the summit on 50 to 60 degree slopes" | Corroborates about 50 degrees; now three sources |
| couloir width | - | about 9 ft at narrowest | AA-L | "only 9 feet wide in some spots" | New |
| rock section | "short rock section appears in dry years" | yes | XW-ZI | "soon I encountered a short section that, contrary to what I expected, was bare rock"; caption "The five-meter section on rock near the summit of Lhotse" | Confirms a short rock step (about 5 m in May 2026) near the top |
| rock section | same | yes | AA-14 | "there was almost no ice on the route, and only one rock choke" | Confirms |
| snow fill varies | - | yes | XW-ZI | "At the time, it was not completely snow-covered. "Luckily, we had quite heavy snowfalls in recent days, and it filled up,"" | Confirms year-to-year and within-season variation |
| steepest part | - | last 150 m | AA-14 | "The kicker for Lhotse is the last 150 meters, which is the steepest part of the climb. You'll need to use both your hands and feet to get to the summit, which seats only four of us at a time." | New |
| summit | - | tiny, corniced | XW-70; AA-L | "The summit was a sharp, corniced ridge with little room."; "Lhotse's summit is a small rock block that is often covered in snow making it dangerous." | New hazard note |
| no resting spots | - | yes | AA-14 | "the route doesn't have a single true flat spot where you can relax from Camp 4 all the way to the summit" | New |
| fixed rope quality | fixedRope true | fixed, but poorer anchors | AA-14 | "much lower-quality rope fixing and anchors, especially in the upper couloir and summit pyramid where the rock is low-quality" | Confirms fixedRope true with a quality caveat |
| fixed rope to summit | true | yes (2024) | XW-OP | "Yesterday, sherpas fixed the route to the summit of Lhotse." ; "Seven rope fixers summited Lhotse yesterday." | Confirms |
| fixed rope timing | - | can lag Everest | XW-ZI | "the Sherpas didn't want to fix the ropes on Lhotse at the same time" | New flag: Lhotse ropes are not guaranteed early in the season |
| avalanche in couloir | not listed | reported possible | XW-21b; XW-21a | "Those going for Lhotse tomorrow may encounter more dangerous conditions on its summit couloir." ; "there could have been an avalanche" | New flag: after fresh snow the couloir is an avalanche concern (2021 push abandoned) |

### Sections on the shared route

| Field | Current | Found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| icefall glacier speed | "roughly 1 m per day" | up to about 1 m/day at edges | AA-26 | "The Icefall is 2,000′ of moving ice, sometimes as much as 3 feet (1 meter) a day along the edges." | Confirms |
| icefall glacier speed | same | 0.9-1.2 m/day | WP-KI | "The Khumbu Glacier moves an estimated 0.9 to 1.2 m (3 to 4 ft) down the flank of Mt. Everest every day." | Confirms |
| icefall "most hazardous" | severity 3 | yes, with a counterpoint | AA-S; AA-26 | "More people have died in the Icefall than anywhere else on Everest's south side in recent years." ; "However, more climbers die on other sections of Everest than in the Icefall." | Confirms hazard; Arnette's two pages pull in different directions |
| icefall deaths | - | 44 (1953-2016) | WP-KI | "The official Himalayan Database records 44 deaths in the icefall between 1953 and 2016. No deaths were recorded between 2017 and 2021." | New context |
| icefall start time | "4-5 am" | 4 to 5 am | XW-EV | "Climbers usually head out at 4 to 5 am. Don't leave BC later than 6 am. The Icefall thaws later in the day and avalanches become more frequent." | Confirms |
| icefall hoursUp | 4-8 | 3-6 / 4-6 / 5-8 / 3-5 | AA-S; AA-26; XW-EV | "C1: 19,500′ / 5,943m – 3-6 hours"; "It usually takes four to six hours to cover the 1.62 miles"; "(Climb time: 5-8 hours not acclimatized, 3-5 hours after acclimatization)" | Changes range to 3-8 |
| icefall hoursDown | null | 4 h (C2 to BC) | AA-S | "Return to Base Camp: 4 hours" (listed after "Return to C2") | Applies to C2 to BC, not C1 to BC; leave null |
| icefall fixedRope | null | yes | XW-EV | "Be sure to always clip into the ropes." | Fills true |
| western-cwm hoursUp | null | 2-3 h | AA-S | "It takes about 2–3 hours to walk from C1 to C2 and it can be extremely hot. 2–3 hours, 1.74 miles one way." | Fills 2-3 |
| western-cwm hazards | [] | crevasses, heat, avalanche | AA-S; AA-26 | "This area is heavily crevassed, and smart teams rope up or always stay clipped into the fixed rope."; "Temperatures can easily reach 100 degrees Fahrenheit."; "avalanche danger exists from Everest's West Shoulder and the northern flanks of Nuptse, which has dusted C1." | Fills hazards |
| western-cwm avalanche blast | - | C2 hit 2021 | XW-21b | "The avalanche came down from Nuptse, far from the camp, but the huge shockwave flattened a large number of tents." | Supports avalanche hazard at C2 |
| lhotse-face-lower hoursUp | null | 3-7 h (3-6 on 2026 page) | AA-S; AA-26 | "C3: 23,500′ / 7,162m – 3-7 hours, 1.64 miles"; "C3: 23,500'/7162m – 3-6 hours" | Fills 3-7 |
| lhotse-face-lower fall | "steep, hard ice" | yes | AA-S | "It is not uncommon for someone to die on the Face. The steep angle and hard ice make it difficult to get a grip with their crampons. Climbers must be clipped into the fixed line at all times— even while at Camp 3." | Confirms; severity 2 looks low against this wording |
| Lhotse Face angle/height | - | 40-50 deg, 1,125 m | WP-L; AA-26 | "this 1,125 m (3,690 ft) wall of glacial blue ice. This face rises at 40 and 50-degree pitches with the occasional 80-degree bulges."; "The angles can range from 20 to 45 degrees, up to 65 degrees, slightly above the highest C3." | New detail |
| lhotse-face-lower rock/ice fall | not listed | yes | XW-EV | "Occasionally, you hear a howling sound and watch rocks catapulting down the wall. Blocks of ice sometimes come falling behind climbers." | New hazard |
| lhotse-face avalanche | not listed | C3 hit 2021 | XW-21a | "Camp 3 had been flattened by an avalanche right before their push." | New hazard |
| lhotse-face fixedRope | null | yes | AA-26 | "The Lhotse Face is steep, and the ice is hard. The route is fixed with a rope." | Fills true |
| c3-to-c4 hoursUp | null | 9.5 h (one no-O2 climber, start point not stated) | XW-OP | ""It was a 9.5-hour climb to Camp 4, and I spent two more hours digging a platform for my tent."" | Not usable as a range; leave null |
| c3-to-c4 (Everest line to Yellow Band) | - | 1-3 h C3 to Yellow Band | AA-S | "Yellow Band: 24,500′ / 7,467m – 1-3 hours" | Only the shared part is timed |
| c3-to-c4 Yellow Band terrain | - | smooth rock 20-30 deg | AA-S | "They leave snow and climb on smooth rocks at a 20 to 30 degree angle. This is only for about 100–300 feet depending on the route that year ... A jam usually occurs in this area if several teams are going for the summit on the same day." | New: queue point |
| c3-to-c4 rockfall | - | yes | XW-EV | "Check the ropes well and watch for rockfall from climbers above you." | New hazard |
| Lhotse C4 terrain | - | tents on steep slope, platforms dug | AA-L; XW-OP | "on the snow covered steep slopes of Lhotse"; "two more hours digging a platform for my tent" | New |

### Summit day

| Field | Current | Found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| hoursUp C4 to summit | 6-8 (ambiguous) | not confirmed | - | issuu.com (Adventure Consultants) is not reachable | Still unverified |
| 1956 first ascent | - | about 5 h 50 up incl. about 1 h repair, about 3 h 10 down | XW-70 | "left Camp 6 around 9 am"; "at 2:50 pm, Reiss and Luchsinger reached the summit of Lhotse"; "They returned to Camp 6 around 6 pm" (Camp 6 "near 7,925m") | Data point: 9 h round trip from 7,925 m on oxygen |
| 2026 no-O2, no ropes, part trail-breaking | - | about 11 h 15 up | XW-ZI | "he set off toward the summit at around 1 am"; "It was 12:14 pm when I took the first picture" | Data point |
| 2024 guide team incl. extra rope fixing | - | 15 h round trip; 4 h C4 to C2 | XW-WS | "returned to Camp 4 after 15 hours of climbing. There, they left some gear and continued down to Camp 2, which took four more hours." | Data point (upper bound, non-standard day) |
| summit-time distribution, spring 2026 | - | 04:15 to 17:35, median 07:41 (n=51 with a time) | HDB-26 | My tally of the Lhotse block: 188 dated ascents, 51 with a recorded time; quartiles 06:40 / 07:41 / 11:25; 90th percentile 17:00 | New: most timed summits were before 08:00, implying late-evening to midnight departures from C4; a late tail to 17:00-17:35 exists |
| typicalStart | null | "early the next morning"; about 1 am (one climber) | AA-L; XW-ZI | "Leaving early the next morning" | No source gives a typical guided start time; leave null |
| summit push shorter than Everest | - | yes | AA-14 | "The summit push is shorter than on Everest." | Qualitative only |
| descent | - | rappel / arm-wrap to C4 or C2 | AA-L | "The return involves rappelling and arm rapping back to Camp 4 or Camp 2 where I will spend the night." | New |
| turnaround | null | not found | - | - | Still a gap |
| whole summit push | - | 7 days BC to BC | AA-L | "The entire summit push will take 7 days." | New |

### Season

| Field | Current | Found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| season.main | spring | spring dominant | HDB-MS | Spring totals row: "Totals 1947 391 1767 367 677 192 707 14 1 4" against all seasons "Totals 2382 416 2163 385 746 193 721 19 1 5" (columns: total mbrs M/F, above BC M/F, mbrs success M/F, hired success, mbrs dead M/F, hired dead) | Confirms: 1,576 of 1,660 ascents (95%) are spring (my arithmetic). Autumn: 83 ascents, 6 deaths |
| season.summitWindow | null | mid to late May | AA-L | "begin my acclimatization rotations before attempting to summit Lhotse in mid to late May" | Fills |
| summit dates 2026 | - | 12 May to 28 May | HDB-26 | Lhotse block dates: May 12 (1), May 17 (12), 18 (38), 19 (18), 20 (7), 21 (37), 22 (28), 23 (15), 24 (5), 25 (7), 26 (1), 27 (11), 28 (7); one entry dated "Jun 26" | Supports the window; the Jun 26 entry is an outlier that I could not explain from the page |
| rope fixing date 2024 | - | 6 May 2024 | XW-OP | "Yesterday, sherpas fixed the route to the summit of Lhotse." (article dated 7 May 2024) | Data point |
| first summit 2026 | - | 12 May 2026 | HDB-26; XW-ZI | "May 12" first Lhotse entry; article 14 May 2026 | Data point |
| 2014-2016 gap | - | no summits | WP-L | "Lhotse was not summited in 2014, 2015, or 2016 due to a series of incidents. It was next summited in May 2017." | Context |
| season-2026 icefall delay flag | "blocking serac delayed route about 19 days, opened 28-29 April 2026" | serac stoppage confirmed, dates not | XW-ZI | "when an unstable serac stopped the Icefall Doctors"; "The season is shorter than expected" | Partly confirms the event; the 19-day figure and the 28-29 April date were not found on a fetched page |

### Oxygen

| Field | Current | Found | Source | Exact quote | Result |
|---|---|---|---|---|---|
| oxygen.typicalUse | null | O2 is the norm | XW-70 | "From its first ascent until the end of 2025, Lhotse has been summited by 1,473 climbers. Fewer than 200 of those went without bottled oxygen." | Fills |
| O2 start point | - | from C3; increasingly from C2 | AA-S; AA-26 | "Most climbers are on supplemental oxygen and leave their tents after sunrise." (leaving C3); "many teams now use supplemental oxygen from Camp 2" | Fills (Everest shared route; Lhotse-specific page: AA-14 "left Camp 3, both on supplemental oxygen") |
| 1956 practice | - | from 7,000 m | XW-70 | "The team started using oxygen from 7,000m, both while climbing and for sleeping at the higher camps." | Historical |

### Totals (with source date)

| Measure | Value | Source | Quote / basis |
|---|---|---|---|
| Ascents, all time through Spring-Summer 2026 | 1,660 (939 members + 721 hired) | HDB-MS, queried 2026-12-29; HDB home: "The data cover all expeditions from 1905 through Spring-Summer 2026" | Totals row "2382 416 2163 385 746 193 721 19 1 5": 746 M + 193 F member summits + 721 hired summits |
| Deaths, all time through Spring-Summer 2026 | 25 (20 members + 5 hired) | HDB-MS; HDB-PD "Death Count = 25" | 19 M + 1 F + 5 hired |
| Deaths per 100 ascents | 1.5 | my arithmetic, 25 / 1,660 | Historical ratio, not individual risk |
| Ascents through 2025 | 1,472 | HDB-MS (years 1950-2025) | "Totals 2278 369 2059 338 685 166 621 19 1 5" |
| Ascents through 2025 | 1,473 | XW-70 | "summited by 1,473 climbers" (differs by 1 from my HDB query) |
| Ascents in 2026 | 188, deaths 0 | HDB-MS (2026) | "Totals 104 47 104 47 61 27 100 0 0 0" |
| Ascents in 2025 | 102, deaths 2 | HDB-MS (2025) | "Totals 103 28 103 28 31 16 55 2 0 0" |
| Members above BC, all time | 2,548 (2,163 M + 385 F); member deaths 20 | HDB-MS | Member death rate 0.78% of members above BC (my arithmetic) |
| Older table | 461 ascents, 13 deaths, 2.8%, climber death rate 1.03% | WP-8K | "Lhotse 461 13 2.8% 1.03%" under "From 1950 to March 2012" |
| Older figure | 371 summiters, 20 deaths by Dec 2008 | WP-L | "By December 2008, 371 climbers had summited Lhotse while 20 had died during their attempt." |
| Death causes (HDB, 25) | Fall 8, Avalanche 6, AMS 6, Exhaustion 3, Disappearance 1, Exposure/Frostbite 1 | HDB-PD | my tally of report rows |
| Death altitudes (HDB) | 5 at or below 6,500 m (all avalanche); 16 between 7,000 and 8,000 m (four of them logged at 8,000 m); 4 at 8,350-8,500 m (3 falls, 1 exposure) | HDB-PD | my tally. Counts cover every Lhotse route including the South Face and deaths on the shared Icefall/Cwm section booked to Lhotse expeditions |
| Recent events | 18 May 2025: two deaths on the Lhotse summit push, one during descent above Camp 4 and one at the couloir; both classed as exhaustion by HDB; 2024 spring: one AMS death at about 7,470 m | XW-25; HDB-PD | "Illness or exhaustion has caused all this season's deaths on Everest and Lhotse so far." Names deliberately not recorded here |

The existing note in statistics_and_safety_practice.md (1,465 ascents, 25 deaths, ratio 1.7) is superseded: the live HDB gives 1,660 and 25 (1.5). The Himalayan Database is not open-licensed; these are counts read from its public online report tool and should be credited "The Himalayan Database".

## 2. Conflicts between sources

1. Divergence point: Yellow Band above C3 (WP-L, AA-L, AA-14) versus "until Camp 3" (XW-70) versus "until Camp 4" (XW-SK). The earlier "just below the South Col" claim (Adventure Consultants on issuu.com) could not be re-read.
2. Camp 1 altitude: 6,065 m / 19,900 ft (WP-EV) versus 5,943 m / 19,500 ft (AA-S, AA-26) versus top of icefall 6,100 m (XW-EV). The previous note's pairing of 6,065 m with 19,500 ft was a transcription mix of two sources.
3. Base camp altitude: 5,364 m (WP-BC) versus 5,334 m (AA-S) versus 5,400 m (XW-EV).
4. Camp 2: 6,400 m (AA-S, XW-EV) versus 6,500 m (WP-EV).
5. Camp 3: 7,162 m (AA-S) versus 7,470 m (WP-EV); Arnette notes several C3 levels in one season. XW-EV gives the whole "Camp 3, Lhotse Wall" band as 6,800-8,000 m.
6. Couloir size: "drops 700m" (XW-18) versus "500 foot narrow gully" (AA-14) versus the stored "about 600 m" (not re-found). These describe different extents. AA-L puts the couloir foot about 400 ft above a 7,850 m camp (about 7,970 m), while 8,516 - 700 gives about 7,816 m.
7. Lhotse height typo: XW-18 prints "8,156m Lhotse" (digit transposition); AA-S prints "27,920 feet" against 27,940 ft everywhere else.
8. No-oxygen share: AA-14 (2014) says "600 summits with 435 of those without supplemental oxygen"; XW-70 (2026) says "Fewer than 200" of 1,473 went without. The 2014 sentence is almost certainly inverted; use XW-70.
9. Ascents to end-2025: 1,473 (XW-70) versus 1,472 from my HDB query.
10. Icefall as deadliest section: AA-S says more people have died there than anywhere else on the south side in recent years; AA-26 says more climbers die on other sections.
11. Icefall time: 3-6 h (AA-S table), 4-6 h (AA-S text, AA-26), 5-8 h unacclimatised / 3-5 h acclimatised (XW-EV).
12. Rockfall emphasis versus record: guides and journalists call the couloir rockfall "deadly" (AA-14, XW-18), yet HDB records no Lhotse death with a falling rock/ice cause.

## 3. Still unverified, and why

- Summit coordinates: Wikipedia states 27.9617 N 86.9333 E, identical to the stored value, but uncited and probably the origin of the stored value. Not checked on 8000ers.com (host did not resolve) or the terrain model.
- All camp coordinates (c1, c2, c3, c4): no fetched page states them.
- Lhotse C4 upper bound 8,000 m and the "Turtle" camp name: inalto.org and issuu.com are outside the allowed hosts. XW-EV mentions a "Black Turtle" rock section after the Yellow Band on the Everest line, which is not the same claim.
- "Summit push from C4 roughly 6-8 h": issuu.com unreachable; only individual data points found (9 h round trip 1956, 11 h up without O2 2026, 15 h round trip with extra rope fixing 2024).
- Couloir altitude range: no page states bottom and top altitudes; the 7,800-7,970 m foot is derived by me from two inconsistent figures.
- Couloir "about 600 m long" and "ropes fixed from C4 to the top" as an Adventure Consultants statement: not re-read (fixed ropes to the summit are confirmed by XW-OP).
- "Rockfall intense in a dry season, reduced by fresh snow": not on the cited ExplorersWeb page; only indirectly supported.
- MountainFYI trip report (50 degree ice chute, divergence at C3): mountainfyi.com is outside the allowed hosts.
- Turnaround time: no source found for Lhotse.
- Typical summit-day start time and hoursRoundTrip for guided teams: not found; HDB summit times suggest pre-dawn to early-morning summits but give no departure times.
- C3 to Lhotse C4 time, and all hoursDown values: not found for the Lhotse line.
- 2026 icefall delay figures (19 days, opening 28-29 April): not found on a fetched page; only the serac stoppage itself is confirmed.
- American Alpine Journal: every publications.americanalpineclub.org article URL redirects to americanalpineclub.org, which the proxy refuses, so no AAJ page was read. Search summaries (not verified, do not use as values) pointed to AAJ reports giving a 45 degree couloir with a constriction near 27,000 ft, a high camp at 25,750 ft, and a traverse entering the couloir near 8,300 m: article IDs 12199105200, 12198060700, 12199523302, 12201133100, 12195712100.
- 8000ers.com: host name did not resolve; nothing read.
- Hazard severities remain editorial. On the evidence here, falls on the Lhotse Face and upper couloir and altitude illness at 7,400-7,900 m account for most recorded deaths, so "fall" at severity 2 on the face and couloir looks understated relative to "rockfall" at 3.
