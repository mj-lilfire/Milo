# Makalu (8485 m): route history, first ascents, seasons, notable items

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file or in its JSON. Where the text below speaks of a verbatim quote for every entry, that now holds for the open sources only; for these five sites each entry has a note in our own words and the page address. The checks against the pages were made before the quotations were taken out, and their dates stand.

Research notes for Summit 8000. Read on 2026-12-30. Same content as `makalu.json` (scratchpad `history/makalu.json`). Every row traces to a fetched page; quotes are verbatim (whitespace-normalised for table rows).

## Sources read

| Source | What | Status |
|---|---|---|
| Himalayan Database online (himalayandatabase.com): Peak Expeditions Report MAKA 1950-2026 (404 rows), Peak Ascents Report (976 ascents), Peak Deaths Report (54), expedition statistics, and 50 individual expedition records | route per expedition, summit dates, oxygen, narrative notes | read |
| 8000ers.com Makalu page and its three PDF tables (Routes, Fatalities, Nations; "Statistics to 31.12.2009!") and General Info page | numbered route list with first ascents | read |
| en.wikipedia.org: Makalu; List of deaths on eight-thousanders; 1955 French Makalu expedition | climbing history, notable ascents | read |
| explorersweb.com: winter history (31 Jan 2026), West Pillar and Batard (12 May 2022), Lone wolves of Makalu (5 Dec 2021), Climber's Guide (1 Apr 2022), FKT (10 May 2022), Ballinger skis Makalu (9 May 2022) | route description, winter, solo and speed history | read |
| American Alpine Journal (publications.americanalpineclub.org) | route detail | NOT reachable: redirects to americanalpineclub.org, blocked in this session |
| himalayanclub.org, alpinejournal.org.uk (Wikipedia citations) | 1955, 1981, 1982 accounts | NOT reachable |

