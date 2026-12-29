# Case notes: everest-1996-may

Working notes for `/home/user/Milo/summit8000/data/cases/everest-1996-may.json`.
Research date 2026-12-29. Roles and team names only; no individual is named here or in the JSON.
Where a quoted source line contained a name, the quote was cut to a name-free fragment of the same line, so some quotes are short (a few are only a clock time such as "1:12 p.m.").

## How the file was checked

- Every quote in the JSON was machine-checked as an exact substring of the text of the fetched page it is attributed to (HTML tags stripped, whitespace collapsed). 0 failures.
- The JSON and this file were scanned for the names of the people involved. 0 hits. The waypoint name "Hillary Step" is kept because it is the route file's place name.
- Nobody has reviewed the content against the books. An independent re-fetch check of the cited pages was done on 2026-12-29 (see "Independent check" at the end); `verification.checkedBy` is set accordingly.

## Conventions used in the JSON

- Times are Nepal time (UTC+5:45, `utcOffsetMinutes` 345) as the sources give them. The Wikipedia timeline says of itself: "All times listed in this article are approximate."
- `timeCertainty` is "disputed" wherever a second fetched source gives a different time; both versions are then in `disputed`.
- Entries with a date but no clock time ("1996-05-10") are events the sources describe without a time. Within a day they sit where the source narrative puts them. Do not interpolate a time for them without marking it as synthetic.
- `place.waypointId` uses the route file ids (bc, c1, c2, c3, c4, balcony, south-summit, hillary-step, summit). When a waypoint id is set, `altM` is null and the route file altitude applies. When no waypoint fits, `altM` is the altitude the source gives.
- Altitude mismatch to be aware of: Wikipedia gives the South Summit as 8,749 m and the Balcony as 8,350-8,400 m; the route file has 8,690 m and 8,382 m.
- Two additions to the requested shape: a top-level `northSideNote` (the short separate note asked for), and a `note` field on Himalayan Database sources saying which record the quote comes from, because those pages have no per-record URL.
- `teams[].size` is the summit-day party from the timeline, not the permit list. The three parties add up to 35, while the same source says 33 people were climbing; the difference is not explained on any page read.

## Pages read and what each established

1. **Wikipedia, Timeline of the 1996 Mount Everest disaster** — https://en.wikipedia.org/wiki/Timeline_of_the_1996_Mount_Everest_disaster
   The backbone of the hour-by-hour sequence from 9 to 11 May: departures (23:30 and 00:00), Balcony at 05:30 with no rope, South Summit arrivals 09:58 to 11:00, the 11:40 turnaround of three clients, summit times 13:07 to 16:00, radio calls 15:45 to 17:45, storm at 18:00, the huddle at 19:30, the three night searches 00:00 to 04:45, the 11 May rescue attempts, 13 May helicopter, 23 May. It is a tertiary source built mostly on the two rival participant books and other memoirs.
2. **Wikipedia, 1996 Mount Everest disaster** — https://en.wikipedia.org/wiki/1996_Mount_Everest_disaster
   Narrative, the "Causes of the disaster" list (weather, turnaround not enforced, rope bottlenecks, oxygen plan, commercial pressure), the supplementary-oxygen dispute with the lead guide's own published explanation, radio problems, the storm-forecast claim, the pressure/oxygen estimate, fatality list with altitudes.
3. **Himalayan Database, expedition record EVER-961-15 (Adventure Consultants)** — POST `ExpList=EVER961151996` to https://www.himalayandatabase.com/scripts/getexprecrd.php
   Contemporaneous material: interview notes of 12-17 May 1996, a base camp letter written on 11 May while the rescue was in progress, and a base camp guide's statement of 13 May. Gives 23:30 start, rope delay "from S Summit up", wind and plume by the South Summit, 2:15 p.m. summit for the leader, 4:15 p.m. oxygen call, 5:45 p.m. last transmission, 8:30 p.m. base camp coordination, 4:45 a.m. radio call, 21 then 10 people above the Col, rescue high point, all teams but one stopping to help. Parts are early and were later superseded (see conflicts).
