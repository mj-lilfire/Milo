// Checks for defects found in review: stale and off-route members, emergency flag, reached
// target, the Live view after a non-sample forecast, per-route user state, terrain labels
// (unverified positions, contrast, overlapping markers), line of sight and phone layout.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { check, open, boot, goView, selectRoute, memberRow, liveTab, openWind, words, settle, canvasPixels, gridDiff, shot, run } from './lib.js';

const FIXTURE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'openmeteo-multi-model.json'), 'utf8');
const HOST = '**://api.open-meteo.com/**';

const fix = (when, lat, lon, ele, extra = '') => `<Placemark><TimeStamp><when>${when}</when></TimeStamp><ExtendedData>
<Data name="Latitude"><value>${lat}</value></Data><Data name="Longitude"><value>${lon}</value></Data>
<Data name="Elevation"><value>${ele} m from MSL</value></Data><Data name="Valid GPS Fix"><value>True</value></Data>${extra}
</ExtendedData><Point><coordinates>${lon},${lat},${ele}</coordinates></Point></Placemark>`;
const kml = (...fixes) => `<?xml version="1.0" encoding="utf-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Folder>${fixes.join('\n')}</Folder></Document></kml>`;
const EMERGENCY = '<Data name="In Emergency"><value>True</value></Data>';

const row = memberRow;
const turnRows = (page) => page.evaluate(() => [...document.querySelectorAll('.live-turn__table tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ')));
const store = (page, fn) => page.evaluate(fn);
async function importFor(page, memberId, text) {
  if (await page.locator('.live-import').isHidden()) await page.getByRole('button', { name: 'Tracking, import and waypoints' }).click();
  if (!(await page.locator('.live-import').getAttribute('open') !== null)) await page.locator('.live-import > summary').click();
  await page.selectOption('#live-imp-member', memberId);
  await page.fill('#live-imp-text', text);
  await page.getByRole('button', { name: 'Import fixes' }).click();
  await settle(page, 400);
}
const lum = (r, g, b) => [r, g, b].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);

