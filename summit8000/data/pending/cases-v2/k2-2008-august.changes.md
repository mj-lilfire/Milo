# k2-2008-august: v2 place and team-position changes

Output: `/tmp/claude-0/s/254526353871/scratchpad/cases-v2/k2-2008-august.json` (36 timeline entries, same order; build script `/tmp/claude-0/s/254526353871/scratchpad/cases-v2/build/k2_2008.py`).

Checked by script: JSON parses; with the added fields removed, everything outside the three place edits listed below is identical to the project file; every `basis` (44 team bases, 7 option bases) is an exact substring of the main cited page, the second cited biography page, or the research notes; no personal name appears in the file.

Source text used: en.wikipedia.org answered 429 to every request in this task, so the check used the copies of the cited pages fetched earlier in this session (`/tmp/claude-0/s/254526353871/scratchpad/dl/p_main.txt`, `c_19293116.txt`). Nothing was re-fetched today.

## Counts

place.certainty (36 entries)

| value | entries |
|---|---|
| stated | 14 |
| relative | 12 |
| not-stated | 6 |
| span | 2 |
| alternatives | 2 |

teamPlaces (90 items)

| at | items |
|---|---|
| entry-place | 43 |
| elsewhere | 1 |
| not-stated | 46 |

teams: all 8 `located: true` (none is an aggregate).

disputeAbout: non-empty on 7 entries (3, 21, 25, 26, 28, 30, 31), all `event` and/or `outcome`; none is about time. No entry used timeCertainty "disputed", so no timeCertainty value changed (31 approximate, 5 reported, as before).

## Entries whose existing place fields changed

- Entry 1 (teams agree to work together, 31 July): waypointId c4 -> null, altM 7800 -> null, description rewritten, certainty not-stated. The account gives no place or date for the agreement; the entry's own text says it was put at Camp IV "because the teams were at Camp IV on 31 July".
- Entry 5 (rope moved up): waypointId bottleneck -> null, altM 8200 -> null, description rewritten, certainty span with two options. The account describes a movement "from the lower portion of the route" to "the lines above the Bottleneck", not one place.
- Entry 31 (fourth serac fall): waypointId bottleneck -> null, altM 8200 -> null, certainty alternatives with two options ("just above the Bottleneck"; "near the top of the Bottleneck"). Description unchanged.

Certainty added without changing existing fields, where it is not "stated":

- Entry 15 (first serac fall): alternatives. Narrative: near the end of "the traverse leading to the Bottleneck"; the same page's fatality table gives "Bottleneck" as the place of death. waypointId was already null.
- Entry 33 (contact on the Cesen route): span with one option; the account names a whole route and no camp or height.
- Relative: 9, 10, 11 (below the Bottleneck, where the fallen climber lay; the fatality table says "Below the Bottleneck"), 17, 21, 24, 25, 26, 27, 30 (above the traverse / above the Bottleneck), 20 (fall above the Bottleneck seen from its bottom), 32 (a line "to the left of" the Cesen route).
- Not-stated: 1, 2, 3, 7, 23, 28.

## Team positions: how the 46 not-stated arise

- Entries 0 to 5 list the six cooperating teams, but the account says only "several groups" / "the climbing groups" / "the climbers" and never lists them. All 36 of those items (plus the solo climber in entry 2) are not-stated. This is the largest block.
- Entry 14 (late summits): Korean team and Italian pair not-stated; the pages read do not say who of them summited or when. Norit, American and French are entry-place on the strength of the notes or the page saying a member summited, with the time not given.
- Single items: 7 (both), 11 (French-team climber "also aborted at this point"), 17 (American), 20 (the two Korean B team Sherpa as witnesses), 23, 29 (two Norit members radioed to come up).

The one "elsewhere": entry 20, the Norit member at the bottom of the Bottleneck watching a fall that happened above it.

## Could not settle

