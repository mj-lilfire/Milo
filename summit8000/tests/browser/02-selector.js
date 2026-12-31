// Peak and route selector: all 15 routes on all four views, with terrain; and the no-terrain
// state for a peak the terrain index does not list.
import { VIEWS, check, open, boot, goView, selectRoute, memberRow, words, settle, canvasPixels, shot, run } from './lib.js';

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
            // What core says is placed on this terrain, and what the page lists as not placed.
            placement: (() => { const p = v.querySelector('.tv')?.terrainView?.placement; return p ? { placed: p.placed.length, total: p.counts.total, notPlaced: p.counts.notPlaced } : null; })(),
            listed: v.querySelectorAll('.wp-status__list li').length, listedNot: v.querySelectorAll('.wp-status__list li[data-state="not-placed"]').length,
            canvas: Boolean(v.querySelector('canvas.tv__canvas')),
          };
        });
        check(`${tag} / ${view}: mounts without an error panel`, info.error === null && info.text.length > 200, info.error ?? '');
        if (view === 'weather') {
          check(`${tag} / weather: summit wind chart and route rows are shown`,
            await page.locator('#view .wx-chart svg').count() > 0 && await page.locator('#view .wx-prof li').count() >= 3);
        } else {
          check(`${tag} / ${view}: every placed waypoint is on the map, and the others are listed as not placed`, info.canvas && info.placement && info.placement.total === st.waypoints && info.wp === info.placement.placed && info.wp >= 2
            && info.listed === st.waypoints && info.listedNot === info.placement.notPlaced, `${info.wp} of ${st.waypoints} waypoints drawn, ${info.listedNot} listed as not placed`);
          if (!st.terrain) {
            check(`${tag} / ${view}: says there is no terrain for this peak`, /no terrain/i.test(info.text), '');
          }
        }
        if (view === 'live') {
          // Where every climber's sample position rests on a waypoint that is not placed there is no
          // table; the panel says so and each such member says why.
          const rows = await page.locator('#view .live-turn__table tbody tr').count(), ids = await page.locator('#view .live-member__head').evaluateAll((els) => els.map((e) => e.dataset.memberId));
          let withheld = 0;
          for (const id of ids) { await memberRow(page, id); withheld += await page.locator('#view .live-member [data-withheld]').count(); }
          check(`${tag} / live: five team members, and a turnaround table or the reason there is none`,
            await page.locator('#view .live-member__head').count() === 5 && (rows >= 1 || (withheld >= 3 && /arrival not known: sample position not shown/.test(info.text))), `${rows} rows, ${withheld} withheld`);
        }
        if (view === 'hazards') {
          const rows = await page.locator('#view .hz-table tbody tr[data-section]').count();
          const sections = await page.evaluate(() => window.__summit.store.get().route.sections.length);
          check(`${tag} / hazards: one table row per documented section`, rows === sections && sections > 0, `${rows} rows, ${sections} sections`);
        }
      }
    }
  }
  check('every route has terrain: the terrain index lists all 14 peaks', withTerrain === 15 && without === 0, `${withTerrain} with, ${without} without`);

  // A peak the index does not list is not requested and uses the no-terrain state. The index
  // is cut down to Everest for a second page; nothing else is changed.
  const second = await open(browser);
  const p2 = second.page;
  const requested = [];
  p2.on('request', (r) => { if (/\/terrain\/[\w-]+\.(json|bin)$/.test(r.url())) requested.push(r.url().split('/').pop()); });
  await p2.route('**/terrain/index.json', async (route) => {
    const res = await route.fetch();
    const json = await res.json();
    await route.fulfill({ response: res, json: { ...json, peaks: { everest: json.peaks.everest } } });
  });
  await boot(p2, 'view3d');
  await selectRoute(p2, 'k2', 'k2-abruzzi');
  await settle(p2, 900);
  check('K2 without an index entry: no terrain is loaded and none is requested',
    await p2.evaluate(() => window.__summit.store.get().terrain === null) && !requested.some((f) => f.startsWith('k2.')), requested.join(','));
  const px = await canvasPixels(p2);
  check('K2 (no terrain): the schematic route view is drawn', px && px.variance > 20, px ? `variance ${px.variance.toFixed(0)}` : 'no canvas');
  check('K2 (no terrain) / 3D view: says there is no terrain for this peak', /no terrain/i.test(await p2.locator('#view').innerText()) && /no terrain model for K2/i.test(await words(p2)));
  await shot(p2, '02-k2-view3d.png');
  for (const view of ['hazards', 'live']) {
    await goView(p2, view);
    await settle(p2, 600);
    const text = await p2.locator('#view').innerText();
    check(`K2 (no terrain) / ${view}: mounts and says there is no terrain`, /no terrain/i.test(text) && await p2.locator('.error-panel').count() === 0);
    await shot(p2, `02-k2-${view}.png`);
  }

  // Back to a terrain peak: terrain returns.
  await selectRoute(p2, 'everest', 'everest-north-col');
  await settle(p2, 1200);
  const back = await canvasPixels(p2);
  check('Everest North Col: terrain is drawn again after visiting a no-terrain peak', back && back.variance > 200, back ? `variance ${back.variance.toFixed(0)}` : 'no canvas');
  await shot(p2, '02-everest-north-live.png');
  check('no console errors on the page with the shortened index', second.errors.length === 0, second.errors.slice(0, 4).join(' | '));

  check('no console errors or page errors across 15 routes and 60 view mounts', errors.length === 0, errors.slice(0, 4).join(' | '));
});
