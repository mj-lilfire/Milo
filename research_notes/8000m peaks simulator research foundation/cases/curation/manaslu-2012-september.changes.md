# manaslu-2012-september: place / team-place / dispute additions

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The quotes that this file says were checked word for word against the pages were later taken out of the case file for these five sites; the checks and their dates stand. Quotations from Wikipedia and other open sources stay.

Source file read: `/home/user/Milo/summit8000/data/cases/manaslu-2012-september.json` (not edited). 54 timeline entries, order and length unchanged; a round-trip check confirms that stripping the added fields (and restoring the nulled place fields listed below) reproduces the original file exactly.

## Counts

place.certainty:

- stated: 43
- span: 3
- alternatives: 1
- relative: 1
- not-stated: 6

teamPlaces (67 items, one per teamId per entry):

- entry-place: 48
- elsewhere: 0
- not-stated: 19

Teams: 21 located, 2 not located (`all` = teams on the face generally; `heli` = helicopter operator).

disputeAbout set on 11 entries: #19 ['time', 'place']; #20 ['time']; #21 ['time']; #22 ['time', 'place']; #23 ['time', 'outcome']; #24 ['time']; #25 ['event']; #26 ['time']; #27 ['time']; #38 ['time']; #42 ['outcome'].

timeCertainty: no value changed. Every entry marked "disputed" does carry a time dispute (the 4:00/4:30/4:45/5 am avalanche time, or the 9:45 vs 8:00-8:30 first helicopter). Entries #25 and #42 carry non-time disputes (event; outcome) and were already "reported".

## Entries whose place fields changed or were classified as other than "stated"

Index is the 0-based position in timeline[].

- **#12** (2012-09-22) "Three members of the Italian team established their Camp 3 at 6700 m, ..." - certainty `span`; waypointId/altM c3/6800 -> c3/None. Two teams pitched Camp 3 at two stated heights (6700 m and 6800 m) and a third source gives 6,700-6,800 m; the single altM 6800 was the ski team's only. waypointId c3 kept (every option is Camp 3), altM set to null, per-team heights moved to teamPlaces.
- **#19** (2012-09-23T04:30) "A serac fell from the ridge above Camp 3 and set off a slab avalanche...." - certainty `alternatives`; waypointId/altM None/7500 -> None/None. Sources give the release height as 7500 m, 7400 m, or (first report) the 7000 m level, and one gives no height; altM 7500 picked one of them. Now alternatives with altM null.
- **#26** (2012-09-23T04:30) "The air blast hit other Camp 2 sites: all the Italian team's tents at ..." - certainty `span`; waypointId/altM c2/None -> c2/None. Three teams' Camp 2 sites at three recorded heights (6200 m, 6500 m, 6400 m). waypointId c2 kept (every option is a Camp 2), altM was already null; options and per-team heights added. Heights for the Malaysian and Adventure Peaks camps were read on the cited expedition records (re-fetched).
- **#29** (2012-09-23) "The surviving ski-team member got out of his tent and began a transcei..." - certainty `relative`; waypointId/altM None/None -> None/None. Place is given only relative to Camp 3 (swept down 300-400m); no waypoint or height. Fields unchanged (already null), certainty set to relative.
- **#30** (2012-09-23) "According to the leader of the Polish team, no professional help was a..." - certainty `not-stated`; waypointId/altM None/None -> None/None. The account does not say where the call for help was made; "On the mountain" is a placeholder. Fields unchanged (already null).
- **#32** (2012-09-23) "A meeting was held with the Sherpa after the avalanche to decide wheth..." - certainty `not-stated`; waypointId/altM None/None -> None/None. The account does not say where the meeting was held. Fields unchanged (already null).
- **#33** (2012-09-23) "Rescue started with climbers going up from Camps 1 and 2. The Alpine A..." - certainty `span`; waypointId/altM None/6500 -> None/None. The entry covers several rescuers at different places (to 6500 m; a few hundred metres above Camp 2; Camp 2; up from Camps 1 and 2); altM 6500 was one of them. Now a span with altM null and each team's own place in teamPlaces. The "6580 m" in the description is the IMG record's high-point field, not a stated rescue position; description left unchanged.
- **#38** (2012-09-23T09:45) "A B3 high-altitude helicopter arrived and began evacuating the injured..." - certainty `not-stated`; waypointId/altM c2/None -> None/None. Neither account of the first helicopter's arrival says where it arrived; waypointId c2 came from a separate statement that one injured climber was evacuated from Camp 2 (and the French-led record says others were taken from base camp). waypointId set to null; the Camp 2 pick-up stays in the description.
- **#41** (2012-09-23) "There were 18 helicopter flights that day with 14 evacuations...." - certainty `not-stated`; waypointId/altM None/None -> None/None. The flight count gives no places; "Mountain to Kathmandu" is a summary. Fields unchanged (already null).
- **#43** (2012-09-24) "The remaining bodies were removed from the mountain by three helicopte..." - certainty `not-stated`; waypointId/altM None/None -> None/None. removed from the mountain names no place. Fields unchanged (already null).
- **#44** (2012-09-24) "The guide of a small French team spent the 23rd and 24th searching for..." - certainty `not-stated`; waypointId/altM None/None -> None/None. The record does not say where the guide searched; "Avalanche debris" is not in the quote. Fields unchanged (already null).

