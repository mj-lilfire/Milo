# k2-2021-winter: place, team-position and dispute fields

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The quotes that this file says were checked word for word against the pages were later taken out of the case file for these five sites; the checks and their dates stand. Quotations from Wikipedia and other open sources stay.

Output: `/tmp/claude-0/s/254526353871/scratchpad/cases-v2/k2-2021-winter.json` (46 timeline entries, same order; parses).
Nothing was changed except the additions below, eight place values set to null, and one timeCertainty. Event text, times, sources, descriptions, decision points and every other section are identical to the project file.
All 62 cited pages were re-fetched; every `basis` quote was checked by script to be verbatim on a fetched page or among the file's own quotes. No person's name appears in any added field (script check against the names on the pages).

## Counts

place.certainty (46 entries)

| value | entries |
|---|---|
| stated | 29 |
| alternatives | 7 |
| relative | 5 |
| span | 3 |
| not-stated | 2 |

teamPlaces (64 items, one per teamId per entry)

| at | items |
|---|---|
| entry-place | 55 |
| elsewhere | 4 |
| not-stated | 5 |

teams: `located` true for six; false for `search` (helicopter crews plus two volunteers, no single position). `commercial` and `no-o2` are true but carry a `locatedNote`, because they were often split; the `part` field of each teamPlaces item says which members the account locates.

disputeAbout is non-empty on 13 entries: 0 (time, place), 8 (time, place), 14 (place), 19 (time), 20 (event), 29 (event), 30 (time), 32 (event), 33 (place, event), 36 (time, place, event), 37 (event, place), 38 (event), 45 (outcome). Each has a `disputeNote`.

timeCertainty changed on one entry: 38 (5 Feb 12:00, last sighting) from `disputed` to `approximate`. What is in doubt is whether the sighting was real, not the hour ("about noon", one account). Entries 0, 8 and 36 stay `disputed` because their times really are given differently.

## Conventions used

- In an `entry-place` item, waypointId and altM repeat the entry's place. Where the entry's place is a span or a set of alternatives, they give the specific point the account gives for that team if there is one (entries 2, 36, 43, 45), otherwise null.
- `relative` and `not-stated` entries keep whatever waypointId/altM they had; only span and alternatives entries were nulled, as instructed.
- Heights in an option's `altRangeM` that come from the route file's waypoints, not from the account, say so in the option's description (entries 2, 14).

## Entries whose place fields changed

