// The globe inside a 3D host (overlay layout), against app/embed/mock-host.html, whose levels
// behave as Unreal's do: one is always open and named as soon as the page connects, nothing is read
// or sent while another loads, and nothing says when it is done unless ?says=level.
// OVERLAY_SHOTS=<folder> writes pictures at double size.
import path from 'node:path';
import fs from 'node:fs';
import { BASE, APP, check, open, settle, canvasPixels, shot, run } from './lib.js';

const HOST = `${BASE}summit8000/app/embed/mock-host.html?layout=overlay`;
const until = async (fn, ms = 30000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 80)); } };
const NO_WEBGL = () => { HTMLCanvasElement.prototype.getContext = (function (real) { return function (kind, ...a) { return /webgl/.test(kind) ? null : real.call(this, kind, ...a); }; }(HTMLCanvasElement.prototype.getContext)); };

async function start(browser, query = '', { width = 1660, height = 900, ready = true, ...opts } = {}) {
  const { page, context, errors } = await open(browser, { width, height, ...opts });
  await page.goto(`${HOST}${query}`);
  const app = await until(() => page.frames().find((f) => f.url().includes('embed=overlay')));
  await app.waitForFunction(() => window.__summit);
  await app.evaluate(() => window.__summit.ready);
  if (ready) { await globeUp(app); await until(() => host(page).then((h) => h.glass)); }
  return { page, context, errors, app };
}
const globeUp = (app) => app.waitForFunction(() => { const g = document.querySelector('.pk')?.peaksView?.globe; return g?.state.ready && !g.state.moving; }, null, { timeout: 60000 });
const host = (page, n = 0) => page.evaluate((i) => {
  const h = window.__mockHosts[i], m = h.model;
  return { on: h.standing, peak: m.state.peakId, route: m.state.routeId, camera: m.state.camera, line: m.route && [m.route.routeId, m.route.waypoints.length, m.route.polyline.length], team: m.markers?.markers.length ?? null,
    cells: m.hazardCells && { n: m.hazardCells.cells.length, status: m.hazardCells.status, reason: m.hazardCells.reason, notChecked: m.hazardCells.notChecked?.length }, layer: m.state.layers?.hazards, hole: m.viewportRect?.visible, glass: m.glassRects };
}, n);
const at = (app) => app.evaluate(() => ({ hash: location.hash, cover: document.documentElement.dataset.cover ?? null, says: document.querySelector('.hostwait__said')?.textContent ?? null, flight: document.querySelectorAll('.flight').length, peak: window.__summit.store.get().peak.id, route: window.__summit.store.get().route.id }));
const pick = async (app, id) => { await app.evaluate((i) => document.querySelector('.pk').peaksView.choose(i), id); await globeUp(app); await app.click('.pk-open'); };
const whole = (g) => g?.rects.length === 1 && g.rects[0].x === 0 && g.rects[0].y === 0 && g.rects[0].width === g.windowWidth && g.rects[0].height === g.windowHeight && g.rects[0].blur === false;
const nothing = (h) => h.line?.[0] === null && h.line[1] === 0 && h.line[2] === 0 && h.team === 0 && h.route === null && h.layer === false && h.cells?.n === 0 && h.cells.status === 'working' && /switched off/.test(h.cells.reason) && h.cells.notChecked > 0;

/** Watches the page while something happens: false as soon as it is see-through with the host on another peak. */
const guard = (page, peak) => page.evaluate((want) => {
  window.__wrong = [];
  const doc = document.querySelector('iframe').contentDocument, level = (id) => (id === 'lhotse' ? 'everest' : id);
  window.__guard = setInterval(() => { for (const h of window.__mockHosts) if (!doc.documentElement.dataset.cover && level(h.standing) !== level(want)) window.__wrong.push(`${h.sourceId} on ${h.standing}`); }, 15);
}, peak);
const guarded = (page) => page.evaluate(() => { clearInterval(window.__guard); return window.__wrong.slice(0, 3); });

