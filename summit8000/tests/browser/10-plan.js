// Plan view: the template on three routes, editing the itinerary, validation, simulation with
// ranges, an itinerary that breaks an ascent rule, the summit-day margin, wind over the push,
// oxygen, playback of planned positions on the terrain, comparing variants, save and load,
// browser storage, wording, layout at desktop and phone width, and the embedded layouts.
// Screenshots go to FINAL_SHOTS (or SHOTS) as plan-*.png.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APP, BASE, SHOTS, check, open, boot, mounted, selectRoute, settle, strayValues, run } from './lib.js';

const OUT = process.env.FINAL_SHOTS || SHOTS;
fs.mkdirSync(OUT, { recursive: true });
const shotTo = (page, name) => page.screenshot({ path: path.join(OUT, name) });

// A verdict word is allowed only inside a sentence that denies it (as in 06-wording-layout.js).
const VERDICT = [/\bsafe to\b/i, /\bsafe\b/i, /\bunsafe\b/i, /\brecommend(ed|s|ation)?\b/i, /\bgo\s*\/\s*no[- ]go\b/i, /\bno[- ]go\b/i, /\bgood to go\b/i, /\bgreen light\b/i];
const DENIAL = /\b(no|not|never|nor|cannot|without|neither)\b|n't\b/i;
function verdictHits(text) {
  const hits = [];
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const re of VERDICT) {
      if (re.test(sentence) && !DENIAL.test(sentence)) { hits.push(sentence.trim().slice(0, 140)); break; }
    }
  }
  return [...new Set(hits)];
}
// Every word of the page, the parts behind tabs and folds included.
const allText = (page) => page.evaluate(() => {
  for (const d of document.querySelectorAll('details')) d.open = true;
  const attrs = [...document.querySelectorAll('[aria-label],[title],[placeholder],[alt]')]
    .flatMap((e) => ['aria-label', 'title', 'placeholder', 'alt'].map((a) => e.getAttribute(a)).filter(Boolean));
  const svgText = [...document.querySelectorAll('svg text, svg title, svg desc')].map((t) => t.textContent);
  const options = [...document.querySelectorAll('option')].map((o) => o.textContent);
  const copy = document.getElementById('view').cloneNode(true);
  for (const n of copy.querySelectorAll('[hidden]')) n.hidden = false;
  copy.style.cssText = 'position:absolute;left:-9999px;top:0;width:900px';
  copy.removeAttribute('id');
  document.body.append(copy);
  const whole = copy.innerText;
  copy.remove();
  return [document.body.innerText, whole, ...attrs, ...svgText, ...options].join('\n');
});
// The view shows one part of the plan and one part of the results at a time.
const part = (page, id) => page.click(`#view .pl-editbar [data-seg="${id}"]`);
const result = (page, id) => page.click(`#view .pl-restabs [data-seg="r-${id}"]`);
const night = async (page, n) => { const b = page.locator(`#view .pl-night[data-night="${n - 1}"] .pl-night__line`); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); };
/** Opens every fold inside sel. */
const unfold = (page, sel) => page.evaluate((q) => { for (const b of document.querySelectorAll(`${q} .foldbtn[aria-expanded="false"]`)) b.click(); }, sel);
const openVariant = (page) => unfold(page, '#view .pl-variantwell');

