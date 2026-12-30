# k2-2008-august: names layer notes

Output: /tmp/claude-0/s/254526353871/scratchpad/cases-names/k2-2008-august.json

## Counts
- People named: 29
- Timeline entries with at least one link: 31 of 36 (entries 0, 1, 4, 5, 14 have none)
- Other references: 21 (teams 2, decisionPoints 6, disputed 9, factors 3, lessons 1)
- Person-to-phrase links in total: 131
- notNamed items: 10

## Sources fetched and read
- https://en.wikipedia.org/wiki/2008_K2_disaster (28 of 29 people)
- https://en.wikipedia.org/?curid=18829637 (resolves to "Ger McDonnell"; the only page read that calls Wilco van Rooijen "Expedition leader")
- https://en.wikipedia.org/?curid=19293116 (resolves to "Fredrik Sträng"; lists Chhiring Dorje Sherpa in the American team's expedition)
- https://en.wikipedia.org/?curid=45323183 (resolves to "Alberto Zerain")
Every quote and every role phrase was checked by script as an exact substring of the fetched page text / the case text.

## Doubts
1. Single tertiary source. All names come from English Wikipedia. No Himalayan Database (does not cover Pakistan), American Alpine Journal or 8000ers page was read: the AAJ search redirected to a host the proxy refuses, and I did not retry. Spellings therefore follow Wikipedia, not a more authoritative source.
2. Spelling variants inside the one page: "Tsering Bhote" (7 uses) and "Chhiring Bhote" (2 uses) for the same Korean B team Sherpa; "Gerard McDonnell" (table) and "Ger McDonnell" (text); "Meherban Karim" (text) and "Karim Meherban" (table). I used the first of each and listed the other as a variant.
3. "Norit expedition leader": the main disaster page calls van Rooijen only "team Norit's Dutch mountaineer"; the leader role rests on one sentence on the Ger McDonnell page.
4. Links that attach a name to sensitive content already in the case by role (no new claim is added, but the owner may want to review): Shaheen Baig (went down with altitude sickness symptoms; timeline 3, factors 1, disputed 7), Jehan Baig ("may have been suffering from altitude sickness", timeline 10, factors 6), Marco Confortola and Gerard McDonnell in disputed 0, 1, 2, 5, where the case text itself says one account was "later determined" otherwise.
5. Hugues D'Aubarède in timeline 20: the case says the falling climber was "probably" him. I linked only the phrase "a member of the French team", not "a climber fall to his death".
6. Group phrases ("Two members of the American team", "the two Korean B team Sherpa", "The three Norit members", etc.) are linked to every member because the source names all of them; the same phrase is repeated under each person id.
7. The three South Korean climbers who died are named in the page's fatality table but are not in the people list, because no role phrase in the case can be tied to one of them individually (see notNamed).
8. Team ids: Pasang Lama and Shaheen Baig have teamId null (pages read do not state their team). The two Korean B team Sherpa and Jumik Bhote are filed under "korean" because that team label covers the Korean B team.
9. Book authors named on the page (disputed 6 and 8) were left out as non-participants.

## Checker corrections
Independent check: the four cited Wikipedia pages were re-fetched (2008 K2 disaster, Ger McDonnell, Fredrik Sträng, Alberto Zerain) and every person quote, name variant, index, id and role phrase was re-verified by script (phrases against the case text with source quotes excluded). All 29 people stand: each quote is on its page and ties the name to the role.

Changes made to k2-2008-august.json:
- p2 Shaheen Baig: quote cut to "The most experienced HAP, Shaheen Baig" so the people record carries no health detail.
- p21 Hugues D'Aubarède: quote replaced with one that contains the full name and the team ("the French team's Hugues D'Aubarède had each decided to manoeuvre the Bottleneck in the dark"); roleLabel cut to "a member of the French team".
- p22 Tsering Bhote: quote replaced with one that uses the recorded spelling (the old quote had only the variant "Chhiring Bhote"). The "Korean B team" part of the role rests on the other sentence, which uses the variant spelling.
- p19 Pasang Lama and p18 Chhiring Dorje: roleLabel shortened to the role only.
- Timeline 10 link (Jehan Baig) removed, and otherRef factors 6 removed: both entries carry a loosely attributed suggestion ("several people later said") of altitude sickness.
- otherRef disputed 1 removed entirely (4 links): it sets one named participant's first statement against an unattributed "later determined" finding.
- disputed 7: Shaheen Baig link removed (a disputed version treats his descent as the cause); the van Rooijen link stays, as the entry reports his own statement.
- notNamed: the three South Korean climbers' names were taken out of the free text (no name is held outside the people list); three items added to record the removals above.

Final counts: 29 people; 30 timeline entries linked; 19 other references; 49 refs; 124 person-to-phrase links.

Left in place for the owner to decide:
- Shaheen Baig in timeline 3, decisionPoints 0 and factors 1: the case states as fact (as does the source) that he went down with altitude sickness symptoms. Not disputed or loosely attributed, but it is a health detail now readable against a name.
- disputed 0, 2, 5, 6, 8 keep their links (Confortola, McDonnell, van Rooijen, Karim, D'Aubarède, Jehan Baig, Pasang Bhote): each version is attributed to a specific named participant on the source page and the layer does not pick a version. disputed 0 includes one participant's assumption of altitude sickness in another.
- Chris Klinke: the quoted sentence does not itself say "American"; team membership rests on the Fredrik Sträng page's member list, which was read.
- "Norit expedition leader" = Wilco van Rooijen still rests on two pages read together (Ger McDonnell page: "Expedition leader Wilco van Rooijen"; disaster page: "team Norit's Dutch mountaineer Wilco van Rooijen").
- Still Wikipedia only; no Himalayan Database, AAJ or 8000ers page confirms any spelling.
