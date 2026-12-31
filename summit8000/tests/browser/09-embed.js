// The bridge wired into the app shell: app/embed/mock-host.html (a browser stand-in for the
// Unreal viewer) drives the real app in the docked-panel and overlay layouts, and the
// standalone page is checked to be unchanged.
import { BASE, APP, check, open, words, settle, canvasPixels, strayValues, run } from './lib.js';
import path from 'node:path';

const HOST = `${BASE}summit8000/app/embed/mock-host.html`;
const FINAL = process.env.FINAL_SHOTS || process.env.SHOTS || '/tmp/summit8000-shots';

const frameOf = (page, part) => page.frames().find((f) => f !== page.mainFrame() && f.url().includes(part));
const model = (page) => page.evaluate(() => {
  const m = window.__mockHost.model;
  return {
    state: { ...m.state }, route: m.route, markers: m.markers, hazardCells: m.hazardCells ? { n: m.hazardCells.cells.length, status: m.hazardCells.status, reason: m.hazardCells.reason, counts: ['sections', 'notChecked', 'estimated', 'straight'].map((k) => (Array.isArray(m.hazardCells[k]) ? m.hazardCells[k].length : m.hazardCells[k])).join(), received: m.hazardCells.received, entries: [...new Set(m.hazardCells.cells.map((c) => c.length))].join(), basis: m.hazardCells.basis, cellSizeKm: m.hazardCells.cellSizeKm } : null,
    viewportRect: m.viewportRect, peers: [...m.peers].map(([id, p]) => ({ id, ...p })),
  };
});
const st = (frame, fn) => frame.evaluate(fn);
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) return v;
    await new Promise((r) => setTimeout(r, 100));
  }
};

// The page's shells and clickable areas against the rectangles the host was sent.
async function glassFit(page, app, more = () => true) {
  const read = async () => {
    const msg = await page.evaluate(() => window.__mockHost.model.glassRects);
    if (!msg) return { ok: false, why: 'no message' };
    return app.evaluate((m) => {
      const depth = (r, x, y) => { // how far inside the rounded rectangle, in px; below 0 outside
        const dx = Math.abs(x - r.x - r.width / 2) - r.width / 2 + r.radius, dy = Math.abs(y - r.y - r.height / 2) - r.height / 2 + r.radius;
        return r.radius - Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) - Math.min(Math.max(dx, dy), 0);
      };
      const near = (a, b) => Math.abs(a - b) <= 1;
      const shells = [...document.querySelectorAll('.glass')].filter((e) => e.getClientRects().length && e.getBoundingClientRect().height > 0);
      const off = shells.filter((e) => { const b = e.getBoundingClientRect(), rad = Math.min(parseFloat(getComputedStyle(e).borderTopLeftRadius), b.width / 2, b.height / 2);
        return !m.rects.some((r) => r.blur && near(r.x, b.left) && near(r.y, b.top) && near(r.width, b.width) && near(r.height, b.height) && near(r.radius, rad)); }).map((e) => e.className);
      const PRESS = '.glass, .glass-plate, .glass-chip, .strip summary, .strip__panel, .topbar__select, .topbar__more, .credits, button, a, input, select, textarea, summary, label';
      const immersive = document.documentElement.dataset.immersive === 'true', hole = document.querySelector('[data-viewport-hole]');
      const within = (e, x, y) => { const b = e?.getBoundingClientRect(); return Boolean(b) && x >= b.left && x <= b.right && y >= b.top && y <= b.bottom; };
      let clear = 0; const wrong = [];
      for (let y = 3; y < innerHeight; y += 13) for (let x = 3; x < innerWidth; x += 13) {
        const top = document.elementFromPoint(x, y);
        const page = top && (top.closest(PRESS) || (!immersive && within(document.getElementById('view'), x, y) && !within(hole, x, y)));
        const deep = m.rects.map((r) => depth(r, x, y)), sent = deep.some((d) => d >= 0);
        if (!page) clear += 1;
        // A pixel on an edge may fall either way.
        if (Boolean(page) !== sent) {
          if (!deep.some((d) => Math.abs(d) <= 1.5)) wrong.push(`${x},${y} ${sent ? 'sent but clear' : `not sent: ${top.tagName}.${String(top.className).split(' ')[0]}`}`);
        }
      }
      const n = m.notes, covered = m.rects.filter((r) => r.x < n.x + 360 && r.x + r.width > n.x && r.y < n.y && r.y + r.height > n.y - 120).length;
      const blurs = m.rects.filter((r) => r.blur).length;
      return { ok: off.length === 0 && wrong.length === 0 && blurs === shells.length && m.rects.length <= 32 && m.windowWidth === innerWidth && m.windowHeight === innerHeight,
        shells: shells.length, rects: m.rects.length, clear, off, wrong: wrong.slice(0, 4), bad: wrong.length, notes: n, notesCovered: covered };
    }, msg);
  };
  let r = null;
  await until(async () => { r = await read(); return r.ok && more(r); }, 15000);
  return r;
}

// Every message the pages send, by reading the mock host's log rows as they are written.
async function watchMessages(page) {
  await page.evaluate(() => {
    window.__seen = [];
    new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) {
        const t = n.textContent ?? '';
        const k = t.match(/page -> host\s+\{"v":1,"type":"(\w+)","seq":\d+,"source":"([\w.:-]+)"/);
        if (k) window.__seen.push({ type: k[1], source: k[2] });
      }
    }).observe(document.getElementById('log'), { childList: true });
  });
}