run('globe in the overlay', async (browser) => {
  // ================= an SOS nobody has dismissed =================
  {
    const { page, context } = await open(browser, { width: 1660, height: 900 });
    await context.addInitScript(() => localStorage.setItem('summit8000.expedition.v1', JSON.stringify({ version: 1, routes: { 'everest-south-col': { members: [{ id: 'own-1', number: 1, name: 'Anna', role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null }], removed: [], push: null, clock: 'scenario', log: [], alerts: [{ kind: 'sos', member: 'own-1', name: 'Anna', flags: [{ time: '2027-05-20T00:00:00.000Z', event: 'SOS', text: null, placed: false, lat: null, lon: null }], total: 1, unread: 0, entries: 1, newest: null, raisedAt: '2027-05-20T00:00:00.000Z', dismissed: null, handled: [] }] } } })));
    await page.goto(`${HOST}&load=6000`);
    const app = await until(() => page.frames().find((f) => f.url().includes('embed=overlay')));
    await app.waitForFunction(() => window.__summit); await app.evaluate(() => window.__summit.ready); await globeUp(app);
    const top = () => app.evaluate(() => { const b = document.querySelector('.alertbar__go--sos')?.getBoundingClientRect(); return Boolean(b) && document.elementFromPoint(b.x + 40, b.y + 20)?.closest('.alertbar__go--sos') !== null; });
    check('the globe over the host shows the SOS bar', await until(top) === true);
    await pick(app, 'k2'); await app.waitForSelector('.hostwait', { timeout: 60000 }); await settle(page, 400);
    check('and so does the page while it waits for the host to open the mountain', await app.locator('.hostwait').count() === 1 && await top());
    await until(async () => (await at(app)).cover === null, 60000); await settle(page, 600);
    check('and Live over the host\u2019s picture', await top());
    await context.close();
  }

  // ================= opening =================
  {
    const { page, context, errors, app } = await start(browser, '&load=1500');
    check('with no mountain named the overlay opens on the globe, though the host says "everest" as soon as it connects', (await at(app)).hash === '#/peaks' && (await host(page)).peak === 'everest' && (await host(page)).on === 'everest', JSON.stringify(await at(app)));
    await page.evaluate(() => { const h = window.__mockHost; h.repeat(); h.repeat({ snapshot: true }); h.post('state', { patch: { peakId: 'everest' } }); });
    await settle(page, 600);
    check('a late or repeated copy of that word, old stamp or new, leaves the globe open', (await at(app)).hash === '#/peaks' && (await at(app)).cover === 'globe');
    await page.evaluate(() => { window.__mockHost.start(); });
    await settle(page, 600);
    check('so does the host saying hello again', (await at(app)).hash === '#/peaks');
    const h0 = await host(page);
    check('the host is told there is no opening in the page, and one rectangle over all of it, not blurred', h0.hole === false && whole(h0.glass), JSON.stringify(h0.glass?.rects));
    check('it gets no route, no team and no cells: the cells as of a layer that is off, naming what was not checked', nothing(h0), JSON.stringify(h0));
    check('the page keeps its own route meanwhile', (await at(app)).route === 'everest-south-col');
    const px = await canvasPixels(page, 'iframe');
    const clear = await app.evaluate(() => { const r = document.querySelector('.pk').getBoundingClientRect(), c = getComputedStyle(document.querySelector('.pk')).backgroundColor; return r.left === 0 && r.top === 0 && r.width === innerWidth && r.height === innerHeight && c === 'rgb(10, 13, 16)'; });
    check('the globe covers the window and nothing of the host shows', clear && px.variance > 200);
    const hits = await app.evaluate(() => [[0.5, 0.5], [0.7, 0.3], [0.9, 0.9], [0.5, 0.95]].every(([x, y]) => { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); return e && e !== document.body && e !== document.documentElement; }));
    check('every point of it takes the pointer', hits);
    // A layer switched on under the globe computes and sends nothing.
    await app.evaluate(() => { const s = window.__summit.store; s.set({ layers: { ...s.get().layers, hazards: true }, selectedMemberId: 'lead' }); });
    await settle(page, 1500);
    check('nothing of the sort follows while it stays open, with the hazard layer on', nothing(await host(page)), JSON.stringify(await host(page)));
    await app.evaluate(() => { const s = window.__summit.store; s.set({ layers: { ...s.get().layers, hazards: false } }); });

    // ================= a peak is chosen =================
    const f0 = await app.evaluate(() => document.querySelector('.pk').peaksView.globe.state.frames);
    await settle(page, 1500);
    check('the globe draws nothing while nothing changes', await app.evaluate(() => document.querySelector('.pk').peaksView.globe.state.frames) === f0);
    const cost = await app.evaluate(() => { const s = document.querySelector('.pk').peaksView.globe.state; return { calls: s.calls, triangles: s.triangles, textures: s.textures, geometries: s.geometries, msPerFrame: Math.round(s.frameMs / s.frames), software: s.software }; });
    console.log(`COST ${JSON.stringify(cost)}`);
    await guard(page, 'k2');
    await pick(app, 'k2');
    check('the host is not asked before the flight is over', (await host(page)).peak === 'everest');
    await app.waitForSelector('.hostwait', { timeout: 60000 });
    const mid = await at(app);
    check('then it is asked for K2 and the page says so, still covered', /^Opening K2\u2026$/.test(mid.says) && mid.cover === 'wait' && (await host(page)).peak === 'k2' && whole((await host(page)).glass), JSON.stringify(mid));
    await until(async () => (await at(app)).cover === null);
    const wrong = await guarded(page), h1 = await until(async () => { const h = await host(page); return h.line?.[0] && h.team && h.hole && h.glass?.rects.length > 3 ? h : null; });
    check('the cover lifts once the host stands on K2, and never before', wrong.length === 0 && h1?.on === 'k2' && (await at(app)).hash === '#/live' && (await at(app)).peak === 'k2', wrong.join());
    check('the route, the camps, the team and the opening follow', h1?.line[0] === 'k2-abruzzi' && h1.line[1] > 0 && h1.team > 0 && h1.route === 'k2-abruzzi' && h1.hole === true && h1.glass.rects.length > 3, JSON.stringify({ ...h1, glass: h1?.glass.rects.length }));
    check('and the page\u2019s camera for K2', Boolean(h1?.camera) && await app.evaluate(() => JSON.stringify(window.__summit.store.get().camera)) === JSON.stringify(h1.camera));
    await until(async () => (await at(app)).flight === 0);
    check('no canvas is left once Live is open: the globe has given back its memory', await app.evaluate(() => document.querySelectorAll('canvas').length) === 0);

    // ================= and back =================
    await app.evaluate(() => { const s = window.__summit.store; s.set({ layers: { ...s.get().layers, hazards: true } }); });
    await until(async () => { const h = await host(page); return h.layer === true && h.cells?.n > 0; });
    await app.evaluate(() => { const s = document.getElementById('peak-select'); s.value = 'all-peaks'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await globeUp(app);
    check('"All peaks" brings the globe back, with the host cleared again', await until(async () => nothing(await host(page)) && (await host(page)).hole === false && whole((await host(page)).glass)), JSON.stringify(await host(page)));
    await page.evaluate(() => window.__mockHost.repeat());
    await settle(page, 400);
    check('a repeated word of the host now does not close it either', (await at(app)).hash === '#/peaks');
    await guard(page, 'k2');
    await app.click('#tabs a[data-view="live"]');
    check('a tab leads out at once when the host is on that mountain already', await until(async () => (await at(app)).cover === null && (await host(page)).hole === true, 4000) && (await guarded(page)).length === 0);
    check('and the hazard layer, which was on before, is on again with its cells', await until(async () => { const h = await host(page); return h.layer === true && h.cells?.n > 0; }));
    await app.evaluate(() => { const s = window.__summit.store; s.set({ layers: { ...s.get().layers, hazards: false } }); });
    check('with its route on the host again', await until(async () => (await host(page)).line?.[0] === 'k2-abruzzi' && (await host(page)).route === 'k2-abruzzi'));
    check('the globe button is there at the top left', await app.locator('#brand').isVisible() && (await app.locator('#brand').boundingBox()).width >= 44);
    await app.click('#brand');
    await globeUp(app);

    // ================= the host opens another level =================
    await guard(page, 'makalu');
    await page.evaluate(() => window.__mockHost.openLevel('makalu'));
    await until(async () => (await at(app)).hash === '#/live');
    check('another level opened in the host closes the globe', (await at(app)).peak === 'makalu', JSON.stringify(await at(app)));
    await until(async () => (await at(app)).cover === null);
    check('and the picture is uncovered when that level is in place', (await at(app)).peak === 'makalu' && (await host(page)).on === 'makalu' && (await host(page)).hole === true && (await guarded(page)).length === 0);
    check('no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
    await shot(page, '18-overlay-live.png');
    await context.close();
  }

  // ================= Everest and Lhotse: the level that is open already =================
  {
    const { page, context, errors, app } = await start(browser, '&load=600', { reducedMotion: 'reduce' });
    for (const id of ['everest', 'lhotse']) {
      await guard(page, id);
      await pick(app, id);
      check(`${id}: nothing to load, so the cover lifts soon (no flight with reduced motion)`, await until(async () => (await at(app)).cover === null && (await at(app)).hash === '#/live', 8000) && (await at(app)).peak === id && (await host(page)).peak === id && (await guarded(page)).length === 0, JSON.stringify(await at(app)));
      await app.click('#brand'); await globeUp(app);
    }
    check('no console errors (Everest and Lhotse)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ================= asked for a mountain =================
  for (const [query, what] of [['&start=live', 'start=live'], ['&view=hazards', 'an address with a view']]) {
    const { page, context, app } = await start(browser, `${query}&peak=k2`, { ready: false });
    await until(async () => (await at(app)).peak === 'k2');
    const s = await at(app);
    check(`${what} opens on the mountain the host has open, uncovered`, s.cover === null && s.hash === (query === '&start=live' ? '#/live' : '#/hazards') && s.peak === 'k2' && await until(async () => (await host(page)).hole === true) && await app.locator('.globe').count() === 0, JSON.stringify(s));
    await context.close();
  }
  {
    const { page, context, app } = await start(browser, '&route=makalu-nw-ridge', { ready: false });
    check('an address that names a route opens it, and the host is asked for its mountain', await until(async () => (await at(app)).route === 'makalu-nw-ridge' && (await host(page)).peak === 'makalu') && (await at(app)).hash === '#/live');
    await context.close();
  }

  {
    const { page, context, app } = await start(browser, '&view=view3d-k2-abruzzi', { ready: false });
    check('a link to a view opens that view, and the host is asked for its mountain', await until(async () => (await at(app)).route === 'k2-abruzzi' && (await host(page)).on === 'k2') && await app.evaluate(() => document.getElementById('view').dataset.view) === 'view3d', JSON.stringify(await at(app)));
    await context.close();
  }
  {
    const { page, context, app } = await start(browser, '&load=800', { reducedMotion: 'reduce' });
    await guard(page, 'k2');
    await app.evaluate(() => { location.hash = '#view3d-k2-abruzzi'; });
    check('a link followed while the globe is up leaves it, and K2 is uncovered only when the host is there', await until(async () => (await at(app)).cover === null && (await host(page)).on === 'k2') && (await at(app)).route === 'k2-abruzzi' && (await guarded(page)).length === 0, JSON.stringify([await at(app), await page.evaluate(() => window.__wrong)]));
    await context.close();
  }

  // ================= slow, missing, failing, late, two of them =================
  {
    const { page, context, app } = await start(browser, '&load=6000', { reducedMotion: 'reduce' });
    await app.evaluate(() => window.__summit.cover.setLimit(1500));
    await guard(page, 'k2');
    await pick(app, 'k2');
    await until(async () => /has not opened/.test((await at(app)).says ?? ''));
    check('a slow host: after the limit the page says what is wrong and offers Live', /K2 has not opened in the 3D view after 2 seconds\. .*The picture of Everest stays covered\./.test((await at(app)).says) && await app.getByRole('button', { name: 'Use Live without it' }).isVisible(), (await at(app)).says);
    await shot(page, '18-overlay-slow.png');
    await app.getByRole('button', { name: 'Use Live without it' }).click();
    const s = await at(app), h = await host(page);
    check('Live then has its panels, over an opaque ground', s.cover === 'behind' && s.hash === '#/live' && h.hole === false && whole(h.glass) && await app.locator('.live__rail').isVisible() && await app.evaluate(() => getComputedStyle(document.querySelector('.hostwait')).backgroundImage !== 'none'), JSON.stringify(s));
    await shot(page, '18-overlay-behind.png');
    check('and the picture comes by itself when the level is there', await until(async () => (await at(app)).cover === null && (await host(page)).on === 'k2') && (await guarded(page)).length === 0);
    await context.close();
  }
  {
    // Unreal as it is since it lists `level`: "ready" for the level open at the start, before anything was chosen.
    const { page, context, app } = await start(browser, '&says=level&load=9000', { reducedMotion: 'reduce' });
    const ready = (id) => page.evaluate((peakId) => { window.__mockHost.post('level', { peakId, status: 'ready' }); }, id);
    await ready('everest'); await ready('everest');
    await settle(page, 800);
    check('"ready" for the level that is open at the start does not lift the globe', (await at(app)).hash === '#/peaks' && (await at(app)).cover === 'globe', JSON.stringify(await at(app)));
    await app.evaluate(() => window.__summit.cover.setLimit(1500));
    await guard(page, 'k2');
    await pick(app, 'k2');
    await until(async () => (await at(app)).cover === 'wait' && /Opening K2/.test((await at(app)).says ?? ''), 5000);
    check('a host that says it is still opening is called slow, not missing', await until(async () => /^K2 is still opening in the 3D view after 2 seconds\. It will show here by itself/.test((await at(app)).says ?? ''), 4000), (await at(app)).says);
    await ready('everest'); await ready('makalu');
    await settle(page, 700);
    check('nor does "ready" for a mountain that was not chosen, while K2 opens', (await at(app)).cover === 'wait', JSON.stringify(await at(app)));
    check('"ready" for K2 lifts it', await until(async () => (await at(app)).cover === null && (await host(page)).on === 'k2') && (await guarded(page)).length === 0, JSON.stringify(await at(app)));
    await context.close();
  }
  {
    const { page, context, app } = await start(browser, '&missing=k2&says=level', { reducedMotion: 'reduce' });
    await pick(app, 'k2');
    check('a host that says it cannot: the reason is given at once', await until(async () => /could not open K2: no 3D level has been built for it on this computer\./.test((await at(app)).says ?? ''), 5000), (await at(app)).says);
    await settle(page, 2500);
    check('and it stays covered with that reason, a picture of its own behind it', (await at(app)).cover === 'wait' && /no 3D level has been built/.test((await at(app)).says ?? '') && await app.evaluate(() => Boolean(document.querySelector('.flight'))), JSON.stringify(await at(app)));
    await app.getByRole('button', { name: 'Back to all peaks' }).click();
    await globeUp(app);
    check('back to the globe from there', (await at(app)).hash === '#/peaks' && (await at(app)).cover === 'globe' && nothing(await until(async () => { const h = await host(page); return nothing(h) && h; }) || {}));
    await guard(page, 'manaslu');
    await pick(app, 'manaslu');
    check('a host that says when it is ready is taken at its word', await until(async () => (await at(app)).cover === null && (await host(page)).on === 'manaslu') && (await guarded(page)).length === 0);
    await context.close();
  }
  {
    const { page, context, app } = await start(browser, '&late=14000&load=800', { reducedMotion: 'reduce', ready: false });
    await globeUp(app);
    await app.evaluate(() => window.__summit.cover.setLimit(1000));
    await pick(app, 'k2');
    check('no host yet: the page says so', await until(async () => /is not answering, so K2 is not open/.test((await at(app)).says ?? ''), 5000), (await at(app)).says);
    await guard(page, 'k2');
    check('a host that joins late, standing on Everest, is sent to K2 and then uncovered', await until(async () => (await at(app)).cover === null && (await host(page)).on === 'k2') && (await at(app)).peak === 'k2' && (await guarded(page)).length === 0, JSON.stringify(await at(app)));
    await context.close();
  }
  {
    // Both list `level`, as Unreal does. Without it, about one time in fourteen the slower one of two hosts
    // takes the other's camera and says nothing, and the cover stays up with its message: a known limit.
    const { page, context, app } = await start(browser, '&hosts=2&load=400&load2=3000&says=level', { reducedMotion: 'reduce' });
    check('two hosts, both speaking at once, leave the globe open', (await at(app)).hash === '#/peaks');
    await guard(page, 'k2');
    await pick(app, 'k2');
    await until(async () => (await host(page, 0)).on === 'k2');
    await settle(page, 700);
    check('two hosts: the cover waits for the slower one', (await at(app)).cover === 'wait');
    check('and lifts when both are there', await until(async () => (await at(app)).cover === null) && (await host(page, 1)).on === 'k2' && (await guarded(page)).length === 0);
    await context.close();
  }

  // ================= without WebGL, asked for flat, context lost =================
  for (const [query, init, what] of [['&load=500', NO_WEBGL, 'no WebGL'], ['&load=500&globe=flat', null, 'globe=flat']]) {
    const { page, context, errors, app } = await start(browser, query, { init });
    check(`${what}: the flat map covers the host`, await app.locator('.globe--flat').count() === 1 && whole((await host(page)).glass) && nothing(await host(page)));
    await guard(page, 'k2');
    await pick(app, 'k2');
    check(`${what}: a peak opens in the host from it`, await until(async () => (await at(app)).cover === null && (await host(page)).on === 'k2') && (await guarded(page)).length === 0);
    check(`${what}: no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }
  {
    const { page, context, app } = await start(browser, '&load=500');
    await app.evaluate(() => { document.querySelector('.pk').peaksView.choose('manaslu'); });
    await globeUp(app);
    await app.evaluate(() => { const c = document.querySelector('.globe__canvas'); (c.getContext('webgl2') ?? c.getContext('webgl')).getExtension('WEBGL_lose_context').loseContext(); });
    await app.waitForSelector('.globe--flat.is-ready');
    await globeUp(app);
    check('a lost context: the flat map takes over and keeps the chosen peak', await app.locator('.globe').count() === 1 && await app.locator('.globe-label.is-selected').innerText().then((t) => /Manaslu/.test(t)) && await app.locator('.pk-card__name').innerText() === 'Manaslu');
    await context.close();
  }

  // ================= the docked panels are as they were =================
  {
    const { page, context } = await open(browser, { width: 1280, height: 200 });
    await page.goto(`${APP}?embed=panel&panel=top&bridge=none`);
    await page.evaluate(() => window.__summit.ready);
    check('a docked panel has no globe, no cover and no way to it', await page.locator('.globe').count() === 0 && await page.evaluate(() => window.__summit.cover === null && document.getElementById('brand').getAttribute('href') === null && ![...document.querySelectorAll('#peak-select option')].some((o) => o.value === 'all-peaks')));
    await context.close();
  }

  if (process.env.OVERLAY_SHOTS) {
    const dir = process.env.OVERLAY_SHOTS;
    fs.mkdirSync(dir, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 2300, height: 1036 } });
    for (const [q, name] of [['&load=5000', 'globe'], ['&load=5000&globe=flat', 'flat']]) {
      const page = await context.newPage();
      await page.goto(`${HOST}${q}`);
      const app = await until(() => page.frames().find((f) => f.url().includes('embed=overlay')));
      await app.waitForFunction(() => window.__summit); await globeUp(app); await settle(page, 4000);
      const snap = (n) => page.locator('#stage').screenshot({ path: path.join(dir, n) });
      await snap(`overlay-${name}.png`);
      if (name === 'globe') {
        await app.evaluate(() => window.__summit.cover.setLimit(3000));
        await pick(app, 'k2');
        await app.waitForSelector('.hostwait', { timeout: 60000 }); await settle(page, 400); await snap('overlay-opening.png');
        await until(async () => /has not opened/.test((await at(app)).says ?? '')); await snap('overlay-slow.png');
        await app.getByRole('button', { name: 'Use Live without it' }).click(); await settle(page, 500); await snap('overlay-live-covered.png');
        await until(async () => (await at(app)).cover === null); await settle(page, 1200); await snap('overlay-live.png');
      }
      await page.close();
    }
    await context.close();
  }
});
