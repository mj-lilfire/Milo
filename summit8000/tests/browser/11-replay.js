// Replay view: every case loads, stepping moves the highlighted entry and the map markers,
// every entry carries its sources, certainty is in words, the place of an entry is drawn by how
// the account gives it and teams only where that entry's account places them, disputed entries
// say what is disputed, names are shown beside their role wording and hidden by a switch, the
// "what if" refuses to run until the unstated fields are filled, wording stays free of verdicts
// and blame, controls are at least 44 px and text keeps its contrast, and on a phone the map
// stays pinned while the timeline keeps its place. Screenshots go to SHOTS as replay-*.png, and
// to CASE_SHOTS (when set) as replay-desktop-names-on.png, -names-off.png and replay-phone.png.
import fs from 'node:fs';
import path from 'node:path';
import { BASE, check, open, boot, settle, strayValues, shot, run } from './lib.js';
import { WORDING_BLOCKLIST, WHAT_IF_HEADING, NOT_STATED_HEADING, NOT_PLACED_HEADING, ON_MAP_HEADING } from '../../app/views/replay-logic.js';

const CASE_SHOTS = process.env.CASE_SHOTS || null;
if (CASE_SHOTS) fs.mkdirSync(CASE_SHOTS, { recursive: true });
const caseShot = async (page, name) => { await shot(page, name); if (CASE_SHOTS) await page.screenshot({ path: path.join(CASE_SHOTS, name) }); };

const VERDICT = [/\bsafe\b/i, /\bunsafe\b/i, /\brecommend(ed|s|ation)?\b/i, /\bgo\s*\/\s*no[- ]go\b/i, /\bno[- ]go\b/i, /\bgood to go\b/i, /\bgreen light\b/i];
const DENIAL = /\b(no|not|never|nor|cannot|without|neither)\b|n't\b/i;

// Sentences of the tool's own wording that state a verdict or assign blame. Text taken from
// the case files (marked data-from-case: events, quotes, links) is the sources' wording.
function wordingHits(text) {
  const hits = [];
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    if (VERDICT.some((re) => re.test(sentence)) && !DENIAL.test(sentence)) hits.push(sentence.trim().slice(0, 140));
    else if (WORDING_BLOCKLIST.some((re) => re.test(sentence))) hits.push(sentence.trim().slice(0, 140));
  }
  return [...new Set(hits)];
}

const toolText = (page) => page.evaluate(() => {
  const root = document.querySelector('.rp').cloneNode(true);
  for (const d of root.querySelectorAll('details')) d.open = true;
  for (const n of root.querySelectorAll('[data-from-case], [data-name], .tv')) n.remove();
  const holder = document.createElement('div');
  holder.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px';
  holder.append(root);
  document.body.append(holder);
  const attrs = [...root.querySelectorAll('[aria-label],[title]')].flatMap((e) => [e.getAttribute('aria-label'), e.getAttribute('title')].filter(Boolean));
  const text = [holder.innerText, ...attrs].join('\n');
  holder.remove();
  return text;
});

const overflow = (page) => page.evaluate(() => {
  const de = document.documentElement;
  const wide = [...document.querySelectorAll('#view *')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.right <= de.clientWidth + 1) return false;
    for (let p = e.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return false;
    }
    return true;
  }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(' ')[0]}`);
  return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, wide };
});

const state = (page) => page.evaluate(() => {
  const cur = document.querySelector('.rp-entry.is-current');
  const map = document.querySelector('.rp__map');
  const count = (q) => document.querySelectorAll(`${q} .rp-pos li:not(.rp-pos__empty)`).length;
  const mks = map ? [...map.querySelectorAll('.tv-mk')].filter((e) => getComputedStyle(e).display !== 'none') : [];
  const place = document.querySelector('.rp-place');
  return {
    step: cur ? Number(cur.dataset.step) : null,
    entry: cur ? Number(cur.dataset.entry) : null,
    currentCount: document.querySelectorAll('.rp-entry.is-current').length,
    signature: map?.dataset.markers ?? null,
    domMarkers: mks.length,
    fallback: Boolean(map?.querySelector('.tv--fallback')),
    onMap: count('.rp-onmap'), inWords: count('.rp-inwords'), notPlaced: count('.rp-notplaced'), notNamed: count('.rp-notstated'),
    onMapTeams: [...document.querySelectorAll('.rp-onmap .rp-pos li[data-team]')].map((li) => li.dataset.team),
    notPlacedTeams: [...document.querySelectorAll('.rp-notplaced .rp-pos li[data-team]')].map((li) => li.dataset.team),
    inWordsTeams: [...document.querySelectorAll('.rp-inwords .rp-pos li[data-team]')].map((li) => li.dataset.team),
    place: place?.dataset.place ?? null,
    placeDrawn: Number(place?.dataset.drawn ?? 0),
    placeText: place?.innerText ?? '',
    posText: document.querySelector('.rp__positions')?.innerText ?? '',
    markerKinds: mks.map((e) => (e.className.match(/tv-mk--([a-z-]+)/) ?? [])[1]),
    markerLabels: mks.map((e) => e.querySelector('.tv-mk__dot')?.textContent ?? ''),
    markerTitles: mks.map((e) => e.title),
    dispute: cur ? cur.querySelector('.rp-entry__dispute')?.textContent ?? '' : '',
    disputeNote: cur ? cur.querySelector('.rp-entry__dnote')?.textContent ?? '' : '',
    placeLine: cur ? cur.querySelector('.rp-entry__place')?.textContent ?? '' : '',
    eventText: cur ? cur.querySelector('.rp-entry__event')?.textContent ?? '' : '',
    pinCap: document.querySelector('.rp-pin__cap')?.textContent ?? '',
    pos: document.querySelector('.rp-ctl__pos')?.textContent ?? '',
  };
});

// Control size and text contrast, as in 10-plan.js.
const smallControls = (page) => page.evaluate(() => [...document.querySelectorAll('#view button, #view select, #view a[href], #view summary, #view input:not([type=range]):not([type=file]):not([hidden]), #view textarea')]
  .filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (e.closest('details:not([open])') && e.tagName !== 'SUMMARY') return false;
    return r.height < 43.5 || r.width < 43.5;
  })
  .map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${(e.textContent || e.id).trim().slice(0, 18)}" ${Math.round(r.width)}x${Math.round(r.height)}`; }));

