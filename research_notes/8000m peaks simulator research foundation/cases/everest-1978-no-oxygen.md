# Everest 1978, first ascent without supplemental oxygen: working notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The quotes that this file says were checked word for word against the pages were later taken out of the case file for these five sites; the checks and their dates stand. Quotations from Wikipedia and other open sources stay.

Case file: `summit8000/data/cases/everest-1978-no-oxygen.json` (30 timeline entries, 5 decision points, 7 factors, 8 lessons, 6 disputed points).
Researched 29 Dec 2026. People are referred to by role only. Quotes in the JSON are exact substrings of the fetched pages, trimmed so that no personal name falls inside the quote; every quote was checked by script against the saved page text.

No-names rule and source addresses: two ExplorersWeb article addresses contain a person's name in the slug. After the independent check neither address is written in the case file: the "Top Expeditions" article is cited by its shortlink `https://explorersweb.com/?p=20230` (taken from the page's own shortlink tag; it answers 301 to the article), and the interview is no longer cited. No name appears in any text we wrote or in any quote.

## Pages read and what each established

| Ref | Page | How fetched | What it established |
|---|---|---|---|
| HDB-E | Himalayan Database Online, expedition record EVER-781-02 (Spring 1978, Austria; S Col-SE Ridge) | POST `ExpList=EVER781021978` to `https://www.himalayandatabase.com/scripts/getexprecrd.php`. The id comes from POST `Exp_ID=EVER-781-02` to `scripts/getexplist.php`; the season list from POST `Peak_ID=EVER&Pk_Year1=1978&Pk_Year2=1978` to `scripts/peakexp.php` | The main source. Form fields: BC arrival 24 Mar, left BC 20 May, 57 days, 14 members, 8 member summits, 25 hired above BC, 1 hired summit, 1 hired death, 5 high camps, camp dates and heights (base camp 24 March, 5340 m; C1 2 April, 6050 m; C2 3 April, 6400 m; C3 13 April, 7200 m; C4 24 April, 7980 m; C5 2 May, 8500 m; summits on 3, 8, 11 and 14 May). The "Route Details" field holds the archive's raw notes: the expedition leader's letters from BC (26 Mar, 2 Apr, 5 Apr, 7 May), an expedition journalist's letter (7 May), a newspaper correspondent's dispatches (28 Apr, two dated 8 May), a Tourism Ministry official's note (9 May), the sirdar's statement (16 May), and statements and letters from Sherpas disputing the claim (14-15 Jun). Form values such as dates are in HTML input fields, not visible text |
| HDB-M | HDB member records for the two climbers, the cameraman, the leader, the sirdar, the doctor of the later team, and the Sherpa who died | POST `MbrList=EVER781021978NN` to `scripts/getmbrrecrd.php` (NN = 04, 10, 06, 01, 15, 11, 16; list from `scripts/getmbrlist.php`) | Both climbers: summit 8 May 13:15, oxygen "Not Used" ticked, not marked disputed, note First ascent without oxygen. Cameraman: high point 7980 m on 7 May, summit bid "Aborted at High Camp". Leader and sirdar: summit 3 May 12:50 with oxygen. Doctor: summit 11 May. Deceased Sherpa: 18 Apr, 13:45, 5800 m, by falling ice in the Khumbu Icefall during route preparation, classed as an icefall collapse; the necrology line gives a fall into a crevasse |
| WP-TL | en.wikipedia.org, Timeline of Mount Everest expeditions (raw wikitext) | curl | Date 8 May 1978, southeast ridge, first without supplemental oxygen. No times or detail |
| WP-other | en.wikipedia.org pages: Mount Everest; List of Mount Everest expeditions; List of Mount Everest records; Death zone; World altitude record (mountaineering); biographies of the two climbers, the leader, the cameraman, the German member of the third team, and the member who summited on 14 May | curl, raw wikitext | Nothing beyond the date and the claim. One biography says its subject descended summit to South Col in one hour (cited there to a dead link; not used). Another gives 10 May for the third team's summit against HDB's 11 May. The 14 May ascent is described there as solo from the top camp with oxygen. None of these biography pages is cited in the JSON, because the URLs are personal names |
| EW-TOP | explorersweb.com, "Top Expeditions 1970-2020, #1" (31 Dec 2020) | curl | The pair had climbed an 8000er together without oxygen in 1975; were on Everest very fast; one of them nearly on hands and knees for the last 100 m; the article adds that others would not find it easy to repeat |
| EW-INT | explorersweb.com, interview with one of the pair | curl | General remarks on training (running up steep mountains) and on identifying with a plan. Not tied to the 1978 ascent; read but no longer cited |
| EW-100, EW-EVERYTHING | explorersweb.com "100 Great Explorers", "Mount Everest: Everything You Wanted to Know" | curl | Restate the claim only; not cited |
| PMC7756134 | "Into Thick(er) Air? Oxygen Availability at Humans' Physiological Frontier on Mount Everest" (iScience 2020) | curl | Early studies concluded the summit needed bottled oxygen; the 8 May 1978 ascent confirmed it was within reach; later work: high sea-level VO2max may suffice; summit pressure (324-339 hPa monthly means) well above the 313 hPa standard atmosphere; 208 of 10,068 ascents 1979-2019 (2.1%) without oxygen, 81.7% of them in May. Its pressure reconstruction starts in 1979, so it has no value for 8 May 1978 |
| PMC3607278 | "Experimental physiology, Everest and oxygen: from the ghastly kitchens to the gasping lung" (Br J Hist Sci 2013) | curl | Models of thirty years' standing said it could not be done; physiologists concluded "it must be the model that was wrong"; the ascent reinvigorated field research and led to the 1981 medical research expedition |
| PMC1114067 | "ABC of oxygen: oxygen at high altitude" (BMJ 1998) | curl | Altitude tolerance does not seem to relate to a brisk hypoxic ventilatory response; one of the pair is named as an example of a poor responder who did well |
| PMC1115988 | BMJ book review, "High life: a history of high altitude physiology and medicine" (1999) | curl (second try; first returned a browser check) | "Were the summit only a few metres higher, basal oxygen requirements would exceed maximal oxygen uptake" |
| PMC8287323 | "Death Zone Weather Extremes Mountaineers Have Experienced in Successful Ascents" (Front Physiol 2021) | curl | Reduced VO2max from low pressure and its effect on climbing speed are the main limits on no-oxygen ascents of the highest peaks. Analysis period starts 1978 but no per-ascent value for this climb is given in the text |
| PMC8000062 | "Comparison of Environmental Conditions on Summits of Mount Everest and K2 in Climbing and Midwinter Seasons" (2021) | curl | More than 200 no-oxygen ascents each of Everest and K2 by 2021 |
| PubMed | Search-results page in abstract format, `https://pubmed.ncbi.nlm.nih.gov/?term=7444223+6612103+11538296+27343114&format=abstract` | curl | Four abstracts read in full. PMID 7444223 (Respir Physiol 1980, prompted by the ascent): predicted summit VO2max under 700 ml/min; extremely sensitive to barometric pressure. PMID 6612103 (Respir Physiol 1983): with 1981 summit data (253 Torr, inspired PO2 43 Torr, alveolar PCO2 7.5 Torr) a VO2max over 1 L/min can be accounted for; "just possible", only with extreme hyperventilation and respiratory alkalosis, arterial PO2 under 30 Torr. PMID 11538296 (1993): body deteriorates above 8000 m; residual CNS impairment; rescue oxygen should be available. PMID 27343114 (2016): summit VO2max about 1 L/min; summit very close to the limit of tolerance |

