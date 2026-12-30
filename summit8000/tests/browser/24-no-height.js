// A camp with no height given (altM null), on every tab. The route file is changed on its way to the page:
// Camps 1 and 2 of Everest lose their heights. No file in data/ is touched and nothing here is a claim about them.
import { check, open, boot, goView, settle, strayValues, words, liveTab, hazardTable, shot, run, APP, VIEWS } from './lib.js';
import fs from 'node:fs';

const show = async (page, sel) => { await page.evaluate((q) => document.querySelector(q).scrollIntoView({ block: 'start', behavior: 'instant' }), sel); await settle(page, 400); };

run('no height given', async (browser) => {
  const file = JSON.parse(fs.readFileSync(new URL('../../data/routes/everest-south-col.json', import.meta.url), 'utf8'));
  for (const w of file.waypoints) if (w.id === 'c1' || w.id === 'c2') w.altM = null;
  // core/routes.js learns altM null in a change of its own; until the page has it there is nothing to look at.
  {
    const { page } = await open(browser);
    await page.goto(APP);
    const errors = await page.evaluate(async ([url, r]) => (await import(url)).validateRoute(r), [new URL('core/routes.js', APP).href, file]);
    await page.context().close();
    if (errors.length) { console.log('SKIP  waits for core/routes.js to accept a waypoint without a height'); return; }
  }
  const bare = async (opts) => {
    const it = await open(browser, opts);
    await it.page.route('**/data/routes/everest-south-col.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(file) }));
    return it;
  };
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const { page, errors } = await bare({ width: w, height: h });
    const at = `${w}`;
    await boot(page, 'live');
    check(`${at}: the page takes the route`, await page.evaluate(() => window.__summit.store.get().route.waypoints.filter((x) => x.altM === null).length) === 2);

    if (w > 1000) await liveTab(page, 'forecast');
    const rows = await page.locator('.live-fc tbody tr').evaluateAll((list) => list.map((r) => r.textContent));
    check(`${at}, Live: the forecast table has a dash for the height and says why there are no figures`, ['Camp 2', 'Camp 1'].every((n) => rows.some((t) => t.startsWith(n) && t.includes('\u2014') && /no height given/.test(t))) && rows.filter((t) => /km|\d/.test(t.replace(/^Camp \d/, ''))).length >= 3, rows.join(' | '));
    await shot(page, `23-live-${w}.png`);

    await goView(page, 'weather'); await settle(page);
    const prof = await page.locator('.wx-prof__row').evaluateAll((list) => list.map((r) => r.textContent));
    check(`${at}, Weather: both camps are in the list with no height and no wind`, prof.filter((t) => /^Camp [12].*no height given\u2014.*No height is given for this camp/.test(t)).length === 2, prof.join(' | ').slice(0, 400));
    await shot(page, `23-weather-${w}.png`);

    await goView(page, 'hazards'); await settle(page);
    const list = await page.locator('.hz-item').evaluateAll((a) => a.map((n) => n.textContent));
    check(`${at}, Hazards: a section that ends at such a camp has no range, and is not checked`, list.filter((t) => /no height given/.test(t)).length === 3, list.join(' | ').slice(0, 500));
    check(`${at}, Hazards: the reason given is the height, not the position`, /no height is given for Camp 1 and Camp 2/i.test(await words(page)));
    if (w > 1000) {
      await hazardTable(page);
      const cells = await page.locator('td[data-label="Altitude, listed"]').allTextContents();
      check(`${at}, Hazards: the table has dashes there`, cells.filter((t) => t.trim() === '\u2014').length === 3, cells.join(' | '));
      await shot(page, '23-hazards-table.png');
    }

    await goView(page, 'view3d'); await settle(page, 1200);
    const tags = await page.locator('.tv-wp__name').allTextContents();
    check(`${at}, 3D view: neither camp is drawn, the others are`, tags.length >= 5 && !tags.some((t) => /^Camp [12]$/.test(t)), tags.join(', '));
    check(`${at}, 3D view: the list says not placed, for want of a height`, /Camp 1 \u00b7 no height given \u00b7 not placed on the terrain: no height is given for it/.test(await words(page)));
    await shot(page, `23-view3d-${w}.png`);

    await goView(page, 'plan'); await settle(page);
    const options = await page.locator('#view select option').allTextContents();
    check(`${at}, Plan: the choice of camp says it`, options.some((t) => t === 'Camp 1 \u00b7 no height given'), [...new Set(options)].slice(0, 12).join(' | '));
    await page.getByRole('button', { name: /^Simulate/ }).first().click();
    await page.waitForSelector('.pl-nights li', { state: 'attached' });
    const plan = await words(page);
    const said = (await page.locator('[data-not-judged]').textContent()) ?? '';
    check(`${at}, Plan: it says how many nights cannot be judged, and which`, /nights cannot be judged, or not in full, because no height is given for a camp: nights \d+, /.test(said), said);
    const nights = await page.locator('.pl-nights li').evaluateAll((a) => a.map((n) => ({ t: n.textContent, bad: n.classList.contains('has-finding') })));
    check(`${at}, Plan: such a night says so and carries no finding`, nights.filter((n) => /This night cannot be judged: no height is given for Camp [12]/.test(n.t)).length >= 4 && nights.filter((n) => /cannot be judged/.test(n.t)).every((n) => !n.bad), nights.map((n) => n.t).slice(0, 5).join(' | '));
    check(`${at}, Plan: acclimatisation and running hours are not worked out, with the reason`, /not worked out from day 2 on: no height is given for Camp 1/.test(plan) && await page.locator('.pl-fact dd .nodata').filter({ hasText: 'not worked out' }).count() === 3, plan.match(/not worked out from[^.]*/)?.[0] ?? '');
    check(`${at}, Plan: the chart marks the night instead of drawing it`, await page.locator('[data-no-height]').count() >= 4 && await page.locator('.pl-chart rect.pl-chart__sleep').count() < nights.length && /not placed at any height/.test(await page.locator('[data-key-no-height]').textContent()));
    const svg = await page.locator('.pl-chart').first().evaluate((n) => n.outerHTML);
    check(`${at}, Plan: nothing in the chart is drawn from a missing number`, !/NaN|undefined|null/.test(svg));
    await show(page, '.pl-chart'); await shot(page, `23-plan-${w}.png`);
    await page.locator('#view [data-seg]').filter({ hasText: /^Nights$/ }).last().click(); await show(page, '[data-not-judged]'); await shot(page, `23-plan-nights-${w}.png`);

    for (const v of VIEWS) { await goView(page, v); await settle(page, 300); const s = await strayValues(page); check(`${at}, ${v}: no value written out by mistake`, s.length === 0, s.join('; ')); }
    check(`${at}: no errors`, errors.length === 0, errors.join(' | '));
    await page.context().close();
  }
});