1. Entries 0 and 4 (arrival at Camp IV; 03:00 start). The replay will show no team at Camp IV for these two entries, because the account does not list the groups. If a group-level reading is acceptable ("the six cooperating teams, collectively"), these 12 items could become entry-place; I did not make that call.
2. Entry 20: the French member is entry-place although the account says the faller was "probably" him. The caveat is in the item's description. Also, place.waypointId stays "bottleneck" on a "relative" entry (the brief nulls waypoints only for span and alternatives) while the other "above the Bottleneck" entries have null; the map should not draw this fall at the Bottleneck itself.
3. Entry 23: the account says the rescue "started in the base camp", yet the two Sherpa concerned were in the Bottleneck around midnight. Left as not-stated, waypoint null.
4. Entry 35: the account says "Dutch climbers" without naming a team; the Norit attribution is the case file's, kept with a caveat.
5. One item per team cannot hold two parts of a team in different places. Affected: 13 (third Norwegian 100 m below the summit), 31 (second rescuer below the top of the Bottleneck), 32 (leader on his own line; two members going Camp IV to Camp III), 24. The other part is recorded in `description` only, so the map cannot plot it.
6. Entry 15's second option rests on a one-word table cell ("Bottleneck"). Entry 31 may have the same table-versus-narrative issue, but the cached table text loses the merged cells, so I could not tell which rows share "Above the Bottleneck" and did not use it.
7. `basis` for entry 14 (Norit, American) quotes the research notes, not a cited page; the Norit one rests on a page the notes mark "read, not cited".
8. The route file has no waypoint for the traverse, the bivouac site or the Cesen route, so every "relative" entry and entry 33 has no map position.

## Checker corrections

Checked by script after the corrections: JSON parses; 36 entries in the original order; time, timeCertainty, teamIds, kind, event and sources are identical to the project file on every entry; every entry has place.certainty, disputeAbout and one teamPlaces item per teamId in the same order; every basis is a substring of the cached cited pages or the research notes (after normalising non-breaking spaces); no personal name from the cited pages appears in any non-URL string. No timeCertainty was changed by the curation (31 approximate, 5 reported, as in the project file), so there was none to check. Every entry-place / elsewhere item and every "stated" place was read against the cached page text. en.wikipedia.org was not re-fetched.

Corrections made:

1. Entry 20 (night-time fall), place: waypointId bottleneck -> null. The entry is "relative": the fall was above the Bottleneck and was seen from its bottom, so the event must not be drawn at the Bottleneck waypoint. Description unchanged.
2. Entry 20, French team item: waypointId bottleneck -> null (still entry-place). The curated item put the faller at the Bottleneck waypoint, which the account does not say; the fatality table gives "Above the Bottleneck". Description rewritten to say so and to keep the "probably" caveat. The Norit item stays "elsewhere" at the bottom of the Bottleneck (waypoint bottleneck), which is what its quote says.
3. Entry 28 (avalanche beside the Italian climber), Italian item: entry-place -> not-stated, basis removed. The entry's place is itself not-stated; the account gives no location, only that the avalanche struck close to him. This was the one entry-place item on a not-stated place in the file.
4. Entry 17 (climbers stranded above the Bottleneck), Korean and French items: kept entry-place, descriptions added. Their quotes say "somewhere above the Bottleneck" and "just above the Bottleneck", not "above the traverse" as the entry's place description has it; the French quote describes a later moment in the dark, not the moment the lines were cut.
5. Entry 30 (radio report from just above the Bottleneck), Korean item: description added. The position is one rescuer's radio report; the second rescuing Sherpa is not placed there.

Read and left as they were:

- Entry 4 (03:00 start) stays "stated" at Camp IV. The quote says the groups "started upward" and found lines "right above Camp IV"; it does not say in so many words that they started from Camp IV. The preceding sentence of the account has the groups arriving at Camp IV on 31 July.
- Entry 14 (late summits): Norit, American and French items stay entry-place at the summit. Their quotes say a member summited or was returning from the summit on 1 August; none gives a time, and the entry's 20:00 is the account's latest time for anyone, so the replay should not read these as "at the summit at 20:00".
- Entry 35: the Norit item stays entry-place at base camp with its caveat; the account says "Dutch climbers" and the team attribution is the case file's.
- Entry 33 stays "span" with one option and no height range.

## Final counts after the check

place.certainty: stated 14, relative 12, not-stated 6, span 2, alternatives 2 (unchanged).
teamPlaces (90 items): entry-place 42, elsewhere 1, not-stated 47.
Teams: 8, all located. disputeAbout non-empty on 7 entries (3, 21, 25, 26, 28, 30, 31): event 6, outcome 2, none about time or place. timeCertainty: 31 approximate, 5 reported, none changed.