const lowContrast = (page) => page.evaluate(() => {
  const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => {
    const stack = [];
    for (let p = el; p; p = p.parentElement) {
      const c = parse(getComputedStyle(p).backgroundColor);
      if (c.a > 0) stack.push(c);
      if (c.a === 1) break;
    }
    let bg = { r: 10, g: 13, b: 16, a: 1 };
    for (const c of stack.reverse()) bg = over(c, bg);
    return bg;
  };
  const out = [];
  const walker = document.createTreeWalker(document.getElementById('view'), NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || seen.has(el) || el.closest('.tv, svg, script, style, noscript, option')) continue;
    seen.add(el);
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
    let opacity = 1;
    for (let p = el; p; p = p.parentElement) opacity *= Number(getComputedStyle(p).opacity);
    const bg = bgOf(el);
    const fg0 = parse(cs.color);
    const fg = over({ ...fg0, a: fg0.a * opacity }, bg);
    const l1 = lum(fg), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${n.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}:1`);
  }
  return [...new Set(out)];
});
const setDetails = (page, open) => page.evaluate((o) => { for (const d of document.querySelectorAll('.rp details')) if (!d.closest('.tv')) d.open = o; }, open);
const openAll = (page) => setDetails(page, true);
const TAB_IDS = ['decisions', 'disputed', 'factors', 'lessons', 'notknown', 'weather', 'people', 'whatif', 'limits'];

async function chooseCase(page, entry) {
  await page.selectOption('#rp-case', entry.id);
  await page.waitForFunction((c) => window.__summit.store.get().route?.id === c.routeId
    && document.querySelector('.rp__title')?.textContent === c.title && document.querySelectorAll('.rp-entry').length > 0, entry);
}

const tab = async (page, id) => {
  await page.click(`#rp-tab-${id}`);
  await page.waitForFunction((t) => document.getElementById('rp-panel')?.dataset.tab === t, id);
};

async function fillWhatIf(page) {
  await page.selectOption('#rp-wi-bulk-sleep', 'bc');
  await page.click('#rp-wi-bulk-sleep-go');
  await page.selectOption('#rp-wi-bulk-high', 'same');
  await page.click('#rp-wi-bulk-high-go');
  if (!(await page.inputValue('#rp-wi-from'))) {
    // The simulator needs the push to start where the team slept the night before.
    const night = await page.evaluate(() => { const all = [...document.querySelectorAll('[data-night-sleep]')]; return (all[all.length - 2] ?? all[0]).value; });
    await page.selectOption('#rp-wi-from', night);
  }
  if (!(await page.inputValue('#rp-wi-start'))) await page.fill('#rp-wi-start', '01:00');
  await page.fill('#rp-wi-turn', '14:00');
  await page.fill('#rp-wi-res', '500');
  await page.selectOption('#rp-wi-prior', 'partial');
  await page.click('#rp-wi-o2-none');
}

run('replay', async (browser) => {
  const index = await (await fetch(`${BASE}summit8000/data/cases/index.json`)).json();
  check('the case index lists six cases', index.cases.length === 6, String(index.cases.length));

  // ================= desktop =================
  const names = {};
  for (const c of index.cases) names[c.id] = await (await fetch(`${BASE}summit8000/data/cases/names/${c.id}.json`)).json();
  const allNames = [...new Set(Object.values(names).flatMap((n) => n.people.flatMap((p) => [p.name, ...p.nameVariants])))];
  const { page, errors } = await open(browser, { width: 1440, height: 900 });
  const requested = [];
  page.on('request', (r) => requested.push(r.url()));
  await page.goto(`${BASE}summit8000/index.html#/replay`);
  await page.evaluate(() => window.__summit.ready);
  const registered = await page.evaluate(() => window.__summit.views.some((v) => v.id === 'replay'));
  if (!check('the Replay tab is registered in the shell', registered)) return;
  await boot(page, 'replay');
  await page.waitForSelector('#rp-case');
  check('the picker lists every case', await page.locator('#rp-case option:not([value=""])').count() === index.cases.length);

  for (const entry of index.cases) {
    const before = errors.length;
    const data = await (await fetch(`${BASE}summit8000/data/cases/${entry.file}`)).json();
    await chooseCase(page, entry);
    await settle(page, 500);
    const id = entry.id;
    check(`${id}: the app is on the case's peak and route`, await page.evaluate((c) => { const st = window.__summit.store.get(); return st.peak.id === c.peakId && document.getElementById('route-select').value === c.routeId && document.getElementById('peak-select').value === c.peakId; }, entry));
    check(`${id}: no error panel`, await page.locator('.error-panel').count() === 0);
    check(`${id}: every timeline entry is listed`, await page.locator('.rp-entry').count() === data.timeline.length, `${await page.locator('.rp-entry').count()}/${data.timeline.length}`);
    const head = await page.evaluate(() => ({ standing: document.getElementById('rp-standing')?.innerText ?? '', summary: document.querySelector('.rp__summary')?.innerText ?? '', chips: document.querySelector('.rp__chips')?.innerText ?? '' }));
    const plainSummary = await page.evaluate(() => { const c = document.querySelector('.rp__summary').cloneNode(true); for (const n of c.querySelectorAll('[data-name]')) n.remove(); return c.textContent; });
    check(`${id}: header has the summary, the outcome and the reconstruction statement`,
      plainSummary === data.summary && /outcome/i.test(head.chips) && new RegExp(data.outcome, 'i').test(head.chips) && /reconstruction from published accounts/i.test(head.standing) && /never by name/i.test(head.standing), head.chips.replace(/\n/g, ' / '));
    check(`${id}: the header says where names come from and that they are not findings about conduct`,
      /Names come from public sources, each cited with the name in the People panel; they identify who a role refers to and are not findings about anyone.s conduct/.test(head.standing));
    check(`${id}: "Show names" is a labelled switch, on by default, and the names file was read`,
      await page.evaluate(() => { const b = document.getElementById('rp-names'); return b?.getAttribute('role') === 'switch' && b.getAttribute('aria-checked') === 'true' && /Show names/.test(b.textContent); })
      && requested.some((u) => u.endsWith(`/cases/names/${id}.json`)));

    const days = await page.evaluate(() => [...document.querySelectorAll('.rp-day')].map((d) => ({ date: d.querySelector('.rp-day__date').textContent, n: d.querySelectorAll('.rp-entry').length })));
    check(`${id}: entries are grouped by day`, days.length === new Set(data.timeline.map((e) => e.time.slice(0, 10))).size && days.every((d) => d.n > 0 && /\d{4}$/.test(d.date)), `${days.length} days`);

    const entries = await page.evaluate(() => [...document.querySelectorAll('.rp-entry')].map((e) => ({
      step: e.dataset.step, certainty: e.dataset.certainty,
      word: e.querySelector('.rp-entry__head .rp-cert')?.textContent ?? '',
      links: e.querySelectorAll('.rp-src a[href^="http"]').length, quotes: e.querySelectorAll('.rp-src .rp-quote').length,
      teams: e.querySelector('.rp-entry__meta:not(.rp-entry__dnote)')?.textContent ?? '', event: e.querySelector('.rp-entry__event')?.textContent ?? '',
      entry: Number(e.dataset.entry), dispute: e.querySelector('.rp-entry__dispute')?.textContent ?? '', dnote: e.querySelector('.rp-entry__dnote [data-from-case]')?.textContent ?? '',
      placeCertainty: e.dataset.placeCertainty, placeLine: e.querySelector('.rp-entry__place')?.textContent ?? '',
    })));
    const noSource = entries.filter((e) => e.links < 1 || e.quotes < 1);
    check(`${id}: every entry has at least one source link with its quote`, noSource.length === 0, noSource.map((e) => e.step).join(','));
    const badWord = entries.filter((e) => !new RegExp(`time: ${e.certainty}`, 'i').test(e.word));
    check(`${id}: certainty is written in words on every entry`, badWord.length === 0 && entries.every((e) => /^(reported|approximate|disputed)$/.test(e.certainty)), badWord.map((e) => `${e.step}:${e.word}`).slice(0, 3).join(' '));
    const disputedN = data.timeline.filter((e) => e.timeCertainty === 'disputed').length;
    check(`${id}: entries with a disputed time say "disputed" (${disputedN})`, entries.filter((e) => /^time: disputed$/i.test(e.word)).length === disputedN);
    // A time dispute the case marks on an entry whose own time is reported or approximate is said on the chip too.
    const partN = data.timeline.filter((e) => e.timeCertainty !== 'disputed' && e.disputeAbout.includes('time')).length;
    const badPart = entries.filter((e) => /part disputed/i.test(e.word) !== (data.timeline[e.entry].timeCertainty !== 'disputed' && data.timeline[e.entry].disputeAbout.includes('time')));
    check(`${id}: a "Disputed: time" tag never stands beside a plain "Time: reported" or "Time: approximate" chip (${partN} say "part disputed")`, badPart.length === 0, badPart.slice(0, 3).map((e) => `${e.entry}:${e.word}/${e.dispute}`).join(' '));
    check(`${id}: every entry shows its teams and its event`, entries.every((e) => e.teams.length > 8 && e.event.length > 0));
    // Disputed tags come from the case file's disputeAbout and say what is disputed.
    const badDispute = entries.filter((e) => {
      const about = data.timeline[e.entry].disputeAbout;
      if (!about.length) return e.dispute !== '' || e.dnote !== '';
      return !/^Disputed: /.test(e.dispute) || !about.every((w) => e.dispute.includes(w)) || e.dnote !== data.timeline[e.entry].disputeNote;
    });
    check(`${id}: an entry is tagged "Disputed" exactly where the case file marks it, with what is disputed and the note (${data.timeline.filter((e) => e.disputeAbout.length).length})`, badDispute.length === 0, badDispute.slice(0, 3).map((e) => `${e.entry}:${e.dispute}`).join(' '));
    const badPlace = entries.filter((e) => e.placeCertainty !== data.timeline[e.entry].place.certainty
      || !({ stated: /one place/, span: /a span in \d+ part/, alternatives: data.timeline[e.entry].disputeAbout.includes('place') ? /accounts differ, \d+ version/ : /given in \d+ ways?, not marked as disputed/, relative: /only relative to another place; not drawn/, 'not-stated': /not stated by the account; not drawn/ })[e.placeCertainty].test(e.placeLine)
      // "Disputed: place" never stands beside a solid marker: a stated place the case marks disputed is drawn dashed, and the line says so.
      || (e.placeCertainty === 'stated' && /one place, drawn/.test(e.placeLine) && /drawn dashed \(the case marks the place as disputed\)/.test(e.placeLine) !== data.timeline[e.entry].disputeAbout.includes('place')));
    check(`${id}: every entry says in words how its place is given (one place, a span, differing versions, relative, not stated)`, badPlace.length === 0, badPlace.slice(0, 3).map((e) => `${e.entry}:${e.placeLine.slice(0, 60)}`).join(' | '));
    check(`${id}: decision points are marked in the timeline with decision and information available`,
      await page.evaluate((n) => { const dps = [...document.querySelectorAll('.rp-entry .rp-dp')]; return dps.length === n && dps.every((d) => /Decided:/.test(d.textContent) && /Information available at the time:/.test(d.textContent) && d.querySelector('a[href^="http"]')); }, data.decisionPoints.length));

    // A source list opens and its link is then visible.
    const first = page.locator('.rp-entry').first();
    await first.locator(':scope > .rp-src summary').click();
    check(`${id}: an opened source list shows the quote and the link`, await first.locator(':scope > .rp-src a[href^="http"]').first().isVisible() && await first.locator(':scope > .rp-src .rp-quote').first().isVisible());

    // Stepping.
    await page.fill('.rp-ctl__slider', '1');
    let prev = await state(page);
    check(`${id}: one entry is highlighted at the start`, prev.step === 0 && prev.currentCount === 1 && /^Entry 1 of /.test(prev.pos), JSON.stringify(prev));
    const signatures = new Set([prev.signature]);
    let stepsOk = true, listsOk = true, markersOk = true, kindsOk = true, placeOk = true, teamsOk = true, noCarry = true;
    const located = new Map(data.teams.map((t) => [t.id, t.located]));
    const look = (s) => {
      const e = data.timeline[s.entry];
      if (s.onMap + s.inWords + s.notPlaced + s.notNamed !== data.teams.length) listsOk = false;
      if (!s.fallback && s.domMarkers !== (s.signature ? s.signature.split('|').length : 0)) markersOk = false;
      // Only five kinds of marker exist here: the place (solid), the place where the case marks it disputed (dashed),
      // an option of it (dashed), a team, part of a team.
      if (s.markerKinds.some((k) => !['event', 'event-disputed', 'event-option', 'team', 'team-part'].includes(k))) kindsOk = false;
      const solid = s.markerKinds.filter((k) => k === 'event').length, dis = s.markerKinds.filter((k) => k === 'event-disputed').length;
      const ev = solid + dis, opt = s.markerKinds.filter((k) => k === 'event-option').length;
      const c = e.place.certainty;
      const placeDisputed = e.disputeAbout.includes('place');
      if (s.place !== c || s.placeDrawn !== ev + opt) placeOk = false;
      if (c === 'stated' ? (opt !== 0 || ev > 1) : (c === 'span' || c === 'alternatives') ? ev !== 0 : ev + opt !== 0) placeOk = false;
      // The tag and the drawing agree: no solid marker on an entry tagged "Disputed: place", and the place box says why it is dashed.
      if (placeDisputed ? solid !== 0 : dis !== 0) placeOk = false;
      if (dis && !/The case marks the place of this entry as disputed, so the marker is dashed/.test(s.placeText)) placeOk = false;
      if (placeDisputed !== /Disputed: [a-z, ]*place/i.test(s.placeText)) placeOk = false;
      if ((c === 'relative' || c === 'not-stated' || (c === 'stated' && ev === 0)) && !/^No marker: /.test(s.placeText)) placeOk = false;
      if (c === 'alternatives' && !/The tool does not choose between them/.test(s.placeText)) placeOk = false;
      if (c === 'alternatives' && /Accounts differ on the place/.test(s.placeText) !== placeDisputed) placeOk = false;
      // A team is on the map only from this entry's own teamPlaces: placed, with a waypoint or a height, and a located team;
      // never a team "at" a place the account gives only relative to another place, or not at all.
      const drawable = e.teamPlaces.filter((t) => t.at !== 'not-stated' && located.get(t.teamId) && (t.waypointId !== null || t.altM !== null)
        && !(t.at === 'entry-place' && (c === 'relative' || c === 'not-stated'))).map((t) => t.teamId);
      if ((c === 'relative' || c === 'not-stated') && /at the place of this entry: /.test(s.posText)) teamsOk = false;
      if (s.markerTitles.some((t, i) => /^team/.test(s.markerKinds[i]) && / m on the route line/.test(t) && !/approximate/.test(t))) teamsOk = false;
      const teamMarkers = s.markerKinds.filter((k) => k === 'team' || k === 'team-part').length;
      if (teamMarkers !== s.onMap || s.onMapTeams.some((t) => !drawable.includes(t)) || s.onMapTeams.length > drawable.length) teamsOk = false;
      const mustNot = e.teamPlaces.filter((t) => t.at === 'not-stated' || !located.get(t.teamId)).map((t) => t.teamId);
      if (mustNot.some((t) => !s.notPlacedTeams.includes(t)) || s.notPlacedTeams.length !== mustNot.length) teamsOk = false;
      if (s.markerTitles.some((t, i) => /^team/.test(s.markerKinds[i]) && !/Words of the account: \u201c.+\u201d$/.test(t))) teamsOk = false;
      if (/Estimated position|Last placed|carried forward to/i.test(s.posText) || /\bStated:/.test(s.posText)) noCarry = false;
    };
    look(prev);
    const n = Math.min(data.timeline.length - 1, 24);
    for (let i = 1; i <= n; i++) {
      await page.click('button[aria-label="Next entry"]');
      const s = await state(page);
      if (s.step !== prev.step + 1 || s.currentCount !== 1) stepsOk = false;
      look(s);
      signatures.add(s.signature);
      prev = s;
    }
    check(`${id}: stepping moves the highlighted entry one at a time`, stepsOk, `${n} steps`);
    check(`${id}: stepping changes the map markers`, signatures.size > 1, `${signatures.size} different marker sets over ${n + 1} entries`);
    check(`${id}: the markers drawn are the markers listed`, markersOk);
    check(`${id}: markers are the place of the entry or a team its account places, never a tracked member or an estimate`, kindsOk);
    check(`${id}: the place is drawn by its certainty: solid for one stated place, dashed options for a span or differing versions, none for a relative or unstated place`, placeOk);
    check(`${id}: a team is drawn only where this entry's account places it with a waypoint or a height; the rest are listed as not placed`, teamsOk);
    check(`${id}: no team is written as stated, estimated or last placed somewhere`, noCarry);
    check(`${id}: every team is on the map, placed in words only, under "${NOT_PLACED_HEADING}" or under "${NOT_STATED_HEADING}"`, listsOk
      && await page.locator('.rp-notstated summary').innerText().then((t) => t.toLowerCase().includes(NOT_STATED_HEADING.toLowerCase()))
      && await page.locator('.rp-notplaced h3').innerText().then((t) => t.toLowerCase().includes(NOT_PLACED_HEADING.toLowerCase()))
      && await page.locator('.rp-onmap h3').innerText().then((t) => t.toLowerCase().includes(ON_MAP_HEADING.toLowerCase())));
    check(`${id}: the note on what the markers are is beside the map`, /drawn only where the account of this entry places that team/.test(await page.locator('#rp-place-note').innerText()) && /Nothing is carried over from an earlier entry/.test(await page.locator('#rp-place-note').innerText()) && await page.locator('#rp-place-note').isVisible());
    await page.click('button[aria-label="Previous entry"]');
    check(`${id}: Previous steps back`, (await state(page)).step === prev.step - 1);

    // Panels.
    await tab(page, 'disputed');
    const disp = await page.evaluate(() => [...document.querySelectorAll('#rp-panel [data-disputed]')].map((d) => ({ versions: d.querySelectorAll('.rp-versions > li').length, sourced: [...d.querySelectorAll('.rp-versions > li')].every((v) => v.querySelector('a[href^="http"]') && v.querySelector('.rp-quote')) })));
    check(`${id}: the Disputed panel lists each point with every version and its source`, disp.length === data.disputed.length && disp.every((d, i) => d.versions === data.disputed[i].versions.length && d.sourced), `${disp.length}/${data.disputed.length}`);
    for (const [tid, key, re] of [['factors', 'factorsCitedBySources', /what the cited sources say/i], ['lessons', 'lessonsCitedBySources', /what the cited sources say/i]]) {
      await tab(page, tid);
      const p = await page.evaluate(() => ({ text: document.getElementById('rp-panel').innerText, items: [...document.querySelectorAll('#rp-panel .rp-cited > li')].map((li) => Boolean(li.querySelector('a[href^="http"]'))) }));
      check(`${id}: the ${tid} panel says it is what the sources say and sources each item`, re.test(p.text) && /not the tool.s judgement/i.test(p.text) && p.items.length === data[key].length && p.items.every(Boolean), `${p.items.length}/${data[key].length}`);
    }
    await tab(page, 'notknown');
    check(`${id}: "What is not known" lists the case's notFound items`, await page.evaluate((nf) => { const lis = [...document.querySelectorAll('#rp-panel .rp-list')][0]?.querySelectorAll('li') ?? []; return nf.length === 0 || (lis.length === nf.length && [...lis].every((li, i) => li.textContent === nf[i])); }, data.notFound));
    // Names: the People panel, and a name only beside a role phrase the names file links to it.
    await tab(page, 'people');
    const people = await page.evaluate(() => [...document.querySelectorAll('#rp-panel [data-person]')].map((li) => ({
      name: li.querySelector('.rp-people__name')?.textContent ?? '', role: li.querySelector('.rp-people__role [data-role-label]')?.textContent ?? '', roleLine: li.querySelector('.rp-people__role')?.textContent ?? '', fromCase: li.querySelectorAll('.rp-people__role [data-from-case]').length,
      how: li.querySelector('[data-source-how]')?.textContent ?? '', note: li.querySelector('[data-source-note]')?.textContent ?? '', unlinked: Boolean(li.querySelector('[data-unlinked]')), variants: li.querySelector('.rp-people__var')?.textContent ?? '', id: li.dataset.person,
      team: li.closest('.rp-people')?.querySelector('.rp-people__team')?.textContent ?? '', href: li.querySelector('a[href^="http"]')?.getAttribute('href') ?? '', quote: li.querySelector('.rp-quote')?.textContent ?? '',
    })));
    const nm = names[id];
    check(`${id}: the People panel lists each named person with role wording, team and a source link (${nm.people.length})`,
      people.length === nm.people.length && nm.people.every((p) => people.some((q) => q.name === p.name && q.role === p.roleLabel && q.href === p.sourceUrl && q.quote.includes(p.quote) && q.team.length > 3)), `${people.length}/${nm.people.length}`);
    // The role line is the names file's description, not case text; a record its address does not open says how to reach it.
    const linkedIds = new Set([...nm.timelineRefs, ...nm.otherRefs].flatMap((r) => r.links.map((l) => l.personId)));
    const badPeople = people.filter((q) => {
      const p = nm.people.find((x) => x.id === q.id);
      return !/^Role, as the names file describes it: /.test(q.roleLine) || q.fromCase !== 0
        || /#POST:/.test(p.sourceUrl) !== /opens the site\u2019s search form, not the record itself/.test(q.how)
        || (p.sourceNote ?? '') !== q.note || q.unlinked !== !linkedIds.has(p.id)
        || p.nameVariants.some((v, i) => !q.variants.includes(p.variantNotes?.[i] ? `${v} (${p.variantNotes[i]})` : v));
    });
    check(`${id}: People: the role line is not passed off as case text, a record served from a form says how to reach it, a kept source note is printed, and a person linked to no wording says so`,
      badPeople.length === 0, badPeople.slice(0, 3).map((q) => `${q.id} ${q.roleLine.slice(0, 40)} / ${q.how.slice(0, 30)}`).join(' | '));
    check(`${id}: the People panel says names are from the cited sources and are not findings about conduct`, /not findings about anyone.s conduct/.test(await page.locator('#rp-panel').innerText()));
    const nameCheck = await page.evaluate(({ refs, people: ppl }) => {
      const byId = new Map(ppl.map((p) => [p.id, p.name]));
      const bad = [];
      let shown = 0;
      for (const li of document.querySelectorAll('.rp-entry')) {
        const links = refs.filter((r) => r.index === Number(li.dataset.entry)).flatMap((r) => r.links);
        const ev = li.querySelector('.rp-entry__event');
        for (const span of ev.querySelectorAll('.rp-name')) {
          shown++;
          // A possessive stays with the phrase ("the son's (Name) account"); the phrase itself is the text before it.
          const phrase = (span.previousSibling?.nodeValue ?? '').replace(/['\u2019]s$/, '');
          if (/^['\u2019]s/.test(span.nextSibling?.nodeValue ?? '')) bad.push(`${li.dataset.entry}: a name inside a possessive`);
          const want = [...new Set(links.filter((l) => l.phrase === phrase).map((l) => byId.get(l.personId)))];
          if (!want.length || span.textContent !== ` (${want.join(', ')})`) bad.push(`${li.dataset.entry}: "${phrase}"${span.textContent}`);
        }
        if (!links.length && li.querySelector(':scope > .rp-entry__event [data-name], :scope > .rp-beside')) bad.push(`${li.dataset.entry}: a name with no link`);
      }
      return { shown, bad };
    }, { refs: nm.timelineRefs, people: nm.people });
    check(`${id}: in the timeline a name stands only right after the exact role phrase it is linked to (${nameCheck.shown} shown)`, nameCheck.shown > 10 && nameCheck.bad.length === 0, nameCheck.bad.slice(0, 3).join(' | '));
    for (const tid of ['decisions', 'weather', 'limits', 'whatif']) {
      await tab(page, tid);
      check(`${id}: the ${tid} panel has content`, (await page.locator('#rp-panel').innerText()).length > 80);
      if (tid === 'limits') check(`${id}: Limits carries the line on names`, /Names come from public sources, each cited with the name in the People panel; they identify who a role refers to and are not findings about anyone.s conduct/.test(await page.locator('#rp-panel').innerText()));
    }
    check(`${id}: the what-if panel carries the not-a-claim statement before any run`, /not a claim about what would have happened/i.test(await page.locator('#rp-panel').innerText()));
    const stray = await strayValues(page);
    check(`${id}: no stray values written out`, stray.length === 0, stray.slice(0, 3).join(' | '));
    const hits = wordingHits(await toolText(page));
    check(`${id}: no verdict or blame wording in the tool's own text`, hits.length === 0, hits.slice(0, 3).join(' || '));
    // Control size and contrast with names on, on the panel that shows them and with every list open.
    await tab(page, 'people');
    const small = await smallControls(page);
    check(`${id}: every control is at least 44 px`, small.length === 0, small.slice(0, 5).join('; '));
    const low = await lowContrast(page);
    check(`${id}: text contrast is at least 4.5:1`, low.length === 0, low.slice(0, 5).join('; '));
    await openAll(page);
    const smallOpen = await smallControls(page);
    check(`${id}: every control is at least 44 px with every list open`, smallOpen.length === 0, smallOpen.slice(0, 5).join('; '));
    const lowOpen = await lowContrast(page);
    check(`${id}: contrast holds with every list open`, lowOpen.length === 0, lowOpen.slice(0, 5).join('; '));
    await setDetails(page, false);
    const o = await overflow(page);
    check(`${id}: no horizontal scroll at 1440 px`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
    check(`${id}: no console errors`, errors.length === before, errors.slice(before, before + 3).join(' | '));
    await tab(page, 'disputed');
  }
  check('the wording check itself catches blame and a verdict and passes a denial',
    wordingHits('The leader was to blame.').length === 1 && wordingHits('The window is recommended.').length === 1 && wordingHits('It is not a claim about what would have happened.').length === 0);

  // ----- playback -----
  const c96 = index.cases.find((c) => c.id === 'everest-1996-may');
  await chooseCase(page, c96);
  await page.fill('.rp-ctl__slider', '1');
  await page.selectOption('#rp-speed', '4');
  await page.click('.rp-ctl__play');
  check('Play turns into Pause while playing', await page.locator('.rp-ctl__play').innerText() === 'Pause');
  await page.waitForFunction(() => Number(document.querySelector('.rp-entry.is-current')?.dataset.step) >= 2, null, { timeout: 8000 });
  await page.click('.rp-ctl__play');
  const paused = (await state(page)).step;
  await page.waitForTimeout(1500);
  check('playback advances through the entries and stops on Pause', paused >= 2 && (await state(page)).step === paused && await page.locator('.rp-ctl__play').innerText() === 'Play', `at entry ${paused + 1}`);
  check('the current entry is kept in view in the timeline', await page.evaluate(() => { const b = document.querySelector('.rp__timeline-scroll').getBoundingClientRect(); const r = document.querySelector('.rp-entry.is-current').getBoundingClientRect(); return r.top >= b.top - 1 && r.top < b.bottom; }));
  await page.fill('.rp-ctl__slider', '27');
  await settle(page, 900);
  await shot(page, 'replay-desktop-timeline.png');

  // ----- curated entries. Numbers are indexes into the case file's timeline, as in the curation notes -----
  const atEntry = async (i) => {
    const step = await page.evaluate((e) => Number(document.querySelector(`.rp-entry[data-entry="${e}"]`).dataset.step), i);
    await page.fill('.rp-ctl__slider', String(step + 1));
    return state(page);
  };
  const kinds = (s) => s.markerKinds.map((k, i) => `${s.markerLabels[i]}/${k}`).sort().join(' ');
  let e = await atEntry(9);
  check('Everest 1996 entry 9 (arrival at Camp 4): the place solid, the two commercial teams whole and the Taiwanese party as a part',
    kinds(e) === '10/event A/team B/team C/team-part' && /Part of the team only: expedition leader and two Sherpa/.test(e.posText), kinds(e));
  e = await atEntry(12);
  check('Everest 1996 entry 12 (the 10 p.m. decision): the line gives no place for it, so nothing is drawn, and both teams are listed as not placed by the account',
    kinds(e) === '' && e.place === 'not-stated' && /^No marker: the account gives no place for this entry/.test(e.placeText) && e.onMap === 0 && e.notPlacedTeams.join() === 'adventure-consultants,mountain-madness' && /does not say where this team was/.test(e.posText), `${kinds(e)} / ${e.notPlacedTeams}`);
  e = await atEntry(47);
  check('Everest 1996 entry 47 (South Summit, or near the South Col tents): both versions dashed and labelled as one version, neither chosen, the team not drawn at either',
    kinds(e) === '48a/event-option 48b/event-option' && e.markerTitles.every((t) => /^One version of the place of entry 48, [ab]: .*the tool does not choose between them\.$/.test(t))
    && e.place === 'alternatives' && /Accounts differ on the place\. 2 versions/.test(e.placeText) && e.onMap === 0 && e.inWordsTeams.join() === 'adventure-consultants', `${kinds(e)} / ${e.placeText.slice(0, 90)}`);
  check('Everest 1996 entry 47: tagged "Disputed: time, place and outcome" with the note on what differs',
    e.dispute === 'Disputed: time, place and outcome' && /early reports in the Himalayan Database had him last seen close to the tents/.test(e.disputeNote), e.dispute);
  e = await atEntry(51);
  check('Everest 1996 entry 51 (the Balcony): one stated place, with a part of each commercial team at it and no dispute tag',
    kinds(e) === '52/event A/team-part B/team-part' && e.place === 'stated' && e.dispute === '', kinds(e));
  e = await atEntry(53);
  check('Everest 1996 entry 53 (two places in one entry): no place marker; one team part at the Hillary Step; the other placed in words; base camp staff not placed',
    kinds(e) === 'A/team-part' && /^No marker: /.test(e.placeText) && /at Hillary Step/.test(e.markerTitles[0]) && e.inWordsTeams.join() === 'mountain-madness' && e.notPlacedTeams.join() === 'base-camp-coordination'
    && /Never drawn: this label covers several separate parties/.test(e.posText), `${kinds(e)} / ${e.markerTitles[0]}`);
  // The words of the account a placing rests on are there on demand: closed until opened.
  const basis = page.locator('.rp-onmap .rp-pos li[data-team="adventure-consultants"] details.rp-basis');
  const closed = await basis.locator('.rp-quote').isVisible();
  await basis.locator('summary').click();
  check('Everest 1996 entry 53: the words of the account a team place rests on open on demand',
    !closed && await basis.locator('.rp-quote').isVisible() && /down the Hillary Step/.test(await basis.locator('.rp-quote').innerText()), await basis.locator('.rp-quote').innerText());
  e = await atEntry(74);
  check('Everest 1996 entry 74 (radio call): the leader on the South Summit as a part of his team; the base camp staff are not put on the ridge',
    kinds(e) === '75/event A/team-part' && /Part of the team only: expedition leader\./.test(e.posText) && e.notPlacedTeams.join() === 'base-camp-coordination', kinds(e));
  e = await atEntry(75);
  check('Everest 1996 entry 75 (Sherpa leave Camp 4): the two leaders they went for are placed in words, away from the entry, and not drawn',
    kinds(e) === '76/event A/team-part' && e.inWordsTeams.join() === 'mountain-madness,taiwanese-expedition' && /away from the place of this entry\. Not drawn/.test(e.posText)
    && e.notNamed === 3 && /It is not carried over to this entry/.test(await page.evaluate(() => { const d = document.querySelector('.rp-notstated'); d.open = true; return d.innerText; })), `${kinds(e)} / ${e.inWordsTeams}`);
  let day = true;
  for (let n = 13; n <= 60; n += 3) {
    await page.fill('.rp-ctl__slider', String(n));
    const st = await state(page);
    if (st.markerTitles.some((t) => /Base camp staff|Other expeditions/.test(t)) || st.markerKinds.some((k) => !['event', 'event-disputed', 'event-option', 'team', 'team-part'].includes(k)) || /Estimated position/i.test(st.posText)) day = false;
  }
  check('Everest 1996 entries 13 to 60: no aggregate label is drawn and nothing is interpolated through the summit day', day);

  const k08 = index.cases.find((c) => c.id === 'k2-2008-august');
  await chooseCase(page, k08);
  await settle(page, 500);
  const first6 = [];
  for (const i of [0, 1, 2, 3, 4, 5]) first6.push(await atEntry(i));
  check('K2 2008 entries 0 to 5: the account does not list the groups, so no team is drawn on any of them',
    first6.every((st) => st.onMap === 0 && st.inWords === 0 && st.notPlaced >= 6 && st.markerKinds.every((k) => /^event/.test(k))), first6.map(kinds).join(' | '));
  check('K2 2008 entries 0 and 4 keep Camp IV as the place; entries 1, 2 and 3 have no place; entry 5 is a span that cannot be drawn',
    kinds(first6[0]) === '1/event' && kinds(first6[4]) === '5/event' && [1, 2, 3].every((i) => first6[i].place === 'not-stated' && first6[i].domMarkers === 0)
    && first6[5].place === 'span' && first6[5].domMarkers === 0 && /A span, not one place\..*no part of it can be drawn/.test(first6[5].placeText) && /a span in 2 parts; none can be drawn/.test(first6[5].placeLine), first6.map((st) => st.place).join(','));
  e = await atEntry(17);
  check('K2 2008 entry 17 (stranded above the traverse): a relative place, so nothing is drawn; four teams placed in words, one not placed',
    e.place === 'relative' && e.domMarkers === 0 && e.inWordsTeams.join() === 'norit,korean,french,italian' && e.notPlacedTeams.join() === 'american' && /only relative to another place/.test(e.placeText), `${e.place} ${e.inWordsTeams}`);
  e = await atEntry(20);
  check('K2 2008 entry 20 (the fall seen from the foot of the Bottleneck): the fall is not drawn at the Bottleneck; the witness there is, as a part of his team',
    kinds(e) === 'A/team-part' && /away from the place of this entry, at The Bottleneck/.test(e.markerTitles[0]) && e.inWordsTeams.join() === 'french' && e.notPlacedTeams.join() === 'korean', `${kinds(e)} / ${e.markerTitles[0]}`);

  const k21 = index.cases.find((c) => c.id === 'k2-2021-winter');
  await chooseCase(page, k21);
  await settle(page, 500);
  e = await atEntry(44);
  check('K2 2021 entry 44 (helicopter search to about 7,000 m): the top of the sweep as one dashed part of a span, and the search parties not drawn',
    kinds(e) === '45a/event-option' && /^Part of the span of entry 45, a: Top of the helicopter search sweep/.test(e.markerTitles[0]) && e.onMap === 0 && e.notPlacedTeams.join() === 'search', `${kinds(e)} / ${e.markerTitles[0]}`);
  e = await atEntry(36);
  check('K2 2021 entry 36: three versions at the Bottleneck share one dashed marker, and the list says which',
    kinds(e) === '37\u00d73/event-option E/team F/team-part' && /37\u00d73 for 37a, 37b, 37c/.test(e.placeText) && e.dispute === 'Disputed: time, place and event', `${kinds(e)} / ${e.dispute}`);

  const man = index.cases.find((c) => c.id === 'manaslu-2012-september');
  await chooseCase(page, man);
  await settle(page, 500);
  e = await atEntry(20);
  check('Manaslu entry 20 (the avalanche at Camp 3): one stated place, tagged "Disputed: time" with the four times, and the all-teams label never drawn',
    kinds(e) === '21/event' && e.place === 'stated' && e.dispute === 'Disputed: time' && /4:00, 4:30, 4:45 or 5 am/.test(e.disputeNote) && e.notPlacedTeams.join() === 'all', `${kinds(e)} / ${e.dispute}`);
  await tab(page, 'disputed');
  const marked = await page.evaluate(() => [...document.querySelectorAll('#rp-panel .rp-jumps li')].map((li) => li.textContent));
  const manData = await (await fetch(`${BASE}summit8000/data/cases/${man.file}`)).json();
  check('the Disputed panel lists every entry the case marks disputed, each with what is disputed',
    marked.length === manData.timeline.filter((x) => x.disputeAbout.length).length && marked.every((t) => /^Disputed: (time|place|event|outcome)/.test(t)), `${marked.length}`);
  await chooseCase(page, c96);
  await settle(page, 400);

  // ----- the panel tabs by keyboard -----
  await page.focus('#rp-tab-disputed');
  const keySeq = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'End', 'ArrowRight', 'ArrowLeft', 'Home']) {
    await page.keyboard.press(key);
    keySeq.push(await page.evaluate(() => `${document.activeElement.id}:${document.activeElement.getAttribute('aria-selected')}:${document.getElementById('rp-panel').dataset.tab}`));
  }
  check('arrow keys, Home and End move focus and selection along the panel tabs',
    keySeq.join(' ') === 'rp-tab-factors:true:factors rp-tab-lessons:true:lessons rp-tab-limits:true:limits rp-tab-decisions:true:decisions rp-tab-limits:true:limits rp-tab-decisions:true:decisions', keySeq.join(' '));
  const reach = [];
  for (const id of TAB_IDS) {
    await page.focus('#rp-tab-decisions');
    await page.keyboard.press('Home');
    for (let i = 0; i < 9 && await page.evaluate(() => document.getElementById('rp-panel').dataset.tab) !== id; i++) await page.keyboard.press('ArrowRight');
    reach.push(await page.evaluate(() => document.getElementById('rp-panel').dataset.tab));
  }
  check('every panel can be opened with the keyboard alone', reach.join(' ') === TAB_IDS.join(' '), reach.join(' '));

  // ----- keyboard order: the playback controls come before the timeline, and a link skips the timeline -----
  await page.focus('#rp-case');
  const stops = [];
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => { const e = document.activeElement; return e.classList.contains('rp-ctl__play') ? 'play' : e.closest('.rp__timeline') ? (e.classList.contains('rp-skip') ? 'skip' : 'timeline') : e.closest('.rp__stage') ? 'stage' : 'other'; }));
  }
  check('from the case picker, Tab reaches Play before any timeline entry', stops.includes('play') && (stops.indexOf('timeline') === -1 || stops.indexOf('play') < stops.indexOf('timeline')), stops.join(' '));
  await page.focus('.rp-skip');
  await page.keyboard.press('Enter');
  check('the skip link moves focus past the timeline to the panel tabs', await page.evaluate(() => document.activeElement.getAttribute('role') === 'tab' && document.activeElement.getAttribute('aria-selected') === 'true'));
  const cols = await page.evaluate(() => ['.rp__timeline', '.rp__stage', '.rp__panels'].map((q) => Math.round(document.querySelector(q).getBoundingClientRect().left)));
  check('at desktop width the timeline is still left of the map and the panels right of it', cols[0] < cols[1] && cols[1] < cols[2], cols.join(','));
  await tab(page, 'disputed');

  // ----- a case on another peak keeps the chosen case after the shell remounts the view -----
  const k2 = index.cases.find((c) => c.id === 'k2-2008-august');
  await chooseCase(page, k2);
  check('choosing a case on another peak switches the peak and keeps the case selected', await page.inputValue('#rp-case') === k2.id && await page.inputValue('#peak-select') === 'k2');

  // ----- what if -----
  await chooseCase(page, c96);
  await tab(page, 'whatif');
  check('what-if: the fields the case does not state are listed', await page.locator('.rp-wi__left li').count() >= 5 && await page.locator('.rp-wi__left li[data-field="summitPush.turnaroundTimeLocal"]').count() === 1);
  check('what-if: values the case states are filled and marked', await page.inputValue('#rp-wi-start') === '23:30' && await page.inputValue('#rp-wi-from') === 'c4');
  const missing0 = Number(await page.locator('.rp-wi__status').getAttribute('data-missing'));
  await page.click('#rp-wi-run');
  check('what-if: refuses to run while fields are unfilled', missing0 >= 5 && await page.locator('.rp-wi__refused').count() === 1 && /Not run/.test(await page.locator('.rp-wi__refused').innerText()) && await page.locator('#rp-wi-heading').count() === 0, `${missing0} missing`);
  check('what-if: a start time the case marks disputed is said to be one version, in the field hint',
    /23:30 is one of the versions in the case: the departure entry is marked disputed/.test(await page.locator('.field:has(#rp-wi-start)').innerText()));
  await fillWhatIf(page);
  check('what-if: nothing is missing once the fields are filled', await page.locator('.rp-wi__status').getAttribute('data-missing') === '0');
  await page.click('#rp-wi-run');
  await page.waitForSelector('#rp-wi-heading');
  const kept = await page.locator('.rp-wi__out').innerText();
  check('what-if: a run on the disputed start says so in the "Push starts" row and in the input list',
    /From the input\. 23:30 is one of the versions in the case/.test(kept) && /Taken from the case, with its doubt: Start time 23:30 is kept/.test(kept));
  check('what-if: hours above 8,000 m carry the placeholder note beside the figure', /Hours above 8,000 m[\s\S]{0,160}placeholder share of waking hours for \d+ legs? with no sourced duration/.test(kept));
  await page.fill('#rp-wi-start', '22:00');
  await page.click('#rp-wi-run');
  await page.waitForSelector('#rp-wi-heading');
  const out = await page.evaluate(() => ({
    heading: document.getElementById('rp-wi-heading').textContent,
    claim: document.querySelector('.rp-wi__claim').textContent,
    ranges: [...document.querySelectorAll('.rp-wi__out [data-range] .rp-rows__v')].map((e) => e.textContent),
    cols: [...document.querySelectorAll('.rp-wi__col')].map((c) => c.getAttribute('aria-label')),
    text: document.querySelector('.rp-wi__out').innerText,
  }));
  check('what-if: output heading is "Simulator output for a different input"', out.heading === WHAT_IF_HEADING, out.heading);
  check('what-if: the not-a-claim statement is shown with the output', /not a claim about what would have happened/i.test(out.claim));
  check('what-if: the output is ranges', out.ranges.length >= 3 && out.ranges.every((t) => /^range .*\d/.test(t)), out.ranges.slice(0, 3).join(' | '));
  const side = await page.evaluate(() => { const [a, b] = [...document.querySelectorAll('.rp-wi__col')].map((c) => c.getBoundingClientRect()); return a.right <= b.left + 1 && Math.abs(a.top - b.top) < 2; });
  check('what-if: the recorded account sits beside the simulator output', out.cols.join('|') === 'Recorded in the case|Simulator output' && side);
  check('what-if: the changed input and the user-filled input are named', /Changed from the case: Start time 22:00 in place of 23:30/.test(out.text) && /Filled in by you, not from the case/.test(out.text) && /Adjusted by the tool/.test(out.text));
  check('what-if: a figure with no source is written out, not shown as zero', /no sourced value/.test(out.text));
  await page.click('#rp-wi-o2-bottles');
  check('what-if: choosing bottles asks for the bottle figures before running', Number(await page.locator('.rp-wi__status').getAttribute('data-missing')) === 1 && await page.locator('#rp-wi-heading').count() === 0);
  await page.fill('#rp-wi-o2n', '3');
  await page.fill('#rp-wi-o2l', '1200');
  await page.fill('#rp-wi-o2c', '2');
  await page.fill('#rp-wi-o2s', '0.5');
  await page.selectOption('#rp-wi-o2w', 'c3');
  await page.click('#rp-wi-run');
  await page.waitForSelector('#rp-wi-heading');
  check('what-if: a run with oxygen shows oxygen figures', /Oxygen at the start of the push/.test(await page.locator('.rp-wi__out').innerText()));
  await page.selectOption('#rp-wi-from', 'c3');
  await page.click('#rp-wi-run');
  check('what-if: an input the simulator does not accept is reported, not run', await page.locator('.rp-wi__problems').count() === 1 && await page.locator('#rp-wi-heading').count() === 0);
  await page.selectOption('#rp-wi-from', 'c4');
  await page.click('#rp-wi-run');
  await page.waitForSelector('#rp-wi-heading');
  const hits2 = wordingHits(await toolText(page));
  check('what-if: no verdict or blame wording with the output shown', hits2.length === 0, hits2.slice(0, 3).join(' || '));
  const stray2 = await strayValues(page);
  check('what-if: no stray values written out', stray2.length === 0, stray2.slice(0, 3).join(' | '));
  await page.evaluate(() => { const p = document.getElementById('rp-panel'); p.scrollTop += document.getElementById('rp-wi-heading').getBoundingClientRect().top - p.getBoundingClientRect().top - 12; });
  await shot(page, 'replay-desktop-whatif.png');
  await tab(page, 'disputed');
  await shot(page, 'replay-desktop-disputed.png');
  // A team whose summit entry the case marks disputed is offered with that, and what about, said in the picker.
  await chooseCase(page, index.cases.find((c) => c.id === 'k2-2022-july-22'));
  await tab(page, 'whatif');
  const picker = await page.evaluate(() => [...document.querySelectorAll('#rp-wi-team option')].map((o) => o.textContent));
  check('what-if: the team picker says where the summit entry is disputed, and about what', picker.some((t) => /Imagine Nepal.*summit entry is disputed in the case \(outcome\)/.test(t)), picker.filter((t) => /disputed/.test(t)).slice(0, 2).join(' | '));
  check('what-if: a party whose summit is one of several versions, with no waypoint of its own, is not offered a summit day', !picker.some((t) => /Independent three-person party/.test(t))
    && /Independent three-person party[^:]*: the case has no entry placing this team on the summit/.test(await page.evaluate(() => { const d = document.querySelector('#rp-panel details.limits'); d.open = true; return d.innerText; })));
  await page.selectOption('#rp-wi-team', 'imagine');
  check('what-if: choosing that team shows the note beside the picker', /Note for this team: summit entry is disputed in the case \(outcome\)\. The day read here is one version/.test(await page.locator('#rp-wi-doubt').innerText()));
  const e30 = await atEntry(30);
  check('K2 2022 entry 30 (a summit that is one of several versions): drawn as dashed parts only, the party placed in words and not drawn, and tagged with what is disputed',
    e30.place === 'span' && e30.markerKinds.length > 0 && e30.markerKinds.every((k) => k === 'event-option') && e30.inWordsTeams.join() === 'indep3' && e30.dispute === 'Disputed: time, place and event', `${e30.place} ${e30.markerKinds} ${e30.dispute}`);

  // ----- names: on by default, off hides every name and reads no names file -----
  await chooseCase(page, c96);
  await tab(page, 'people');
  await page.fill('.rp-ctl__slider', '54');
  await settle(page, 900);
  const onState = await page.evaluate(() => ({
    nodes: document.querySelectorAll('[data-name]').length, urls: document.querySelectorAll('.rp-src__url').length,
    e3: document.querySelector('.rp-entry[data-entry="3"] .rp-entry__event').textContent, sw: document.getElementById('rp-names').getAttribute('aria-checked'),
    summary: document.querySelector('.rp__summary').textContent,
    beside: [...document.querySelectorAll('.rp-entry .rp-beside')].map((p) => p.textContent).slice(0, 1).join(''),
  }));
  check('names on: a name stands beside its role phrase, as in "The Mountain Madness expedition leader (Scott Fischer)"',
    onState.sw === 'true' && onState.nodes > 100 && onState.e3.includes('The Mountain Madness expedition leader (Scott Fischer)') && onState.summary.includes('both expedition leaders (Rob Hall, Scott Fischer)'), onState.e3.slice(0, 90));
  check('names on: a phrase that occurs more than once in a text gets its name beside the text, not inside it',
    /Named by the sources for this text: .+ The wording occurs more than once here, so the name is not placed in the text\./.test(onState.beside), onState.beside.slice(0, 120));
  check('names on: source addresses are printed under their links', onState.urls > 100);
  await caseShot(page, 'replay-desktop-names-on.png');

  const visibleText = () => page.evaluate(() => {
    for (const d of document.querySelectorAll('.rp details')) if (!d.closest('.tv')) d.open = true;
    const attrs = [...document.querySelectorAll('.rp [aria-label], .rp [title]')].flatMap((el) => [el.getAttribute('aria-label'), el.getAttribute('title')].filter(Boolean));
    const options = [...document.querySelectorAll('.rp option')].map((o) => o.textContent);
    return [document.querySelector('.rp').innerText, document.querySelector('.rp').textContent, ...attrs, ...options].join('\n');
  });
  const offProblems = [];
  const seenBefore = requested.length;
  await page.click('#rp-names');
  await page.waitForFunction(() => document.getElementById('rp-names')?.getAttribute('aria-checked') === 'false' && document.querySelectorAll('.rp-entry').length > 0);
  const keptOff = await page.evaluate(() => ({ step: document.querySelector('.rp-entry.is-current')?.dataset.step, tab: document.getElementById('rp-panel').dataset.tab, stored: window.__summit.store.get().replay }));
  check('names off: the switch says Off, the entry and the panel are kept, and the choice is in the view state',
    keptOff.step === '53' && keptOff.tab === 'people' && keptOff.stored.showNames === false && /Off/.test(await page.locator('#rp-names').innerText()), JSON.stringify(keptOff));
  check('names off: the People panel says names are hidden and lists no one', /Names are hidden/.test(await page.locator('#rp-panel').innerText()) && await page.locator('#rp-panel [data-person]').count() === 0);
  await settle(page, 900);
  await caseShot(page, 'replay-desktop-names-off.png');
  // Every case with names off, every panel (the what-if too): no name in any text, title, label or link target
  // anywhere in the document; no names file read; no address printed or linked.
  // Single words of a name are searched as well as whole names. Left out: "Sherpa", a word of the case texts, and
  // "Makalu", a peak in the app's own peak list (it is also one climber's adopted name).
  const NOT_A_NAME = new Set(['Sherpa', 'Makalu']);
  // Words are taken from the names of the case on screen: a word of a name in another case can be an ordinary
  // word or a company here ("Madison Mountaineering" is a team label of K2 2022).
  const tokensOf = (id) => [...new Set(names[id].people.flatMap((p) => [p.name, ...p.nameVariants]).flatMap((nm) => nm.split(/[\s()"\u201c\u201d,.]+/)).filter((t) => t.length >= 3 && !NOT_A_NAME.has(t)))];
  let tokens = [];
  const slugs = [...new Set(allNames.filter((nm) => /\s/.test(nm.trim())).map((nm) => nm.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')))];
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const scan = async (label) => {
    let text = await visibleText();
    const html = await page.evaluate(() => document.documentElement.outerHTML);
    const leaked = allNames.filter((nm) => text.includes(nm) || html.includes(nm));
    if (leaked.length) offProblems.push(`${label}: ${leaked.slice(0, 3).join(', ')}`);
    const slugHit = slugs.filter((sl) => html.toLowerCase().includes(sl));
    if (slugHit.length) offProblems.push(`${label}: the document carries a name in an address (${slugHit.slice(0, 2).join(', ')})`);
    const tokenHit = tokens.filter((t) => new RegExp(`(?<![A-Za-z])${esc(t)}(?![A-Za-z])`).test(html));
    if (tokenHit.length) offProblems.push(`${label}: a word of a name is in the document (${tokenHit.slice(0, 4).join(', ')})`);
    text = '';
  };
  let sitesSeen = 0;
  for (const entry of index.cases) {
    await chooseCase(page, entry);
    await settle(page, 300);
    tokens = tokensOf(entry.id);
    for (const tid of TAB_IDS) { await tab(page, tid); await scan(`${entry.id} ${tid}`); }
    for (const n of [3, Math.ceil(names[entry.id].timelineRefs.length / 2)]) { await page.fill('.rp-ctl__slider', String(n)); await scan(`${entry.id} entry ${n}`); }
    const st = await page.evaluate(() => ({
      nodes: document.querySelectorAll('[data-name], .rp-name').length, urls: document.querySelectorAll('.rp-src__url').length,
      hrefs: [...document.querySelectorAll('.rp a[href^="http"]')].map((a) => a.getAttribute('href')),
      sites: [...document.querySelectorAll('.rp-src [data-source-site]')].map((e) => e.textContent),
    }));
    sitesSeen += st.sites.length;
    if (st.nodes) offProblems.push(`${entry.id}: ${st.nodes} name nodes`);
    if (st.urls) offProblems.push(`${entry.id}: ${st.urls} printed addresses`);
    if (st.hrefs.length) offProblems.push(`${entry.id}: ${st.hrefs.length} link targets to sources (${st.hrefs[0]})`);
    if (!st.sites.length || st.sites.some((t) => !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(t))) offProblems.push(`${entry.id}: a source is not shown by its site name`);
    await setDetails(page, false);
  }
  check('names off, all six cases and every panel: no person name, no word of one and no address with one anywhere in the document; each source is its site name, unlinked', offProblems.length === 0 && sitesSeen > 500, offProblems.slice(0, 4).join(' | '));
  check('the name search itself finds a name in an address and a single first name', tokensOf('k2-2021-winter').includes('Mingma') && tokensOf('k2-2022-july-22').includes('Ali') && slugs.some((sl) => sl.startsWith('sajid')) && new RegExp(`(?<![A-Za-z])${esc('Ali')}(?![A-Za-z])`).test('gave Ali water'));
  await chooseCase(page, k21);
  const k21Off = await page.evaluate(() => ({ html: /mingma|sadpara|mingote|skatov/i.test(document.documentElement.outerHTML), note: document.getElementById('rp-names-note').textContent }));
  check('names off: the K2 2021 sources whose addresses carry a name leave no trace of it, and the note beside the switch says why sources are not linked',
    !k21Off.html && /address can contain a person\u2019s name, so addresses are neither printed nor linked while names are hidden/.test(k21Off.note), k21Off.note.slice(-140));
  await chooseCase(page, index.cases.find((c) => c.id === 'k2-2022-july-22'));
  const q15 = await page.evaluate(() => { const li = document.querySelector('.rp-entry[data-entry="14"]'); for (const d of li.querySelectorAll('details')) d.open = true; return li.innerText; });
  check('names off: K2 2022 entry 15 no longer prints the first name of the client in a source quote', /gave \[the client\] water/.test(q15) && !/\bAli\b/.test(q15));
  // The choice survives a reload: names stay hidden and the names file is still not read.
  await page.reload();
  await page.evaluate(() => window.__summit.ready);
  await page.waitForFunction(() => document.querySelectorAll('.rp-entry').length > 0 && document.getElementById('rp-names'));
  const afterReload = await page.evaluate(() => ({ sw: document.getElementById('rp-names').getAttribute('aria-checked'), nodes: document.querySelectorAll('[data-name], .rp-name').length, stored: window.localStorage.getItem('summit8000.replay.showNames') }));
  check('names off survives a page reload: the switch still says Off, no name is shown and the choice is stored', afterReload.sw === 'false' && afterReload.nodes === 0 && afterReload.stored === '0', JSON.stringify(afterReload));
  await page.waitForSelector('#rp-case');
  const namesRead = requested.slice(seenBefore).filter((u) => /\/cases\/names\//.test(u));
  check('names off: no names file is requested, even for a case chosen afterwards', namesRead.length === 0, namesRead.join(' '));
  // By keyboard: the switch keeps focus through the rebuild, so its new state is what is read next.
  await page.focus('#rp-names');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('rp-names')?.getAttribute('aria-checked') === 'true' && document.querySelectorAll('[data-name]').length > 0);
  check('names back on: the names return and the names file is read again only then', await page.evaluate(() => window.__summit.store.get().replay.showNames === true));
  check('toggling "Show names" by keyboard leaves focus on the switch, not on the page body',
    await page.evaluate(() => document.activeElement?.id === 'rp-names' && document.activeElement.getAttribute('aria-checked') === 'true'), await page.evaluate(() => document.activeElement?.tagName));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('rp-names')?.getAttribute('aria-checked') === 'false' && document.querySelectorAll('.rp-entry').length > 0);
  check('and the same when names are switched off by keyboard', await page.evaluate(() => document.activeElement?.id === 'rp-names'));
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.getElementById('rp-names')?.getAttribute('aria-checked') === 'true' && document.querySelectorAll('[data-name]').length > 0);
  // Next on the second-to-last entry switches itself off; focus goes to Previous, not to the page body.
  const lastN = await page.evaluate(() => document.querySelectorAll('.rp-entry').length);
  await page.fill('.rp-ctl__slider', String(lastN - 1));
  await page.focus('button[aria-label="Next entry"]');
  await page.keyboard.press('Enter');
  check('Next on the second-to-last entry: the button switches off and focus moves to Previous', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Previous entry' && document.querySelector('button[aria-label="Next entry"]').disabled));
  await page.fill('.rp-ctl__slider', '2');
  await page.focus('button[aria-label="Previous entry"]');
  await page.keyboard.press('Enter');
  check('Previous on the second entry: focus moves to Next', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Next entry'));
  await chooseCase(page, c96);
  await tab(page, 'disputed');
  check('no console errors or page errors on desktop', errors.length === 0, errors.slice(0, 4).join(' | '));
  await page.context().close();

  // ================= phone: two sizes =================
  for (const [W, H] of [[390, 844], [360, 740]]) {
  const ph = await open(browser, { width: W, height: H });
  await boot(ph.page, 'replay');
  await ph.page.waitForSelector('#rp-case');
  for (const entry of [c96, index.cases.find((c) => c.id === 'manaslu-2012-september')]) {
    await chooseCase(ph.page, entry);
    await settle(ph.page, 500);
    await ph.page.click('button[aria-label="Next entry"]');
    let o = await overflow(ph.page);
    check(`${entry.id} at ${W} px: no sideways scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
    for (const tid of ['decisions', 'disputed', 'factors', 'lessons', 'notknown', 'weather', 'people', 'limits', 'whatif']) {
      await tab(ph.page, tid);
      await ph.page.evaluate(() => { for (const d of document.querySelectorAll('#rp-panel details')) d.open = true; });
      o = await overflow(ph.page);
      check(`${entry.id} at ${W} px, ${tid} panel: no sideways scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
    }
  }
  await chooseCase(ph.page, c96);
  await settle(ph.page, 700);
  // Choosing an entry leaves the page where it is: the entry stays in view under the pinned map,
  // the map shows its place, and going back to reading needs no scrolling.
  const tops = () => ph.page.evaluate(() => {
    const vh = window.innerHeight;
    const pin = document.querySelector('.rp__pin').getBoundingClientRect();
    const map = document.querySelector('.rp__map').getBoundingClientRect();
    const cur = document.querySelector('.rp-entry.is-current');
    const r = cur.getBoundingClientRect();
    const head = cur.querySelector('.rp-entry__head').getBoundingClientRect();
    return { vh, pinTop: Math.round(pin.top), pinBottom: Math.round(pin.bottom), mapH: Math.round(map.height), entryTop: Math.round(r.top), headTop: Math.round(head.top), headBottom: Math.round(head.bottom), step: Number(cur.dataset.step),
      scroll: Math.round(window.scrollY + document.getElementById('view').scrollTop), markers: document.querySelector('.rp__map').dataset.markers, cap: document.querySelector('.rp-pin__cap').textContent,
      capVisible: (() => { const c = document.querySelector('.rp-pin__cap').getBoundingClientRect(); return c.height > 10 && c.top >= 0 && c.bottom <= vh; })() };
  });
  for (const N of [20, 51, 75]) {
    const head = ph.page.locator(`.rp-entry[data-step="${N}"] .rp-entry__head`);
    // Put the entry where a reader would have it: in the open part of the screen, below the pinned map.
    await head.evaluate((el) => { window.scrollBy(0, el.getBoundingClientRect().top - 430); });
    await settle(ph.page, 250);
    const before = await head.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    await head.click();
    await settle(ph.page, 500);
    const t = await tops();
    check(`at ${W} x ${H}, after choosing entry ${N + 1} the entry is still in view, below the pinned map`,
      t.step === N && t.headTop >= t.pinBottom - 1 && t.headBottom <= t.vh, JSON.stringify(t));
    check(`at ${W} x ${H}, entry ${N + 1}: the map is pinned at the top of the screen and shows the place of that entry`,
      t.pinTop === 0 && t.mapH >= 150 && t.pinBottom < t.vh * 0.5 && new RegExp(`replay:entry-${N}(=|-)`).test(t.markers) && t.capVisible && new RegExp(`^Entry ${N + 1}: `).test(t.cap), `${t.markers} / ${t.cap}`);
    check(`at ${W} x ${H}, entry ${N + 1}: the entry has not moved, so going back to reading needs no scrolling`, Math.abs(t.headTop - before) <= 2, `${before} -> ${t.headTop}`);
  }
  if (W === 390) {
    await shot(ph.page, 'replay-phone-pinned.png');
    if (CASE_SHOTS) await ph.page.screenshot({ path: path.join(CASE_SHOTS, 'replay-phone.png') });
  }
  // The next entry is one tap away, with the page still where it was.
  const y0 = (await tops()).headBottom;
  await ph.page.locator('.rp-entry[data-step="76"] .rp-entry__head').click();
  const next = await tops();
  check(`at ${W} x ${H}, the entry below can be chosen straight away and is in view too`, next.step === 76 && next.headTop >= y0 - 2 && next.headBottom <= next.vh && /^Entry 77: /.test(next.cap), JSON.stringify(next));
  const smallPhone = await smallControls(ph.page);
  check(`at ${W} px: every control is at least 44 px`, smallPhone.length === 0, smallPhone.slice(0, 5).join('; '));
  const lowPhone = await lowContrast(ph.page);
  check(`at ${W} px: text contrast is at least 4.5:1`, lowPhone.length === 0, lowPhone.slice(0, 5).join('; '));
  await openAll(ph.page);
  const smallPhoneOpen = await smallControls(ph.page);
  check(`at ${W} px: every control is at least 44 px with every list open`, smallPhoneOpen.length === 0, smallPhoneOpen.slice(0, 5).join('; '));
  const lowPhoneOpen = await lowContrast(ph.page);
  check(`at ${W} px: contrast holds with every list open`, lowPhoneOpen.length === 0, lowPhoneOpen.slice(0, 5).join('; '));
  let oo = await overflow(ph.page);
  check(`at ${W} px with every list open and names shown: no sideways scroll`, oo.scrollWidth <= oo.clientWidth + 1 && oo.wide.length === 0, `${oo.scrollWidth}/${oo.clientWidth} ${oo.wide.join(', ')}`);
  await setDetails(ph.page, false);
  await ph.page.click('#rp-names');
  await ph.page.waitForFunction(() => document.getElementById('rp-names')?.getAttribute('aria-checked') === 'false' && document.querySelectorAll('.rp-entry').length > 0);
  check(`at ${W} px the names switch works and is at least 44 px high`, await ph.page.evaluate(() => { const r = document.getElementById('rp-names').getBoundingClientRect(); return r.height >= 44 && document.querySelectorAll('[data-name]').length === 0; }));
  await ph.page.click('#rp-names');
  await ph.page.waitForFunction(() => document.getElementById('rp-names')?.getAttribute('aria-checked') === 'true' && document.querySelectorAll('[data-name]').length > 0);
  await settle(ph.page, 500);
  const seen = await ph.page.evaluate(() => {
    const now = document.querySelector('.rp-now');
    const ev = now.querySelector('.rp-now__event').getBoundingClientRect();
    const nb = now.getBoundingClientRect();
    const slider = document.querySelector('.rp-ctl__slider').getBoundingClientRect();
    const pos = document.querySelector('.rp__positions');
    const tl = document.querySelector('.rp__timeline-scroll');
    return { eventWhole: ev.bottom <= nb.bottom + 1 && now.scrollHeight <= now.clientHeight + 1, slider: Math.round(slider.height), posCut: pos.scrollHeight > pos.clientHeight + 1, tlCut: tl.scrollHeight > tl.clientHeight + 1 };
  });
  check(`at ${W} px the current entry\u2019s text is shown whole, not cut inside a box`, seen.eventWhole, JSON.stringify(seen));
  check(`at ${W} px the lists under the map and the timeline are not cut inside scroll boxes of their own`, !seen.posCut && !seen.tlCut, JSON.stringify(seen));
  check('the entry slider is at least 44 px high', seen.slider >= 44, String(seen.slider));
  await ph.page.fill('.rp-ctl__slider', '27');
  await ph.page.evaluate(() => { document.getElementById('view').scrollTo(0, 0); window.scrollTo(0, 0); });
  await settle(ph.page, 500);
  await shot(ph.page, `replay-phone${W === 390 ? '' : `-${W}`}.png`);
  await ph.page.locator('.rp__timeline').scrollIntoViewIfNeeded();
  await ph.page.evaluate(() => document.querySelector('.rp__timeline').scrollIntoView());
  await shot(ph.page, `replay-phone-timeline${W === 390 ? '' : `-${W}`}.png`);
  await tab(ph.page, 'whatif');
  await fillWhatIf(ph.page);
  await ph.page.click('#rp-wi-run');
  await ph.page.waitForSelector('#rp-wi-heading');
  const o2 = await overflow(ph.page);
  check(`what-if output at ${W} px: no sideways scroll`, o2.scrollWidth <= o2.clientWidth + 1 && o2.wide.length === 0, `${o2.scrollWidth}/${o2.clientWidth} ${o2.wide.join(', ')}`);
  await ph.page.evaluate(() => document.getElementById('rp-wi-heading').scrollIntoView());
  await shot(ph.page, `replay-phone-whatif${W === 390 ? '' : `-${W}`}.png`);

  // ----- the three parts of the page are many screens apart on a phone: links, steps and focus have to get there -----
  await setDetails(ph.page, false);
  await tab(ph.page, 'disputed');
  const geo = () => ph.page.evaluate(() => {
    const vh = window.innerHeight;
    const pin = document.querySelector('.rp__pin').getBoundingClientRect();
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
    const a = document.activeElement;
    return { vh, pinBottom: Math.round(pin.bottom), scrollY: Math.round(window.scrollY + document.getElementById('view').scrollTop),
      cur: rect(document.querySelector('.rp-entry.is-current')), step: Number(document.querySelector('.rp-entry.is-current').dataset.step),
      target: rect(document.querySelector('.rp-disputed > li.is-target')), panels: rect(document.querySelector('.rp__panels')), ctl: rect(document.querySelector('.rp-ctl')),
      map: rect(document.querySelector('.rp__map')), tab: document.getElementById('rp-panel').dataset.tab,
      focus: a && a !== document.body ? { ...rect(a), what: `${a.tagName.toLowerCase()}.${String(a.className).split(' ').join('.')}` } : null };
  });
  const below = (g, r) => Boolean(r) && r.top >= g.pinBottom - 1 && r.top < g.vh - 40;
  // (1) A "Linked disputed point" link in a timeline entry.
  const dLink = ph.page.locator('.rp-entry [data-to-disputed]').first();
  await dLink.evaluate((el) => { window.scrollBy(0, el.getBoundingClientRect().top - window.innerHeight * 0.7); });
  await settle(ph.page, 200);
  const g0 = await geo();
  await dLink.click();
  await settle(ph.page, 400);
  let g = await geo();
  check(`at ${W} x ${H}, a "Linked disputed point" link brings that point into view below the pinned map, with focus on it`,
    g.tab === 'disputed' && below(g, g.target) && g.scrollY !== g0.scrollY && g.focus && below(g, g.focus), JSON.stringify({ before: g0.scrollY, after: g.scrollY, target: g.target, pinBottom: g.pinBottom, focus: g.focus }));
  // (2) An "Entry N" link in the Decisions panel.
  await tab(ph.page, 'decisions');
  const jLink = ph.page.locator('#rp-panel [data-jump]').nth(3);
  const wantStep = Number(await jLink.getAttribute('data-jump'));
  await jLink.scrollIntoViewIfNeeded();
  const g1 = await geo();
  await jLink.click();
  await settle(ph.page, 400);
  g = await geo();
  check(`at ${W} x ${H}, an "Entry N" link in the Decisions panel brings that entry into view below the pinned map`,
    g.step === wantStep && below(g, g.cur) && g.scrollY !== g1.scrollY, JSON.stringify({ before: g1.scrollY, after: g.scrollY, cur: g.cur, pinBottom: g.pinBottom }));
  // (3) The jump list of the Disputed panel, and "Last named in entry N" under the map.
  await ph.page.locator('.rp-pin__nav [data-go="panels"]').click();
  await tab(ph.page, 'disputed');
  const jl = ph.page.locator('#rp-panel .rp-jumps [data-jump]').first();
  const jlStep = Number(await jl.getAttribute('data-jump'));
  await jl.scrollIntoViewIfNeeded();
  await jl.click();
  await settle(ph.page, 400);
  g = await geo();
  check(`at ${W} x ${H}, the Disputed panel's list of disputed entries jumps to the entry`, g.step === jlStep && below(g, g.cur), JSON.stringify(g.cur));
  // (4) The bar pinned under the map: the two steps and the three parts of the page.
  await ph.page.locator('.rp-pin__nav [data-go="panels"]').click();
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, "Panels" in the pinned bar brings the case panels into view and puts focus on the open tab`,
    g.panels.top >= g.pinBottom - 1 && g.panels.top < g.vh - 60 && /rp-tab/.test(g.focus?.what ?? ''), JSON.stringify({ panels: g.panels, pinBottom: g.pinBottom, focus: g.focus }));
  await ph.page.locator('.rp-pin__nav [data-go="timeline"]').click();
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, "Timeline" in the pinned bar brings the current entry into view`, below(g, g.cur) && /rp-entry__head/.test(g.focus?.what ?? ''), JSON.stringify({ cur: g.cur, pinBottom: g.pinBottom }));
  const stepBefore = g.step;
  await ph.page.locator('.rp-pin__nav button[aria-label^="Next entry"]').click();
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, Next in the pinned bar, pressed in the timeline, steps on and keeps the new entry in view`, g.step === stepBefore + 1 && below(g, g.cur), JSON.stringify({ step: g.step, cur: g.cur }));
  await ph.page.locator('.rp-pin__nav button[aria-label^="Previous entry"]').click();
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, Previous in the pinned bar steps back and keeps that entry in view`, g.step === stepBefore && below(g, g.cur), JSON.stringify({ step: g.step, cur: g.cur }));
  await ph.page.locator('.rp-pin__nav [data-go="playback"]').click();
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, "Playback" in the pinned bar brings the playback controls into view with focus on Play`, g.ctl.top >= -1 && g.ctl.top < g.vh / 2 && /rp-ctl__play/.test(g.focus?.what ?? ''), JSON.stringify({ ctl: g.ctl, focus: g.focus }));
  // (5) The skip link at the top of the timeline, and the way back from the panels.
  await ph.page.locator('.rp__timeline .rp-skip').scrollIntoViewIfNeeded();
  await ph.page.locator('.rp__timeline .rp-skip').click();
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, "Skip the timeline" scrolls to the case panels`, g.panels.top >= g.pinBottom - 1 && g.panels.top < g.vh - 60, JSON.stringify(g.panels));
  await ph.page.locator('.rp__panels .rp-back').click();
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, "Back to the playback controls" at the panels scrolls back to them`, g.ctl.top >= -1 && g.ctl.top < g.vh / 2, JSON.stringify(g.ctl));
  // (6) Playback and stepping from the controls: the map stays where it is while the text of the entry changes under it.
  await ph.page.fill('.rp-ctl__slider', '20');
  await ph.page.locator('.rp-pin__nav [data-go="playback"]').click();
  await settle(ph.page, 300);
  const mapTops = [(await geo()).map.top];
  for (let i = 0; i < 4; i++) { await ph.page.click('.rp-ctl button[aria-label="Next entry"]'); await settle(ph.page, 150); mapTops.push((await geo()).map.top); }
  check(`at ${W} x ${H}, stepping from the playback controls does not move the map up or down`, Math.max(...mapTops) - Math.min(...mapTops) <= 1, mapTops.join(','));
  await ph.page.selectOption('#rp-speed', '4');
  const yPlay = (await geo()).scrollY;
  await ph.page.click('.rp-ctl__play');
  const playStart = (await geo()).step;
  await ph.page.waitForFunction((s0) => Number(document.querySelector('.rp-entry.is-current')?.dataset.step) >= s0 + 2, playStart, { timeout: 8000 });
  await ph.page.click('.rp-ctl__play');
  g = await geo();
  check(`at ${W} x ${H}, playback from the controls advances and pauses with the controls and the map still on screen`,
    g.step >= playStart + 2 && Math.abs(g.scrollY - yPlay) <= 1 && Math.abs(g.map.top - mapTops[0]) <= 1 && await ph.page.locator('.rp-ctl__play').innerText() === 'Play', JSON.stringify({ step: g.step, scrollY: g.scrollY, map: g.map }));
  // Playback started while reading the timeline follows the entries there.
  await ph.page.locator('.rp-pin__nav [data-go="timeline"]').click();
  await settle(ph.page, 300);
  const follow0 = (await geo()).step;
  await ph.page.evaluate(() => document.querySelector('.rp-ctl__play').click());
  await ph.page.waitForFunction((s0) => Number(document.querySelector('.rp-entry.is-current')?.dataset.step) >= s0 + 2, follow0, { timeout: 8000 });
  await ph.page.evaluate(() => document.querySelector('.rp-ctl__play').click());
  await settle(ph.page, 300);
  g = await geo();
  check(`at ${W} x ${H}, playback running while the reader is in the timeline keeps the current entry in view`, g.step >= follow0 + 2 && below(g, g.cur), JSON.stringify({ step: g.step, cur: g.cur, pinBottom: g.pinBottom }));
  // (7) Keyboard: tabbing backwards through the timeline never leaves focus under the pinned map.
  await ph.page.fill('.rp-ctl__slider', '62');
  await ph.page.locator('.rp-pin__nav [data-go="timeline"]').click();
  await settle(ph.page, 300);
  const hidden = [];
  for (let i = 0; i < 25; i++) {
    await ph.page.keyboard.press('Shift+Tab');
    const f = await geo();
    if (!f.focus || f.focus.top < f.pinBottom - 1 || f.focus.bottom > f.vh + 1) hidden.push(`${f.focus?.what} ${f.focus?.top}-${f.focus?.bottom} (pin ${f.pinBottom})`);
  }
  check(`at ${W} x ${H}, Shift+Tab through the timeline: no focused control is under the pinned map (25 stops)`, hidden.length === 0, hidden.slice(0, 4).join(' | '));
  const hiddenFwd = [];
  for (let i = 0; i < 25; i++) {
    await ph.page.keyboard.press('Tab');
    const f = await geo();
    if (!f.focus || f.focus.top < f.pinBottom - 1 || f.focus.bottom > f.vh + 1) hiddenFwd.push(`${f.focus?.what} ${f.focus?.top}-${f.focus?.bottom}`);
  }
  check(`at ${W} x ${H}, and none going forwards with Tab (25 stops)`, hiddenFwd.length === 0, hiddenFwd.slice(0, 4).join(' | '));
  // (8) The line in the pinned bar is never cut short, and the map's own notes leave the map to the route.
  const capProblems = [];
  let legendShare = 0, mapMin = 1e9;
  const total = await ph.page.evaluate(() => document.querySelectorAll('.rp-entry').length);
  for (let n = 1; n <= total; n++) {
    await ph.page.fill('.rp-ctl__slider', String(n));
    const c = await ph.page.evaluate(() => {
      const cap = document.querySelector('.rp-pin__cap');
      const cs = getComputedStyle(cap);
      const pin = document.querySelector('.rp__pin').getBoundingClientRect();
      const bar = document.querySelector('.rp-pin__bar').getBoundingClientRect();
      const map = document.querySelector('.rp__map').getBoundingClientRect();
      const legend = document.querySelector('.rp__map .tv__caption')?.getBoundingClientRect();
      return { text: cap.textContent, clipped: cap.scrollWidth > cap.clientWidth + 1 || cap.scrollHeight > cap.clientHeight + 1 || cs.textOverflow === 'ellipsis' || cs.whiteSpace === 'nowrap',
        inside: bar.bottom <= pin.bottom + 1 && bar.top >= map.bottom - 1, mapH: map.height, legend: legend ? legend.height / map.height : 0 };
    });
    if (c.clipped || !c.inside || !new RegExp(`^Entry ${n}: `).test(c.text)) capProblems.push(`${n}: ${c.text}`);
    legendShare = Math.max(legendShare, c.legend);
    mapMin = Math.min(mapMin, c.mapH);
  }
  check(`at ${W} x ${H}, the line under the pinned map is shown whole for every one of the ${total} entries`, capProblems.length === 0, capProblems.slice(0, 3).join(' | '));
  check(`at ${W} x ${H}, the map keeps at least 150 px of height and its closed notes take no more than a quarter of it`, mapMin >= 150 && legendShare <= 0.25, `map ${Math.round(mapMin)} px, notes ${(legendShare * 100).toFixed(0)}%`);
  const legendOpen = await ph.page.evaluate(() => { const d = document.querySelector('.rp__map .tv__caption'); if (!d) return null; d.open = true; const t = d.querySelector('.tv__caption-text'); const cut = [...t.children].some((c) => c.scrollWidth > c.clientWidth + 1); const txt = d.innerText; d.open = false; return { cut, txt }; });
  check(`at ${W} x ${H}, the map's notes open to their full text, still saying the route line is schematic`, legendOpen && !legendOpen.cut && /True vertical scale/.test(legendOpen.txt) && /unverified/.test(legendOpen.txt), legendOpen?.txt.slice(0, 80));
  if (W === 360) { await ph.page.locator('.rp-pin__nav [data-go="timeline"]').click(); await settle(ph.page, 400); await shot(ph.page, 'replay-phone-360-pinned.png'); }
  check(`no console errors or page errors at ${W} x ${H}`, ph.errors.length === 0, ph.errors.slice(0, 4).join(' | '));
  await ph.page.context().close();
  }
});
