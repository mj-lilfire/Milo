# K2, 1-2 August 2008: working notes

Case file: `summit8000/data/cases/k2-2008-august.json` (36 timeline entries, 7 decision points, 8 factors, 3 lessons, 10 disputed points, after the independent check).

Individuals are referred to by role and team throughout. Three Wikipedia biographies are cited by page id (`?curid=`) so that the URL carries no personal name; each was fetched at that URL.

Every quote in the JSON was checked by script as an exact substring of the fetched page text (footnote markers removed, whitespace collapsed).

## How well sourced this case is

Thin. Nearly the whole sequence rests on one tertiary page, the English Wikipedia article on the event, which itself summarises news reports, a participant blog, and five books. No primary account, expedition report or accident analysis could be fetched from the allowed hosts. Treat the timeline as "as summarised by Wikipedia" until someone checks it against the books or the original 2008 dispatches.

Only four clock times are given by the pages read: 03:00 start from Camp IV, 08:00 climbers moving through the Bottleneck (the fall that follows has no separate time, so that entry is now marked approximate), 15:00 first summit, 22:00 on 3 August arrival at base camp. Others in the JSON are marked approximate and say why (17:00 is "two hours after" the first summit; 20:00 is "some as late as 8 p.m."; 20:30 is nightfall, not the ice fall; 00:00 is "around midnight"; 12:00 is "just after noon"). Everything else is date-only.

## Pages read and what each established

1. https://en.wikipedia.org/wiki/2008_K2_disaster (also read through the API extract of the same page)
   - Whole sequence: arrival at Camp IV on 31 July; joint summit plan; rope fixing before midnight; lead high-altitude porter descends ill; 03:00 start; ropes placed too low and none for the traverse; two turn-backs citing late summit and ice-fall exposure; 08:00 fall of a Serbian team member; fall of a French-team porter during the body recovery; first summit at 15:00; late summits to about 20:00, 18 summiters; first serac fall after dark cutting all fixed lines; descents in the dark; bivouac above the traverse; entangled Korean team climbers; second, third and fourth ice falls on 2 August; Norit leader's solo descent and second night out; base camp at 22:00 on 3 August; helicopter evacuation on 4 August.
   - Fatalities table: 11 deaths with place and cause as the article gives them.
   - "Uncertainties" section: source of most of the disputed points.
   - Weather: no summits in June or July; ten groups waiting; move to Camp IV on forecasts of improvement.
2. https://en.wikipedia.org/?curid=18829637 (biography of the Irish member of the Norit team)
   - About 24 people at Camp 4 on 1 August.
   - Norit expedition leader's statements from hospital: poor preparations, ropes laid in the wrong places, agreements between teams not kept, one team brought half the rope it was meant to.
   - Claim by climbers that a team leader did not set lines as others believed agreed.
   - "At least seventeen climbers were believed to be trapped by the serac".
   - Memorial fund for first-aid and climbing training for high-altitude porters.
3. https://en.wikipedia.org/?curid=19293116 (biography of a member of the American-led team)
   - The American-led International K2 expedition had eight members; one, a Sherpa, summited.
   - Two members turned back at 8,000 m early on 1 August.
   - Falling ice named as the main reason for the majority of deaths.
   - Calls the event the second most devastating in K2 history (the main article says the worst).
4. https://en.wikipedia.org/?curid=45323183 (biography of the solo Spanish climber)
   - He summited solo from Camp III, first that day, and descended before the ice falls; left while others were still discussing the fixed ropes.