- Himalayan Database (HDB) online reports are POST form results. peakexp.php, peaksmtr.php, peakdead.php and peakxstat.php were queried with Peak_ID=MAKA, years 1950-2026; expedition records come from getexprecrd.php with the expedition id shown after "#" in sourceUrl (entry forms: https://www.himalayandatabase.com/online.html). HDB data read on 2026-12-30 cover expeditions through spring 2026.
- 8000ers.com tables (Routes, Fatalities, Nations PDFs linked from https://www.8000ers.com/cms/en/makalu-general-info-195.html) carry "Statistics to 31.12.2009!". Quotes from them are whitespace-normalised table rows.
- Nationalities are as given by the source quoted for that ascent (HDB uses the state at the time, e.g. Yugoslavia, Czechoslovakia, W Germany; 8000ers.com uses SLO, CZE, SLK).
- Events from 2023 onward are given as numbers only; quotes for those events are statistics rows or trimmed so that they carry no personal name. The HDB expedition record MAKA-254-01 and the ExplorersWeb pages cited for the January 2026 event do name people on the source pages themselves.
- Checked independently on 2026-12-30: every sourceUrl was re-fetched (HDB reports and all 50 expedition records, 8000ers.com tables, Wikipedia, ExplorersWeb) and each quote re-matched against the fresh copy. summary.firstSolo is null because no fetched source states a first solo of Makalu and the candidates differ; see disputes[].

## Summary of firsts

| First | Date | Who | Team / leader | Style | Source quote |
|---|---|---|---|---|---|
| First ascent | 1955-05-15 | Jean Couzy (France), Lionel Terray (France) | French expedition (France), leader Jean Franco / Jean Franco | oxygen used (climbing and sleeping); 9 summiters in three parties 15-17 May | (used for the date and the party) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |
| First winter ascent | 2009-02-09 | Simone Moro (Italy), Denis Viktorovich Urubko (Kazakhstan) | Makalu Winter Expedition 2008 (Italy, Kazakhstan) / Simone Moro | no oxygen; two-man team; normal route with a direct couloir to the Makalu La | (used for the date and the party; also there: in the database's list of ascents under 9 February, winter season 2008, at 13:53) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |
| First without supplementary oxygen | 1975-10-06 | Marjan Manfreda (Yugoslavia) | Yugoslav Himalayan Expedition to Makalu 1975 / Ales Kunaver | no oxygen, via the South Face (first ascent of the face); his partner on the summit used oxygen | (used for the climber and whether oxygen was used; also there: the partner's oxygen was off only for 100 m) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-753-01] |
| First by a woman | 1990-05-18 | Catherine Howell (Kitty) Calhoun (USA) | Makalu W Pillar Expedition (USA) / Catherine (Kitty) Calhoun | no oxygen, via the West Pillar; summited with John Schutt (USA) | (used for the date and the climber; also there: in the database's list of ascents under 18 May, 1990, at 11:45) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |
| First ski descent | 2022-05-09 | Adrian John Ballinger (UK) | Alpenglow Makalu Expedition 2022 / Adrian Ballinger | oxygen used from 7500m to summit; skied from about 15m below the true summit to crampon point at 5800m, with one 60m rappel in the French Couloir | (used for the line and the ski descent; also there: he walked down 15 m from the true summit past climbers coming up, then skied; one 60 m abseil in the French Couloir) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-221-02] |
| First ascent of the normal route (Makalu La-NW Ridge) without oxygen as marked in the 8000ers.com routes table, and the first success on that route in the HDB expedition list since 1955 (derived from the list order) | 1978-05-01 | Ang Chopal Sherpa (Nepal) | W Germany, Austria, Nepal, Switzerland expedition / Hermann Warth | no oxygen, normal route | (used for whether oxygen was used) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-781-01] |
| Earliest summit reached alone that the sources record (unaccompanied summit push from Camp 3 on an expedition with camps and Sherpas). No fetched source calls it the first solo of Makalu; which ascent counts as the first solo is unresolved, see disputes[] | 1981-04-25 | Hans Robert Schauer (Austria) | Austrian Makalu Expedition / Hanns Schell | unaccompanied summit push from Camp 3 on the normal route after Sherpas descended; no oxygen; camps placed with team and Sherpas | (used for the date and the climber) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-811-02] |
| New route climbed solo (left edge of West Face to the NW/North Ridge); described by Wikipedia and ExplorersWeb as solo, alpine style, without oxygen. Whether it or another ascent is the first solo of Makalu is unresolved, see disputes[] | 1981-10-15 | Jerzy Kukuczka (Poland) | East-West Precipice Fellowship Expedition to Makalu (Poland, UK) / Voytek Kurtyka | solo, alpine style, no oxygen, new route | "Kukuczka climbed solo, in Alpine style , without supplemental oxygen." [https://en.wikipedia.org/wiki/Makalu] |
| First traverse of Makalu (up West Pillar, down NW Ridge) | 1988-04-27 | Marc Marie Bernard Batard (France) | Makalu 1988 (France) / Marc Batard | no oxygen; alone on the summit push; up West Pillar (ropes fixed beforehand with four Nepalis), down the normal route | (used for the claim of a first and the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-881-01] |
| First ascent from Tibet (China side), by the East Ridge | 1995-05-21 | Toshihiko Arai (Japan), Masayuki Matsubara (Japan), Osamu Tanabe (Japan), Atsushi Yamamoto (Japan) | Japanese Alpine Club Makalu Expedition 1995 / Tsuneo Shigehiro | oxygen used (climbing and sleeping) | (used for the claim of a first) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-951-01] |
| Fastest known time ABC to summit on the normal route (claimed 2022); see disputes[] for the comparison with Batard 1988 | 2022-05-09 | Karl Heinz Egloff (Switzerland (HDB); Ecuador (ExplorersWeb)), Luis Nicolas Miranda Rodriquez (Ecuador) | climbed within the Alpenglow Makalu Expedition 2022 permit (HDB) | no oxygen, no Sherpa support, on the fixed normal route; ABC (5700m) to summit 17h 18min | (used for the style; also there: 17 h 18 min to the top and 25 h 48 min in all, no oxygen, no Sherpas) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-221-02] |
| First solo | - | not stated by any fetched source; candidates differ (see disputes) | - | - | - |

## Routes (16 entries: 14 climbed, 2 attempted-only)

| # | Route | Side | First ascent | By | Leader / team | Style | Status | Project route id |
|---|---|---|---|---|---|---|---|---|
| 1 | Makalu La - Northwest Ridge (French Route, normal route) | north-west side from the Barun/Chago glaciers, Nepal (upper part on the north face above the Makalu La, on the Nepal-China border) | 1955-05-15 | Jean Couzy (France), Lionel Terray (France) | Jean Franco / French expedition (France), leader Jean Franco | oxygen used (climbing and sleeping); 9 summiters in three parties 15-17 May | climbed | makalu-nw-ridge |
| 2 | Southeast Ridge (Japanese Route 1970) | south-east ridge from the Barun valley via the South Col, Nepal (the ridge is the Nepal-China border higher up) | 1970-05-23 | Yuichi Ozaki (Japan), Hajime Tanaka (Japan) | Masao Kumazawa, Yohei Ito / Makalu Expedition 1970 (Japan) | oxygen used (climbing); expedition style with six high camps; summit at 19:10 | climbed | - |
| 3 | West Pillar (French Route 1971) | west pillar between the West Face and the South-West/South Face, Nepal | 1971-05-23 | Bernard Mellet (France), Yannick Seigneur (France) | Robert Paragot / F. F. M. Makalu Expedition (France) | oxygen used (climbing); expedition style, six high camps; summit at 16:15 | climbed | - |
| 4 | West Pillar variant from the West Face side (Loretan-Troillet 1991) | west side: West Face snow slopes to the West Pillar, Nepal | 1991-10-02 | Erhard Loretan (Switzerland), Jean Fernand Troillet (Switzerland) | Erhard Loretan / Swiss Makalu Expedition | no oxygen; lightweight, no fixed camps; summits at 10:00 and 10:30 | climbed | - |
| 5 | South Face (Yugoslav Route 1975) | south face above the Barun valley, Nepal | 1975-10-06 | Stanislav (Stane) Belak-Srauf (Yugoslavia), Marjan Manfreda (Yugoslavia) | Ales Kunaver / Yugoslav Himalayan Expedition to Makalu 1975 | Belak with oxygen (all but the last 100m), Manfreda without; 7 summiters between 6 and 11 October | climbed | - |
| 6 | South Pillar / Southwest Ridge (Czechoslovak Route 1976) | south pillar between the Yugoslav South Face route and the Japanese SE Ridge, Nepal | 1976-05-24 | Milan Krissak (Czechoslovakia), Karel Schubert (Czechoslovakia) | Ivan Galfy / Czechoslovak Himalaya Expedition 1976 - to Makalu | oxygen used (climbing); summit at 16:30 together with one Spanish climber from the SE Ridge; Schubert died on the descent | climbed | - |
| 7 | Left edge of West Face to Northwest (North) Ridge (Kukuczka 1981, "Kukuczka Rib") | left (north) side of the West Face to the NW/North Ridge, Nepal | 1981-10-15 | Jerzy Kukuczka (Poland) | Voytek Kurtyka / East-West Precipice Fellowship Expedition to Makalu (Poland, UK) | solo, alpine style, no oxygen; left BC 12 Oct, summit 15 Oct at 16:30, back in BC 16 Oct | climbed | - |
| 8 | Southeast Ridge - East Face (Korean Route 1982) | south-east ridge then east face (the east face lies on the Tibet/China side of the ridge); approached from Nepal | 1982-05-20 | Young-Ho Heo (S Korea), Ang Phurba Sherpa (Nepal), Pasang Norbu/Nurbu Sherpa (Nepal) | Hahm Tak-Young / Makalu Expedition Korean Alpine Club (S Korea) | oxygen used (climbing); HDB ascent list marks Pasang Norbu without oxygen; summit at 14:00 from Camp 6 | climbed | - |
| 9 | West Face (to about 8000m) - Northwest Ridge (Polish Route, Czok 1982) | West Face left of centre to the NW Ridge at about 8000m, Nepal | 1982-10-10 | Andrzej (Leszek) Czok (Poland) | Adam Bilczewski / Polish-Brazilian Himalaya Expedition Makalu 1982 | expedition style with four camps; Czok alone to the summit at 12:45 after two further nights at Camp 4 without oxygen (HDB: oxygen used for sleeping on the first night; HDB ascent list marks oxygen "Y") | climbed | - |
| 10 | West Face (right of the Kukuczka line) - Northwest Ridge (Nottaris 1984) | West Face between the Kukuczka (1981) and Polish (1982) lines, to the NW Ridge, Nepal | 1984-09-29 | Romolo Nottaris (Switzerland) | Romolo Nottaris / Nottaris Makalu Expedition (Switzerland) | no oxygen; alone above the fixed ropes (250m fixed to 6850m by the three-man team); summit at 19:00 | climbed | - |
| 11 | South Face, right-hand part (Beghin 1989, direct start to the Yugoslav Route) | south face, Nepal | 1989-10-06 | Pierre Beghin (France) | Pierre Beghin / Federal French Expedition 1989 to Makalu | no oxygen; solo from 7100m; summit at 14:45; descended the NW Ridge (traverse) | climbed | - |
| 12 | East Ridge to the plateau east of the Makalu La, then Northwest Ridge (Japanese Route 1995, from Tibet) | east/north-east side from Tibet (China) | 1995-05-21 | Toshihiko Arai (Japan), Masayuki Matsubara (Japan), Osamu Tanabe (Japan), Atsushi Yamamoto (Japan) | Tsuneo Shigehiro / Japanese Alpine Club Makalu Expedition 1995 | oxygen used (climbing and sleeping); expedition style, 5600m of fixed rope; four more members summited on 22 May | climbed | - |
| 13 | West Face (Russian Route 1997), finishing by the top of the West Pillar | West Face just left of the West Pillar, Nepal | 1997-05-21 | Alexei Bolotov (Russia), Igor Bougatshevski (Russia), Yuri Ermachek (Russia), Nikolai (Nike) Jiline (Russia), Dmitri Pavlenko (Russia) | Sergei Efimov / Russian Makalu Expedition | HDB: oxygen for medical use only on the expedition record; the HDB ascent list marks four summiters without oxygen and one with | climbed | - |
| 14 | Southwest Face - West Pillar - Southwest Ridge (Ukrainian Route 2010) | south-west face right of the West Pillar, Nepal | 2010-05-23 | Sergei Bublyk (Ukraine), Volodymir Roshko (Ukraine), Dmytro Venslavovsky (Ukraine) | Mstislav Gorbenko / Ukrainian National Himalayan Expedition Makalu 2010 | no oxygen (taken, not used); expedition style, five high camps; descent by the normal route | climbed | - |
| 15 | West Face, central headwall (direct line; attempts only) | West Face, Nepal | - | - | - | - | attempted-only | - |
| 16 | From Tibet over Kangchungtse (NW Ridge and North Face) to the Makalu La and NW Ridge (Lafaille 2004; attempt) | north side from the Kangshung/Chomo Lonzo glaciers, Tibet (China), joining the normal route at the Makalu La | - | - | - | - | attempted-only | - |

### 1. Makalu La - Northwest Ridge (French Route, normal route)

- id: `makalu-la-nw-ridge`; also known as: Makalu La-NW Ridge; Makalu La-NW Face; North Face to Northeast Ridge; French Route; NW side
- Normal route: yes; status: climbed; grade: none given by sources
- Description: From base camp on the Barun Glacier moraine the route climbs the Chago Glacier side to the Makalu La (about 7400m), the col between Makalu and Kangchungtse (Makalu II), crosses a wind-exposed plateau to a last camp and climbs the French Couloir (about 8200m, mixed rock and ice) to the summit ridge and over a foresummit to the top. The guide quoted by ExplorersWeb calls the couloir the most complicated section and warns of mistaking the foresummit for the summit. Wind on and above the Makalu La is the recurring difficulty in every season.
- First ascent: 1955-05-15 (spring), Jean Couzy (France), Lionel Terray (France); oxygen used (climbing and sleeping); 9 summiters in three parties 15-17 May. "first summited on May 15, 1955, by Lionel Terray and Jean Couzy of a French expedition led by Jean Franco" [https://en.wikipedia.org/wiki/Makalu]
- First winter ascent: 2009-02-09, Simone Moro (Italy), Denis Viktorovich Urubko (Kazakhstan); no oxygen; two-man team; normal route with a direct couloir to the Makalu La. (used for the account of this route) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-084-01]
- First in autumn: 1982-09-30, Kazuo Yuda (Japan), Yukihiro Michiwaki (Japan), Makoto Ishibashi (Japan); no oxygen; a more direct variation to the North (NNW) Ridge not passing the Makalu La. (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-823-02] Note: Derived by the compilers from the order of the HDB Peak Expeditions Report, not stated outright by any source: this is the earliest autumn success listed under Makalu La-NW Ridge, but the party used a more direct variation that did not pass the Makalu La. The next autumn success listed on the route is 1985 (Italy, Spain; 5 summiters). Kukuczka (1981-10-15) had already finished up this side in autumn by his own route.
- Repeats: By far the most climbed route. 8000ers.com counts 263 of 323 ascents to 31.12.2009 on Makalu La-NW Ridge (159 of them without oxygen). The Himalayan Database lists 976 ascents of Makalu to spring 2026, nearly all recent expeditions on this route.
- Notable:
  - 1954 spring: New Zealand reconnaissance (leader Edmund Hillary) reached 7000m; 1954 autumn: French reconnaissance reached 7800m (HDB MAKA-541-02, MAKA-543-01).
  - 1961 spring: Hillary's Himalayan Scientific and Mountaineering Expedition reached 8350m ("Makalu La-N Face") and abandoned due to altitude sickness (HDB MAKA-611-01).
  - 1978: second ascent of the route; the team climbed directly in the last 1000m, a slightly shorter line than the French (HDB MAKA-781-01).
  - 1981-04-25: Hans Robert Schauer (Austria) reached the summit alone without oxygen, then fell about 100m at 8200m on the descent, stopped himself and bivouacked at 8100m (HDB MAKA-811-02).
  - 1994-05-15: Anatoli Boukreev and Neal Beidleman summited without oxygen in a fast push from base camp (left BC 13 May 6:30 pm, summit 15 May 4:15 pm) (HDB MAKA-941-01).
  - 2009 winter: Moro and Urubko used a direct couloir to the Makalu La, out of the sun but sheltered from wind; the lines diverge at 7000m (HDB MAKA-084-01).
  - 2022-05-09: first ski descent (Adrian Ballinger) and 17h 18min ABC-to-summit ascent (Egloff, Miranda) on the same day (HDB MAKA-221-02).
  - Winter attempts on this route before 2009: 1981-82 (UK), 1985-86 (Japan; Messner), 1987-88 (Poland), 1990-91 (Wielicki, to 7400m), 1996-97 (Spain), 2005-06 (Lafaille, disappeared), 2007-08 (Italy; Kazakhstan) (HDB Peak Expeditions Report).
- Sources:
  - (used for the line; also there: 9 on top by the database's count; record MAKA-551-01) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the date and the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - "The French team climbed Makalu by the north face and northeast ridge, via the saddle between Makalu and Kangchungtse (the Makalu-La), establishing the standard route." [https://en.wikipedia.org/wiki/Makalu]
  - (used for the claim of a first and the line) [https://explorersweb.com/makalu-a-climbers-guide/]
  - (used for the line and the figures) [https://explorersweb.com/makalu-a-climbers-guide/]
  - (used for the line) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/]
  - (used for the line and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-781-01]
  - (used for the line and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-084-01]
  - (used for the date; also there: camps: base camp 4,700 m on 4 April, Camp 1 5,300 m, Camp 2 (advanced base) 5,800 m, Camp 3 6,400 m on 7 May, Camp 4 7,000 m on 8 May, Camp 5 7,410 m on 9 May, Camp 6 7,800 m on 14 May, top on 15 to 17 May) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-551-01]

### 2. Southeast Ridge (Japanese Route 1970)

- id: `southeast-ridge`; also known as: SE Ridge; South Ridge (AAJ 1971 title "Makalu's South Ridge"); S Face-SE Ridge (1954 attempt)
- Normal route: no; status: climbed; grade: none given by sources
- Description: A very long ridge climbed over the South Col and the Black Gendarme, then by the eastern cwm to the top. The 1970 Japanese team reported that the Black Gendarme was the hardest part and took 18 days to pass; later parties (1995, 2004) camped or bivouacked in the eastern cwm and found steep, exposed ground above 8100m.
- First ascent: 1970-05-23 (spring), Yuichi Ozaki (Japan), Hajime Tanaka (Japan); oxygen used (climbing); expedition style with six high camps; summit at 19:10. (used for the party; also there: 2:30 am from Camp 6 on the 23rd, top at 7:10 pm) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-701-01]
- First winter ascent: none recorded
- First in autumn: 1995-10-09, Andrew (Andy) Collins (UK (HDB); USA (8000ers.com)), Daniel Lee (Dan) Mazur (USA (HDB); UK (8000ers.com)), Aleksei (Alex) Nikiforov (Russia), Jonathan C. Pratt (UK); no oxygen; no fixed camps above the South Col, bivouacs only. (used for the date, the party and the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212] Note: Derived by the compilers from the order of the HDB Peak Expeditions Report (the only autumn success listed on the SE Ridge), not stated outright by any source. Date and names as in the 8000ers.com routes table and the HDB ascent list; HDB expedition row: "1995 Aut Nepal USA, France, Russia, Switzerland, UK Daniel Mazur SE Ridge Success 4 MAKA-953-01".
- Repeats: 8000ers.com counts 8 ascents to 31.12.2009, 5 of them without oxygen. HDB successes on the ridge: 1970 (Japan, 2), 1976 (Spain, 1, with the Czechoslovaks descending this way), 1995 (4), 2004 (1, approached from Tibet over the South Col). Later HDB entries on the SE Ridge (2004, 2008, 2010, 2014, UK) are all unsuccessful.
- Notable:
  - 1954 spring: first attempt on Makalu, by the Californian Makalu Expedition (leader William Siri), abandoned at 7150m as the monsoon came near (HDB MAKA-541-01).
  - 1970: HDB records the "1st ascent of Makalu SE Summit" by the Japanese expedition.
  - 1976-05-24: Jordi Camprubi Casas (Spain) reached the summit by this ridge together with two Czechoslovak climbers who had come up the South Pillar (HDB MAKA-761-02).
  - 1980 autumn and 1984 spring: Doug Scott's teams reached 8075m and 8370m on the ridge (HDB Peak Expeditions Report).
  - Winter: 1980-81 Italian-Swiss attempt reached 7350m (leader Renato Casarotto); 1986 Japanese attempt (Noboru Yamada) abandoned in bad weather (HDB MAKA-804-01, MAKA-864-01).
  - 2004-05-29: Yannick Marcel Graziani (France) summited alone from a three-man team that had started on the East Ridge in Tibet and crossed the South Col (5600m) into Nepal to join the SE Ridge (HDB MAKA-041-07).
  - 1970 first ascent: the second summiter is "Hajime Tanaka" in HDB and 8000ers.com, "A. Tanaka" in Wikipedia.
- Sources:
  - (used for the date and the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line; also there: 2 on top by the database's count; record MAKA-701-01) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - "Southeast Ridge FA of ridge attempted by the Americans in 1954," [https://en.wikipedia.org/wiki/Makalu]
  - (used for the line; also there: hardest at 8,400 m, where a rock step of 50 to 75 m was passed through deep snow) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-953-01]
  - (used for the line and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-041-07]
  - (used for the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-541-01]
  - (used for the line; also there: 18 days went on the Black Gendarme) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-701-01]

