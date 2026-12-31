// What a forecast does not say, on the page itself: hours without data, a model that falls silent, an old fetch, a
// limit nobody set, windows that are over, a turnaround on the next day, oxygen nobody entered. Desktop first, then the
// docked panels and phones. Every request to the forecast host is answered here; nothing is loaded from the network.
import { BASE, check, open, boot, goView, words, settle, liveTab, openWind, cameraStill, selectRoute, shot, strayValues, run } from './lib.js';

const H = 3600000, HOST = '**://api.open-meteo.com/**', MODELS = ['ecmwf_ifs025', 'ncep_gfs_seamless', 'dwd_icon_seamless'];
const T0 = Date.parse('2027-05-18T00:00:00Z');
const tidy = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** An Open-Meteo answer; wind(model, i) in km/h or null for no data. */
function answer({ t0 = T0, n = 96, wind = () => 30 } = {}) {
  const hourly = { time: Array.from({ length: n }, (_, i) => new Date(t0 + i * H).toISOString().slice(0, 16)) }, hourly_units = {};
  for (const m of MODELS) for (const [hpa, z] of [[250, 10900], [300, 9600], [400, 7500], [500, 5850], [600, 4400], [700, 3150]]) {
    const put = (k, unit, f) => { hourly[`${k}_${hpa}hPa_${m}`] = Array.from({ length: n }, (_, i) => (wind(m, i) === null ? null : f(i))); hourly_units[`${k}_${hpa}hPa_${m}`] = unit; };
    put('wind_speed', 'km/h', (i) => wind(m, i)); put('wind_direction', '\u00b0', () => 280); put('temperature', '\u00b0C', () => -25); put('geopotential_height', 'm', () => z);
  }
  return JSON.stringify({ latitude: 27.99, longitude: 86.92, elevation: 8849, utc_offset_seconds: 0, hourly, hourly_units });
}
const GOOD = answer(), DROPOUT = answer({ wind: (m, i) => (m.startsWith('ncep') ? (i < 24 ? 95 : null) : 30) });

const store = (page, fn, arg) => page.evaluate(fn, arg);
const setNow = async (page, ms) => { await page.evaluate((t) => window.__summit.store.set({ now: t }), new Date(ms).toISOString()); await settle(page, 400); };
const chip = (page) => page.evaluate(() => { const c = document.getElementById('sample-chip'); return Boolean(c) && !c.hidden; });
/** Loads a forecast through the page's own button. */
async function load(page, body) {
  await page.unroute(HOST).catch(() => {});
  await page.route(HOST, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body }));
  await goView(page, 'weather');
  await page.evaluate(() => { window.__before = window.__summit.store.get().weatherSeries; });
  await page.getByRole('button', { name: /^Load live forecast|^Reload/ }).first().click();
  const ask = page.locator('#view .wx-licence').getByRole('button', { name: /Request forecast/ });
  if (await ask.isVisible().catch(() => false)) await ask.click();
  await page.waitForFunction(() => window.__summit.store.get().weatherSeries !== window.__before);
  await settle(page, 400);
}
const wxLimit = (page) => page.locator('#view .wx-threshold__field input');
const setLimit = async (page, v) => { await wxLimit(page).fill(v === null ? '' : String(v)); await wxLimit(page).press('Tab'); await settle(page, 300); };
const wxPart = (page, id) => page.click(`#view [data-seg="${id}"]`);
const planPart = (page, id) => page.click(`#view .pl-editbar [data-seg="${id}"]`);
const planResult = (page, id) => page.click(`#view .pl-restabs [data-seg="r-${id}"]`);
const simulate = async (page) => { await page.getByRole('button', { name: /^Simulate/ }).first().click(); await settle(page, 700); };
const wide = (page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.getElementById('view').scrollWidth) - document.documentElement.clientWidth);
/** Whether the first element holding re is drawn whole inside the window once scrolled to. */
const readable = (page, sel, re) => page.evaluate(async ([q, src]) => {
  const e = [...document.querySelectorAll(q)].find((n) => new RegExp(src).test(n.textContent) && n.getClientRects().length);
  if (!e) return false;
  e.scrollIntoView({ block: 'center' });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const b = e.getBoundingClientRect(), top = document.elementFromPoint(b.left + Math.min(20, b.width / 2), b.top + b.height / 2);
  return b.left >= -1 && b.right <= innerWidth + 1 && b.height > 0 && Boolean(top) && (e.contains(top) || top.contains(e));
}, [sel, re.source]);

