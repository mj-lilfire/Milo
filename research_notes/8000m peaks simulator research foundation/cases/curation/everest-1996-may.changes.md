# everest-1996-may: place and dispute fields, v2

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The quotes that this file says were checked word for word against the pages were later taken out of the case file for these five sites; the checks and their dates stand. Quotations from Wikipedia and other open sources stay.

Output: `/tmp/claude-0/s/254526353871/scratchpad/cases-v2/everest-1996-may.json` (86 timeline entries, same order; parses).
Nothing in the project was edited. Event text, times, sources, quotes, descriptions, decision points and every other field are byte-for-byte as in the source file (checked by script: after removing the added fields and restoring the eight nulled waypoint/altitude values, the JSON equals the original).

Pages re-read for this pass: both Wikipedia articles and the Himalayan Database records EVER-961-15 and EVER-961-01. The Mountain Madness record (EVER-961-13) returned an "Access Denied" page on this pass, so nothing new was taken from it; only quotes already in the case file are used for it.

Every `basis` was machine-checked as a verbatim substring of an existing quote in the case file, the research notes, or one of those four pages. Where a name sat in the middle of the needed sentence, the basis is two verbatim fragments joined by " […] " (2 cases: entries 15 and 53). No person's name appears in any added field (scanned against a 60-name list).

## Counts

place.certainty (86 entries)

| value | count |
|---|---|
| stated | 52 |
| relative | 15 |
| alternatives | 7 |
| span | 6 |
| not-stated | 6 |

teamPlaces (150 items, one per teamId per entry)

| at | count |
|---|---|
| entry-place | 102 |
| not-stated | 32 |
| elsewhere | 16 |

disputeAbout: 24 entries non-empty (time 15, place 8, event 4, outcome 1); 62 entries `[]`. Every non-empty one has a `disputeNote`.

teams: 4 `located: true` (the two commercial teams, the Taiwanese expedition, the IMAX expedition); 2 `located: false` with `locatedNote` (base-camp-coordination, other-expeditions).

## timeCertainty

No timeCertainty value was changed. All 15 entries marked "disputed" do have two sources giving different clock times or dates (indexes 0, 13, 16, 32, 34, 37, 39, 41, 44, 46, 47, 49, 56, 62, 78). Three of them are also disputed about something else and now say so: 32 (which turnaround time had been set: time + event), 37 (snow or cloud at 3 p.m., and snow at 3 or 4 p.m.: time + event), 47 (time + place + outcome).

Nine entries that were not marked disputed now carry a non-time disputeAbout, with timeCertainty left as it was: 2, 3, 25, 59, 67, 76, 81 (place); 18, 36 (event).

## Entries whose place.waypointId / place.altM changed (8)

| # | time | was | now | reason |
|---|---|---|---|---|
| 2 | 1996-05-06 | c1 | null, span | A day's climb from base camp to Camp 1; and the main article has one team stopping at Camp 2 instead. Options: bc (from), c1 (to), c2 (alternative). |
| 4 | 1996-05-07 | c2 | null, span | "hiked from Camp I to Camp II": a move between two camps, not one place. Options: c1 (from), c2 (to). |
| 25 | 1996-05-10 | hillary-step | null, alternatives | Rope delay "At the Hillary Step" (both Wikipedia articles) or from S Summit up (Himalayan Database). |
| 42 | 1996-05-10 | south-summit | null, span | Two things in one entry: oxygen runs out at the Hillary Step, the cache and the stopped guide are at the South Summit. |
| 59 | 1996-05-10T20:00 | altM 8230 | null, alternatives | Five versions of the height: 8,230 m, 8,300 m, the Balcony at 8,350 m, 300 m above Camp 4, 400 m above Camp 4. None is plainly the one. |
| 62 | 1996-05-11T00:00 | c4 | null, span | The decision is taken at the huddle on the east side of the Col; part of the group then walks to Camp 4 and part stays. |
| 81 | 1996-05-11T19:05 | altM 8300 | null, alternatives | 300 m above Camp 4 (timeline), 8,300 m (fatality list), or the Balcony 350 m below the South Summit (participant list in the same article). |
| 82 | 1996-05-11 | c4 | null, not-stated | The only source line gives stronger wind in the evening, 80-100 km/h; it names no place. This goes one step past the instruction (which nulls only span/alternatives); a waypoint on a not-stated place would be false precision. Revert to c4 if that is not wanted. |

