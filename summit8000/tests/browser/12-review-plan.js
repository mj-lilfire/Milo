// Plan view and shell defects found in review: a single listed figure is not printed as a range,
// local times on a route with and without a stated offset, the placeholder behind hours above 8,000 m,
// why a compared figure is absent, an empty stored itinerary, oxygen with a leg of unknown
// length, and a tab chosen while another peak's terrain is still loading.
import { check, open, boot, mounted, selectRoute, settle, strayValues, run } from './lib.js';

const simulate = async (page) => {
  await page.getByRole('button', { name: 'Simulate this plan' }).click();
  await page.waitForSelector('#view .pl-reshead');
  await settle(page, 300);
};
// The words of the results, those behind tabs and folds included.
const wordsOf = (page, sel) => page.evaluate((q) => {
  const copy = document.querySelector(q).cloneNode(true);
  for (const n of copy.querySelectorAll('[hidden]')) n.hidden = false;
  const home = document.createElement('div');
  home.className = 'plan'; home.style.cssText = 'position:absolute;left:-9999px;top:0;width:500px';
  home.append(copy);
  document.getElementById('view').append(home);
  const text = copy.innerText;
  home.remove();
  return text;
}, sel);
const results = (page) => wordsOf(page, '#view .pl-results');
const part = (page, id) => page.click(`#view .pl-editbar [data-seg="${id}"]`);
const result = (page, id) => page.click(`#view .pl-restabs [data-seg="r-${id}"]`);
const card = async (page) => { await result(page, 'team'); return page.locator('#view .pl-card').first().innerText(); };
/** The start date and the UTC offset stand behind the line that states them. */
const openStart = async (page) => { await part(page, 'nights'); const b = page.locator('#view .foldbtn', { hasText: /^Starts/ }); if (await b.getAttribute('aria-expanded') !== 'true') await b.click(); };
const setDate = async (page, iso) => { await openStart(page); await page.fill('#view .pl-date input[type="date"]', iso); await page.locator('#view .pl-date input[type="date"]').dispatchEvent('change'); };
const setTime = async (page, label, value) => { await part(page, 'push'); const f = page.getByLabel(label, { exact: false }).first(); await f.fill(value); await f.dispatchEvent('change'); };
// "5 h 32 min before sunset to 5 h 32 min before sunset", "6.0–6.0": the same figure at both ends.
const SAME_ENDS = /(\d+ h \d\d min (?:before|after)[a-z ]*?) to \1(?![\d])|\b(\d[\d,.]*)\u2013\2\b/;

// Fixture routes. Every shipped route file now states a UTC offset, and Cho Oyu's summit leg is a
// range since its re-check, so two behaviours the app must keep have no shipped route to show them:
// a route with no stated offset, and a leg listed as one figure. The route file the page asks for is
// fetched as it is and changed on the way through; nothing on disk is touched.
//   noOffset: utcOffsetMinutes and utcOffsetBasis removed.
//   singleSummitLeg: the last section's ascent time set to one figure (6 h, min equal to max).
const ROUTE_FILE = (routeId) => new RegExp(`data/routes/${routeId}\\.json`);
async function serveFixture(page, routeId, { noOffset = false, singleSummitLeg = null } = {}) {
  await page.route(ROUTE_FILE(routeId), async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    if (noOffset) { delete body.utcOffsetMinutes; delete body.utcOffsetBasis; }
    if (singleSummitLeg !== null) body.sections.at(-1).hoursUp = { min: singleSummitLeg, max: singleSummitLeg };
    await route.fulfill({ response, json: body });
  });
}
const zoneOf = (page) => page.evaluate(() => ({
  note: document.querySelector('[data-zone-note]').innerText, source: document.querySelector('[data-zone-note]').dataset.source,
  value: document.querySelector('.pl-offset').value, placeholder: document.querySelector('.pl-offset').placeholder,
  convention: document.querySelector('[data-key="offset-convention"]').hidden ? null : document.querySelector('[data-key="offset-convention"]').innerText,
  stated: window.__summit.store.get().route.utcOffsetMinutes ?? null, clock: document.getElementById('clock').textContent,
}));
// A full reload, so route files are asked for again (the loader keeps what it has already read).
const reload = async (page) => { await page.reload(); await page.evaluate(() => window.__summit.ready); await mounted(page, 'plan'); };
const clearOffset = async (page) => { await openStart(page); await page.fill('#view .pl-offset', ''); await page.locator('#view .pl-offset').dispatchEvent('change'); };