/** One part of the script: what stops it is one failed check, and the next part still runs. */
const part = async (fn) => { try { await fn(); } catch (e) { check('this part ran to the end', false, String(e.message).slice(0, 200)); } };

run('what a forecast does not say', async (browser) => {
  // ================= a full forecast: nothing new is said =================
  await part(async () => {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await page.clock.install({ time: new Date(T0 + 2 * H) });
    await boot(page, 'weather');
    await load(page, GOOD);
    await setLimit(page, 50);
    await setNow(page, T0 + 6 * H);
    const text = await words(page), source = await page.locator('#view .wx-source').innerText();
    check('good data: one window, no word of a silent model, an old forecast or missing hours', /1 candidate window/.test(text) && !/no data from|Old forecast|is not known|one model only|over and not listed/.test(text));
    await goView(page, 'live'); await settle(page, 600); await openWind(page);
    check('good data: Live says nothing of that kind either', !/no data|Old forecast|is not known|one model only/i.test(await page.locator('.live__band').innerText()));
    check('good data: no stray "null" beside the source', !/\bnull\b|\bfalse\b/.test(source));
    check('no console or page errors (good data)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.context().close();
  });

  // ================= 3, 6, 2: a silent model, an old forecast, a clock without data =================
  await part(async () => {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await page.clock.install({ time: new Date(T0 + 4 * H) });
    await boot(page, 'weather');
    await load(page, DROPOUT);
    await setLimit(page, 50);
    await setNow(page, T0 + 6 * H);
    const wx = tidy(await words(page));
    check('3 Weather: a model over the limit that falls silent opens no window', /No candidate window|0 candidate windows/i.test(wx) && await page.locator('#view .wx-windows > li').count() === 0);
    check('3 Weather: the silent model is named, with its last value and when', /NOAA GFS has no data from .*? on, so no candidate window is given there, although the other models are at or below the limit\. Last value before that: 95 km\/h for /.test(wx), wx.match(/NOAA GFS has[^.]*\./)?.[0]);
    await shot(page, '25-weather-silent.png');
    const src = tidy(await page.locator('#view .wx-source').innerText());
    check('6 Weather: the forecast has its date and its age', /fetched 18 May (2027 )?04:00 UTC, just now/.test(src), src.slice(0, 200));
    check('6 Weather: what is still sample is listed from what is loaded', /Still sample data: plan, 5 team positions and clock\./.test(src), src.slice(0, 260));
    await goView(page, 'live'); await settle(page, 600); await openWind(page);
    const band = tidy(await page.locator('.live__band').innerText());
    check('3 Live: no window and the silent model named', !/[1-9] candidate window/.test(band) && /NOAA GFS has no data from/.test(tidy(await words(page, '.live__band'))) && await page.locator('.live__chart .band-chart__period').count() === 0, band.slice(0, 260));
    await page.clock.fastForward(3 * 24 * H);
    await settle(page, 600);
    await liveTab(page, 'forecast');
    const fc = tidy(await page.locator('.live__side').innerText());
    check('6 Live: three days later the same page says so, in strong words, untouched', /fetched 18 May (2027 )?04:00 UTC, 3 days ago/.test(fc) && /Old forecast\. It is not the weather as now expected/.test(fc), fc.slice(0, 200));
    await shot(page, '25-live-old.png');
    await setNow(page, T0 + 200 * H);
    const past = tidy(await page.locator('.live-fc').innerText());
    check('2 Live: past the end of the forecast every place says No data, and no figure', (past.match(/No data/g) ?? []).length >= 3 && !/\d+\u2013\d+ \d/.test(past.split('CHILL')[1] ?? ''), past.slice(0, 240));
    await goView(page, 'weather'); await settle(page, 300); await wxPart(page, 'profile').catch(() => {});
    const prof = tidy(await words(page));
    check('2 Weather: past the end the route profile has no data, not the first step', /No data for .*the forecast runs from/.test(prof) && !/first forecast step is shown instead/.test(prof));
    check('no console or page errors (silent model, old forecast)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.context().close();
  });

  // ================= 6: windows that are over =================
  await part(async () => {
    const { page } = await open(browser, { width: 1440, height: 900 });
    await page.clock.install({ time: new Date(T0) });
    await boot(page, 'weather');
    await load(page, answer({ wind: (m, i) => ((i > 5 && i < 20) || i > 60 ? 30 : 80) }));
    await setLimit(page, 50);
    await setNow(page, T0 + 2 * H);
    check('6 two windows ahead are both offered', await page.locator('#view .wx-windows > li').count() === 2);
    await setNow(page, T0 + 40 * H);
    const t = tidy(await words(page));
    check('6 a window that ended before the clock is not offered, and said to be over', await page.locator('#view .wx-windows > li').count() === 1 && /1 earlier window is over and not listed/.test(t));
    await page.context().close();
  });

  // ================= 4 and 5: the limit and the sample sign =================
  await part(async () => {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'live'); await settle(page, 500);
    const live = async () => tidy(await words(page, '.live__band'));
    check('4 Live: the first limit is called a sample limit, never yours', /Sample limit/.test(await live()) && !/your limit|your 50/i.test(await live()), (await live()).match(/Sample limit[^.]{0,40}/)?.[0]);
    await goView(page, 'weather');
    check('4 Weather: the same', !/your (wind )?(threshold|limit) (of )?50|your 50/i.test(tidy(await words(page))) && /sample limit/i.test(tidy(await words(page))));
    await setLimit(page, null);
    check('4 an emptied limit is empty in the store, with no window and the reason in words', await store(page, () => window.__summit.store.get().thresholdKmh) === null
      && await page.locator('#view .wx-windows > li').count() === 0 && /No wind limit is set, so no candidate windows are looked for/.test(await words(page)));
    await goView(page, 'live'); await settle(page, 400);
    check('4 Live shows it empty too, and says so', await page.locator('#live-threshold').inputValue() === '' && /No wind limit is set/.test(await live()));
    await selectRoute(page, 'k2', 'k2-abruzzi'); await settle(page, 500);
    check('4 it stays empty on another route', await store(page, () => window.__summit.store.get().thresholdKmh) === null && await page.locator('#live-threshold').inputValue() === '');
    await selectRoute(page, 'everest', 'everest-south-col'); await settle(page, 600);
    await openWind(page);
    await page.fill('#live-threshold', '50'); await page.keyboard.press('Tab'); await settle(page, 300);
    check('4 once entered it is "your limit", the same figure too', /Your limit/.test(await live()) && !/sample limit/i.test(await live()));

    // A team and plan of the person's own, a loaded forecast and a limit of their own: nothing sample is left.
    await store(page, () => {
      const s = window.__summit.store.get(), sc = s.scenario;
      window.__summit.store.set({ scenario: { ...sc, plan: { ...sc.plan, sample: false }, team: sc.team.map((m) => ({ ...m, entered: true })), fixes: {}, log: [] } });
    });
    await load(page, GOOD);
    check('5 with nothing sample on the screen the sign is off', !await chip(page));
    // As after entering a team of one's own, which is where the sign goes off in every version.
    await store(page, () => window.__summit.store.set({ sampleData: false })); await settle(page, 200);
    await page.getByRole('button', { name: /Return to sample forecast/ }).click(); await settle(page, 300);
    check('5 back to the sample forecast the sign is on again', await chip(page));
    check('no console or page errors (limit, sample sign)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.context().close();
  });

  // ================= 1, 2, 7, 8: the plan =================
  await part(async () => {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await page.clock.install({ time: new Date(T0) });
    await boot(page, 'live');
    await selectRoute(page, 'everest', 'everest-north-col'); // lists hours for every leg, so it has an expected arrival
    await settle(page, 500);
    await goView(page, 'plan');
    await planPart(page, 'push');
    const set = async (label, v) => { await page.getByLabel(label).fill(v); await page.getByLabel(label).press('Tab'); await settle(page, 200); };
    await set('Push start (local time)', '00:00'); await set('Turnaround (local time)', '13:00');
    check('7 an ordinary turnaround asks nothing', !/Is that what you mean/.test(await page.locator('#view [data-pane="push"]').innerText()));
    const start = await store(page, () => { const v = JSON.parse(localStorage.getItem('summit8000.plans.v1') ?? 'null'); return JSON.stringify(v).match(/"startDate":"([\d-]+)"/)?.[1] ?? null; });
    const summitDay = await page.getByLabel('Summit day', { exact: true }).evaluate((s) => Number(s.selectedOptions[0].textContent.match(/\d+/)[0]));
    const day = Date.parse(`${start}T00:00:00Z`) + (summitDay - 1) * 24 * H - 8 * H; // midnight at the start, UTC+8
    // Values for the day before and the first two hours of the push; the time stamps run on.
    await load(page, answer({ t0: day - 24 * H, n: 96, wind: (m, i) => (i < 27 ? 30 : null) }));
    await setLimit(page, 50);
    await goView(page, 'plan'); await planPart(page, 'wind');
    const pane = tidy(await page.locator('#view [data-pane="wind"]').innerText());
    check('1 Plan, Wind: the hours of the push that have wind are counted, as in the results', /wind for 2 of 9 hours; the rest is not known/.test(pane), pane.slice(0, 300));
    check('6 Plan, Wind: the forecast has its date and age', /fetched \d+ \w+ (\d{4} )?\d\d:\d\d UTC, just now/.test(pane));
    await simulate(page); await planResult(page, 'summit');
    const wx = tidy(await page.locator('#view .pl-wx').innerText());
    check('1 Plan results: the hours known stand above the figure and beside it (here to the latest arrival, 9 h)', (wx.match(/wind for 2 of 9 hours; the rest is not known/gi) ?? []).length >= 2, wx.slice(0, 300));
    check('2 Plan results: no wind at the expected arrival, and why', /AT THE EXPECTED SUMMIT ARRIVAL No data the forecast ends before the expected arrival/i.test(wx), wx.match(/AT THE EXPECTED[^.]{0,90}/i)?.[0]);
    await shot(page, '25-plan-part.png');
    await planResult(page, 'play');
    await page.getByRole('button', { name: 'Play on terrain' }).click().catch(() => {}); await settle(page, 600);
    check('1 Playback says it too', /wind over the push for 2 of 9 hours/i.test(tidy(await words(page, '#view .pl-dock'))), tidy(await words(page, '#view .pl-dock')).slice(0, 300));
    await page.getByRole('button', { name: /^Stop/ }).first().click().catch(() => {});

    // 7
    await planPart(page, 'push'); await set('Push start (local time)', '06:00'); await set('Turnaround (local time)', '05:00');
    const q = tidy(await page.locator('#view [data-pane="push"]').innerText());
    check('7 a turnaround before the start is dated the next day and asked about', /05:00, is before the start, 06:00\. It is read as 05:00 the next day, \d+ \w+: 23 hours after the start\. Is that what you mean\?/.test(q), q.slice(-260));
    await simulate(page); await planResult(page, 'summit');
    const margin = tidy(await page.locator('#view .pl-margin').innerText());
    check('7 the margin has the date beside it, and the question', /the turnaround time, 05:00 on \d+ \w+/.test(margin) && await page.locator('#view .pl-results [data-turn-question], #view [data-turn-question]').count() >= 1, margin.slice(0, 200));
    await shot(page, '25-plan-turnaround.png');

    // 8
    await planPart(page, 'team');
    await page.getByRole('button', { name: 'Uses supplemental oxygen' }).first().click(); await settle(page, 200);
    const flow = page.getByLabel('Flow while climbing (L/min)');
    check('8 oxygen starts with empty fields', await flow.inputValue() === '' && await page.getByLabel('Flow while sleeping (L/min)').inputValue() === '' && await page.getByLabel(/Bottle 1/).first().inputValue() === '');
    await simulate(page);
    const why = tidy(await words(page));
    check('8 the plan asks for them and does not run', /Not simulated: 3 entries need attention/.test(why), why.match(/Not simulated[^.]*\./)?.[0]);
    await page.getByLabel(/Bottle 1/).first().fill('1200'); await page.getByLabel(/Bottle 1/).first().press('Tab');
    await flow.fill('0'); await flow.press('Tab');
    await page.getByLabel('Flow while sleeping (L/min)').fill('0'); await page.getByLabel('Flow while sleeping (L/min)').press('Tab');
    await simulate(page);
    const zero = tidy(await words(page));
    check('8 a flow of 0 gives no litres left: not worked out, and why', !/oxygen remaining at the end\s+1,200/i.test(zero) && /no oxygen flow is entered for this member/.test(zero));
    check('no stray values', (await strayValues(page)).length === 0, (await strayValues(page)).slice(0, 3).join(' | '));
    check('no console or page errors (plan)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.context().close();
  });

  // ================= 9: a range from fewer models says so, with no limit set =================
  await part(async () => {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await page.clock.install({ time: new Date(T0) });
    await boot(page, 'weather');
    await load(page, answer({ wind: (m, i) => (m.startsWith('ncep') && i >= 6 && i < 12 ? null : m.startsWith('ncep') ? 80 : 30) }));
    await setLimit(page, null);
    await setNow(page, T0 + 8 * H); // 13:45 NPT
    const NAMED = /Range from 2 of 3 models: NOAA GFS has no data for [^.]*13:45/;
    check('9 Weather, no limit: the hours without the model are named under the chart', /NOAA GFS has no data from .*11:45 NPT to .*16:45 NPT: the range and median there are from the other models/.test(tidy(await page.locator('#view .wx-chart__fewer').innerText().catch(() => ''))));
    await wxPart(page, 'pressure');
    check('9 Weather: they stay under the chart with another tab open', await readable(page, '.wx-chart__fewer', /NOAA GFS has no data from/));
    await shot(page, '25-weather-fewer.png');
    check('9 Weather: the route profile and the pressure name it for their hour', NAMED.test(tidy(await words(page, '#view'))));
    await goView(page, 'live'); await settle(page, 600); await openWind(page);
    const band = tidy(await page.locator('.live__band').innerText());
    check('9 Live, no limit: beside the figure and in words', /median 30, for 13:45 \u00b7 2 of 3 models/.test(band) && NAMED.test(band), band.slice(0, 420));
    check('9 Live: the credit does not run under the clock buttons', await page.evaluate(() => {
      const a = document.querySelector('.live__band .live__attribution').getBoundingClientRect();
      return [...document.querySelectorAll('.live-clock__row button')].every((b) => { const r = b.getBoundingClientRect(); return a.right <= r.left || a.left >= r.right || a.bottom <= r.top || a.top >= r.bottom; });
    }));
    check('9 Live: only the models behind the figure are listed for it', /2 models: ecmwf_ifs025, dwd_icon_seamless\./.test(band), band.match(/\d models:[^.]*\./)?.[0]);
    await liveTab(page, 'forecast');
    check('9 Live: Forecast now names it too', NAMED.test(tidy(await page.locator('.live__side').innerText())));
    await page.locator('#view').getByRole('button', { name: 'Wind', exact: true }).first().click(); await settle(page, 300);
    const label = tidy(await page.locator('#view .tv__wind').innerText());
    check('9 Live: the wind on the map has its hour and says how many models', /Summit wind for 13:45, 2 of 3 models from 280\u00b0 \u00b7 30 km\/h/.test(label), label);
    await cameraStill(page);
    check('9 Live: with the longer wind panel the summit is still in the picture, clear of it', await page.evaluate(() => {
      const top = document.querySelector('.live__band').getBoundingClientRect().top;
      return [...document.querySelectorAll('.tv-wp')].some((e) => /Summit/.test(e.textContent) && e.getClientRects().length && e.getBoundingClientRect().bottom < top && e.getBoundingClientRect().top > 60);
    }));
    await shot(page, '25-live-fewer.png');
    await liveTab(page, 'log');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export log (JSON)' }).click()]);
    const log = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString());
    check('9 the exported log holds no forecast figure, and every entry its time', !/km\/h|windKmh/.test(log) && JSON.parse(log).entries.every((e) => Number.isFinite(Date.parse(e.time))));
    await setNow(page, T0 + 14 * H);
    const back = tidy(await page.locator('.live__band').innerText());
    check('9 Live: at an hour with every model nothing is said of that hour', !/2 of 3 models/.test(back) && !/2 of 3/.test(await page.locator('#view .tv__wind').innerText()), back.slice(0, 120));
    check('no console or page errors (fewer models)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await page.context().close();
    for (const [width, height, url] of [[390, 844, null], [375, 667, null], [1280, 320, `${BASE}summit8000/?embed=panel&panel=bottom&bridge=none#/live`], [420, 860, `${BASE}summit8000/?embed=panel&panel=right&bridge=none#/live`]]) {
      const o = await open(browser, { width, height }), p = o.page, at = `${width}x${height}${url ? ' panel' : ''}`;
      await p.clock.install({ time: new Date(T0) });
      if (url) { await p.goto(url); await p.evaluate(() => window.__summit.ready); } else await boot(p, 'live');
      await settle(p, 500);
      await p.evaluate(async (body) => {
        const W = await import(new URL('core/weather.js', document.baseURI).href), s = W.parseOpenMeteo(JSON.parse(body));
        window.__summit.store.set({ weatherSeries: { ...s, meta: { ...s.meta, fetchedAt: new Date().toISOString() } }, thresholdKmh: null, thresholdIsSample: false, now: new Date(s.timesMs[8]).toISOString() });
      }, answer({ wind: (m, i) => (m.startsWith('ncep') && i >= 6 && i < 12 ? null : 30) }));
      await settle(p, 500);
      if (!url) {
        const more = p.getByRole('button', { name: 'Raise the panel' });
        for (let k = 0; k < 2 && await more.isEnabled(); k++) { await more.click(); await settle(p, 300); }
        await openWind(p); await settle(p, 300);
      }
      if (width === 420) await p.click('#view [data-seg="forecast"]').catch(() => {});
      await settle(p, 300);
      check(`9 ${at}: the missing model can be read`, await readable(p, width === 420 ? '.live__side p' : '.live__band .live__bandshort', NAMED));
      check(`9 ${at}: nothing is wider than the window, no errors`, await wide(p) <= 1 && o.errors.length === 0, `${await wide(p)} px ${o.errors.slice(0, 1)}`);
      await shot(p, `25-fewer-${width}.png`);
      await o.context.close();
    }
  });

  // ================= docked panels =================
  for (const panel of ['left', 'bottom', 'right']) {
    const size = panel === 'bottom' ? { width: 1280, height: 320 } : { width: 420, height: 860 };
    const { page, errors } = await open(browser, size);
    await page.clock.install({ time: new Date(T0) });
    await page.goto(`${BASE}summit8000/?embed=panel&panel=${panel}&bridge=none#/weather`);
    await page.evaluate(() => window.__summit.ready); await settle(page, 700);
    // A panel shows its own view; the forecast is put in the shared store as its own loader does.
    await page.evaluate(async (body) => {
      const W = await import(new URL('core/weather.js', document.baseURI).href), s = W.parseOpenMeteo(JSON.parse(body));
      window.__summit.store.set({ weatherSeries: { ...s, meta: { ...s.meta, fetchedAt: new Date(Date.now() - 3 * 86400000).toISOString() } }, now: s.times?.[6] ?? new Date(s.timesMs[6]).toISOString() });
    }, DROPOUT);
    await settle(page, 700);
    // What each panel draws: the right one the forecast table, the bottom one the wind band, the left one the team.
    if (panel === 'right') await page.click('#view [data-seg="forecast"]').catch(() => {});
    await settle(page, 400);
    const seen = tidy(await page.locator('#view').innerText());
    if (panel === 'left') check('panel left shows no wind figure, so there is nothing to qualify', !/km\/h/.test(seen), seen.slice(0, 120));
    else check(`panel ${panel}: the age and the warning are drawn`, /3 days ago/.test(seen) && /Old forecast/.test(seen), seen.slice(0, 300));
    if (panel === 'bottom') {
      check('panel bottom: whose limit it is and the silent model are drawn, and can be reached', /sample limit/i.test(seen) && !/your limit/i.test(seen) && await readable(page, '#view .live__bandshort, #view .live__bandshort *', /NOAA GFS has no data from/), seen.slice(-420));
    }
    check(`panel ${panel}: nothing is wider than the panel`, await wide(page) <= 1, `${await wide(page)} px`);
    check(`panel ${panel}: the sample sign is on`, await store(page, () => window.__summit.store.get().sampleData) === true);
    await shot(page, `25-panel-${panel}.png`);
    check(`panel ${panel}: no errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await page.context().close();
  }

  // ================= phones =================
  for (const [width, height] of [[390, 844], [375, 667]]) {
    const { page, errors } = await open(browser, { width, height });
    await page.clock.install({ time: new Date(T0) });
    await boot(page, 'weather');
    await load(page, DROPOUT);
    await page.clock.fastForward(3 * 24 * H); await settle(page, 500);
    await setNow(page, T0 + 6 * H);
    const at = `${width}x${height}`;
    check(`${at} Weather: the silent model can be read`, await readable(page, '#view p', /NOAA GFS has no data from/));
    check(`${at} Weather: the age and the warning can be read`, await readable(page, '#view .wx-source *', /Old forecast/) && await readable(page, '#view .wx-source__live', /3 days ago.*Still sample data/));
    await shot(page, `25-weather-${width}.png`);
    check(`${at} Weather: nothing is wider than the screen`, await wide(page) <= 1, `${await wide(page)} px`);
    await goView(page, 'live'); await settle(page, 700);
    const more = page.getByRole('button', { name: 'Raise the panel' });
    for (let k = 0; k < 2 && await more.isEnabled(); k++) { await more.click(); await settle(page, 300); }
    await openWind(page); await settle(page, 300);
    const seen = tidy(await page.locator('.live__band').innerText());
    check(`${at} Live: the wind panel says old, whose limit, and which model is silent`, /Old forecast/.test(seen) && /Sample limit/i.test(seen) && /NOAA GFS has no data from/.test(seen), seen.slice(0, 500));
    check(`${at} Live: the silent model can be read`, await readable(page, '.live__band .live__bandshort, .live__band .live__bandshort *', /NOAA GFS has no data from/));
    await shot(page, `25-live-${width}.png`);
    check(`${at} Live: nothing is wider than the screen`, await wide(page) <= 1, `${await wide(page)} px`);
    check(`${at}: no errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
    await page.context().close();
  }
});