All other entries: `certainty: "stated"`, place fields untouched.

## Basis quotes not taken from the entry's own source quotes

Most `basis` strings are substrings of that entry's own source quotes. These are not:

- #18: three members slept there - research notes
- #19: `7000 meter level` - research notes
- #21: its second camp at 6730 m, where others put Camp 3, was occupied on 22 Sept and hit at 4:00 am - research notes
- #26: the site of his camp, 6500 m - read on the cited page, re-fetched for this task
- #26: the site of his camp, 6500 m - read on the cited page, re-fetched for this task
- #26: `C2(22/09,6400m)` - read on the cited page, re-fetched for this task
- #28: his place at C2 early in the morning, and three minutes of wind and noise - read on the cited page, re-fetched for this task
- #29: the survivor's fall of 300-400 m into a crevasse, not buried - research notes
- #33: `went to 6500m on 23 September` - read on the cited expedition record (MANA-123-05), re-fetched for this task; text printed but not saved to disk
- #33: `went to 6500m on 23 September` - read on the cited expedition record (MANA-123-05), re-fetched for this task; text printed but not saved to disk
- #34: the two under 1.5 m of snow, found dead after two hours of search with probes - read on the cited page, re-fetched for this task
- #39: the loss of all eight tents at Camp 2 - read on the cited page, re-fetched for this task
- #40: the informant's place, Manaslu base camp - read on the cited page, re-fetched for this task

Pages re-fetched for checking: HDB expedition records MANA-123-04, -05, -06, -11, -13, -16, -17, -28, -41, -42 (by POST) and the 23 September 2012 blog page. No names from those pages were copied; a scan of the added text against the member lists of the fetched records found none.

## Not settled