run('embedded layouts', async (browser) => {
  // ======================= docked panels =======================
  {
    const { page, errors } = await open(browser, { width: 1700, height: 1000 });
    const requests = [];
    const bins = []; // terrain files, with the panel that asked for each
    page.on('request', (r) => { requests.push(r.url()); if (/\/terrain\//.test(r.url())) bins.push({ url: r.url(), from: r.frame().url().match(/panel=(\w+)/)?.[1] ?? 'other' }); });
    await page.goto(`${HOST}?layout=panels`);
    await watchMessages(page);
    await page.waitForFunction(() => window.__mockHost && [...window.__mockHost.model.peers.values()].filter((p) => p.ready).length === 4);
    const panels = Object.fromEntries(['top', 'left', 'right', 'bottom'].map((p) => [p, frameOf(page, `panel=${p}`)]));
    for (const f of Object.values(panels)) await f.evaluate(() => window.__summit.ready);

    // ---- handshake ----
    const connected = await until(async () => (await Promise.all(Object.values(panels).map((f) => st(f, () => window.__summit.bridge?.status() === 'connected' && window.__summit.store.get().viewerPresent === true)))).every(Boolean));
    check('panels: the handshake completes on all four pages and each sees the 3D host', connected);
    const m0 = await until(async () => { const m = await model(page); return m.route && m.markers ? m : null; });
    check('panels: the host knows four panel pages, all ready', m0 && m0.peers.length === 4 && m0.peers.every((p) => p.role === 'panel' && p.ready), JSON.stringify(m0?.peers));
    check('panels: each page id names its panel', m0 && ['top', 'left', 'right', 'bottom'].every((p) => m0.peers.some((x) => x.id.startsWith(`panel-${p}-`))));

    // ---- scene data from one page only ----
    check('panels: the route reaches the host with its polyline and waypoints',
      m0 && m0.route.routeId === 'everest-south-col' && m0.route.peakId === 'everest' && m0.route.waypoints.length === 9 && m0.route.waypoints.at(-1).kind === 'summit' && m0.route.waypoints.every((w) => w.placed === true && w.placement === 'sourced' && w.positionVerified === !['bc', 'summit'].includes(w.id))
        && m0.route.linePlaced === true && m0.route.polyline.length > 500 && m0.route.basis === 'Mapped route line, \u00a9 OpenStreetMap contributors (ODbL)', `${m0?.route?.polyline?.length} points`);
    check('panels: the five team markers reach the host with a clock time', m0 && m0.markers.markers.length === 5 && /^2027-05-/.test(m0.markers.time) && m0.markers.markers.every((k) => typeof k.estimated === 'boolean' && k.sample === true), JSON.stringify(m0?.markers?.markers?.[0]));
    check('panels: shared state reaches the host (peak, route, clock, layers, camera, sun)',
      m0 && m0.state.peakId === 'everest' && m0.state.routeId === 'everest-south-col' && /Z$/.test(m0.state.now ?? '') && m0.state.layers?.route === true && m0.state.camera && m0.state.sun, JSON.stringify(Object.keys(m0?.state ?? {})));
    const drivers = await Promise.all(Object.entries(panels).map(async ([name, f]) => [name, await st(f, () => window.__summit.sceneDriver)]));
    check('panels: exactly one page has the scene job, and it is the left (team) panel', drivers.filter(([, d]) => d).map(([n]) => n).join() === 'left', JSON.stringify(drivers));
    const sceneSenders = await page.evaluate(() => [...new Set(window.__seen.filter((s) => ['route', 'markers', 'hazardCells'].includes(s.type)).map((s) => s.source.replace(/-\w+$/, '')))]);
    check('panels: route, markers and hazardCells are sent by that page alone', sceneSenders.join() === 'panel-left', sceneSenders.join());

    // ---- no 3D view of their own ----
    const canvases = await Promise.all(Object.values(panels).map((f) => st(f, () => document.querySelectorAll('canvas').length)));
    check('panels: no page creates a canvas', canvases.every((n) => n === 0), canvases.join(','));
    const binsOf = () => bins.filter((b) => /\.bin$/.test(b.url));
    check('panels: no page loads three.js, and only the scene page loads terrain, to decide what is placed on it', !requests.some((u) => /three/.test(u)) && binsOf().length === 2 && binsOf().every((b) => b.from === 'left' && /terrain\/hma\/everest(\.fill)?\.bin$/.test(b.url)), JSON.stringify(binsOf().map((b) => `${b.from} ${b.url.split('/').pop()}`)));
    const parts = await Promise.all(Object.entries(panels).map(async ([name, f]) => [name, await st(f, () => ({
      topbar: document.querySelector('.topbar').offsetHeight > 0, rail: (document.querySelector('.live__rail')?.offsetHeight ?? 0) > 0,
      side: (document.querySelector('.live__side')?.offsetHeight ?? 0) > 0, band: (document.querySelector('.live__band')?.offsetHeight ?? 0) > 0,
    }))]));
    const shows = Object.fromEntries(parts.map(([n, p]) => [n, Object.keys(p).filter((k) => p[k]).join()]));
    check('panels: top shows the top bar, left the team rail, right the side column, bottom the wind band', shows.top === 'topbar' && shows.left === 'rail' && shows.right === 'side' && shows.bottom === 'band', JSON.stringify(shows));
    check('panels: the left panel lists the five members and offers no tracker import', await panels.left.locator('.live-member__head').count() === 5 && await panels.left.locator('.live-import').count() === 0);

    // ---- pick and cameraChanged from the host ----
    await page.locator('#send-pick').click();
    const picked = await until(async () => (await Promise.all(Object.values(panels).map((f) => st(f, () => window.__summit.store.get().hostPick)))).every((p) => p && p.xKm === -1.2 && p.yKm === 0.8 && p.altM === 6400));
    check('panels: a host pick reaches the store of every page', picked);
    const readout1 = await panels.top.locator('#host-readout').innerText();
    check('panels: the top bar shows the picked point', /Host pick 6,400 m, 1\.2 km W, 0\.8 km N of the summit/.test(readout1), readout1);
    await page.locator('#send-camera').click();
    const cam = await until(async () => (await Promise.all(Object.values(panels).map((f) => st(f, () => window.__summit.store.get().camera)))).every((c) => c && c.altM === 9600 && c.positionKm[0] === -6 && c.targetAltM === 8000));
    check('panels: cameraChanged from the host reaches the store of every page', cam);
    const readout2 = await panels.top.locator('#host-readout').innerText();
    check('panels: the top bar shows the host camera', /Camera 9,600 m, looking E/.test(readout2), readout2);
    check('panels: the top bar says a 3D host is connected', /3D host connected/i.test(await panels.top.locator('#host-chip').innerText()));

    // A pick on a member's marker selects that member everywhere.
    const lead = m0.markers.markers.find((k) => k.id === 'lead');
    await page.evaluate(([x, y, alt]) => window.__mockHost.sendPick(x, y, alt), [lead.positionKm[0], lead.positionKm[1], lead.altM]);
    const selected = await until(async () => (await Promise.all(Object.values(panels).map((f) => st(f, () => window.__summit.store.get().selectedMemberId)))).every((id) => id === 'lead'));
    check('panels: a host pick on a marker selects that member on every page', selected && await until(async () => await panels.left.locator('.live-member.is-selected').count() === 1));
    check('panels: the host is told which marker is selected', await until(async () => (await model(page)).markers.markers.find((k) => k.id === 'lead')?.selected === true));

    // ---- the scenario clock changed in one panel shows in the others ----
    const clock0 = await panels.top.locator('#clock').innerText();
    const now0 = await st(panels.bottom, () => window.__summit.store.get().now);
    const sun0 = (await model(page)).state.sun;
    await panels.bottom.getByRole('button', { name: 'Clock forward one hour' }).click();
    const now1 = new Date(Date.parse(now0) + 3600000).toISOString();
    const synced = await until(async () => (await Promise.all(Object.values(panels).map((f) => st(f, () => window.__summit.store.get().now)))).every((n) => Date.parse(n) === Date.parse(now1)), 5000);
    check('panels: the clock moved in the bottom panel is the clock of every page', synced);
    const clock1 = await panels.top.locator('#clock').innerText();
    check('panels: the top bar clock follows (one hour on)', clock1 !== clock0 && /^\d\d:\d\d NPT/.test(clock1), `${clock0} -> ${clock1}`);
    const m1 = await until(async () => { const m = await model(page); return Date.parse(m.state.now) === Date.parse(now1) && Date.parse(m.markers.time) === Date.parse(now1) ? m : null; });
    check('panels: the host gets the new clock and markers for it', Boolean(m1));
    check('panels: the sun follows the clock, set by the scene page', m1 && (m1.state.sun.elevationDeg !== sun0.elevationDeg), `${sun0.elevationDeg} -> ${m1?.state?.sun?.elevationDeg}`);
    check('panels: the left panel\u2019s team rail is drawn for the new clock', (await panels.left.locator('.live-team').innerText()).includes('before the clock'));

    // ---- route chosen in the top panel ----
    await panels.top.selectOption('#peak-select', 'k2');
    const onK2 = await until(async () => (await Promise.all(Object.values(panels).map((f) => st(f, () => { const s = window.__summit.store.get(); return `${s.route?.id}|${s.now}`; })))), 100)
      && await until(async () => { const all = await Promise.all(Object.values(panels).map((f) => st(f, () => { const s = window.__summit.store.get(); return `${s.route?.id}|${Date.parse(s.now)}`; }))); return all.every((v) => v === all[0] && v.startsWith('k2-abruzzi|')); });
    check('panels: a route chosen in the top panel opens on every page with one clock', onK2);
    const m2 = await until(async () => { const m = await model(page); return m.route.routeId === 'k2-abruzzi' && m.state.routeId === 'k2-abruzzi' && m.markers.markers.length + (m.markers.notShown?.length ?? 0) === 5 ? m : null; });
    check('panels: K2\u2019s route message holds only sourced waypoints: Camp 3 (off the ground) and Camp 4 (not sourced) come without a position', m2 && !m2.route.waypoints.some((w) => w.id === 'c4') && m2.route.notPlaced.find((w) => w.id === 'c4')?.reason === 'position has no source' && m2.route.waypoints.find((w) => w.id === 'c1')?.placed === true && !m2.route.waypoints.some((w) => w.id === 'c3') && m2.route.notPlaced.some((w) => w.id === 'c3') && m2.route.linePlaced === true && m2.route.lines.length === 1);
    check('panels: the host gets the K2 route, its markers and an opening camera for it', m2 && m2.state.peakId === 'k2' && m2.state.camera.altM !== 9600, JSON.stringify(m2?.state?.camera));
    check('panels: the top bar clock is in Pakistan time for K2 (route data offset)', /PKT/.test(await panels.top.locator('#clock').innerText()));

    // ---- Hazards layer: cells computed by the scene page ----
    await panels.bottom.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    const m3 = await until(async () => { const m = await model(page); return m.hazardCells && m.hazardCells.n > 0 ? m : null; }, 15000);
    check('panels: switching the Hazards layer on sends geometry-derived cells to the host', m3 && m3.hazardCells.n > 50 && m3.hazardCells.status === 'ready' && m3.hazardCells.entries === '5' && /geometry-only/.test(m3.hazardCells.basis) && m3.state.layers.hazards === true, JSON.stringify(m3?.hazardCells));
    // Each peak shown is on a finer file: one grid and one fill mask, fetched once each, by the scene page alone.
    const files = binsOf().map((b) => b.url.replace(/^.*\/terrain\//, '')).sort();
    check('panels: only the scene page loads terrain, the two peaks\u2019 grids and fill masks once each, and nothing more for the layer', binsOf().every((b) => b.from === 'left') && JSON.stringify(files) === JSON.stringify(['hma/everest.bin', 'hma/everest.fill.bin', 'hma/k2.bin', 'hma/k2.fill.bin']), files.join(','));
    check('panels: K2\u2019s sections that were not checked are named in the band, and the host gets the same counts', m3.hazardCells.counts === '6,2,2,1' && await until(async () => /Not checked: 2 of 6 sections\. Estimated line: 2\. Straight line between camps: 1\. This does not mean there is no hazard\./.test(await panels.bottom.locator('.live__hazard-note').innerText())), m3.hazardCells.counts);
    check('panels: the band says how many cells the scene page sent, with no word of failure', await until(async () => / cells sent to the 3D host/.test(await panels.bottom.locator('.live__hazard-note').innerText())) && !/could not be shown|not shown yet/.test(await panels.bottom.locator('.live__hazard-note').innerText()));
    check('panels: the band says what the layer is and what it cannot see', /from slope shape only\. Not an avalanche forecast\. Colour: type of ground\. Outline: how serious, not how likely\. Outline: solid most serious/.test(await panels.bottom.locator('.live__hazard-note').innerText()) && /cannot see/.test(await panels.bottom.locator('.live__hazard-note').innerText()));
    await panels.bottom.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    check('panels: switching it off clears the cells at the host', await until(async () => { const h = (await model(page)).hazardCells; return h.n === 0 && h.status === 'working' && /switched off/.test(h.reason); }));
    check('panels: still no canvas on any page', (await Promise.all(Object.values(panels).map((f) => st(f, () => document.querySelectorAll('canvas').length)))).every((n) => n === 0));

    await settle(page, 400);
    await page.screenshot({ path: path.join(FINAL, 'mock-host-panels.png') });
    const strayPanels = (await Promise.all(Object.entries(panels).map(async ([name, f]) => (await strayValues(f)).map((t) => `${name}: ${t}`)))).flat();
    check('panels: no page writes out "null", "undefined" or "NaN"', strayPanels.length === 0, strayPanels.slice(0, 4).join('; '));
    check('panels: no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ======================= overlay =======================
  {
    const { page, errors } = await open(browser, { width: 1700, height: 1000 });
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(`${HOST}?layout=overlay&start=live`);
    await page.waitForFunction(() => window.__mockHost && [...window.__mockHost.model.peers.values()].some((p) => p.ready));
    const app = frameOf(page, 'embed=overlay');
    await app.evaluate(() => window.__summit.ready);
    const m0 = await until(async () => { const m = await model(page); return m.route && m.markers && m.viewportRect?.visible ? m : null; });
    check('overlay: the handshake completes and the page sees the 3D host', await st(app, () => window.__summit.bridge.status() === 'connected') && await until(() => st(app, () => window.__summit.store.get().viewerPresent === true)));
    check('overlay: route and markers reach the host', m0 && m0.route.routeId === 'everest-south-col' && m0.markers.markers.length === 5 && m0.peers.length === 1 && m0.peers[0].role === 'ui');

    // ---- the viewport hole ----
    const hole = await st(app, () => { const r = document.querySelector('[data-viewport-hole]').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height, bg: getComputedStyle(document.body).backgroundColor, holeBg: getComputedStyle(document.querySelector('[data-viewport-hole]')).backgroundColor }; });
    const vr = (await until(async () => { const m = await model(page); return Math.abs(m.viewportRect.height - hole.height) < 1 ? m : null; }))?.viewportRect;
    check('overlay: viewportRect is the rectangle of the hole in the Live map', vr && vr.visible === true && Math.abs(vr.x - hole.x) < 1 && Math.abs(vr.y - hole.y) < 1 && Math.abs(vr.width - hole.width) < 1 && vr.width > 300 && vr.height > 200, JSON.stringify(vr));
    check('overlay: on Live the hole is the whole window, with the panels over it', Math.abs(hole.x) < 1 && Math.abs(hole.y) < 1 && Math.abs(hole.width - await st(app, () => innerWidth)) < 1 && Math.abs(hole.height - await st(app, () => innerHeight)) < 1, JSON.stringify(hole));
    check('overlay: with the host connected nothing of ours says who draws the terrain where the host writes its credit, on Live or in the 3D view', await until(() => st(app, () => document.documentElement.dataset.host === 'connected')) && await app.locator('.tv__hole-note').isHidden());
    check('overlay: Sources is a plate of the floating layout and the page has no foot', await app.locator('.strip summary').isVisible() && await app.locator('.credits').isHidden());
    check('overlay: the page and the hole are transparent', /rgba\(0, 0, 0, 0\)|transparent/.test(hole.bg) && /rgba\(0, 0, 0, 0\)|transparent/.test(hole.holeBg), `${hole.bg} / ${hole.holeBg}`);
    check('overlay: the mock host draws its placeholder in the hole', await page.locator('#placeholder').isVisible());
    check('overlay: no canvas and no three.js; the terrain is read once, to decide what is placed', await st(app, () => document.querySelectorAll('canvas').length) === 0 && !requests.some((u) => /three/.test(u)) && requests.filter((u) => /\/terrain\/hma\/everest\.bin$/.test(u)).length === 1);
    check('overlay: the whole Live screen is shown around the hole', await app.locator('.live__rail').isVisible() && await app.locator('.live__side').isVisible() && await app.locator('.live__band').isVisible() && await app.locator('.topbar__tabs').isVisible());
    await settle(page, 300);
    await page.screenshot({ path: path.join(FINAL, 'mock-host-overlay.png') });

    // ---- the 3D view: sun and camera out, camera and pick back ----
    await app.evaluate(() => { location.hash = '#/view3d'; });
    await app.waitForFunction(() => document.getElementById('view').dataset.view === 'view3d' && document.querySelector('#view .v3d'));
    await settle(page, 500);
    check('overlay / 3D view: the host\u2019s credit corner is clear: no note of ours, and Sources is a plate at the right', await app.locator('.tv__hole-note').isHidden() && await st(app, () => document.querySelector('.strip').getBoundingClientRect().left > innerWidth / 2 && ![...document.querySelectorAll('#view .glass')].some((e) => { const b = e.getBoundingClientRect(); return b.width && b.left < 900 && b.bottom > innerHeight - 164; })));
    check('overlay / 3D view: mounts without a canvas and says the host draws the terrain', await st(app, () => document.querySelectorAll('canvas').length) === 0 && /The 3D host draws the terrain/.test(await words(app, '#view .v3d__note')));
    const vr2 = (await until(async () => { const m = await model(page); return m.viewportRect.visible ? m : null; }))?.viewportRect;
    check('overlay / 3D view: the hole is the whole window, as on Live', vr2 && vr2.visible && Math.abs(vr2.height - hole.height) < 1 && Math.abs(vr2.y) < 1, JSON.stringify(vr2));
    await app.locator('#view .v3d-btn', { hasText: 'Midday' }).click();
    const noon = await until(async () => { const s = (await model(page)).state.sun; return s && s.elevationDeg > 60 ? s : null; });
    check('overlay / 3D view: the time-of-day control sets the sun at the host', Boolean(noon), JSON.stringify(noon));
    const clockNow = await st(app, () => window.__summit.store.get().now);
    check('overlay / 3D view: moving the sun does not move the scenario clock', (await model(page)).state.now === new Date(Date.parse(clockNow)).toISOString() && Date.parse(clockNow) === Date.parse(m0.state.now));
    await app.selectOption('#v3d-stand', 'c4');
    const stood = await until(async () => { const c = (await model(page)).state.camera; return c && c.altM > 7800 && c.altM < 8100 ? c : null; });
    check('overlay / 3D view: Stand here sends a camera at Camp 4 to the host', Boolean(stood), JSON.stringify(stood));
    check('overlay / 3D view: the heading reads stand here, in the 3D host', /stand here/i.test(await app.locator('#view .v3d__mode').innerText()) && /in the 3D host/i.test(await app.locator('#view .v3d__mode').innerText()));
    await page.locator('#send-camera').click();
    const ro = () => app.evaluate(() => Object.fromEntries([...document.querySelectorAll('#view .v3d-ro')].map((r) => [r.dataset.readout, r.innerText.replace(/\s+/g, ' ')])));
    const afterCam = await until(async () => { const r = await ro(); return /9,600 m/.test(r.altitude) ? r : null; });
    check('overlay / 3D view: cameraChanged from the host updates the altitude and bearing readouts', afterCam && /9,600 m/.test(afterCam.altitude) && /72\u00b0|71\u00b0/.test(afterCam.bearing) && /free orbit/i.test(await app.locator('#view .v3d__mode').innerText()), JSON.stringify(afterCam));
    await page.locator('#send-pick').click();
    const afterPick = await until(async () => { const r = await ro(); return /6,400 m/.test(r.cursor) ? r : null; });
    check('overlay / 3D view: a host pick is shown as the picked point, without an invented range', afterPick && /picked in the 3D host/.test(afterPick.cursor) && /no range/.test(afterPick.cursor), afterPick?.cursor);
    await page.evaluate(() => window.__mockHost.post('state', { patch: { sun: { azimuthDeg: 250, elevationDeg: 5 } } }));
    const sunBack = await until(async () => { const r = await ro(); return /set outside this page/.test(r.sun) ? r : null; });
    check('overlay / 3D view: a sun set by the host is shown as set outside the page', sunBack && /5\u00b0 above/.test(sunBack.sun) && /250\u00b0/.test(sunBack.sun), sunBack?.sun);
    // ---- the cloud ----
    const cloudAt = async () => page.evaluate(() => window.__mockHost.model.cloudLook);
    await app.click('#view [data-seg="weather"]');
    check('overlay / 3D view: the cloud control is offered to a host that lists cloudLook, marked as illustrative', await app.locator('.v3d__cloud').isVisible() && /Illustrative, not a forecast/i.test(await app.locator('.v3d__cloud').innerText()) && (await app.locator('[data-cloud]').allInnerTexts()).join() === 'Clear,Wisps,Cloud collar,Cloud sea,Closed in' && await cloudAt() === null);
    await app.click('[data-cloud="collar"]');
    check('overlay / 3D view: a look goes to the host as designed, with no height', await until(async () => JSON.stringify(await cloudAt()) === '{"look":"collar","amount":0.5}'), JSON.stringify(await cloudAt()));
    await app.fill('#v3d-cloud-amount', '80');
    await app.fill('#v3d-cloud-height', '6250');
    check('overlay / 3D view: the sliders send the amount and, once moved, the height', await until(async () => JSON.stringify(await cloudAt()) === '{"look":"collar","amount":0.8,"baseM":6250}') && /80 %/.test(await app.locator('.v3d__cloud').innerText()) && /6,250 m/.test(await app.locator('.v3d__cloud').innerText()), JSON.stringify(await cloudAt()));
    await app.click('[data-cloud="sea"]');
    check('overlay / 3D view: another look drops the height', await until(async () => JSON.stringify(await cloudAt()) === '{"look":"sea","amount":0.5}'));
    await page.evaluate(() => { window.__mockHost.model.cloudLook = null; window.__mockHost.start(); });
    check('overlay / 3D view: a host that joins again is sent the cloud again', await until(async () => (await cloudAt())?.look === 'sea'));
    await app.locator('#view [data-weather="jet-wind"]').click();
    check('overlay / 3D view: a weather scenario takes the cloud back', await until(async () => JSON.stringify(await cloudAt()) === '{}') && await app.locator('[data-cloud][aria-pressed="true"]').count() === 0);
    check('overlay / 3D view: a weather scenario chosen here is sent to the host', await until(async () => (await model(page)).state.weatherScenario === 'jet-wind'));

    // ---- Weather: panels over a dimmed scene ----
    await app.evaluate(() => { location.hash = '#/weather'; });
    await app.waitForFunction(() => document.getElementById('view').dataset.view === 'weather' && document.querySelector('#view .wx-chart svg'));
    check('overlay / Weather: the scene stays behind the panels, dimmed, and clear where the host writes its notes', await until(async () => (await model(page)).viewportRect.visible === true) && await st(app, () => /gradient\(to top, rgba\(5, 7, 10, 0\)/.test(getComputedStyle(document.querySelector('.fl-scrim')).backgroundImage) && ![...document.querySelectorAll('#view .glass')].some((e) => { const b = e.getBoundingClientRect(); return b.width && b.left < 900 && b.bottom > innerHeight - 144; })));
    check('overlay / Weather: the backdrop cannot be tabbed into and is hidden from screen readers', await st(app, () => document.querySelector('.fl-backdrop').inert === true && document.querySelector('.fl-backdrop').getAttribute('aria-hidden') === 'true'));

    // ---- Hazards: the one view that loads the elevation model ----
    await app.evaluate(() => { location.hash = '#/hazards'; });
    await app.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz')?.textContent ?? ''), null, { timeout: 30000 });
    const hz = await until(async () => { const m = await model(page); return m.hazardCells && m.hazardCells.n > 0 && m.viewportRect.visible ? m : null; }, 10000);
    check('overlay / Hazards: the classes switched on in the tab are sent to the host as cells', hz && hz.hazardCells.n > 100, JSON.stringify(hz?.hazardCells));
    check('overlay / Hazards: a host with hazardNotes draws the tab\u2019s cells with the layer off, so the tab does not say otherwise', (await model(page)).state.layers.hazards === false && await until(async () => await app.locator('.hz-say').isHidden()));
    check('overlay / Hazards: the elevation model is loaded for the figures, still without a canvas', requests.some((u) => /terrain\/hma\/everest\.bin$/.test(u)) && await st(app, () => document.querySelectorAll('canvas').length) === 0);

    await app.evaluate(() => { location.hash = '#/live'; });
    await settle(page, 600);
    const strayOverlay = await strayValues(app);
    check('overlay: the Live screen writes out no "null", "undefined" or "NaN"', strayOverlay.length === 0, strayOverlay.slice(0, 4).join('; '));
    check('overlay: no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ======================= hazard cells: an older host, one that refuses, and none that can be made =======================
  {
    const FAILED = 'Hazard areas could not be shown. This does not mean there is no hazard.';
    const start = async (query, prepare = null, allow = []) => {
      const { page, errors } = await open(browser, { width: 1700, height: 1000, allow });
      await prepare?.(page);
      await page.goto(`${HOST}?layout=overlay&start=live${query}`);
      await page.waitForFunction(() => window.__mockHost && [...window.__mockHost.model.peers.values()].some((p) => p.ready));
      const app = frameOf(page, 'embed=overlay');
      await app.evaluate(() => window.__summit.ready);
      await until(async () => (await model(page)).route);
      await app.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
      return { page, app, errors, note: () => app.locator('.live__hazard-note').innerText() };
    };

    const old = await start('&hazardClass=0&hazardNotes=0');
    const cells = await until(async () => { const h = (await model(old.page)).hazardCells; return h?.n > 0 ? h : null; }, 30000);
    check('older host: it gets four-entry cells and keeps every one', cells && cells.entries === '4' && cells.n === cells.received && cells.n > 50 && cells.status === 'ready', JSON.stringify(cells));
    check('older host: the page does not say that colour is the type of ground there', await until(async () => /^[\d,]+ cells within 450 m of the route/.test(await old.note())) && /Redder and solid outline: more serious ground, not more likely\./.test(await old.note()) && !/Colour: type of ground/.test(await old.note()), (await old.note()).slice(0, 200));
    await old.app.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    await old.app.evaluate(() => { location.hash = '#/hazards'; });
    check('older host, layer off: the Hazards tab says that the host does not draw its areas', await until(async () => await old.app.locator('.hz-say').count() && /^Hazard areas are not shown yet\. The Hazards layer is switched off/.test(await old.app.locator('.hz-say').innerText()), 30000));
    check('older host: no console errors', old.errors.length === 0, old.errors.slice(0, 3).join(' | '));
    await old.page.context().close();

    // The warning is on one screen or the other, whoever comes and goes.
    const WARNING = /Hazard areas from slope shape only\. Not an avalanche forecast\. Colour: type of ground\. Outline: how serious, not how likely\. Outline: solid most serious/;
    const plain = await start('&hazardNotes=0&transport=broadcast');
    check('host without hazardNotes: the page keeps both warning lines and the outline key in sight', await until(async () => / cells within /.test(await plain.note()), 30000) && WARNING.test((await plain.note()).replace(/\s+/g, ' ')) && await plain.app.locator('.live__hazard-warn').isVisible(), await plain.note());
    await plain.page.screenshot({ path: path.join(FINAL, 'mock-host-hazard-warning.png') });
    await plain.page.context().close();
    const pair = await start('&transport=broadcast');
    check('host with hazardNotes: the page leaves its warning out', await until(async () => await pair.app.locator('.live__hazard-warn').isHidden(), 30000));
    // A second host on the same channel, without hazardNotes: it joins, answers pings, then falls silent.
    await pair.page.evaluate(async () => {
      const { createMockHost } = await import(new URL('mock-host.js', location.href).href);
      const channel = window.__second = new BroadcastChannel('summit8000-bridge-v1');
      const second = createMockHost({ capabilities: ['pick'], sourceId: 'second', send: (t) => channel.postMessage(t) });
      channel.onmessage = (e) => second.receive(e.data);
      second.start();
    });
    check('a second host without hazardNotes joins: the warning is back on the page', await until(async () => await pair.app.locator('.live__hazard-warn').isVisible()));
    await pair.app.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    await pair.app.evaluate(() => { location.hash = '#/hazards'; });
    check('two hosts, one without hazardNotes, layer off: the Hazards tab keeps the sentence', await until(async () => await pair.app.locator('.hz-say').count() && /The Hazards layer is switched off/.test(await pair.app.locator('.hz-say').innerText()), 12000));
    await pair.app.evaluate(() => { location.hash = '#/live'; });
    await pair.app.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    await pair.page.evaluate(() => window.__second.close());
    check('the second host leaves: the warning goes from the page again', await until(async () => await pair.app.locator('.live__hazard-warn').isHidden(), 40000));
    await pair.page.context().close();

    const no = await start('&refuse=hazardCells');
    check('a host that refuses the cells: Live shows the failed sentence', await until(async () => (await no.note()).startsWith(FAILED), 30000) && /refused/.test(await no.note()), (await no.note()).slice(0, 200));
    await until(() => no.app.evaluate(() => window.__summit.store.get().hazardScene?.status === 'ready'), 30000);
    check('a host that refuses the cells: the sentence stays once the cells are worked out', await until(async () => (await no.note()).startsWith(FAILED)) && await no.app.locator('.live__hazard-note').isVisible());
    await no.page.screenshot({ path: path.join(FINAL, 'mock-host-hazards-refused.png') });
    await no.app.evaluate(() => { location.hash = '#/hazards'; });
    check('a host that refuses the cells: the Hazards tab shows it too', await until(async () => await no.app.locator('.hz-say').count() && (await no.app.locator('.hz-say').innerText()).startsWith(FAILED), 30000));
    await no.page.context().close();

    const none = await start('', (p) => p.route(/\/terrain\/.*\.(bin|json)(\?.*)?$/, (r) => (/index\.json/.test(r.request().url()) ? r.continue() : r.fulfill({ status: 404, body: '' }))), [/terrain|404|Failed to load/i]);
    const failed = await until(async () => { const h = (await model(none.page)).hazardCells; return h?.status === 'failed' ? h : null; }, 30000);
    check('no terrain: the host is told that it failed, and why', failed && failed.n === 0 && /no terrain model/.test(failed.reason), JSON.stringify(failed));
    check('no terrain: the page shows the failed sentence', await until(async () => (await none.note()).startsWith(FAILED)), (await none.note()).slice(0, 200));
    // The Hazards tab says it for itself, with the Live layer off.
    await none.app.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    check('no terrain, layer off: the failure of the layer is taken back', await until(async () => (await model(none.page)).hazardCells?.status === 'working'));
    await none.app.evaluate(() => { location.hash = '#/hazards'; });
    const tab = await until(async () => { const q = await model(none.page); return q.hazardCells?.status === 'failed' ? q : null; }, 30000);
    check('no terrain, layer off: the Hazards tab sends "failed" with its reason', tab && tab.state.layers.hazards === false && /no terrain model/.test(tab.hazardCells.reason), JSON.stringify(tab?.hazardCells));
    await none.app.evaluate(() => { location.hash = '#/live'; });
    check('no terrain, layer off: leaving the tab takes it back', await until(async () => (await model(none.page)).hazardCells?.status === 'working'));
    await none.page.context().close();
  }

  // ======================= overlay: where the glass is =======================
  {
    const { page, errors } = await open(browser, { width: 2300, height: 1140 });
    await page.goto(`${HOST}?layout=overlay&start=live`);
    await page.waitForFunction(() => window.__mockHost && [...window.__mockHost.model.peers.values()].some((p) => p.ready));
    await page.evaluate(() => { const h = window.__mockHost, was = h.receive; window.__glassAt = []; h.receive = (t, w) => { if (/"type":"glassRects"/.test(t)) window.__glassAt.push(performance.now()); was(t, w); }; });
    const app = frameOf(page, 'embed=overlay');
    await app.evaluate(() => window.__summit.ready);
    await until(() => page.evaluate(() => window.__mockHost.model.route && window.__mockHost.model.markers));
    const fits = async (what, more = () => true) => { const r = await glassFit(page, app, more); check(`glass rects, ${what}: every shell within 1 px with its radius, every clickable point in a rectangle, no clear point in one`, r.ok && r.clear > 0 && more(r), JSON.stringify(r)); return r; };
    const wide = await fits('Live', (r) => r.shells === 6);
    check('glass rects, Live: the host\u2019s notes get the bottom left corner with nothing of ours above it', wide.notes.x === 24 && wide.notes.y === await st(app, () => innerHeight) - 24 && wide.notesCovered === 0, JSON.stringify(wide.notes));
    check('a host that blurs gets the clear glass, and the page itself draws no blur', await st(app, () => document.documentElement.dataset.glass === 'full' && getComputedStyle(document.querySelector('.glass')).backdropFilter === 'none'));
    await settle(page, 300);
    await page.screenshot({ path: path.join(FINAL, 'mock-host-glass.png') });

    await app.click('#reader-btn');
    const menu = await fits('panel-style menu open', (r) => r.rects === wide.rects + 1);
    check('glass rects: an open menu is sent without blur', await page.evaluate(() => window.__mockHost.model.glassRects.rects.filter((r) => !r.blur && r.width === 300).length) === 1, `${menu.rects} rectangles`);
    check('the panel-style menu offers Clear when the host blurs', await app.locator('[data-reader="clear"]').isVisible());
    await app.press('#reader-btn', 'Escape');
    await fits('menu closed again', (r) => r.rects === wide.rects);
    // The alert bar: an SOS, and somebody the host is not sent because the tracker gives no height.
    const before = await st(app, () => { const s = window.__summit.store.get(); window.__was = s.scenario; return s.scenario.team.length; });
    await app.evaluate(async () => {
      const O = await import('/summit8000/app/own-team.js'), L = await import('/summit8000/app/views/live-logic.js'), store = window.__summit.store, s = store.get(), c4 = s.route.waypoints.find((w) => w.id === 'c4'), t = new Date(Date.parse(s.now) - 60000).toISOString();
      const own = O.checkOwn({ removed: [], push: null, log: [], members: [{ id: 'own-1', number: 9, name: 'Anna', role: '', replaces: null, status: 'climbing', holdingAt: null, oxygen: null }], alerts: [{ kind: 'sos', member: 'own-1', name: 'Anna', flags: [{ time: t, event: 'SOS', text: null, placed: false, lat: null, lon: null }], total: 1, unread: 0, entries: 2, newest: null, raisedAt: t, dismissed: null, handled: [] }] }, s.route);
      store.set({ scenario: L.withImportedFixes(O.withOwn(s.scenario, own, s.route), 'own-1', [{ time: t, lat: c4.lat, lon: c4.lon, elevM: null }]) });
    });
    check('alert bar: the SOS, and who is not drawn and why, said by the page', await until(() => app.evaluate(() => /Anna Emergency flag.*1 person not drawn: tracker gives no height\. Anna/s.test(document.getElementById('alertbar').innerText.replace(/\s+/g, ' ')))), await app.locator('#alertbar').innerText().catch(() => ''));
    check('alert bar: the host has everybody but the one with no height', await until(async () => { const q = await page.evaluate(() => window.__mockHost.model.markers); return q.markers.length === before && q.notShown?.[0]?.label === 'Anna'; }));
    for (const reader of ['clear', 'tinted', 'solid']) {
      await app.click('#reader-btn'); await app.locator(`[data-reader="${reader}"]`).click(); await app.press('#reader-btn', 'Escape');
      const r = await fits(`alert bar, ${reader}`, (q) => q.shells === 7);
      check(`alert bar, ${reader}: it is one of the rectangles, for the host to blur and leave the clicks to`, await page.evaluate((b) => window.__mockHost.model.glassRects.rects.some((q) => q.blur && Math.abs(q.x - b.x) < 1.5 && Math.abs(q.y - b.y) < 1.5 && Math.abs(q.width - b.w) < 1.5), await st(app, () => { const b = document.getElementById('alertbar').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width }; })), `${r.rects}`);
    }
    await app.click('#reader-btn'); await app.locator('[data-reader="clear"]').click(); await app.press('#reader-btn', 'Escape');
    await page.screenshot({ path: path.join(FINAL, 'mock-host-alert.png') });
    await app.evaluate(() => { window.__summit.store.set({ scenario: window.__was }); localStorage.removeItem('summit8000.expedition.v1'); });
    await until(() => app.locator('#alertbar').isHidden());
    await fits('the bar gone again', (r) => r.rects === wide.rects);
    await app.click('.live__bandtoggle');
    await fits('wind panel opened');
    await app.click('.live__bandtoggle');
    await fits('wind panel folded', (r) => r.rects === wide.rects);
    await app.locator('.strip summary').click();
    await fits('Sources open');
    await app.locator('.strip summary').click();
    await app.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    await app.waitForFunction(() => / cells within /.test(document.querySelector('.live__hazard-line').textContent), null, { timeout: 30000 });
    await fits('hazard line shown');
    const box = () => app.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; }; return { box: r('.live__hazard-note'), side: r('.live__side'), text: document.querySelector('.live__hazard-note').innerText.trim() }; });
    const inColumn = (q) => q.box.l >= q.side.l - 1 && q.box.r <= q.side.r + 1 && q.box.t >= q.side.b;
    const shut = await box();
    check('hazard line: one short line in the right-hand column, under the side panel, without the warning the host shows', /^[\d,]+ cells within 450 m of the route$/.test(shut.text) && shut.box.b - shut.box.t < 50 && inColumn(shut), JSON.stringify(shut));
    check('hazard line: the host shows the warning meanwhile', await page.locator('.host-notes').getAttribute('data-hazard-notes') === 'true');
    await page.screenshot({ path: path.join(FINAL, 'mock-host-hazard-line.png') });
    await app.click('.live__hazard-row button');
    await fits('hazard details open');
    const wideOpen = await box();
    check('hazard details: method, limits and classes, still in the column and clear of the side panel', /Method/.test(wideOpen.text) && /It cannot see seracs, crevasses, snowpack or current conditions\./.test(wideOpen.text) && /Avalanche slope band/.test(wideOpen.text) && inColumn(wideOpen), JSON.stringify(wideOpen));
    await page.screenshot({ path: path.join(FINAL, 'mock-host-hazard-details.png') });
    await app.click('.live__hazard-row button');
    await fits('hazard details closed');
    await app.evaluate(() => { const s = document.getElementById('peak-select'); s.value = 'makalu'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    const mk = await until(async () => { const q = await model(page); return q.route.routeId === 'makalu-nw-ridge' && q.hazardCells?.status === 'ready' ? q.hazardCells : null; }, 30000);
    await until(() => app.evaluate(() => !document.querySelector('.live__hazard-cover').hidden));
    const cover = await box();
    check('hazard line, Makalu: the sections that were not checked are counted in view, with the counts the host got', /Not checked: 6 of 7 sections\. Estimated line: 1\. This does not mean there is no hazard\./.test(cover.text) && mk?.counts === '7,6,1,0' && inColumn(cover), JSON.stringify({ cover, counts: mk?.counts }));
    await fits('hazard line with sections not checked');
    await page.screenshot({ path: path.join(FINAL, 'mock-host-hazard-makalu.png') });
    await app.evaluate(() => { const s = document.getElementById('peak-select'); s.value = 'everest'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    await until(async () => (await model(page)).route.routeId === 'everest-south-col');
    await page.setViewportSize({ width: 2000, height: 1000 });
    await fits('after a resize');
    await app.evaluate(() => { location.hash = '#/hazards'; });
    await app.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz')?.textContent ?? ''), null, { timeout: 30000 });
    const hz = await fits('Hazards');
    check('glass rects, Hazards: the notes corner is clear', hz.notesCovered === 0, JSON.stringify(hz.notes));
    await app.click('.hz-open');
    await fits('section table open');
    for (const id of ['view3d', 'replay']) {
      await app.evaluate((v) => { location.hash = `#/${v}`; }, id);
      await app.waitForFunction((v) => document.getElementById('view').dataset.view === v && document.querySelector('#view [data-viewport-hole]'), id);
      await settle(page, 500);
      await fits(id === 'view3d' ? '3D view' : 'Replay');
    }
    await app.evaluate(() => { location.hash = '#/weather'; });
    await app.waitForFunction(() => document.querySelector('#view .wx-chart svg'));
    const wx = await fits('Weather');
    check('glass rects, Weather: the notes corner is clear', wx.notesCovered === 0, JSON.stringify(wx.notes));

    // Small windows: the sheet beside or over the map.
    await app.evaluate(() => { location.hash = '#/live'; });
    for (const [w, h, what] of [[1380, 860, 'sheet at the side'], [790, 860, 'phone width']]) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page, 400);
      const r = await fits(what);
      check(`glass rects, ${what}: the notes corner is clear`, r.notesCovered === 0, JSON.stringify(r.notes));
    }
    await app.getByRole('button', { name: 'Raise the panel' }).click();
    await fits('sheet raised');
    await app.click('#more-btn');
    await fits('phone menu open');
    await app.press('#more-btn', 'Escape');

    // A panel moving every frame for a second and a half.
    await page.evaluate(() => { window.__glassAt.length = 0; });
    await app.evaluate(() => new Promise((done) => { const s = document.querySelector('.sheet'), t0 = performance.now(); const step = (t) => { s.style.height = `${300 + (t - t0) / 10}px`; if (t - t0 < 1500) requestAnimationFrame(step); else { s.style.height = ''; done(); } }; requestAnimationFrame(step); }));
    const at = await page.evaluate(() => window.__glassAt.slice());
    const most = Math.max(...at.map((t) => at.filter((u) => u >= t && u < t + 1000).length));
    check('glass rects: while a panel moves they are sent, and at most ten times in any second', at.length >= 3 && most <= 10, `${at.length} sent, ${most} in the busiest second`);
    await fits('after the movement');

    // A host that restarts gets them again without anything on the page changing.
    await page.evaluate(() => { window.__mockHost.model.glassRects = null; window.__mockHost.start(); });
    check('glass rects: a host that joins again is sent the last ones', await until(() => page.evaluate(() => window.__mockHost.model.glassRects?.rects.length > 0)));

    // The reader's choice stands over what the host can do, and is kept.
    await page.setViewportSize({ width: 2000, height: 1000 });
    await app.click('#reader-btn');
    await app.locator('[data-reader="tinted"]').click();
    await page.evaluate(() => window.__mockHost.start());
    await settle(page, 300);
    check('the reader\u2019s Tinted stands with a host that blurs', await st(app, () => document.documentElement.dataset.glass) === 'lite');
    await page.reload();
    await page.waitForFunction(() => window.__mockHost && [...window.__mockHost.model.peers.values()].some((p) => p.ready));
    const again = frameOf(page, 'embed=overlay');
    await again.evaluate(() => window.__summit.ready);
    await until(() => page.evaluate(() => window.__mockHost.model.glassRects));
    check('and still does after a reload', await st(again, () => document.documentElement.dataset.glass) === 'lite');
    check('glass rects: no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }
  {
    const { page } = await open(browser, { width: 1700, height: 1000 });
    await page.goto(`${HOST}?layout=overlay&start=live&blur=0&cloud=0`);
    await page.waitForFunction(() => window.__mockHost && [...window.__mockHost.model.peers.values()].some((p) => p.ready));
    const app = frameOf(page, 'embed=overlay');
    await app.evaluate(() => window.__summit.ready);
    await until(() => page.evaluate(() => window.__mockHost.model.glassRects));
    check('a host that does not blur gets the tinted glass and no Clear to choose', await st(app, () => document.documentElement.dataset.glass === 'lite' && document.querySelector('[data-reader="clear"]').hidden));
    await app.evaluate(() => { location.hash = '#/view3d'; });
    await app.waitForSelector('#view .v3d__left');
    await app.click('#view [data-seg="weather"]');
    check('a host without cloudLook gets no cloud control', await app.locator('.v3d__cloud').isHidden() && await app.locator('[data-weather="storm"]').isVisible());
    await page.context().close();
  }

  // ======================= overlay: the Replay view, wide and narrow =======================
  // The frame is the browser window less the mock host's own column: about 1,320 px wide at 1700 and
  // about 1,020 px at 1400, where its panels are one column at the side.
  for (const [width, height, label] of [[1700, 1000, 'wide'], [1400, 900, 'narrow']]) {
    const { page, errors } = await open(browser, { width, height });
    await page.goto(`${HOST}?layout=overlay&start=live`);
    await page.waitForFunction(() => window.__mockHost && [...window.__mockHost.model.peers.values()].some((p) => p.ready));
    const app = frameOf(page, 'embed=overlay');
    await app.evaluate(() => window.__summit.ready);
    await until(async () => { const m = await model(page); return m.route && m.markers ? m : null; });
    await app.evaluate(() => { const { store } = window.__summit; store.set({ layers: { ...store.get().layers, hazards: true } }); });
    const drawn = await until(async () => { const m = await model(page); return m.hazardCells?.status === 'ready' && m.hazardCells.n > 100 ? m.hazardCells.n : null; }, 20000);
    if (label === 'narrow') { await app.evaluate(() => { location.hash = '#/hazards'; }); await settle(page, 1500); }
    await app.evaluate(() => { location.hash = '#/replay'; });
    await app.waitForFunction(() => document.getElementById('view').dataset.view === 'replay' && document.querySelectorAll('.rp-entry').length > 0 && document.querySelector('[data-viewport-hole]'));
    const past = await until(async () => { const m = await model(page); return m.hazardCells.n === 0 && m.state.layers?.hazards === false ? m : null; });
    check(`overlay / Replay, ${label}: today's hazard areas are taken off the host's picture, and the layer is off there, not failed`,
      drawn > 100 && past && past.hazardCells.status === 'working' && /switched off/.test(past.hazardCells.reason) && Number(past.hazardCells.counts.split(',')[1]) > 0 && await st(app, () => window.__summit.store.get().layers.hazards === false), JSON.stringify([drawn, past?.hazardCells?.status, past?.hazardCells?.reason, past?.state?.layers]));
    if (!await app.locator('#rp-case').isVisible()) await app.click('.rp__seg [data-seg="case"]');
    await app.selectOption('#rp-case', 'everest-1996-may');
    await app.waitForFunction(() => /1996/.test(document.querySelector('.rp__title')?.textContent ?? '') && document.querySelectorAll('.rp-entry').length > 50);
    await app.fill('.rp-ctl__slider', '21');
    await settle(page, 500);
    const frameWidth = await st(app, () => window.innerWidth);
    const lay = await st(app, () => document.documentElement.dataset.layout);
    check(`overlay / Replay, ${label}: the panels ${label === 'narrow' ? 'are one column at the side' : 'float round the picture'}`, lay === (label === 'narrow' ? 'side' : 'desk'), `${frameWidth} px, ${lay}`);
    const fit = await glassFit(page, app);
    check(`overlay / Replay, ${label}: the host is told where the glass is, and its notes corner is clear`, fit.ok && fit.notesCovered === 0, JSON.stringify(fit));
    // Nothing opaque may lie over the hole: the host's picture has to show through it.
    const hole = await st(app, () => {
      const el = document.querySelector('[data-viewport-hole]');
      const alpha = (c) => { const mt = c.match(/[\d.]+/g).map(Number); return c === 'transparent' ? 0 : (mt[3] ?? 1); };
      const opaque = [];
      for (let p = el; p; p = p.parentElement) { const c = getComputedStyle(p).backgroundColor; if (alpha(c) > 0) opaque.push(`${p.tagName}.${String(p.className).split(' ')[0]} ${c}`); }
      const r = el.getBoundingClientRect();
      const top = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height * 0.4).filter((x) => !el.contains(x) && !x.contains(el)).map((x) => `${x.tagName}.${String(x.className).split(' ')[0]}`);
      return { opaque, top, x: r.left, y: r.top, width: r.width, height: r.height };
    });
    check(`overlay / Replay, ${label}: no opaque background lies over the viewport hole`, hole.opaque.length === 0 && hole.top.length === 0, [...hole.opaque, ...hole.top].join(' | '));
    const vr = (await until(async () => { const m = await model(page); return m.viewportRect.visible && Math.abs(m.viewportRect.height - hole.height) < 1 && Math.abs(m.viewportRect.y - hole.y) < 1 ? m : null; }))?.viewportRect;
    check(`overlay / Replay, ${label}: viewportRect is the rectangle of the hole, and it is at least 200 px high`, vr && Math.abs(vr.x - hole.x) < 1 && Math.abs(vr.width - hole.width) < 1 && vr.height >= 200, JSON.stringify(vr ?? hole));
    check(`overlay / Replay, ${label}: the mock host's placeholder shows in the hole`, await page.locator('#placeholder').isVisible());
    // The host is sent no team at all: not the replay's, and the live scenario's is taken off. The page claims no map of its own.
    const m1 = await until(async () => { const m = await model(page); return m.markers.markers.length === 0 ? m : null; }) ?? await model(page);
    const words = await st(app, () => {
      const pos = document.querySelector('.rp__positions').cloneNode(true);
      pos.querySelector('.rp__positions-note')?.remove();
      for (const d of pos.querySelectorAll('[data-from-case]')) d.remove();
      const holder = document.createElement('div'); holder.style.cssText = 'position:absolute;left:-9999px;width:600px'; holder.append(pos); document.body.append(holder);
      const positions = holder.innerText; holder.remove();
      const vis = (el) => Boolean(el) && el.getBoundingClientRect().height > 0;
      return { positions, placeNote: document.getElementById('rp-place-note').textContent, hostNote: document.querySelector('.rp-host')?.textContent ?? '', hostNoteVisible: vis(document.querySelector('.rp-host')),
        signature: document.querySelector('.rp__map').dataset.markers, domMarkers: document.querySelectorAll('.rp__map .tv-mk').length,
        placeLines: [...document.querySelectorAll('.rp-entry__place .rp-pc')].map((e) => e.textContent), cap: document.querySelector('.rp-cap').textContent,
        fullNote: document.querySelector('.rp__positions-note').textContent };
    });
    check(`overlay / Replay, ${label}: the sample team is taken off the host's picture, and none of the replay's is sent`,
      m1.markers.markers.length === 0 && !(m1.markers.notShown ?? []).length && words.signature === '' && words.domMarkers === 0, JSON.stringify(m1.markers.markers.map((k) => k.id)));
    check(`overlay / Replay, ${label}: the page says, beside the hole, that the host picture does not show the entry's place or teams and that its markers are the live sample scenario`,
      words.hostNoteVisible && /It is not sent the place of this entry or the teams of this case/.test(words.hostNote) && /belongs to the live sample scenario, not to this case/.test(words.hostNote) && words.placeNote.startsWith(words.hostNote), words.hostNote.slice(0, 80));
    check(`overlay / Replay, ${label}: nothing says a marker or a team is drawn: places and teams are given in words`,
      !/numbered marker|Teams on the map|drawn|No marker|dashed/i.test(words.positions) && /Teams the account places at a point/i.test(words.positions) && words.placeLines.every((t) => !/drawn|dashed|marker/.test(t)) && !/drawn|dashed|marker/.test(words.cap), `${words.positions.replace(/\s+/g, ' ').slice(0, 160)} / ${words.cap}`);
    check(`overlay / Replay, ${label}: the long note on how the map is drawn is marked as describing the standalone page`, /^This is how the standalone page draws its own map; in this layout the 3D host draws the picture/.test(words.fullNote));
    const strayReplay = await strayValues(app);
    check(`overlay / Replay, ${label}: no "null", "undefined" or "NaN" written out`, strayReplay.length === 0, strayReplay.slice(0, 4).join('; '));
    await page.screenshot({ path: path.join(FINAL, `mock-host-overlay-replay-${label}.png`) });
    await app.evaluate(() => { location.hash = '#/history'; });
    await app.waitForFunction(() => document.getElementById('view').dataset.view === 'history');
    await settle(page, 400);
    check(`overlay / History, ${label}: the sample team stays off the host's picture`, (await model(page)).markers.markers.length === 0);
    await app.evaluate(() => { location.hash = '#/live'; });
    check(`overlay / Live after Replay, ${label}: the hazard areas the reader had switched on are back`, Boolean(await until(async () => { const m = await model(page); return m.hazardCells.status === 'ready' && m.hazardCells.n === drawn && m.state.layers?.hazards === true ? m : null; }, 20000)));
    await app.evaluate(() => { const { store } = window.__summit; store.set({ layers: { ...store.get().layers, hazards: false } }); });
    check(`overlay / Live after Replay, ${label}: the sample team is back at the host, marked as sample`,
      Boolean(await until(async () => { const m = await model(page); return m.markers.markers.length === 5 && m.markers.markers.every((k) => k.sample) ? m : null; })));
    check(`overlay / Replay, ${label}: no console errors or page errors`, errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ======================= standalone is unchanged =======================
  {
    const { page, errors } = await open(browser);
    const requests = [];
    page.on('request', (r) => requests.push(r.url()));
    await page.goto(`${APP}#/live`);
    await page.evaluate(() => window.__summit.ready);
    await page.waitForFunction(() => document.querySelector('#view canvas.tv__canvas'));
    await settle(page, 900);
    await page.waitForFunction(() => window.__summit.store.get().terrain); // a busy machine may need longer than a fixed pause
    const info = await page.evaluate(() => ({
      embed: document.documentElement.dataset.embed, mode: window.__summit.embed.mode, bridge: window.__summit.bridge,
      canvases: document.querySelectorAll('canvas.tv__canvas').length, hole: document.querySelectorAll('[data-viewport-hole]').length,
      hostChip: document.getElementById('host-chip').hidden, hostReadout: document.getElementById('host-readout').hidden,
      terrain: Boolean(window.__summit.store.get().terrain), tabs: [...document.querySelectorAll('#tabs a')].filter((a) => a.getClientRects().length).length,
      importBox: document.querySelectorAll('.live-import').length, bodyBg: getComputedStyle(document.body).backgroundColor,
    }));
    check('standalone: no bridge is created and nothing about a host is shown', info.mode === 'standalone' && info.embed === 'standalone' && info.bridge === null && info.hostChip && info.hostReadout, JSON.stringify(info));
    check('standalone: the three.js terrain view, the terrain and the tracker import are there as before', info.canvases === 1 && info.hole === 0 && info.terrain && info.tabs === 7 && info.importBox === 1 && requests.some((u) => /three/.test(u)) && requests.some((u) => /everest\.bin$/.test(u)));
    check('standalone: the page keeps its opaque background', info.bodyBg === 'rgb(10, 13, 16)', info.bodyBg);
    const px = await canvasPixels(page);
    check('standalone: the terrain canvas is drawn', px && px.variance > 200, px ? `variance ${px.variance.toFixed(0)}` : 'no canvas');
    check('standalone: no console errors or page errors', errors.length === 0, errors.slice(0, 4).join(' | '));

    // An embed value the page does not know falls back to the standalone page and says so.
    const warnings = [];
    page.on('console', (m) => { if (m.type() === 'warning') warnings.push(m.text()); });
    await page.goto(`${APP}?embed=sidebar#/live`);
    await page.evaluate(() => window.__summit.ready);
    await page.waitForFunction(() => document.querySelector('#view canvas.tv__canvas'));
    check('an unknown embed value runs the standalone page and warns in the console', await page.evaluate(() => window.__summit.embed.mode === 'standalone' && window.__summit.bridge === null) && warnings.some((w) => /unknown embed value/.test(w)), warnings.join(' | ').slice(0, 160));
    await page.context().close();
  }
});
