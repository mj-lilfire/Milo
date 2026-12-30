// Terrain for every peak: each tile loads at the size its own file states, draws a non-blank
// canvas, and the view opens on a camera that has the whole route in the picture.
import { check, open, boot, goView, selectRoute, settle, canvasPixels, strayValues, shot, run, BASE } from './lib.js';

// Each waypoint as the user sees it when the view opens: its label whole inside the map box,
// and nothing but the map's own labels and markers on top of its dot.
const waypointsOnScreen = (page) => page.evaluate(() => {
  const tv = document.querySelector('#view .tv');
  const box = tv.getBoundingClientRect();
  const cut = [], covered = [];
  const els = [...tv.querySelectorAll('.tv-wp')];
  for (const e of els) {
    const name = e.querySelector('.tv-wp__name')?.textContent ?? '?';
    const r = e.getBoundingClientRect();
    if (e.hidden || r.width === 0 || r.left < box.left - 1 || r.right > box.right + 1 || r.top < box.top - 1 || r.bottom > box.bottom + 1) { cut.push(name); continue; }
    // The dot and, where it is shown, the middle of its words: a label may stand left of, above or below its dot.
    for (const part of [e.querySelector('.tv-wp__dot'), e.querySelector('.tv-wp__text')]) {
      const q = part.getBoundingClientRect();
      if (!q.width) continue;
      const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
      if (!top || !tv.contains(top) || top.closest('.tv__caption, .tv__hud, .tv__wind')) { covered.push(`${name} (under ${top ? top.className || top.tagName : 'nothing'})`); break; }
    }
  }
  return { n: els.length, cut, covered };
});