- #13, #14, #15, #16: the team is split (part at Camp 3, part going down to base camp). The format allows one teamPlaces item per teamId, so the item places the part the account puts at Camp 3 (`part`) and the description says where the rest went. A replay map will show the whole team at Camp 3 unless it reads `part`.
- #26 Italian team: its Camp 2 tents (6200 m) were destroyed and no one was hurt; the record does not say whether anyone of the team was at Camp 2. Recorded not-stated.
- #33: the description still says "about 6500-6580 m". 6580 m is the IMG record's high-point / camp-list figure for 23 September, not a quoted rescue position; the description was left as it is because only the listed fields may change.
- #31, #37, #38, #41, #43 (`heli`): no account gives the helicopter's position at a time; all not-stated. One record says one injured climber was flown from Camp 2, and the French-led record says others were taken from base camp, but neither is tied to the 9:45 (or 8:00-8:30) arrival.
- #22: the French-led team's own camp list puts its Camp 3 at 7300 m (and Camp 2 at 6800 m), against 6700-6800 m for Camp 3 elsewhere. Marked disputeAbout place; waypointId c3 kept, altM stays null.
- #23: where the Spanish team's tent ended up (6000 m or Camp 2) is recorded as an outcome dispute, not as place alternatives, because the entry's place is where the tent was struck.
- #1: the same record dates the team's Camp 2 to 13 September in its camp list and the visit to 14 September in prose. Left as disputeAbout [] (the event text already notes it); it may be two different things (camp established vs visited).
- #45: place Base Camp is stated only for the "many others" who went down to take stock; where IMG, Alpine Ascents and Jagged Globe were when they decided to leave is not stated (all three not-stated).
- #28: the account has the Swedish climber "having breakfast" when the blast arrived, which sits oddly with a 4:30-4:45 am avalanche; the entry is date-only and was left alone.
- Altitudes carried on some stated places (6800 m for the Ecuadorian Camp 3 site in #4 and #47; 4800 m for base camp where teams' own camp lists give 4600-5200 m) come from the route file, not the account. Not changed.

## Checker corrections

Script checks passed before and after: JSON parses; 54 entries in the original order; time, timeCertainty, teamIds, kind, event and sources identical to the project file; every entry has place.certainty, disputeAbout, and teamPlaces covering exactly its teamIds; "disputed" timeCertainty coincides with "time" in disputeAbout on every entry; no timeCertainty value changed. No personal name in any added string (compared against the member and leadership lists of 15 expedition records and the names in the blog passages used).

Every "stated" place and every entry-place item was read against its quote. Corrections made:

- **#13 ski** basis: the passage was cut off before the verb and so did not say they stayed. Replaced with the full statement of the record, that the three climbing members stayed there for the night.
- **#18 ski** basis: was a research-notes paraphrase ("three members slept there"). Replaced with the same record sentence as #13.
- **#21 Amical** basis: was a research-notes paraphrase, not a quote. Replaced with what the record says (hit at 4:00 am on the 23rd; the Amical C2 stood at 6730 m, where others put C3, and its tents were under the snow), read on the re-fetched record.
- **#29 ski** basis: was a research-notes paraphrase. Replaced with the two quotes that carry it (record: swept down 300-400m into a crevasse and crawled out; survivor: he broke out of the tent and began to search). Placement unchanged (relative, no waypoint or height).
- **#17 Altitude Junkies** basis: the camp-list entry alone only dates the camp. Added the record's statement that several members "reached C2 on the 22nd" (record re-fetched).
- **#14, #15 French-led team**: disputeAbout [] -> ["place"], with the same note as #22. These entries place the team at the same Camp 3 whose height the team's own camp list gives as 7300 m; marking only #22 was inconsistent. timeCertainty untouched ("reported").
- **#7 French-led team**: teamPlaces description added noting that the team's own camp list gives 6800 m for its Camp 2. waypointId c2 and altM null unchanged.

Checked and left as the curator had them:

- #33 Alpine Ascents: the basis went to 6500m on 23 September was reported as read but not saved. Re-fetched and saved (fetch-manaslu-check/MANA123052012.html); the record does say it.
- #4, #47 Ecuadorian Camp 3 at 6800 m: the team's own camp list gives C3 at 6800 m (record re-fetched), so the height is from the account, not only the route file.
- #40: the statement that the informant was in Manaslu base camp is on the cited blog page.
- #26, #28: heights and wording confirmed on the saved records.

Final counts: place.certainty stated 43, span 3, alternatives 1, relative 1, not-stated 6. teamPlaces (67): entry-place 48, elsewhere 0, not-stated 19. disputeAbout set on 13 entries (#14, #15 added): time 9, place 4, outcome 2, event 1. Teams: 21 located, 2 not located.

Still not settled (in addition to the list above):

- #42: the place Camp 3 is "stated" for the eleven deaths, but none of this entry's own quotes names a place; it rests on the French-led record (killing 11 climbers at C3), cited on other entries. The Spanish record has its member carried down to 6000 m.
- #12, #26 use "span" for several teams' camps at different heights rather than for one continuous span; a map reading "span" as a stretch of route would be wrong for these.
- #33 Alpine Ascents record says its leader went to 6500 m "with" the IMG leader, while the IMG record puts its leader some hundred metres over C2; the IMG item carries no altitude.
- Base camp teamPlaces carry the route's 4800 m although teams' own camp lists give 4600-5200 m.

Review fixes, 2026-12-30 (after the honesty review of the Replay view)

- No change to the case file. Entries 14, 15 and 22 (one stated place, with "place" in disputeAbout) are now drawn dashed and said to be disputed.
- Names file: notes on where a spelling was read ("HDB member list", "alanarnette.com") moved out of nameVariants into variantNotes, one per variant, so a variant is a spelling only.
