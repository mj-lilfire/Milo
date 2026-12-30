# manaslu-2012-september: names layer notes

Output: /tmp/claude-0/s/254526353871/scratchpad/cases-names/manaslu-2012-september.json

## Counts
- People named: 38 (37 participants across 15 teams, plus the blog author whose view the case cites).
- Timeline entries with links: 27 of 54. Other sections with links: 17. Role-phrase links in total: 88.
- notNamed entries: 18.

## Sources read in this pass
- Himalayan Database expedition records MANA-123-02, -03, -04, -05, -06, -08, -11, -13, -14, -16, -17, -22, -28, -33, -37, -39, -41, -42, -45, -48, -52 (POST to getexprecrd.php).
- Himalayan Database "EAH Seasonal Stories" PDF (autumn 2012 passage).
- alanarnette.com post of 23 September 2012; explorersweb.com 1972/2012 retrospective.
- Not read: the 2022 alanarnette.com post (returned no usable content) and the 10 October 2012 round-up. No AAJ, Wikipedia or 8000ers page was used for names.

Every quote was checked by script as a substring of the fetched page text (whitespace collapsed); every role phrase was checked as a substring of the case entry it is linked to.

## Conventions used
- name = everyday given name + surname in the Himalayan Database spelling; the full HDB member-list form (middle names) is listed in nameVariants, as are misspellings on other pages.
- A quote containing " [...] " joins separate passages of the same page (usually the prose plus the member-list line). In member-list lines "(L)" is HDB's leader mark and "(D)" its death mark; country and home-village text was cut from those lines.
- Group phrases were linked only when the source names every person in the group and the group is three or fewer (five for the French-led team's dead, all named in one sentence).

## Doubts
1. Injured survivors deliberately not linked: the three injured Amical members, the three injured French-led members rescued from Camp 2, and the French-led member who went down unwell are all named in HDB, but linking would tie specific injuries or illness to named living people. Owner to decide.
2. The surviving ski-team member is linked although the case text describes him as bruised; he is the central witness and gave that account publicly himself. Same logic applied to the Amical leader ("freed unharmed") and the Spanish team's Sherpa ("survived uninjured"). This is inconsistent with doubt 1 if the owner wants a strict rule.
3. decisionPoints[2] links "the leader of the ski team" (who died) to the sentence saying another leader had spoken with him about the snow danger. The layer adds nothing beyond the case text, but a reader could take it as blame on a named dead person. Consider dropping that one link.
4. Opinions on avoidability, warning signs and rescue organisation (disputed[5], disputed[6], factors, lessons) are linked to the leaders who voiced them. These are attributed views, not findings; the links do not settle any disputed point.
5. otherRefs includes one entry with section "weather" (index null), which is outside the section list in the brief; drop it if the schema is strict.
6. Spellings: HDB has no diacritics (Remy, Marti, Torbjorn, Jawien, Cedric); accented forms were not seen in an authoritative fetched source except "Rémy" on alanarnette.com. HDB itself varies ("Jecek"/"Jacek", "Phillipe"/"Philippe", "Remi"/"Reme"/"Remy"). The alanarnette.com list relayed from a newspaper misspells several names and gives the Amical victim as "Cristine Mittermeyer" under the wrong team; HDB and ExplorersWeb agree on "Christian Mittermeyer".
7. Short names were derived from HDB full forms for Oswaldo Freire, Esteban Mena, Carla Perez, Al Hancock, Torbjorn Hallstrom, Phil Crampton, Mike Hamill; check against preferred public forms if that matters.
8. The blog author is identified from the page's sign-off ("Climb On! Alan"), its comment bylines and page metadata; the quote is the sign-off only. lessonsCitedBySources[5] and disputed[1] refer to the same author but were not linked because those pages were not read.
9. The four fatalities of the French-led team other than Challeat are quoted from ExplorersWeb (a clear sentence); HDB confirms each with a "(D)" mark in its member list.
10. The verification block in the case file says "individualNamesFound: 0"; that field will be out of date once this layer is attached.

## Checker corrections

Independent check: all 21 cited pages were fetched again (17 Himalayan Database expedition records by POST, the EAH Seasonal Stories PDF, the alanarnette.com post of 23 September 2012, the explorersweb.com retrospective; copies in chk-manaslu12/dl/). Every quote was found on the re-fetched page and read in context; every role phrase was found verbatim in the case entry it is linked to (entry text only, source quotes excluded). Script checks (chk-manaslu12/validate.py): JSON parses, indexes in range, person ids and team ids resolve, people carry only the seven expected fields, source hosts are on the allowed list. No person was removed.

Final counts: 38 people, 86 role-phrase links (was 88), 27 timeline entries with links, 17 other-section entries with links, 20 notNamed entries.

Changes made to manaslu-2012-september.json:
1. Removed the link p15 "the leader of the ski team" at decisionPoints[2]. The sentence is another leader's second-hand account of talking with him about snow danger; he died, and the link would attach an awareness-of-danger claim to a named person. roleLabel of p15 reworded so it no longer carries that phrase.
2. Removed the link p17 "One member" at timeline[27]. That entry states his injury; the author left the other injured survivors unlinked for the same reason, so this makes the rule consistent. He stays linked on the entries that do not describe an injury.
3. p34 quote replaced. The old quote described the dead as his friends and colleagues and named three of them (personal detail beyond name and role). The new quote, from the same page, ties the name to the guide role and to the search on the 23rd and 24th.
4. p38 quote replaced. The old quote was the sign-off "Climb On! Alan" (first name only). The new quote is the bylined comment on the same page ("Alan Arnette says: ...") that carries the exact statement the case cites at disputed[5], plus the sign-off.
5. notNamed scrubbed of names of people who are deliberately not linked: the surname of the French-led member who went down unwell (this tied a name to a health detail inside the layer file), the name of one Sherpa with the Swedish climber, and the first name of the Altitude Junkies leader's tent-mate. Two notNamed entries added for changes 1 and 2.

Checked and kept:
- p20 and p21: the quoted sentence gives the name and the team but not the word "leader" (p21) or the team name (p20). Leadership and team were confirmed on the re-fetched HDB records MANA-123-39 and MANA-123-48 (leader mark, expedition name field).
- "A French team leader" (decisionPoints[2]) and "leader of a French team at Camp 1" (disputed[6]): several French leaders were on the mountain, but both entries cite HDB MANA-123-08, whose leader is the linked person.
- "The ski team members" (timeline[18]): the team had four members; HDB says three stayed at Camp 3 that night and names them, and the entry is placed at Camp 3.
- Views on avoidability, warning signs and rescue organisation stay linked to the people who voiced them. The sources attribute them firmly, and naming the speaker settles nothing.
- otherRefs section "weather" with index null kept: sibling layers use the same form for non-list sections ("summary").

Left for the owner:
- "freed unharmed" (p1, timeline[21]) and "survived uninjured" (p10, timeline[23]) remain linked; they state absence of injury. The p1 and p10 quotes carry the same words.
- timeline[25] and disputed[9] link the Altitude Junkies leader to his own report of "cuts, bruises and concussions" among the team (a group statement, not about him alone) and of being struck by debris.
- timeline[14] links a member who is also one of the unlinked injured survivors at timeline[22]; the linked entry says nothing about injury.