run('review fixes', async (browser) => {
  // ================= Live: members =================
  {
    const { page, errors } = await open(browser);
    await boot(page, 'live');
    await settle(page, 800);
    await openWind(page);
    const now0 = await store(page, () => window.__summit.store.get().now);

    // ---- plan delta carries its range ----
    const lead0 = await row(page, 'lead');
    check('the plan comparison shows its range beside the figure', /Median (\d+:\d\d (ahead of|behind) plan|on plan time), range \d+:\d\d (ahead|behind) to \d+:\d\d (ahead|behind)/.test(lead0), lead0.slice(0, 120));
    check('a range on both sides of the plan is not coloured as ahead or behind',
      await page.locator('.live-member.is-selected .live-member__pace--muted').count() === 1);

    // ---- forward rehearsal, then stale ----
    await page.getByRole('button', { name: 'Clock forward one hour' }).click();
    await settle(page, 300);
    const lead1 = await row(page, 'lead');
    check('one hour forward the sample climbers have moved and are still projected', lead1 !== lead0 && /arrival, projected/.test(lead1) && !/Stale/i.test(lead1), lead1.slice(0, 140));
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Clock forward one hour' }).click();
    await settle(page, 300);
    const lead5 = await row(page, 'lead');
    const turn5 = await turnRows(page);
    check('five hours forward the last fix is stale and no arrival is projected', /Stale/i.test(lead5) && /No arrival projection: the last fix is [\d.]+ h old/.test(lead5) && !/arrival, projected/.test(lead5), lead5.slice(0, 200));
    await page.evaluate(() => window.__summit.store.set({ selectedMemberId: null }));
    await settle(page, 200);
    const shut = await page.locator('.live-member').first().innerText();
    check('a closed row still says the fix is stale', /Stale/i.test(shut), shut.replace(/\s+/g, ' '));
    check('a stale member has no ahead/behind figure', !/(ahead of|behind) plan/.test(lead5) && /no projection/.test(lead5));
    check('the turnaround table gives no margin for stale members', turn5.length === 3 && turn5.every((r) => /arrival not known: the last fix is/.test(r) && !/median/.test(r)), turn5[0]);

    // ---- Reset after a remount returns to the scenario time ----
    await goView(page, 'weather');
    await goView(page, 'live');
    await settle(page, 400);
    await page.getByRole('button', { name: 'Reset clock' }).click();
    await settle(page, 300);
    check('Reset clock returns to the scenario time after visiting another tab', await store(page, () => window.__summit.store.get().now) === now0
      && await store(page, () => window.__summit.store.get().scenario.now) === now0);

    // ---- overlapping markers ----
    const covered = await page.evaluate(() => [...document.querySelectorAll('.tv-mk')].filter((b) => !b.hidden).map((b) => {
      const dot = b.querySelector('.tv-mk__dot').getBoundingClientRect();
      const top = document.elementFromPoint(dot.left + dot.width / 2, dot.top + dot.height / 2);
      return { label: b.getAttribute('aria-label').split(',')[0], ok: b.contains(top) };
    }));
    check('every member marker can be seen and clicked (none sits under another)', covered.length === 5 && covered.every((c) => c.ok), covered.filter((c) => !c.ok).map((c) => c.label).join('; '));
    check('markers moved aside keep a stem back to their own position',
      await page.evaluate(() => [...document.querySelectorAll('.tv-mk.is-fanned .tv-mk__stem')].every((s) => parseFloat(s.style.width) > 4)));

    // ---- unverified positions are visible without opening anything ----
    const liveText = await page.locator('#view').innerText();
    check('Live: the terrain caption says in view, unopened, that the Everest line is mapped and by whom, and how sure the positions are',
      /Route mapped, \u00a9 OpenStreetMap contributors/.test(liveText) && /Positions 9 sourced/.test(liveText) && /Snow drawn from slope, not observed/.test(liveText) && await page.locator('.tv__caption').getAttribute('open') === null
        && await page.locator('.strip__part[data-part="positions"]').isVisible() && await page.locator('.tv-wp--sourced').count() === 9);
    const wholeCaption = await words(page, '#view .strip__panel');
    check('Live: the strip opens to the caption in full', /Route line mapped in OpenStreetMap \u00b7 \u00a9 OpenStreetMap contributors/.test(wholeCaption) && /Waypoint positions: 9 sourced/.test(wholeCaption));

    // ---- label contrast over the terrain ----
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.tv-wp:not(.is-compact) .tv-wp__text')].filter((t) => t.offsetWidth).map((t) => {
      const r = t.getBoundingClientRect();
      return { name: t.innerText.replace(/\s+/g, ' '), x: r.left, y: r.top, w: r.width, h: r.height };
    }));
    const style = await page.addStyleTag({ content: '.tv-wp__text > * { visibility: hidden !important }' });
    const low = [];
    for (const b of boxes) {
      // Inset by the corner radius: the rounded corners are not part of the scrim.
      const png = await page.screenshot({ clip: { x: Math.max(0, b.x) + 4, y: Math.max(0, b.y) + 3, width: Math.max(1, b.w - 8), height: Math.max(1, b.h - 6) } });
      const worst = await page.evaluate(async (b64) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
        const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        let m = [0, 0, 0], best = -1;
        for (let i = 0; i < d.length; i += 4) { const s = d[i] + d[i + 1] + d[i + 2]; if (s > best) { best = s; m = [d[i], d[i + 1], d[i + 2]]; } }
        return m;
      }, png.toString('base64'));
      const ratio = 1.05 / (lum(...worst) + 0.05); // white text against the lightest pixel under the label
      if (ratio < 4.5) low.push(`${b.name} ${ratio.toFixed(2)}:1`);
    }
    await style.evaluate((n) => n.remove());
    check('waypoint labels on the terrain keep 4.5:1 against the lightest pixel beneath them', boxes.length >= 3 && low.length === 0, low.join('; ') || `${boxes.length} labels`);

    // ---- Hazards layer on the live map ----
    const before = await canvasPixels(page);
    await page.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    await settle(page, 900);
    const hz = await canvasPixels(page);
    const note = await page.locator('.live__hazard-note').innerText();
    check('the Live map has a Hazards layer that draws the geometry-derived overlay', gridDiff(before, hz) > 0.001 && await store(page, () => window.__summit.store.get().layers.hazards) === true, `changed cells ${(gridDiff(before, hz) * 100).toFixed(2)} %`);
    check('the Hazards layer states its basis and what it cannot see, in text', /from slope shape only\. Not an avalanche forecast\. Colour: type of ground\. Outline: how serious, not how likely\. Outline: solid most serious, dashed middle, dotted least\./.test(note) && /cannot see/.test(note));
    await page.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();

    // ---- off-route fixes ----
    // The imported fixes below end at 01:00 UTC; the clock is put five minutes after them.
    await page.evaluate(() => window.__summit.store.set({ now: '2027-05-20T01:05:00.000Z' }));
    await importFor(page, 'climber-a', kml(fix('2027-05-20T00:50:00Z', 27.90, 86.80, 5200), fix('2027-05-20T01:00:00Z', 27.90, 86.80, 5210)));
    const off = await row(page, 'climber-a');
    check('a fix 12 km from the route is called off the route line in text', /Off the route line/i.test(off) && /by 1\d\.\d km/.test(off), off.slice(0, 160));
    check('an off-route member gets no section name, plan comparison or arrival projection',
      !/Icefall|Western Cwm|Lhotse/.test(off.replace(/Nearer to .*? than to Everest/, '')) && !/(ahead of|behind) plan/.test(off) && !/arrival, projected/.test(off) && !/Left after projected climb/.test(off));
    check('the turnaround table gives no margin for an off-route member', (await turnRows(page)).some((r) => /Climber A 1\d\.\d km off the route line: is this the right mountain\?.* Arrival not known\./.test(r)));
    await importFor(page, 'climber-a', kml(fix('2027-05-20T01:00:00Z', 86.9279, 27.983, 8500)));
    const swapped = await row(page, 'climber-a');
    check('swapped latitude and longitude are not shown as a place on the route', /Off the route line by [\d,]+ km/.test(swapped) && !/arrival, projected/.test(swapped), swapped.slice(0, 120));

    // ---- emergency flag ----
    await importFor(page, 'climber-a', kml(
      fix('2027-05-20T00:40:00Z', 27.9820, 86.9285, 8430),
      fix('2027-05-20T00:50:00Z', 27.9830, 86.9279, 8500, EMERGENCY),
      fix('2027-05-20T01:00:00Z', 27.9840, 86.9272, 8580, `${EMERGENCY}<Data name="Event"><value>SOS</value></Data><Data name="Text"><value>Need help at the ridge</value></Data>`)));
    const em = await row(page, 'climber-a');
    check('a feed with In Emergency: True shows "Tracker reports emergency" in text', /Tracker reports emergency/i.test(em) && /flag set since 06:35/.test(em), em.slice(0, 200));
    check('the tracker event and message are shown with their time', /Tracker message 06:45: SOS . Need help at the ridge/.test(em));
    check('the map marker names the emergency too', /tracker reports emergency/.test(await page.locator('.tv-mk').nth(1).getAttribute('aria-label')));
    await shot(page, '07-live-emergency.png');

    // ---- holding member away from the camp ----
    await importFor(page, 'base', kml(fix('2027-05-20T00:50:00Z', 27.9820, 86.9285, 8430), fix('2027-05-20T01:00:00Z', 27.9840, 86.9272, 8580)));
    const base = await row(page, 'base');
    check('a holding member whose fixes are high on the route is not described as at Camp 2', !/At Camp 2/.test(base) && /Balcony|South Summit/.test(base) && /fixes are not at that camp/.test(base), base.slice(0, 180));

    // ---- reached the summit, then moving down slowly ----
    const up = [['2027-05-20T00:00:00Z', 27.9737, 86.9291, 7925], ['2027-05-20T00:20:00Z', 27.9795, 86.9300, 8400]];
    const summit = await store(page, () => { const w = window.__summit.store.get().route.waypoints; const s = w.at(-1), h = w.at(-2); return { s: [s.lat, s.lon], h: [h.lat, h.lon] }; });
    const down = [1, 2, 3].map((k) => [`2027-05-20T0${Math.floor((40 + 20 * k) / 60)}:${String((40 + 20 * k) % 60).padStart(2, '0')}:00Z`,
      summit.s[0] + (summit.h[0] - summit.s[0]) * 0.25 * k, summit.s[1] + (summit.h[1] - summit.s[1]) * 0.25 * k, 8849 - 20 * k]);
    await importFor(page, 'lead', kml(...[...up, ['2027-05-20T00:40:00Z', summit.s[0], summit.s[1], 8849], ...down].map((f) => fix(...f))));
    const texts = [];
    for (const iso of ['2027-05-20T00:41:00.000Z', '2027-05-20T01:01:00.000Z', '2027-05-20T01:41:00.000Z']) {
      await page.evaluate((t) => window.__summit.store.set({ now: t }), iso);
      await settle(page, 300);
      texts.push(await row(page, 'lead'));
    }
    check('on the summit and on the way down there is no projected summit arrival',
      texts.every((t, i) => (i < 2 ? /Reached Summit at 06:25/ : /Last fix near Summit: 06:25, 61 min ago/).test(t) && !/arrival, projected/.test(t) && !/(ahead of|behind) plan/.test(t)), texts[1].slice(0, 200));
    check('the turnaround table says the summit was reached and gives no margin', (await turnRows(page)).some((r) => /Lead guide Last fix near Summit: 06:25, 61 min ago, 0 m from it on the map\. No ascent projection/.test(r)));
    await page.getByRole('button', { name: 'Reset clock' }).click();

    // ---- decision log export ----
    await liveTab(page, 'log');
    await page.fill('#live-log-text', 'Real entry by me');
    await page.getByRole('button', { name: 'Add log entry' }).click();
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export log (JSON)' }).click()]);
    const doc = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    const mine = doc.entries.at(-1);
    check('the exported log says its times are the sample scenario clock', doc.clockSource === 'scenario (sample)' && /not the real time/.test(doc.clockNote));
    check('each exported entry is flagged sample or not, and a typed entry keeps the real time',
      doc.entries.slice(0, -1).every((e) => e.sample === (e.enteredBy !== 'tool')) && mine.sample === false && mine.text === 'Real entry by me'
      && Math.abs(Date.parse(mine.wallClockTime) - Date.now()) < 120000 && mine.time.startsWith('2027-05-2'));
    check('the Decision log heading carries the Sample data chip', /Decision log\s*Sample data/i.test(await page.locator('.live__side').innerText()));

    // ---- user state survives a route change ----
    await page.fill('#live-threshold', '35');
    await page.keyboard.press('Tab');
    await liveTab(page, 'pro');
    await page.fill('#live-pro', 'Jet returns Friday 06:00.');
    await page.getByRole('button', { name: 'Clock forward one hour' }).click();
    await settle(page, 200);
    const kept = await store(page, () => { const s = window.__summit.store.get(); return { now: s.now, log: s.scenario.log.length }; });
    await selectRoute(page, 'k2', 'k2-abruzzi');
    await settle(page, 500);
    check('the wind limit is kept on another route', await store(page, () => window.__summit.store.get().thresholdKmh) === 35 && await page.locator('#live-threshold').inputValue() === '35');
    await selectRoute(page, 'everest', 'everest-south-col');
    await settle(page, 500);
    const back = await store(page, () => { const s = window.__summit.store.get(); return { now: s.now, log: s.scenario.log.length, thr: s.thresholdKmh, imported: s.scenario.fixSources?.['climber-a'] }; });
    check('coming back to a route restores its log entries, imported fixes, clock and limit',
      back.log === kept.log && back.now === kept.now && back.thr === 35 && back.imported === 'user'
      && /Real entry by me/.test(await words(page, '.live-log')) && /imported/i.test(await row(page, 'climber-a')), JSON.stringify(back));

    // ---- professional forecast on the Weather tab ----
    await goView(page, 'weather');
    const wx = await words(page);
    check('the pasted professional forecast is shown verbatim on the Weather tab, uninterpreted',
      /Jet returns Friday 06:00\./.test(wx) && /does not read, check or interpret/.test(wx) && !/is not held in this tool/.test(wx));
    check('no console errors or page errors (Live members)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= Live after a non-sample forecast =================
  {
    const { page, errors } = await open(browser);
    await page.route(HOST, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: FIXTURE }));
    await boot(page, 'weather');
    await page.getByRole('button', { name: 'Load live forecast' }).click();
    await page.locator('#view .wx-licence').getByRole('button', { name: /Request forecast for Everest/ }).click();
    await page.waitForFunction(() => window.__summit.store.get().weatherSeries?.sample !== true);
    // The windows of the fixture ended before the scenario clock, so they are only offered with the clock inside it.
    const clock0 = await store(page, () => window.__summit.store.get().now);
    await store(page, () => { const st = window.__summit.store; st.set({ now: new Date(st.get().weatherSeries.timesMs[0]).toISOString() }); });
    const input = page.getByLabel(/wind limit \(km\/h\)$/);
    await input.fill('200');
    await input.press('Tab');
    await settle(page, 400);
    const wxItems = await page.evaluate(() => [...document.querySelectorAll('#view .wx-windows > li')].map((li) => li.innerText.replace(/\s+/g, ' ')));
    const wxLevels = wxItems.map((t) => (t.match(/MODEL AGREEMENT:?\s*(LOW|MODERATE|HIGHER)/i) ?? [])[1]?.toLowerCase()).filter(Boolean);

    await goView(page, 'live');
    await settle(page, 600);
    await openWind(page);
    const noteIn = await words(page, '.live__bandnote');
    await page.evaluate((t) => window.__summit.store.set({ now: t }), clock0);
    await settle(page, 400);
    const band = await page.locator('.live__band').innerText();
    const head = await page.locator('.live__band').innerText();
    const note = await words(page, '.live__bandnote');
    await liveTab(page, 'forecast');
    check('Live: no literal "false" appears after a non-sample forecast is loaded', !/\bfalse\b/.test(await page.locator('#view').innerText()), head.replace(/\n/g, ' '));
    check('Live: the wind heading gives the real span of the loaded series', /Summit wind . 23 hours/i.test(head) && !/5 days/i.test(head), head.replace(/\n/g, ' '));
    check('Live: the wind band and Forecast now both say where the series came from',
      /Loaded forecast/i.test(head) && /Loaded forecast/i.test(await page.locator('.live__side').innerText()) && !/unverified shape/i.test(head) && !/Sample data/i.test(head));
    const liveLevels = [...noteIn.matchAll(/model agreement (low|moderate|higher)/g)].map((m) => m[1]);
    check('Live and Weather give the same candidate windows and agreement level for the same series',
      wxLevels.length >= 1 && liveLevels.join(',') === wxLevels.slice(0, 3).join(','), `weather ${wxLevels.join(',')} | live ${liveLevels.join(',')}`);

    check('Live: with the clock outside the series it says so with full dates', /outside the forecast series/.test(band) && /20\d\d/.test(band), band.split('\n').pop().slice(0, 160));
    const btn = page.getByRole('button', { name: 'Set clock to first forecast step' });
    check('Live: a button offers to set the clock to the first forecast step', await btn.isVisible());
    await btn.click();
    await settle(page, 400);
    const st = await store(page, () => { const s = window.__summit.store.get(); return { now: Date.parse(s.now), t0: s.weatherSeries.timesMs[0], min: Number(document.getElementById('live-clock').min), max: Number(document.getElementById('live-clock').max) }; });
    check('the clock moves to the first forecast step and Forecast now has data', st.now === st.t0 && /Forecast step/.test(await page.locator('.live-fc').innerText()) && !/No data/.test(await page.locator('.live-fc').innerText()));
    check('the slider then covers the forecast series, not a year', st.max - st.min <= 24 * 3600000 && await btn.isHidden(), `${((st.max - st.min) / 3600000).toFixed(0)} h`);
    check('the clock shows its date with month and year once away from the scenario date',
      /20\d\d/.test(await page.locator('.live-clock__out').innerText()) && /20\d\d/.test(await page.locator('#clock').innerText()), await page.locator('#clock').innerText());
    const turn = await page.locator('.live-turn__count').innerText();
    check('the turnaround countdown is in days, not a five-digit hour count, when the clock is far from the plan date', /days (until|past)/.test(turn) && !/\d{4,}:\d\d/.test(turn), turn.replace(/\n/g, ' '));
    await shot(page, '07-live-after-live-forecast.png');
    check('no console errors or page errors (Live after live forecast)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= 3D view =================
  {
    const { page, errors } = await open(browser);
    await boot(page, 'view3d');
    await settle(page, 800);
    const text = await page.locator('#view').innerText(), whole = await words(page, '#view .v3d__note');
    check('3D view: the strip says in view what the line is and how sure the waypoint positions are, and the notes say it in full', /Route mapped, \u00a9 OpenStreetMap contributors/.test(text) && /Positions 9 sourced/.test(text) && /Route line mapped in OpenStreetMap \(\u00a9 OpenStreetMap contributors\)/.test(whole) && /Waypoint positions: 9 sourced \(not surveyed\)\./.test(whole));
    check('3D view: time buttons are not called Dawn or Sunset, and the basis is in text',
      /Low sun, morning/i.test(text) && /Low sun, evening/i.test(text) && !/\bDawn\b/.test(text) && /above a flat horizon, not sunrise and sunset/.test(text));
    await page.click('#view [data-seg="sight"]');
    const results = [];
    for (const [a, b] of [['c1', 'c3'], ['c4', 'balcony'], ['south-summit', 'hillary-step'], ['c1', 'c2']]) {
      await page.selectOption('#v3d-los-a', a);
      await page.selectOption('#v3d-los-b', b);
      await settle(page, 300);
      const t = (await page.locator('#view .v3d-los__result').innerText()).replace(/\s+/g, ' ');
      const clearance = Number((t.match(/Lowest clearance\s*([+\u2212])([\d,]+) m/) ?? []).slice(1).join('').replace('\u2212', '-').replace(',', ''));
      // The allowance the result itself says it used (a finer file says so on its own line).
      const used = Number((t.match(/Allowance used\s*\u00b1([\d,]+) m/) ?? [])[1]?.replace(',', ''));
      results.push({ pair: `${a}-${b}`, clearance, used, settled: !/not settled/i.test(t), blockedWord: /NOT BLOCKED/i.test(t) });
    }
    // What a result is weighed against comes from core losAllowance. Everest is on a finer file
    // and every line on it is weighed against the 30 m model's 122 m, measured or not.
    const pms = await page.evaluate(async () => {
      const T = await import(new URL('core/terrain.js', document.baseURI).href);
      const la = T.losAllowance(window.__summit.store.get().terrain);
      return { measured: la.heightsM, fill: la.settleM };
    });
    check(`line of sight: every result names the allowance it used, \u00b1${pms.fill} m, never the \u00b1${pms.measured} m of a height`,
      results.length === 4 && pms.fill === 122 && results.every((r) => r.used === pms.fill), results.map((r) => `${r.pair} \u00b1${r.used}`).join('; '));
    const thin = results.filter((r) => Number.isFinite(r.clearance) && Math.abs(r.clearance) <= r.used);
    check('line of sight: any clearance inside the allowance the result used reads Not settled, in either direction',
      thin.length >= 1 && thin.every((r) => !r.settled && !r.blockedWord), results.map((r) => `${r.pair} ${r.clearance} \u00b1${r.used} ${r.settled ? 'settled' : 'not settled'}`).join('; '));
    const beyond = results.filter((r) => Number.isFinite(r.clearance) && Math.abs(r.clearance) > r.used);
    check('line of sight: a clearance beyond the allowance the result used is not called Not settled', beyond.every((r) => r.settled), beyond.map((r) => `${r.pair} ${r.clearance} \u00b1${r.used}`).join('; ') || 'none beyond');
    check('no console errors or page errors (3D view)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= Hazards: what is left out =================
  {
    const { page, errors } = await open(browser);
    await boot(page, 'hazards');
    await settle(page, 600);
    const text = await words(page);
    check('Hazards: says the summit-day share and rescue ceiling are not shown for lack of a sourced value', /Not shown here/.test(text) && /no sourced value/.test(text) && !/76\.5/.test(text));
    check('no console errors or page errors (Hazards)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= phone and landscape: the panels scroll, the page does not =================
  for (const [w, h, name] of [[390, 844, 'phone'], [844, 390, 'landscape']]) {
    const { page, errors } = await open(browser, { width: w, height: h });
    await boot(page, 'weather');
    await settle(page, 500);
    const m0 = await page.evaluate(() => {
      const s = document.querySelector('.sheet').getBoundingClientRect(), b = document.querySelector('.sheet__body');
      b.scrollTop = 1e6;
      return { page: document.documentElement.scrollHeight - innerHeight, wide: document.documentElement.scrollWidth - innerWidth, sheet: s.height / innerHeight, scrolls: b.scrollTop > 0 };
    });
    check(`${name} ${w}x${h}: Weather is in a sheet that scrolls, the page itself does not, and the sheet has most of the height`, m0.page <= 1 && m0.wide <= 1 && m0.scrolls && m0.sheet > 0.6, JSON.stringify(m0));
    for (const v of ['live', 'hazards', 'view3d']) {
      await goView(page, v);
      await settle(page, 700);
      const g = await page.evaluate(() => ({ overflowX: document.documentElement.scrollWidth - innerWidth, canvasH: document.querySelector('#view canvas.tv__canvas')?.getBoundingClientRect().height ?? 0, viewH: document.getElementById('view').scrollHeight }));
      check(`${name}: ${v} has no sideways overflow and keeps a usable terrain view`, g.overflowX <= 1 && g.canvasH >= 200, `canvas ${Math.round(g.canvasH)} px, overflow ${g.overflowX}`);
    }
    await shot(page, `07-${name}-view3d.png`);
    check(`no console errors or page errors (${name})`, errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= how sure the positions are, on routes that are not all verified =================
  {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'live');
    const seen = () => page.evaluate(() => {
      const tv = document.querySelector('#view .tv');
      const cap = document.querySelector('#view .tv__caption');
      return {
        // On Live and Hazards the caption is the credit strip: what it shows closed, and what it opens to.
        shown: [...cap.querySelectorAll('.strip__part')].filter((n) => n.getBoundingClientRect().height > 0).map((n) => n.textContent).join(' | '),
        caption: [...cap.querySelectorAll('.tv__caption-text > *')].map((n) => n.textContent).join(' | '), open: cap.open,
        line: tv.dataset.routeLine, links: tv.dataset.straightLinks, labels: [...tv.querySelectorAll('.tv-link')].filter((n) => !n.hidden).map((n) => n.textContent),
        marks: Object.fromEntries([...tv.querySelectorAll('.tv-wp')].map((n) => [n.dataset.wp, n.dataset.mark])), ring: Boolean(cap.querySelector('.tv__caption-ring')),
        list: [...cap.querySelectorAll('.tv__wplist li')].map((n) => n.textContent),
      };
    });
    await selectRoute(page, 'k2', 'k2-abruzzi');
    await settle(page, 600);
    const k2 = await seen();
    check('K2 / Live: the unopened caption says the line is mapped and gives sourced, unverified and not placed counts; Camp 3 is not drawn; nothing straight is drawn',
      !k2.open && /Route mapped, \u00a9 OpenStreetMap/.test(k2.shown) && /Positions 4 sourced, 2 unverified, 1 not placed/.test(k2.shown) && /Route line mapped in OpenStreetMap/.test(k2.caption) && /Waypoint positions: 4 sourced \u00b7 2 unverified \(dashed ring\) \u00b7 1 not placed/.test(k2.caption) && k2.ring
        && k2.marks.c4 === 'unverified' && !('c3' in k2.marks) && k2.marks.bc === 'sourced' && k2.line === 'mapped' && k2.links === '0' && k2.labels.length === 0, JSON.stringify(k2.marks));
    await selectRoute(page, 'gasherbrum-i', 'gasherbrum-i-japanese-couloir');
    await settle(page, 600);
    const g1 = await seen(), low = /Terrain model is low at the summit: 8,012 m, listed 8,080 m/;
    check('Gasherbrum I / Live: the caption says in view that the terrain model is low at the summit, with both heights, and the list says why it is drawn',
      low.test(g1.shown) && low.test(g1.caption) && g1.list.some((t) => /^Summit .*position sourced .*; drawn from its cited position although the terrain model is low at this point \(terrain 8,012 m, listed 8,068\u20138,080 m\)/.test(t)), g1.list.at(-1));
    await selectRoute(page, 'broad-peak', 'broad-peak-west-face');
    for (const view of ['live', 'hazards', 'view3d']) {
      await goView(page, view);
      await settle(page, 600);
      const said = await page.evaluate(() => { const e = document.querySelector('#view .tv-wp[data-wp="summit"]'); return { label: e.textContent, name: e.getAttribute('aria-label'), page: document.querySelector('#view').textContent }; });
      const words = 'Sources disagree on which top is the main summit: two points 405 m apart.';
      check(`Broad Peak / ${view}: the summit\u2019s label, its name and the page say that the sources disagree`, /one of two points, 405 m apart/.test(said.label) && said.name.includes(words) && said.page.includes(words.slice(0, -1)), said.name);
    }
    await goView(page, 'live');
    await selectRoute(page, 'makalu', 'makalu-nw-ridge');
    for (const view of ['live', 'hazards', 'view3d', 'replay']) {
      await goView(page, view);
      if (view === 'replay' && !await page.locator('#view .tv').count()) continue; // no case for this peak
      await settle(page, 600);
      const mk = await seen();
      check(`Makalu / ${view}: the summit is drawn, no line is drawn, and the words say there is no mapped line`,
        'summit' in mk.marks && mk.line === 'none' && mk.links === '0' && /No mapped line for this route/.test(await page.locator('#view').innerText()), JSON.stringify(mk.marks));
      if (view === 'live') check('Makalu / Live: the list names the page the summit was read on and how far away the other source puts it',
        !/Terrain model is low/.test(mk.shown) && mk.list.some((t) => /^Summit .*position sourced\. Source: the page en\.wikipedia\.org\/wiki\/Makalu.*OpenStreetMap, puts the summit 196 m away, so this position is not marked verified/.test(t)), mk.list.at(-1));
    }
    await goView(page, 'plan');
    await page.locator('button', { hasText: /^Simulate this plan/ }).first().click();
    await settle(page, 1200);
    const plan = await seen();
    check('Makalu / Plan: the straight link between two placed waypoints is drawn and labelled as not the route', plan.links === '1' && plan.labels.join() === 'straight link, not the route' && /Dashed: straight link, not the route/.test(plan.caption), JSON.stringify(plan.labels));
    await shot(page, '07-plan-makalu.png');
    check('no console errors or page errors (positions)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }
});