4. **Himalayan Database, EVER-961-13 (Mountain Madness)** — POST `ExpList=EVER961131996`
   Midnight start, snowfall at 4 p.m. and storm about 5 p.m., the leader's radio call "c. 3:15 pm", his condition and the sirdar's account of leaving him, roles on summit day (one guide fixing rope at the front, the leader at the rear to enforce the cut-off time), cause of death recorded as cerebral oedema.
5. **Himalayan Database, EVER-961-01 (Taiwanese expedition)** — POST `ExpList=EVER961011996`
   00:30 start, 3 p.m. summit, bivouac at 8300 m, Sherpa descending at 7:30 p.m., frostbite injuries.
6. **Himalayan Database, EVER-961-10 (Indo-Tibetan Border Police, north side)** — POST `ExpList=EVER961101996`
   Late 8:00 a.m. start, four of seven turning back at 8500 m, strong doubt that the summit was reached, withdrawal of the charge against the Japanese team.
7. **Himalayan Database, season expeditions report, Everest spring 1996** — POST to https://www.himalayandatabase.com/scripts/seasexp.php
   The 30 expeditions of the season with routes, summit counts and deaths; used to find the record ids.
8. **Wikipedia, 1996 Indo-Tibetan Border Police expedition to Mount Everest** — https://en.wikipedia.org/wiki/1996_Indo-Tibetan_Border_Police_expedition_to_Mount_Everest
   North-side note only. Two key paragraphs carry citation-needed tags.
9. **ExplorersWeb, "1996 Everest Tragedy, 30 Years Later"** — https://explorersweb.com/1996-everest-tragedy-30-years-later/
   Storm chronology (cloud by 3 p.m., storm at 5 p.m., winds over 100 km/h), rope and turnaround factors, lack of coordination between teams, what changed afterwards, the north-side summary.
10. **ExplorersWeb, "Weekend Warm-Up: Revisiting the 1996 Mount Everest Disaster"** — https://explorersweb.com/weekend-warmup-revisiting-1996-mount-everest-disaster/
    Quotes from a 1996 television interview with the Adventure Consultants guide: the split of the huddled group was a group decision; the two clients found on the Col were judged too close to death to move.
11. **BMJ 2008 mortality study, "Mortality on Mount Everest, 1921-2006: descriptive study"** — https://pmc.ncbi.nlm.nih.gov/articles/PMC2602730/
    Source for the summit-time lesson: median summit time 09:00-09:59 for survivors against 13:00-13:59 for those who died; 56% of deaths above 8000 m during descent from the summit; fatigue and falling behind as early features; weather a factor in 25% of May deaths. It does not mention 10 May 1996 specifically.
12. **PMC review of Everest meteorology (PMC3707097)** — https://pmc.ncbi.nlm.nih.gov/articles/PMC3707097/
    One paragraph on this storm: a summit pressure drop of similar size to an earlier ~10 hPa event, and wind chill near winter values.

Also read but not cited, because the page URL itself contains a person's name: Wikipedia biography pages of several participants, and an ExplorersWeb piece on a later dispute about one of the books. Points seen only there and therefore left out of the JSON: one biography gives about 4:30 p.m. for the last client's summit and about 5:30 p.m. for the oxygen call; another gives radio calls at 4:30 and 4:41 p.m.; another says two (not four) Sherpa went out on the morning search of the Col; another says five of eight Adventure Consultants clients had turned back by noon.

## Refused or empty

- publications.americanalpineclub.org: every article URL redirects to americanalpineclub.org, which the proxy refused. The AAJ 1997 pieces cited in the Himalayan Database records were not read. Not retried.
- www.alanarnette.com and www.8000ers.com: nothing specific to this event was found through site search; not cited.
- pubmed.ncbi.nlm.nih.gov: used only to locate the PMC copy of the BMJ study.

## Conflicts between the sources