| # | time | was (waypointId, altM) | now | reason |
|---|---|---|---|---|
| 0 | 2020-12-29 | null, 7000 | null, null | Two accounts place the leaders' meeting differently: "up at 7,000m" and talked in Camp 2. Both are options. |
| 2 | 2021-01-13 | bc, null | null, null | The entry covers climbers from Base Camp to Camp 2 and beyond. The source page gives separate positions, now in teamPlaces: team D and (by the report's own assumption) the team A leader in Camp 2, team B on its way to Camp 3, two no-oxygen climbers in Camp 1, two commercial clients on a Base Camp to Camp 2 round trip. |
| 7 | 2021-01-15 | c3, 7350 | null, null | The entry's only source says that the ten start from Camps 3 and 4 together and that nobody could yet say who starts where. |
| 8 | 2021-01-16T01:00 | c3, 7350 | null, null | Starting camp differs: Camp 3 in the team A leader's account and a later summary; Camps 3 and 4 in the announcement. |
| 33 | 2021-02-05 | null, 7800 | null, null | Crevasse at around 7,800m in one account, near 8,000m in another. |
| 36 | 2021-02-05T10:00 | bottleneck, 8200 | bottleneck, null | Turnaround at 8,200 m, 8,150 m, or higher up the Bottleneck. Every account names the Bottleneck, so the waypoint stays. |
| 37 | 2021-02-05 | null, 7000 | null, null | Fall close to the Japanese Camp 3, at the start of the way down from C3, or on the Black Pyramid. |
| 43 | 2021-02-06 | c3, 7300 | null, null | Three separate places in one entry: the survivor's descent from Camp 3 to Camp 1, and a helicopter flight to 7,000 m. |

Entries marked span or alternatives with no value to remove (both were already null): 14 (fall below Camp 1, three versions) and 45 (three bodies between Camp 4 and just beneath 8,300 m).

Entries marked `relative`: 9 (approaching the traditional Camp 4 site), 12 ("Bottleneck crossed"), 13 (200 m below the summit), 15 (about 10 m below the summit), 41 (satellite-phone signal at the altitude of Camp 3, toward the Cesen route).

Entries marked `not-stated`: 10 (sunrise at about 07:00; the interview gives no place, and the description "Above Camp 4, below the Bottleneck" is deduced from the entries either side) and 20 (oxygen statements of 18-19 January; one was a website post, and no cited page says where either leader was).

## teamPlaces that are not entry-place

- elsewhere: 2 team B (on its way to Camp 3); 23 commercial (Camp 1 or the lower Camp 1, reported as the plan, not an observation); 26 commercial (the two Camp 2 sites); 43 commercial (two Sherpa sent to Advanced Base Camp).
- not-stated: 10 summit team; 20 summit team, team B, team A; 41 team D (the account places a phone signal, and says it could not establish the call was real).

## Could not settle

1. **Entry 8, starting camp of the summit push.** I left the place null. The two later accounts both say Camp 3; only the announcement before the start says Camps 3 and 4. If you want one waypoint, c3 is the better supported, but the case file's own "not found" list still treats it as open.
2. **Entry 7.** The same Camp 3 / Camp 4 uncertainty applies to where the ten were on the evening of 15 January. Entry 6's source says the three who reached Camp 4 went back to Camp 3; entry 7's own source says it did not know who was where.
3. **Entry 4, which Camp 2 site.** The file's "not found" list says this is unknown. Another page the file already cites (the 15 January report used for entries 5 and 6) puts the two older members at lower Camp 2 for the whole day. I used that as the basis and left the waypoint as c2. The "not found" line should probably be removed, and the entry may belong at the lower site (entered as waypoint null, about 6,500 m in entries 25 and 28). I did not change it because it is outside this task.
4. **Entries 10 and 20 keep a description or waypoint that the sources do not support** (see above). Certainty says not-stated; the old values are still there for the other job to decide on.
5. **Entry 45 description says two bodies were "above the Bottleneck".** The pages I checked say a little under 8,300 m, some rope lengths lower, and (unconfirmed) near the foot of the Bottleneck; I found no page saying "above". Description left unchanged.
6. **Entry 29, height of Camp 3.** The same camp is given as 7,300, 7,330, 7,350, 7,400 and 7,440 m in different accounts. I treated it as one stated place and kept altM 7300.
7. **Entries 19 and 30 have a time dispute but timeCertainty other than `disputed`** (reported, approximate). The instruction covered only the opposite case, so I left them and explained in disputeNote. In 19 the dispute is about when two of the ten arrived, not about the entry's date.
8. **Entry 2, team A.** The report says a climber of the leader's first name "is also in C2" and adds that it is assuming which one is meant. Recorded as Camp 2 with that caveat in the description.
9. **Entry 44 and the search flights.** "Reached about 7,000 m" is the top of a search sweep, not a point. I marked it stated at that height. How high the two volunteers got on foot is not in any cited page.
10. **Five basis quotes come from a page cited elsewhere in the case file, not in that entry's own sources:** entry 4 (15 January report), entry 14 options 1 and 3, entry 36 option 3, entry 37 option 3. All are verbatim on the fetched page.

## Checker corrections

Independent re-check: all 62 URLs cited anywhere in the case file were fetched again (copies in `/tmp/claude-0/s/254526353871/scratchpad/cases-v2/fetch-k2-2021-check/pages/`). By script: JSON parses; 46 entries in the original order; event text, times, kinds, teamIds, sources, place descriptions and every non-timeline section are identical to the project file; every entry has place.certainty, disputeAbout and one teamPlaces item per teamId; every basis quote is verbatim on a fetched page; no person's name is in any added string (one basis quote had carried a company name; that item is now not-stated and has no quote). Every entry-place / elsewhere item and every "stated" entry was then read against its quote in context. Seven entries were corrected:

| # | field | was | now | why |
|---|---|---|---|---|
| 4 | place.waypointId and team D teamPlaces waypointId | c2 | null | The only quote that names the site says at lower Camp 2. Waypoint c2 in the route file is the camp above House's Chimney (6,570-6,700 m); the lower site is entered without a waypoint in entries 25 and 28. No cited page gives a height for 15 January, so altM stays null. Certainty stays "stated" (lower Camp 2). |
| 23 | commercial teamPlaces | elsewhere, with the plan sentence as basis | not-stated, no basis | The sentence says only where they were due to rest, in Camp 1 or 100 m under it: a plan, not a reported position. |
| 26 | no-o2 teamPlaces description | repeated the entry description, including the commercial team's Camp 2 sites | "Lower Camp 3 at about 7,000 m" | The item is about the two no-oxygen climbers only. |
| 29 | no-o2 teamPlaces description | said the Italian climber carried the pair's tent | says a tent was carried up for the pair and that accounts differ on who carried it | One cited page has the Italian climber carrying it, another the Chilean climber. Place (Camp 3) unchanged. |
| 43 | search teamPlaces altM | 7000 | null | the 7,000 m of the search flight is the top of a sweep, not a position, and the team is marked located: false. Still entry-place; the 7,000 m stays in the entry's third option. |
| 43 | commercial teamPlaces | elsewhere ("sent to Advanced Base Camp") | not-stated, no basis | The page says that two Sherpa were to go up toward him and were sent; neither says where they were. |
| 44 | place.certainty, place.altM, search teamPlaces altM | stated, 7000, 7000 | span, null, null; one option carrying 7,000 m as the top of the sweep | Same reason as 43: reached about 7,000m is the upper end of a helicopter search, lower end not given. |
| 45 | team D teamPlaces basis | the ropes of the Nepali team, to which the bodies were fixed | a very dangerous search a little under 8,300 m | The old passage gave no place; the new one carries the height in the description. |

Checked and left as the curator had them:

- timeCertainty on entry 38 (disputed -> approximate): the account says "At about noon" and the doubt is whether the memory was real. Correct. It is the only timeCertainty change.
- Entry 2, team A at Camp 2: the page itself says it is assuming which climber is meant; the description already says so.
- Entry 40: the weather line follows directly after the account puts the youngest member back in Camp 3; another cited page says he waited there for the rest of the day and the night.
- Entry 37 option 1 altM 7000 and the altRangeM in entries 2 and 14 are heights from this file or the route file, not from the quoted account; each option's description says so.

Counts after correction: place.certainty stated 28, alternatives 7, relative 5, span 4, not-stated 2. teamPlaces (64): entry-place 55, elsewhere 2, not-stated 7. disputeAbout non-empty on the same 13 entries. timeCertainty changed on 1 entry (38). Place waypointId/altM differ from the project file on 10 entries (0, 2, 4, 7, 8, 33, 36 altM only, 37, 43, 44).

Review fixes, 2026-12-30 (after the honesty review of the Replay view)

- 13, 15: altM 8400 and 8600 removed from place and team item. The accounts say 200 m under the top and about 10 m short of it; the heights were derived.
- 25: altM 6500 removed from place and team item. No source of the entry gives a height for the lower Camp 2; the entry is one stated place with no point.
- 9, 12: no data change; the engine no longer draws a team at a "relative" place, so the team is listed in words (it was drawn on Camp 4 and on the Bottleneck).
- 7: unchanged; the view now words it "given in more than one way" because the case marks no place dispute there.
- 19, 30: unchanged; the view now shows "Time: reported; part disputed" and "Time: approximate; part disputed".
