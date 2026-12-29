// Peak and route selector: all 15 routes on all four views, with and without terrain.
import { VIEWS, check, open, boot, goView, selectRoute, settle, canvasPixels, shot, run } from './lib.js';

run('peak and route selector', async (browser) => {
  const { page, errors } = await open(browser);
  await boot(page, 'live');

  const peaks = await page.evaluate(() => window.__summit.store.get().peaks.map((p) => ({ id: p.id, name: p.name, routes: p.routes })));
  const total = peaks.reduce((n, p) => n + p.routes.length, 0);
  check('dataset has 14 peaks and 15 routes', peaks.length === 14 && total === 15, `${peaks.length} peaks, ${total} routes`);

  let withTerrain = 0, without = 0;
  for (const peak of peaks) {
    for (const routeId of peak.routes) {
      await goView(page, 'live');
      await selectRoute(page, peak.id, routeId);
      const st = await page.evaluate(() => {
        const s = window.__summit.store.get();
        return {
          route: s.route.id, peak: s.peak.id, terrain: Boolean(s.terrain), sample: s.sampleData, scenarioRoute: s.scenario?.routeId,
          waypoints: s.route.waypoints.length, summit: s.route.waypoints.at(-1).name, options: document.querySelectorAll('#route-select option').length,
        };
      });
      const tag = `${routeId}`;
      st.terrain ? withTerrain++ : without++;
      check(`${tag}: store follows the selector and rebuilds the sample scenario`,
        st.route === routeId && st.peak === peak.id && st.scenarioRoute === routeId && st.sample === true && st.options === peak.routes.length, JSON.stringify(st));
      check(`${tag}: clock and Sample data chip stay shown`,
        /^\d\d:\d\d [A-Z]{2,5}/.test(await page.locator('#clock').innerText()) && await page.locator('#sample-chip').isVisible());

      for (const view of VIEWS) {
        await goView(page, view);
        await settle(page, 250);
        const info = await page.evaluate(() => {
          const v = document.getElementById('view');
          return {
            error: document.querySelector('.error-panel')?.innerText ?? null,
            text: v.innerText,
            wp: v.querySelectorAll('.tv-wp').length,
            canvas: Boolean(v.querySelector('canvas.tv__canvas')),
          };
        });
        check(`${tag} / ${view}: mounts without an error panel`, info.error === null && info.text.length > 200, info.error ?? '');
        if (view === 'weather') {
          check(`${tag} / weather: summit wind chart and route rows are shown`,
            await page.locator('#view .wx-chart svg').count() > 0 && await page.locator('#view .wx-prof li').count() >= 3);
        } else {
          check(`${tag} / ${view}: route waypoints are shown on the map`, info.canvas && info.wp === st.waypoints, `${info.wp} of ${st.waypoints} waypoints`);
          if (!st.terrain) {
            check(`${tag} / ${view}: says there is no terrain for this peak`, /no terrain/i.test(info.text), '');
          }
        }
        if (view === 'live') {
          check(`${tag} / live: five team members and a turnaround table`,
            await page.locator('#view .live-member__head').count() === 5 && await page.locator('#view .live-turn__table tbody tr').count() >= 1);
        }
        if (view === 'hazards') {
          const rows = await page.locator('#view .hz-table tbody tr').count();
          const sections = await page.evaluate(() => window.__summit.store.get().route.sections.length);
          check(`${tag} / hazards: one table row per documented section`, rows === sections && sections > 0, `${rows} rows, ${sections} sections`);
        }
      }
    }
  }
  check('only Everest routes have terrain so far; the rest use the no-terrain state', withTerrain === 2 && without === 13, `${withTerrain} with, ${without} without`);

  // The no-terrain state still draws the schematic route.
  await goView(page, 'view3d');
  await selectRoute(page, 'k2', 'k2-abruzzi');
  await settle(page, 900);
  const px = await canvasPixels(page);
  check('K2 (no terrain): the schematic route view is drawn', px && px.variance > 20, px ? `variance ${px.variance.toFixed(0)}` : 'no canvas');
  await shot(page, '02-k2-view3d.png');
  await goView(page, 'hazards');
  await settle(page, 600);
  await shot(page, '02-k2-hazards.png');
  await goView(page, 'live');
  await settle(page, 600);
  await shot(page, '02-k2-live.png');

  // Back to a terrain peak: terrain returns.
  await selectRoute(page, 'everest', 'everest-north-col');
  await settle(page, 1200);
  const back = await canvasPixels(page);
  check('Everest North Col: terrain is drawn again after visiting no-terrain peaks', back && back.variance > 200, back ? `variance ${back.variance.toFixed(0)}` : 'no canvas');
  await shot(page, '02-everest-north-live.png');

  check('no console errors or page errors across 15 routes and 60 view mounts', errors.length === 0, errors.slice(0, 4).join(' | '));
});
