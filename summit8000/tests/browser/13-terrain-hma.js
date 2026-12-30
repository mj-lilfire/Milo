// Everest on the finer terrain file (terrain/hma/everest.*, 2,305 nodes a side) beside the
// 30 m files of the other peaks: the fine grid loads, captions and notes name the right source
// and spacing, both credits are shown, the cost stays where it was, a failed fine file falls
// back to the 30 m file with a visible note, and K2 still says 30 m.
// HMA_SHOTS (optional): folder for the screenshots (Everest Live, Hazards, Hazards profile, 3D view; K2 Live, 3D view).
import fs from 'node:fs';
import path from 'node:path';
import { check, open, boot, goView, selectRoute, settle, canvasPixels, strayValues, shot, run, SHOTS } from './lib.js';

const OUT = process.env.HMA_SHOTS || SHOTS;
fs.mkdirSync(OUT, { recursive: true });
const save = (page, name) => page.screenshot({ path: path.join(OUT, name) });
const text = async (page, sel) => (await page.locator(sel).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
const terrainInfo = (page) => page.evaluate(() => {
  const t = window.__summit.store.get().terrain;
  const tv = document.querySelector('#view .tv');
  return {
    cols: t?.cols, spacingM: t?.spacingM, sourceKind: t?.sourceKind, pm: t?.elevUncertainty?.plusMinusM, loadNote: t?.loadNote ?? null,
    mesh: tv ? { software: tv.dataset.softwareWebgl === 'true', step: Number(tv.dataset.meshStep), triangles: Number(tv.dataset.meshTriangles), normal: Number(tv.dataset.normalTexture), meshMs: Number(tv.dataset.meshMs), normalMs: Number(tv.dataset.normalMs) } : null,
  };
});
// Time from choosing a route to the view being mounted with its terrain drawn.
async function timedSelect(page, peakId, routeId) {
  const t0 = Date.now();
  await selectRoute(page, peakId, routeId);
  await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles);
  return Date.now() - t0;
}