5. en.wikipedia.org page id 66148595 (biography of the French team's high-altitude porter; read, not cited in the JSON)
   - Summited without supplementary oxygen on 1 August; died near the Bottleneck on 2 August.
6. https://en.wikipedia.org/wiki/Bottleneck_(K2)
   - Couloir about 400 m below the summit, about 8,200 m, 50-60 degrees, about 100 m traverse under the seracs; "the most dangerous part of the route"; the Abruzzi and Cesen routes both pass it.
7. https://en.wikipedia.org/wiki/List_of_deaths_on_eight-thousanders (read, not cited)
   - Dates and causes for the 2008 K2 deaths consistent with page 1; one death dated "1/2 August".
8. https://en.wikipedia.org/wiki/K2 (read, not cited)
   - "Between 1 and 2 August 2008, 11 climbers from several expeditions died during a series of accidents, including several icefalls in the Bottleneck."
9. Biographies of two members of the Norwegian team, en.wikipedia.org page ids 4888392 and 18745159 (read, not cited)
   - Two Norwegians summited on 1 August; the third died on descent on 1 August in the ice fall; restates the 08:00 fall.
10. https://en.wikipedia.org/wiki/The_Summit_(2012_film) (read, not cited)
   - Documentary with reconstructions; four Sherpa who were on the mountain took part.
11. https://explorersweb.com/what-will-happen-on-k2-this-season/
   - "crowds, delays, slow progress", then a piece of the Great Serac broke off; ropes cut as night fell; further avalanches next day; 11 dead and three seriously injured.
   - General point that speed under the serac is impossible with a queue on the ropes.
12. https://explorersweb.com/sure-enough-crowds-of-rookies-on-k2/
   - The collapse took away the fixed ropes and left the choice of descending unroped in the dark or waiting in the danger zone; another collapse next day; critics blamed numbers and reliance on personal Sherpa or guides.
13. https://explorersweb.com/italian-climber-accused-of-fake-summit-claims/ and https://explorersweb.com/crowded-kangchenjunga-like-a-little-everest-this-spring/ (read, not cited)
   - One-line mentions only; the first says climbers were left stranded "at 8,500m".
14. https://pmc.ncbi.nlm.nih.gov/articles/PMC6334742/ (read, not cited)
   - One paragraph: the Norit Sherpa member summited, descended through the night after the lines were cut, then went back up repeatedly on rescues.
15. Three pages on a mountaineering blogger's site, one of the allowed hosts (read by the researcher, not cited; the URLs are not written out because the hostname is a person's name): a 2016 post on K2 and Everest, a 2020 post on winter K2 by the Abruzzi route, and the site's K2 FAQ
   - Eleven deaths in 2008; the Norit Sherpa member credited with saving three lives. No sequence detail.

## Could not be read

- publications.americanalpineclub.org: every article URL answers 301 to americanalpineclub.org, which is not an allowed host. Search results show an AAJ 2009 Pakistan overview (said to give 17 summiters from six teams, 74 climbers from 10 expeditions) and AAJ reviews of three of the books. None was read; none is used.
- explorersweb.com 2008 reporting: the old news.php URLs return 404. Search results quote the Norit Sherpa member's contemporary account (serac fall "around 8-9 pm", about 200 m of fixed line and anchors swept away) and a Norwegian team account (emergency lightweight rope used on the traverse, Camp 4 reached between 23:00 and midnight). Not fetched, so not used. These would be the first things to add if the host or an archive becomes reachable.
- www.himalayandatabase.com: Nepal peaks only; not queried for K2.
- www.8000ers.com: the K2 page URLs tried returned 404.
- en.wikipedia.org rate-limited heavily (HTTP 429). Pages for several other participants and for two of the books either do not exist under the titles tried or were not retrieved.

## Conflicts between the pages

