# Manaslu, 23 September 2012 — working notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The quotes that this file says were checked word for word against the pages were later taken out of the case file for these five sites; the checks and their dates stand. Quotations from Wikipedia and other open sources stay.

Case file: `summit8000/data/cases/manaslu-2012-september.json`

Roles and team names only; no individual names are recorded here or in the case file. Every quote in the case file was machine-checked as an exact substring (whitespace-normalised) of the text of the fetched page it is attributed to.

## How the Himalayan Database (HDB) records were read

HDB expedition records have no GET URL. They were fetched by POST:

- Expedition list for the season: `POST https://www.himalayandatabase.com/scripts/peakexp.php` with `Peak_ID=MANA`, `Pk_Year1=2012`, `Pk_Year2=2012`, `Season=3`. Returns 54 autumn 2012 expeditions with ids MANA-123-01 to MANA-123-54.
- One expedition record: `POST https://www.himalayandatabase.com/scripts/getexprecrd.php` with `ExpList=MANA123NN2012` (NN = two-digit expedition number). Posting `Exp_ID=` to that script returns "No expedition specified"; the `ExpList` value comes from the intermediate `getexplist.php` form.
- In the case file these sources are written as the script URL plus a fragment naming the POST body, e.g. `.../scripts/getexprecrd.php#POST:ExpList=MANA123022012`. The fragment is a label, not something a browser can follow.
- Most numeric fields (member counts, dates, summit time) are form-input values, not page prose. Team sizes in the case file come from those fields ("Total Mbrs", "Hired AbvBC").

All 54 records were fetched; about 25 are cited.

## Pages read and what each established

### HDB seasonal narrative, "Autumn 2012: Numerous Victims of One Avalanche on Manaslu"
`https://www.himalayandatabase.com/downloads/EAH%20Seasonal%20Stories.pdf` (PDF, pp. 401-402; converted with pdftotext)

- Time 4:30 am on 23 September; serac from a ridge above caused a slab avalanche; eleven died.
- Air blast: destroyed one team's tents in the next lower camp; another team's tents moved five metres with climbers inside; injuries include a fractured vertebra and one climber swept 300-400 m into a crevasse.
- The Himex leader's view: avoidable or could have been minimised; same path as an earlier avalanche before teams arrived; new snow; tents 200 m to the right would have been safer; with so much snow nobody should have been at that height. This is the only source found that states a camp-placement lesson about this event directly.
- 47 expeditions filled the north-east face because Tibet was closed (22 teams the previous autumn). The narrative does not say crowding caused the deaths.
- The spring 2014 narrative (same PDF, pp. 410-411; corrected from "spring 2013" at verification) says that after the avalanche two Sherpa led about 50 Sherpa to base camp and demanded that all teams stop climbing, and were not obeyed. No date; not put in the timeline.

### HDB expedition records (by expedition id)