## Entries given options without a waypoint change (6)

- 3 (span): escort of the sick client; start is Camp 1 (timeline) or Camp 2 (main article), destination base camp. Waypoint was already null.
- 7 (span): the sirdar's carry up to Camp IV; the starting point is not stated by the account, and the "from" option says so. Waypoint was already null.
- 46 (alternatives): from the top of the Hillary Step (base camp letter) and "from above the South Summit" (timeline). Compatible wordings of different precision. Waypoint was already null.
- 47 (alternatives): waypoint south-summit kept, because the event described (the guide starting back up) is placed there by the account that reports it; the other option is the early Himalayan Database report that he was last seen close to the South Col tents.
- 51 (alternatives): waypoint balcony kept (the timeline says so repeatedly); the second option is "about 8500m" from the guide's telephone report in the Himalayan Database.
- 76 (alternatives): waypoint already null. Options: Camp 4 (where the two Sherpa are at the entry's time), and the two versions of their high point.

## Places marked not-stated or relative that carry a description from the original file

The descriptions were left alone as instructed, but these are the file's wording, not the sources':

- 16 "Between Camp 4 and the Balcony": the accounts say only that the client "returned to Camp IV" after "2 hrs".
- 17 "Between Camp 4 and the Balcony": the source says "intermingled on the mountain".
- 32, 37 "Summit ridge"; 49 "Upper mountain": the sources give no place (one says the upper slopes).
- 64, 65, 67, 71 "South Col, east of Camp 4", altM 7900: the accounts give the east side of the South Col, a drop-off about 20 m away, and a distance from camp; 7900 is the Himalayan Database height for Camp 4, not a stated height for this spot. Kept, marked relative.
- 72 "Camp 2 and Camp 4": the entry's own quotes place only the IMAX team (Camp 2). The South African leader is placed "at the South Col" by the main article, and that is now the other-expeditions teamPlace (elsewhere, c4).

## teamPlaces: things worth knowing

- Aggregates: base-camp-coordination is "elsewhere, bc" in the 6 entries where the account says the call was made from or relayed by base camp (50, 52, 53, 69, 70, 80), "entry-place" in the two entries that happen at base camp (60, 73), and not-stated in 46 and 74. other-expeditions is placed only where a named part is (11 Yugoslav team at Camp 4; 60 base camp staff; 72 South African leader at the South Col; 83 climbers at Camps 2 and 3; 84 the carriers to Camp 1) and not-stated in 10 and 61.
- Radio entries (46, 50, 52, 53, 69, 70, 74, 80): the entry place is the caller on the mountain; base camp is "elsewhere".
- 53: the Adventure Consultants leader is on the Hillary Step (entry-place) and the Mountain Madness leader and sirdar are "just below the South Summit" (elsewhere).
- 75: the two Adventure Consultants Sherpa are at Camp 4 (entry-place); the Mountain Madness and Taiwanese leaders are "elsewhere", believed 400 m above Camp 4. Whose Sherpa the other three were is not stated.
- 76: the two Sherpa are "elsewhere, c4" because at the entry's time (4 p.m.) the account has them back in camp; the ridge position in the description is their earlier high point.
- 62: one item per team was required, so each team's item says in `part` who went to Camp 4 and who stayed at the huddle; waypointId is null.
- `part` is used on most items because the accounts place individuals, not whole teams. An item without `part` means the account speaks of the team as a whole.
- Thin bases: 29 and 34 (Mountain Madness) rest on a clock-time fragment ("1:40 p.m.", 2:30 p.m.) because the source line is otherwise only names and the word "summited"; 28 uses "summited. They met".
- Option objects for spans carry one extra key, `role` ("from" / "to" / "alternative"), so a map can draw the segment. Drop it if a strict loader objects.

## Not settled

1. Entries 2 and 4 against each other: if the main article is right, the Mountain Madness team was already at Camp 2 on 6 May and did not move on 7 May. Both versions are recorded; neither page settles it.
2. Entries 54, 58, 59, 75, 77, 81 describe the same stretch of ridge with six different figures (just above the Balcony; 8300 m; 8,230 m; 400 m above Camp 4; 300 m above Camp 4; 8,300 m; plus "8400m" in an early Himalayan Database note, which contains a name and is not quoted). 54 and 58 are left as stated/relative because each has one source; whether they are one place is not answerable from the pages read.
3. Entry 53 against 54: the Mountain Madness leader and sirdar are "just below the South Summit" at 5:45 p.m. and "just above the Balcony" at 6:00 p.m. in the same timeline. Recorded as given.
4. Entry 53 (Adventure Consultants leader): "just above the Hillary Step" at 5:14 and not moved at 5:35 (timeline) against "bringing [the client] down the Hillary Step" at 5:45 (base camp letter). The teamPlace uses the letter, which is the source for that time.
5. Distance of the huddle from Camp 4 (57, 62, 64-67): about 400 m (Wikipedia), 300 m and 500m above Camp 4 (the two ExplorersWeb pieces, per the research notes). Not put into options because certainty is "relative"; a map should treat the spot as 300-500 m from camp on the east side.
6. Entry 71: the timeline says four Sherpa went out and that the two clients were reported dead; another version (two Sherpa) is in the notes from a page that was not cited. Where on the Col they were found is not given.
7. Entry 12: neither leader is explicitly placed at 10 p.m.; the basis is the same paragraph's Camp 4 context (arrival at 3 p.m., departure at 11:30 p.m. and midnight). Entries 9 and 10: the Taiwanese party is placed at Camp 4 by "continued his climb to Camp IV", with no arrival time.
8. Entry 83: no page read says where the Mountain Madness members or the IMAX team were on 12 May; both are not-stated.
9. Sherpa in the huddle (57, 62): the accounts do not say which team the two Sherpa belonged to, so they are in neither team's `part`.
10. publications.americanalpineclub.org was not tried in this pass (the notes record it as refused); the Mountain Madness Himalayan Database record could not be re-fetched.

## Checker corrections

A second pass re-fetched both Wikipedia articles (wikitext) and all three Himalayan Database records, including the Mountain Madness record EVER-961-13 that was refused on the first pass, and read every entry's basis against them. Script checks passed before and after: JSON parses; 86 entries in the original order; event, time, timeCertainty, kind, teamIds, sources and description identical to the project file; every entry has place.certainty, disputeAbout and one teamPlaces item per teamId in order; no person's name in any added string (scanned against the member lists of the three records plus the names in both articles). No timeCertainty value differs from the project file, and each of the 15 "disputed" entries does rest on two conflicting clock times or dates.

Corrections made (11 entries):

| # | what | why |
|---|---|---|
| 10 | Taiwanese expedition: entry-place c4 -> not-stated | "continued his climb to Camp IV" gives no arrival time and does not put the party in the afternoon gale at the Col. (Entry 9, the arrival entry, is left at Camp 4: the Taiwanese record also dates their Camp 4 to 9 May.) |
| 12 | Both commercial teams: entry-place c4 -> not-stated | The basis was about the two sirdars' intended departure, not where the leaders were at 10 p.m.; placing them at Camp 4 was an inference from the arrival and departure lines either side. place is left as it was (the line does name Camp 4). |
| 18 | Adventure Consultants description reworded | The record's words are "SE Ridge (c.8300m)", not "Balcony"; the description now says so and notes the timeline's placing of the team's lead Sherpa at the Balcony. |
| 28, 29, 34 | Mountain Madness basis rewritten as two verbatim fragments joined by " […] " | A bare clock time ("1:40 p.m.") does not carry a place; the line's own word "summited" now does. |
| 46 | Adventure Consultants teamPlace waypointId hillary-step -> null | The entry's place is alternatives with no waypoint; the team item should not pick one of them. Both wordings stay in the description and options. |
| 47 | place.waypointId south-summit -> null; teamPlace waypointId -> null | Certainty is alternatives (South Summit by the main article, near the South Col tents by the early base camp statement); a single waypoint was left on it. Ninth nulled place value. |
| 51 | certainty alternatives -> stated; options removed; waypoint balcony kept | The second "alternative" was a height estimate ("about 8500m") for the same meeting, not another place; the timeline names the Balcony for it. The figure is kept in the team description. |
| 71 | basis replaced with "a search contined for the missing climbers on the South Col" (the record's spelling) | The old basis ("and a team of four Sherpas found") named no place. |
| 75, 76 | part "two Sherpa" -> "the sirdar and one other Sherpa" | The accounts name the sirdar; the second Sherpa's team is not something the added text should assert. |
| 83 | other-expeditions: elsewhere -> not-stated | currently at C2 and C3 is from the 11 May letter; the entry is 12 May. |

Final counts

- place.certainty: stated 53, relative 15, span 6, alternatives 6, not-stated 6.
- teamPlaces (150): entry-place 99, not-stated 36, elsewhere 15.
- disputeAbout non-empty on 24 entries (time 15, place 8, event 4, outcome 1); unchanged.
- place.waypointId / altM nulled against the project file on 9 entries: 2, 4, 25, 42, 47, 59, 62, 81, 82.
- options on 12 entries: 2, 3, 4, 7, 25, 42, 46, 47, 59, 62, 76, 81.

Left as found, for whoever merges

- 53: place.waypointId is null (the entry describes two places) while the Adventure Consultants item is entry-place with waypointId hillary-step, from the base camp letter. A loader that reads entry-place from place.waypointId will not see it.
- 82: waypoint c4 stays nulled on a not-stated place; this is one step past the nulling rule.
- 70: the leader's 6 a.m. position rests on the 9 a.m. line that he had not begun the descent from the South Summit, together with the 4:45 a.m. call from it.
- 59: two of the five options (300 m and 400 m above Camp 4) are from the next day's search, not from the evening of 10 May.
- 9 bases contain Wikipedia unit conversions ("300 m (980 ft)"); they match the rendered page, which could not be re-fetched in rendered form on this pass (rate limit), only as wikitext.

Review fixes, 2026-12-30 (after the honesty review of the Replay view)

- 57, 64, 65, 67, 71: altM 7900 removed from place and from every team item. No quote or basis in these entries holds 7,900 m; the figure was worked out by the case author. The place stays "relative" and nothing is drawn.
- 80, 84, 85: no data change. The engine no longer draws a team said to be at the place of an entry whose place is "relative" or "not-stated", so these teams are listed in words (they were drawn on South Summit and Camp 1).
- 12: place changed from stated (c4) to not-stated. The 10 p.m. line gives no place for the decision; the description now says where the same paragraph has the climbers. Both team items already said so.
- 76: the Camp 4 option removed from place.options. Camp 4 is where the two Sherpa were at about 4 p.m. (their team item, "elsewhere"), not a version of the disputed high point. The two high-point options remain, in words.
- Names file: the p5 links on disputed 2 and factor 12 removed (a named person inside a conduct statement, as at timeline 12). p28 keeps its record note as sourceNote. The quote of p30, p31 and p32 has the three ranks elided with [...].
- Left for the owner: whether to restore the p5 links; entries 46 (place given two ways, no place dispute) is now worded "given in more than one way" in the view and is unchanged in the file.
