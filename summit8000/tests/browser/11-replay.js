// Replay view: every case loads, stepping moves the highlighted entry and the map markers,
// every entry carries its sources, certainty is in words, the "what if" refuses to run until
// the unstated fields are filled, wording stays free of verdicts and blame, and the phone
// layout has no sideways scroll. Screenshots go to SHOTS as replay-*.png.
import { BASE, check, open, boot, settle, strayValues, shot, run } from './lib.js';
import { WORDING_BLOCKLIST, WHAT_IF_HEADING, NOT_STATED_HEADING } from '../../app/views/replay-logic.js';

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
  for (const n of root.querySelectorAll('[data-from-case], .tv')) n.remove();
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
  return {
    step: cur ? Number(cur.dataset.step) : null,
    currentCount: document.querySelectorAll('.rp-entry.is-current').length,
    signature: map?.dataset.markers ?? null,
    domMarkers: map ? [...map.querySelectorAll('.tv-mk')].filter((e) => getComputedStyle(e).display !== 'none').length : 0,
    fallback: Boolean(map?.querySelector('.tv--fallback')),
    named: document.querySelectorAll('.rp-named .rp-pos li:not(.rp-pos__empty)').length,
    notNamed: document.querySelectorAll('.rp-notstated .rp-pos li:not(.rp-pos__empty)').length,
    place: document.querySelector('.rp-place')?.dataset.place ?? null,
    placeText: document.querySelector('.rp-place')?.innerText ?? '',
    posText: document.querySelector('.rp__positions')?.innerText ?? '',
    markerKinds: map ? [...map.querySelectorAll('.tv-mk')].map((e) => e.className) : [],
    markerTitles: map ? [...map.querySelectorAll('.tv-mk')].map((e) => e.title) : [],
    teamsOnEntry: cur ? cur.querySelector('.rp-entry__meta [data-from-case]')?.textContent ?? '' : '',
    pos: document.querySelector('.rp-ctl__pos')?.textContent ?? '',
  };
});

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
  const { page, errors } = await open(browser, { width: 1440, height: 900 });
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
    check(`${id}: header has the summary, the outcome and the reconstruction statement`,
      head.summary === data.summary && /outcome/i.test(head.chips) && new RegExp(data.outcome, 'i').test(head.chips) && /reconstruction from published accounts/i.test(head.standing) && /never by name/i.test(head.standing), head.chips.replace(/\n/g, ' / '));

    const days = await page.evaluate(() => [...document.querySelectorAll('.rp-day')].map((d) => ({ date: d.querySelector('.rp-day__date').textContent, n: d.querySelectorAll('.rp-entry').length })));
    check(`${id}: entries are grouped by day`, days.length === new Set(data.timeline.map((e) => e.time.slice(0, 10))).size && days.every((d) => d.n > 0 && /\d{4}$/.test(d.date)), `${days.length} days`);

    const entries = await page.evaluate(() => [...document.querySelectorAll('.rp-entry')].map((e) => ({
      step: e.dataset.step, certainty: e.dataset.certainty,
      word: e.querySelector('.rp-entry__head .rp-cert')?.textContent ?? '',
      links: e.querySelectorAll('.rp-src a[href^="http"]').length, quotes: e.querySelectorAll('.rp-src .rp-quote').length,
      teams: e.querySelector('.rp-entry__meta')?.textContent ?? '', event: e.querySelector('.rp-entry__event')?.textContent ?? '',
    })));
    const noSource = entries.filter((e) => e.links < 1 || e.quotes < 1);
    check(`${id}: every entry has at least one source link with its quote`, noSource.length === 0, noSource.map((e) => e.step).join(','));
    const badWord = entries.filter((e) => !new RegExp(`time: ${e.certainty}`, 'i').test(e.word));
    check(`${id}: certainty is written in words on every entry`, badWord.length === 0 && entries.every((e) => /^(reported|approximate|disputed)$/.test(e.certainty)), badWord.map((e) => `${e.step}:${e.word}`).slice(0, 3).join(' '));
    const disputedN = data.timeline.filter((e) => e.timeCertainty === 'disputed').length;
    check(`${id}: entries with a disputed time say "disputed" (${disputedN})`, entries.filter((e) => /disputed/i.test(e.word)).length === disputedN);
    check(`${id}: every entry shows its teams and its event`, entries.every((e) => e.teams.length > 8 && e.event.length > 0));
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
    let stepsOk = true, listsOk = prev.named + prev.notNamed === data.teams.length, markersOk = true, eventOnly = true, noTeamPlaced = true, readingSaid = true;
    const order = [...data.timeline.keys()];
    const look = (s) => {
      if (s.named + s.notNamed !== data.teams.length) listsOk = false;
      if (!s.fallback && s.domMarkers !== (s.signature ? s.signature.split('|').length : 0)) markersOk = false;
      // One marker at most, an event marker numbered as the entry: never a team, never an estimate.
      if (s.domMarkers > 1 || s.markerKinds.some((c) => !/tv-mk--event/.test(c) || /tv-mk--(member|estimated)/.test(c))) eventOnly = false;
      if ((s.place === 'none') !== (s.signature === '')) markersOk = false;
      if (/\bStated:|Estimated position|est\.\s/i.test(s.posText)) noTeamPlaced = false;
      if (s.place === 'one-reading' && !(/One reading of the place/.test(s.placeText) && s.markerKinds.every((c) => /tv-mk--event-reading/.test(c)) && s.markerTitles.every((t) => /^One reading of the place of entry/.test(t)))) readingSaid = false;
      if (s.place === 'given' && !s.markerTitles.every((t) => /^Place of entry \d+: /.test(t))) readingSaid = false;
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
    check(`${id}: the marker drawn is the place listed, and none is drawn where the entry gives no place`, markersOk);
    check(`${id}: the only marker is the place of the entry (an event marker), never a team or an estimate`, eventOnly);
    check(`${id}: no team is written as "Stated" or "Estimated" at a place`, noTeamPlaced);
    check(`${id}: a place given as alternatives or on a disputed entry is marked "one reading" in the list and on the map`, readingSaid);
    check(`${id}: every team is listed as named in the entry or under "${NOT_STATED_HEADING}"`, listsOk && await page.locator('.rp-notstated summary').innerText().then((t) => t.toLowerCase().includes(NOT_STATED_HEADING.toLowerCase())));
    check(`${id}: the caveat that a named team was not necessarily at the place is beside the map`, /does not say that each named team was at that place, so no team is drawn/.test(await page.locator('#rp-place-note').innerText()) && await page.locator('#rp-place-note').isVisible());
    await page.click('button[aria-label="Previous entry"]');
    check(`${id}: Previous steps back`, (await state(page)).step === prev.step - 1);

    // Panels.
    await tab(page, 'disputed');
    const disp = await page.evaluate(() => [...document.querySelectorAll('[data-disputed]')].map((d) => ({ versions: d.querySelectorAll('.rp-versions > li').length, sourced: [...d.querySelectorAll('.rp-versions > li')].every((v) => v.querySelector('a[href^="http"]') && v.querySelector('.rp-quote')) })));
    check(`${id}: the Disputed panel lists each point with every version and its source`, disp.length === data.disputed.length && disp.every((d, i) => d.versions === data.disputed[i].versions.length && d.sourced), `${disp.length}/${data.disputed.length}`);
    for (const [tid, key, re] of [['factors', 'factorsCitedBySources', /what the cited sources say/i], ['lessons', 'lessonsCitedBySources', /what the cited sources say/i]]) {
      await tab(page, tid);
      const p = await page.evaluate(() => ({ text: document.getElementById('rp-panel').innerText, items: [...document.querySelectorAll('#rp-panel .rp-cited > li')].map((li) => Boolean(li.querySelector('a[href^="http"]'))) }));
      check(`${id}: the ${tid} panel says it is what the sources say and sources each item`, re.test(p.text) && /not the tool.s judgement/i.test(p.text) && p.items.length === data[key].length && p.items.every(Boolean), `${p.items.length}/${data[key].length}`);
    }
    await tab(page, 'notknown');
    check(`${id}: "What is not known" lists the case's notFound items`, await page.evaluate((nf) => { const lis = [...document.querySelectorAll('#rp-panel .rp-list')][0]?.querySelectorAll('li') ?? []; return nf.length === 0 || (lis.length === nf.length && [...lis].every((li, i) => li.textContent === nf[i])); }, data.notFound));
    for (const tid of ['decisions', 'weather', 'limits', 'whatif']) {
      await tab(page, tid);
      check(`${id}: the ${tid} panel has content`, (await page.locator('#rp-panel').innerText()).length > 80);
    }
    check(`${id}: the what-if panel carries the not-a-claim statement before any run`, /not a claim about what would have happened/i.test(await page.locator('#rp-panel').innerText()));
    const stray = await strayValues(page);
    check(`${id}: no stray values written out`, stray.length === 0, stray.slice(0, 3).join(' | '));
    const hits = wordingHits(await toolText(page));
    check(`${id}: no verdict or blame wording in the tool's own text`, hits.length === 0, hits.slice(0, 3).join(' || '));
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

  // ----- entries the review found drawn as team positions -----
  const at = async (n) => { await page.fill('.rp-ctl__slider', String(n)); return state(page); };
  const tally = await at(74);
  check('Everest 1996 entry 74 (base camp tally): one event marker at base camp, and no team said to be there',
    tally.domMarkers === 1 && /Place of entry 74: Everest Base Camp/.test(tally.markerTitles[0]) && /does not say each of them was here/.test(tally.markerTitles[0])
    && tally.named === 4 && !/Stated/.test(tally.posText), tally.markerTitles[0]);
  const call = await at(75);
  check('Everest 1996 entry 75: teams the entry does not name are not moved between other entries',
    call.domMarkers === 1 && call.named === 2 && call.notNamed === 4 && !/between .* and /i.test(call.posText) && /Not named in this entry\. Last named in/.test(call.posText), call.posText.slice(0, 160).replace(/\n/g, ' / '));
  let day = true;
  for (let n = 13; n <= 60; n += 3) { const s = await at(n); if (s.domMarkers > 1 || /Estimated|between Camp 4 .* and Everest Base Camp/i.test(s.posText)) day = false; }
  check('Everest 1996 entries 13 to 60: nothing is interpolated through the summit day', day);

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
  for (const id of ['decisions', 'disputed', 'factors', 'lessons', 'notknown', 'weather', 'whatif', 'limits']) {
    await page.focus('#rp-tab-decisions');
    await page.keyboard.press('Home');
    for (let i = 0; i < 8 && await page.evaluate(() => document.getElementById('rp-panel').dataset.tab) !== id; i++) await page.keyboard.press('ArrowRight');
    reach.push(await page.evaluate(() => document.getElementById('rp-panel').dataset.tab));
  }
  check('every panel can be opened with the keyboard alone', reach.join(' ') === 'decisions disputed factors lessons notknown weather whatif limits', reach.join(' '));

  // ----- keyboard order: the playback controls come before the timeline, and a link skips the timeline -----
  await page.focus('#rp-case');
  const stops = [];
  for (let i = 0; i < 12; i++) {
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
  // A team whose summit is itself one of two versions is offered with that said in the picker.
  await chooseCase(page, index.cases.find((c) => c.id === 'k2-2022-july-22'));
  await tab(page, 'whatif');
  const picker = await page.evaluate(() => [...document.querySelectorAll('#rp-wi-team option')].map((o) => o.textContent));
  check('what-if: the team picker says where the summit entry is disputed', picker.some((t) => /Independent three-person party.*summit entry is disputed in the case/.test(t)), picker.filter((t) => /disputed/.test(t)).join(' | '));
  await page.selectOption('#rp-wi-team', 'indep3');
  check('what-if: choosing that team shows the note beside the picker', /Note for this team: summit entry is disputed in the case\. The day read here is one version/.test(await page.locator('#rp-wi-doubt').innerText()));
  const e31 = await at(31);
  check('K2 2022 entry 31 (a summit that is one of two versions): drawn as one reading, with the party not placed on it',
    e31.place === 'one-reading' && /marks this entry as disputed/.test(e31.placeText) && !/Stated/.test(e31.posText), e31.placeText.slice(0, 140));
  await chooseCase(page, c96);
  await tab(page, 'disputed');
  check('no console errors or page errors on desktop', errors.length === 0, errors.slice(0, 4).join(' | '));
  await page.context().close();

  // ================= phone =================
  const ph = await open(browser, { width: 390, height: 844 });
  await boot(ph.page, 'replay');
  await ph.page.waitForSelector('#rp-case');
  for (const entry of [c96, index.cases.find((c) => c.id === 'manaslu-2012-september')]) {
    await chooseCase(ph.page, entry);
    await settle(ph.page, 500);
    await ph.page.click('button[aria-label="Next entry"]');
    let o = await overflow(ph.page);
    check(`${entry.id} at 390 px: no sideways scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
    for (const tid of ['decisions', 'disputed', 'factors', 'lessons', 'notknown', 'weather', 'limits', 'whatif']) {
      await tab(ph.page, tid);
      await ph.page.evaluate(() => { for (const d of document.querySelectorAll('#rp-panel details')) d.open = true; });
      o = await overflow(ph.page);
      check(`${entry.id} at 390 px, ${tid} panel: no sideways scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
    }
  }
  await chooseCase(ph.page, c96);
  await settle(ph.page, 700);
  // Choosing an entry in the timeline brings the map back, so the entry and its place are seen together.
  await ph.page.locator('.rp-entry[data-step="20"] .rp-entry__head').scrollIntoViewIfNeeded();
  await ph.page.click('.rp-entry[data-step="20"] .rp-entry__head');
  await settle(ph.page, 400);
  const seen = await ph.page.evaluate(() => {
    const vh = window.innerHeight;
    const map = document.querySelector('.rp__map').getBoundingClientRect();
    const now = document.querySelector('.rp-now');
    const ev = now.querySelector('.rp-now__event').getBoundingClientRect();
    const nb = now.getBoundingClientRect();
    const slider = document.querySelector('.rp-ctl__slider').getBoundingClientRect();
    const pos = document.querySelector('.rp__positions');
    return { mapTop: Math.round(map.top), mapVisible: map.top < vh && map.bottom > 0, eventWhole: ev.bottom <= nb.bottom + 1 && now.scrollHeight <= now.clientHeight + 1, slider: Math.round(slider.height), posCut: pos.scrollHeight > pos.clientHeight + 1, step: document.querySelector('.rp-entry.is-current').dataset.step };
  });
  check('at 390 px, choosing an entry in the timeline shows the map again', seen.step === '20' && seen.mapVisible && seen.mapTop >= 0, JSON.stringify(seen));
  check('at 390 px the current entry\u2019s text is shown whole, not cut inside a box', seen.eventWhole, JSON.stringify(seen));
  check('at 390 px the lists under the map are not cut inside a scroll box', !seen.posCut);
  check('the entry slider is at least 44 px high', seen.slider >= 44, String(seen.slider));
  await ph.page.fill('.rp-ctl__slider', '27');
  await ph.page.evaluate(() => { document.getElementById('view').scrollTo(0, 0); window.scrollTo(0, 0); });
  await settle(ph.page, 500);
  await shot(ph.page, 'replay-phone.png');
  await ph.page.locator('.rp__timeline').scrollIntoViewIfNeeded();
  await ph.page.evaluate(() => document.querySelector('.rp__timeline').scrollIntoView());
  await shot(ph.page, 'replay-phone-timeline.png');
  await tab(ph.page, 'whatif');
  await fillWhatIf(ph.page);
  await ph.page.click('#rp-wi-run');
  await ph.page.waitForSelector('#rp-wi-heading');
  const o2 = await overflow(ph.page);
  check('what-if output at 390 px: no sideways scroll', o2.scrollWidth <= o2.clientWidth + 1 && o2.wide.length === 0, `${o2.scrollWidth}/${o2.clientWidth} ${o2.wide.join(', ')}`);
  await ph.page.evaluate(() => document.getElementById('rp-wi-heading').scrollIntoView());
  await shot(ph.page, 'replay-phone-whatif.png');
  check('no console errors or page errors at phone width', ph.errors.length === 0, ph.errors.slice(0, 4).join(' | '));
  await ph.page.context().close();
});
