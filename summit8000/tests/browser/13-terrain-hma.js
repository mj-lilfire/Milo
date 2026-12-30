// Eleven peaks on finer terrain files (terrain/hma/<id>.*, generator 2.0 with a per-node fill
// mask) beside three on 30 m files: the fine grid and its mask load, captions and notes come
// from each file's own description, filled terrain is marked node by node, lines of sight say
// which allowance settled them, the cost stays where it was, a failed fine file falls back to
// the 30 m file and a failed mask to the block rule, each with a visible note.
// HMA_SHOTS (optional): folder for the screenshots (Everest Live, Hazards, Hazards profile, 3D
// view; K2, Makalu and Shishapangma Live; Dhaulagiri Live).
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
    fillMode: t?.gapFill?.mode ?? null, fillPm: t?.gapFill?.fillAllowanceM ?? null, maskBytes: t?.fillMask?.length ?? null, maskNote: t?.gapFill?.maskNote ?? null,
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

// Allowances the documented rules give on each switched peak: [measured terrain, filled terrain] in metres.
const SWITCHED = {
  everest: [110, 122], lhotse: [105, 169], 'cho-oyu': [83, 153], shishapangma: [102, 241], makalu: [87, 440], k2: [80, 93],
  'broad-peak': [131, 132], 'gasherbrum-ii': [83, 115], 'gasherbrum-i': [89, 125], 'nanga-parbat': [129, 129], manaslu: [140, 140],
};
// Peaks whose figure on measured terrain is the model disagreement; the others' is the summit check.
const BY_DISAGREEMENT = ['everest', 'cho-oyu', 'makalu', 'k2', 'lhotse'];
const ON_30M = { kangchenjunga: 'kangchenjunga-sw-face', 'annapurna-i': 'annapurna-north-face', dhaulagiri: 'dhaulagiri-ne-ridge' };
const baseline = (id) => JSON.parse(fs.readFileSync(new URL(`../fixtures/${id}-glo30-baseline.json`, import.meta.url), 'utf8'));
const terrainFiles = (urls) => urls.filter((u) => /\/terrain\/.*\.(bin|json)$/.test(u) && !/index\.json$/.test(u)).map((u) => u.replace(/^.*\/terrain\//, ''));

run('finer terrain on eleven peaks beside three 30 m peaks', async (browser) => {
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
    check('Everest: the fine grid is loaded with its fill mask (2,305 nodes, 15.6 m spacing, NASA 8 m data with GLO-30 fill)',
      ev.cols === 2305 && ev.spacingM === 15.625 && ev.sourceKind === 'hma8m-glo30-fill' && ev.loadNote === null && ev.fillMode === 'mask' && ev.maskBytes === 2305 * 2305 && ev.maskNote === null, JSON.stringify(ev));
    const evFiles = terrainFiles(requests).sort();
    check('Everest: only its own files are requested: the grid, its description, its mask once, and the 30 m description (not the 30 m data, no other peak)',
      JSON.stringify(evFiles) === JSON.stringify(['everest.json', 'hma/everest.bin', 'hma/everest.fill.bin', 'hma/everest.json']), evFiles.join(' '));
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
    check('Everest / Live: the caption gives the allowance as what it is, for measured and for filled terrain', /\u00b1110 m on measured terrain, how far two models differ, not a measured accuracy; \u00b1122 m on filled terrain/.test(cap), cap);
    await save(page, 'everest-live.png');
    await page.locator('#view .tv__caption summary').click();
    const list = await text(page, '#view .tv__caption ul:not(.tv__wplist)');
    check('Everest / Live: the opened caption gives spacing, the single-constant shift and the gap-fill share',
      /Grid spacing 15\.6 m/.test(list) && /shifted by one constant, \+25\.35 m/.test(list) && /Gap filling: 1\.3% of the grid nodes are not measured 8 m data/.test(list), list.slice(0, 300));
    check('Everest / Live: both the NASA citation and the Copernicus attribution are shown',
      /Citation: Shean, D\. \(2017\)\. High Mountain Asia 8-meter DEM Mosaics.*doi:10\.5067\/KXOVQ9L172S2/.test(list)
        && /Attribution: produced using Copernicus WorldDEM-30 \u00a9 DLR e\.V\./.test(list) && !/\u00c2/.test(list), list.slice(-500));
    check('Everest / Live: the opened caption gives the mask rule, the join figures from the file, the vertical spread, and how sight lines are weighed',
      /The file records this node by node\. A height, a profile sample, a sight-line sample or a hazard cell is treated as measured only when every node it is worked out from is measured; otherwise it is marked as filled terrain and carries the 30 m allowance of \u00b1122 m/.test(list)
        && /12\.3 m in the middle of the range \(median\), 82\.7 m at the 99th percentile and 263\.9 m at most/.test(list)
        && /the same shift differs by 12\.6 m between the lowest and the highest square/.test(list)
        && /Lines of sight: a result is called blocked or not blocked only when it clears \u00b1122 m, the 30 m model\u2019s allowance/.test(list)
        && /the two terrain models differ by 109\.3 m or less at 95% of them/.test(list),
      (list.match(/Gap filling:.{0,200}/) ?? [''])[0]);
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
      /Geometry-derived \u00b7 16 m terrain averaged to 30 m cells/i.test(hz) && /Profile along the mapped route line \u00b7 16 m terrain/i.test(hz) && /Ground slope, averaged over 16\u201332 m/.test(hz));
    // Every "30 m" on the page has to sit in a phrase that is true of this terrain: the 30 m model
    // as the fill source or the comparison, the 30 m cells the slopes are averaged to, or the
    // sampling size the unseen features are measured against. Anything else is a leftover.
    const allowed30 = [
      /[Tt]he 30 m model/g, /30 m model used for gap filling/g, /averaged to 30 m cells/g, /(on|as on) the 30 m peaks/g,
      /the 30 m (allowance|terrain file|files)\b/g, /peaks on 30 m terrain/g, /on smoothed 30 m terrain/g, /on a 30 m grid\)/g,
      /files are about 30 m/g, /a 30 m radar surface model/g, /far below 30 m sampling/g, /than a 30 m cell/g,
    ];
    let rest = hzAllEarly;
    for (const re of allowed30) rest = rest.replace(re, ' ');
    const left = rest.match(/.{0,40}\b30 m\b.{0,40}/g) ?? [];
    check('Everest / Hazards: every "30 m" on the page is in a phrase that is true of this terrain',
      left.length === 0 && !/Geometry-derived \u00b7 30 m terrain/i.test(hz) && !/route line \u00b7 30 m terrain/i.test(hz) && !/averaged over 30\u201360 m/.test(hz) && !/\b30 m elevation (model|data)\b/.test(hz),
      left.slice(0, 4).join(' | '));
    check('Everest / Hazards: the allowance is given with its basis, and the profile says the whole line is measured',
      /Elevation allowance \u00b1110 m \(the two terrain models differ .*not a measured accuracy; not a confidence interval\)/.test(hz) && /Every sample of the line is on measured 8 m data/.test(hz) && !/in blocks that hold terrain filled/.test(hz),
      (hz.match(/Elevation allowance[^.]*\.[^.]*\./) ?? [''])[0]);
    check('Everest / Hazards: the limits explain the averaging, the gap filling, exactly what is done at the joins, and the vertical shift',
      /Only that baseline is matched: the classes are not the 30 m model\u2019s/.test(hz) && /five sections above about 8,300 m read 8 to 14 degrees steeper/.test(hz)
        && /filled from the 30 m model \(1\.3% of the grid is not measured 8 m data\)/.test(hz) && /one constant \(\+25\.35 m\)/.test(hz)
        && /A join is a pair of neighbouring grid nodes of which one is measured and the other is not/.test(hz)
        && /more than two grid spacings \(31 m, a threshold chosen for this tool, not a figure from the data\)/.test(hz)
        && /6,457 of this file\u2019s 51,209 joins/.test(hz)
        && /It is left out of each section\u2019s slope range and mean, slope-band share, runout share, fall class, drop and lee share/.test(hz)
        && /No runout trace is started from a slope-band cell whose slope is taken across such a join/.test(hz)
        && /263\.9 m at most/.test(hz) && !/thresholds mean the same thing|close to, not identical with/.test(hz),
      (hz.match(/What this layer does at the joins.{0,160}/) ?? ['(joins text not found)'])[0]);
    // The top of the route passes a filled patch 110 m east of the summit: the rows say how many
    // samples have filled terrain in reach and how many were left out at join steps.
    const rowText = async (name) => (await page.locator('#view tbody tr', { hasText: name }).first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    const hillary = await rowText('Hillary Step to summit'), southSummit = await rowText('South Summit to Hillary Step');
    check('Everest / Hazards: the top section, along the mapped line, says how many samples sit at join steps and are left out; the one below it is all measured',
      /11 of 15 samples have filled terrain within reach of their figures, and 10 of those sit at a join step and are left out/.test(hillary) && /\(10 more left out at join steps\)/.test(hillary) && /Sampled along the mapped route line/.test(hillary)
        && /every sample of this section is on measured 8 m data/.test(southSummit),
      `${(hillary.match(/Filled terrain.{0,200}/) ?? ['(no row)'])[0]} | ${(southSummit.match(/Filled terrain.{0,200}/) ?? ['(no row)'])[0]}`);
    const lhotse = await rowText('Lhotse Face');
    check('Everest / Hazards: a section on measured terrain throughout says so', /Filled terrain none every sample of this section is on measured 8 m data/.test(lhotse), (lhotse.match(/Filled terrain.{0,80}/) ?? ['(no row)'])[0]);
    const filledNote = await text(page, '#view .hz-filled-note');
    check('Everest / Hazards: the overlay says how many sampled cells have filled terrain in reach and how many are left untinted at join steps',
      /Filled terrain: [\d,]+ of [\d,]+ sampled cells have terrain within reach that is not measured 8 m data/.test(filledNote) && /sit where filled and measured terrain meet at a height step the slope does not explain; those are not tinted/.test(filledNote), filledNote.slice(0, 200));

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
    // What the terrain itself says at the point that was picked, to hold the inspector against.
    const truthAt = (found) => page.evaluate(({ x, y }) => {
      const t = window.__summit.store.get().terrain;
      const k = t.fillCountIn(x, y, 0.06 + 0.03125);
      return { filled: t.filledAt(x, y), nodes: k.nodes, filledNodes: k.filled, stepNodes: k.stepNodes, pm: t.elevAllowanceAt(x, y) };
    }, { x: found.xKm, y: found.yKm });
    // A filled point: the wall 3.7 km south-east of the summit (30 m data, not shifted).
    const wall = await clickTerrainAt(2.125, -2.96875, 0.3);
    const wallTruth = wall.found ? await truthAt(wall.found) : null;
    check('Everest / Hazards: clicking the filled wall shows the height as filled terrain, a Filled terrain row and the \u00b1122 m range',
      wallTruth && wallTruth.filled === true && /Height here filled terrain/.test(wall.inspect) && /Filled terrain/.test(wall.inspect) && Math.abs(widthOf(wall.inspect) - 244) <= 1,
      `${wall.found ? `picked ${wall.found.xKm.toFixed(3)}, ${wall.found.yKm.toFixed(3)} ${JSON.stringify(wallTruth)}` : 'no pick'}; ${wall.inspect.slice(0, 200)}`);
    // A join step: the 264 m step 5 km west of the summit, the largest in the file.
    const join = await clickTerrainAt(-5.046875, -1.96875, 0.04);
    const joinTruth = join.found ? await truthAt(join.found) : null;
    check('Everest / Hazards: clicking beside the largest join step shows a Join step row that says the point is left out of section figures',
      joinTruth && joinTruth.stepNodes > 0 && /Join step left out of section figures/.test(join.inspect) && /at a height step that the slope on either side does not explain/.test(join.inspect) && /263\.9 m at most/.test(join.inspect),
      `${join.found ? `picked ${join.found.xKm.toFixed(3)}, ${join.found.yKm.toFixed(3)} ${JSON.stringify(joinTruth)}` : 'no pick'}; ${join.inspect.slice(0, 200)}`);
    const clean = await clickTerrainAt(0.4, 1.2, 0.1);
    const cleanTruth = clean.found ? await truthAt(clean.found) : null;
    check('Everest / Hazards: a point with only measured nodes in reach says measured, has no Filled terrain row and carries the \u00b1110 m range',
      cleanTruth && cleanTruth.filledNodes === 0 && /Terrain here measured every grid node within 91 m of this point is measured 8 m data/.test(clean.inspect) && !/Filled terrain|Join step/.test(clean.inspect) && Math.abs(widthOf(clean.inspect) - 220) <= 1,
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
    // What core says of the same line: every sample measured or not, and the allowance that follows.
    const losCore = (a, b) => page.evaluate(async ({ a, b }) => {
      const T = await import(new URL('core/terrain.js', document.baseURI).href);
      const R = await import(new URL('core/routes.js', document.baseURI).href);
      const st = window.__summit.store.get();
      const poly = R.routePolylineKm(st.route, st.peak);
      const A = poly.find((w) => w.id === a), B = poly.find((w) => w.id === b);
      const l = T.lineOfSight(st.terrain, { x: A.x, y: A.y }, { x: B.x, y: B.y });
      const la = T.losAllowance(st.terrain, l);
      return { allMeasured: l.gapFill.allMeasured, filledSamples: l.gapFill.filledSamples, samples: l.gapFill.samples, settleM: la.settleM, applied: la.applied, note: la.note, clearance: l.minClearanceM };
    }, { a, b });
    const c2s = await losCore('c2', 'summit');
    check('Everest / 3D view: Camp 2 to the summit is worked out on the fine grid and says which allowance was used and why',
      /Distance on the map/.test(los) && los.includes(c2s.note) && los.includes(`Allowance used \u00b1${c2s.settleM} m`) && !/terrain heights are \u00b1/.test(los)
        && c2s.settleM === 122 && (c2s.allMeasured ? /every sample on this line is measured 8 m data/.test(los) : /Filled terrain on the line/.test(los)),
      `${JSON.stringify({ ...c2s, note: undefined })} ${los.slice(0, 200)}`);
    check('Everest / 3D view: the end at the summit is measured terrain with the \u00b1110 m range and no filled-terrain words', /Terrain at B 8,83\d m range 8,7[23]\d\u20138,9[34]\d m/.test(los) && !/Terrain at B[^A]*filled terrain/.test(los), (los.match(/Terrain at B.{0,200}/) ?? [''])[0]);
    await page.selectOption('#v3d-los-a', 'c1');
    await page.selectOption('#v3d-los-b', 'c2');
    await settle(page, 400);
    const los12 = await text(page, '#view .v3d-los__result');
    const c12 = await losCore('c1', 'c2');
    check('Everest / 3D view: Camp 1 to Camp 2, every sample measured, is weighed against \u00b1122 m and reads Not settled (25 m under the line), and the result says so',
      c12.allMeasured === true && c12.filledSamples === 0 && c12.settleM === 122 && /Not settled/i.test(los12) && !/Terrain blocks the straight line/.test(los12)
        && /weighed against \u00b1122 m, the 30 m model\u2019s allowance: every sample on this line is measured 8 m data, but one summit comparison does not show how good the finer grid is along it/.test(los12)
        && /Allowance used \u00b1122 m the 30 m model\u2019s allowance, on measured and filled terrain alike/.test(los12), los12.slice(0, 260));
    const core = await page.evaluate(async () => {
      const T = await import(new URL('core/terrain.js', document.baseURI).href);
      const t = window.__summit.store.get().terrain;
      const far = T.lineOfSight(t, [0, 0], [3, -3]);
      const la = T.losAllowance(t, far);
      return { basis: far.basis, crosses: far.gapFill?.crossesFilled, allMeasured: far.gapFill?.allMeasured, settleM: la.settleM, note: la.note, pmFilled: t.elevAllowanceAt(2.125, -2.96875), pmFeathered: t.elevAllowanceAt(0.109375, -0.015625), pmSummit: t.elevAllowanceAt(0, 0), pmClean: t.elevAllowanceAt(0.4, 1.2) };
    });
    check('Everest: a sight line across the filled wall is weighed against the 30 m allowance; heights carry \u00b1122 m on filled and feathered nodes and \u00b1110 m on measured ones (the summit\u2019s too)',
      core.basis === 'geometric, about 16 m terrain surface, no refraction or diffraction' && core.crosses === true && core.allMeasured === false && core.settleM === 122
        && /1\.62 km of this line is on terrain that is filled from the 30 m model or altered/.test(core.note) && core.pmFilled === 122 && core.pmFeathered === 122 && core.pmSummit === 110 && core.pmClean === 110, JSON.stringify(core));
    await page.locator('#view .v3d-los > summary').click();
    await settle(page, 300);
    // The height under the cursor: over a block with filled nodes it says so and gives the wide
    // range; over a block with none it gives the finer grid's own range and no such words.
    await page.getByRole('button', { name: 'Free orbit' }).click();
    await settle(page, 500);
    // Look at the filled wall south-east of the summit, so that filled and measured ground are both in view.
    await page.evaluate(() => {
      const t = window.__summit.store.get().terrain;
      const z = t.elevationAt(2.125, -2.96875);
      document.querySelector('#view .tv').terrainView.setCamera({ position: { xKm: 2.4, yKm: -4.6, altM: z + 1500 }, target: { xKm: 2.125, yKm: -2.96875, altM: z } });
    });
    await settle(page, 600);
    const spots = await page.evaluate(() => {
      const tv = document.querySelector('#view .tv');
      const t = window.__summit.store.get().terrain;
      const box = tv.querySelector('canvas.tv__canvas').getBoundingClientRect();
      const out = { filled: null, clean: null };
      for (let fy = 0.2; fy <= 0.8; fy += 0.02) {
        for (let fx = 0.2; fx <= 0.8; fx += 0.02) {
          const cx = box.left + box.width * fx, cy = box.top + box.height * fy;
          if (document.elementFromPoint(cx, cy)?.tagName !== 'CANVAS') continue;
          const hit = tv.terrainView.pickAt(cx, cy);
          if (!hit) continue;
          const k = t.fillCountIn(hit.xKm, hit.yKm, 0.1);
          if (k.filled === k.nodes && !out.filled) out.filled = { cx, cy };
          if (k.filled === 0 && !out.clean) out.clean = { cx, cy };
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
    check('Everest / 3D view: the height under the cursor over filled terrain says what the fill is and carries the \u00b1122 m range',
      /filled terrain: (filled from the 30 m model|an 8 m reading rejected)/.test(curFilled) && Math.abs(spread(curFilled) - 244) <= 1, curFilled.slice(0, 200) || 'no such point in view');
    check('Everest / 3D view: over measured terrain it carries the \u00b1110 m range and no such words',
      curClean.length > 0 && !/filled/.test(curClean) && Math.abs(spread(curClean) - 220) <= 1, curClean.slice(0, 160) || 'no such point in view');
    const stray3 = await strayValues(page);
    check('Everest / 3D view: no "null", "undefined" or "NaN" is written out', stray3.length === 0, stray3.slice(0, 4).join('; '));
    await save(page, 'everest-view3d.png');

    // ---- K2: now on a finer file of its own (2,049 nodes over 32 km) ----
    const before = requests.length;
    await goView(page, 'live');
    timings.k2SelectMs = await timedSelect(page, 'k2', 'k2-abruzzi');
    await settle(page, 900);
    const k2 = await terrainInfo(page);
    check('K2: its fine grid is loaded with its mask (2,049 nodes, 15.6 m spacing worked out from the file), drawn with no more triangles than Everest',
      k2.cols === 2049 && k2.sourceKind === 'hma8m-glo30-fill' && k2.spacingM === 32000 / 2048 && k2.fillMode === 'mask' && k2.maskBytes === 2049 * 2049
        && k2.mesh.step === (k2.mesh.software ? 6 : 4) && k2.mesh.triangles <= ev.mesh.triangles && k2.mesh.triangles === (k2.mesh.software ? 233928 : 524288) && k2.loadNote === null, JSON.stringify(k2));
    timings.k2Mesh = k2.mesh;
    const k2Files = terrainFiles(requests.slice(before)).sort();
    check('K2: choosing it requests its own four files and nothing of any other peak',
      JSON.stringify(k2Files) === JSON.stringify(['hma/k2.bin', 'hma/k2.fill.bin', 'hma/k2.json', 'k2.json']), k2Files.join(' '));
    await save(page, 'k2-live.png');
    const capK2 = await text(page, '#view .tv__caption summary');
    check('K2 / Live: the caption names the 16 m grid and gives both allowances from its own file',
      /True vertical scale \u00b7 16 m elevation model \(NASA High Mountain Asia 8 m data, gaps filled from the 30 m model\) \u00b7 heights are estimates \(\u00b180 m on measured terrain, how far two models differ, not a measured accuracy; \u00b193 m on filled terrain\)/.test(capK2), capK2);
    await page.locator('#view .tv__caption summary').click();
    const listK2 = await text(page, '#view .tv__caption ul:not(.tv__wplist)');
    check('K2 / Live: the notes are K2\u2019s own: its shift, its fill share, its join figures, its vertical spread, both credits, its summit figure',
      /shifted by one constant, \+20\.51 m/.test(listK2) && /Gap filling: 15% of the grid nodes are not measured 8 m data/.test(listK2) && /182\.6 m at most/.test(listK2)
        && /differs by 12\.7 m between the lowest and the highest square/.test(listK2) && /Citation: Shean, D\. \(2017\)/.test(listK2) && /Attribution: produced using Copernicus WorldDEM-30/.test(listK2)
        && /reads 8,606 m, 109 m from the listed position/.test(listK2) && !/25\.35|263\.9|Measured on this peak|differ by 109\.3 m/.test(listK2) && /differ by 79\.1 m or less at 95% of them/.test(listK2), (listK2.match(/Gap filling:.{0,160}/) ?? [''])[0]);
    await page.locator('#view .tv__caption summary').click();
    await goView(page, 'hazards');
    await page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz-classes')?.innerText ?? ''), null, { timeout: 60000 });
    const hzK2 = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    check('K2 / Hazards: basis, table header and profile name the 16 m grid averaged to 30 m cells, with K2\u2019s own join figures and no Everest sentence',
      /geometry-only, 16 m terrain averaged to 30 m cells/i.test(hzK2) && /Geometry-derived \u00b7 16 m terrain averaged to 30 m cells/i.test(hzK2)
        && /Profile along straight lines between waypoints, not the route \u00b7 16 m terrain/i.test(hzK2) && /182\.6 m at most/.test(hzK2) && /one constant \(\+20\.51 m\)/.test(hzK2)
        && /km of the line is on terrain that is not measured 8 m data \(filled from the 30 m model, or altered\); the allowance there is \u00b193 m/.test(hzK2)
        && !/five sections above about 8,300 m|Hillary Step/.test(hzK2), (hzK2.match(/Elevation allowance[^.]*\.[^.]*\./) ?? [''])[0]);
    const strayK2 = await strayValues(page);
    check('K2 / Hazards: no "null", "undefined" or "NaN" is written out', strayK2.length === 0, strayK2.slice(0, 4).join('; '));
    await goView(page, 'view3d');
    await settle(page, 600);
    const v3K2 = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    check('K2 / 3D view: the preview note says 16 m elevation data from the NASA 8 m data', /Browser preview built from 16 m elevation data \(NASA High Mountain Asia 8 m data, gaps filled from the 30 m model\)\./.test(v3K2));
    await save(page, 'k2-view3d.png');

    // Back to Everest: the fine grid and its mask come from the cache; nothing is fetched again.
    await goView(page, 'live');
    timings.everestReselectMs = await timedSelect(page, 'everest', 'everest-south-col');
    await settle(page, 600);
    check('Everest again after K2: the fine grid with its mask, not the 30 m one', (await terrainInfo(page)).cols === 2305 && (await terrainInfo(page)).fillMode === 'mask');
    const all = terrainFiles(requests);
    check('each grid and each mask was fetched once in the whole visit',
      ['hma/everest.bin', 'hma/everest.fill.bin', 'hma/k2.bin', 'hma/k2.fill.bin'].every((f) => all.filter((u) => u === f).length === 1) && all.every((u) => /everest|k2/.test(u)), all.join(' '));
    check('no console errors or page errors (Everest and K2, three views each)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ---- Every switched peak loads with the caption its own file gives; the three 30 m peaks are unchanged ----
  {
    const { page, errors } = await open(browser);
    let requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await boot(page, 'live');
    await settle(page, 600);
    const routesOf = await page.evaluate(() => Object.fromEntries(window.__summit.store.get().peaks.map((p) => [p.id, p.routes[0]])));
    for (const [id, [pm, fillPm]] of Object.entries(SWITCHED)) {
      await goView(page, 'live');
      requests = [];
      const ms = await timedSelect(page, id, routesOf[id]);
      await settle(page, 700);
      const info = await terrainInfo(page);
      const cap = await text(page, '#view .tv__caption summary');
      const want = `16 m elevation model (NASA High Mountain Asia 8 m data, gaps filled from the 30 m model) \u00b7 heights are estimates (\u00b1${pm} m on measured terrain${BY_DISAGREEMENT.includes(id) ? ', how far two models differ, not a measured accuracy' : ', from one summit check, not a measured accuracy'}; \u00b1${fillPm} m on filled terrain)`;
      const files = terrainFiles(requests);
      check(`${id}: the finer grid and its mask load (${id === 'everest' ? '2,305' : '2,049'} nodes) and the caption is the one its file gives (\u00b1${pm} m measured, \u00b1${fillPm} m filled)`,
        info.cols === (id === 'everest' ? 2305 : 2049) && info.spacingM === 15.625 && info.fillMode === 'mask' && info.loadNote === null && info.maskNote === null && info.pm === pm && info.fillPm === fillPm && cap.includes(want),
        `${JSON.stringify({ cols: info.cols, pm: info.pm, fillPm: info.fillPm, mode: info.fillMode })} ${cap.slice(0, 200)}`);
      check(`${id}: only its own terrain files are requested`, files.length <= 4 && files.every((f) => f === `${id}.json` || f.startsWith(`hma/${id}.`)), files.join(' '));
      const px = await canvasPixels(page);
      check(`${id}: the canvas is drawn and not blank`, px && px.variance > 200, px ? `variance ${px.variance.toFixed(0)}` : 'no canvas');
      timings[`${id}SelectMs`] = ms;
      if (['makalu', 'shishapangma'].includes(id)) {
        await save(page, `${id}-live.png`);
        await page.locator('#view .tv__caption summary').click();
        const list = await text(page, '#view .tv__caption ul:not(.tv__wplist)');
        check(`${id}: the summit note says the top of the peak in the finer file is 30 m data, not measured`,
          /Summit height: listed .*In the finer terrain file the top of this peak is not measured 8 m data: it is 30 m data \(Copernicus GLO-30\), shifted by about \+\d+ m to meet the measured data at the edge of a gap\./.test(list), (list.match(/Summit height:.{0,330}/) ?? [''])[0]);
        if (id === 'makalu') check('makalu: the notes carry the file\u2019s warning about its vertical spread (25.6 m)', /differs by 25\.6 m between the lowest and the highest square\. Warning carried by the file: spread exceeds 15 m/.test(list), (list.match(/Vertical shift, checked.{0,220}/) ?? [''])[0]);
        await page.locator('#view .tv__caption summary').click();
      }
      if (id === 'manaslu') {
        await page.locator('#view .tv__caption summary').click();
        const list = await text(page, '#view .tv__caption ul:not(.tv__wplist)');
        check('manaslu: the summit note says the top is 30 m data', /reads 8,037 m, 119 m from the listed position.*the top of this peak is not measured 8 m data: it is 30 m data \(Copernicus GLO-30\), shifted by about \u22128 m/.test(list), (list.match(/Summit height:.{0,330}/) ?? [''])[0]);
        check('manaslu: the allowance note says the summit check rests on filled terrain', /the summit position or the high point beside it is filled terrain, so this check rests on the 30 m model\u2019s surface/.test(list));
        await page.locator('#view .tv__caption summary').click();
      }
    }
    for (const id of ['gasherbrum-i', 'broad-peak', 'gasherbrum-ii', 'nanga-parbat']) {
      await goView(page, 'live');
      await selectRoute(page, id, routesOf[id]);
      await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles);
      await settle(page, 400);
      const list = (await page.locator('#view .tv__caption ul:not(.tv__wplist)').evaluate((n) => n.textContent)).replace(/\s+/g, ' ');
      const spread = { 'gasherbrum-i': '29.3', 'broad-peak': '22.9', 'gasherbrum-ii': '19.5', 'nanga-parbat': '18.7' }[id];
      check(`${id}: the terrain notes show the file\u2019s vertical-spread warning (${spread} m)`, list.includes(`differs by ${spread} m between the lowest and the highest square. Warning carried by the file: spread exceeds 15 m`), (list.match(/Vertical shift, checked.{0,220}/) ?? [''])[0]);
    }
    // The three peaks left on the 30 m model: same file, same caption, same figures as recorded.
    for (const [id, routeId] of Object.entries(ON_30M)) {
      const fx = baseline(id);
      await goView(page, 'live');
      requests = [];
      await timedSelect(page, id, routeId);
      await settle(page, 600);
      const info = await terrainInfo(page);
      const cap = await text(page, '#view .tv__caption summary');
      const files = terrainFiles(requests).sort();
      const now = await page.evaluate(async () => {
        const H = await import(new URL('core/hazard.js', document.baseURI).href);
        const T = await import(new URL('core/terrain.js', document.baseURI).href);
        const R = await import(new URL('core/routes.js', document.baseURI).href);
        const st = window.__summit.store.get();
        // Along the reference line the figures were recorded on: the route data's waypoints have moved since.
        const ref = await (await fetch(new URL(`tests/fixtures/reference-lines/${st.route.id}.json`, document.baseURI))).json();
        const poly = R.routePolylineKm(ref, st.peak);
        const prof = T.profileAlong(st.terrain, poly);
        const hz = H.hazardAlongRoute(st.terrain, poly, { sections: ref.sections, windFromDeg: 270 });
        return { release: H.computeRunout(st.terrain).releaseCells, samples: prof.samples.length, ascentM: +prof.ascentM.toFixed(6), means: hz.sections.map((s) => +s.slopeDeg.mean.toFixed(6)), basis: hz.basis };
      });
      check(`${id}: still on its 30 m file (1,024 nodes, Copernicus GLO-30), with the caption and allowance it had (\u00b1${fx.elevPlusMinusM} m)`,
        info.cols === 1024 && info.sourceKind === 'glo30' && info.fillMode === null && info.pm === fx.elevPlusMinusM
          && cap.includes(`30 m elevation model (Copernicus GLO-30) \u00b7 heights are estimates (\u00b1${fx.elevPlusMinusM} m allowance)`) && !/16 m|NASA/.test(cap)
          && JSON.stringify(files) === JSON.stringify([`${id}.bin`, `${id}.json`]), `${JSON.stringify({ cols: info.cols, pm: info.pm })} ${files.join(' ')} ${cap.slice(0, 120)}`);
      check(`${id}: runout, profile and section slopes are what the recorded baseline holds`,
        now.release === fx.runout.releaseCells && now.samples === fx.profile.samples && now.ascentM === fx.profile.ascentM && JSON.stringify(now.means) === JSON.stringify(fx.sections.map((s) => s.slopeDeg.mean))
          && now.basis === 'geometry-only, 30 m terrain, not an avalanche forecast', JSON.stringify({ release: [now.release, fx.runout.releaseCells], samples: [now.samples, fx.profile.samples], ascent: [now.ascentM, fx.profile.ascentM] }));
      if (id === 'dhaulagiri') {
        await save(page, 'dhaulagiri-live.png');
        await page.locator('#view .tv__caption summary').click();
        const list = await text(page, '#view .tv__caption ul:not(.tv__wplist)');
        check('dhaulagiri / Live: the Copernicus attribution is shown, and nothing about NASA data, gap filling, joins or a vertical shift',
          /Attribution: produced using Copernicus WorldDEM-30/.test(list) && /Grid spacing 31\.3 m/.test(list) && !/Citation: Shean|Gap filling|shifted by one constant|Lines of sight: a result|square by square/.test(list), list.slice(0, 200));
        check('dhaulagiri / Live: the opened caption says how coarse the drawn surface is', /worked out on the full 30 m grid/.test(list));
        await page.locator('#view .tv__caption summary').click();
        await goView(page, 'hazards');
        await page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz-classes')?.innerText ?? ''), null, { timeout: 60000 });
        const hzD = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
        check('dhaulagiri / Hazards: basis, table header, profile and slope key all say 30 m, as before',
          /geometry-only, 30 m terrain, not an avalanche forecast/i.test(hzD) && /Geometry-derived \u00b7 30 m terrain/i.test(hzD)
            && /No profile: no two consecutive waypoints/i.test(hzD) && /Ground slope, averaged over 30\u201360 m/.test(hzD) && !/16 m|averaged to 30 m cells|Filled terrain|Join step/.test(hzD));
        await goView(page, 'view3d');
        await settle(page, 600);
        const v3D = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
        check('dhaulagiri / 3D view: the preview note says 30 m elevation data (Copernicus GLO-30)', /Browser preview built from 30 m elevation data \(Copernicus GLO-30\)\./.test(v3D));
      }
    }
    check('no console errors or page errors (every peak)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ---- The fill mask fails: the fine grid still loads, marked by the block rule, with a visible note ----
  {
    const { page, errors } = await open(browser, { allow: [/Failed to load resource/, /404/] });
    await page.route('**/terrain/hma/everest.fill.bin', (route) => route.fulfill({ status: 404, body: 'not found' }));
    const warnings = [];
    page.on('console', (m) => { if (m.type() === 'warning') warnings.push(m.text()); });
    await boot(page, 'live');
    await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles);
    await settle(page, 900);
    const nm = await terrainInfo(page);
    check('mask missing: Everest still loads the fine grid, without a mask, by the block rule', nm.cols === 2305 && nm.loadNote === null && nm.fillMode === 'blocks' && nm.maskBytes === null && /could not be used \(the request for it failed \(HTTP 404\)\)/.test(nm.maskNote ?? ''), JSON.stringify(nm));
    const cap = await text(page, '#view .tv__caption summary');
    check('mask missing / Live: the caption says so without being opened, and gives the block-rule allowance',
      /Fill mask not loaded \u00b7 filled terrain marked by block/.test(cap) && /\u00b1110 m, how far two models differ, not a measured accuracy; \u00b1122 m in blocks with filled gaps/.test(cap) && await page.locator('#view .tv__caption-fallback').isVisible(), cap);
    await page.locator('#view .tv__caption summary').click();
    const list = await text(page, '#view .tv__caption ul:not(.tv__wplist)');
    check('mask missing / Live: the notes say the block rule is in use and why, and that sight lines are weighed against the 30 m allowance throughout',
      /per-node fill mask for this terrain file could not be used/.test(list) && /older block rule: every block of about 750 m that holds any filled node is treated as filled/.test(list)
        && /762 of 2304 blocks hold filled nodes/.test(list) && /only when it clears \u00b1122 m, the 30 m model\u2019s allowance/.test(list), (list.match(/The per-node fill mask.{0,200}/) ?? [''])[0]);
    check('mask missing: the console records what happened', warnings.some((w) => /fill mask everest\.fill\.bin could not be used/.test(w)), warnings.slice(0, 2).join(' | '));
    const blockCore = await page.evaluate(() => { const t = window.__summit.store.get().terrain; return { pmSummit: t.elevAllowanceAt(0, 0), share: t.gapShareAt(0, 0) }; });
    check('mask missing: the summit, in a block with filled nodes, carries the 30 m allowance again', blockCore.pmSummit === 122 && blockCore.share > 0, JSON.stringify(blockCore));
    await save(page, 'everest-mask-missing-live.png');
    await goView(page, 'hazards');
    await page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz-classes')?.innerText ?? ''), null, { timeout: 60000 });
    const hzB = (await page.locator('#view').innerText()).replace(/\s+/g, ' ');
    check('mask missing / Hazards: the page uses the block wording and says joins cannot be left out',
      /in blocks that hold terrain filled from the 30 m model/.test(hzB) && /The fill mask for this file is not in use, so joins cannot be left out of the figures/.test(hzB) && !/What this layer does at the joins/.test(hzB));
    const strayB = await strayValues(page);
    check('mask missing / Hazards: no "null", "undefined" or "NaN" is written out', strayB.length === 0, strayB.slice(0, 4).join('; '));
    // The mask comes back: choosing the peak again asks for it again.
    await page.unroute('**/terrain/hma/everest.fill.bin');
    await goView(page, 'live');
    await selectRoute(page, 'dhaulagiri', 'dhaulagiri-ne-ridge');
    await selectRoute(page, 'everest', 'everest-south-col');
    await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles && window.__summit.store.get().terrain?.cols === 2305);
    await settle(page, 600);
    const back = await terrainInfo(page);
    check('mask missing: it is not kept; the next time Everest is chosen the mask loads and the note is gone',
      back.fillMode === 'mask' && back.maskNote === null && await page.locator('#view .tv__caption-fallback').count() === 0, JSON.stringify(back));
    check('no console errors or page errors (mask missing)', errors.length === 0, errors.slice(0, 4).join(' | '));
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
    await selectRoute(page, 'dhaulagiri', 'dhaulagiri-ne-ridge');
    await selectRoute(page, 'everest', 'everest-south-col');
    await page.waitForFunction(() => document.querySelector('#view .tv')?.dataset.meshTriangles && window.__summit.store.get().terrain?.cols === 2305);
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