- **MANA-123-02 Amical Alpin (German-Austrian)**: planned its Camp 3 at 7400 m (normal Camp 4 site), never got there; its second camp at 6730 m was the normal Camp 3 site, occupied 22 Sept; hit at 4:00 am; one member killed; leader cut out of buried tent unharmed; three injured; one evacuated by helicopter from Camp 2. Eleven dead, from about six teams; ice fell from the North Ridge.
- **MANA-123-17 Expes.com (French-led)**: day-by-day 12-22 Sept; not enough room at Camp 3 so Sherpa went down (all survived); 4:30; avalanche from 7500 m; 11 killed at Camp 3; three injured rescued from Camp 2, others taken from base camp. Camp list gives the team's C2 at 6800 m and C3 at 7300 m, which does not fit the other accounts (see conflicts).
- **MANA-123-28 Spanish**: member and Sherpa in one tent; tent carried to 6000 m (Accidents field) or Sherpa carried to C2 (Route Details); member died, Sherpa uninjured.
- **MANA-123-41 Italian**: Camp 3 at 6700 m established 22 Sept by three members; 4:00 with 4:45 am in brackets; a member and a Sherpa buried 1.5 m, found dead after two hours of probing; all tents at their Camp 2 (6200 m) destroyed by blast, nobody hurt.
- **MANA-123-42 ski expedition (French-American-British)**: Camp 3 pitched at 6800 m on 22 Sept by the team's two Sherpa, who descended to base camp the same day; three members slept there; two died (missing); survivor swept 300-400 m into a crevasse, not buried; descended on oxygen; flew out of Samagaon on the 26th.
- **MANA-123-39 Himex**: the leader's camp-placement view (same wording as the narrative); visited Camp 2 on 14 Sept, base camp on the 15th, stayed in base camp during the heavy snowfall; started up 26 Sept; C3 27 Sept (6916 m), C4 29 Sept (7439 m); summit 30 Sept by nine members and 11 Sherpa; leader stayed at base camp throughout.
- **MANA-123-48 Altitude Junkies**: no damage to the team, but blast moved tents five metres with members inside; several members left on 25-26 Sept; summit push 1 Oct: left C4 2:00 am, top 8:00-9:45 am, C3 by 1:00-4:00 pm, base camp on the 2nd.
- **MANA-123-05 Alpine Ascents** and **MANA-123-04 IMG**: leaders went to about 6500 m / a few hundred metres above Camp 2 on the 23rd to help; both teams abandoned due to avalanche danger.
- **MANA-123-03 Jagged Globe**: all members descended to base camp on 22 Sept (no reason given); abandoned due to avalanche danger.
- **MANA-123-06 Malaysian**, **-13 Swedish**, **-16 Adventure Peaks**: blast effects at Camp 2 (tent rolled four times; hit at breakfast, wind and noise for three minutes; equipment lost).
- **MANA-123-14 Somos Ecuador**: tent and summit gear left at Camp 3 site 16 Sept; turned back from Camp 1 on 21 Sept because of too much snow; at base camp on the 23rd; nothing left at Camp 3 site on the 26th; summit 30 Sept 7:10 am after leaving C4 at 2:30 am.
- **MANA-123-08 Objective 8000 (French)**: five days of snow and rain from 14 Sept; leader heard many avalanche noises in the days before and that night; left Camp 1 at 6 am on the 23rd, reached destroyed Camp 2 around 9 am.
- **MANA-123-22 Poles on Manaslu**: the leader's published account, pasted into the record. Bad-weather period with snow and rain, then good weather; minimal snowfall one or two nights; climbers felt safe; few signs; Camp 3 of 20-25 tents; 30-35 people taken; avalanche at 5 am; call for help about half an hour later; first helicopters 8:00-8:30; meeting with Sherpa and decision to send a group of experts; criticism of rescue organisation (payment asked first; helicopters stationed far away); his call for a professional helicopter rescue in the Himalaya.
- **MANA-123-37 French guide and client**: client left before the avalanche because the guide could not guarantee snow stability above 6500 m (date not given, so not in the timeline); guide's view on predictability of snow conditions; searched for the dead on the 23rd and 24th; six mountain guides were among those taken; fixed ropes above Camp 2 destroyed.
- **MANA-123-45 second Italian team**: Camp 3 at 6790 m pitched and slept in on 21 Sept, back to base camp next day. (Its camp-list field shows C3 dated 24/09, which conflicts with the prose; the prose date was used.)
- **MANA-123-52 Canadian team**: one member carried gear to Camp 3 on 22 Sept and did not stay.
- **MANA-123-11 Canada Manaslu**, **-33**, **-20**, **-10**, **-46**, **-47**: supporting detail (helpers from Camp 1; 80 per cent of teams left; a climber acclimatised to 6700 m on 21 Sept; heavy snowfall from 1 Oct; a team that reached Camp 3 only five days later). Record -20 says one of its members was at Camp 3 with the ski-team survivor, and elsewhere that he did not sleep at Camp 3 on the 22nd; left out of the timeline because the record contradicts itself.
- **MANA-123-49**: a separate later disappearance of a solo climber above Camp 2 in early October; not part of this event and not in the timeline (mentioned only in a notFound remark, to separate it from the twelfth death reported by the blog).

### Blog coverage, 23 September 2012 (updated to "Update 5: Summary")
`https://www.alanarnette.com/2012/09/23/avalanche-kills-many-on-nepals-manaslu/`