| Point | Version A | Version B |
|---|---|---|
| Adventure Consultants start | 23:30 on 9 May (timeline; Himalayan Database) | shortly after midnight (main article) |
| Turnaround time | 2 p.m. (both Wikipedia articles, ExplorersWeb) | 1 p.m. "in some sources" (timeline) |
| Balcony delay | almost an hour, cause unclear (main article) | "accounts differ" on its size (timeline) |
| Second rope delay | an hour at the Hillary Step (main article) | an hour "from S Summit up" (Himalayan Database) |
| Adventure Consultants leader on summit | soon after 2:30 p.m. (timeline) | 2:15 p.m. (Himalayan Database) |
| Last client on summit | 4:00 p.m. (timeline) | leader calling for oxygen from the top of the Hillary Step at 4:15 p.m. (Himalayan Database letter); "even later" than 15:45 (main article) |
| Mountain Madness leader on summit | 15:45 (main article; timeline has the radio call at 3:45) | radio call c. 3:15 p.m. (Himalayan Database) |
| Taiwanese leader on summit | 3 p.m., before the Mountain Madness leader (Himalayan Database) | after 15:45 (main article) |
| Guide climbing back from the South Summit | attached to the 4:30 p.m. call (timeline) | 17:30 (main article); early Himalayan Database notes instead place him near Camp 4 with tracks toward the Lhotse Face |
| Storm onset | snow 15:00 (main article); snow 4 p.m. (Himalayan Database) | storm 5 p.m. (ExplorersWeb, Himalayan Database); 18:00 (lead guide via main article; timeline) |
| Forecast | forecasts reached the leaders (main article, citing one author) | storm "blew in unannounced" (ExplorersWeb) |
| Group reaches Camp 4 | about midnight (both Wikipedia articles) | 1 a.m., after a clearing at 12:30-1:00 (Himalayan Database) |
| Distance of the huddle from camp | about 400 m (Wikipedia) | 300 m (ExplorersWeb, 2026); "500m above Camp 4" (ExplorersWeb, weekend piece) |
| Frostbitten client walks into camp | 4:30 p.m. on 11 May (timeline; "next afternoon", ExplorersWeb) | "c5:00 am" in one Himalayan Database line, which sits beside "almost 20 hours" in the open in the same record |
| People on the route | 33 (Wikipedia) | 30 (ExplorersWeb) |
| Mountain Madness on 6-7 May | Camp 1 on 6 May, Camp 2 on 7 May (timeline) | bypassed Camp 1, two nights at Camp 2; leader went down from Camp 2 with the sick client (main article) |
| Leaders, guides and clients among the 33 | twenty-two (timeline) | twenty (main article) |
| Mountain Madness sirdar's radio | he and the leader carried the team's only radios (timeline) | no company-issued radio; carried a small one owned by a client (main article) |
| Last Adventure Consultants client on summit (further versions) | leader still on the summit at 2:30 p.m. waiting for him (base camp letter, Himalayan Database) | listed among those who summited between 1:30 and 2:30 p.m. (base camp statement of 13 May, Himalayan Database) |
| North-side party | seven set out, four turned back (Himalayan Database) | six-man attempt, three turned back (Wikipedia expedition article) |
| North-side summit | claimed by radio (Wikipedia) | probably stopped at about 8700 m (Himalayan Database; Wikipedia citing a south-side author) |

Internal inconsistency worth knowing: the main article's cause list says the blizzard "hit in full force on 11 May" while its own narrative and every other source have it in full force on the evening of 10 May.

