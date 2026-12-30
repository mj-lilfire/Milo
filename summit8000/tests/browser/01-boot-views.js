// Boot, the seven tabs, the terrain canvas, the failed-view panel and the no-WebGL fallback.
import { APP, VIEWS, PAGE_VIEWS, check, open, boot, goView, mounted, settle, canvasPixels, shot, run } from './lib.js';

const KEY = {
  live: ['.live-team .live-member__head', '.live-turn__table', ['.live-fc', '[data-seg="forecast"]'], ['.live-log', '[data-seg="log"]'], ['#live-clock', '.live__bandtoggle'], '#live-threshold', '.live__chart svg'],
  hazards: ['.hz-toggle', '.hz-list .hz-item', '.hz-conditions', ['#hz-wind', '.hz-toggle[data-class="lee"]'], ['.hz-table tbody tr', '.hz-open'], '.hz-profile svg', ['.hz-cannot', '[data-seg="limits"]'], '.hz-flags li'],
  weather: ['.wx-chart svg', '.wx-windows', '.wx-strip__row', ['.wx-prof li', '[data-seg="route"]'], ['.wx-stats .stat', '[data-seg="pressure"]'], ['.wx-how', '[data-seg="notes"]']],
  view3d: ['#v3d-stand', '#v3d-time', '.v3d__readouts .v3d-ro', ['.v3d-los', '[data-seg="sight"]'], ['.v3d__note', '[data-seg="notes"]']],
};
// A pair is a selector and the control that opens it: these are folded until asked for.
const TERRAIN_VIEWS = ['live', 'hazards', 'view3d'];