- Summary: serac above Camp 3 at 7400 m; slab avalanche; Camp 2 hit by wind blast; about 4:45 am; debris 7400 m to 6300 m; rescue from Camps 1 and 2; Himex leader as de facto co-ordinator calling Kathmandu; B3 helicopter arrived 9:45; 18 flights, 14 evacuations; 31 caught; 8 bodies recovered, 3 missing; heavy snow the previous week, 6 feet of new powder in some reports.
- First report: 4:30 am; 9 dead, 6 missing; at about 7000 m; about 25 climbers in the area; 30 teams, about 231 members; teams locked in base camps by heavy snowfall the previous week.
- Quotes the Altitude Junkies leader's first-person report from Camp 2 (4:30 am; all eight tents destroyed; crevasse protected camp from debris but not blast; injured Sherpa from Camp 3 reached Camp 2, and the leader writes that priority was given for that evacuation over stable Camp 3 survivors; remaining bodies removed next day by three helicopters).
- Quotes the ski-team survivor's telephone account, relayed in a report stamped 2:21 pm on the 23rd with no time zone stated (4:45; 25 tents at Camp 3 all destroyed; slept with transceivers on; searched; three searches, called off in fog; serac fall 600-700 m across).
- Relays a size estimate of 300 m wide by 1000 m long.
- The author's own comment: this is a risk of climbing, and neither crowds nor neglect is the cause.

### Blog round-up, 10 October 2012
`https://www.alanarnette.com/2012/10/10/climbing-news-everest-fallpush-manaslu-summits-and-deaths-and-more/`

- Gives the toll as 12 by then, one more having died in hospital. Summits by teams that stayed: Himex 20, Altitude Junkies 15.

### Blog post, 26 September 2022
`https://www.alanarnette.com/blog/2022/09/26/autumn-2022-himalayan-season-manaslu-avalanche-injuries-and-one-death/`

- Restates the 2012 summary with 11 dead; says that many operators have stayed away from Manaslu since because of avalanches.

### ExplorersWeb retrospective (2026)
`https://explorersweb.com/revisiting-manaslus-two-worst-avalanches-1972-and-2012/`

- Camp 3 in its usual location at 6700-6800 m, straight under the hanging ice of the North Ridge; teams moved up after waiting out a storm; half a dozen expeditions at Camp 3; many Sherpa sent down to make room; 4:30 am; serac at about 7500 m; 11 dead; 54 autumn teams of 67 that year; camps half-way up under ice and loaded slopes. Largely a restatement of the HDB records.

### ExplorersWeb route guide
`https://explorersweb.com/manaslu-a-climbers-guide/`

- Camp 3 placement practice (the small col to the right, out of the way of avalanches); avalanche danger above Camp 3 especially after storms. General guidance, not about 2012 specifically.

### Wikipedia, Manaslu (raw wikitext)
`https://en.wikipedia.org/w/index.php?title=Manaslu&action=raw`

- Eleven killed on 23 September 2012; five rescued. No dedicated article exists (404).

## Conflicts between sources (all recorded under "disputed" in the case file)

1. **Time**: 4:00 (HDB Amical record), "4:00 [4:45]" (HDB Italian record), 4:30 (narrative, French-led record, Camp 2 leader, ExplorersWeb), 4:45 (ski-team survivor, blog summary), 5 am (Polish leader). Timeline uses 04:30 marked "disputed"; the survivor's own account is entered at 04:45.
2. **Deaths**: 11 (HDB, ExplorersWeb, Wikipedia, 2022 blog) against 12 (10 October 2012 blog). The twelfth is not identified anywhere read.
3. **Release height**: 7400 m against about 7500 m; first report said the 7000 m level.
4. **People and tents at Camp 3**: 31 caught; 30-35 taken; 25 tents; 20-25 tents; about 25 climbers. No source gives a count by team.
5. **Teams on the mountain**: 54 (HDB list), 47 (HDB narrative), 30 teams and 231 members (blog), 25 expeditions and 200 people (Polish leader).
6. **Avoidability and crowding**: the Himex leader says avoidable by placement and by not being there in that snow; the blog author says not crowds or neglect; the Polish leader says few signs. No source read states that crowding caused the deaths; the link the sources make is that the Tibet closure put many more teams on the route, and that one team sent its Sherpa down for lack of room.
7. **Warning signs**: "few signs" against avalanche noise in preceding days, an earlier avalanche on the same path, and one team turning back on 21 Sept for too much snow.
8. **First helicopter**: 9:45 against 8:00-8:30.
9. **Size**: 300 m by 1000 m against a serac fall 600-700 m across.
10. **Altitude Junkies Camp 2**: HDB "no damage", tents moved five metres; the leader says all eight tents destroyed.
11. **French-led team's Camp 3 altitude**: 7300 m in its HDB camp list against 6700-6800 m elsewhere.
12. **Spanish team's tent**: carried to 6000 m or to Camp 2 (both in the same HDB record).