run('terrain for every peak', async (browser) => {
  const { page, errors } = await open(browser);
  const index = await (await fetch(`${BASE}summit8000/terrain/index.json`)).json();
  await boot(page, 'live');
  const peaks = await page.evaluate(() => window.__summit.store.get().peaks.map((p) => ({ id: p.id, name: p.name, routes: p.routes, demSummit: p.demSummit ?? null })));
  check('the terrain index lists every peak in the dataset', peaks.every((p) => index.peaks[p.id]), peaks.filter((p) => !index.peaks[p.id]).map((p) => p.id).join(','));
  check('the shell knows the same list (no hardcoded set)', await page.evaluate(() => window.__summit.store.get().terrainPeaks.length) === Object.keys(index.peaks).length);

  const sizes = new Set();
  for (const peak of peaks) {
    for (const routeId of peak.routes) {
      await goView(page, 'live');
      await selectRoute(page, peak.id, routeId);
      await settle(page, 900);
      const info = await page.evaluate(() => {
        const t = window.__summit.store.get().terrain;
        const tv = document.querySelector('#view .tv');
        return {
          terrain: t ? { cols: t.cols, rows: t.rows, halfKm: (t.x1Km - t.x0Km) / 2, samples: t.data.length } : null,
          seen: tv?.terrainView?.routeInView?.() ?? null,
          placed: tv?.terrainView?.placement?.placed.map((w) => w.id) ?? [],
          cam: tv?.terrainView?.getCamera?.() ?? null,
        };
      });
      const want = index.peaks[peak.id];
      sizes.add(info.terrain?.cols);
      check(`${routeId}: terrain is loaded at the size its index entry states`,
        info.terrain && info.terrain.cols === want.cols && info.terrain.rows === want.rows && info.terrain.samples === want.cols * want.rows
          && Math.abs(info.terrain.halfKm - want.halfWidthKm) < 1e-6, JSON.stringify(info.terrain));
      const px = await canvasPixels(page);
      check(`${routeId}: the canvas is drawn and not blank`, px && px.variance > 200, px ? `variance ${px.variance.toFixed(0)}` : 'no canvas');
      const s = info.seen;
      check(`${routeId}: the opening camera has every placed waypoint in the picture`, s && s.waypoints >= 2 && s.waypoints === info.placed.length && s.waypointsInFrame === s.waypoints, s ? `${s.waypointsInFrame} of ${s.waypoints}` : 'no reading');
      check(`${routeId}: at least three quarters of the route line is not hidden by terrain`, s && s.unhiddenShare >= 0.75, s ? `${Math.round(s.unhiddenShare * 100)} %` : '');
      const shown = await waypointsOnScreen(page);
      check(`${routeId}: every waypoint label is whole and inside the map`, shown.n === info.placed.length && shown.cut.length === 0, shown.cut.join(', ') || `${shown.n} labels`);
      check(`${routeId}: the peak\u2019s own summit is drawn`, info.placed.includes('summit'), info.placed.join(','));
      check(`${routeId}: no waypoint lies under the caption, the buttons or a panel`, shown.covered.length === 0, shown.covered.join(', '));
      const stray = await strayValues(page);
      check(`${routeId}: the Live view writes out no "null", "undefined" or "NaN"`, stray.length === 0, stray.slice(0, 4).join('; '));
      if (['everest-north-col', 'k2-abruzzi', 'annapurna-north-face', 'nanga-parbat-kinshofer', 'makalu-nw-ridge'].includes(routeId)) await shot(page, `08-live-${routeId}.png`);
    }
  }
  // Everest's finer file has 2,305 nodes a side, the ten other finer files 2,049; the three peaks left on 30 m files have 1,024.
  check('tiles of three sizes are in use (Everest 2305, ten finer peaks 2049, three 30 m peaks 1024)', sizes.has(2305) && sizes.has(2049) && sizes.has(1024) && sizes.size === 3, [...sizes].join(','));

  // The 3D view has panels over the terrain: the opening camera must keep the route clear of them.
  for (const peak of peaks) {
    for (const routeId of peak.routes) {
      await goView(page, 'view3d');
      await selectRoute(page, peak.id, routeId);
      await settle(page, 900);
      const seen = await page.evaluate(() => document.querySelector('#view .tv')?.terrainView?.routeInView?.() ?? null);
      const shown = await waypointsOnScreen(page);
      check(`${routeId} / 3D view: every waypoint is in the clear part of the picture, label whole, under no panel`,
        seen && seen.waypointsInFrame === seen.waypoints && shown.cut.length === 0 && shown.covered.length === 0,
        `${seen?.waypointsInFrame} of ${seen?.waypoints}; cut: ${shown.cut.join(', ') || 'none'}; covered: ${shown.covered.join(', ') || 'none'}`);
      const top = await page.evaluate(() => { const bar = document.querySelector('.topbar__tabs').getBoundingClientRect().bottom, e = document.querySelector('#view .tv-wp[data-wp="summit"]'); return { gap: Math.min(...[...e.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width).map((r) => r.top)) - bar, off: [...document.querySelectorAll('#view .tv-wp--off')].map((b) => b.title) }; });
      check(`${routeId} / 3D view: there is room between the top bar and the summit`, top.gap >= 20, `${Math.round(top.gap)} px`);
      const off = { 'everest-south-col': 1, 'lhotse-west-face': 1, 'broad-peak-west-face': 2, 'shishapangma-north': 1 }[routeId] ?? 0;
      check(`${routeId} / 3D view: a camp off the start of the route line, a summit near its end, and one the sources put in different places, say so`, top.off.length === off && top.off.every((t) => /The route line (starts|ends) about \d+ m from this marker|Sources disagree on where the main summit is/.test(t)), top.off.join(' | '));
      if (routeId === 'annapurna-north-face') await shot(page, `08-view3d-${routeId}.png`);
    }
  }

  // The 3D view: opening camera on a full-bleed canvas, and listed against terrain summit height.
  for (const [peakId, routeId] of [['everest', 'everest-south-col'], ['k2', 'k2-abruzzi'], ['makalu', 'makalu-nw-ridge']]) {
    await goView(page, 'view3d');
    await selectRoute(page, peakId, routeId);
    await settle(page, 900);
    const seen = await page.evaluate(() => document.querySelector('#view .tv')?.terrainView?.routeInView?.() ?? null);
    check(`${routeId} / 3D view: opens with every waypoint in the picture`, seen && seen.waypointsInFrame === seen.waypoints, JSON.stringify(seen));
    const peak = peaks.find((p) => p.id === peakId);
    const text = await page.locator('#view .v3d__summit-height').innerText().catch(() => '');
    const fmt = (v) => Math.round(v).toLocaleString('en-GB');
    check(`${routeId} / 3D view: listed and terrain-model summit heights are both shown`,
      peak.demSummit && text.includes(`listed ${fmt(await page.evaluate(() => window.__summit.store.get().peak.elevationM))} m`) && text.includes(`${fmt(peak.demSummit.elevM)} m`), text);
    await shot(page, `08-view3d-${routeId}.png`);
  }
  await page.getByRole('button', { name: 'Stand here' }).click();
  await settle(page, 500);
  await page.getByRole('button', { name: 'Free orbit' }).click();
  await settle(page, 500);
  const again = await page.evaluate(() => document.querySelector('#view .tv')?.terrainView?.routeInView?.() ?? null);
  check('Free orbit returns to the opening camera', again && again.waypointsInFrame === again.waypoints, JSON.stringify(again));

  check('no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
});
