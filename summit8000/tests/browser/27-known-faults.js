// The warning about known faults: not there on sample data; in Live once a track is imported, in Live,
// Plan and Weather with a real forecast; it has no way to close it and is on the screen without
// scrolling on a desk, on phones and in docked panels, in every glass setting.
// It goes, with app/known-faults.js, when the corrected version has passed its retest.
import { check, open, boot, goView, settle, shot, run, APP } from './lib.js';

const WORDS = 'Known faults are being fixed. Do not rely on this for a real climb: use the tracker\u2019s own service and a full forecast.';
const seen = (page) => page.evaluate(() => {
  const n = [...document.querySelectorAll('.known-faults')].filter((e) => e.getClientRects().length);
  if (n.length !== 1) return { n: n.length };
  const r = n[0].getBoundingClientRect();
  const at = (x, y) => n[0].contains(document.elementFromPoint(x, y));
  return { n: 1, text: n[0].textContent, buttons: n[0].querySelectorAll('button, a').length,
    whole: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && at(r.left + 8, r.top + 6) && at(r.right - 8, r.bottom - 6) && at((r.left + r.right) / 2, (r.top + r.bottom) / 2), r: [r.left, r.top, r.right, r.bottom].map(Math.round) };
});
const good = (s) => s.n === 1 && s.text === WORDS && s.buttons === 0 && s.whole;
const real = (page) => page.evaluate(() => { const st = window.__summit.store, w = st.get().weatherSeries; st.set({ weatherSeries: { ...w, sample: false, meta: { ...(w.meta ?? {}), sample: false, source: 'test' } } }); });
const sampleAgain = (page) => page.evaluate(() => { const st = window.__summit.store; st.set({ weatherSeries: st.get().scenario.forecast }); });

run('known faults', async (browser) => {
  for (const [width, height, phone] of [[1440, 900], [1280, 720], [390, 844, true], [375, 667, true]]) {
    const at = `${width}x${height}`;
    const { page, context, errors } = await open(browser, { width, height });
    await boot(page, 'live');
    await settle(page, 400);
    check(`${at}: sample data brings no warning`, (await seen(page)).n === 0);

    const fixes = await page.evaluate(() => { const s = window.__summit.store.get(), t = Date.parse(s.now), a = s.route.waypoints.find((x) => x.id === 'c3'); return JSON.stringify({ type: 'FeatureCollection', features: [40, 20, 5].map((m, i) => ({ type: 'Feature', properties: { time: new Date(t - m * 60000).toISOString() }, geometry: { type: 'Point', coordinates: [a.lon, a.lat + i * 1e-4, 7200 + i * 5] } })) }); });
    if (phone) { await page.locator('.sheet__grip').focus(); await page.keyboard.press('End'); await settle(page, 300); }
    await page.getByRole('button', { name: 'Import tracker' }).click();
    await page.fill('#live-imp-text', fixes);
    await page.getByRole('button', { name: 'Import fixes' }).click();
    await settle(page, 500);
    const a = await seen(page);
    check(`${at}: an imported track brings it in Live, whole and in view, with nothing to close it`, good(a), JSON.stringify(a));
    if (phone) {
      await page.locator('.sheet__grip').focus(); await page.keyboard.press('Home'); await settle(page, 400);
      const low = await seen(page);
      check(`${at}: also with the sheet at its lowest`, good(low), JSON.stringify(low));
    }
    if (width === 1440 || width === 390) await shot(page, `known-faults-live-${width}.png`);
    if (width === 1440) for (const look of ['clear', 'tinted', 'solid']) {
      await page.evaluate((g) => { document.documentElement.dataset.glass = g; }, look);
      check(`${at}: also with ${look} glass`, good(await seen(page)));
    }
    await goView(page, 'plan'); await settle(page, 400);
    check(`${at}: Plan with the sample forecast has none`, (await seen(page)).n === 0);
    await real(page);
    for (const view of ['plan', 'weather', 'live']) {
      await goView(page, view); await settle(page, 400);
      const s = await seen(page);
      check(`${at}: a real forecast brings it in ${view}`, good(s), JSON.stringify(s));
      if (view !== 'live' && (width === 1440 || width === 390)) await shot(page, `known-faults-${view}-${width}.png`);
    }
    if (!phone) {
      await goView(page, 'plan'); await settle(page, 300);
      await page.getByRole('button', { name: 'Compare two variants' }).click(); await settle(page, 300);
      const c = await seen(page);
      check(`${at}: it stays while two plans are compared`, good(c), JSON.stringify(c));
    }
    await sampleAgain(page); await settle(page, 200);
    await goView(page, 'weather'); await settle(page, 300);
    check(`${at}: back on the sample forecast it leaves Weather`, (await seen(page)).n === 0);
    check(`${at}: no page errors`, errors.length === 0, errors.join(' | '));
    await context.close();
  }
  for (const [panel, width, height] of [['left', 380, 900], ['right', 420, 900], ['bottom', 1200, 320]]) {
    const { page, context } = await open(browser, { width, height });
    await page.goto(`${APP}?embed=panel&panel=${panel}`);
    await page.waitForFunction(() => window.__summit?.store?.get().scenario && document.querySelector('#view .live'));
    await settle(page, 400);
    await real(page); await settle(page, 300);
    const s = await seen(page);
    check(`docked ${panel}: it is there with a real forecast`, good(s), JSON.stringify(s));
    await context.close();
  }
});
