# Names layer notes: everest-1996-may

Output: `/tmp/claude-0/s/254526353871/scratchpad/cases-names/everest-1996-may.json`
Built 2026-12-29 by `/tmp/claude-0/s/254526353871/scratchpad/cases-names/build/everest96.py`. The case file was read only; nothing in the project was edited.

## Counts

- People named: 32 (Adventure Consultants 12, Mountain Madness 11, Taiwanese expedition 2, IMAX 2, base camp 1, no team 4: one author and the three north-side climbers).
- Timeline entries with at least one link: 70 of 86.
- Other references: 38 (summary 1, teams 4, decisionPoints 10, disputed 14, factorsCitedBySources 8, lessonsCitedBySources 1).
- Person-to-phrase links in total: 295.
- Role phrases left unnamed: 28 lines in `notNamed`.

## Pages fetched and read (all 29 Dec 2026, HTTP 200)

- https://en.wikipedia.org/wiki/Timeline_of_the_1996_Mount_Everest_disaster (first try returned 429; second try 200)
- https://en.wikipedia.org/wiki/1996_Mount_Everest_disaster
- https://en.wikipedia.org/wiki/1996_Indo-Tibetan_Border_Police_expedition_to_Mount_Everest
- Himalayan Database expedition records EVER-961-15, EVER-961-13, EVER-961-01, EVER-961-10 (POST `ExpList=...` to https://www.himalayandatabase.com/scripts/getexprecrd.php)
- https://explorersweb.com/weekend-warmup-revisiting-1996-mount-everest-disaster/
- https://explorersweb.com/1996-everest-tragedy-30-years-later/

American Alpine Journal pages were not fetched. The Himalayan Database records link to four AAJ articles; they would be the place to check spellings a second time.

## Checks run

- Every `quote` is an exact substring of the fetched page text (script and style blocks removed, inline tags removed, other tags replaced by a space, whitespace collapsed). 0 failures.
- Every name and every listed variant occurs on at least one fetched page. 0 failures.
- Every role phrase is an exact substring of the case text it is attached to (timeline `event`; for other sections, any text field of that item other than sources). 0 failures.
- Every `teamId` is a team id from the case or null.

## Additions to the requested shape

- `note` on the one person whose quote comes from a Himalayan Database record (p28), following the case file's own convention, because those pages have no per-record URL.
- `additionalRolePhrases` on 9 references, where one entry refers to the same person by two different phrases (for example "The leader" and "expedition leader" in timeline 13). `rolePhrases` still holds one phrase per person. A consumer can ignore the extra key.

## How names were chosen

- The name given is the everyday form that the Himalayan Database record itself uses in its text or member list (for example "Rob Hall" from "Robert Edwin (Rob) Hall"). The full member-list form is in `nameVariants`.
- Mountain Madness sirdar: the Himalayan Database spells him "Lobsang Jangbu Sherpa"; both Wikipedia pages use "Lopsang". The Himalayan Database spelling is the name; "Lopsang" forms are variants.
- Taiwanese member who died on 9 May: Himalayan Database "Yu-Nan Chen"; Wikipedia "Chen Yu-Nan".
- North-side climber: Himalayan Database "Tsewang Smanla"; Wikipedia gives both "Smanla" and "Samanla".
- Military ranks given by Wikipedia for the three north-side climbers were left out of the names.

## Doubts

1. "Lead guide" is the case file's wording. No fetched page calls that person "lead guide". The link rests on the pages saying he was the Mountain Madness guide who climbed without oxygen and summited first at 1:07 p.m., which matches the case's timeline 26.
2. Dale Kruse or Kruise: the Himalayan Database member list has "Dale Kruise", its accident line and both Wikipedia pages have "Kruse". I used "Kruse" and listed "Kruise" as a variant. Strictly by the spelling rule the member-list form could be preferred.
3. Lene Gammelgaard: the Himalayan Database member list has "Lene Gammelgaard Nielsen"; its reference list and both Wikipedia pages have "Lene Gammelgaard". I used the shorter form.
4. Health-linked role phrases. Several case phrases describe a person by a condition ("a client with high-altitude cerebral oedema", "a client with failing vision", "the frostbitten client", the client given dexamethasone at timeline 45). The names layer adds no health detail of its own, but linking a name to those phrases does attach the case's existing wording to a named person. Affected: p25, p12, p23, p9. The owner may want to drop the p25 link in timeline 3 and disputed 14 in particular, since that person was not on the mountain on summit day.
5. Conduct-linked role phrases. The case already says, by role, that one guide "wrongly tells others that the cached bottles are empty" (timeline 42, factor 14), that one sirdar "did not appear" (timeline 12), and records criticism of the lead guide (decision point 4, disputed 0). The layer only identifies who the phrase refers to, as the sources do, and resolves nothing in `disputed`. Whoever merges this should check that the display does not read as a finding against the named person.
6. Timeline 12: "one sirdar said the other did not appear" is linked as p8 (the one who said it) and p5 (the other), on the timeline page's sentence "Ang said Lopsang didn't show up." If a neutral link is preferred, use the `additionalRolePhrases` value "The two climbing sirdars" for both.
7. Timeline 25: "three guides from the two teams" is linked to p4, p7 and p3 on the Wikipedia timeline page. The Himalayan Database record gives a different and garbled list of four names for the same moment, three of them called guides. The Wikipedia version was used because it is the entry's own source and is internally consistent.
8. Timeline 75 and 76: the second Sherpa who tried to reach the Adventure Consultants leader on 11 May is named differently in two places of the same Himalayan Database record. Not linked; see `notNamed`.
9. The Adventure Consultants leader's wife is named on three fetched pages. She was left unnamed under the no-family-details term. If the owner treats her as part of the public record of the event, the source is the Himalayan Database base camp statement of 13 May.
10. p29 (the author who documented the forecasts) and the three north-side climbers (p30 to p32) are not members of any team in the case, so `teamId` is null. The north-side climbers are linked only in the summary and in disputed 15, where the case counts them. The case states that it does not reconstruct the north-side events.
11. Group phrases ("seven clients", "Five clients", "four clients", "three clients", "Two guides") are linked only where a fetched page lists every member of the group by name for that moment. In such entries several people share one phrase.
12. Some quotes carry a word beyond name and role because the page's sentence does (for example "Journalist" for p13). No age, home town, family or health detail appears in any output field written here; quotes with ages were avoided.
13. The source pages name more people than the case has role phrases for (base camp manager, rescue coordinator, pilot, another team's leader, other expedition members). None of them were added, because there is no role phrase in the case to attach them to.

## Checker corrections

Checked 29 Dec 2026 by an independent pass. All nine source pages were fetched again (two Wikipedia articles on the event, the Wikipedia article on the north-side expedition, Himalayan Database records EVER-961-15, -13, -01 and -10, two ExplorersWeb pages); all returned HTTP 200 first time. Every person's quote was found on the page and read in context; every link was read against the case entry and the source passage. Scripts and fetched copies: `/tmp/claude-0/s/254526353871/scratchpad/cases-names/chk-ev96/` (`validate.py`, `fix.py`, `before.json` is the file as received).

Final counts: 31 people, 106 references (70 timeline entries, 36 other), 286 person-to-phrase links, 33 `notNamed` lines. The "Counts" section above describes the file before these corrections.

No name was found attached to the wrong person. The changes are removals on privacy, blame and ambiguity grounds, and better quotes.

Removed:

1. p25 (the Mountain Madness client escorted down on 6 May) removed altogether, with both links (timeline 3, disputed 14). The only role phrases the case has for him are a medical condition ("a client with high-altitude cerebral oedema", "the sick client"), and he took no part in the events of 10-11 May. Linking would publish a health detail about a named person, against term 4.
2. p23 unlinked from timeline 45 ("One client is confused; she is given a dexamethasone injection"): a medical detail.
3. p23 unlinked from disputed 2 and factor 12 ("short-roped a client"): both entries are about what caused the rope delays, and the link would tie a named client to a disputed cause. Her links to plain events (timeline 7, 34, 40, 51, 57, 62, 65, 67, 68, decision point 8, the radio line in disputed 14, factor 6) stay.
4. Disputed 9 ("the expedition leaders") and factor 5 ("The leaders") removed entirely (p1, p2). The phrases do not say which leaders, three expedition leaders climbed that day, and the entries carry a disputed claim (that forecasts reached them) and a judgement (what they expected).
5. Timeline 12: p8 and p5 are now both linked only through "The two climbing sirdars". The file had p8 as "one sirdar" and p5 as "the other", which pointed one named person's statement about conduct at another named person. The source sentence does say it that way round, so the owner can restore it if wanted.

Changed:

6. p3: quote replaced with "Boukreev had been hired by Fischer as the lead guide." from the timeline page. The author's doubt 1 is wrong: the timeline page calls him lead guide twice, so the link no longer rests on inference.
7. p12: quote replaced with one that ties him to waiting at the Balcony without the vision detail.
8. p17: quote replaced with the main article's "Ang Dorje encountered client Doug Hansen above the Hillary Step and ordered him to descend.", which ties him to the role without the collapse.
9. p23: quote replaced with the main article's sentence naming her as a member of the Mountain Madness team, in place of the satellite phone sentence.
10. p26: quote replaced with "David Breashears, the leader of the Everest IMAX Filming Expedition", which states the role outright.
11. `notNamed`: three lines named people who are not in the layer (the base camp doctor, the two candidate names for the second Sherpa, the leader's wife was not named but the line pointed to where she is). Those names were taken out; five lines were added for the removals above and one stale line was corrected.

Kept after checking, for the owner to confirm:

- Health wording that stays linked because it is the accident itself or its outcome: p12 ("a client with failing vision", "the client with impaired vision", "the frostbitten ... client"), p9 ("the badly frostbitten Taiwanese leader"), p2 ("delirious", and factor 11 on his condition), p17 ("his collapsed client").
- p7 at timeline 42 and factor 14 ("possibly hypoxic, and wrongly tells others that the cached bottles are empty"). The phrase can only mean him (the team had two guides and the other gave up his bottle in the same entry) and the timeline page says it of him by name, but it is a statement about a named dead person's conduct and condition.
- p3 in decision point 4 and disputed 0, and p1 in decision point 0 and factor 7. These are the published disputes and comments about those two people by name; the layer says who is meant and nothing more.
- Factor 6 links four people (the two leaders and "journalists on both teams"); the main article names all four in that passage.
- Timeline 25 "three guides from the two teams" follows the timeline page (author's doubt 7 stands).
- American Alpine Journal pages were still not fetched, so spellings rest on the Himalayan Database and Wikipedia.