run('review: plan and shell', async (browser) => {
  const { page, errors } = await open(browser, { width: 1440, height: 900 });
  await boot(page, 'plan');

  // ---------- the shipped data: Cho Oyu and Manaslu state their offset, and the Plan view says where it is from ----------
  for (const [peakId, routeId, offset, label, sunriseHours] of [['cho-oyu', 'cho-oyu-nw-ridge', '+08:00', 'CST', [7, 9]], ['manaslu', 'manaslu-ne-face', '+05:45', 'NPT', [5, 7]]]) {
    await selectRoute(page, peakId, routeId);
    await page.waitForSelector('#view .plan');
    const start = await zoneOf(page);
    check(`${routeId} (shipped file): the route states UTC${offset} and the new plan starts on it, said to be the same as the route data`,
      start.stated !== null && start.value === offset && start.placeholder === offset && start.source === 'plan'
      && start.note === `Local times are UTC${offset}, as entered in the plan (the same as the route data).` && start.convention === null, JSON.stringify(start));
    await clearOffset(page);
    const fromRoute = await zoneOf(page);
    check(`${routeId} (shipped file): with the plan\u2019s own field empty the offset is shown as "from the route data", and no convention is offered`,
      fromRoute.value === '' && fromRoute.source === 'route' && fromRoute.note === `Local times are UTC${offset}, from the route data.` && fromRoute.convention === null
      && !/convention|not a sourced figure|states no offset/.test(fromRoute.note), JSON.stringify(fromRoute));
    check(`${routeId} (shipped file): the top bar\u2019s clock is on the same zone`, new RegExp(label).test(fromRoute.clock), fromRoute.clock);
    await simulate(page);
    const shipped = await results(page);
    const rise = /Sunrise and sunset\s+(\d\d):(\d\d) and (\d\d):(\d\d)/i.exec(shipped);
    check(`${routeId} (shipped file): on the route\u2019s offset alone, sunrise and sunset are given as local times and nothing is withheld`,
      rise && Number(rise[1]) >= sunriseHours[0] && Number(rise[1]) <= sunriseHours[1] && new RegExp(`flat sea-level horizon, UTC\\${offset}`).test(shipped) && !/withheld/i.test(shipped) && !/No UTC offset/i.test(shipped),
      rise ? rise[0] : shipped.slice(shipped.indexOf('Sunrise'), shipped.indexOf('Sunrise') + 100).replace(/\n/g, ' / '));
    if (routeId === 'cho-oyu-nw-ridge') {
      // The Camp 2 round trip (11-13 h) is not in the field the simulator reads as starting from the highest camp,
      // so no descent is implied from it for a push from Camp 3. It showed "2.0-8.5 h" before.
      check('cho-oyu-nw-ridge (shipped file): no descent is implied from a round-trip figure, and none is shown as the route\u2019s round trip',
        !/Descent implied by the route.s round-trip figure/i.test(shipped) && !/Round trip in the route data/i.test(shipped) && !/2\.0\u20138\.5 h/.test(shipped), shipped.match(/.{0,40}round.trip.{0,60}/i)?.[0] ?? '');
      const notes = await page.locator('.pl-help:has(.pl-routeclock)').textContent();
      check('cho-oyu-nw-ridge (shipped file): the route notes quote clock times and say they may not be on the plan\u2019s clock',
        /00:00-02:00/.test(notes) && /turnaround: noon/.test(notes) && /Clock times in these notes are on whatever clock the source used.*may not be this plan\u2019s clock/.test(notes), notes.slice(-170));
    }
  }
  await page.evaluate(() => localStorage.removeItem('summit8000.plans.v1'));

  // ---------- fixture: Cho Oyu with one listed figure for the summit leg and no stated UTC offset ----------
  await serveFixture(page, 'cho-oyu-nw-ridge', { noOffset: true, singleSummitLeg: 6 });
  await serveFixture(page, 'manaslu-ne-face', { noOffset: true });
  await reload(page);
  await selectRoute(page, 'cho-oyu', 'cho-oyu-nw-ridge');
  await page.waitForSelector('#view .plan');
  const zone = await zoneOf(page);
  check('fixture is in place: the page holds a Cho Oyu route with no stated offset and a 6 h single-figure summit leg',
    zone.stated === null && await page.evaluate(() => { const r = window.__summit.store.get().route; const h = r.sections.at(-1).hoursUp; return !('utcOffsetBasis' in r) && h.min === 6 && h.max === 6; }), JSON.stringify(zone));
  check('a route with no stated offset (fixture) starts on the top bar\u2019s clock convention, labelled as a convention',
    zone.value === '+08:00' && zone.source === 'plan' && zone.placeholder === 'none stated' && /The route data states no offset; UTC\+08:00 is this app\u2019s clock convention for the peak .*not a sourced figure/.test(zone.note), JSON.stringify(zone));
  await setDate(page, '2027-01-10');
  await setTime(page, 'Turnaround (local time)', '05:00');
  await simulate(page);
  let text = await results(page);
  await result(page, 'summit');
  const legs = await page.locator('#view table.pl-legs').innerText();
  check('a single listed duration is shown once and marked "spread not known", not as three equal columns',
    await page.locator('#view table.pl-legs td[data-single]').count() >= 2 && /6\.0 h\s*single listed figure; spread not known/.test(legs) && !/6\.0 h\s+6\.0 h\s+6\.0 h/.test(legs), legs.slice(0, 200).replace(/\n/g, ' / '));
  check('margins that rest on one figure are one figure: no "X to X" anywhere in the results', !SAME_ENDS.test(text), (SAME_ENDS.exec(text) ?? [''])[0]);
  check('the turnaround margin says it is one figure and that the spread is not known',
    /Summit arrival 1 h 00 min after the turnaround time\s*single listed figure; spread not known/.test(text) && /one figure and not a range/.test(text));
  check('the summit-day qualifiers name the single-figure leg and carry the single-figure assumption',
    /One listed figure, spread not known: Camp 3 to Summit/.test(text) && /Where the route data lists one figure for a leg/.test(text));
  check('hours above 8,000 m show the placeholder beside the figure, in the member card',
    /Hours above 8,000 m in the plan[\s\S]{0,120}placeholder share of waking hours for \d+ legs? with no sourced duration; that share moves with the push start time/i.test(await card(page)));
  check('the placeholder assumption is in the visible qualifiers of the member section, not only behind a fold',
    await page.evaluate(() => [...document.querySelectorAll('#view .pl-section')].some((s) => /by member/.test(s.querySelector('h2')?.textContent ?? '') && [...s.querySelectorAll('.pl-q > .pl-q__seen li')].some((li) => /share the remaining waking hours/.test(li.textContent)))));
  const sun = /Sunrise and sunset\s+(\d\d):(\d\d) and (\d\d):(\d\d)/i.exec(text);
  check('sunrise and sunset are local times on the plan\u2019s offset (January, 28 N)', sun && Number(sun[1]) >= 7 && Number(sun[1]) <= 9 && Number(sun[3]) >= 17 && Number(sun[3]) <= 19 && /flat sea-level horizon, UTC\+08:00/.test(text), sun ? sun[0] : 'no sunrise line');
  // Playback: one marker, and the plan clock agrees with the top bar.
  await page.getByRole('button', { name: 'Play on terrain' }).click();
  await page.waitForFunction(() => Number(document.querySelector('#view input.range').value) >= 3);
  await page.getByRole('button', { name: 'Pause' }).click();
  const pb = await page.evaluate(() => ({ items: document.querySelectorAll('#view .pl-play__list li[data-run]').length, list: document.querySelector('#view .pl-play__list').innerText, out: document.querySelector('#view .pl-play__out').textContent, top: document.getElementById('clock').textContent, markers: document.querySelectorAll('#view .pl-terrain .tv-mk--planned').length, fallback: Boolean(document.querySelector('#view .pl-terrain .tv--fallback')) }));
  check('single figures play as one planned position, said to be one figure, not three markers on one spot',
    pb.items === 1 && /single listed figures, spread not known/i.test(pb.list) && (pb.fallback || pb.markers === 1), JSON.stringify(pb).slice(0, 200));
  check('the playback clock and the top-bar clock show the same local time', pb.out.slice(0, 5) === pb.top.slice(0, 5) && /UTC\+08:00/.test(pb.out), `${pb.out} | ${pb.top}`);
  await page.getByRole('button', { name: 'Stop and put the clock back' }).click();

  // Compare: a duplicate with only the turnaround changed.
  await page.click('#view .pl-variantwell .foldbtn');
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await setTime(page, 'Turnaround (local time)', '03:00');
  await page.getByRole('button', { name: 'Compare two variants' }).click();
  await page.getByRole('button', { name: 'Compare side by side' }).click();
  await page.waitForSelector('#view table.pl-cmp');
  const cmp = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#view table.pl-cmp tbody tr')].map((tr) => [`${tr.dataset.metric}`, [...tr.children].map((c) => c.innerText.replace(/\s+/g, ' ').trim())])));
  check('compare: a single listed figure is not compared as a range',
    /^6\.0 h \(single listed figure; spread not known\)$/.test(cmp.summitAscentHours[1]) && cmp.summitAscentHours[3] === 'not comparable as ranges: single listed figure, spread not known'
    && cmp.turnaroundMarginMinutes[1] === '1 h 00 min after (single listed figure; spread not known)' && cmp.turnaroundMarginMinutes[3] === 'not comparable as ranges: single listed figure, spread not known', JSON.stringify([cmp.summitAscentHours, cmp.turnaroundMarginMinutes]));
  check('compare: a count is not called a range', cmp.nights[3] === 'not ranges: the same count', cmp.nights[3]);
  check('compare: hours above 8,000 m carry the placeholder note in both columns', /placeholder share of waking hours/.test(cmp.hoursAbove8000M[1]) && /placeholder share of waking hours/.test(cmp.hoursAbove8000M[2]));
  check('compare: a figure the route data lacks stays "no sourced value"; no forecast is named as the reason for no wind',
    cmp.summitDescentHours[1] === 'no sourced value' && /^none: (no forecast loaded|the loaded forecast has no step over the push)$/.test(cmp.windKmhOverPush[1]), `${cmp.summitDescentHours[1]} | ${cmp.windKmhOverPush[1]}`);

  // ---------- fixture: Manaslu with no stated offset, in May: daylight needs the offset ----------
  await selectRoute(page, 'manaslu', 'manaslu-ne-face');
  await page.waitForSelector('#view .plan');
  check('fixture is in place: the page holds a Manaslu route with no stated offset', (await zoneOf(page)).stated === null);
  await setDate(page, '2027-05-01');
  await setTime(page, 'Push start (local time)', '01:00');
  await simulate(page);
  text = await results(page);
  const may = /Sunrise and sunset\s+(\d\d):(\d\d) and (\d\d):(\d\d)/i.exec(text);
  check('Manaslu in May: sunrise and sunset are given, in the morning and the evening of the local day',
    may && Number(may[1]) >= 4 && Number(may[1]) <= 6 && Number(may[3]) >= 18 && Number(may[3]) <= 19 && !/none on a flat horizon/.test(text), may ? may[0] : text.slice(text.indexOf('Sunrise'), text.indexOf('Sunrise') + 80));
  const top = await page.locator('#clock').innerText();
  check('Manaslu (fixture): the plan\u2019s offset is the top bar\u2019s zone', /NPT/.test(top) && /UTC\+05:45/.test(await page.locator('[data-zone-note]').innerText()), top);
  // With the offset removed the times are UTC and said to be; daylight is withheld with the reason.
  await clearOffset(page);
  const bare = await zoneOf(page);
  check('without an offset in the route (fixture) or the plan, the form says clock times are UTC, not local, and offers the convention by name',
    bare.source === 'none' && /Clock times are computed as UTC\+00:00, which is not local time, and sunrise and sunset are withheld/.test(bare.note) && /Use UTC\+05:45, the top bar\u2019s clock convention for this peak \(NPT; not a sourced figure\)/.test(bare.convention ?? ''), JSON.stringify(bare));
  await simulate(page);
  text = await results(page);
  check('without an offset sunrise and sunset are withheld with the reason, beside the figures',
    /Sunrise and sunset\s+withheld\s+withheld: neither the plan nor the route states a UTC offset/i.test(text)
    && /Summit arrival against sunset\s+(?:withheld: neither the plan|no sourced value)/i.test(text) && /against sunset\s+withheld: neither the plan nor the route states a UTC offset/i.test(text)
    && !/none on a flat horizon/.test(text), text.slice(text.indexOf('Sunrise and sunset'), text.indexOf('Sunrise and sunset') + 160).replace(/\n/g, ' / '));
  check('without an offset the results say the clock times are UTC and not local, at the top and beside the push start',
    /No UTC offset: clock times are UTC, not local/i.test(text) && /UTC\+00:00, which is UTC and not local time/.test(text));
  await page.click('[data-key="offset-convention"]');
  check('the convention button puts the offset back', await page.inputValue('#view .pl-offset') === '+05:45');
  await openStart(page);
  await page.fill('#view .pl-offset', 'nonsense');
  await page.locator('#view .pl-offset').dispatchEvent('change');
  check('an offset that cannot be read is refused and the earlier one kept', await page.inputValue('#view .pl-offset') === '+05:45' && /UTC offset needs a form like/.test(await page.locator('#view .pl-status').innerText()));

  // The fixtures end here: the rest runs on the shipped route files.
  await page.unroute(ROUTE_FILE('cho-oyu-nw-ridge'));
  await page.unroute(ROUTE_FILE('manaslu-ne-face'));
  await page.evaluate(() => localStorage.removeItem('summit8000.plans.v1'));
  await reload(page);

  // ---------- Everest: oxygen with a leg of unknown length, whatever the start time ----------
  await selectRoute(page, 'everest', 'everest-south-col');
  await page.waitForSelector('#view .plan');
  await part(page, 'team');
  await page.getByRole('button', { name: 'Uses supplemental oxygen' }).click();
  // The form starts empty: every figure is entered, the bottle too.
  for (const [label, v] of [['Bottle 1 (litres of gas)', '1200'], ['Flow while climbing (L/min)', '2'], ['Flow while sleeping (L/min)', '0.5']]) { const f = page.getByLabel(label); await f.fill(v); await f.dispatchEvent('change'); }
  for (const start of ['00:00', '12:00']) {
    await setTime(page, 'Push start (local time)', start);
    await simulate(page);
    const c = await card(page);
    check(`push start ${start}: oxygen at the end is an upper bound only, because a leg on oxygen has no duration`,
      /Oxygen remaining at the end\s+at most [\d,]+ L \(upper bound only\)/i.test(c) && /a leg on oxygen has no sourced duration/.test(c), c.slice(c.search(/Oxygen remaining/i), c.search(/Oxygen remaining/i) + 120).replace(/\n/g, ' / '));
  }
  // The supply runs out between two times that follow from the low and the high supply.
  await part(page, 'team');
  await page.getByLabel('Oxygen used from').selectOption('c2');
  for (const [label, v] of [['Flow while sleeping (L/min)', '2']]) { const f = page.getByLabel(label); await f.fill(v); await f.dispatchEvent('change'); }
  await simulate(page);
  const out = /Supply runs out\s+([^\n]+)/i.exec(await card(page));
  check('"Supply runs out" is a range between two different times, or one time said to be one',
    out && (/^(\d\d:\d\d on \d+ \w+) to (\d\d:\d\d on \d+ \w+)$/.test(out[1].trim()) ? RegExp.$1 !== RegExp.$2 : /one time|in some runs only/.test(out[1])), out ? out[1] : 'no depletion line');

  // Compare a variant with a push and oxygen against one with neither and another member.
  await page.evaluate(() => {
    const key = 'summit8000.plans.v1';
    const data = JSON.parse(localStorage.getItem(key));
    const base = data.routes['everest-south-col'].variants[0].plan;
    const other = JSON.parse(JSON.stringify(base));
    other.summitPush = null;
    other.itinerary = other.itinerary.map(({ highWaypointId, ...e }) => e);
    other.team = [{ id: 'zz', label: 'Other person', residenceAltM: 0, priorAcclimatisation: 'none', oxygen: null }];
    data.routes['everest-south-col'].variants = [{ name: 'With push', plan: base }, { name: 'No push', plan: other }];
    data.routes['everest-south-col'].active = 0;
    localStorage.setItem(key, JSON.stringify(data));
  });
  await page.reload();
  await page.evaluate(() => window.__summit.ready);
  await mounted(page, 'plan');
  await page.getByRole('button', { name: 'Compare two variants' }).click();
  await page.getByRole('button', { name: 'Compare side by side' }).click();
  await page.waitForSelector('#view table.pl-cmp');
  const rows = await page.evaluate(() => [...document.querySelectorAll('#view table.pl-cmp tbody tr')].map((tr) => [...tr.children].map((c) => c.innerText.replace(/\s+/g, ' ').trim()).join(' || ')));
  const has = (re) => rows.some((r) => re.test(r));
  check('compare names why a figure is absent: no push, member not in the variant, no oxygen',
    has(/^Summit-day ascent time \|\| no sourced value \|\| none: no summit push entered/) && has(/^Hours above 8,000 m.*\|\| none: this member is not in this variant \|\|/)
    && has(/^Oxygen remaining at the end of the plan Other person \|\| none: this member is not in this variant \|\| none: no oxygen entered for this member/), rows.filter((r) => /none:/.test(r)).slice(0, 3).join(' ## '));
  check('compare: "no sourced value" is kept for gaps in the route data only', rows.filter((r) => /no sourced value/.test(r)).every((r) => /^(Summit-day (ascent|descent) time|Turnaround|Sunset minus|Oxygen at push start)/.test(r)), rows.filter((r) => /no sourced value/.test(r)).map((r) => r.slice(0, 40)).join(' ## '));

  // ---------- a stored plan with no nights can be given one ----------
  await page.evaluate(() => localStorage.setItem('summit8000.plans.v1', JSON.stringify({ routes: { 'everest-south-col': { active: 0, variants: [{ name: 'X', plan: { route: 'everest-south-col', itinerary: [], team: [] } }] } } })));
  await page.reload();
  await page.evaluate(() => window.__summit.ready);
  await mounted(page, 'plan');
  check('an empty stored itinerary shows "Add a first night"', await page.locator('#view .pl-night').count() === 0 && await page.locator('[data-key="first-night"]').isVisible());
  await page.click('[data-key="first-night"]');
  check('the button adds night 1 and then goes away', await page.locator('#view .pl-night').count() === 1 && await page.locator('[data-key="first-night"]').isHidden());
  await page.evaluate(() => localStorage.removeItem('summit8000.plans.v1'));
  const stray = await strayValues(page);
  check('no stray values written out', stray.length === 0, stray.slice(0, 3).join(' | '));

  // ---------- a tab chosen while another peak's terrain is loading ----------
  await boot(page, 'replay');
  await page.waitForSelector('#rp-case');
  await page.route(/terrain\/k2\.(json|bin)/, async (route) => { await new Promise((r) => setTimeout(r, 1200)); await route.continue(); });
  await page.evaluate(() => { window.__summit.selectRoute('k2-abruzzi'); });
  await page.waitForTimeout(250);
  await page.click('#tabs a[data-view="hazards"]');
  await page.waitForFunction(() => window.__summit.store.get().route?.id === 'k2-abruzzi', null, { timeout: 15000 });
  await settle(page, 1200);
  const race = await page.evaluate(() => ({ hash: location.hash, view: document.getElementById('view').dataset.view, tab: document.querySelector('#tabs a[aria-current="page"]')?.dataset.view, replay: document.querySelectorAll('#view .rp').length, error: document.querySelectorAll('.error-panel').length }));
  check('a tab chosen while another peak\u2019s terrain loads is the view shown afterwards', race.hash === '#/hazards' && race.view === 'hazards' && race.tab === 'hazards' && race.replay === 0 && race.error === 0, JSON.stringify(race));
  await page.unroute(/terrain\/k2\.(json|bin)/);

  check('no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
  await page.context().close();
});