### 3. West Pillar (French Route 1971)

- id: `west-pillar`; also known as: W Pillar; W Pillar (Ridge); West Buttress; West Ridge
- Normal route: no; status: climbed; grade: HDB note from Roskelley: some upright pitches of class 6; Batard on the 8000m step: 4 degree difficulty (as given, systems not specified)
- Description: The prominent pillar on the west side: snow ridge to the foot of the pillar, steep granite walls on the pillar proper (main difficulties end at about 7750m), a 50m rock step at about 8000m and easier ground to the summit. Roskelley described vertical pitches of "class 6" at altitude; ExplorersWeb calls it very exposed, technically very difficult, and especially so in Makalu's winds.
- First ascent: 1971-05-23 (spring), Bernard Mellet (France), Yannick Seigneur (France); oxygen used (climbing); expedition style, six high camps; summit at 16:15. (used for the date, the party, the leader and the claim of a first) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/]
- First winter ascent: none recorded
- First in autumn: 1991-10-02, Manu Badiola Otegi (Spain), Carles Valles Ocana (Spain); no oxygen; summits at 11:30 and 12:00; Badiola died in a fall on the descent. (used for the date and the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-913-01] Note: Derived by the compilers from the order of the HDB Peak Expeditions Report, not stated outright by any source. Loretan and Troillet reached the summit earlier the same morning (10:00, 10:30) by their variant, having joined the pillar at about 6500m (see west-pillar-loretan-troillet-variant); HDB numbers both parties as the same ascent ("37th w/Swz", "37th w/Spa").
- Repeats: ExplorersWeb (2022): of 13 expeditions on the whole West Pillar seven were successful. 8000ers.com counts 12 ascents (10 without oxygen) to 31.12.2009 plus 2 on the 1991 variant. HDB successes: 1971, 1980, 1988, 1990, 1991 (two teams), 2004; later HDB entries on the pillar (2005, 2009, 2025) are unsuccessful.
- Notable:
  - 1980-05-15: second ascent, John Roskelley alone to the summit from a four-man team, no oxygen and no Sherpas above base camp (HDB MAKA-801-01). The HDB record has its "Success Disputed or Unverified" box ticked without giving a reason; see disputes[].
  - 1988-04-27: Marc Batard, alone from his second snow cave, summit at 9:45 am and descent by the normal route: first traverse of Makalu (HDB MAKA-881-01).
  - 1990-05-18: Kitty Calhoun and John Schutt (USA), no oxygen: first ascent of Makalu by a woman (HDB MAKA-901-01).
  - 1991-10-02: Manu Badiola (Spain) fell from about 8300m on the descent after summiting (HDB MAKA-913-01).
  - 2004: four members of a Kazakh-led expedition summited (17 and 20 May); Vladislav Terzyul (Ukraine) and Jay Sieger (USA) did not return from the 17 May ascent (HDB MAKA-041-01).
  - Winter attempts: Ivan Ghirardini solo to 7000m (January 1982); Krzysztof Wielicki solo to about 7300m (January 1991) (HDB MAKA-814-02, MAKA-904-01).
  - 1983 autumn: two members of a New Zealand-Australian expedition died on the pillar (avalanche 3 Oct, fall 15 Oct) (HDB Peak Deaths Report).
- Sources:
  - (used for the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the date, the party, the leader and the claim of a first) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/]
  - (used for the line) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/]
  - (used for the line) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/]
  - (used for the line, the style and whether oxygen was used) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-801-01]
  - (used for the difficulty and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-881-01]
  - "The very technical West Pillar route was climbed in May by Frenchmen B. Mellet and Y. Seigneur." [https://en.wikipedia.org/wiki/Makalu]
  - (used for the line; also there: 2 on top by the database's count; record MAKA-711-01) [https://www.himalayandatabase.com/scripts/peakexp.php]

### 4. West Pillar variant from the West Face side (Loretan-Troillet 1991)

- id: `west-pillar-loretan-troillet-variant`; also known as: W Pillar (variant); 8000ers.com route 3 b
- Normal route: no; status: climbed; grade: none given by sources
- Description: After abandoning a West Face attempt at 7800m, the two Swiss gained the West Pillar part-way up from the West Face side and followed the pillar to the summit in a single lightweight push from base camp with no fixed camps. HDB puts the junction at 6500m, ExplorersWeb at 6,700m.
- First ascent: 1991-10-02 (autumn), Erhard Loretan (Switzerland), Jean Fernand Troillet (Switzerland); no oxygen; lightweight, no fixed camps; summits at 10:00 and 10:30. (used for the figures; also there: 9 pm at the Spaniards' bivouac at 7,900 m) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-913-04]
- First winter ascent: none recorded
- Repeats: 8000ers.com lists 2 ascents (the first-ascent pair) to 31.12.2009.
- Notable:
  - Both climbers were back in base camp the same evening (7:00 pm and 8:00 pm) (HDB MAKA-913-04).
- Sources:
  - (used for the date and the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line and the figures) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/]

### 5. South Face (Yugoslav Route 1975)

- id: `south-face-yugoslav`; also known as: S Face
- Normal route: no; status: climbed; grade: none given by sources
- Description: A big-face route climbed in expedition style with five camps to about 8050m; the first team reached the top of the South Face four hours before the summit. The leader reported falling ice as a serious problem on the face; Beghin in 1989 called the 8000-8150m section of this route its most difficult part.
- First ascent: 1975-10-06 (autumn), Stanislav (Stane) Belak-Srauf (Yugoslavia), Marjan Manfreda (Yugoslavia); Belak with oxygen (all but the last 100m), Manfreda without; 7 summiters between 6 and 11 October. (used for the account of this route; also there: start from Camp 5; top of the face at 12:40 pm, summit at 16:40) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-753-01]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 7 ascents with oxygen and 1 without (the 1975 expedition) to 31.12.2009. HDB lists one later attempt on "S Face (Yugoslav 1975 rte)" (Netherlands, spring 1987, unsuccessful); Beghin (1989) joined the upper part of this route.
- Notable:
  - Earlier attempts on the South Face: Yugoslavia autumn 1972 (leader Ales Kunaver), Austria spring 1974, international expedition autumn 1974 (HDB Peak Expeditions Report).
  - First ascent of Makalu without oxygen (Marjan Manfreda) (HDB MAKA-753-01; 8000ers.com general info).
  - Wikipedia: the third time an eight-thousander was climbed by one of its great faces.
- Sources:
  - (used for the date and the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-753-01]
  - "an expedition led by Aleš Kunaver reached the top of Makalu up its steep southern side, becoming the first Slovenes to summit an eight-thousander." [https://en.wikipedia.org/wiki/Makalu]
  - (used for the date) [https://www.8000ers.com/cms/en/makalu-general-info-195/74.html]

### 6. South Pillar / Southwest Ridge (Czechoslovak Route 1976)

- id: `south-pillar-czechoslovak`; also known as: S Pillar; SE Buttress (HDB); SW Pillar; SW Ridge (8000ers.com fatalities table); South buttress
- Normal route: no; status: climbed; grade: none given by sources
- Description: A pillar line between the Yugoslav and Japanese routes that leads to Makalu South (the SE summit) and then joins the Southeast Ridge to the main summit. The 1973 attempt stopped at 8010m after a fatal fall; the 1976 expedition placed its top camp on the saddle below the summit at 7950m and descended by the Spanish (SE Ridge) route.
- First ascent: 1976-05-24 (spring), Milan Krissak (Czechoslovakia), Karel Schubert (Czechoslovakia); oxygen used (climbing); summit at 16:30 together with one Spanish climber from the SE Ridge; Schubert died on the descent. (used for the date and the party) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-761-01]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 2 ascents (the first-ascent pair) to 31.12.2009. HDB lists later unsuccessful attempts on the "SE Buttress" (Italy 1984 to 6800m, Japan 1990) and on a "SE Pillar" (USA 2001).
- Notable:
  - 1973-05-21: Jan Kounicky slipped at about 8010m, fell 80-100m and died on 26 May at Camp 5 (7850m) after team-mates tried for days to bring him down (HDB MAKA-731-01).
  - 1976: Karel Schubert was forced to spend the night at about 8300m on the descent and was missing from 25 May; HDB notes his body was found by a Spanish party in spring 1989 (HDB MAKA-761-01).
  - HDB records the 1976 climb as the "2nd ascent of Makalu SE Summit"; Wikipedia says Makalu South was climbed by 11 expedition members (unsourced there).
  - Winter 2000-01: Wielicki's team reached 6400m on the "S Pillar-S Col" line before wind destroyed the camp (HDB MAKA-004-01).
- Sources:
  - (used for the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-731-01]
  - "Route goes via south buttress to Makalu South and then via southeast ridge." [https://en.wikipedia.org/wiki/Makalu]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-761-01]

### 7. Left edge of West Face to Northwest (North) Ridge (Kukuczka 1981, "Kukuczka Rib")

- id: `west-face-left-nw-ridge-kukuczka`; also known as: lower W Face-NW Ridge (8000ers.com); W Face-N Ridge (HDB); Kukuczka Rib; north-western side and north crest
- Normal route: no; status: climbed; grade: none given by sources
- Description: A spur on the left side of the West Face, gained by the Roger Baxter-Jones couloir line to 7000m, reaching the ridge at about 7500m and following the previously unclimbed ridge to about 8000m, then the upper normal route. Kurtyka described it as a spur short-cutting the ascent to the normal route's Camp 3; a 1982 party retreating down it reported mostly hard ice of 60-65 degrees with some rock.
- First ascent: 1981-10-15 (autumn), Jerzy Kukuczka (Poland); solo, alpine style, no oxygen; left BC 12 Oct, summit 15 Oct at 16:30, back in BC 16 Oct. (used for the date and the climber; also there: 15 October; the last ridge had not been climbed before) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-813-01]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 10 ascents, all without oxygen, on "lower W Face-NW Ridge" to 31.12.2009. HDB lists Spanish successes on the "Kukuczka Rib" in autumn 1990 (direct to NW Ridge) and autumn 1991 (two teams, "Makalu La-Kukuczka Rib").
- Notable:
  - The Nepalese ministry at first "disregarded" the solo claim; in May 1982 the next summiters found the toy Kukuczka said he had left near the top (HDB MAKA-813-01, MAKA-821-01). See disputes[].
  - The ascent followed the trio's attempt on the West Face proper, which reached about 7900m (see west-face-direct-attempts).
- Sources:
  - (used for the date and the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line and the figures) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line and the figures; also there: 12 October: from 5,400 to 7,000 m) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-813-01]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-823-01]
  - (used for the line) [https://explorersweb.com/the-lone-wolves-of-makalu/]
  - "On 15 October renowned Polish climber Jerzy Kukuczka ascended Makalu via a new route up the north-western side and north crest." [https://en.wikipedia.org/wiki/Makalu]
  - (used for the line and the difficulty; also there: 1,500 m down hard ice of 60 to 65 degrees) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-823-03]

### 8. Southeast Ridge - East Face (Korean Route 1982)

- id: `southeast-ridge-east-face-korean`; also known as: SE Ridge-E Face; Korean face
- Normal route: no; status: climbed; grade: none given by sources
- Description: The Korean team used a new lower start that rejoins the Southeast Ridge near the South Col (Camp 3, about 6600m), followed the ridge past the Black Gendarme to Camp 5, then left it for a more direct line up the East Face to the summit. Strong winds held the team for almost two weeks between Camps 4 and 5.
- First ascent: 1982-05-20 (spring), Young-Ho Heo (S Korea), Ang Phurba Sherpa (Nepal), Pasang Norbu/Nurbu Sherpa (Nepal); oxygen used (climbing); HDB ascent list marks Pasang Norbu without oxygen; summit at 14:00 from Camp 6. (used for the account of this route) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-821-01]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 3 ascents (the first-ascent party) to 31.12.2009. HDB lists one later attempt on "SE Ridge (S Korean 1982 rte)" (USA/UK, spring 1983, unsuccessful).
- Notable:
  - The summit party found near the top the toy left by Kukuczka the previous October (HDB MAKA-821-01).
