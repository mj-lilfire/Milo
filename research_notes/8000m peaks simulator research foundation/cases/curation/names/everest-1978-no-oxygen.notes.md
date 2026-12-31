# everest-1978-no-oxygen: names layer notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The quotes that this file says were checked word for word against the pages were later taken out of the case file for these five sites; the checks and their dates stand. Quotations from Wikipedia and other open sources stay.

Output: /tmp/claude-0/s/254526353871/scratchpad/cases-names/everest-1978-no-oxygen.json

## Counts
- People named: 20 (16 expedition members/staff, 4 outside it: a correspondent, a journalist, a Tourism Ministry official by initials, and two Sherpas named as not sharing the doubts).
- Timeline entries linked: 27 of 30 (not linked: 0, 4, 29, which refer to no individual).
- Other references linked: 17 (summary 1, teams 3, decisionPoints 3, factors 3, lessons 1, disputed 6).
- Role phrases left unnamed: 14 groups (see notNamed in the JSON).
- Every quote (primary and moreQuotes) was checked by script as a verbatim substring of the fetched page text; every role phrase was checked as a substring of the case entry it is keyed to.

## Sources fetched
- Himalayan Database expedition record EVER-781-02 (POST ExpList=EVER781021978) and all 16 member records. Form-field values are quoted in the case file's `Field { value }` convention; the member-record name quote is the page heading line.
- explorersweb.com/?p=20230 (used for one link only: lessonsCitedBySources 6).
- en.wikipedia.org Timeline of Mount Everest expeditions: the rendered page returned 429 twice; the raw wikitext was fetched and names the pair, but it is not used as a quote source (Himalayan Database covers it).
- American Alpine Journal pages redirect to a host that is refused; not read.

## Doubts for the owner
1. Health and oxygen statements tied to one named climber. Timeline 6, disputed 2 (first version) and disputed 3 use "one of the pair" for a climber who, in Sherpa statements, turned back ill in April and said at Camp 2 he would use oxygen. The record names him, so the link is made (p3). The layer adds no claim, but naming him does attach a disputed health statement to a named person. If the owner reads term 4 (no health details) as covering this, drop p3 from timeline 6 and from disputed 2 and 3. The same applies more mildly to frostbite/snow blindness (p2: timeline 21, 25) and the cameraman's frostbite (p7: timeline 26).
2. The Sherpa who died (p8) is named from his member record. The link says only who "A Sherpa of the expedition" is; the two cause descriptions stay as the case has them (disputed 5).
3. The Himalayan Database notes contain allegations about one climber's conduct towards a Sherpa. The case file does not carry them and neither does this layer; no quote here touches them.
4. Group phrases linked to every named member: "The first summit team" (p1, p4, p5, p6: all four have member-record summit 3 May 12:50, and the dispatch says three Austrians with a Sherpa), "The next oxygen group" (p12, p13, p14) and "the following oxygen group" (p9, p10, p11, p15), both from the leader's letter of 7 May. For "two members" (p5, p6) the phrase covers both; neither is singled out.
5. Timeline 27: "Two further members, one of them an expedition doctor". Two members have summit date 11 May; one has Status Exp Doctor (p9), so the other is p10. A second expedition doctor (p12) did not summit, so there is no ambiguity.
6. p7 quote contains "the Welsh climber"; the case says "British". Kept because it is the sentence that ties name to role; the layer itself records name and role only.
7. p16 role: the case calls him "a correspondent"; the record heads the dispatches "from Ronald Faux" / "Letter from Ronald Faux" without the word correspondent. p18 is given by initials and surname only, as the record has it ("SR Sharma").
8. p19, p20 (*two other Sherpas did not share the doubts*): named in one line of the record; no further identification, and one bears a non-Sherpa family name. Linked because the line is unambiguous; easy to drop.
9. Spellings follow the Himalayan Database. Nicknames in brackets there ("Raimund (Manni)", "Helmut (Helli)", "Josef (Josl)") are kept as variants. p6 appears as "Hans Robert Schauer" there; other spellings were not checked on a fetched page.
10. Extra field: each person may carry `moreQuotes` (list of {sourceUrl, quote}) beyond the single `quote` the schema asks for, because several identities rest on two fragments (name heading plus a status or date field). Some of these fragments sit in sentences that state ages; ages were left out of the quoted fragments.
11. otherRefs gives one phrase per person per entry; where an entry refers to the same person more than once (e.g. "the cameraman" / "The cameraman") only one phrase is listed.

## Checker corrections
Independent check on 29 Dec 2026. The Himalayan Database expedition record, all 16 member records and the ExplorersWeb page were fetched again (copies in chk-ev78/pages/) and every quote was matched against that text by script (chk-ev78/fix.py). Every role phrase was matched verbatim against its case entry. The original file is kept as chk-ev78/orig.json.

Final counts: 17 people, 43 linked entries (26 timeline, 17 other), 97 person links. Before: 20 people, 44 entries.

People removed (3):
- p18 (Tourism Ministry official): the record heads the note with initials, a surname and the word "Tourism" only. The role is not stated in words, so term 1 is not met.
- p19, p20 (two other Sherpas did not share the doubts): one line in the record gives the two names without saying who they are or that they are Sherpas. Both names are common, and the link would attach a position in a dispute to them.

Links removed or re-keyed:
- Timeline 6 removed (p3, "one of the pair became ill and turned back"): a health statement taken from the disputed Sherpa statements.
- Disputed 3 (health of one of the pair): p3 removed; the sirdar stays linked.
- Disputed 2: p3 re-keyed from "one of the pair" (said he would use oxygen) to "the pair", so the oxygen statement is not attached to a name.
- Timeline 20, 21, 25: the individual health phrases ("cannot feel his arms", "frostbitten thumb", "snow blindness") no longer carry a name. Both climbers stay linked through "They" / "The pair".
- decisionPoints 3 and disputed 4: the cameraman (p7) removed, because both passages rest on a garbled second-hand line about what he was told or said.

Quotes changed (names layer holds name and role only):
- Dropped quotes that carried health details (p2 frostbite and snow blindness; p3 sickness and loss of feeling in the arms) and the cause-of-death quote for p8 (the cause is a disputed point in the case). p8 now rests on the member heading, the death date field and the member-list line marked (D).
- p7: the "Welsh climber" sentence is replaced by the member heading, Status { Film Crew }, High Pt { 7980 } and two record lines placing him on the South Col with the pair. The other film-crew member has no high point recorded, so the cameraman is unambiguous.
- Member-record heading quotes are cut before the country, so no individual nationality sits in the layer.

Confirmed as written: p1 to p6 and p9 to p17. The first summit team (p1, p4, p5, p6) is the four member records with summit 3 May 12:50; the 11 May pair (p9, p10) and the 14 May member (p11) are the only records with those dates; member summits total eight, as the record says.

Left for the owner:
- Timeline 26 keeps the cameraman link, and the entry says he was "described as more seriously frostbitten". The link only identifies him, but a health detail sits next to his name. Timeline 14 / decisionPoints 1 name the climber who asked to join an oxygen party, from the 8 May dispatch; the case does not mark that disputed.
- p16 is the author of the two dispatches; the record does not use the word "correspondent".
- `moreQuotes` is an extra field beyond the schema.
