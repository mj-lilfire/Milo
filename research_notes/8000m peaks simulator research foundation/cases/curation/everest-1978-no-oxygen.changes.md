# everest-1978-no-oxygen: place, team-position and dispute fields

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The quotes that this file says were checked word for word against the pages were later taken out of the case file for these five sites; the checks and their dates stand. Quotations from Wikipedia and other open sources stay.

Output: `/tmp/claude-0/s/254526353871/scratchpad/cases-v2/everest-1978-no-oxygen.json` (30 timeline entries, same order; parses).
Checked against: the Himalayan Database expedition record (fetched again for this pass, Route Details read in full), the case file's own quotes, and the research notes. Every `basis` quote was checked by script as a verbatim substring of the fetched record or of a quote already in that entry's sources. No personal name was added (script count of names equals the original file's, which is zero in our own text).

Nothing was changed except the listed additions and three `place.waypointId` / `place.altM` values set to null (below). No `timeCertainty` value changed.

## Counts

place.certainty (30 entries)

| value | count |
|---|---|
| stated | 24 |
| span | 3 |
| alternatives | 0 |
| relative | 1 |
| not-stated | 2 |

teamPlaces (42 items)

| at | count |
|---|---|
| entry-place | 34 |
| elsewhere | 4 |
| not-stated | 4 |

disputeAbout: 26 entries `[]`; 2 `["event"]` (entries 5, 16); 1 `["time"]` (entry 23); 1 `["time","outcome"]` (entry 21).

Teams: located true for the no-oxygen pair, the first summit team and the cameraman; located false (with locatedNote) for the expedition as a whole, the expedition Sherpas and the later oxygen teams.

## Entries whose place fields changed (index from 0)

| # | time | before | after | reason |
|---|---|---|---|---|
| 6 | 1978-04-23 | waypointId null, altM null | certainty span; one option, altRangeM 6400-7200 | The Sherpa statement says only between C2 and C3. The range is the record's own heights for those two camps. waypointId and altM were already null. |
| 10 | 1978-05-03T08:10 | waypointId null, altM 8500 | certainty not-stated; altM null | The leader's letter gives the 8:10 start but not where from. 8500 m was the top camp carried up the day before, so it was an inferred placement. |
| 19 | 1978-05-08 | south-summit, 8690 | certainty span; waypointId null, altM null; one option, altRangeM 7980-8690 | The entry covers the whole stretch from the South Col to the South Summit with no time; the dispatch says only that they went fast to the South Summit. 7980 is the record's South Col height, 8690 the route file's South Summit height. |
| 22 | 1978-05-08 | south-summit, 8690 | certainty span; waypointId null, altM null; one option, altRangeM 7980-8690 | Descent from under the South Summit to the South Col. The start height of the slide is not given; 8690 is an upper bound only. |

Certainty other than "stated" with no value change: entry 1 is "relative" (half-way in the icefall, no camp or height; already null/null); entry 14 is "not-stated" (already null/null).

## Team positions that differ from the entry place

- 16 (7 May, no Sherpas left at Camp 4): Sherpas "elsewhere", no waypoint. They were told to go down to Camp 2; the statement has them on the way down (meeting the cameraman at the Yellow Band), and does not say they arrived.
- 23 (8 May 14:30): expedition "elsewhere" at Base Camp (those who received the radio message); the pair item covers only the first member down.
- 26 (9 May): cameraman and four members of the next summit team "elsewhere" at Camp 3; the pair at Camp 2.

Not-stated team positions: entry 2 and 4 (the expedition: the letter and the camp list do not say who established Camp 1 or Camp 3), entry 10 (first summit team's starting point), entry 14 (where the request to join an oxygen party was made).

Where only part of a team is placed, `part` says which part by role (for example "one of the pair", "three Sherpas", "the first of the pair to descend").

## Disputes

- 5: cause of death (falling ice against fall into a crevasse, both in the same record). About the event; time stays "reported".
- 16: why no Sherpas stayed at Camp 4 (sirdar: needed for load carrying; Sherpa statements: sent down by one of the pair). About the event; time stays "reported".
- 21: summit time (noon against 13:15), and the June 1978 Sherpa doubts about whether the ascent was made without oxygen (outcome). timeCertainty stays "disputed" because the time is itself in dispute.
- 23: 2:30 pm against 2:00 pm. Time only.

## Not settled

1. Entry 6: the statement attaches between C2 and C3 to a Sherpa who wanted to turn back "also", at the moment one of the pair turned back. I read it as the place for both. The other member of the pair is not separately placed.
2. Entry 7: one of the pair is placed at the South Col from a dispatch of 28 April, which does not give the day he arrived. The entry is dated 24 April from the camp list.
3. Entries 2 and 4: the expedition's position is not-stated because no account says which members established Camp 1 and Camp 3. If the camp-list date is to count as placing "the expedition" at the camp, these two become entry-place.
4. Entry 15: the event text says the following oxygen group moved up to Camp 1 that day, but `later-oxygen-teams` is not in the entry's teamIds, so it has no teamPlaces item. teamIds was not changed.
5. Entry 15 and 17: the cameraman's presence on the col rests on his member-record high point (7980 m) and on a Sherpa statement; no account gives his arrival time.
6. Entry 19: classed as span because the entry has no time and describes the whole stretch. If the replay should instead show the pair arriving at the South Summit, restore `south-summit` and treat it as stated. Entry 20 (Hillary Step) was left as stated because the event (numb arms "by then") is tied to that point.
7. Entries 19 and 22: the upper figure 8690 m is the route file's, not a source's; no source gives a South Summit height or where "below the South Summit" the slide began.
8. Entry 18: the dispatch's 5.5 hours with a noon summit implies a later start than the stated 6:00 am, and a Sherpa statement says the pair had said they would go only as far as Camp 5 next day. Neither is recorded on the entry as a dispute (the first is covered by entry 21's time dispute; the second is about stated intent). disputeAbout is `[]`.
9. Entry 27: a Wikipedia biography gives 10 May against the record's 11 May (research notes, conflict 7). That page is not cited in the case file, so disputeAbout is `[]` and timeCertainty is unchanged.
10. The American Alpine Journal report was not read: publications.americanalpineclub.org redirects to a host that is blocked. It may place the pair during the ascent and descent more precisely.

## Checker corrections

Script checks (parse; 30 entries in the original order; event, time, timeCertainty, teamIds, kind, sources and place.description identical to the original; every entry has place.certainty, disputeAbout and teamPlaces covering exactly its teamIds; every basis verbatim in the fetched record or the entry's own quotes; no personal name from the record's member list, letter writers or statement makers in any added string) all pass before and after these corrections. No timeCertainty value was changed by the curator, so there was none to check. Every "stated" place and every entry-place / elsewhere item was read against the record.

| # | field | before | after | reason |
|---|---|---|---|---|
| 7 (24 Apr) | teamPlaces, no-oxygen-pair | entry-place, c4 / 7980, basis: the dispatch's camp five at 26,000 ft | not-stated, null / null, basis null | The 28 April dispatch says one of the pair had climbed to the South Col camp and was ready to set out on the Tuesday (25 April, entry 8); it does not say he was there on 24 April. The camp-list date is for the camp, and the Sherpa statement names only three Sherpas as going up to establish it. |
| 6 (23 Apr) | teamPlaces basis, both items | his sickness and return / the place, C2 to C3 | his wish to go back, stated for the same stretch, because he was not well | The earlier basis for the pair did not mention a place at all. The longer fragment is the clause that carries the place and the "also" that links it to the member who turned back. Description reworded to say that this wording is the only link, and that the same statement has the other member of the pair speaking to that Sherpa there (the curator's text said the other member was not placed). Kept as entry-place because the entry's own event text places the turning back there and the place is a span. |
| 8 (25 Apr) | teamPlaces description | *alone on the South Col* | *on the South Col and ready to set out alone* | The dispatch says he was ready to set out alone, not that he was alone on the col. |
| 15 (7 May) | teamPlaces, cameraman: basis and description | basis: the high point of 7980 m | basis: he filmed the pair's start and return at the South Col | A high-point figure carries no date. The dispatch sentence says he accompanied the pair to the South Col. Description now also says the Sherpa statement has him still below the col at the Yellow Band when the Sherpas went down, and that no arrival time is given. Kept as entry-place. |

Counts after correction: place.certainty stated 24, span 3, relative 1, not-stated 2, alternatives 0 (unchanged). teamPlaces (42): entry-place 33, elsewhere 4, not-stated 5. disputeAbout unchanged (26 `[]`, 2 `["event"]`, 1 `["time"]`, 1 `["time","outcome"]`). The counts table at the top of this file predates these corrections.

Read and left as they were, with the weak point noted:
- 2: the pair at Camp 1 rests on a plan in a letter written that day (a night in C1); the later letter says they went on to Camp 2 on 3 April but does not say where they slept on the 2nd. The description already says it is a plan.
- 17: the cameraman on the col overnight rests on a Sherpa statement that he woke on the summit morning to find the pair gone from the col; the statement does not say in so many words where he slept on the night of 7 May (it does for 8 May, entry 25).
- 1: "relative" is used for a point half-way in the icefall, which is a position along a stretch rather than an observation from elsewhere; "span" would also fit. Values are null either way.
- 19, 22: the span's upper figure 8690 m is from the route file, as the curator says.