The Himalayan Database notes for the Adventure Consultants record were taken within days of the event and contain statements later accounts replaced (the lost guide being seen at the Col; the last client's position). They are recorded under `disputed`, not in the timeline.

## Gaps that limit a replay

- No fetched source gives positions between the Balcony and the South Col for the descending group between 17:30 and 19:30.
- No clock time for the Hillary Step rope fixing; it lies between about 11:00 and 13:07.
- No hour-by-hour weather record. Wind speeds are single figures from different accounts.
- Oxygen: only "three bottles, 18 hours" and individual run-out incidents; no flow rates.
- The storm analysis that would give modelled wind, temperature and pressure through 10-11 May was not on an allowed host.

## Independent check (2026-12-29)

Done by a second agent that re-fetched every cited page and compared each entry with it.

- Pages re-fetched: 12 (the two Wikipedia articles on the event, the Wikipedia article on the north-side expedition, four Himalayan Database expedition records, the season report, two ExplorersWeb pages, two PMC articles). The first request for the Wikipedia timeline returned HTTP 429 and succeeded on one retry after a pause. The two PMC pages returned a browser-check page on the first request and the article on the second.
- Quotes: all 371 quotes in the researcher's file were found verbatim. The file now holds 414 quotes, all re-checked by script.
- Names: none in the timeline, factors, lessons or quotes. One `notFound` line named a website by its owner; reworded.
- Removed: nothing.
- Timeline, 9 of 86 entries corrected:
  - 6 May start and the leader's escort of the sick client: the main article's different version (Camp 1 bypassed; descent from Camp 2) added.
  - 9 May 22:00: "the wind drops and the sky clears" changed to what the source says (weather improved, stars visible).
  - 13:07 summit: quote added for the second summiter.
  - Guide climbing back from the South Summit: "not seen again" replaced, because the main article has the leader reporting that the guide reached him.
  - Evening search at Camp 4 and the first night search: "able" changed to "willing" / "willing or able", as the sources have it.
  - 11 May wind: "interviewed four days later" changed to the record's own date (telephone, 15 May); certainty set to approximate because the record says only "that evening".
  - 12 May: reworded. The timeline has climbers at Camp 4 woken to descend on the morning of 11 May, so "survivors leave on 12 May" was too broad; the base camp letter about a rescue from Camps 2 and 3 was written on 11 May.
- Decision points, 8 of 10 corrected: removed statements no source makes (the client "hoped his vision would improve in daylight"; "the ridge above had no rope yet" as a reason for the 11:40 turnaround; "the leader did not survive to confirm it"); "a senior guide of the same company" changed to "a New Zealand guide who was at base camp", which is all the fetched pages say; the morning search on the Col now records both versions (found near death and left; reported dead); quotes added where the text relied on a page without quoting it.
- Factors, 3 of 17 corrected: "rivalry between the two companies" is "between the two expedition leaders" in the source; the sirdar's reply is now given as he gave it rather than as "disputed the fatigue explanation"; the oxygen/pressure factor now cites the review for the pressure drop and notes the article's analysis is of conditions on 11 May.
- Lessons, 6 of 12 corrected: the five BMJ-study lessons now each begin by saying they are general findings of a 1921-2006 population study that does not discuss this day; the cerebral-oedema lesson was rewritten to the authors' own wording (they speculate; the earlier text said confusion and loss of coordination "may be the first signs"); the weather lesson now gives its period (May 1975-2006) and denominators.
- Disputed, 6 of 17 points changed, 7 versions added (now 56): two more versions of the last client's summit time from the Himalayan Database letter and statement; the summit-departure version corrected to say whom the source names (the team's sirdar); three smaller conflicts between the two Wikipedia articles added; the Indian expedition's original accusation now has its Himalayan Database quote. An inference ("which implies an earlier summit or a different sequence") was removed.
- North-side note: seven-man (Himalayan Database) versus six-man (Wikipedia) party recorded.
- `notFound`: the 33-versus-35 count, which was in the researcher's report but missing from the JSON, added.

Still open after the check:

- The five BMJ lessons are stated by the study, but applying them to this event is the researcher's link, not the study's. They are labelled, not removed.
- Several items rest on a single tertiary source (the Wikipedia timeline, which says all its times are approximate). Odd-minute times (09:58, 13:07, 13:12, 17:14, 19:05) are marked "reported" on that basis only.
- The points listed above from Wikipedia biography pages were not re-read in this check and are not in the JSON.
- `northSideNote` and the `note` field on Himalayan Database sources are outside the stated JSON shape; a strict loader may need to allow them.
- publications.americanalpineclub.org was not retried.