run('finer Everest terrain beside 30 m peaks', async (browser) => {
  const timings = {};
  {
    const { page, errors } = await open(browser);
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    const t0 = Date.now();
    await boot(page, 'live');
    await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles);
    timings.everestBootMs = Date.now() - t0;
    await settle(page, 900);

    // ---- Everest, Live ----
    const ev = await terrainInfo(page);
    check('Everest: the fine grid is loaded (2,305 nodes, 15.6 m spacing, NASA 8 m data with GLO-30 fill)',
      ev.cols === 2305 && ev.spacingM === 15.625 && ev.sourceKind === 'hma8m-glo30-fill' && ev.loadNote === null, JSON.stringify(ev));
    check('Everest: the fine files are requested; of the 30 m file only its small description, not its data',
      requests.some((u) => /terrain\/hma\/everest\.bin$/.test(u)) && requests.some((u) => /terrain\/hma\/everest\.json$/.test(u))
        && requests.some((u) => /terrain\/everest\.json$/.test(u)) && !requests.some((u) => /terrain\/everest\.bin$/.test(u)));
    // A machine without a GPU draws every tile coarser (step 3 for 1,152 nodes, a 1,024 texture); the
    // fine grid has to land on the same triangle count as a 1,152-node tile in either case.
    const want = ev.mesh?.software ? { step: 6, triangles: 294912, normal: 1024 } : { step: 4, triangles: 663552, normal: 2048 };
    check(`Everest: the mesh is drawn with as many triangles as a 1,152-node tile (${ev.mesh?.software ? 'software WebGL: step 6, 294,912, texture 1,024' : 'step 4, 663,552, texture 2,048'})`,
      ev.mesh && ev.mesh.step === want.step && ev.mesh.triangles === want.triangles && ev.mesh.normal === want.normal, JSON.stringify(ev.mesh));
    timings.everestMesh = ev.mesh;
    const px = await canvasPixels(page);
    check('Everest / Live: the canvas is drawn and not blank', px && px.variance > 200, px ? `variance ${px.variance.toFixed(0)}` : 'no canvas');
    const cap = await text(page, '#view .tv__caption summary');
    check('Everest / Live: the caption names the grid and the source', /16 m elevation model \(NASA High Mountain Asia 8 m data, gaps filled from the 30 m model\)/.test(cap) && !/\b30 m elevation model/.test(cap), cap);
    check('Everest / Live: the caption gives the allowance as what it is', /\u00b119 m from one summit check, not a measured accuracy; \u00b1122 m in blocks with filled gaps/.test(cap), cap);
    await save(page, 'everest-live.png');
    await page.locator('#view .tv__caption summary').click();
    const list = await text(page, '#view .tv__caption ul');
    check('Everest / Live: the opened caption gives spacing, the single-constant shift and the gap-fill share',
      /Grid spacing 15\.6 m/.test(list) && /shifted by one constant, \+25\.35 m/.test(list) && /Gap filling: 1\.7% of the grid nodes come from the 30 m model/.test(list), list.slice(0, 300));
    check('Everest / Live: both the NASA citation and the Copernicus attribution are shown',
      /Citation: Shean, D\. \(2017\)\. High Mountain Asia 8-meter DEM Mosaics.*doi:10\.5067\/KXOVQ9L172S2/.test(list)
        && /Attribution: produced using Copernicus WorldDEM-30 \u00a9 DLR e\.V\./.test(list) && !/\u00c2/.test(list), list.slice(-500));
    check('Everest / Live: the opened caption says every block with filled nodes is marked and takes the 30 m allowance, and how sight lines are weighed',
      /752 of 2304 blocks hold filled nodes/.test(list) && /every one of those blocks is marked as filled terrain and heights in it carry the 30 m allowance of \u00b1122 m/.test(list)
        && /Lines of sight: a result is called blocked or not blocked only when it clears \u00b1122 m/.test(list) && /\u00b119 m is not a supported bound away from the summit/.test(list));
    const drawn = ev.mesh?.software ? /drawn from every 6th grid point, about 94 m apart/ : /drawn from every 4th grid point, about 63 m apart/;
    check('Everest / Live: the opened caption says how coarse the drawn surface is and that figures use the full 16 m grid',
      drawn.test(list) && /worked out on the full 16 m grid, not on the drawn surface/.test(list), (list.match(/The surface in this picture[^.]*\./) ?? [''])[0]);
    check('Everest / Live: the summit note uses the fine grid\u2019s high point', /reads 8,839 m, 35 m from the listed position/.test(list), (list.match(/Summit height:[^.]*\./) ?? [''])[0]);
    await page.locator('#view .tv__caption summary').click();

    // ---- Everest, Hazards ----
    let t1 = Date.now();
    await goView(page, 'hazards');
    await page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz-classes')?.innerText ?? ''), null, { timeout: 60000 });
    timings.everestHazardsMs = Date.now() - t1;
    await settle(page, 900);
    const hz = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    const hzAllEarly = (await page.locator('#view').evaluate((n) => n.textContent)).replace(/\s+/g, ' ');
    check('Everest / Hazards: the basis says the 16 m terrain is averaged to 30 m cells',
      /geometry-only, 16 m terrain averaged to 30 m cells \(slope over 30-60 m as on the 30 m peaks; classes not directly comparable with theirs\), not an avalanche forecast/i.test(hz));
    check('Everest / Hazards: the table header and the profile name their grids',
      /Geometry-derived \u00b7 16 m terrain averaged to 30 m cells/i.test(hz) && /Profile along the straight route line \u00b7 16 m terrain/i.test(hz) && /Ground slope, averaged over 16\u201332 m/.test(hz));
    // Every "30 m" on the page has to sit in a phrase that is true of this terrain: the 30 m model
    // as the fill source or the comparison, the 30 m cells the slopes are averaged to, or the
    // sampling size the unseen features are measured against. Anything else is a leftover.
    const allowed30 = [
      /the 30 m model/g, /30 m model used for gap filling/g, /averaged to 30 m cells/g, /(on|as on) the 30 m peaks/g,
      /the 30 m (allowance|terrain file|files)\b/g, /peaks on 30 m terrain/g, /on smoothed 30 m terrain/g, /on a 30 m grid\)/g,
      /files are about 30 m/g, /a 30 m radar surface model/g, /far below 30 m sampling/g, /than a 30 m cell/g,
    ];
    let rest = hzAllEarly;
    for (const re of allowed30) rest = rest.replace(re, ' ');
    const left = rest.match(/.{0,40}\b30 m\b.{0,40}/g) ?? [];
    check('Everest / Hazards: every "30 m" on the page is in a phrase that is true of this terrain',
      left.length === 0 && !/Geometry-derived \u00b7 30 m terrain/i.test(hz) && !/route line \u00b7 30 m terrain/i.test(hz) && !/averaged over 30\u201360 m/.test(hz) && !/\b30 m elevation (model|data)\b/.test(hz),
      left.slice(0, 4).join(' | '));
    check('Everest / Hazards: the allowance is given with its basis, and the gap-fill share on the line is stated',
      /Elevation allowance \u00b119 m \(.*not a measured accuracy; not a confidence interval\)/.test(hz) && /1\.38 km of the line is in blocks that hold terrain filled from the 30 m model/.test(hz)
        && /the most filled block on the line is 3\.5% filled/.test(hz) && /Which nodes are filled is not recorded, so the allowance there is \u00b1122 m/.test(hz),
      (hz.match(/Elevation allowance[^.]*\.[^.]*\./) ?? [''])[0]);
    check('Everest / Hazards: the limits explain the averaging, the gap filling and the vertical shift',
      /Only that baseline is matched: the classes are not the 30 m model\u2019s/.test(hz) && /five sections above about 8,300 m read 8 to 14 degrees steeper/.test(hz)
        && /filled from the 30 m model \(1\.7% of the grid\)/.test(hz) && /one constant \(\+25\.35 m\)/.test(hz) && !/thresholds mean the same thing|close to, not identical with/.test(hz));
    // The three top sections of the route run beside filled terrain, and their rows say so.
    const rowText = async (name) => (await page.locator('#view tbody tr', { hasText: name }).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const top3 = [await rowText('Balcony to South Summit'), await rowText('South Summit to Hillary Step'), await rowText('Hillary Step to summit')];
    check('Everest / Hazards: the three top sections are marked as filled terrain, with the length on the line and what a step does',
      top3.every((t) => /Filled terrain/.test(t) && /km of [\d.]+ km/.test(t) && /up to 3\.5% of the terrain is filled from the 30 m model/.test(t) && /may include steps at filled patches that are not on the mountain/.test(t)),
      top3.map((t) => (t.match(/Filled terrain.{0,60}/) ?? ['(no row)'])[0]).join(' | '));
    const lhotse = await rowText('Lhotse Face');
    check('Everest / Hazards: a section with no filled block on its line carries no such row', lhotse.length > 0 && !/Filled terrain/.test(lhotse), lhotse.slice(0, 80));
    const filledNote = await text(page, '#view .hz-filled-note');
    check('Everest / Hazards: the overlay says how many sampled cells are in or beside filled terrain',
      /Filled terrain: [\d,]+ of [\d,]+ sampled cells are in or beside a block that holds terrain filled from the 30 m model/.test(filledNote), filledNote.slice(0, 140));

    // Click the terrain at a chosen point and read the inspector: the pit 430 m south-east of the
    // summit (its block is 3.5% filled) and the wall that is wholly filled.
    async function clickTerrainAt(xKm, yKm, tolKm) {
      const found = await page.evaluate(({ xKm, yKm }) => {
        const tv = document.querySelector('#view .tv');
        const view = tv.terrainView;
        const t = window.__summit.store.get().terrain;
        const z = t.elevationAt(xKm, yKm);
        view.setCamera({ position: { xKm: xKm + 0.25, yKm: yKm - 0.9, altM: z + 900 }, target: { xKm, yKm, altM: z } });
        const box = tv.querySelector('canvas.tv__canvas').getBoundingClientRect();
        let best = null;
        const tryAt = (cx, cy) => {
          const top = document.elementFromPoint(cx, cy);
          if (!top || top.tagName !== 'CANVAS') return;
          const hit = view.pickAt(cx, cy);
          if (!hit) return;
          const d = Math.hypot(hit.xKm - xKm, hit.yKm - yKm);
          if (!best || d < best.d) best = { cx, cy, d, xKm: hit.xKm, yKm: hit.yKm };
        };
        for (let fy = 0.15; fy <= 0.85; fy += 0.035) for (let fx = 0.15; fx <= 0.85; fx += 0.035) tryAt(box.left + box.width * fx, box.top + box.height * fy);
        for (let span = 24; best && span >= 1; span /= 2) {
          const { cx, cy } = best;
          for (const dx of [-span, 0, span]) for (const dy of [-span, 0, span]) tryAt(cx + dx, cy + dy);
        }
        return best;
      }, { xKm, yKm });
      if (!found || found.d > tolKm) return { found, inspect: '' };
      await settle(page, 500);
      await page.mouse.click(found.cx, found.cy);
      await settle(page, 400);
      return { found, inspect: (await page.locator('#view .hz-inspect').innerText()).replace(/\s+/g, ' ') };
    }
    const widthOf = (t) => { const m = t.match(/range ([\d,]+)\u2013([\d,]+) m/); return m ? Number(m[2].replace(/,/g, '')) - Number(m[1].replace(/,/g, '')) : NaN; };
    const pit = await clickTerrainAt(0.28125, -0.345, 0.03);
    check('Everest / Hazards: clicking the pit south-east of the summit shows a Filled terrain row and the \u00b1122 m range',
      /Filled terrain up to 3\.5%/.test(pit.inspect) && /Which nodes is not recorded/.test(pit.inspect) && /step that is not on the mountain/.test(pit.inspect) && Math.abs(widthOf(pit.inspect) - 244) <= 1,
      `${pit.found ? `picked ${pit.found.xKm.toFixed(3)}, ${pit.found.yKm.toFixed(3)} (${Math.round(pit.found.d * 1000)} m off)` : 'no pick'}; ${pit.inspect.slice(0, 200)}`);
    const wall = await clickTerrainAt(2.4, -2.4, 0.15);
    check('Everest / Hazards: clicking the wholly filled wall shows a Filled terrain row and the \u00b1122 m range',
      /Filled terrain up to 100%/.test(wall.inspect) && Math.abs(widthOf(wall.inspect) - 244) <= 1,
      `${wall.found ? `picked ${wall.found.xKm.toFixed(3)}, ${wall.found.yKm.toFixed(3)}` : 'no pick'}; ${wall.inspect.slice(0, 160)}`);
    const clean = await clickTerrainAt(0.4, 1.2, 0.1);
    check('Everest / Hazards: a point with no filled block within reach has no Filled terrain row and the \u00b119 m range',
      clean.inspect.length > 0 && !/Filled terrain/.test(clean.inspect) && Math.abs(widthOf(clean.inspect) - 38) <= 1,
      `${clean.found ? `picked ${clean.found.xKm.toFixed(3)}, ${clean.found.yKm.toFixed(3)}` : 'no pick'}; ${clean.inspect.slice(0, 160)}`);
    // The credits sit in the lists that open on request (the map caption and the profile limits), as the attribution always has.
    const hzAll = (await page.locator('#view').evaluate((n) => n.textContent)).replace(/\s+/g, ' ');
    const profileLimits = (await page.locator('#view .hz-panel', { hasText: 'Limits of the terrain profile' }).first().evaluate((n) => n.textContent)).replace(/\s+/g, ' ');
    check('Everest / Hazards: both credits are in the profile limits and in the map caption',
      /Citation: Shean, D\. \(2017\)/.test(profileLimits) && /Attribution: produced using Copernicus WorldDEM-30 \u00a9/.test(profileLimits)
        && (hzAll.match(/Citation: Shean, D\. \(2017\)/g) ?? []).length >= 2);
    const cells = await text(page, '#view .hz-classes');
    const sampled = Number((cells.match(/of ([\d,]+) sampled cells/) ?? [])[1]?.replace(/,/g, ''));
    check('Everest / Hazards: the overlay samples a bounded corridor grid, not the node grid', sampled > 500 && sampled < 30000, cells.slice(0, 160));
    timings.everestHazardCellsSampled = sampled;
    // A point on the wall south-east of the summit, where the fine data is wholly filled from the 30 m model.
    await page.evaluate(() => {
      const tv = document.querySelector('#view .tv');
      tv.terrainView.setCamera?.({ preset: 'overview' });
    });
    const stray = await strayValues(page);
    check('Everest / Hazards: no "null", "undefined" or "NaN" is written out', stray.length === 0, stray.slice(0, 4).join('; '));
    await page.evaluate(() => { document.querySelector('#view .tv').terrainView.setCamera({ preset: 'overview' }); window.scrollTo(0, 0); });
    await settle(page, 500);
    await save(page, 'everest-hazards.png');
    await page.locator('#hz-profile-h').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 260));
    await settle(page, 300);
    await save(page, 'everest-hazards-profile.png');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(OUT, 'everest-hazards-full.png'), fullPage: true });

    // ---- Everest, 3D view ----
    t1 = Date.now();
    await goView(page, 'view3d');
    await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles);
    timings.everest3dMs = Date.now() - t1;
    await settle(page, 900);
    const v3 = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    check('Everest / 3D view: the preview note names the grid and the source',
      /Browser preview built from 16 m elevation data \(NASA High Mountain Asia 8 m data, gaps filled from the 30 m model\)/.test(v3) && !/built from 30 m elevation data/.test(v3));
    const v3All = (await page.locator('#view').evaluate((n) => n.textContent)).replace(/\s+/g, ' ');
    check('Everest / 3D view: the limits of the view say how coarse the drawn surface is', drawn.test(v3All) && /worked out on the full 16 m grid, not on the drawn surface/.test(v3All));
    check('Everest / 3D view: the summit note uses the fine grid\u2019s high point', /reads 8,839 m, 35 m from the listed position \(10 m lower\)/.test(await text(page, '#view .v3d__summit-height')));
    const px3 = await canvasPixels(page);
    check('Everest / 3D view: the canvas is drawn and not blank', px3 && px3.variance > 200, px3 ? `variance ${px3.variance.toFixed(0)}` : 'no canvas');
    // Line of sight from Camp 2 to the summit, and what the view says of the model it used.
    await page.locator('#view .v3d-los > summary').click();
    await page.selectOption('#v3d-los-a', 'c2');
    await page.selectOption('#v3d-los-b', 'summit');
    await settle(page, 400);
    const los = await text(page, '#view .v3d-los__result');
    // Camp 2 to the summit ends in the summit's block (3.5% filled): weighed against the 30 m model's
    // 122 m, for both reasons, and the plain "terrain heights are +/-19 m" is not shown.
    check('Everest / 3D view: a line of sight is worked out on the fine grid and says exactly what it is weighed against',
      /Distance on the map/.test(los) && /weighed against \u00b1122 m, the 30 m model\u2019s allowance: the finer grid\u2019s \u00b119 m comes from one summit comparison and is not a measured accuracy, and the line crosses blocks that hold terrain filled from the 30 m model \(most filled block 3\.5%\)/.test(los)
        && /Filled terrain on the line/.test(los) && !/terrain heights are \u00b1/.test(los), los.slice(0, 260));
    check('Everest / 3D view: the end at the summit is marked as filled terrain with the wide range', /Terrain at B 8,83\d m range 8,7\d\d\u20138,9\d\d m.*filled terrain: about 3\.5% of this 750 m block/.test(los), (los.match(/Terrain at B.{0,200}/) ?? [''])[0]);
    await page.selectOption('#v3d-los-a', 'c1');
    await page.selectOption('#v3d-los-b', 'c2');
    await settle(page, 400);
    const los12 = await text(page, '#view .v3d-los__result');
    check('Everest / 3D view: Camp 1 to Camp 2 (25 m under the line) reads Not settled, as on the 30 m model, not Blocked',
      /Not settled/i.test(los12) && /crosses the straight line by 25 m, less than the \u00b1122 m elevation allowance/.test(los12) && !/Terrain blocks the straight line/.test(los12), los12.slice(0, 200));
    const core = await page.evaluate(async () => {
      const T = await import(new URL('core/terrain.js', document.baseURI).href);
      const t = window.__summit.store.get().terrain;
      const far = T.lineOfSight(t, [0, 0], [3, -3]);
      return { basis: far.basis, crosses: far.gapFill?.crossesFilled, share: t.gapShareAt(2.4, -2.4), pmThere: t.elevAllowanceAt(2.4, -2.4), pmSummit: t.elevAllowanceAt(0, 0), pmClean: t.elevAllowanceAt(0.4, 1.2) };
    });
    check('Everest: a sight line across the filled wall is marked; heights carry the 30 m allowance in every block with filled nodes (the summit\u2019s too) and \u00b119 m elsewhere',
      core.basis === 'geometric, about 16 m terrain surface, no refraction or diffraction' && core.crosses === true && core.share === 1 && core.pmThere === 122 && core.pmSummit === 122 && core.pmClean === 19, JSON.stringify(core));
    await page.locator('#view .v3d-los > summary').click();
    await settle(page, 300);
    // The height under the cursor: over a block with filled nodes it says so and gives the wide
    // range; over a block with none it gives the finer grid's own range and no such words.
    await page.getByRole('button', { name: 'Free orbit' }).click();
    await settle(page, 500);
    const spots = await page.evaluate(() => {
      const tv = document.querySelector('#view .tv');
      const t = window.__summit.store.get().terrain;
      const box = tv.querySelector('canvas.tv__canvas').getBoundingClientRect();
      const out = { filled: null, clean: null };
      for (let fy = 0.2; fy <= 0.8; fy += 0.04) {
        for (let fx = 0.2; fx <= 0.8; fx += 0.04) {
          const cx = box.left + box.width * fx, cy = box.top + box.height * fy;
          if (document.elementFromPoint(cx, cy)?.tagName !== 'CANVAS') continue;
          const hit = tv.terrainView.pickAt(cx, cy);
          if (!hit) continue;
          const near = t.gapShareNear(hit.xKm, hit.yKm, 0.2);
          if (near >= 0.02 && t.gapShareAt(hit.xKm, hit.yKm) >= 0.02 && !out.filled) out.filled = { cx, cy };
          if (near === 0 && !out.clean) out.clean = { cx, cy };
        }
      }
      return out;
    });
    const cursorAt = async (spot) => {
      if (!spot) return '';
      await page.mouse.move(spot.cx - 3, spot.cy - 3);
      await page.mouse.move(spot.cx, spot.cy);
      await settle(page, 300);
      return text(page, '#view [data-readout="cursor"]');
    };
    const spread = (t) => { const m = t.match(/range ([\d,]+)\u2013([\d,]+) m/); return m ? Number(m[2].replace(/,/g, '')) - Number(m[1].replace(/,/g, '')) : NaN; };
    const curFilled = await cursorAt(spots.filled), curClean = await cursorAt(spots.clean);
    check('Everest / 3D view: the height under the cursor over a block with filled nodes says so and carries the \u00b1122 m range',
      /filled terrain: about [\d.]+% of this 750 m block is filled from the 30 m model, which nodes is not recorded/.test(curFilled) && Math.abs(spread(curFilled) - 244) <= 1, curFilled.slice(0, 200) || 'no such point in view');
    check('Everest / 3D view: over a block with no filled nodes it carries the \u00b119 m range and no such words',
      curClean.length > 0 && !/filled/.test(curClean) && Math.abs(spread(curClean) - 38) <= 1, curClean.slice(0, 160) || 'no such point in view');
    const stray3 = await strayValues(page);
    check('Everest / 3D view: no "null", "undefined" or "NaN" is written out', stray3.length === 0, stray3.slice(0, 4).join('; '));
    await save(page, 'everest-view3d.png');

    // ---- K2: a 30 m peak beside it, unchanged ----
    await goView(page, 'live');
    timings.k2SelectMs = await timedSelect(page, 'k2', 'k2-abruzzi');
    await settle(page, 900);
    const k2 = await terrainInfo(page);
    check('K2: the 30 m grid is loaded (1,024 nodes, Copernicus GLO-30), drawn at the step it always was',
      k2.cols === 1024 && k2.sourceKind === 'glo30' && Math.abs(k2.spacingM - 31.28) < 0.01 && k2.mesh.step === (k2.mesh.software ? 3 : 2)
        && k2.mesh.triangles === (k2.mesh.software ? 232562 : 524288) && k2.mesh.normal === 1024 && k2.loadNote === null, JSON.stringify(k2));
    timings.k2Mesh = k2.mesh;
    await save(page, 'k2-live.png');
    const capK2 = await text(page, '#view .tv__caption summary');
    check('K2 / Live: the caption still says 30 m, names Copernicus GLO-30, and keeps its allowance',
      /True vertical scale \u00b7 30 m elevation model \(Copernicus GLO-30\) \u00b7 heights are estimates \(\u00b193 m allowance\)/.test(capK2) && !/16 m|NASA/.test(capK2), capK2);
    await page.locator('#view .tv__caption summary').click();
    const listK2 = await text(page, '#view .tv__caption ul');
    check('K2 / Live: the Copernicus attribution is shown, and nothing about NASA data, gap filling or a vertical shift',
      /Attribution: produced using Copernicus WorldDEM-30/.test(listK2) && /Grid spacing 31\.3 m/.test(listK2) && !/Citation: Shean|Gap filling|shifted by one constant|Lines of sight: a result/.test(listK2), listK2.slice(0, 200));
    check('K2 / Live: the opened caption says how coarse the drawn surface is',
      (k2.mesh.software ? /drawn from every 3rd grid point, about 94 m apart/ : /drawn from every 2nd grid point, about 63 m apart/).test(listK2) && /worked out on the full 30 m grid/.test(listK2));
    await page.locator('#view .tv__caption summary').click();
    await goView(page, 'hazards');
    await page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz-classes')?.innerText ?? ''), null, { timeout: 60000 });
    const hzK2 = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    check('K2 / Hazards: basis, table header, profile and slope key all say 30 m, as before',
      /geometry-only, 30 m terrain, not an avalanche forecast/i.test(hzK2) && /Geometry-derived \u00b7 30 m terrain/i.test(hzK2)
        && /Profile along the straight route line \u00b7 30 m terrain/i.test(hzK2) && /Ground slope, averaged over 30\u201360 m/.test(hzK2) && !/16 m|averaged to 30 m cells/.test(hzK2));
    await goView(page, 'view3d');
    await settle(page, 600);
    const v3K2 = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    check('K2 / 3D view: the preview note says 30 m elevation data (Copernicus GLO-30)', /Browser preview built from 30 m elevation data \(Copernicus GLO-30\)\./.test(v3K2));
    await save(page, 'k2-view3d.png');

    // Back to Everest: the fine grid comes from the cache and is drawn again.
    await goView(page, 'live');
    timings.everestReselectMs = await timedSelect(page, 'everest', 'everest-south-col');
    await settle(page, 600);
    check('Everest again after K2: the fine grid, not the 30 m one', (await terrainInfo(page)).cols === 2305);
    check('no console errors or page errors (Everest and K2, three views each)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ---- The fine file fails: the 30 m file is used, with a visible note ----
  {
    const { page, errors } = await open(browser, { allow: [/Failed to load resource/, /404/] });
    await page.route('**/terrain/hma/everest.bin', (route) => route.fulfill({ status: 404, body: 'not found' }));
    const warnings = [];
    page.on('console', (m) => { if (m.type() === 'warning') warnings.push(m.text()); });
    await boot(page, 'live');
    await settle(page, 900);
    const fb = await terrainInfo(page);
    check('fallback: with the fine file missing, Everest loads the 30 m file', fb.cols === 1152 && fb.sourceKind === 'glo30' && fb.pm === 122 && fb.mesh.step === (fb.mesh.software ? 3 : 2) && fb.mesh.triangles === (fb.mesh.software ? 294912 : 663552), JSON.stringify(fb));
    const cap = await text(page, '#view .tv__caption summary');
    check('fallback / Live: the caption says so without being opened, and names the 30 m model',
      /Finer terrain not loaded \u00b7 30 m model shown instead/.test(cap) && /30 m elevation model \(Copernicus GLO-30\)/.test(cap) && /\u00b1122 m allowance/.test(cap), cap);
    check('fallback / Live: the note is visible on the page', await page.locator('#view .tv__caption-fallback').isVisible());
    check('fallback: the console records what happened', warnings.some((w) => /hma\/everest\.json could not be loaded; using everest\.json/.test(w)), warnings.slice(0, 2).join(' | '));
    await save(page, 'everest-fallback-live.png');
    await goView(page, 'hazards');
    await page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz-classes')?.innerText ?? ''), null, { timeout: 60000 });
    const hz = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    check('fallback / Hazards: the note is shown and the wording is the 30 m wording',
      await page.locator('#view .hz-terrain-note').isVisible() && /finer terrain file for this peak could not be loaded/.test(hz) && /geometry-only, 30 m terrain, not an avalanche forecast/i.test(hz) && !/\b16 m terrain|NASA/.test(hz),
      `${await page.locator('#view .hz-terrain-note').count()} note(s); ${(hz.match(/.{30}\b16 m.{30}/) ?? [''])[0]}`);
    await goView(page, 'view3d');
    await settle(page, 600);
    check('fallback / 3D view: the note is shown and the summit note uses the 30 m high point',
      await page.locator('#view .v3d__terrain-note').isVisible() && /reads 8,738 m, 97 m from the listed position/.test(await text(page, '#view .v3d__summit-height')));
    // The connection comes back: choosing the peak again tries the finer file again.
    await page.unroute('**/terrain/hma/everest.bin');
    await goView(page, 'live');
    await selectRoute(page, 'k2', 'k2-abruzzi');
    await selectRoute(page, 'everest', 'everest-south-col');
    await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles);
    await settle(page, 600);
    const back = await terrainInfo(page);
    check('fallback: it is not kept; the next time Everest is chosen the finer grid loads and the note is gone',
      back.cols === 2305 && back.loadNote === null && await page.locator('#view .tv__caption-fallback').count() === 0, JSON.stringify(back));
    check('no console errors or page errors (fallback)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ---- The index cannot be used to reach outside terrain/ ----
  {
    const { page, errors } = await open(browser);
    const asked = [];
    page.on('request', (r) => asked.push(r.url()));
    await page.route('**/terrain/index.json', async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      json.peaks.everest = { file: '../data/peaks.json', cols: 2, rows: 2, halfWidthKm: 18 };
      json.peaks.k2 = { file: 'hma/../k2.json', cols: 1024, rows: 1024, halfWidthKm: 16 };
      await route.fulfill({ response: res, json });
    });
    await boot(page, 'live');
    await settle(page, 500);
    const noTerrain = await page.evaluate(() => window.__summit.store.get().terrain === null);
    check('path rule: an index entry with ".." loads no terrain and requests nothing', noTerrain && !asked.some((u) => /\.\.|peaks\.bin|%2e/i.test(u)), asked.filter((u) => /terrain|\.bin/.test(u)).join(' '));
    check('path rule: the page says there is no terrain model', /No terrain model for Everest yet/.test(await text(page, '#view .tv__caption summary')));
    check('no console errors or page errors (path rule)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }
  console.log(`TIMINGS ${JSON.stringify(timings)}`);
});