1. Ranking of the event: page 1 "worst single episode in the history of K2 mountaineering"; page 3 "second most devastating"; page 1's own footnote notes 13 deaths in 1986 across seven accidents.
2. Why the ropes were short and misplaced: page 1 attributes it to confusion after the lead porter went down ill; page 2 records claims that a team leader did not set lines as agreed and that one team brought half its rope.
3. Numbers above the Bottleneck: page 2 "at least seventeen ... trapped by the serac"; page 1 "eight people were still above the Bottleneck" at the time of the bivouac. Different moments, so not entered as a dispute, but the two figures should not be merged.
4. The 2 August sequence at the entanglement site (who freed the climbers, where the Irish Norit member went, whose remains were seen, who the fourth climber was, whether photos show the French team's porter above the seracs): all within page 1, which sets the Italian climber's account against the Norit leader's and records two authors' doubts about the photographs. Entered as separate disputed points.
5. Bivouac sequence: Italian climber's version against the Norit leader's, both on page 1.
6. Number of entangled climbers (two Korean members plus a Sherpa, or three plus a Sherpa): page 1, flagged there as unsourced.
7. Page 1 describes the death list entry for the Irish Norit member as "either the second or third serac fall" while its narrative also carries a later book's possibility that he was alive at the fourth.
8. Page 1 says the rescue on 2 August "started in the base camp" although the two Sherpa concerned had been at the Bottleneck around midnight; recorded as written, with the oddity noted in the place description.
9. Altitude of the stranding: page 13 says 8,500 m; page 1 gives no figure. Not used.

## Cautions for whoever builds the replay

- Team routes to Camp IV (Abruzzi or Cesen) are not stated on any page read.
- The UTC offset in the JSON is now 360: the checker fetched https://en.wikipedia.org/wiki/Daylight_saving_time_in_Pakistan, which says "In 2008, DST began on June 1, and was initially set to run through August 31". Which clock the reported times follow is still not stated on any page read; on standard time the offset would be 300.
- Lessons in the JSON are limited to what the pages state. After the check three remain: two from general ExplorersWeb commentary written years later and one participant's view given from hospital. There is no formal analysis behind any of them.
- Team sizes are unknown except for one team.

## Independent check (re-fetch of cited pages)

All seven cited pages were fetched again and every quote in the JSON (134 before the check, 136 after) was found as an exact substring. No individual's name was found in the JSON. No timeline entry was removed; 15 were corrected.

Removed:
- Factor "unclipping from the fixed rope preceded the first fatal fall": the page narrates the sequence but does not call it a contributing factor. It stays in the timeline.
- Lesson "time in the Bottleneck is to be kept as short as possible": a background statement of general practice, not a lesson drawn from this event.
- Lesson "a late summit was recognised as a hazard on the day": this is the two climbers' reason for turning back, recorded as a decision point, not a lesson a source states.
- Lesson about the 2009 memorial fund for porter training: a later action, not a lesson.
- A sentence dating the night-time fall "1/2 August" from a list page that was not cited with a quote.

Corrected:
- utcOffsetMinutes 300 to 360 (see cautions).
- "American-led team" to "American team" throughout: the pages say "an American team" and "the American group".
- Korean team label: the page names a "Korean B team" but no "A team".
- Camp IV arrival on 31 July no longer lists the solo Spanish climber (he came up from Camp III during the night) or the Italian pair (not stated).
- Rope fixing, the lead porter's descent, the 03:00 start and the rope redistribution are attributed to the six cooperating teams; the page does not say which teams the rope fixers or the lead porter belonged to. The lead porter's descent is described as the night of 31 July to 1 August.
- 08:00 entry marked approximate: the page gives 8 a.m. for climbers moving through the Bottleneck and then describes the fall without a time.
- The two Sherpa climbers who descended harness to harness: the main page gives neither climber's team. One is listed as a member of the American team's expedition on the second page read; the other's team ("Korean" in the first draft) is not stated on any page read and was removed.
- Place of the entangled climbers changed from "traverse beneath the serac" to "somewhere above the Bottleneck", which is all the page says. The avalanche the Italian climber reported no longer carries the Bottleneck waypoint; the page gives no place.
- "Told a rescue was coming from Camp IV" is now given as the Norit leader's own account ("He claims").
- Helicopter entry: the page says "two injured and frostbitten Dutch climbers" without naming their team.
- Disputed points now distinguish the French climber's own high-altitude porter (unaccounted for on 2 August) from the French team's porter who fell on 1 August, and one point no longer says both men were "last seen alive on 2 August" (the page says the porter was last seen in the later hours of 1 August).
- The three remaining lessons are reworded to say what the source says happened or said, rather than a generalisation.

Still open:
- The main page's 2 August section carries a "needs more citations" notice.
- publications.americanalpineclub.org still answers 301 to a host that is not allowed, so no AAJ report was read.
