# k2-2021-winter: names layer notes

Output: /tmp/claude-0/s/254526353871/scratchpad/cases-names/k2-2021-winter.json

## Counts
- People with a sourced name: 31 (p1 to p31).
- Timeline entries with at least one linked role phrase: 30 of 46.
- Other entries linked (summary, teams, decisionPoints, disputed, factors, lessons): 33.
- Person-to-phrase links in total: 119.
- notNamed items: 16.
- All 62 pages cited by the case were fetched and read as text (2 alanarnette.com pages needed a second try). Every quote in people[] was checked by script to be verbatim on the fetched page, and every role phrase was checked to be verbatim in the case entry.

## Method
- Name and role only. No ages, home places, family detail, health detail or cause of death added. Father/son wording is the case's own role wording.
- Disputed entries: only "who the role label refers to" is recorded; no version is preferred.
- Where a phrase covers two or three people and the cited page names all of them (e.g. "The Spanish and Chilean no-oxygen climbers", "Three members of the Nepali group", "Two volunteer Pakistani climbers"), each person is linked with the same phrase. Phrases where two people could fit are not linked.

## Doubts
1. Spelling authority: the Himalayan Database does not cover K2, and the American Alpine Journal search redirects to a host that is refused. Spellings follow ExplorersWeb (primary source of the case), with Wikipedia and alanarnette.com variants listed. Sherpa names vary a lot between pages (Dawa Tenjing / Tenzing / Tensing / Tenjin; Pem Chhiri / Pemchhiri / Pem Chiri; Kilu / Kili Pemba; Gelje / Geljen / Galje; Lakpa / Lhakpa Dendi).
2. p30 and p31 (the two volunteer climbers) are given on the fetched pages by a single name each ("Imtiaz", "Akbar"; one page spells "Imitaz"). No fuller name was found on a fetched page.
3. p12: the case calls him "a Greek client"; no fetched page states his nationality. The link rests on the entry's own source being an interview with him by name.
4. p15: the case calls him "an American member of the commercial team"; the fetched pages say "Back in Colorado" and call him the partner of the American client, but do not state team membership in those words.
5. p16: named "Temba Bhote" on two pages and "Temba" / "Tempa" in the interviews; treated as one person because the same pairing with p14 is given on each.
6. The "commercial team's leader" 13:00 turn-back rule (timeline 29, decisionPoints 6) is NOT linked: the cited page gives no name, and another page attributes the briefing pace rule to a second named leader.
7. p28 (the senior Pakistani mountaineer in disputed 11) and p29 (the operator who made the first report in disputed 10) are linked to entries that record an accusation and a report later contradicted. The names layer adds nothing beyond identity, but the owner may prefer to leave these two unnamed.
8. The Sherpa injured by rockfall (factors 16) is named on the cited page but left out, because linking would attach an injury to a named person. Timeline 25 (rock on helmet, frostbitten fingertip) is linked to p4 because the phrase is the team-leader role used throughout; the owner may want the same caution there.
9. Outside commentators, analysts, experts and journalists quoted in the case are not in the names layer (not people involved in the events).
10. p22, p24, p25, p26 are summit-team members with sourced names but, apart from p22 in timeline 6, no individual role phrase in the case; they are listed so the "ten Nepali climbers" can be shown by name if wanted.
11. The case's verification block says "individualNamesFound": 0; that counter is not touched (project files were not edited).

## Checker corrections

Independent check: all 62 cited pages were fetched again and each person's quote and every linked entry was read against them. The counts in the sections above are the author's and are replaced by the ones here.

Final counts: 28 people (ids p1 to p31 with p17, p28, p29 removed; ids were not renumbered), 30 timeline entries and 33 other entries linked (63 refs), 115 person-to-phrase links, 19 notNamed items.

Removed
- p17 (the Sherpa with the Bulgarian client) and his one link, in disputed 10. That entry lists conflicting accounts of how the fatal fall began, and one account describes what the Sherpa was doing at that moment. A name there ties a named person to a disputed account of a death.
- p28 (senior Pakistani mountaineer, disputed 11) and p29 (Pakistani operator, disputed 10) and their links. Both are named on the cited pages in exactly those roles, so this is a caution, not a sourcing failure: they are outside parties like the commentators the author already left out, and their only links were to an accusation that was contested and a first report that was contradicted.
- The p10 link in disputed 10, whose phrase ("the fatal fall below Camp 3 on 5 February") is an event, not a role phrase. p10 stays linked through the summary and timeline 37.

Quotes and sources changed (names and links unchanged)
- p2, p4, p7, p13, p27: the quote did not contain the person's name. Replaced with a sentence from a cited page that gives the name in the role.
- p1: source moved to the page that gives "Mingma Gyalje" as team leader; the old page had only "Mingma G". "Mingma Gyalje" added as a variant.
- p5: source moved to a page that gives the full name "Muhammad Ali Sadpara" with the father/son tie; the old page had only "Ali Sadpara".
- p16: source moved to the page that gives "Temba Bhote" in full (sent to Advanced Base Camp, timeline 43). The timeline 33 link rests on two pages read together: one client interview says "his Sherpa, Temba" of the Everest guide's Sherpa, and a news page pairs that guide with Temba Bhote. The other Sherpa with "Temba" in their names are paired with a different client on the same pages.
- p12, p14, p15, p30, p31: quotes shortened or replaced because they carried private detail (hospital and frostbite, home country, home state, home village, family tie). p30's primary spelling "Imtiaz" now comes from its own source page; "Imitaz" kept as a variant. "Akbar Sadpara" added as a p31 variant (one page).
- p23: "Dawa Tenjing" added as a variant, the form on the source page.

Checked and kept
- Every other link: the role phrase is verbatim in the entry and the cited page names that person in that role. Group phrases ("Three members of the Nepali group", "Two of them", "the two no-oxygen climbers", "two Sherpa of the commercial team", "the two volunteer climbers") are linked only where the cited page names every member.
- Links in disputed entries that remain (p1, p2, p3, p4, p5, p6, p8, p11, p12, p14, p15, p19, p20, p21, p27) each tie a person to an account that the cited page gives as that person's own statement, or to a neutral identification. No version is preferred.
- Timeline 45 "a guide" (p27): the entry's own cited pages do not name him, and they credit a Sherpa team with first spotting the bodies; the link rests on his report, which the case cites in factors 14 and disputed 8 under the same role.

Left for the owner
- Timeline 25 (rock on the helmet, frostbitten fingertip) is still linked to p4. It is not disputed and the page names him, but it is an injury detail, and the author left out the Sherpa injured by rockfall for that reason.
- p12: no fetched page gives his nationality; "a Greek client" is the case's wording. The identity is certain because the entries cite his named interview.
- p15: the pages show him on the commercial team's list and as the American client's partner; "American" is the case's wording.
- p24, p25, p26 have sourced names but no role phrase in the case (members of "the ten Nepali climbers").
- One fetched page calls the Spanish no-oxygen climber a co-leader of the commercial team. This supports leaving "the commercial team's leader" pace-rule phrases (timeline 29, decisionPoints 6) unlinked.

Script checks passed: JSON parses; ids unique and all resolve; indexes in range; every role phrase verbatim in its entry (sources excluded); every quote verbatim on its fetched page and containing the name or a listed variant; every name form present on a fetched page; people fields limited to id, name, nameVariants, teamId, roleLabel, sourceUrl, quote; no person name inside notNamed.