## Not readable

- publications.americanalpineclub.org (AAJ 1979 report on the expedition, article 12197926200; "Medical Aspects" note, 12197926300; AAJ 1988 study of elite extreme-altitude climbers, 12198808300): every article URL answers 301 to americanalpineclub.org, which is outside the allowed hosts. Not read. A web-search summary of the AAJ report mentions about eight hours to the summit, a windslab avalanche on the descent, and an oxygen tally on the col by the following team. None of it is in the case file; it is listed under notFound and would be the first thing to add if the host is allowed.
- Individual PubMed record pages returned a browser challenge (HTTP 203). The search-results route above worked.
- www.8000ers.com, www.alanarnette.com and www.theuiaa.org: nothing specific to this ascent located; not cited.

## Conflicts between sources

1. Summit time. Dispatch from BC (8 May) and Tourism Ministry note (9 May): noon. HDB member records: 13:15. The dispatch also gives 5.5 hours from the South Col; the Tourism note says a 6:00 am start, which makes six hours to noon. The unread AAJ report apparently says about eight hours. Timeline uses 12:00 with certainty "disputed".
2. Back on the col. Dispatch and Tourism note: 2:30 pm (news reached BC then, with the first climber newly there). Sherpa statement: radio call at 2:00 pm.
3. Oxygen. Sherpa statements of June 1978 doubt the no-oxygen claim on grounds of speed, of cylinders, masks and regulators carried up, and of a cylinder count on the col that did not tally. The sirdar's statement of 16 May rejects the missing-bottles point (the two bottles at Camp 4 were used by the third summit team). A Tourism Ministry contact noted that the Sherpas had no proof and that the ministry would take no action; two other Sherpas did not share the doubts. HDB records the ascent as oxygen not used and not disputed.
4. Health of one of the pair: ill from the altitude throughout (Sherpa statement) against well again and not ill in May (sirdar).
5. Stated intent for 8 May: summit attempt (two letters of 7 May) against a climb to C5 only or a reconnaissance (Sherpa statement).
6. Cause of the 18 April death: falling ice against fall into a crevasse, both in the same HDB record.
7. Third team summit date: 11 May (HDB) against 10 May (a Wikipedia biography). HDB used.
8. Camp numbering. The correspondent's dispatches number camps differently from the leader (its camp five, at 26,000 ft, is the South Col). The timeline follows the HDB camp list (C4 = South Col, C5 = 8500 m).
9. Altitudes. HDB gives C1 6050 m, C3 7200 m, C4 7980 m (7986 m in one letter); the route file has c4 at 7925 m. Timeline entries carry the source's figure in `altM` with the route waypoint id.

