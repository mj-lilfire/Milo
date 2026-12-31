# Dhaulagiri I, Northeast Ridge: verification notes

> Quotations from americanalpineclub.org, explorersweb.com, himalayandatabase.com, 8000ers.com and alanarnette.com are not kept in this file. Where one stood, the note says in our own words what the page says. The pages were checked on 2026-12-29, as this file already recorded. Quotations from Wikipedia and other open sources stay.

Research date: 29 Dec 2026 (UTC). Every value below was read on a page fetched in this session (curl through the session proxy, HTML or PDF converted to text). Nothing comes from search snippets.
Scope: `summit8000/data/routes/dhaulagiri-ne-ridge.json` and the `dhaulagiri` entry of `summit8000/data/peaks.json`. Nothing under `summit8000/` was edited.
People killed in 2023 or later are not named; where a quoted source names them the names are replaced by `[...]`.
"Derived" means my own count over the rows of a fetched Himalayan Database report, not a figure printed on the page.

## Sources actually read

| Tag | Page | Status |
|---|---|---|
| HDB-P | Himalayan Database Online, peak record DHA1 (form https://www.himalayandatabase.com/Online/getpeak.html, result from `scripts/getpeaklist.php` and `getpeakrecrd.php`) | read |
| HDB-X | HDB Online, Peak Expedition Statistical Summary, DHA1, all years (https://www.himalayandatabase.com/Online/peakxstat.html, `scripts/peakxstat.php`) | read |
| HDB-A | HDB Online, Peak Ascents Report, DHA1, all years, 773 rows with date, time and oxygen flag (https://www.himalayandatabase.com/Online/peaksmtr.html, `scripts/peaksmtr.php`) | read |
| HDB-D | HDB Online, Peak Deaths Report, DHA1, 92 rows (https://www.himalayandatabase.com/Online/peakdead.html, `scripts/peakdead.php`) | read |
| HDB-E | HDB Online, expedition list DHA1 1998-2026 and 48 individual expedition records (https://www.himalayandatabase.com/Online/getexp.html, `scripts/getexprecrd.php`; IDs quoted per row) | read |
| HDB-H | HDB home page (https://www.himalayandatabase.com/index.html): the data run from 1905 to spring and summer 2026 | read |
| HBN | The Himalaya by the Numbers 1950-2024 (https://www.himalayandatabase.com/downloads/HimalayaByNbrs%20(1950-2024).pdf) | read (pdftotext) |
| EW-G | ExplorersWeb, "Dhaulagiri: A Climber's Guide", 18 Apr 2021, route described by Ralf Dujmovits (https://explorersweb.com/dhaulagiri-climbing-guide/) | read |
| EW-19 | "Dhaulagiri: Mingote Back in Camp 3", 3 Oct 2019 (https://explorersweb.com/dhaulagiri-mingote-back-in-camp-3/) | read |
| EW-23 | 14 and 16 Oct 2023 reports on the fall between Camps 1 and 2 (https://explorersweb.com/nadezhda-oleneva-missing-dhaulagiri/ and .../nadya-oleneva-dead-on-dhaulagiri-leaves-important-legacy/; the URLs carry a name, the notes do not) | read |
| EW-24a | "Russian Team Off to a Quick Start on Dhaulagiri", 9 Sep 2024 (https://explorersweb.com/russian-team-off-to-a-quick-start-on-dhaulagiri/) | read |
| EW-24b | "Russians Progress on Dhaulagiri; Next Up, Summit Push", 23 Sep 2024 (https://explorersweb.com/russians-progress-on-dhaulagiri-next-up-summit-push/) | read |
| EW-24c | "Dhaulagiri: Five Climbers Missing After Summit Push", 7 Oct 2024 (https://explorersweb.com/dhaulagiri-five-climbers-missing-after-summit-push/) | read |
| EW-24d | "Five Russian Climbers Dead on Dhaulagiri", 8 Oct 2024 (https://explorersweb.com/five-russian-climbers-dead-on-dhaulagiri/) | read |
| EW-24e | "Bodies of Russian Climbers Retrieved from Dhaulagiri", 16 Oct 2024 (https://explorersweb.com/bodies-of-russian-climbers-retrieved-from-dhaulagiri/) | read |
| EW-24f | "Kangchenjunga Push, But Winds Stall Progress on Dhaulagiri", 10 May 2024 (https://explorersweb.com/kangchenjunga-push-but-winds-stall-progress-on-dhaulagiri/) | read |
| EW-25a | "Summit Push on Dhaulagiri Imminent", 6 May 2025 (https://explorersweb.com/summit-push-on-dhaulagiri-imminent/) | read |
| EW-25b | "Summits on Makalu, Dhaulagiri and Kangchenjunga", 10 May 2025 (https://explorersweb.com/summits-on-makalu-dhaulagiri-and-kangchenjunga/) | read |
| EW-25c | "Dhaulagiri Summit Push in Risky Conditions", 8 Oct 2025 (https://explorersweb.com/dhaulagiri-summit-push-in-risky-conditions/) | read |
| EW-25d | "Dhaulagiri Skiers Retreat, Others Aim for Monday Summits", 11 Oct 2025 (https://explorersweb.com/dhaulagiri-skiers-retreat-others-aim-for-monday-summits/) | read |
| EW-25e | "Autumn 8,000m Roundup...", 13 Oct 2025 (https://explorersweb.com/autumn-8000m-roundup-failure-on-makalu-and-dhaulagiri-success-on-cho-oyu/) | read |
| EW-26a | "Summit Pushes on Both Dhaulagiri and Annapurna", 16 Apr 2026 (https://explorersweb.com/summit-pushes-on-both-dhaulagiri-and-annapurna/) | read |
| EW-26b | "Summits on Annapurna, Dhaulagiri and Makalu", 18 Apr 2026 (https://explorersweb.com/summits-on-annapurna-dhaulagiri-and-makalu/) | read |
| EW-26c | "No Rope Left, But No Turning Back...", 20 Apr 2026 (https://explorersweb.com/no-rope-left-but-no-turning-back-client-sparks-final-push-to-top-of-dhaulagiri/) | read |
| EW-26d | "Dhaulagiri Climb Paused But Not Finished", 22 Sep 2026 (https://explorersweb.com/dhaulagiri-climb-paused-but-not-finished/) | read |
| EW-26e | "Dhaulagiri Climbers Heading to Camp 3", 5 Oct 2026 (https://explorersweb.com/dhaulagiri-climbers-head-to-camp-3/) | read |
| EW-26f | "Uncertain Weather Delays Dhaulagiri Summit Push", 8 Oct 2026 (https://explorersweb.com/uncertain-weather-delays-dhaulagiri-summit-push/) | read |
| EW-26g | "Controversy on Dhaulagiri as Expeditions Called Off", 12 Oct 2026 (https://explorersweb.com/controversy-on-dhaulagiri-as-expeditions-called-off/) | read |
| EW-26h | "Bargiel Abandons Dhaulagiri Ski Attempt", 14 Oct 2026 (https://explorersweb.com/bargiel-abandons-dhaulagiri-ski-attempt/) | read |
| EW-69 | "Looking Back: 1969, Dhaulagiri's Most Tragic Year", 19 Feb 2026 (https://explorersweb.com/looking-back-1969-dhaulagiris-most-tragic-year/) | read |
| WP-D | Wikipedia "Dhaulagiri", raw wikitext (https://en.wikipedia.org/w/index.php?title=Dhaulagiri&action=raw) | read |
| WP-8 | Wikipedia "Eight-thousander", raw wikitext (https://en.wikipedia.org/wiki/Eight-thousander?action=raw) | read |
| 8K | 8000ers.com Geographical facts of the Main 8000ers (https://www.8000ers.com/cms/en/8000ers-mainmenu-205.html) and the Dhaulagiri I page (https://www.8000ers.com/cms/en/dhaulagiri-i-general-info-189.html, "Statistics to 31.12.2009!") | read |
| - | 8000ers.com Dhaulagiri summit-area report (2017) | NOT read: not found in the six download categories of the site; only its summary in EW-G was read |
| - | American Alpine Journal (publications.americanalpineclub.org) | NOT read: the article URL tried returned 404 and the host forwards to americanalpineclub.org, which this session's network refuses |
| - | alanarnette.com | NOT read: the blog search returned a generic page with no Dhaulagiri content |
| - | 8kexpeditions.com, adventureconsultants.com, himalayan-database.climbing-history.org, guinnessworldrecords.com, gearjunkie.com (all cited in the route file or the research notes) | NOT read: hosts not allowed |

## Field table

"Current" is the value in the data files today. Verdict: CONFIRMS, CORRECTS, FILLS (was null or empty), NEW.

### Peak identity, elevation, coordinates

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| elevationM | 8167 | 8167 m | HDB-P; 8K; WP-D; EW-G | HDB-P, the 8K table and EW-G all give 8,167 m; WP-D: "elevation_m = 8167"; checked against the page on 2026-12-29 | CONFIRMS |
| range | Dhaulagiri Himal | Dhaulagiri Himal | 8K; HDB-P | in our words, as in the value given; checked against the page on 2026-12-29 | CONFIRMS |
| lat / lon | 28.6983, 83.4875 (unverified, GLO-30 ambiguous) | 28 41 48 N, 83 29 39 E (= 28.6967, 83.4942) | 8K | the row gives 28°41'48" N, 83°29'39" E; checked against the page on 2026-12-29 | CONFLICT, not proposed (see Conflicts 1) |
| lat / lon | same | 28 41 46 N, 83 29 43 E (= 28.6961, 83.4953) | WP-D (cites ntb.gov.np, not fetched) | "coordinates = {{coord|28|41|46|N|83|29|43|E|type:mountain_region:NP_scale:100000|format=dms|display=inline,title}}" | CONFLICT, not proposed |
| prominence (not in file) | - | 3357 m | 8K; WP-D | the 8K table has 3357 m; WP-D "prominence_m = 3357"; checked against the page on 2026-12-29 | NEW (optional) |
| first ascent (not in file) | - | 13 May 1960, NE Ridge, six summiters | HDB-P; 8K | HDB-P names Switzerland, Austria, West Germany and Nepal; 8K counts it as Swiss; checked against the page on 2026-12-29 | NEW (optional) |
| normal route | NE Ridge | NE Ridge | EW-G; HBN; WP-D | EW-G and the HBN list of standard routes give the NE Ridge; WP-D: "easiest_route = Northeast ridge"; checked against the page on 2026-12-29 | CONFIRMS |

### Totals (all routes)

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| ascents | none in peaks.json; 706 and 707 in the research notes | 773 ascents (539 member + 234 hired), through Spring-Summer 2026 | HDB-A; HDB-X; HDB-H | 429 expeditions, 188 successful (43.8 per cent); 2,582 members, 2,421 above base camp, 1,074 hired above base camp; checked against the page on 2026-12-29 | FILLS |
| deaths | 92 in the research notes | 92 (70 member + 22 hired) | HDB-D; HDB-X; HBN | HBN to 2024: 418 expeditions; members 70 deaths among 2,342 (2.99), hired 22 among 984 (2.24), together 92 among 3,326 (2.77); checked against the page on 2026-12-29 | CONFIRMS 92; FILLS peaks.json |
| expeditions / success | - | 429 expeditions, 188 successful (43.8%); 2,421 members and 1,074 hired above BC | HDB-X | totals row above | NEW |
| death rate above BC | "~3%" in notes | members 2.99%, hired 2.24%, all 2.77% (1950-2024) | HBN | row above | CONFIRMS |
| deaths by cause | "avalanche + falls" (secondary) | Derived from the 92 rows: avalanche 41, fall 27, disappearance 6, exposure/frostbite 4, exhaustion 3, illness 3, AMS 3, crevasse 2, falling rock/ice 2, other 1 | HDB-D | rows name cause and height, for example avalanche at 5,335 m on 28 April 1969 and fall at 7,600 m on 6 October 2024; checked against the page on 2026-12-29 | CONFIRMS and quantifies |
| deaths by season | - | Derived: 47 spring, 41 autumn, 4 winter | HDB-D | - | NEW |
| deaths by altitude band and cause (all routes) | - | Derived: below 5,000 m: 11 avalanche, 1 fall, 2 other; 5,000-5,899: 12 avalanche, 2 other; 5,900-6,599: 7 avalanche, 5 fall, 5 other; 6,600-7,299: 10 avalanche, 3 fall, 2 other; 7,300-7,999: 1 avalanche, 13 fall, 8 other; 8,000 and above: 5 fall, 2 other; 3 with no altitude | HDB-D | - | NEW. Avalanche deaths are almost all below 7,300 m; above it falls dominate |
| deaths after summiting | - | 10 of the 92 had summited | HDB-D ("Smt" column = Y) | - | NEW |
| multi-fatality events | 1998 only | 7 (28 Apr 1969, ice avalanche 5,335 m, SE side); 5 (26 Mar 1975, avalanche on Camp 1 at 4,500 m, SW side); 3 (23 Sep 1978, 6,500 m); 3 (25 Dec 1989, 6,400 m); 3 (14 Oct 2001, fall 6,500 m); 3 (13 May 2010, descent from summit); 3 (28 Sep 2010, avalanche below Camp 1); 3 (23 May 2013, summit day and descent); 5 (14 Oct 2014, avalanche at Base Camp 4,750 m); 5 (6 Oct 2024, fall 7,600 m) | HDB-D; HBN | 1969: six Americans and two Sherpas were about to bridge a crevasse with poles at noon; 1975: two Japanese and three Sherpas were buried in their tents by night; checked against the page on 2026-12-29 | NEW |
| Wikipedia figures | 448 ascents / 69 deaths / 15.4% and 2.94% (cited in notes) | Same figures, but the table is headed "From 1950 to March 2012"; the Dhaulagiri article text says "As of 2007, there had been 358 successful ascents and 58 fatalities" | WP-8; WP-D | quoted | Dated; superseded by HDB 2026 |

### Waypoint altitudes

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| bc altM | 4700-4750, typical 4700 | 4,700 m (guide); expedition records 4,600 to 4,900 m | EW-G; HDB-E | record by record: 4,600 m (221-04, 243-01), 4,650 (193-01), 4,670 (131-04), 4,700 (211-03), 4,750 (161-05), 4,800 (183-02), 4,900 (261-03); checked against the page on 2026-12-29 | CONFIRMS typical 4,700; CORRECTS range to 4,600-4,800 (4,900 once) |
| Italian Camp (not in file) | - | 3,600 m, lower camp on the approach | EW-26e | in our words, as in the value given; checked against the page on 2026-12-29 | NEW |
| French Pass (not in file) | - | about 5,370-5,400 m, trek approach | EW-26d; EW-25 caption | two reports, one with 5,400 m and one with 5,370 m; the walk was chosen instead of a flight; checked against the page on 2026-12-29 | NEW |
| rock step above BC | - | fixed ropes 4,650 to 4,900 m | EW-24a | the ropes were put on rock; checked against the page on 2026-12-29 | NEW |
| "Eiger" | not in file | Rock formation on the north face above the lower glacier; the route passes right beneath it | EW-G; HDB-E 071-07 | EW-G: named for its likeness to the Eiger's north face; HDB: avalanches from it cross the icefall part of the way between base camp and C1; checked against the page on 2026-12-29 | NEW. No altitude stated on any page |
| Dhaulagiri Icefall | not in file | Steeper glacier section between the Eiger and the col | EW-G | the glacier gets steeper and harder there, under the North Face; checked against the page on 2026-12-29 | NEW. No altitude stated |
| Northeast Col / saddle | "near the Northeast Col" | saddle at 5,600 m between Dhaulagiri and Tukuche | EW-G | the page calls the place the NW saddle once and the NE saddle in its next section; checked against the page on 2026-12-29 | NEW altitude; name inconsistent on the page (Conflicts 3) |
| c1 name | Camp 1 (near the Northeast Col) | at or slightly above the NE Col | HDB-E | 981-02 has it at the col, 993-06 slightly higher, 071-07 at the "North Col"; EW-26f puts it at 5,900 m on the big col; checked against the page on 2026-12-29 | CONFIRMS |
| c1 altM | 5900 fixed | 5,900 m (guide); records 5,700-5,900 m, modal 5,700 | EW-G; EW-25d; HDB-E | record by record: 5,700 m (211-03, 221-01, 231-04, 183-02, 193-01, 253-03), 5,750 (161-05, 171-01), 5,850 (221-04, 143-01, 261-03), 5,900 (131-04), and 6,050 and 6,100 m for two teams without support (233-04, 243-01); 261-03 says that its camp was higher than usual; checked against the page on 2026-12-29 | CONFIRMS 5,900 as one published value; CORRECTS range to 5,700-5,900 |
| c2 altM | 6500 fixed | 6,600 m (guide); records 6,400-6,700 m; a lower Camp 2 at 6,150-6,200 m is also used | EW-G; EW-23; EW-26c; HDB-E | record by record: lower sites 6,150 (231-04) and 6,200 m (221-01); 6,400 (221-04, 211-03, 231-04), 6,450 (221-01, 193-01), 6,500 (183-02), 6,550 (131-04), 6,600 (161-05, 143-01), 6,700 (101-05, 243-01, 233-04); EW-23 has 6,680 m and EW-26c 6,400 m; checked against the page on 2026-12-29 | CORRECTS: range 6,400-6,700; typical 6,500 sits inside it |
| c2 position | *where the NE ridge steepens* (notes) | on the ridge crest; camping on the east side is a known fatal error | EW-G | tents go to the east side to get out of the wind, but wind carries the snow there and builds slabs; Dujmovits knows of at least four expeditions with deaths there and advises staying on the ridge; checked against the page on 2026-12-29 | NEW |
| c3 altM | 7250-7400, typical 7250 | 7,300 m (guide); usually at 7,300m-7,400m; records 7,200-7,450 m, modal 7,200-7,300 | EW-G; EW-25a; EW-26e; EW-19; HDB-E | record by record: 7,200 m (221-04, 161-05, 223-02, 233-04, 261-03), 7,230 (231-04), 7,240 (243-01), 7,250 (193-01), 7,272 (261-03), 7,300 (221-01, 181-05, 253-03), 7,450 (171-01), 7,500 (101-05); EW-19 has 7,250 m; ledges give platforms at about 7,300 m; checked against the page on 2026-12-29 | CORRECTS: range 7,200-7,450, typical 7,300 |
| c3 name (junction of NE and East ridges) | as stated | confirmed | EW-G | the two ridges come together at about this place; checked against the page on 2026-12-29 | CONFIRMS |
| c3 site | - | steep and cramped | EW-25c | a slope of a little under 40 degrees; checked against the page on 2026-12-29 | NEW |
| Camp 4 (not in file) | "3-4 high camps" | Rarely used now; 7,250-7,500 m when used | EW-24b; EW-26f; HDB-E | EW-24b: three camps are nearly always enough; EW-26f: a fourth was usual before oxygen came into common use; 193-01 had 7,250 and 7,500 m, 131-04 had 7,000 and 7,250 m; 23 of 34 records have three high camps; checked against the page on 2026-12-29 | CONFIRMS "3-4", refines to 3 as standard |
| start of traverse | not in file | about 7,500-7,600 m | HDB-E | 131-05 fixed rope from 7,500 m; one party of 181-05 turned back at the start of the traverse, 7,600 m; checked against the page on 2026-12-29 | NEW |
| base of the couloirs | not in file | about 7,700-7,850 m (reports differ) | EW-25d; EW-26c | one report has the wide couloir at 7,700 m; another party's rope ran out at about 7,850 m and it went on by a couloir; checked against the page on 2026-12-29 | NEW, approximate |
| top of fixed rope / couloir entry (2025) | not in file | 8,050 m | EW-25a | a couloir leads from there straight to the wide summit ridge; checked against the page on 2026-12-29 | NEW (season-specific) |
| summit altM | 8167 | 8167 | HDB-P; 8K | as above | CONFIRMS |
| waypoint lat/lon (all camps) | recalled values | no page states camp coordinates | - | - | STILL UNVERIFIED |

### Section hazards

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| bc-to-c1: crevasse "Open crevasses" | sev 2 | confirmed, autumn especially | EW-G; EW-26f; HDB-D; HDB-E 181-05 | EW-G: in autumn open crevasses mean more rock climbing, at times very hard; EW-26f says much the same; crevasse deaths at 5,700 m (1959) and 5,500 m (2009); a member of 181-05 fell in at about 5,000 m at the end of the plateau, where the ropes start; checked against the page on 2026-12-29 | CONFIRMS |
| bc-to-c1: fall *Technical passages with rock sections* | sev 2 | confirmed; spring is easier because snow covers the base of the Eiger | EW-G | snow makes it easy walking in spring; checked against the page on 2026-12-29 | CONFIRMS |
| bc-to-c1: avalanche / icefall | absent | Avalanches from the Eiger face cross the icefall section; fatal avalanche below Camp 1 on 28 Sep 2010 (3 dead, 5,200-5,400 m); slides hit Camp 1 in Oct 2025; near miss at 5,000 m in May 2018 | HDB-E 071-07, 103-02, 181-05, 211-05; HDB-D; EW-25e | 071-07 waited for the avalanches to stop; 103-02: 10 am, one climber at C1 (5,400 m) and one 200 m lower; 181-05: a near miss at about 5,000 m; 211-05: a small avalanche with stones hit one person on the way down from C1; EW-25e: tents at Camp 1 were hit and the attempt ended; checked against the page on 2026-12-29 | NEW hazard |
| Base Camp itself | no hazard | 5 killed by an avalanche at Base Camp, 14 Oct 2014 (cyclone Hudhud storm) | HDB-D; HDB-E 143-01 | 14 October at 22:30, 4,750 m; EW reported it as a very large avalanche; checked against the page on 2026-12-29 | NEW |
| c1-to-c2: avalanche, 1998 tent | sev 2, *no camp or altitude* | The 1998 deaths (2, about 11 May) were in a tent at Camp 2, 6,550 m. HDB classes the cause as falling rock/ice; the record holds conflicting accounts (avalanche over a rock band, ice block, snow load, stove) | HDB-D; HDB-E 981-02 | two rows for 11 May at 6,550 m; 981-02 found the tent on 13 May crushed by snow, perhaps by small slabs; another account has an avalanche coming over a rock band; checked against the page on 2026-12-29 | CORRECTS: localised to Camp 2 at 6,550 m; cause disputed |
| Camp 2: slab avalanche on tents | absent | 13 May 2007: two killed in a tent at Camp 2 (6,700 m) by a small slab released just above camp after heavy snowfall. 16-18 Apr 2026: avalanche swept Camp 2 before the summit push, no casualties | HDB-E 071-08, 071-07; HDB-D; EW-26b | 071-08: about 9 am, two members asleep; 071-07: the slab broke not far above; EW-26b: just before the last summit push; checked against the page on 2026-12-29 | NEW |
| c1-to-c2: fall | absent | 14 Oct 2023: one climber slid from the route just below Camp 2 (6,680 m) and died; three killed in a fall at 6,500 m on 14 Oct 2001 | HDB-D; EW-23 | HDB-D: 14 October 2023, 11:25; EW-23: a hiking pole and a track of about 200 m ending in seracs were found; checked against the page on 2026-12-29 | NEW |
| c1-to-c2: crevasse | absent | crevasses below and at Camp 2 | HDB-E 181-05, 981-02 | one fall on 24 April between C2 and C1; one person was warned of crevasses above his tent; checked against the page on 2026-12-29 | NEW |
| c2-to-c3: avalanche highest above Camp 2 | sev 3 | confirmed by guide and by the record | EW-25c (paraphrasing EW-G interview); HDB-D; HDB-E 993-06, 183-02 | EW-25c names also the traverse between Camp 3 and the summit ridge; 993-06: 6,750 m at about 9 am, less than an hour from C2; 183-02: seven Sherpas were fixing rope; avalanche rows at 6,600, 6,700, 6,750 and 6,900 m between 1989 and 2018; checked against the page on 2026-12-29 | CONFIRMS. Note: the sentence itself is not in the EW-G text as fetched; it appears in EW-25c attributed to the guide interview |
| c2-to-c3: wind | absent | 29 Apr 2018: a climber died when wind carried his tent off the ridge (6,976 m) | HDB-D; HDB-E 181-05 | 29 April 2018, 16:00; checked against the page on 2026-12-29 | NEW |
| c2-to-c3: terrain | - | ridge steepens and sharpens to Camp 3 | EW-G | the spot is at about 7,300 m; checked against the page on 2026-12-29 | NEW |
| c2-to-c3: altitude "Above 6,500 m" | sev 2 | Camp 2 to Camp 3 spans about 6,400-7,450 m | as waypoints | - | CONFIRMS in substance |
| c3-to-summit: traverse on icefield 500-600 m | as stated | confirmed | EW-G | later expeditions go this way; EW-25a speaks of a long traverse on a steep East Face; checked against the page on 2026-12-29 | CONFIRMS; face name differs between two EW pages |
| c3-to-summit: avalanche on traverse | sev 3 | Confirmed as a stated hazard, especially on the afternoon return; the death record above 7,300 m is dominated by falls, not avalanches | EW-25a; EW-26g; HDB-D (derived) | EW-25a: the slope is most likely to slide in the afternoon, on the way back to Camp 3; EW-26g: rising wind on 10 October made slabs more likely; checked against the page on 2026-12-29 | CONFIRMS hazard; the relative weight versus fall is changed by the record |
| c3-to-summit: fall on the traverse | fall sev 2 (couloir only) | The main recorded killer high on the route. 6 Oct 2024: five climbers fell from about 7,600 m on the traverse and were found near 6,900-7,100 m (whether a slab or a roped slip is not established). 17 May 2023: a slip on the fixed line at 7,700 m dragged four people, one broken leg. 13 May 2010: two fatal falls at 7,400 m on descent. 23 May 2013: roped pair fell about 100 m near 8,000 m off route | HDB-D; EW-24d; EW-24e; HDB-E 231-01, 101-05, 131-05; EW-G | EW-24d: 7,600 m is an estimate, and it is not known whether an avalanche or one person's slip on a shared rope was the cause; EW-24e: they seem to have fallen together; 231-01: a second slip pulled three others along; EW-G: the face is steep and calls for full attention, most of all on the way down; checked against the page on 2026-12-29 | CORRECTS: fall should rank at least equal to avalanche here |
| c3-to-summit: couloir about 45 degrees | fall sev 2 | confirmed; several couloirs, East and West most used; serac at the top in 2022; a 50 m fall in the couloir at about 8,100 m in 2019 | EW-G; HDB-E 221-04, 193-01 | EW-G: the traverse rises in a straight line to the couloir; the state of the couloirs varies; 193-01: the fall was at 1 pm; checked against the page on 2026-12-29 | CONFIRMS |
| c3-to-summit: route finding / wrong couloir | absent | Recorded in 2013, 2019 (twice) and 2021 | EW-G; EW-19; HDB-E 131-05, 213-08 | EW-G: in 2019 one climber was misled by poor sight into a couloir closed by cliffs and cornices; EW-19: nobody in the party was sure which couloir led to the top; 213-08 turned back for the same doubt; checked against the page on 2026-12-29 | NEW |
| c3-to-summit: fixed rope gaps | fixedRope null | Ropes are placed each season by a joint Sherpa team but often stop short: none above high camp (2019, autumn 2024); to 7,600 m (2018); half-way along the traverse (2023); to 8,050 m (May 2025); to 7,800-7,850 m (Apr 2026) | HDB-E 193-01, 181-05, 231-02, 261-03; EW-24e; EW-25a; EW-26c | 193-01: none on the traverse, judged very dangerous; 231-02: rope to about half way; 261-03: to 7,800 m, then old ropes; EW-25a: to 8,050 m; checked against the page on 2026-12-29 | FILLS (true, with gaps) |
| c3-to-summit: cold, exposure, exhaustion on descent | absent | Exposure deaths at 8,150 m (1995) and 7,900 m (2017); exhaustion deaths at 7,600 m (2010) and 7,400 m (2022); frostbite cases in 2010, 2017, 2022 | HDB-D; HDB-E 221-04, 171-01 | rows of 19 May 1995 (8,150 m), 20 May 2017 (7,900 m) and 12 April 2022 at 04:00 (7,400 m); 221-04: second-degree frostbite on most fingers of one climber; checked against the page on 2026-12-29 | NEW |
| c3-to-summit: altitude "Above 7,400 m" | sev 3 | Camp 3 is 7,200-7,450 m, so about 720-970 m of ascent in one push with a long horizontal component | as waypoints | - | CONFIRMS in substance; wording should say above about 7,300 m |

### True summit

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| flag true-summit | *8000ers.com found the true summit was often missed* | The main summit is on the western part of the summit ridge. The Western Rocky Foresummit (WRF) is often taken for the top; the true summit is at least 100 m further and only 1-5 m higher, about 10 minutes away. A second false summit, marked by a metal pole, lies on the East Ridge line. The 8000ers.com report dates from 2017 | EW-G | EW-G: aim for the clear rock outcrop, reach the ridge on its west side, turn left past the WRF and go on for at least 100 m; many commercial parties stop there. The top is one to five metres higher and ten minutes away; another false top has a metal pole. The page also asks what should be done about teams since the 2017 report; checked against the page on 2026-12-29 | CONFIRMS and details |
| tolerance zone | - | 8000ers.com proposes a tolerance zone for past WRF claims | EW-G | it is meant for past climbers who took the WRF for the highest point; checked against the page on 2026-12-29 | NEW |
| operator practice since 2019 | - | per 8000ers.com, Nepali outfitters have been told the true-summit positions since 2019 (general statement about the three disputed peaks) | 8K news page | in our words, as in the value given; checked against the page on 2026-12-29 | NEW, general |
| landmark | - | a body from 1995 lies near the summit ridge exit | EW-G; HDB-D; HDB-E 231-04 | a German climber who froze to death there in 1995; checked against the page on 2026-12-29 | NEW |
| relation to coordinates | - | The true summit is at the west end of the ridge. Both published coordinate sets lie about 0.7 km east-southeast of the stored point | derived | - | see Conflicts 1 |

### Timings

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| bc-to-c1 hoursUp | null | 6 h (one timed climb); 12 h in a white-out | HDB-E 181-05, 231-01 | 3:20 to 9:20 am in good order; the 12-hour climb included a stop of three hours; checked against the page on 2026-12-29 | FILLS, thin (two data points) |
| bc-to-c1 hoursDown | null | 2.5 h (one timed descent) | HDB-E 071-07 | 4 pm to 6:30 pm; checked against the page on 2026-12-29 | FILLS, single data point |
| bc-to-c2 direct | - | about 8 h | HDB-E 231-02 | start at 2 am; checked against the page on 2026-12-29 | NEW |
| c1-to-c2 hoursUp | null | 4 to 6 h | EW-23; HDB-E 181-05, 231-06 | 4 hours to 6,680 m (EW-23), 4.5 hours, and 6 hours from a 7 am start; checked against the page on 2026-12-29 | FILLS |
| c2-to-c3 hoursUp | null | 5 to 6 h | HDB-E 213-02 | noon to 5 pm, and 10 am to 4 pm on 30 September; checked against the page on 2026-12-29 | FILLS |
| c1-to-c3 in one day | - | 11-12 h | HDB-E 231-06 | in our words, as in the value given; checked against the page on 2026-12-29 | NEW |
| c3-to-summit hoursUp | null | 7 to 17 h. With oxygen and a fixed trail 7-10 h; 14-17 h without oxygen or when breaking trail | HDB-E | 171-01: 10 pm, tops from 5:15 am, 7 am without oxygen; 231-04: 00:05 to 7:30 am; 253-03: 3:15 pm to 11:30 pm; 213-02: 11 pm to 8 am; 221-01: midnight, tops from 9:30 am to noon; 261-03: 1:30 am to 12:30 pm; 101-05: 1 am to 12:30 pm; 161-05: 9:30 pm to 11:30 am; 193-01: 9:30 pm to 1:30 pm, 7:30 pm to 2:30 pm, 10 pm to about 3 pm; 221-04: 8 pm to noon and 12:50 pm; checked against the page on 2026-12-29 | FILLS |
| c3-to-summit hoursDown (summit to Camp 3) | null | 4 to 8 h | HDB-E 193-01, 221-02 | 2:30 to 6:30 pm; 1 to 6:30 pm; 1:30 to 8 pm; 1:30 to 9:30 pm after 30 minutes on top; checked against the page on 2026-12-29 | FILLS |
| summitDay.hoursRoundTrip | 7-14 (ambiguous) | Camp 3 to summit to Camp 3: 13 h at the fast end (2017, oxygen, including a rescue stop) to 22-26 h (2019, 2022); stragglers up to 30 h | HDB-E 171-01, 193-01, 221-04; EW-19 | 171-01: start at 22:00; helping a climber in distress at 9:30 am took an hour and a half; EW-19: back at about 7 pm after 21 hours; 221-04: start at 8 pm, returns between 2:30 pm and 2 am; checked against the page on 2026-12-29 | CORRECTS: the stored 7-14 h matches ascent-only times, not a round trip |
| summitDay.typicalStart | midnight | 8 pm to midnight from Camp 3 (recorded 7 pm to 1:30 am; one afternoon start at 3:15 pm) | HDB-E (quotes above); EW-25c | EW-25c: 8 pm Nepal time; EW-25d: 10 pm; checked against the page on 2026-12-29 | CORRECTS |
| summit clock times | - | Derived from 604 timed ascents: median 12:30, quartiles 10:18-14:30; 133 at 15:00 or later, 58 at 17:00 or later. 2021-2026 (146 timed): median 09:30, quartiles 06:00-12:00, 10 at 15:00 or later | HDB-A | in our words, as in the value given; checked against the page on 2026-12-29 | NEW |
| descent after summit | - | Many descend to Camp 2 or Base Camp the same day | HDB-E 213-02, 261-03, 253-03 | base camp at 8 pm the same day; C2 at 5 pm; base camp at 9:15 am after one long descent; checked against the page on 2026-12-29 | NEW |
| fast pushes | - | BC to summit in 3 days with helicopter arrival and prior acclimatisation; a fast two days on oxygen | HDB-E 253-03; EW-25a | helicopter to base camp on 28 September, top at 11:30 pm on 30 September; EW expects two-day pushes where oxygen is used; checked against the page on 2026-12-29 | NEW |
| planned push shape (operator) | - | Camp 3 one day, summit next morning, one buffer day, BC the day after | EW-26g | Camp 3 on 11 October, top on the 12th, the 13th in reserve; checked against the page on 2026-12-29 | NEW |
| summitDay.turnaround | null | No fixed turnaround time on any page read. Recorded turn-backs are individual: a party judged 7 am too late after a wind delay; a climber below Camp 3 turned at 4 pm; one member of the Oct 2024 party turned back because the traverse would have to be descended at night; parties turned at the end of the fixed rope (7,590-7,600 m) | HDB-E 213-02, 221-02, 213-08, 181-05; EW-24e | 213-02: wind fell at about 7 am; 221-02: one climber turned back at about 4 pm; EW-24e: one climber saw that the party would have to come back over the traverse by night; 213-08: rope ended and the way was not clear; checked against the page on 2026-12-29 | FILLS as "none found", with observed practice |

### Season and summit window

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| season.main | spring (pre-monsoon) | Two seasons. Derived from 773 ascents: 480 spring, 279 autumn, 11 winter, 3 summer. Autumn is used every year (2021, 2023, 2024, 2025 summits; 2022 and 2026 no summits) | HDB-A; HDB-X | 2025 autumn: 4 expeditions, 3 successful, 13 members and 19 hired on top; 2026 spring: 4 and 3, 16 and 17; checked against the page on 2026-12-29 | CORRECTS: spring and autumn |
| season.summitWindow | "May" (inferred) | Spring, derived for 2010-2026 (235 ascents): 9 April to 29 May, median 14 May, 108 on 11-20 May; early pushes on 9-18 April happened in 2022 and 2026. Autumn 2010-2026 (121 ascents): 26 September to 15 October, median 1 October, 117 of 121 between 26 Sep and 10 Oct. Summit days 2021-2026: 1, 7, 8, 15 Oct 2021; 9, 11 Apr and 8-9 May 2022; 14, 17, 18, 29 May and 29 Sep 2023; 5 Oct 2024; 10 May, 26 Sep-1 Oct 2025; 18, 24 Apr 2026 | HDB-A | for example 9 April 2022, 10 May 2025 at 09:35 and 24 April 2026 at 08:43; checked against the page on 2026-12-29 | CORRECTS and dates |
| autumn hazards | - | Late September storms repeatedly load the route; Oct 2026 season ended with no summits after rope fixing stopped above Camp 3 | EW-26h; EW-26f | the best height that autumn was about 7,100 m, a little above Camp 3; the upper mountain held too much snow; checked against the page on 2026-12-29 | NEW |
| success rates | - | 188 of 429 expeditions successful (43.8%); HBN member ascent rates through 2024: spring 26.1%, autumn 16.6%, winter 14.1% | HDB-X; HBN | ascents by members above base camp: 313 of 1,200 in spring, 179 of 1,076 in autumn, 9 of 64 in winter; checked against the page on 2026-12-29 | NEW |
| seasonal death rate (members, through 2024) | - | spring 3.00%, autumn 2.97%, winter 3.13%; member avalanche death rate spring 0.83%, autumn 1.02% | HBN | deaths: 36 of 1,200 in spring, 32 of 1,076 in autumn, 2 of 64 in winter; by avalanche 10, 11 and 2; checked against the page on 2026-12-29 | NEW |
| approach | - | Helicopter to Base Camp is now common; airlifts to and from Camp 1 offered by some agencies | EW-26f; HDB-E 253-03, 261-03 | the col has room for helicopters to set down and pick up people; checked against the page on 2026-12-29 | NEW |
| utcOffsetMinutes | 345 | not looked up on a fetched page | - | - | not checked |

### Oxygen

| Field | Current | Value found | Source | Exact quote (open sources); in our words for the five sites | Verdict |
|---|---|---|---|---|---|
| oxygen.typicalUse | null | Now usual. Derived from the oxygen flag on 773 ascents: 1960-1999 68 of 299 (23%); 2000-2009 19 of 118 (16%); 2010-2019 98 of 142 (69%); 2021-2026 187 of 214 (87%). Among non-Nepali summiters 2021-2026: 74 with, 22 without | HDB-A | in our words, as in the value given; checked against the page on 2026-12-29 | FILLS |
| where it is used | - | Usually Camp 3 to summit and back to Camp 3 (or Camp 2); some clients from Camp 2 or 7,100 m; Sherpas from Camp 3 | HDB-E 231-01, 221-01, 253-03, 171-01, 161-05 | in our words, as in the value given; checked against the page on 2026-12-29 | FILLS |
| trend statement | - | commercialisation made oxygen common in the last decade, often flown in | EW-25a | in our words, as in the value given; checked against the page on 2026-12-29 | FILLS |
| no-oxygen practice | - | Still frequent among independents: both Russian teams (2023, 2024) climbed without oxygen or Sherpa support; three no-oxygen summits on 10 May 2025 | EW-24c; EW-25b | in our words, as in the value given; checked against the page on 2026-12-29 | NEW |
| deaths and oxygen | - | 81 of the 92 deaths are flagged "No" oxygen, 11 "Y" (most deaths are low on the mountain, so this is not a risk comparison) | HDB-D | - | NEW |
| flow rates, bottle counts | - | not found | - | - | STILL UNVERIFIED |

### Accident pattern

1. Mid-mountain slab and ice avalanches, mostly autumn and after storms: Base Camp (2014, five), glacier and icefall below Camp 1 (2000, 2010), Camp 2 tents (1998 disputed, 2007), and the ridge just above Camp 2 at 6,600-6,900 m (1989, 1990, 1999, 2000, 2018). Source: HDB-D rows and HDB-E records quoted above. EW-26d: parts of the ground are very open to avalanches, and everyone was being careful.
2. Falls on the summit traverse and couloirs between 7,400 and 8,160 m, concentrated on descent or after long pushes: 1994 (two), 1995, 1998 (two), 2001, 2007 (8,160 m), 2009, 2010 (two), 2013 (two), 2024 (five). EW-G: many have died on the mountain, above all on the way down, by falls or avalanches.
3. Exhaustion, exposure and altitude illness after late summits: 1995 (8,150 m, summit 14:00), 2010 (three after a 12:30 summit and a storm on descent, 7,400-7,600 m), 2013 (7,700 m), 2017 (7,900 m, summit 17:30), 2022 (7,400 m, summit 12:40). HDB-A "Dth" column and HDB-D.
4. Rope-fixing dependence: commercial pushes fail when fixing stops (autumn 2018, spring 2021, autumn 2026; in May 2024 the fixing team turned around at 7,450 m in high winds and all three spring teams are recorded as abandoned in bad weather). HDB-E 183-02: the Sherpas stopped their work because they judged the route too dangerous; EW-26g.
5. 2024 detail (five deaths, 6 Oct): self-supported team of 15 (HDB lists 14 members), no oxygen, no hired climbers above BC, alone on the mountain; two summited on 5 Oct "just before 4 pm" with no fixed ropes above high camp; six left high camp (7,240-7,400 m) for the summit, one turned back, last radio contact 11 am on 6 Oct; bodies sighted by helicopter on 8 Oct at about 7,100 m (EW-24d) and recovered by long line from about 6,900 m (EW-24e). EW-25c and EW-25d later describe it as an avalanche; EW-24d and HDB ("Fall") do not.
6. 2023 detail (one death, 14 Oct): three-person no-oxygen team; one member slid from the track shortly below Camp 2 at about 6,680 m at 11:25. HDB-D; EW-23. The newspaper text inside HDB-E 233-04 says "fallen into crevasse".

## Conflicts between sources

1. Summit coordinates. 8000ers.com: 28°41'48" N, 83°29'39" E (28.6967, 83.4942). Wikipedia: 28°41'46" N, 83°29'43" E (28.6961, 83.4953), cited to the Nepal Tourism Board (not fetched). The two differ by about 125 m. Both lie about 0.68-0.78 km east-southeast of the stored 28.6983, 83.4875, and peaks.json records a GLO-30 high point of 8,128 m only 44 m from the stored position. EW-G puts the main summit on the west part of the summit ridge. The published arc-second values therefore look like points further east on the summit ridge, or are simply coarse. No change proposed; coordinates stay unverified.
2. Ascent totals. HDB Online now: 773 ascents and 92 deaths through spring 2026. Research notes: 706 / 92 (climbing-history mirror) and 707 / 92 (Guinness, Feb 2025), both unread; HBN through 2024 implies 693 (503 member + 190 hired). Wikipedia: 448 / 69 to March 2012 (8000ers.com counts) and 358 / 58 as of 2007. Counting bases differ (HDB counts ascents, not individuals; 8000ers.com excludes some deaths and claims).
3. Name of the col. EW-G calls the saddle at 5,600 m between Dhaulagiri and Tukuche NW and, in the next section, NE; HDB records say "North East Col" and "North Col"; EW-26f says Dhaulagiri Col at 5,900m. The 5,600 m figure for the saddle and the 5,900 m figure for a camp "on" the col cannot both be the col altitude; Camp 1 at 5,700-5,900 m is above the low point.
4. Camp 1 altitude. EW pages say 5,900 m; seven HDB records say 5,700 m, two 5,750 m, three 5,850 m (one calling 5,850 m higher than usual C1), one 5,900 m; two outliers 5,400-5,600 m; self-supported Russian teams camped at 6,050-6,100 m.
5. Camp 2 altitude. EW-G usually at 6,600m; other EW pages 6,400 and 6,680; HDB 6,400-6,700 with a separate lower Camp 2 at 6,150-6,200 in several records.
6. Camp 3 altitude. EW about 7,300m and 7,300m-7,400m; HDB mostly 7,200-7,300; October 2026 EW reports put that season's Camp 3 at "7,100m" and "~7,000m".
7. Face crossed by the traverse. EW-G: "on the North Face"; EW-25a: along the steep East Face. The couloir is called the "East Couloir" in both.
8. 1998 Camp 2 deaths. Wikipedia: "die when an avalanche strikes their tent on the Northeast Ridge". HDB cause field: "Falling Rock/Ice (6550m)"; the HDB record holds five differing witness accounts (avalanche, ice block, snow burial, stove gas). The date is given as 11 May with question marks.
9. October 2024 deaths. HDB: "Fall (7600m)". EW-24d (8 Oct 2024): unclear whether avalanche or roped slip, bodies seen at 7,100 m. EW-24e (16 Oct 2024): stopped "some 200m below, at approximately 6,900m" (which does not match a fall from 7,600 m). EW-25c (2025): an avalanche at about 7,100 m. HBN lists the event among multi-fatality accidents.
10. High camp of the 2024 team. EW-24b: camps at 6,100, 6,700 and 7,240 m (matches HDB); EW-24c: "high camp (Camp 4, at 7,400m)".
11. Team size 2024: EW "15-member"; HDB "Total Mbrs {14}".
12. One HDB date typo: the second 13 May 2007 Camp 2 victim is listed as "Aug 13"; and the 2018 autumn record text says "19 Nov" for a death HDB-D dates 19 Sep.
13. Summit-day length in one record: the 2026 member report calls the summit day very long, at 10 hours, but gives 1:30 am to 12:30 pm (11 h).

## Still unverified, and why

- Summit latitude and longitude: two fetched pages disagree with each other and with the terrain-supported stored value (Conflicts 1).
- Latitude and longitude of Base Camp and Camps 1-3: no page states them.
- Altitudes of the Eiger and the Dhaulagiri Icefall: named on EW-G and in HDB, no figures given.
- The Dujmovits sentence on avalanche danger being greatest above Camp 2 and on the traverse is not in the guide text as fetched; it appears as a paraphrase in EW-25c. The substance is supported by the death record.
- The 8000ers.com 2017 summit-area report (WRF position, tolerance zone geometry, metal pole position): not found on the site's download pages; only the ExplorersWeb summary was read.
- A fixed turnaround time: none on any page.
- Camp-to-camp times rest on one to three timed climbs each; BC to Camp 1 descent time is a single data point.
- Oxygen flow rates and bottle counts.
- Total metres of fixed rope: HDB "Fixed Rope (m)" is 0 or blank in most recent records (500 m on the traverse in 2022, 1,200 m in 2010).
- The operator figures in the route file (Adventure Consultants "7-10 h", 8K Expeditions "8-14 h", "midnight start"): hosts not reachable; replaced here by HDB record times.
- The Guinness and climbing-history totals in the research notes: hosts not reachable.
- AAJ articles (1970, 1999 references in Wikipedia) and Alan Arnette: not readable.
- Hazard severity values 1-3 remain editorial.
- UTC offset: not checked on a page.
- The death-by-altitude table covers all routes on the peak (south, southeast, southwest and north-face routes included), so low-altitude rows include accidents off the normal route (1969 at 5,335 m, 1975 at 4,500 m).