run('boot and views', async (browser) => {
  const { page, errors } = await open(browser);
  await boot(page, 'live');
  await settle(page, 1200);

  check('window.__summit exposes the store and a ready promise',
    await page.evaluate(() => Boolean(window.__summit?.store?.get && typeof window.__summit.ready?.then === 'function')));
  const st = await page.evaluate(() => {
    const s = window.__summit.store.get();
    return {
      peaks: s.peaks.length, peak: s.peak?.id, route: s.route?.id, terrain: Boolean(s.terrain), sample: s.sampleData,
      now: s.now, team: s.scenario?.team?.length, layers: Object.keys(s.layers).sort().join(','),
      threshold: s.thresholdKmh, series: Boolean(s.weatherSeries),
    };
  });
  check('store holds 14 peaks and starts on Everest with terrain', st.peaks === 14 && st.peak === 'everest' && st.terrain, JSON.stringify(st));
  check('store carries the sample scenario', st.sample === true && st.team === 5 && st.series && Number.isFinite(st.threshold) && !Number.isNaN(Date.parse(st.now)));
  check('store layers are route, tracks, hazards, wind, camps', st.layers === 'camps,hazards,route,tracks,wind', st.layers);

  check('top bar shows the product name', (await page.locator('.topbar__brand').innerText()).toUpperCase().includes('SUMMIT 8000'));
  check('peak selector lists 14 peaks, after the way back to the globe', (await page.locator('#peak-select option').allTextContents()).length === 15 && await page.locator('#peak-select option').first().textContent() === 'All peaks on the globe');
  check('"Sample data" chip is visible', await page.locator('#sample-chip').isVisible()
    && /sample data/i.test(await page.locator('#sample-chip').innerText()));
  const clock = await page.locator('#clock').innerText();
  check('scenario clock shows a local time with its zone', /^\d\d:\d\d [A-Z]{2,5}/.test(clock), clock);
  const tabs = await page.locator('#tabs a').evaluateAll((as) => as.filter((a) => a.getClientRects().length).map((a) => `${a.getAttribute('href')}|${a.textContent}`));
  check('seven tabs in the contract order', tabs.map((t) => t.split('|')[0]).join(' ') === '#/live #/hazards #/weather #/view3d #/plan #/history #/replay', tabs.join(', '));

  for (const view of VIEWS) {
    await page.click(`#tabs a[data-view="${view}"]`);
    await mounted(page, view);
    await settle(page, 1200);
    check(`${view}: no error panel`, await page.locator('.error-panel').count() === 0);
    check(`${view}: tab is marked current`, await page.locator(`#tabs a[data-view="${view}"]`).getAttribute('aria-current') === 'page');
    for (const item of KEY[view]) {
      const [sel, opener] = [].concat(item);
      if (opener) { await page.click(`#view ${opener}`); await settle(page, 300); }
      const loc = page.locator(`#view ${sel}`).first();
      check(`${view}: shows ${sel}`, await loc.count() > 0 && await loc.isVisible());
    }
    check(`${view}: a "Sample data" label is shown with the data`, /sample data/i.test(await page.locator('#view').innerText()) || await page.locator('#sample-chip').isVisible());
    if (TERRAIN_VIEWS.includes(view)) {
      const px = await canvasPixels(page);
      check(`${view}: terrain canvas is drawn (not blank)`, px && px.variance > 200, px ? `${px.width}x${px.height}, brightness variance ${px.variance.toFixed(0)}` : 'no canvas');
      const labels = await page.locator('#view .tv-wp').count();
      check(`${view}: waypoint markers are on the terrain view`, labels >= 5, `${labels} markers`);
    }
    await shot(page, `01-${view}.png`);
  }
  for (const view of PAGE_VIEWS) {
    await page.click(`#tabs a[data-view="${view}"]`);
    await mounted(page, view);
    await page.waitForSelector(view === 'plan' ? '#view .plan' : '#view .rp-entry');
    await settle(page, 600);
    check(`${view}: no error panel`, await page.locator('.error-panel').count() === 0);
    check(`${view}: tab is marked current`, await page.locator(`#tabs a[data-view="${view}"]`).getAttribute('aria-current') === 'page');
    await shot(page, `01-${view}.png`);
  }
  // A published case is not sample data and has no scenario clock: the top bar says so there, and only there.
  const onCase = await page.evaluate(() => ({ chip: document.getElementById('sample-chip').hidden, clock: document.getElementById('clock').textContent }));
  check('replay: the top bar shows "Published case, not live data" in place of the sample chip and scenario clock', onCase.chip === true && /^Published case \u00b7 not live data$/.test(onCase.clock), JSON.stringify(onCase));
  await page.click('#tabs a[data-view="live"]');
  await mounted(page, 'live');
  check('live again: the sample chip and the scenario clock are back', await page.locator('#sample-chip').isVisible() && /^\d\d:\d\d [A-Z]{2,5}/.test(await page.locator('#clock').innerText()));
  check('no console errors or page errors through boot and the other tabs', errors.length === 0, errors.slice(0, 4).join(' | '));
  await page.context().close();

  // A view whose module fails to load shows a panel naming it; the other tabs keep working.
  {
    const { page: p, errors: e } = await open(browser, { allow: [/hazards\.js/, /Failed to load resource/, /Failed to fetch dynamically imported module/] });
    await p.route('**/app/views/hazards.js', (r) => r.fulfill({ status: 500, contentType: 'text/plain', body: 'broken on purpose' }));
    await p.goto(`${APP}#/live`);
    await p.evaluate(() => window.__summit.ready);
    await mounted(p, 'live');
    await p.click('#tabs a[data-view="hazards"]');
    await p.waitForSelector('.error-panel');
    const panel = await p.locator('.error-panel').innerText();
    check('a view that fails to import shows an inline error panel naming it', /Hazards/.test(panel), panel.replace(/\n/g, ' ').slice(0, 120));
    await p.click('#tabs a[data-view="weather"]');
    await mounted(p, 'weather');
    check('the other views still mount after one fails', await p.locator('#view .wx-chart svg').count() > 0 && await p.locator('.error-panel').count() === 0);
    check('no unexpected errors around the failed view', e.length === 0, e.slice(0, 3).join(' | '));
    await p.context().close();
  }

  // A view that throws in mount.
  {
    const { page: p, errors: e } = await open(browser);
    await p.route('**/app/views/weather.js', (r) => r.fulfill({
      status: 200, contentType: 'text/javascript',
      body: 'export default { id: "weather", title: "Weather", mount() { throw new Error("mount failed on purpose"); }, unmount() {} };',
    }));
    await boot(p, 'live');
    await p.click('#tabs a[data-view="weather"]');
    await p.waitForSelector('.error-panel');
    const panel = await p.locator('.error-panel').innerText();
    check('a view that throws in mount shows an inline error panel naming it', /Weather/.test(panel) && /mount failed on purpose/.test(panel), panel.replace(/\n/g, ' ').slice(0, 120));
    await p.click('#tabs a[data-view="live"]');
    await mounted(p, 'live');
    check('Live still mounts after Weather threw', await p.locator('#view .live-team').count() > 0 && await p.locator('.error-panel').count() === 0);
    check('a throwing view logs no console error', e.length === 0, e.slice(0, 3).join(' | '));
    await p.context().close();
  }

  // No WebGL: the terrain view falls back to text and the views still mount.
  {
    const { page: p, errors: e } = await open(browser, {
      reducedMotion: 'reduce',
      init: () => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return /webgl/i.test(type) ? null : real.call(this, type, ...rest);
        };
      },
      allow: [/WebGL/i],
    });
    await boot(p, 'live');
    for (const view of TERRAIN_VIEWS) {
      await goView(p, view);
      await settle(p, 400);
      const fb = p.locator('#view .tv--fallback');
      const text = await fb.count() ? await fb.first().innerText() : '';
      check(`${view}: text fallback is shown without WebGL`, text.length > 40 && /Summit/.test(text), text.replace(/\n/g, ' ').slice(0, 90));
      check(`${view}: no error panel without WebGL`, await p.locator('.error-panel').count() === 0);
    }
    await shot(p, '01-no-webgl-view3d.png');
    check('no errors without WebGL and with reduced motion', e.length === 0, e.slice(0, 3).join(' | '));
    await p.context().close();
  }
});