## Judgement calls to review

- 23 April and 25 April entries are dated by inference (the day before the col was reached, with C4 on 24/04; a Tuesday in a dispatch dated Friday 28 April). Both are marked "approximate" and say so in the event text.
- 5 May decision entry is dated from a dispatch that counts back three days of 8 May; marked "approximate".
- The second climber's arrival on the col has no clock time in the sources (only 1 h 45 min after the first), so the entry is date-only.
- `utcOffsetMinutes` 330 is from general knowledge (Nepal used UTC+5:30 before 1986); no fetched page states it.
- The HDB notes also record an allegation by Sherpas about one climber's conduct toward a Sherpa in April, and the sirdar's partial confirmation. It is left out of the case file: it is an allegation about an individual and no source ties it to the outcome of the ascent.
- The HDB notes mention a Sherpa rescued after a heart attack above 26,000 ft, with no date; left out of the timeline.
- Team size 14 is HDB "Total Mbrs"; the HDB member list has 16 rows because it includes the sirdar and the Sherpa who died.

## Independent check (29 Dec 2026)

Every cited page was fetched again and each of the 163 quotes searched for by script; each entry was then read against the surrounding text. 160 quotes were verbatim; three were form-field values and were rewritten in the `Field { value }` convention already used for member records. Eleven member records were read (the seven above plus the two other members of the first summit team and the two other later summiters).

Removed:
- Factor "training by running up steep mountains, and identification with the objective": the interview passage is a general remark about expedition preparation and does not concern this ascent.
- Factor "very light loads and an alpine-style summit day": the dispatch describes the light loads and the fast time but does not say one produced the other. The description stays in the timeline.

Corrected:
- 23 April entry: the source places a Sherpa's wish to turn back between C2 and C3 at the moment one of the pair turned back, and says three Sherpas went on up; it does not itself say the other climber continued. Wording changed to match.
- 24 April entry: the Sherpa statement credits three Sherpas with establishing Camp 4; the presence of one of the pair on the col comes from the 28 April dispatch. Wording and sources changed.
- 2 May entry: "between the Balcony and the South Summit" was our placement, not the source's; removed from the place description.
- 3 May 08:10 entry: the letter does not name the starting point; the entry now says so.
- 7 May entry: the two letters differ ("tomorrow" against in the next days if the weather allows); both are now given, and sources added for the cameraman and Sherpas reaching the col.
- 8 May descent entry: "small avalanche" was not in the source; the dispatch's own words are now quoted.
- 11 May entry: second member record added as a source (two members have that summit date). 14 May entry: member record added.
- 14 and 20 May entries: form-field quotes rewritten as they appear in the record.
- Decision point for the 8 May start, and the matching disputed version: the line about a "recce" is garbled in the source and is now described as such.
- Factor on earlier oxygen-free ascents: the dispatch's count of four includes Everest; reworded as background the sources give. Factor on expedition support: reduced to what the dispatch and the doctor actually say (prepared route and stocked camps were our words).
- Disputed oxygen point: added the Sherpa statement's line that one of the pair said at Camp 2 he would use oxygen.

Confirmed without change: all eight lessons (each is stated in a peer-reviewed abstract or article, the BMJ review, the ExplorersWeb article or the 8 May dispatch), the summit-time conflict (noon in the dispatch and Tourism note, 13:15 in both member records), the 2:00 pm against 2:30 pm radio time, the two causes of death in one member record, and the member-record oxygen boxes (not used for the pair, climbing use for the other seven summiters).

Still open: `utcOffsetMinutes` 330 rests on general knowledge; three dates remain inferred and marked approximate; the date-only entries on 8 May are kept in narrative order between the timed entries, so a plain string sort of `time` will not reproduce the order.