- Sources:
  - (used for the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-821-01]

### 9. West Face (to about 8000m) - Northwest Ridge (Polish Route, Czok 1982)

- id: `west-face-right-nw-ridge-polish`; also known as: upper W Face-NW Ridge (8000ers.com); W Face-NW Ridge (HDB); Makalu West Face (Himalayan Journal title)
- Normal route: no; status: climbed; grade: none given by sources
- Description: A line on the West Face well to the right of Kukuczka's spur and more direct toward the summit, reaching the Northwest Ridge at Camp 4 (8000m) and finishing up the ridge. The team reported the hardest ground above Camp 3 to the ridge and a nearly vertical 100m of ice above Camp 2.
- First ascent: 1982-10-10 (autumn), Andrzej (Leszek) Czok (Poland); expedition style with four camps; Czok alone to the summit at 12:45 after two further nights at Camp 4 without oxygen (HDB: oxygen used for sleeping on the first night; HDB ascent list marks oxygen "Y"). (used for the date, the climber and the style; also there: the high camp was reached by three on the evening of 7 October) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-823-01]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 1 ascent to 31.12.2009.
- Notable:
  - Tadeusz Szulc died on 26 September 1982 while fixing ropes (HDB: probable heart attack, 6800m).
- Sources:
  - (used for the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line; also there: the 1982 line was far to the right of the 1981 one and more direct) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-823-01]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-823-01]
  - "On 10 October Polish climber Andrzej Czok ascended Makalu via West face till 8000m and north-western ridge." [https://en.wikipedia.org/wiki/Makalu]
  - (used for the line and the figures) [https://explorersweb.com/the-lone-wolves-of-makalu/]

### 10. West Face (right of the Kukuczka line) - Northwest Ridge (Nottaris 1984)

- id: `west-face-middle-nw-ridge-nottaris`; also known as: middle W Face-NW ridge (8000ers.com); W Face-NW Ridge up; variation down (HDB)
- Normal route: no; status: climbed; grade: none given by sources
- Description: A line on the West Face to the right of the Kukuczka route, first tried by Nottaris and Troillet in 1982 (to 8200m after joining Kukuczka's route at 7100m). In 1984 Nottaris climbed alone from 6850m, bivouacked at 7800m and reached the summit at 7 pm; the hardest section was 60-degree ice and rock between 6400m and 6900m.
- First ascent: 1984-09-29 (autumn), Romolo Nottaris (Switzerland); no oxygen; alone above the fixed ropes (250m fixed to 6850m by the three-man team); summit at 19:00. (used for the climber and the style) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-843-02]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 1 ascent to 31.12.2009.
- Notable:
  - Descent: normal route to 7500m, then more direct route to base camp (HDB MAKA-843-02).
  - 8000ers.com lists the summiter's nationality as ITA; HDB as Switzerland.
  - The expedition's liaison officer died of pulmonary edema at base camp on 13 September 1984 (HDB MAKA-843-02; 8000ers.com fatalities table).
- Sources:
  - (used for the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the difficulty and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-843-02]
  - (used for the line and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-823-03]
  - (used for the line) [https://explorersweb.com/the-lone-wolves-of-makalu/]

### 11. South Face, right-hand part (Beghin 1989, direct start to the Yugoslav Route)

- id: `south-face-direct-beghin`; also known as: S Face, right hand part (8000ers.com); Direct South Face; S Face up; NW Ridge down (HDB)
- Normal route: no; status: climbed; grade: none given by sources
- Description: A new start on the South Face that joins the 1975 Yugoslav route high on the face. Beghin climbed alone from 7100m with bivouacs at 7700m and 8200m; he reported a 25m section of loose rock at 7300m as the most dangerous part and the 8000-8150m section of the Yugoslav route (rock and ice under powder snow) as the hardest, and could not have descended the route above 7600m.
- First ascent: 1989-10-06 (autumn), Pierre Beghin (France); no oxygen; solo from 7100m; summit at 14:45; descended the NW Ridge (traverse). (used for the climber and the line; also there: 5 October; the climber thought it unsafe) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-893-04]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 1 ascent to 31.12.2009.
- Notable:
  - ExplorersWeb: on the descent of the normal route two avalanches struck him and took his gloves and both ice axes, and was carried about 400 metres.
- Sources:
  - (used for the date and the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - "solo new start by Frenchman Pierre Beghin to 1975 Yugoslav route." [https://en.wikipedia.org/wiki/Makalu]
  - (used for the line; also there: 1 on top by the database's count; record MAKA-893-04) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line and the figures) [https://explorersweb.com/the-lone-wolves-of-makalu/]
  - (used for the accident; also there: each avalanche took an ice axe) [https://explorersweb.com/the-lone-wolves-of-makalu/]

### 12. East Ridge to the plateau east of the Makalu La, then Northwest Ridge (Japanese Route 1995, from Tibet)

- id: `east-ridge-japanese`; also known as: E Ridge to NW Ridge (8000ers.com); E Ridge to plateau E of Makalu La-NW Ridge (HDB); Japanese NE Ridge (HDB 2004 note)
- Normal route: no; status: climbed; grade: none given by sources
- Description: From a base camp in Tibet the team climbed the south side of the East Ridge to gain the ridge (Camps 4 and 5), crossed a 7300m junction peak to the plateau east of the Makalu La and finished up the normal route's Northwest Ridge. 5600m of rope was fixed; the hardest part was a very sharp corniced snow and ice ridge between Camps 3 and 5.
- First ascent: 1995-05-21 (spring), Toshihiko Arai (Japan), Masayuki Matsubara (Japan), Osamu Tanabe (Japan), Atsushi Yamamoto (Japan); oxygen used (climbing and sleeping); expedition style, 5600m of fixed rope; four more members summited on 22 May. (used for the date; also there: 21 May: 4 am from Camp 7, top at 12:45 pm) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-951-01]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 8 ascents (the 1995 expedition) to 31.12.2009. HDB lists a French attempt on the East Ridge in spring 2004 to 6100m.
- Notable:
  - HDB counts it as the first attempt and first ascent from Tibet.
  - A 1996 HDB entry (Chinese team, "NE Ridge (Japanese 1986 rte)") gives a different year for a Japanese north-east ridge line; not reconciled here.
- Sources:
  - (used for the line) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line; also there: 8 on top by the database's count; record MAKA-951-01) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-951-01]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-951-01]

### 13. West Face (Russian Route 1997), finishing by the top of the West Pillar

- id: `west-face-russian`; also known as: W Face-S Ridge (8000ers.com); W Face-W Pillar-S Ridge (HDB)
- Normal route: no; status: climbed; grade: none given by sources
- Description: The wall starts at about 5800m; the line runs on the West Face just left of the West Pillar, with ice of 50 degrees where avalanches fall and eight rope lengths of upright rock and ice, joins the top of the West Pillar at 8000m and finishes by the West Pillar route. The summit push took bivouacs at 7600m, 7670m, 7750m, 8000m and 8150m.
- First ascent: 1997-05-21 (spring), Alexei Bolotov (Russia), Igor Bougatshevski (Russia), Yuri Ermachek (Russia), Nikolai (Nike) Jiline (Russia), Dmitri Pavlenko (Russia); HDB: oxygen for medical use only on the expedition record; the HDB ascent list marks four summiters without oxygen and one with. (used for the account of this route) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-971-01]
- First winter ascent: none recorded
- Repeats: 8000ers.com counts 5 ascents (the first-ascent party) to 31.12.2009.
- Notable:
  - Two members died: Salavat Khabibulin on 21 May at about 8200m on the summit attempt (exhaustion) and Igor Bougatshevski on 24 May, hit by falling rock on the descent after summiting (HDB MAKA-971-01).
  - Wikipedia: the ascent came after seven tries without success from 1977 to 1996 and won the 1998 Piolet d'Or.
  - HDB: "1st ascent by W Face".
- Sources:
  - (used for the date and the line; also there: date 21 May 1997, 5 ascents counted, 4 of them without oxygen) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212]
  - (used for the line; also there: 5 on top by the database's count, 2 dead; record MAKA-971-01) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the account of this route; also there: the climbers called it the hardest climb of their lives) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-971-01]
  - "After seven failed attempts between 1977 and 1996, the West face was finally ascended." [https://en.wikipedia.org/wiki/Makalu]
  - "This ascent won the 1998 Piolet d'Or" [https://en.wikipedia.org/wiki/Makalu]

### 14. Southwest Face - West Pillar - Southwest Ridge (Ukrainian Route 2010)

- id: `southwest-face-ukrainian`; also known as: SW Face-W Pillar-SW Ridge (HDB); South Face/West Pillar (Schmidt dispatch quoted by HDB)
- Normal route: no; status: climbed; grade: none given by sources
- Description: A new route on the south-west face joining the West Pillar line, climbed in expedition style with five camps. The three summiters reached the top between 18:15 and 20:00, could not go back by their route and descended the normal route, where another climber helped them down.
- First ascent: 2010-05-23 (spring), Sergei Bublyk (Ukraine), Volodymir Roshko (Ukraine), Dmytro Venslavovsky (Ukraine); no oxygen (taken, not used); expedition style, five high camps; descent by the normal route. (used for the date and the party) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-101-11]
- First winter ascent: none recorded
- Repeats: not stated by sources
- Notable:
  - Not in the 8000ers.com route list, whose statistics end on 31.12.2009.
  - Rescue: on 24 May Marty Schmidt, climbing the normal route, met the three descending Ukrainians, gave water and gloves and short-roped the third down 300m (dispatch quoted in HDB MAKA-101-11).
- Sources:
  - (used for the line) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-101-11]

### 15. West Face, central headwall (direct line; attempts only)

- id: `west-face-direct-attempts`; also known as: W Face; W Face (new rte); W Face (Swiss rte)
- Normal route: no; status: attempted-only; grade: MacIntyre, quoted in HDB: (alpine grade 6) for one 40m ice gully pitch
- Description: The central West Face: three icefields and three rock bands to the foot of a final headwall at about 7900m, which no party recorded here has climbed directly; the 1997 Russian route lies further right beside the West Pillar. In 1981 the three-man team climbed one 40m pitch in six hours (alpine grade 6) before retreating.
- First winter ascent: none recorded
- Repeats: not stated by sources
- Notable:
  - 1977 spring: USA/UK/Yugoslavia expedition (leaders Jeff Long, John Roskelley) abandoned at 7000m: avalanche danger and illness (HDB MAKA-771-01).
  - 1981 spring: Kurtyka, MacIntyre and party to about 6700-6800m; 1981 autumn: Kurtyka, Kukuczka, MacIntyre to about 7900m (HDB MAKA-811-01, MAKA-813-01).
  - 1991 spring: Italian "W Face (new rte)" attempt (leader Casimiro Ferrari) to 7300m (HDB MAKA-911-02).
  - 1991 autumn: Loretan and Troillet to 7800m below the rock wall before switching to the West Pillar (HDB MAKA-913-04).
  - 1993 spring: Jeff Lowe to 7000m; 1996 autumn: Yasushi Yamanoi solo to 7400m, hit by falling rock (ExplorersWeb; HDB Peak Expeditions Report).
  - 2008 autumn (Steve House, to 6550m), 2009, 2011 and 2024 autumn (Ukraine): further HDB entries listing the West Face, none successful.
  - Wikipedia counts "seven failed attempts between 1977 and 1996" on the West Face before the Russian ascent.
- Sources:
  - (used for the line and the figures; also there: three ice fields and three rock bands to the foot of the headwall) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-813-01]
  - (used for the account of this route) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-813-01]
  - (used for the line and the figures; also there: snow at 50 degrees, then 90 degrees above 7,800 m) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-913-04]
  - (used for the line) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line, the style and the figures; also there: a solo try of autumn 1996 ended at 7,400 m under falling rock) [https://explorersweb.com/the-lone-wolves-of-makalu/]
  - (used for the line; also there: ended by bad weather; record MAKA-243-01) [https://www.himalayandatabase.com/scripts/peakexp.php]

### 16. From Tibet over Kangchungtse (NW Ridge and North Face) to the Makalu La and NW Ridge (Lafaille 2004; attempt)

- id: `tibet-kangchungtse-north-face-to-makalu-la`; also known as: NW Ridge-N Face of Kangchungtse-Makalu La-NW Ridge (HDB)
- Normal route: no; status: attempted-only; grade: none given by sources
- Description: A solo line from Tibet up the NW Ridge and North Face of Kangchungtse (Makalu II), over its summit to the Makalu La plateau, then the normal route. Lafaille reached 7700m on the normal route above the La before turning back exhausted and descended the Nepal side.
- First winter ascent: none recorded
- Repeats: not stated by sources
- Notable:
  - Lafaille called the Kangchungtse section his hardest solo climb of all (HDB) and technically harder than the Bonington route on Annapurna South Face.
  - The HDB record has its "Success Disputed or Unverified" box ticked; the record does not say what is disputed (no Makalu summit was claimed).
- Sources:
  - (used for the line; also there: record MAKA-041-08) [https://www.himalayandatabase.com/scripts/peakexp.php]
  - (used for the line and the figures; also there: midnight start; back from 7,700 m at 2 am on the 18th, tired and cold) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-041-08]

## Seasons

| Season | Months | Note | Quote |
|---|---|---|---|
| spring (pre-monsoon) | April to early June; most summits in May | 916 of the 976 ascents in the Himalayan Database (to spring 2026) are in spring; summit dates in the report run from 10 April to 5 June (computed from the Peak Ascents Report rows). | (used for the season) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |
| autumn (post-monsoon) | late September to mid October | 54 ascents in autumn, summit dates from 24 September to 15 October; the last autumn ascents in the report are three on 30 September 2011. HDB lists 97 autumn expeditions, 20 of them successful. Most of the new routes of 1975-1991 were climbed in autumn. | (used for the date; also there: in the database's list of ascents under 30 September, 2011, at 14:30) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |
| winter | December to February | 6 ascents in the HDB report: 2 on 9 February 2009 and 4 recorded on 15 January 2026. The 2026 ascents are disputed (ExplorersWeb: "claimed", no summit evidence published as of late January 2026; it counts only two winter summiters); see disputes[]. HDB statistics list 16 winter expeditions, 2 marked successful. | (used for the season) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |
| summer (monsoon) | June to August | No summer ascent and no summer expedition appears in the HDB reports for Makalu (the summer query returns no ascent rows; 916 spring + 54 autumn + 6 winter = 976). | (used for the season) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |

**Winter history.** ExplorersWeb (31 Jan 2026): In winter 13 expeditions came to Makalu in vain before the first success. Attempts recorded by HDB: 1980-81 SE Ridge (Italy/Switzerland, 7350m, -48 degrees at 7200m); 1981-82 normal route (UK) and West Pillar solo (Ghirardini, 7000m); 1985-86 normal route (Japan; Messner); 1986 SE Ridge (Japan); 1987-88 normal route (Poland); 1990-91 Wielicki (7400m normal route, 7300m West Pillar solo); 1996-97 normal route (Spain); 2000-01 Wielicki (West Pillar, South Pillar-South Col, NW side to 7100m); 2005-06 Lafaille solo, disappeared after leaving his 7600m camp on 27 January 2006; 2007-08 Italian and Kazakh teams (to 7480m). First winter ascent 9 February 2009, Simone Moro and Denis Urubko, no oxygen, summit at 13:53 (HDB MAKA-084-01). 2024-25: first commercial winter attempt, with oxygen, to 7900m. 15 January 2026: HDB records 4 summiters (oxygen used) and 2 deaths on the descent; ExplorersWeb calls this a "claimed second winter ascent" and reported that no summit evidence had been published as of late January 2026 (disputed, see disputes[]). Wind is the constant cause given for failure. Sources: https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/ ; https://www.himalayandatabase.com/scripts/peakexp.php ; https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-084-01

- HDB "winter" seasons are labelled by the year in which they start: the 9 February 2009 ascent is listed as "2008 Win" and the 15 January 2026 ascent as "2025 Win".
- ExplorersWeb (2022) cites to 2019: 568 summiters, 240 without supplemental oxygen. HDB to spring 2026: 976 ascents, 265 without oxygen (the HDB figure counts ascents, not people).
- HDB expedition statistics to spring 2026: 398 expeditions, 187 successful (the Peak Expeditions Report lists 404 rows, including parties that did not climb); 54 deaths in the Peak Deaths Report.
- Guide quoted by ExplorersWeb (2022): avalanches are not common, which makes it one of the safer 8,000m peaks, though it stays a technical climb (opinion of one guide).
- ExplorersWeb (31 January 2026) gives 891 people as having summited Makalu; HDB counts 976 ascents (ascents, not people) to spring 2026.

## Notable items (chronological)

| Date | Kind | Title | What happened | People (as sourced) | Quote |
|---|---|---|---|---|---|
| 1954 | other | First attempts and reconnaissances | Spring 1954: the Californian Makalu Expedition tried the S Face-SE Ridge to 7150m and a New Zealand party reconnoitred the Makalu La side to 7000m. Autumn 1954: the French reconnaissance reached 7800m on the Makalu La-NW Ridge. | William Siri, Edmund Hillary, Jean Franco | (used for the year, the party and the line; also there: ended by bad weather; record MAKA-541-01) [https://www.himalayandatabase.com/scripts/peakexp.php] |
| 1955-05-15 | first | First ascent; nine reach the summit in three days | Couzy and Terray on 15 May; Franco, Magnone and Gyaltsen Norbu Sherpa on 16 May; Bouvier, Coupe, Leroux and Vialatte on 17 May. Oxygen was used. | Jean Couzy, Lionel Terray, Jean Franco, Guido Magnone, Gyaltsen Norbu Sherpa, Jean Bouvier, Serge Coupe, Pierre Leroux, Andre Vialatte | "Gyalzen Norbu Sherpa summitted the next day, followed by Jean Bouvier, Serge Coupé, Pierre Leroux and André Vialatte on the 17th." [https://en.wikipedia.org/wiki/Makalu] |
| 1961-05-18 | other | 1961 attempt reaches 8350m | Hillary's Himalayan Scientific and Mountaineering Expedition (the Silver Hut expedition) reached 8350m on the Makalu La side and abandoned because of altitude sickness. Wikipedia describes it as an attempt without oxygen; the HDB record has its oxygen boxes ticked as used (climbing, medical). Not reconciled. | Edmund Hillary | (used for the figures; also there: given up at 8,350 m with altitude sickness) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-611-01] |
| 1973-05-21 | accident | Fatal fall at 8010m on the South Pillar | One climber slipped on a steep snow slope at about 8010m, fell 80-100m and was badly injured; he could not be brought down from Camp 5 (7850m) and died there on 26 May. The summit attempt was abandoned. | Jan Kounicky | (used for the figures and the accident; also there: a slip at about 8,010 m at 10 am and a fall of 80 to 100 m; the climber could not walk) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-731-01] |
| 1975-10-06 | first | South Face climbed; first ascent without oxygen | First ascent of the South Face by the Yugoslav expedition; Marjan Manfreda reached the summit without oxygen. ExplorersWeb says that he had meant to use oxygen but his set failed. | Stanislav (Stane) Belak-Srauf, Marjan Manfreda | (used for whether oxygen was used; also there: the oxygen set had failed) [https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/] |
| 1976-05-24 | accident | Death after the first ascent of the South Pillar | One of the two Czechoslovak summiters was forced to spend the night at about 8300m on the descent and was missing from 25 May; a rescue attempt stopped on 26 May. | Karel Schubert | (used for the climber and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-761-01] |
| 1980-05-15 | record | West Pillar by a four-man team without oxygen or Sherpas | Second ascent of the West Pillar; one member reached the summit, with 10,000 feet of fixed rope, no oxygen and no Sherpas above base camp. | John Fenton Charles Roskelley | (used for the style, whether oxygen was used and the figures) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-801-01] |
| 1981-10-15 | first | Solo new route, alpine style | After the three-man West Face attempt, Kukuczka left base camp alone on 12 October and reached the summit on 15 October by the left side of the West Face and the unclimbed ridge above. | Jerzy Kukuczka | (used for the climber and the style) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-813-01] |
| 1988-04-27 | record | West Pillar in one push and first traverse | Batard left base camp (4950m) at 2 pm on 26 April and reached the summit at 9:45 am on 27 April by the West Pillar, which had been fixed to 7750m beforehand, then descended the normal route. ExplorersWeb gives 19 hours 45 minutes base camp to summit. | Marc Marie Bernard Batard | (used for the climber and the figures) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/] |
| 1988-10-01 | accident | Avalanche at 8100m; climber survives a 400m fall | Two members of a UK-led expedition on a summit bid were avalanched at about 8100m; one fell 400m with head injuries and was helped down by his partner over five days. | Richard Frank (Rick) Allen, Alan Charles Hinkes | (used for the party and the accident) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-883-01] |
| 1990-05-18 | first | First ascent by a woman, by the West Pillar | Kitty Calhoun, leader of the expedition, summited with John Schutt without oxygen. | Catherine Howell (Kitty) Calhoun, John Schutt | (used for the claim of a first) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-901-01] |
| 1991-10-02 | accident | Fatal fall from 8300m after a West Pillar ascent | Stones fell at 8300m during the descent and one of the two Spanish summiters fell down the east side. | Manu Badiola Otegi | (used for the figures; also there: stones fell at 8,300 m at 12:30 pm on the way down) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-913-01] |
| 1994-05-15 | record | Fast no-oxygen ascent of the normal route | Boukreev and Beidleman left base camp at 6:30 pm on 13 May and summited at 4:15 pm on 15 May without oxygen; a storm-flattened tent at Camp 3 cost several hours. Wikipedia gives 46 hours (unsourced there). HDB notes that an earlier report of a 29 April summit was withdrawn: the two were the only summiters of the expedition. | Anatoli Boukreev, Neal Jay Beidleman | (used for the date and the party) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-941-01] |
| 1995-05-21 | first | First ascent from Tibet | Japanese Alpine Club expedition by the East Ridge; eight members summited on 21 and 22 May. | Toshihiko Arai, Masayuki Matsubara, Osamu Tanabe, Atsushi Yamamoto | (used for the claim of a first) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-951-01] |
| 1997-05-21 | first | West Face climbed; two deaths; Piolet d'Or | Five Russians reached the summit by the West Face. One member died of exhaustion at about 8200m on the summit attempt and one summiter was killed by rockfall on the descent on 24 May. | Alexei Bolotov, Yuri Ermachek, Dmitri Pavlenko, Igor Bougatshevski, Nikolai (Nike) Jiline, Salavat Khabibulin | (used for the party and the accident; also there: one left with frostbite, one was killed by a stone, one died of exhaustion) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-971-01] |
| 2002-05-31 | accident | Helicopter lost after leaving base camp: 6 dead | Six Nepali staff of a Spanish West Pillar expedition were killed when a helicopter went missing after departing from base camp; it was never found. | - | (used for the accident) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-021-04] |
| 2004-05-17 | accident | Two summiters lost on the West Pillar descent | Two members reached the summit at 7:30 pm on 17 May; one was seen the next morning at about 8300m and found dead there, the other was never seen again. | Jay Sieger, Vladislav Terzyul | (used for the party; also there: 6 am on the 17th from Camp 4, top at 7:30 pm) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-041-01] |
| 2006-01-27 | accident | Disappearance on a solo winter attempt | Lafaille left his camp at about 7600m for the summit at 4:30 am on 27 January 2006 and was not heard from again; searches by helicopter found only a tent. HDB and ExplorersWeb give a crevasse fall as the likely cause. | Jean-Christophe Lafaille | (used for the date; also there: last call at 4:30 am on 27 January) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-054-01] |
| 2009-02-09 | first | First winter ascent | Moro and Urubko, without oxygen, summited at 13:53 in winds reported at 120kph and were back in base camp on 10 February. | Simone Moro, Denis Viktorovich Urubko | (used for the date and the party; also there: early afternoon, wind of 120 km/h) [https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/] |
| 2010-05-24 | rescue | Three climbers helped down after a new-route ascent | After summiting their new south-west face route late on 23 May, three Ukrainian climbers descended the unfamiliar normal route; a climber on a summit bid met them one by one, gave water and gloves, and short-roped the third 300m down toward his tent at 7700m before continuing his own climb. | Marty Schmidt | (used for this event) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-101-11] |
| 2019-05-16 | accident | Two deaths at 8200m after summiting; a third death eight days later | Two Indian climbers died of exhaustion at about 8200m on 16 May 2019 after summiting; a Nepali climber died on 24 May (HDB: AMS, 6400m; Wikipedia list: storm, altitude sickness, with a cited news headline saying he died on the rescue mission for the two). | Narayan Singh, Dipankar Ghosh, Nima Tenji Sherpa | (used for the date and the party) [https://www.himalayandatabase.com/scripts/peakdead.php] |
| 2022-05-09 | first | First ski descent | Ballinger downclimbed about 15m from the true summit, then skied to crampon point at 5800m, removing skis once for a 60m rappel in the French Couloir. | Adrian John Ballinger | "Adrian Ballinger made the first ski descent, skiing from 15m below the summit to the foot of the glacier." [https://en.wikipedia.org/wiki/Makalu] |
| 2022-05-09 | record | 17h 18min from ABC to summit without oxygen | Egloff and Miranda left Advanced Base Camp (5700m) at 9 pm and summited at 14:33 on 9 May by the fixed normal route; round trip 25h 48min. | Karl Heinz Egloff, Luis Nicolas Miranda Rodriquez | (used for this event; also there: 25 h 48 min from and to advanced base) [https://explorersweb.com/makalu-fkt-ecuadorians-climb-in-17h-18m/] |
| 2024 | accident | Spring 2024: 2 deaths | HDB records two deaths in spring 2024 (one member, one hired), both from altitude sickness (7500m after summiting, and 8120m). The Wikipedia list gives exhaustion as the cause of one and a date two days later than HDB for the other. | - | (used for the year; also there: six expeditions that spring, all of them successful) [https://www.himalayandatabase.com/scripts/peakxstat.php] |
| 2025-01-26 | other | First commercial winter attempt reaches 7900m | A four-person Nepali-led team using bottled oxygen reached 7900m on the normal route before bad weather stopped it. | - | (used for the claim of a first and whether oxygen was used) [https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/] |
| 2025-05 | accident | Spring 2025: 1 death | HDB records one member death in spring 2025 (illness, 6600m). | - | (used for the year; also there: nine expeditions that spring, eight of them successful) [https://www.himalayandatabase.com/scripts/peakxstat.php] |
| 2026-01-15 | accident | Claimed winter summit (disputed); 2 of the 4 recorded summiters die on the descent | HDB records four summiters on 15 January 2026 on the normal route with oxygen, and two deaths the same day (a fall at 7500m and a disappearance at 7400m). ExplorersWeb calls it a "claimed second winter ascent", reports that one fell from above Camp 4 at about 7,500m and one went missing between Camp 4 and Camp 3, that the search was called off on 22 January, and that no summit evidence had been published as of late January 2026. See disputes[]. | - | (used for this event; also there: one expedition that winter, and it was successful) [https://www.himalayandatabase.com/scripts/peakxstat.php] |
| 2026-05-09 | accident | Spring 2026: 1 death in an avalanche at about 7100m | HDB and Wikipedia record one death on 9 May 2026 in an avalanche (HDB altitude 7100m). | - | (used for the year; also there: nine expeditions that spring, seven of them successful) [https://www.himalayandatabase.com/scripts/peakxstat.php] |
| 1954-2026 | other | Death toll | HDB Peak Deaths Report to spring 2026: 54 deaths. 8000ers.com fatalities table to 2009: 29. Wikipedia (as of December 2024, citing HDB): 800 summits and 50 deaths. The Wikipedia list also carries one death near base camp in October 2021 (described there as likely a trekker) that is not in the HDB report. | - | "As of December 2024, there had been 800 successful summits of Makalu and 50 deaths on the mountain." [https://en.wikipedia.org/wiki/List_of_deaths_on_eight-thousanders] |

## Disputes and conflicts between sources (recorded, not resolved)

### Kukuczka's solo ascent of 15 October 1981: recognition by the Nepalese authorities

| Version | Quote |
|---|---|
| Kukuczka reported reaching the summit alone on 15 October 1981 and leaving a Polish toy there. | (used for this version) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-813-01] |
| The Nepalese ministry "disregarded" the claim because another expedition on the mountain and its liaison officer did not believe it; it asked for proof. | (used for this version) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-813-01] |
| The next summit party (20 May 1982) found a toy near the summit. | (used for this version; also there: a toy turtle was found 2 to 3 m from the top, with an ice piton) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-821-01] |
| ExplorersWeb: the leader of the other group wrote in support, and the summit was later ratified. | (used for this version) [https://explorersweb.com/the-lone-wolves-of-makalu/] |

### Which ascent counts as the first solo of Makalu

| Version | Quote |
|---|---|
| Schauer, 25 April 1981: unaccompanied to the summit from Camp 3 on the normal route, on an expedition with camps and Sherpas. | (used for the date and the style; also there: 25 April, alone and without oxygen) [https://explorersweb.com/the-lone-wolves-of-makalu/] |
| Kukuczka, 15 October 1981: solo, alpine style, new route. | "Kukuczka climbed solo, in Alpine style , without supplemental oxygen." [https://en.wikipedia.org/wiki/Makalu] |
| Batard, 27 April 1988: HDB credits the first "solo" of the West Pillar in quotation marks; ExplorersWeb does not count it as truly solo, because of the team that fixed rope. | (used for the style) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/] |
| HDB credits Batard (1988) with the first "solo" of the West Pillar and the first solo traverse; it uses "unaccompanied ascent" for Schauer and records the Nepalese ministry's initial non-recognition of Kukuczka's solo. | (used for the claim of a first, the line and the style) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-881-01] |
| ExplorersWeb on Batard: first solo climb of the West Pillar, though some dispute the solo label. | (used for the style; also there: there are some who do not count it as solo) [https://explorersweb.com/the-lone-wolves-of-makalu/] |

### Roskelley's 15 May 1980 West Pillar ascent: Himalayan Database "Success Disputed or Unverified" flag

| Version | Quote |
|---|---|
| The HDB expedition record MAKA-801-01 has the "Success Disputed or Unverified" box ticked; the record text gives no reason and reports the summit as made. | (used for this version; also there: 15 May at 3:30 pm; the party did not at first say who had been on top, as it was a team effort) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-801-01] |
| 8000ers.com, Wikipedia and ExplorersWeb list it as the second ascent of the West Pillar without qualification. | (used for the line; also there: counted as the pillar's second ascent and first without oxygen) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/] |

### Speed record on Makalu: Egloff/Miranda 2022 versus Batard 1988

| Version | Quote |
|---|---|
| Egloff and Miranda: 17h 18min from ABC (5700m) to the summit on the normal route, said to beat Batard's 18 hours. | (used for this version; also there: the record before was almost 35 years old) [https://explorersweb.com/makalu-fkt-ecuadorians-climb-in-17h-18m/] |
| ExplorersWeb analysis: from a comparable altitude (5800m) Batard took 14h 45min on the West Pillar; the routes are not comparable. | (used for the figures) [https://explorersweb.com/the-west-pillar-of-makalu-and-why-batards-speed-ascent-is-still-the-fastest/] |

### Date of the 2022 speed ascent

| Version | Quote |
|---|---|
| Wikipedia: 8 May 2022. | "Ecuadorian Karl Egloff set a new speed record by ascending in 17 hours 18 minutes on May 8, 2022." [https://en.wikipedia.org/wiki/Makalu] |
| HDB: summit on 9 May 2022 at 14:33 (ExplorersWeb's 9 May report says they left ABC at 9 pm the evening before; its 10 May article says they set off "At 9 pm on May 9"). | (used for the date) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |

### Winter ascent of 15 January 2026: recorded by the Himalayan Database, called "claimed" by ExplorersWeb

| Version | Quote |
|---|---|
| HDB records the winter 2025-26 expedition as a success with four summiters and two deaths (row quoted without the leader name). | (used for this version; also there: 4 on top by the database's count, 2 dead; record MAKA-254-01) [https://www.himalayandatabase.com/scripts/peakexp.php] |
| ExplorersWeb: neither summit photographs nor any other proof had been published by late January 2026. | (used for this version) [https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/] |
| ExplorersWeb (31 January 2026) counts only the two 2009 summiters as winter ascents and treats a second winter ascent as claimed only. | (used for this version; also there: 891 people on top so far, two of them in winter) [https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/] |
| ExplorersWeb (15 January 2026) relayed the outfitter's report that the summit was reached that day. | (used for this version; also there: the news came from the base camp manager; two more climbers were said to have followed later) [https://explorersweb.com/four-summit-winter-makalu/] |

### Dates of some deaths differ between sources

| Version | Quote |
|---|---|
| 8000ers.com fatalities table: 1954 death on 23.09.1954; Kounicky 26.05.1973; Schubert 25.05.1976; Kolakowski 05.10.1988; Thakur 24.05.2009. Also Lyhne 13.10.1997 (HDB and Wikipedia: 12 October 1997). | (used for the date and the accident) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=181] |
| Wikipedia list: 26 September 1954; Kounicky 21 May 1973; Schubert 24 May 1976; Kolakowski 14 October 1988 (fall); Thakur 1 May 2009. | "\|14 October 1988 \|\| {{Interlanguage link\|Ryszard Kołakowski\|pl}}\|\| {{POL}}" [https://en.wikipedia.org/wiki/List_of_deaths_on_eight-thousanders] |
| HDB Peak Deaths Report: Kounicky 21 May 1973 (the record text says he fell on 21 May and died on 26 May); Schubert 24 May 1976; Kolakowski 14 October 1988, fall at 8400m; Thakur 1 May 2009. | (used for the date; also there: in the database's list of ascents under 14 October, 1988, at 20:30) [https://www.himalayandatabase.com/scripts/peakdead.php] |
| Events from 2023 onward (numbers only): for one spring 2024 death HDB gives 12 May and the Wikipedia list 14 May; for the spring 2025 death HDB gives 4 May and the Wikipedia list 5 May. | (used for the year; also there: six expeditions that spring, all of them successful) [https://www.himalayandatabase.com/scripts/peakxstat.php] |

### 1954 American expedition: leader and high point

| Version | Quote |
|---|---|
| HDB: Californian Makalu Expedition, leader William Siri, abandoned at 7150m. | (used for the year, the party and the line; also there: ended by bad weather; record MAKA-541-01) [https://www.himalayandatabase.com/scripts/peakexp.php] |
| Wikipedia: an American team "led by Riley Keegan", turned back at 7,100m. | "The first climb on Makalu was made by an American team led by Riley Keegan in the spring of 1954." [https://en.wikipedia.org/wiki/Makalu] |

### Number of summiters on the 1955 first-ascent expedition

| Version | Quote |
|---|---|
| HDB: 9 summiters (8 members, 1 hired) on 15-17 May 1955; Wikipedia names the same nine. | (used for the line; also there: 9 on top by the database's count; record MAKA-551-01) [https://www.himalayandatabase.com/scripts/peakexp.php] |
| ExplorersWeb (2026): the first two, and six others in the two days that followed, i.e. eight. | (used for the claim of a first) [https://explorersweb.com/wind-wind-wind-cold-the-winter-climbing-history-of-makalu/] |

### 1961 Silver Hut expedition attempt: oxygen

| Version | Quote |
|---|---|
| Wikipedia: an ascent without oxygen was attempted. | "An ascent without oxygen was attempted by the" [https://en.wikipedia.org/wiki/Makalu] |
| HDB record MAKA-611-01 has oxygen ticked as used (climbing and medical); high point 8350m. | (used for the figures; also there: given up at 8,350 m with altitude sickness) [https://www.himalayandatabase.com/scripts/getexprecrd.php#MAKA-611-01] |

### Nationality of two 1995 SE Ridge summiters

| Version | Quote |
|---|---|
| HDB: Collins UK, Mazur USA. | (used for this version; also there: in the database's list of ascents under 9 October, 1995) [https://www.himalayandatabase.com/scripts/peaksmtr.php] |
| 8000ers.com routes table: Collins USA, Mazur UK. | (used for this version) [https://www.8000ers.com/cms/en/download.html?func=startdown&id=212] |

### Other differences noted

- Route naming: 8000ers.com numbers 12 routes plus one variant (3 b) to 2009; ExplorersWeb (2022) counts 12 routes besides the normal one; this file lists 14 climbed lines (the 12 of 8000ers.com, variant 3 b, and the 2010 Ukrainian route from HDB) and 2 attempted-only lines.
- South Pillar 1976: "S Pillar" (8000ers.com routes table), "SW Ridge" (8000ers.com fatalities table), "SE Buttress" (HDB), "SW Pillar" (HDB narrative), "South pillar ... south buttress" (Wikipedia).
- First-ascent route wording: "Makalu La-NW Ridge" (8000ers.com), "Makalu La-NW Face" (HDB 1955 record), "north face and northeast ridge" (Wikipedia).
- Loretan/Troillet variant: joined the West Pillar at 6500m (HDB) or 6,700m (ExplorersWeb).
- Nottaris 1984: nationality ITA (8000ers.com) or Switzerland (HDB).
- Summit height: 8485m (HDB, 8000ers.com, project data); ExplorersWeb articles use 8,463m; the Wikipedia deaths list uses 8,481 meters.
- 1971 West Pillar first-ascent given names: "Bernard Mellet" (HDB, 8000ers.com, ExplorersWeb); Wikipedia prints initials only.
- 1970 SE Ridge: "Hajime Tanaka" (HDB, 8000ers.com) versus "A. Tanaka" (Wikipedia).
- Batard 1988 summit time: 9:45 am (HDB fields, ExplorersWeb); ExplorersWeb notes a 7:45 am typing error in one HDB description.
- Czok 1982 oxygen: HDB ascent list marks "Y"; the HDB narrative says he slept with oxygen on the first night at Camp 4 and then spent two more nights without; 8000ers.com does not mark the ascent as without oxygen.

## Gaps (not found / not sourced)

- American Alpine Journal reports (publications.americanalpineclub.org): every article URL redirects to americanalpineclub.org, which this session cannot reach, so no AAJ text was read. AAJ detail for the 1970 SE Ridge, 1971 West Pillar, 1982 West Face, 1988 Batard, 1989 Beghin, 1997 West Face, 2009 winter and 2022 ski descent articles is therefore missing; the ids are cited by Wikipedia (12197123400, 12198322000, 12198918803, 12199000100, 12199801100, 12200907200, 13201216379).
- Himalayan Journal (himalayanclub.org) and Alpine Journal (alpinejournal.org.uk) citations from Wikipedia: hosts not reachable, not read.
- Technical grades for the routes: no fetched source gives an overall grade for any Makalu route; only the pitch-level remarks quoted in the grade fields.
- First snowboard descent: not found in any fetched source.
- A first autumn or winter ascent for most non-normal routes: none exists in the HDB list beyond those recorded here; no winter ascent of any route other than the normal route was found.
- Reason for the Himalayan Database "Success Disputed or Unverified" flags on MAKA-801-01 (1980) and MAKA-041-08 (2004): not stated in the records read.
- Number of repeats of the 2010 Ukrainian south-west face route: not stated; the HDB Peak Expeditions Report lists no later expedition on that line.
- 8000ers.com route and fatality tables stop at 31.12.2009; no later 8000ers.com route list for Makalu was found on the site.
- Names of the 11 members said by Wikipedia to have reached Makalu South in 1976, and the Wikipedia statement itself, are unsourced there ("citation needed").
- The "Japanese 1986" north-east ridge route mentioned in the HDB 1996 Chinese entry: no 1986 Japanese expedition on that ridge appears in the HDB Makalu list read.
- Wikipedia pages for individual climbers were mostly rate-limited (HTTP 429) and were not needed for any entry; only the Makalu article, the 1955 expedition article and the list of deaths were used.
- First solo ascent of Makalu: no fetched source states it outright; candidates (Schauer April 1981, Kukuczka October 1981, Batard 1988) are in disputes[] and summary.firstSolo is null.
- Second winter ascent: the 15 January 2026 summit is recorded by HDB but described as "claimed" by ExplorersWeb, with no evidence published as of late January 2026; not entered as a first.

## Checker corrections

Independent check on 2026-12-30. Every sourceUrl was fetched again (Himalayan Database: Peak Expeditions, Ascents, Deaths and statistics reports plus all 50 expedition records; the three 8000ers.com tables and two pages; Wikipedia Makalu and the deaths list; eight ExplorersWeb articles) and all 173 quoted objects were matched by script against the fresh copies (0 failures). The tables above were regenerated from the corrected `makalu.json`. The author's original file is kept at `/tmp/claude-0/s/254526353871/scratchpad/history/chk/makalu.before-check.json`.

Confirmed against a second source: first ascent 15 May 1955 (HDB, 8000ers.com, Wikipedia, ExplorersWeb); first winter ascent 9 February 2009 (HDB, Wikipedia, ExplorersWeb); first ascent without oxygen 6 October 1975 (HDB, 8000ers.com, ExplorersWeb); first ascent by a woman 18 May 1990 (HDB, Wikipedia, 8000ers.com nations table); first ski descent 9 May 2022 (HDB, Wikipedia, ExplorersWeb; from about 15m below the top). Route list compared with the 8000ers.com routes table (12 routes plus variant 3 b) and the Wikipedia notable-ascents list: nothing missing; the 2010 Ukrainian route and two attempted-only lines are additional, from HDB.

Changes made:

1. First solo: `summary.firstSolo` set to null. No fetched source states a first solo of Makalu and the candidates differ (Schauer April 1981, Kukuczka October 1981, Batard 1988). The Schauer entry was moved to `otherFirsts` with wording that it is the earliest summit reached alone that the sources record, and the dispute gained the HDB and ExplorersWeb wording on Batard.
2. Winter ascent of 15 January 2026: removed from `otherFirsts` (it had been listed as the second winter ascent and the first with bottled oxygen). ExplorersWeb calls it a "claimed second winter ascent", still counts only two winter summiters, and reported no evidence published; HDB records 4 summiters. It now appears only as a dispute and as an accident item titled as a claimed summit. Seasons notes reworded to match.
3. A name removed from a post-2022 accident: the quoted HDB expedition row for winter 2025-26 carried the leader's name, and the HDB deaths report shows that person is one of the two who died. The row was cut down to the route, four on top, two dead and the record MAKA-254-01 in both places, and the source note was corrected.
4. First-ascent quotes replaced where the quote did not itself support the date and names: normal route (now the Wikipedia sentence naming Terray, Couzy and Franco), SE Ridge 1970 (HDB (used for the party; also there: 2:30 am from Camp 6 on the 23rd, top at 7:10 pm)), West Pillar 1971 (ExplorersWeb sentence naming Mellet, Seigneur and Paragot), SE Ridge autumn 1995 (8000ers.com row with date and names). The earlier quotes were kept as route sources.
5. Season firsts derived from list order (normal route autumn 1982, SE Ridge autumn 1995, West Pillar autumn 1991) now each carry an explicit note that they are derived, not stated by a source; the 1982 note adds that the party did not pass the Makalu La and that the next autumn success on the route is 1985.
6. 1961 Silver Hut attempt: the title "Attempt without oxygen" was removed. Wikipedia says an ascent without oxygen was attempted; the HDB record has oxygen ticked as used (climbing, medical). Recorded as a dispute.
7. Personal details reduced: the medical treatment of a named climber in the 2010 rescue item was removed and only the helper is named; sex and age were cut from nine quoted HDB list rows and an age from one narrative quote (quotes remain verbatim substrings).
8. 2019 item: "a rescuer dies later" changed to "a third death eight days later"; the rescue link exists only as a news headline cited in the Wikipedia list.
9. New disputes recorded: 1954 American expedition leader and high point (HDB: William Siri, 7150m; Wikipedia: "led by Riley Keegan", 7,100m); number of 1955 summiters (HDB and Wikipedia nine, ExplorersWeb eight); nationality of two 1995 SE Ridge summiters (HDB and 8000ers.com swap UK and USA); 2024 and 2025 death dates differing by one or two days between HDB and Wikipedia (numbers only).
10. Statistics wording: HDB statistics give 398 expeditions (187 successful) while the Peak Expeditions Report lists 404 rows; ExplorersWeb gives 891 people summited against 976 HDB ascents. Both now stated. The death-toll item notes one October 2021 death near base camp that is in the Wikipedia list but not in HDB.
11. Small additions: the 1984 liaison officer death at base camp (West Face, Nottaris expedition) and the Tanaka given-name difference were added to the route notes.

Not changed, and still open: the HDB "Success Disputed or Unverified" tick on the 1980 Roskelley and 2004 Lafaille records has no stated reason; no AAJ, Himalayan Journal or Alpine Journal text was reachable; no overall route grades; no first snowboard descent found.

Final counts: 16 routes (14 climbed, 2 attempted-only), 29 notable items, 11 disputes, 13 not-found entries.

## American Alpine Journal pass

Done on 2026-12-30. The earlier pass could not read the American Alpine Journal (AAJ); it is now reachable on americanalpineclub.org. The site search for "makalu" restricted to the AAJ returned 354 results (30 pages, all reviewed) and five narrower searches were run; 73 article pages were fetched and 58 are cited. Every AAJ quote in the JSON was matched by script against the fetched page text. Additions carry `"addedFrom": "aaj-pass"`; text appended to existing `description`, `grade` and route `notable` strings is marked `[AAJ, aaj-pass]` or `[aaj-pass]`, with the quotes in `sources`, `gradeSources` or `alsoSupportedBy`. No existing sourced entry was removed or overwritten (173 sourced entries before, all still present; 383 after).

### Added

Route lines and difficulties (all 16 route descriptions extended from first-ascent or later AAJ reports):

- Normal route: the 1955 line above the Makalu Col from AAJ 1956 (rock spur with 1,350 ft of fixed rope, north slope, wide couloir, snow terrace, steep rock onto the northwest ridge); later reports of 45-50 degree slopes, 70 degree passages on the final ridge, the "Messner couloir" to the col and the two summit towers.
- Southeast Ridge (1970): camp-by-camp line from AAJ 1971, the Black Gendarme, the easier load route by the northern glacier, six-mile length, 16,500 ft of rope; the eastern cwm variant used by later parties; the lower continuation over Peaks 6,260m and 6,825m.
- West Pillar (1971): the leader's AAJ 1972 note (Twins arête, 3000 ft of steep mixed ground, the big step 24,125-25,275 ft), Roskelley's and Calhoun's descriptions of the "Terrible Traverse" and the crux.
- Loretan-Troillet variant (1991), South Face (1975), Kukuczka line (1981, including the Baxter-Jones gully of 1980 that it follows), Korean line (1982), Polish West Face buttress (1982), Nottaris line (1984), Beghin's ramp (1989), Japanese route from Tibet (1995), Russian West Face (1997, four sections), Ukrainian route (2010), the central West Face attempts, and Lafaille's 2004 Makalu II traverse.

Grades as given by the AAJ (7 routes changed from null, 2 extended; 14 backing quotes):

- West Pillar: big step "UIAA V+, A2" (AAJ 1972); 30m of rock at A1/2, at 7,700m (AAJ 2011).
- Polish 1982 route: "UIAA V +, AO" above Camp III, crux a 350 ft vertical to overhanging rock band at 24,600 ft.
- Ukrainian 2010 route: new section UIAA IV-V, with one pitch of A1/2.
- Russian 1997 route: angles only (35-45, 50-55, 70-75 degrees, vertical 7400-7600m; some aid on bolts).
- Lafaille 2004 (Makalu II section): A1, M5, M5/M6, 80 degree ice.
- Normal route, Southeast Ridge and Kukuczka line: pitch-level remarks only (fourth-class rock, 70 degree passages; 55 degree ridge and a grade III step; 50 degree gully).

Second-source confirmation: `alsoSupportedBy` added to all 14 route first ascents, to the route first winter ascent, two other-season firsts, and to the summary first ascent, first winter ascent, first ascent by a woman, first ski descent and three "other firsts" (31 entries).

Other additions: 126 new route source quotes; 41 route notes (attempts, repeats and ascent numbering from the AAJ, including the 1972, 1974, 1977, 1980, 1983, 1984, 1989, 1991, 1993, 1996, 2004 and 2008 attempts); 7 top-level notable items (1972 South Face attempt to the top of the face; 1980 Scott traverse attempt and Baxter-Jones solo; 1984 retreat at 8370m; 1993 northeast-ridge variant above 8100m; 1995 first alpine-style ascent of the Southeast Ridge; 2004 Lafaille traverse; 2004 lower Southeast Ridge continued to the summit from a Tibetan base). No new route entry was needed: the variations found are recorded as notes on existing routes.

### Changed to disputed

Five new disputes and six extended ones (32 AAJ-pass versions in all); in each case the earlier version is kept beside the AAJ one.

1. New: date of Kukuczka's 1981 solo summit. HDB and Wikipedia give 15 October; AAJ 1982 (MacIntyre, same expedition) gives 20 October within a climb of 15-21 October.
2. New: oxygen use by the first South Face pair in 1975. HDB: one used oxygen for all but 100m, the other none; AAJ 1976 (the leader): malfunctioning apparatus forced "them" to continue without it.
3. New: where the 1982 Nottaris-Troillet attempt joined Kukuczka's route. HDB 7100m; AAJ 1983 26,250 ft (about 8000m).
4. New: height of the top of the last snowfield / foot of the West Face headwall. 7900m (HDB, AAJ 1982), 7800m (HDB 1991), 7600m and not 7800m as others had said (AAJ 1994).
5. New: smaller differences collected in one entry (Black Gendarme 18 or 17 days; Beghin's bivouac heights; height of the 1991 Spanish top camp; 1994 summit time; Yamanoi's 1996 high point; end point of the 2022 ski descent).
6. Extended: first solo (AAJ wording for Schauer, Kukuczka and Batard); Roskelley 1980 (AAJ reports it without reservation, time 3:45 pm against HDB 3:30 pm); speed record (Batard's own times, the 1991 and 1995 "fastest ascent" statements); 1954 American expedition (AAJ: leader William E. Siri, 23,200 ft); number of 1955 summiters (AAJ names nine); 1961 oxygen (AAJ: the plan was to climb without oxygen).

### Still missing

- No AAJ report of the 1976 Czechoslovak South Pillar first ascent was found; that route's line and difficulties still rest on HDB.
- No grade of any kind for the South Face (1975), the Czechoslovak pillar, the Korean line, the Nottaris line, Beghin's line, the 1995 route from Tibet or the Loretan-Troillet variant; no overall grade for any Makalu route.
- Non-standard routes after 2010: the AAJ has only the 2010 Ukrainian route and the 2022 ski descent. Nothing found there for the later West Pillar, Southeast Ridge or West Face expeditions listed by HDB.
- Junction height of the Loretan-Troillet variant with the West Pillar (AAJ gives none).
- First solo of Makalu, the reason for the two HDB "disputed" flags, a first snowboard descent, repeats of the 2010 route and the "Japanese 1986" north-east ridge reference: not answered by the AAJ.
- The AAJ 2005 report of the 2004 French northeast ridge attempt from Tibet, and full first-person AAJ articles on the 1955 and 1981 climbs, were not located.
- Null leaders: there were none to fill; the AAJ confirms the leaders already recorded and names a separate "team leader" for 1997.

Counts after this pass: 16 routes (14 climbed, 2 attempted-only), 36 notable items (7 added), 16 disputes (5 added, 6 extended), 19 not-found entries (6 added, 7 annotated), 9 of 16 routes with a grade field (was 2), 210 sourced entries tagged aaj-pass.

## Checker corrections (AAJ pass)

Independent check, 2026-12-30. The file was compared by script with the copy taken before the pass, and every added or changed value was read against its quote and the text around it.

- Quotes: all 189 distinct AAJ quotes (58 pages) are on the cited page, in the cached copy and in a second, fresh fetch. No quote from before the pass was lost and no sourced value was overwritten.
- Corrected: the 1980 three-man attempt was said to have climbed the whole ridge. AAJ says that was the plan; the party left the crest below the Black Gendarme and went into the eastern cwm. Reworded in the route note and the notable item.
- Corrected: Beghin's first solo bivouac in 1989 was given as 7600 m. The article prints no height for it, only that he was at 7600 m some time before he stopped. Reworded in the description and in the dispute on small differences. The 8100 m bivouac is supported.
- Removed personal details: a title from one dispute claim, and a named expedition doctor from a 1997 quote (now two shorter quotes).
- Judged supported and kept: the seven new grade fields, all labelled as pitch or section grades, with "no overall grade" stated where that applies; the Makalu II grades on the 2004 line, labelled as such; all other route notes, notable items and disputes.

Counts after the check: 16 routes, 36 notable items, 16 disputes, 19 not-found items.