## Route file mapping

- Waypoint ids used: `bc`, `c1`, `c2`, `c3`, `c4`, `summit`. Teams numbered their camps differently (the Amical team's "C2" is at the normal Camp 3 site), so the place description gives the team's own label and altitude.
- The serac release point has no waypoint: `waypointId` null, 7500 m, with both reported heights in the description.
- The research-foundation note that Camp 3 was at about 7400 m is not supported: 7400 m is the reported height of the serac release; Camp 3 was at 6700-6800 m.

## Ordering note for the timeline

Entries are in narrative time order. Date-only entries on 23 September follow the 04:30/04:45 entries because they describe what happened afterwards; a plain string sort would put them first.

## Not found / not reachable

- American Alpine Journal coverage (the publications site search redirects to a host outside the allowed list; web search found no AAJ article on this event).
- Any peer-reviewed study or formal accident report (PubMed: no results).
- The Himex newsletter, Altitude Junkies dispatch, French-led team report, and the original magazine and video reports (hosts outside the allowed list); used only as quoted by the pages above.
- Daily snowfall measurements, forecasts available to teams, slope or crown measurements.
- A per-team head count for Camp 3 that night; who chose the site; when the earlier avalanche on the same path happened.
- Clock times for most rescue steps.
- The time zone of the "2:21 pm" stamp on the relayed telephone report.

## Independent verification (re-fetch of cited pages)

All 30 cited pages were fetched again (five blog/article pages, the Wikipedia raw text, the seasonal-stories PDF, the season expedition list and 22 expedition records by POST); the 2022 blog URL answers with a redirect to the same path without `/blog` and was followed. Every one of the 214 quotes was found on its page, and each entry was then read against the surrounding text for date, team, place, time and units. No individual names were found in either file.

Changes made to the case file:

- Summary: "a helicopter flew 18 flights" changed to "18 helicopter flights ... were reported"; the source does not say one aircraft flew them all.
- Timeline, Himex acclimatisation trip (14 Sept): note added that the same record's camp list dates the team's Camp 2 to 13 September.
- Timeline, injured Sherpa at Camp 2: the source says that the leader was put first for evacuation, before the stable Camp 3 survivors; the entry no longer says who was prioritised beyond that.
- Timeline, telephone report from base camp: the 14:21 clock time was removed (date only, "approximate"), because the stamp is the relaying reporter's and its time zone is not stated.
- Decision points: the phrase "rather than a general ascent" was removed from the post-avalanche meeting (not in the source); the camp-occupation decision gained one sourced item (a French team leader had discussed the danger of the new snow cover with the ski team's leader).
- Weather summary: the dates "21-22 September" were removed from the Polish leader's statement, which gives none.
- Factors: "climbers were asleep" removed (sources state it as a circumstance, not as a contributing factor; it remains in the timeline). The crowding, moving-up and Camp 3 space factors were reworded to what the sources say ("together" and "which determined who was in the camp" were not in the sources), and the same-path observation is now attributed to the Himex leader.
- Lessons: the Camp 2 crevasse/air-blast item was removed as a lesson (the leader reports it as an observation; it remains as a factor). The route-guide item now says the guide is general and does not discuss 2012.
- Not found: the seasonal narrative with the "about 50 Sherpa" demand is spring 2014, not spring 2013.

Nothing was moved to "disputed"; the twelve disputed points were each confirmed against their pages.