const overflow = (page) => page.evaluate(() => {
  const de = document.documentElement;
  const wide = [...document.querySelectorAll('#view *, .topbar *')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.right <= de.clientWidth + 1) return false;
    for (let p = e.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return false;
    }
    return true;
  }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(' ')[0]}`);
  const view = document.getElementById('view');
  return { scrollWidth: Math.max(de.scrollWidth, view.scrollWidth), clientWidth: Math.min(de.clientWidth, view.clientWidth), wide };
});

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

const simulate = async (page) => {
  await page.getByRole('button', { name: 'Simulate this plan' }).click();
  await settle(page, 400);
};
const status = (page) => page.locator('#view .pl-status').innerText();
const nightCount = (page) => page.locator('#view .pl-night').count();
const card = async (page) => { await result(page, 'team'); return page.locator('#view .pl-card').first().innerText(); };
const storeNow = (page) => page.evaluate(() => window.__summit.store.get().now);
const legs = async (page) => { await result(page, 'summit'); return (await page.locator('#view table.pl-legs').innerText()).replace(/\s+/g, ' '); };
const RANGE = /\d[\d,.]*\u2013\d[\d,.]*/; // "4,932–5,936"

run('plan view', async (browser) => {
  const { page, errors } = await open(browser, { width: 1440, height: 900 });
  await boot(page, 'plan');
  await settle(page, 400);

  // ================= shell =================
  const tabs = await page.locator('#tabs a').evaluateAll((as) => as.filter((a) => a.getClientRects().length).map((a) => a.getAttribute('href')));
  check('the tabs stand in their order, History between Plan and Replay', tabs.join(' ') === '#/live #/hazards #/weather #/view3d #/plan #/history #/replay', tabs.join(' '));
  check('the Plan tab is marked current and the view mounts without an error panel',
    await page.locator('#tabs a[data-view="plan"]').getAttribute('aria-current') === 'page' && await page.locator('.error-panel').count() === 0);
  check('ctx.core carries the simulator: the view shows its not-a-verdict statement', /gives no go\/no-go verdict/.test(await page.locator('#view .plan__intro').innerText()));

  // ================= the template on three routes =================
  for (const [peakId, routeId, minNights] of [['everest', 'everest-south-col', 19], ['k2', 'k2-abruzzi', 19], ['cho-oyu', null, 8]]) {
    const rid = routeId ?? await page.evaluate((pid) => window.__summit.store.get().peaks.find((p) => p.id === pid).routes[0], peakId);
    await selectRoute(page, peakId, rid);
    await settle(page, 300);
    const info = await page.evaluate(() => {
      const st = window.__summit.store.get();
      const t = document.querySelector('#view .pl-it');
      return {
        rows: t.children.length, isList: t.tagName === 'OL' && [...t.children].every((li) => li.firstElementChild.tagName === 'BUTTON' && li.firstElementChild.getAttribute('aria-expanded') === 'false' && li.firstElementChild.getBoundingClientRect().height < 64),
        inView: document.querySelector('#view .pl-template__head').innerText,
        template: document.querySelector('#view .pl-template').textContent, title: document.querySelector('#view h1').textContent,
        camps: st.route.waypoints.filter((w, i, a) => i < a.length - 1 && (w.kind === 'camp' || w.kind === 'basecamp')).length,
        firstSleep: t.querySelector('select').value, base: st.route.waypoints[0].id,
        summitChips: [...t.querySelectorAll('[data-summit]')].filter((c) => !c.hidden).length,
        check: document.querySelector('#view .pl-bar__check').textContent, peak: st.peak.name,
      };
    });
    check(`${rid}: the itinerary is a list with one line per night of the template, each a button that opens`, info.isList && info.rows >= minNights && info.rows >= info.camps * 2, `${info.rows} nights, ${info.camps} camps`);
    check(`${rid}: it is labelled a template, not a recommendation, with its placeholders listed`,
      /TEMPLATE ITINERARY/i.test(info.inView) && /not a recommendation/.test(info.inView) && /form placeholder/.test(info.template) && /No turnaround time is entered/.test(info.template));
    check(`${rid}: the template starts at the lowest waypoint, has one summit day and passes the check`,
      info.firstSleep === info.base && info.summitChips === 1 && /can be simulated/.test(info.check) && info.title.includes(info.peak), info.check);
    await simulate(page);
    const res = await page.evaluate(() => ({
      sections: [...document.querySelectorAll('#view .pl-results .pl-section > h2')].map((h) => h.textContent),
      bars: document.querySelectorAll('#view .pl-chart .pl-chart__sleep').length,
      lines: [...document.querySelectorAll('#view .pl-chart text')].map((t) => t.textContent).filter((t) => /^(5,500|8,000) m$/.test(t)).length,
      chip: document.querySelector('#view .pl-reshead__chips').innerText,
    }));
    check(`${rid}: Simulate shows the chart with one bar per night and the 5,500 m and 8,000 m lines`, res.bars === info.rows && res.lines === 2 && /TEMPLATE ITINERARY, UNEDITED/i.test(res.chip), JSON.stringify(res.sections));
    const stray = await strayValues(page);
    check(`${rid}: no value written out as "null", "undefined" or "NaN"`, stray.length === 0, stray.slice(0, 4).join('; '));
    const hits = verdictHits(await allText(page));
    check(`${rid}: no verdict wording ("safe", "recommended", "go/no-go") outside a denial`, hits.length === 0, hits.slice(0, 3).join(' || '));
  }
  check('the wording check itself catches a verdict and passes a denial',
    verdictHits('This plan is safe.').length === 1 && verdictHits('Recommended start: 23:00').length === 1 && verdictHits('It is a starting point to edit, not a recommendation.').length === 0);

  // ================= Everest: simulate shows ranges with their qualifiers beside them =================
  await selectRoute(page, 'everest', 'everest-south-col');
  await settle(page, 300);
  await openVariant(page);
  check('coming back to a route restores its plan from this browser\u2019s storage, and says so',
    /restored from this browser/.test(await status(page)) && /local storage, on this device only/.test(await page.locator('#view .pl-storage').innerText()));
  await page.click('#view .pl-variantwell .foldbtn');
  await shotTo(page, 'plan-editor-1440.png');
  // ================= the season of the template =================
  const season = () => page.locator('#view .pl-season').evaluate((e) => ({ is: e.dataset.season, text: e.textContent, seen: e.getClientRects().length > 0 }));
  const s0 = await season(), holders = await page.locator('#view .pl-template').textContent();
  check('the template\u2019s summit day falls in the route\u2019s listed season of the scenario\u2019s own year, and is marked a placeholder with the season and its source',
    s0.is === 'placeholder' && s0.seen && /Placeholder date: summit day 21 May 2027, inside the listed season, 11 May to 31 May/.test(s0.text) && /Start date 4 May 2027 is a placeholder.*spring season, 11 May to 31 May.*mid to late May.*Source: alanarnette\.com/.test(holders), s0.text);
  await page.locator('#view .foldbtn', { hasText: /^Starts/ }).click();
  await page.getByLabel('Start date (local date of night 1)').fill('2027-01-01');
  await page.getByLabel('Start date (local date of night 1)').press('Tab');
  const s1 = await season();
  check('a date of the user\u2019s outside the listed season is stated as a fact, with no advice', s1.is === 'outside' && s1.seen && s1.text === 'Summit day 18 Jan 2027: outside the listed season, 11 May to 31 May.', s1.text);
  await page.getByLabel('Start date (local date of night 1)').fill('2027-05-04');
  await page.getByLabel('Start date (local date of night 1)').press('Tab');
  await page.locator('#view .foldbtn', { hasText: /^Starts/ }).click();
  await simulate(page);
  const card0 = await card(page);
  check('acclimatised altitude, hours above 8,000 m and hours above 5,500 m are shown as ranges',
    new RegExp(`ACCLIMATISED ALTITUDE AT THE END\\s+${RANGE.source} m \\(expected`, 'i').test(card0) && new RegExp(`HOURS ABOVE 8,000 M IN THE PLAN\\s+${RANGE.source} h`, 'i').test(card0)
    && /HOURS ABOVE 5,500 M/i.test(card0), card0.replace(/\n/g, ' ').slice(0, 220));
  // In view under the figures: statements and notes. The tiers and the longer assumptions open.
  const blocks = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#view .pl-results .pl-section')].map((sec) => {
    const q = sec.querySelector(':scope > aside.pl-q');
    return [sec.querySelector('h2').textContent.split(' \u00b7 ')[0], q ? { seen: [...q.children].filter((c) => !c.hidden).map((c) => c.textContent).join('\n'), all: q.textContent } : null];
  })));
  const beside = await blocks();
  const teamQ = beside['Acclimatisation, time high and oxygen, by member']?.seen ?? '';
  check('"unvalidated above about 5,500 m" and "population-level" are in view under the acclimatisation figures, not behind a fold',
    /unvalidated above about 5,500 m/.test(teamQ) && /population-level/.test(teamQ));
  check('every block of results carries its own tiers and assumptions, and says so in view',
    ['Altitude against time', 'Nights and ascent-rule findings', 'Acclimatisation, time high and oxygen, by member', 'Summit day', 'Planned summit day on the terrain']
      .every((h) => /How this is worked out \u00b7 tiers? \d/.test(beside[h]?.seen ?? '') && /Tier \d\. /.test(beside[h].all)), Object.entries(beside).map(([k, v]) => `${k}: ${v ? 'yes' : 'none'}`).join('; '));
  check('the chart block says altitudes are listed ranges and the day layout is a convention',
    /approximate/.test(beside['Altitude against time'].seen) && /tool convention/.test(beside['Altitude against time'].seen));
  const legs0 = await legs(page);
  check('the summit day is a leg table with shortest, expected and longest durations and arrival times',
    /Shortest Expected Longest/i.test(legs0) && /Camp 4 to Balcony route data 3\.0 h 4\.5 h 6\.0 h 03:00 on 21 May 04:30 on 21 May 06:00 on 21 May/.test(legs0), legs0.slice(0, 260));
  check('a leg without a sourced duration is shown as "no sourced value", never as zero, and the total is not summed',
    /South Summit to Hillary Step\s+no sourced value/.test(legs0) && /Ascent total \u00b7 Camp 4 to Summit\s+no sourced value/.test(legs0));
  check('with no turnaround entered the margin block says so', /No margin is given: no turnaround time entered/.test(await page.locator('#view .pl-margin').innerText()));
  await shotTo(page, 'plan-results-1440.png');

  // ================= editing the itinerary =================
  const n0 = await nightCount(page);
  await result(page, 'nights');
  const nightResult = async (n) => { await result(page, 'nights'); return (await page.locator('#view .pl-nights > li').nth(n - 1).innerText()).replace(/\s+/g, ' '); };
  const row2Before = await nightResult(2);
  await night(page, 2);
  await page.getByLabel('Night 2 sleeping point').selectOption('c3');
  check('an edit marks the results as out of date and takes the "unedited template" label off the form',
    await page.locator('#view .pl-stale').isVisible() && /STARTED FROM A TEMPLATE/i.test(await page.locator('#view .pl-template').innerText()));
  await simulate(page);
  const row2 = await nightResult(2);
  const card1 = await card(page);
  check('editing a night changes the simulation', row2 !== row2Before && /Camp 3/.test(row2) && card1 !== card0 && !(await page.locator('#view .pl-stale').isVisible()), row2.replace(/\n/g, ' ').slice(0, 120));
  check('an itinerary that breaks the ascent rule shows its finding on that night',
    /FINDING/i.test(row2) && /Sleeping altitude up 1798 m to 7162 m; guideline limit is 500 m per night above 3000 m/.test(row2) && /\+1,798 m/.test(row2));
  check('the findings are worded as prompts for review, with the rule\u2019s source and tier under them',
    /prompts for review, not verdicts/.test(await page.locator('#view .pl-section:has(.pl-nights) .pl-lead').innerText()) && /Tier \d/.test((await blocks())['Nights and ascent-rule findings'].all));

  await night(page, 3);
  await page.getByRole('button', { name: 'Add a night after night 3' }).click();
  check('Add a night adds a row after that night and moves focus to it', await nightCount(page) === n0 + 1
    && await page.evaluate(() => document.activeElement?.dataset.key) === 'night-3-sleep'
    && await page.getByLabel('Night 4 sleeping point').isVisible() && !await page.getByLabel('Night 3 sleeping point').isVisible()
    && await page.getByLabel('Night 4 sleeping point').inputValue() === await page.getByLabel('Night 3 sleeping point').inputValue());
  check('the summit push moves with its day', /Day 19/.test(await page.getByLabel('Summit day', { exact: true }).evaluate((s) => s.selectedOptions[0].textContent)));
  await night(page, 2);
  await page.getByRole('button', { name: 'Move night 2 later' }).click();
  check('Move later reorders the nights and keeps focus on the moved row', await page.getByLabel('Night 3 sleeping point').inputValue() === 'c3'
    && await page.evaluate(() => document.activeElement?.dataset.key) === 'night-2-down');
  await page.getByRole('button', { name: 'Move night 3 earlier' }).click();
  await night(page, 4);
  await page.getByRole('button', { name: 'Remove night 4' }).click();
  check('Move earlier and Remove put the itinerary back', await nightCount(page) === n0 && await page.getByLabel('Night 2 sleeping point').inputValue() === 'c3');

  // ================= validation =================
  await night(page, 18);
  await page.getByLabel('Night 18 high point of the day').selectOption('');
  const checks = await page.locator('#view .pl-checks').innerText();
  check('taking the summit off the summit day is reported by the plan check, with the place named', /Summit push:/.test(checks) && /night 18/.test(checks), checks.replace(/\n/g, ' ').slice(0, 160));
  await simulate(page);
  check('Simulate does not run an unusable plan and says why', /^Not simulated: 1 entry needs attention/.test(await status(page)));
  await page.locator('#view .pl-goto').first().click();
  check('a line of the check opens the part it is about', await page.locator('#view [data-pane="push"]').isVisible());
  await part(page, 'nights'); await night(page, 18);
  await page.getByLabel('Night 18 high point of the day').selectOption('summit');
  await part(page, 'team');
  await page.getByLabel('Residence altitude (m)').fill('9000');
  await page.getByLabel('Residence altitude (m)').press('Tab');
  check('an out-of-range entry is named in the check and marked on its field',
    /residence altitude: Expected metres between 0 and 6000/.test(await page.locator('#view .pl-checks').innerText())
    && await page.getByLabel('Residence altitude (m)').getAttribute('aria-invalid') === 'true');
  await page.getByLabel('Residence altitude (m)').fill('1400');
  await page.getByLabel('Residence altitude (m)').press('Tab');
  await part(page, 'nights'); await night(page, 2);
  await page.getByLabel('Night 2 sleeping point').selectOption('c1');
  check('with the entries put right the check passes again', /can be simulated/.test(await page.locator('#view .pl-bar__check').innerText()));

  // ================= summit push, optional vertical rate, oxygen, wind =================
  await part(page, 'push');
  await page.getByRole('button', { name: 'Start the evening before' }).click();
  await page.getByLabel('Push start (local time)').fill('22:00');
  await page.getByLabel('Turnaround (local time)').fill('11:00');
  await page.getByLabel('Turnaround (local time)').press('Tab');
  check('the push summary follows the entries', /leaves Camp 4/.test(await page.locator('#view [data-pane="push"] .pl-derived').innerText())
    && /22:00 on 20 May, the evening before the summit day\. Turnaround 11:00/.test(await page.locator('#view [data-pane="push"] .pl-derived').innerText()));
  await part(page, 'options');
  await page.getByRole('button', { name: 'Fill legs without a sourced duration from a vertical rate' }).click();
  check('an optional assumption is off until its figures are entered', /Optional assumption, vertical rate/.test(await page.locator('#view .pl-checks').innerText()));
  for (const [name, v] of [['Up, slowest (m per hour)', '60'], ['Up, fastest (m per hour)', '120'], ['Down, slowest (m per hour)', '250'], ['Down, fastest (m per hour)', '500']]) {
    await page.getByLabel(name).fill(v);
    await page.getByLabel(name).press('Tab');
  }
  await part(page, 'team');
  await page.getByRole('button', { name: 'Uses supplemental oxygen' }).click();
  await page.getByLabel(/^Bottle 1/).fill('1200');
  await page.getByLabel(/^Bottle 1/).press('Tab');
  await page.getByRole('button', { name: 'Add a bottle' }).click();
  await page.getByLabel('Flow while climbing (L/min)').fill('2');
  await page.getByLabel('Flow while sleeping (L/min)').fill('0.5');
  await page.getByLabel('Flow while sleeping (L/min)').press('Tab');
  // The template's summit day meets the sample forecast, so a day well before it is entered first.
  await part(page, 'wind');
  check('the template\u2019s summit day falls inside the sample forecast, which is labelled so', /SAMPLE DATA/i.test(await page.locator('#view [data-pane="wind"] .pl-derived').innerText()) && /it has wind for every hour/.test(await page.locator('#view [data-pane="wind"] .pl-derived').innerText()));
  await part(page, 'nights');
  await page.locator('#view .foldbtn', { hasText: /^Starts/ }).click();
  await page.getByLabel('Start date (local date of night 1)').fill('2027-03-01');
  await page.getByLabel('Start date (local date of night 1)').press('Tab');
  await part(page, 'wind');
  const alignBtn = page.getByRole('button', { name: /^Move the start date to .* so the summit day meets the forecast$/ });
  check('the forecast in the store is described with its span and labelled Sample data',
    /SAMPLE DATA/i.test(await page.locator('#view [data-pane="wind"] .pl-derived').innerText()) && /is outside its data, so no wind is shown/.test(await page.locator('#view [data-pane="wind"] .pl-derived').innerText()) && await alignBtn.isVisible());
  await alignBtn.click();
  check('moving the start date puts the summit day inside the forecast', /it has wind for every hour/.test(await page.locator('#view [data-pane="wind"] .pl-derived').innerText()) && !(await alignBtn.isVisible()));
  await simulate(page);
  await result(page, 'summit');
  const margin = await page.locator('#view .pl-margin').innerText();
  check('the margin against the turnaround is a range with both ends stated', await page.locator('#view .pl-margin').getAttribute('data-margin') === 'range'
    && /Summit arrival \d+ h \d\d min (before|after) to \d+ h \d\d min (before|after) the turnaround time/.test(margin) && /shortest listed durations/.test(margin) && /longest listed durations/.test(margin),
    margin.replace(/\n/g, ' ').slice(0, 200));
  const legs1 = await legs(page);
  check('legs filled from the vertical rate are marked as the user\u2019s assumption', /your vertical rate \(an assumption\)/.test(legs1) && /Ascent total \u00b7 Camp 4 to Summit [^\d]*\d/.test(legs1) && /Descent total \u00b7 Summit to Camp 4 [^\d]*\d\d?\.\d h/.test(legs1));
  const sumQ = (await blocks())['Summit day'].all;
  check('the summit block states the midpoint convention, the vertical-rate assumption and the turnaround convention beside it',
    /midpoint of its sourced range/.test(sumQ) && /user-entered vertical rate/i.test(sumQ) && /turnaround time is the user's own/.test(sumQ), sumQ.replace(/\n/g, ' ').slice(0, 200));
  const wx = await page.locator('#view .pl-wx').innerText();
  check('wind over the push is shown as a range from the loaded forecast, labelled Sample data',
    /SAMPLE DATA/i.test(wx) && new RegExp(`WIND OVER THE PUSH, ALL MODELS\\s+${RANGE.source} km/h`, 'i').test(wx) && /Sample limit 50 km\/h \(not yours\)/.test(wx), wx.replace(/\n/g, ' ').slice(0, 200));
  check('candidate windows are stated as overlaps of two intervals, not as advice', /Overlap is a fact about two time intervals/.test(wx) && /not confidence/.test(wx));
  const card2 = await card(page);
  check('oxygen remaining is shown as a range with its basis', new RegExp(`OXYGEN REMAINING AT THE END\\s+(${RANGE.source} L|at most [\\d,]+ L \\(upper bound only\\))`, 'i').test(card2) && /OXYGEN CARRIED\s+2,400 L/i.test(card2),
    card2.split('\n').filter((l) => /oxygen|L\b/i.test(l)).slice(0, 4).join(' | '));
  await result(page, 'summit');
  check('the summit day lists oxygen at push start against the round-trip need', /AT PUSH START\s+NEEDED, UP AND DOWN\s+SUPPLY MINUS NEED/i.test(await page.locator('#view table.pl-oxy').innerText()));
  await shotTo(page, 'plan-summit-1440.png');

  // ================= playback on the terrain =================
  await settle(page, 900);
  const now0 = await storeNow(page);
  const clock0 = await page.locator('#clock').innerText();
  check('before playback no planned marker is on the terrain', await page.locator('#view .pl-terrain .tv-mk--planned').count() === 0 && await page.locator('#view .pl-terrain canvas.tv__canvas').count() === 1);
  await page.getByRole('button', { name: 'Play on terrain' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#view .pl-terrain .tv-mk--planned').length === 3);
  const markerState = () => page.evaluate(() => ({
    now: window.__summit.store.get().now,
    slider: Number(document.querySelector('#view input.range').value),
    boxes: [...document.querySelectorAll('#view .pl-terrain .tv-mk--planned')].map((b) => { const r = b.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)}`; }),
    labels: [...document.querySelectorAll('#view .pl-terrain .tv-mk--planned')].map((b) => b.getAttribute('aria-label')),
    dots: [...document.querySelectorAll('#view .pl-terrain .tv-mk--planned .tv-mk__dot')].map((d) => d.textContent),
    tag: getComputedStyle(document.querySelector('#view .pl-terrain .tv-mk--planned'), '::after').content,
    list: document.querySelector('#view .pl-play__list').innerText,
  }));
  await page.waitForFunction(() => Number(document.querySelector('#view input.range').value) >= 12);
  const m1 = await markerState();
  await page.waitForFunction((s) => Number(document.querySelector('#view input.range').value) >= s + 12, m1.slider);
  const m2 = await markerState();
  check('Play on terrain steps the store clock through the planned summit day', m1.now !== now0 && m2.now !== m1.now && Date.parse(m2.now) > Date.parse(m1.now)
    && await page.locator('#clock').innerText() !== clock0, `${now0} -> ${m1.now} -> ${m2.now}`);
  check('the planned markers move on the terrain as the clock steps', m1.boxes.join('|') !== m2.boxes.join('|'), `${m1.boxes.join(' ')} -> ${m2.boxes.join(' ')}`);
  check('the markers are marked as planned, not tracked: in their name, on the marker and in the list',
    m2.labels.every((l) => /^Planned position \(.*Planned, not tracked/.test(l)) && m2.dots.join(',') === 'min,mid,max' && /planned/.test(m2.tag) && /PLANNED \u00b7 MID/i.test(m2.list)
    && !(await page.locator('#view .pl-terrain .tv-mk--estimated').count()), m2.labels[1]);
  check('the three markers are explained as the ends and middle of a range', /ends and middle of a range, not three teams/.test((await blocks())['Planned summit day on the terrain'].seen)
    && /Planned positions, not tracked/.test((await blocks())['Planned summit day on the terrain'].seen) && /Planned, not tracked/i.test(await page.locator('#view .pl-playback .glass-label-safety').innerText()));
  await page.getByRole('button', { name: 'Pause' }).click();
  const paused = await markerState();
  await settle(page, 900);
  check('Pause holds the clock', (await markerState()).now === paused.now);
  await shotTo(page, 'plan-playback-1440.png');
  await page.getByRole('button', { name: 'Step forward 10 minutes' }).click();
  check('Step forward moves the clock by ten minutes', Date.parse((await markerState()).now) - Date.parse(paused.now) === 600000);
  await page.getByRole('button', { name: 'Stop and put the clock back' }).click();
  check('Stop puts the scenario clock back and takes the planned markers off', await storeNow(page) === now0 && await page.locator('#view .pl-terrain .tv-mk--planned').count() === 0
    && await page.locator('#clock').innerText() === clock0);
  await page.locator('#view input.range').fill('30');
  check('the slider places the planned positions without playing', await page.locator('#view .pl-terrain .tv-mk--planned').count() === 3 && await storeNow(page) !== now0);
  await page.evaluate(() => { location.hash = '#/live'; });
  await mounted(page, 'live');
  check('leaving the view puts the scenario clock back', await storeNow(page) === now0);
  await page.evaluate(() => { location.hash = '#/plan'; });
  await mounted(page, 'plan');
  await settle(page, 300);

  // ================= variants and compare =================
  const compare = (on) => page.getByRole('button', { name: on ? 'Compare two variants' : 'Back to the plan' }).click();
  await compare(true);
  check('Compare opens as a panel of its own, in place of the others', await page.locator('#view .pl-full').isVisible() && !await page.locator('#view .pl-left').isVisible() && !await page.locator('#view .pl-right').isVisible());
  check('one variant: the compare block says how to get a second', /Duplicate it/.test(await page.locator('#view .pl-compare').innerText()));
  await compare(false);
  check('Back to the plan brings the panels back, with focus on the button that opened it', await page.locator('#view .pl-left').isVisible() && await page.evaluate(() => document.activeElement.getAttribute('aria-label')) === 'Compare two variants');
  await openVariant(page);
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  check('Duplicate adds a named copy and opens it', await page.locator('#view .pl-variant').count() === 2 && await page.getByLabel('Name of this variant').inputValue() === 'Plan A copy'
    && await page.locator('#view .pl-variant[aria-pressed="true"]').innerText() === 'Plan A copy');
  await page.getByLabel('Name of this variant').fill('Shorter rotation');
  await page.getByLabel('Name of this variant').press('Tab');
  await part(page, 'nights'); await night(page, 8);
  await page.getByRole('button', { name: 'Remove night 8' }).click();
  await night(page, 4);
  await page.getByRole('button', { name: 'Remove night 4' }).click();
  await part(page, 'push');
  await page.getByLabel('Turnaround (local time)').fill('09:30');
  await page.getByLabel('Turnaround (local time)').press('Tab');
  await compare(true);
  await page.getByRole('button', { name: 'Compare side by side' }).click();
  await settle(page, 400);
  const cmp = await page.evaluate(() => {
    const t = document.querySelector('#view table.pl-cmp');
    return {
      head: [...t.querySelectorAll('thead th')].map((h) => h.textContent),
      rows: [...t.querySelectorAll('tbody tr')].map((r) => [r.dataset.metric, ...[...r.children].map((c) => c.innerText.replace(/\s+/g, ' '))]),
      aside: document.querySelector('#view .pl-compare aside').innerText, text: document.querySelector('#view .pl-compare').innerText,
    };
  });
  const cmpRow = (m) => cmp.rows.find((r) => r[0] === m) ?? [];
  check('compare shows the two variants side by side under their names', cmp.head.join('|') === 'Figure|Plan A|Shorter rotation|Do the ranges overlap' && cmp.rows.length >= 14, cmp.head.join('|'));
  check('each row carries both ranges', cmpRow('nights')[2] === String(n0) && cmpRow('nights')[3] === String(n0 - 2) && RANGE.test(cmpRow('hoursAbove5500M')[2]) && RANGE.test(cmpRow('hoursAbove5500M')[3])
    && / to /.test(cmpRow('turnaroundMarginMinutes')[2]) && cmpRow('turnaroundMarginMinutes')[2] !== cmpRow('turnaroundMarginMinutes')[3], JSON.stringify(cmpRow('turnaroundMarginMinutes')));
  check('no winner: the table has no verdict column and the note says nothing is ranked',
    cmp.head.length === 4 && /ranks nothing and names no better plan/.test(cmp.aside) && /No ranking/.test(cmp.text) && !/\b(winner|wins|preferred|best|recommended)\b/i.test(cmp.text)
    && cmp.rows.every((r) => /^(ranges overlap|ranges do not overlap|not comparable: a figure is missing|not ranges: (the same count|different counts)|not comparable as ranges: .+)$/.test(r[4])));
  check('the comparison carries the unvalidated and population-level statements beside it', /unvalidated above about 5,500 m/.test(cmp.aside) && /population-level/.test(cmp.aside));
  await shotTo(page, 'plan-compare-1440.png');
  await compare(false);
  await page.getByRole('button', { name: 'New from template' }).click();
  check('three variants are kept at most, and the page says so', await page.locator('#view .pl-variant').count() === 3 && await page.getByRole('button', { name: 'Duplicate', exact: true }).isDisabled()
    && await page.getByRole('button', { name: 'New from template' }).isDisabled() && /3 variants are open/.test(await page.locator('#view .pl-hint').innerText()));

  // ================= save and load =================
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'summit8000-plan-'));
  const panel = page.locator('#view .pl-file');
  const press = (name) => panel.getByRole('button', { name }).click();
  const answer = (plan, what) => panel.locator(`.pl-file__item[data-plan="${plan}"] [data-choice="${what}"]`).click();
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('summit8000.plans.v1')).routes);
  const storedPlan = async (name) => (await stored())['everest-south-col'].variants.find((v) => v.name === name)?.plan ?? null;
  const names = () => page.locator('#view .pl-variant').allInnerTexts();
  await page.locator('#view .pl-variant', { hasText: 'Shorter rotation' }).click();
  await part(page, 'team');
  await page.getByLabel('Name or role').first().fill('Ada Example');
  await page.getByLabel('Name or role').first().press('Tab');
  const routesKept = Object.keys(await stored());
  const saveFile = async () => { const [d] = await Promise.all([page.waitForEvent('download'), press('Save the file')]); const to = path.join(dir, d.suggestedFilename()); await d.saveAs(to); return { to, name: d.suggestedFilename(), text: fs.readFileSync(to, 'utf8') }; };
  await page.getByRole('button', { name: 'Save plans to a file' }).click();
  const words = await panel.innerText();
  check('Save plans to a file says what goes in, that it holds a name, that it is no verdict, that nothing is sent and where plans are kept',
    /will hold 1 name of team members/.test(words) && /no go\/no-go verdict/.test(words) && /Nothing is sent anywhere/.test(words) && /Plans are kept in this browser at this address\. Save a file to move them\./.test(words) && /Plan A, Shorter rotation, Template plan/.test(words), words.replace(/\n/g, ' ').slice(0, 300));
  await shotTo(page, 'plan-files-save-1440.png');
  const one = await saveFile(), file = JSON.parse(one.text);
  check('the file holds all plans of this route, its version, and entries only', /^summit8000-plans-everest-south-col-\d{4}-\d\d-\d\d\.json$/.test(one.name) && file.kind === 'summit8000-plans' && file.version === 2 && file.plans.length === 3 && file.plans.every((p) => p.route === 'everest-south-col' && !('weatherSeries' in p.plan) && !('result' in p))
    && file.plans[1].plan.itinerary.length === n0 - 2 && file.plans[1].plan.summitPush.turnaroundTimeLocal === '09:30' && file.thresholdKmh === undefined && /no go\/no-go verdict/.test(file.note) && /Ada Example/.test(one.text), one.name);
  await press('Leave names out');
  await press(/^All routes/);
  const all = await saveFile();
  check('all routes go into one file, with the names left out where that is chosen', /all-routes/.test(all.name) && [...new Set(JSON.parse(all.text).plans.map((p) => p.route))].sort().join() === routesKept.sort().join() && routesKept.length > 1 && !/Ada Example/.test(all.text), routesKept.join());
  await page.keyboard.press('Escape');
  check('Escape closes the panel and focus goes back to its button', await panel.isHidden() && await page.evaluate(() => document.activeElement.textContent) === 'Save plans to a file');

  const loadText = async (text) => { const to = path.join(dir, 'in.json'); fs.writeFileSync(to, text); await page.getByRole('button', { name: 'Load plans from a file' }).click(); await panel.locator('input[type="file"]').setInputFiles(to); await settle(page, 200); };
  const original = await storedPlan('Shorter rotation'), before = JSON.stringify(await stored());
  await page.getByLabel('Name or role').first().fill('Someone Else');
  await page.getByLabel('Name or role').first().press('Tab');
  await loadText(one.text);
  const found = await panel.innerText();
  check('a load shows first what is in the file: when it was saved, each plan with its route and nights, and the clash', /3 plans, saved \d+ \w+ \d{4}/.test(found) && /Shorter rotation \u00b7 Everest, South Col/.test(found) && new RegExp(`${n0 - 2} nights`).test(found) && /You keep a different plan of this name/.test(found) && /The same as the plan of this name/.test(found), found.replace(/\n/g, ' ').slice(0, 300));
  check('nothing is loaded before the clash has an answer', await panel.locator('[data-load="plans"]').isDisabled() && /1 plan still needs an answer/.test(found) && (await storedPlan('Shorter rotation')).team[0].label === 'Someone Else');
  await answer('Shorter rotation', 'both');
  check('a fourth plan on the route is not taken, and it says why', await panel.locator('[data-load="plans"]').isDisabled() && /would have 4 plans; this tool keeps 3/.test(await panel.innerText()));
  await shotTo(page, 'plan-files-load-1440.png');
  await answer('Shorter rotation', 'replace');
  await panel.locator('[data-load="plans"]').click();
  check('Replace puts the plan of the file in place, unchanged, and says what was done', JSON.stringify(await storedPlan('Shorter rotation')) === JSON.stringify(original) && await panel.isHidden() && /1 replaced, 2 skipped/.test(await status(page)) && await nightCount(page) === n0 - 2, await status(page));
  await page.getByRole('button', { name: 'Undo the load' }).click();
  check('one Undo puts the plans back as they were, and then goes', (await storedPlan('Shorter rotation')).team[0].label === 'Someone Else' && /was undone/.test(await status(page)) && await page.getByRole('button', { name: 'Undo the load' }).isHidden() && (await names()).length === 3);

  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  check('Remove takes the open variant off the page and out of storage', (await names()).length === 2 && await storedPlan('Shorter rotation') === null);
  // The file of the earlier version of this page, with one plan.
  await loadText(JSON.stringify({ kind: 'summit8000-plan', version: 1, name: 'Shorter rotation', savedAt: null, thresholdKmh: 60, plan: original }));
  await panel.getByRole('button', { name: /Use its wind limit, 60 km\/h/ }).click();
  await panel.locator('[data-load="plans"]').click();
  check('a file of the earlier kind still loads, and its wind limit is used only when asked for', JSON.stringify(await storedPlan('Shorter rotation')) === JSON.stringify(original) && await page.evaluate(() => window.__summit.store.get().thresholdKmh) === 60);
  await page.getByRole('button', { name: 'Undo the load' }).click();
  check('Undo puts the wind limit back too', await page.evaluate(() => window.__summit.store.get().thresholdKmh) === 50 && (await names()).length === 2);
  // Another route, a bad plan beside a good one, and markup in a name.
  const evil = '<img src=x onerror="window.__evil=1">';
  await loadText(JSON.stringify({ kind: 'summit8000-plans', version: 2, savedAt: '2027-01-02T03:04:00Z', plans: [{ route: 'k2-abruzzi', name: evil, plan: { ...original, route: 'k2-abruzzi' } }, { route: 'atlantis', name: 'Lost', plan: original }] }));
  const mixed = await panel.innerText();
  check('a half-bad file offers its good plan and lists the other with the reason; markup is shown as text', /1 plan cannot be loaded/.test(mixed) && /Lost: its route, \u201catlantis\u201d, is not one this tool has/.test(mixed) && mixed.includes(evil) && await panel.locator('img').count() === 0 && !await page.evaluate(() => window.__evil), mixed.replace(/\n/g, ' ').slice(0, 260));
  const k2Before = (await stored())['k2-abruzzi'].variants.length;
  await panel.locator('[data-load="plans"]').click();
  check('a plan of another route is kept for that route, and the page says where it is', (await stored())['k2-abruzzi'].variants.length === k2Before + 1 && /when you choose that route in the top bar/.test(await status(page)) && (await names()).length === 2, await status(page));
  await page.getByRole('button', { name: 'Undo the load' }).click();
  check('and Undo takes it out again', (await stored())['k2-abruzzi'].variants.length === k2Before);
  for (const [text, re] of [['{"kind":"something else"}', /not a Summit 8000 plan file\. Nothing was loaded/], [JSON.stringify({ ...file, version: 9 }), /newer version of this tool/]]) {
    await loadText(text);
    check(`refused in plain words: ${text.slice(0, 24)}`, re.test(await panel.innerText()) && (await names()).length === 2);
    await page.keyboard.press('Escape');
  }
  await loadText(one.text); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Load plans from a file' }).click();
  await press('Copied text');
  await panel.getByLabel('The text of a plan file').fill(one.text);
  await press('Read the text');
  check('the text of a file can be pasted instead', /Shorter rotation/.test(await panel.innerText()));
  const smallIn = await smallControls(page), lowIn = await lowContrast(page);
  check('the panel: controls of 44 px and contrast of 4.5:1', smallIn.length === 0 && lowIn.length === 0, [...smallIn, ...lowIn].slice(0, 5).join('; '));
  await page.keyboard.press('Escape');
  fs.rmSync(dir, { recursive: true, force: true });

  // ================= storage across a reload =================
  await page.locator('#view .pl-variant', { hasText: 'Plan A' }).click();
  await page.reload();
  await page.evaluate(() => window.__summit.ready);
  await mounted(page, 'plan');
  await openVariant(page);
  await part(page, 'push');
  await settle(page, 300);
  check('after a reload the variants for this route come back from this browser\u2019s storage',
    await page.locator('#view .pl-variant').count() === 2 && /2 plan variants for this route were restored from this browser/.test(await status(page))
    && await page.getByLabel('Name of this variant').inputValue() === 'Plan A' && await page.getByLabel('Push start (local time)').inputValue() === '22:00');

  // ================= desktop layout, control size, contrast, wording with everything open =================
  await simulate(page);
  await settle(page, 900);
  const o = await overflow(page);
  check('plan at 1440 px: no horizontal scroll', o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
  const small = await smallControls(page);
  check('plan: every control is at least 44 px', small.length === 0, small.slice(0, 5).join('; '));
  const low = await lowContrast(page);
  check('plan: text contrast is at least 4.5:1', low.length === 0, low.slice(0, 5).join('; '));
  await page.locator('#view input.range').fill('20');
  await compare(true);
  await page.getByRole('button', { name: 'Compare side by side' }).click();
  const hitsAll = verdictHits(await allText(page));
  check('with results, playback, comparison and every list open: no verdict wording', hitsAll.length === 0, hitsAll.slice(0, 3).join(' || '));
  const strayAll = await strayValues(page);
  check('with everything open: no value written out as "null", "undefined" or "NaN"', strayAll.length === 0, strayAll.slice(0, 4).join('; '));
  const lowOpen = await lowContrast(page);
  check('plan: contrast holds with every list open', lowOpen.length === 0, lowOpen.slice(0, 5).join('; '));
  await compare(false);

  // Keyboard focus is visible on the first tab stops of the view.
  await page.locator('#route-select').focus();
  const missing = [];
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const e = document.activeElement, cs = getComputedStyle(e);
      return { ring: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== 'none', name: `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}` };
    });
    if (!f.ring) missing.push(f.name);
  }
  check('plan: keyboard focus shows a visible ring on the first 16 tab stops', missing.length === 0, missing.join(', '));
  check('no console errors or page errors on the plan view at desktop width', errors.length === 0, errors.slice(0, 4).join(' | '));
  await page.context().close();

  // ================= without WebGL =================
  {
    const { page: p, errors: e } = await open(browser, {
      width: 1440, height: 900, allow: [/WebGL/i],
      init: () => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/i.test(type) ? null : real.call(this, type, ...rest); };
      },
    });
    await boot(p, 'plan');
    await simulate(p);
    await p.getByRole('button', { name: 'Play on terrain' }).click();
    await p.waitForFunction(() => /Planned position/.test(document.querySelector('#view .pl-terrain .tv--fallback')?.innerText ?? ''));
    check('without WebGL the planned positions are listed in the terrain fallback and beside it',
      /Planned, not tracked/.test(await p.locator('#view .pl-terrain .tv--fallback').innerText()) && /PLANNED \u00b7 MIN/i.test(await p.locator('#view .pl-play__list').innerText()));
    check('no errors without WebGL', e.length === 0, e.slice(0, 3).join(' | '));
    await p.context().close();
  }

  // ================= a frame that may not save =================
  {
    const { page: p, errors: e } = await open(browser, { width: 1280, height: 800, allow: [/sandboxed|allow-downloads|Permissions policy|clipboard/i] });
    await p.route('**/framed.html', (r) => r.fulfill({ contentType: 'text/html', body: `<body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="${APP}#/plan" style="border:0;width:100vw;height:100vh"></iframe>` }));
    let downloads = 0;
    p.on('download', () => { downloads += 1; });
    await p.goto(`${BASE}framed.html`);
    const app = await (await p.waitForSelector('iframe')).contentFrame();
    await app.waitForFunction(() => window.__summit?.ready); await app.evaluate(() => window.__summit.ready);
    await app.waitForSelector('#view .plan');
    await app.getByRole('button', { name: 'Save plans to a file' }).click();
    check('a frame that may not save says so, and offers the text instead', /Saving is blocked in this view\..*can be copied instead/.test(await app.locator('.pl-file').innerText()));
    await app.getByRole('button', { name: 'Show the text to copy' }).click();
    check('the text shown is the file', JSON.parse(await app.locator('.pl-file__text').inputValue()).kind === 'summit8000-plans' && downloads === 0 && !/Saved to/.test(await app.locator('.pl-file').innerText()));
    check('no errors in the frame', e.length === 0, e.join(' | '));
    await p.context().close();
  }

  // ================= phone width =================
  {
    const { page: p, errors: e } = await open(browser, { width: 390, height: 844 });
    await boot(p, 'plan');
    await settle(p, 400);
    let po = await overflow(p);
    check('plan form at 390 px: no sideways scroll', po.scrollWidth <= po.clientWidth + 1 && po.wide.length === 0, `${po.scrollWidth}/${po.clientWidth} ${po.wide.join(', ')}`);
    await shotTo(p, 'plan-editor-390.png');
    await p.getByRole('button', { name: 'Load plans from a file' }).click();
    po = await overflow(p);
    const inPhone = await smallControls(p);
    check('the file panel at 390 px stands whole over the tab bar, nothing sideways or under 44 px', po.wide.length === 0 && inPhone.length === 0 && await p.locator('#view .pl-file').evaluate((n) => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= document.getElementById('tabs').getBoundingClientRect().top; }), [...po.wide, ...inPhone].join());
    await p.keyboard.press('Escape');
    check('at phone width the panel holds Plan, Results and Compare, and the nights are one line each', (await p.locator('#view .pl-parts button').allInnerTexts()).join() === 'Plan,Results,Compare'
      && await p.evaluate(() => [...document.querySelectorAll('#view .pl-night__line')].every((b) => b.getBoundingClientRect().height < 64 && b.getBoundingClientRect().width > 300)));
    await night(p, 2);
    await p.getByLabel('Night 2 sleeping point').selectOption('c2');
    await part(p, 'team');
    await p.getByRole('button', { name: 'Uses supplemental oxygen' }).click();
    await simulate(p);
    check('at phone width an oxygen form left empty is asked for, and the plan stays open', await p.locator('#view .pl-edit').isVisible() && !await p.locator('#view .pl-reshead').isVisible());
    await part(p, 'team');
    for (const [label, v] of [['Bottle 1 (litres of gas)', '1200'], ['Flow while climbing (L/min)', '2'], ['Flow while sleeping (L/min)', '0']]) { await p.getByLabel(label).fill(v); await p.getByLabel(label).press('Tab'); }
    await simulate(p);
    check('at phone width Simulate goes to the results', await p.locator('#view .pl-reshead').isVisible() && !await p.locator('#view .pl-edit').isVisible());
    await result(p, 'team');
    await settle(p, 900);
    po = await overflow(p);
    check('plan results at 390 px: no sideways scroll', po.scrollWidth <= po.clientWidth + 1 && po.wide.length === 0, `${po.scrollWidth}/${po.clientWidth} ${po.wide.join(', ')}`);
    const smallPhone = await smallControls(p);
    check('plan at 390 px: every control is at least 44 px', smallPhone.length === 0, smallPhone.slice(0, 5).join('; '));
    check('at phone width the qualifiers follow their block in a single column', await p.evaluate(() => {
      const c = document.querySelector('#view .pl-card').getBoundingClientRect(), a = document.querySelector('#view .pl-section:has(.pl-card) > aside.pl-q').getBoundingClientRect();
      return a.top >= c.bottom && Math.abs(a.left - c.left) < 2;
    }));
    await shotTo(p, 'plan-results-390.png');
    await result(p, 'play');
    await p.getByRole('button', { name: 'Play on terrain' }).click();
    await p.waitForFunction(() => Number(document.querySelector('#view input.range').value) >= 6);
    await p.getByRole('button', { name: 'Pause' }).click();
    po = await overflow(p);
    check('plan playback at 390 px: no sideways scroll', po.scrollWidth <= po.clientWidth + 1 && po.wide.length === 0, `${po.scrollWidth}/${po.clientWidth} ${po.wide.join(', ')}`);
    await p.locator('.sheet__grip').focus(); await p.keyboard.press('Home');
    await settle(p, 600);
    check('with the panel low the playback bar stands under the map, with a line for each planned position', await p.locator('#view .sheet__head .pl-playback').isVisible() && await p.locator('#view .pl-play__list li[data-run]').count() === 3);
    await shotTo(p, 'plan-playback-390.png');
    check('no console errors or page errors at phone width', e.length === 0, e.slice(0, 4).join(' | '));
    await p.context().close();
  }

  // ================= embedded layouts =================
  {
    const { page: p, errors: e } = await open(browser, { width: 1440, height: 900 });
    await p.goto(`${APP}?embed=overlay&bridge=none#/plan`);
    await p.evaluate(() => window.__summit.ready);
    await mounted(p, 'plan');
    await simulate(p);
    const info = await p.evaluate(() => ({
      tabs: [...document.querySelectorAll('#tabs a')].map((a) => a.dataset.view).join(' '),
      holes: document.querySelectorAll('[data-viewport-hole]').length, canvases: document.querySelectorAll('canvas').length,
      note: document.querySelector('#view .pl-play__embedded')?.innerText ?? '',
      bare: [document.documentElement, document.body, document.getElementById('view'), document.querySelector('#view .plan')].every((e) => /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(e).backgroundColor)),
    }));
    check('overlay layout: the Plan, History and Replay tabs are shown, and the globe is one of the views', info.tabs === 'live hazards weather peaks view3d plan history references replay', info.tabs);
    check('overlay layout: the host\u2019s picture shows behind the panels, the page draws no terrain and says planned positions are not sent',
      info.holes === 1 && info.canvases === 0 && info.bare && /planned positions are not sent to the host/.test(info.note), JSON.stringify(info).slice(0, 200));
    await p.getByRole('button', { name: 'Play on terrain' }).click();
    await p.waitForFunction(() => document.querySelectorAll('#view .pl-play__list li[data-run]').length === 3);
    check('overlay layout: playback still lists the planned positions as text', /PLANNED \u00b7 MID/i.test(await p.locator('#view .pl-play__list').innerText()));
    check('no errors in the overlay layout', e.length === 0, e.slice(0, 3).join(' | '));

    await p.goto(`${APP}?embed=panel&panel=top&bridge=none#/plan`);
    await p.evaluate(() => window.__summit.ready);
    const panelTabs = await p.evaluate(() => [...document.querySelectorAll('#tabs a')].map((a) => a.dataset.view).join(' '));
    check('docked panel layout: no Plan or Replay tab', panelTabs === 'live hazards weather view3d', panelTabs);
    await p.context().close();
  }
});
