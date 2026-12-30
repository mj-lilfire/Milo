// The opening globe: start view and links, list, search, filter, keyboard and names, labels that
// never overlap, the flight and its skips, reduced motion, no WebGL, planned mountains, the live
// team chip, 500 made-up mountains, contrast from pixels, phone layouts; and the framing of the
// Live and Hazards maps. GLOBE_SHOTS=<folder> writes the owner's pictures at double size.
import fs from 'node:fs';
import path from 'node:path';
import { APP, check, open, boot, mounted, goView, selectRoute, settle, canvasPixels, strayValues, shot, run } from './lib.js';
import { textBoxes, NO_BLUR, worstContrast, coverage, material, smallControls, sideways } from './glass-measure.js';
import { manyMountains } from '../helpers/many-mountains.js';

const FLOOR = 4.5;
const SCENES = { globe: '', 'white scene': '.globe, .pk, .flight { background: #fff !important } .globe__canvas, .globe__lines { visibility: hidden !important }', 'no blur': NO_BLUR };

const ready = (page) => page.waitForFunction(() => { const v = document.querySelector('.pk')?.peaksView; return v?.globe?.state.ready && !v.globe.state.moving; }, null, { timeout: 60000 });
async function start(page, query = '') {
  await page.goto(`${APP}${query}`);
  await page.evaluate(() => window.__summit.ready);
  await mounted(page, 'peaks');
  await ready(page);
  await settle(page, 700);
}
const choose = async (page, id) => { await page.evaluate((i) => document.querySelector('.pk').peaksView.choose(i), id); await settle(page, 300); await ready(page); await settle(page, 250); };

/** Pairs of globe labels, or a label and a panel, that lie over each other. */
const overlaps = (page) => page.evaluate(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { n: e.textContent.trim().slice(0, 24), l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const hit = (a, b) => a.l < b.r - 0.5 && a.r > b.l + 0.5 && a.t < b.b - 0.5 && a.b > b.t + 0.5;
  const labels = [...document.querySelectorAll('.globe-label__plate')].map(box), out = [];
  const over = [...document.querySelectorAll('.topbar .glass, .pk .glass, .pk-hud, .pk .strip__line')].filter((e) => e.getClientRects().length).map(box);
  labels.forEach((a, i) => { for (const b of [...labels.slice(i + 1), ...over]) if (hit(a, b)) out.push(`${a.n} / ${b.n}`); if (a.l < 0 || a.r > innerWidth) out.push(`${a.n} off screen`); });
  return out;
});
const labelled = (page) => page.evaluate(() => { const s = document.querySelector('.pk').peaksView.globe.state; return { shown: s.labels.flatMap((l) => l.ids), rest: s.rest, names: [...document.querySelectorAll('.globe-label')].map((e) => e.innerText.replace(/\s+/g, ' ')) }; });

async function contrast(page, name) {
  const boxes = await textBoxes(page);
  for (const [scene, css] of Object.entries(SCENES)) {
    const w = await worstContrast(page, boxes, css);
    check(`${name}, ${scene}: every text is at ${FLOOR}:1 or more against the pixels behind it`, w.n > 15 && w.min >= FLOOR, `lowest ${w.min.toFixed(2)} of ${w.n}${w.min < FLOOR ? ` ${JSON.stringify(w.low)}` : ''}`);
  }
}

run('peaks', async (browser) => {
  // ================= start and links =================
  {
    const { page, context, errors } = await open(browser, { width: 1280, height: 860 });
    const got = [];
    page.on('request', (r) => got.push(r.url()));
    const t0 = Date.now();
    await start(page);
    console.log(`TIMINGS first globe picture ${Date.now() - t0 - 700} ms after the address was entered (software drawing)`);
    check('with no hash the globe is the start view', await page.evaluate(() => location.hash) === '#/peaks' && await page.title() === 'Peaks \u00b7 Summit 8000');
    check('no terrain file is loaded for the globe', !got.some((u) => /terrain\/.*\.bin/.test(u)));
    check('everything comes from this server', got.every((u) => u.startsWith(new URL(APP).origin) || u.startsWith('blob:') || u.startsWith('data:')), got.filter((u) => !u.startsWith(new URL(APP).origin)).slice(0, 3).join(' '));
    const rows = await page.locator('.pk-row').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
    check('the list has the fourteen, highest first, each with height, range, countries and state in its spoken name', rows.length === 14 && /^Everest, 8,849 metres, Mahalangur Himal, Nepal and China\. 3D terrain, finer\. Route mapped\.$/.test(rows[0]) && /^K2, 8,611 metres/.test(rows[1]), rows.slice(0, 2).join(' | '));
    check('no peak is called live or planned', await page.locator('.pk-tag--team, .pk-tag--planned').count() === 0);
    const all = await labelled(page);
    check('every peak on the globe is named, alone or in a group with the highest one named', new Set(all.shown).size === 14 && all.names.some((n) => /^K2 8,611 m \+3$/.test(n)), `${all.names.join(', ')}; dots only: ${all.rest.join(', ')}`);
    const clash = await overlaps(page);
    check('no two labels overlap and none lies under a panel', clash.length === 0, clash.join(' | '));
    const px = await canvasPixels(page, 'canvas.globe__canvas');
    check('the globe is drawn', px && px.variance > 200, px ? `variance ${px.variance.toFixed(0)}` : 'no canvas');
    const sky = px.grid.slice(24 * 3, 25 * 3), low = px.grid.slice((16 * 48 + 30) * 3, (16 * 48 + 30) * 3 + 3);
    check('the curve of the Earth is in the picture: dark sky at the top, ground in the middle', sky.every((v) => v < 40) && low.reduce((a, b) => a + b) > 90, JSON.stringify({ sky, low }));
    check('credits name both sources and say that heights are drawn taller', /Natural Earth/.test(await page.locator('.pk .strip').innerText()) && /Copernicus/.test(await page.locator('.pk .strip').textContent()) && /drawn taller/.test(await page.locator('.pk .strip').innerText()));
    check('no top-bar peak, route, clock or sample chip while nothing is open', !await page.locator('#selector').isVisible() && !await page.locator('#clock').isVisible() && !await page.locator('#sample-chip').isVisible());
    const stray = await strayValues(page);
    check('no stray values', stray.length === 0, stray.join(' | '));
    await shot(page, '15-peaks-1280.png');

    // ----- search, filter, keyboard -----
    await page.fill('#pk-search', 'gasher');
    check('search narrows the list and says how many', (await page.locator('.pk-row__name').allInnerTexts()).join() === 'Gasherbrum I,Gasherbrum II' && await page.locator('.pk-count').innerText() === '2 of 14');
    await page.fill('#pk-search', 'nowhere');
    check('a search with no match says so', /No mountain matches/.test(await page.locator('.pk-list').innerText()));
    await page.fill('#pk-search', '');
    await page.selectOption('#pk-range', { index: 5 });
    const inRange = await page.locator('.pk-row').count(), label = await page.locator('#pk-range option:checked').textContent();
    check('the range filter shows as many rows as it says', label.includes(`(${inRange})`), `${label}: ${inRange}`);
    await page.selectOption('#pk-range', '');
    await page.focus('#pk-search');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    check('arrow keys go from the search into the list', await page.evaluate(() => document.activeElement.dataset.id) === 'k2');
    check('the list is one stop for the Tab key', await page.locator('.pk-row[tabindex="0"]').count() === 1);
    await page.keyboard.press('Enter');
    await settle(page, 300); await ready(page); await settle(page, 300);
    check('Enter chooses: the row is pressed, the card opens and focus stays on the row', await page.evaluate(() => document.activeElement.getAttribute('aria-pressed')) === 'true' && await page.locator('.pk-card__name').innerText() === 'K2');
    const near = await labelled(page);
    check('the four Baltoro peaks are named one by one once one is chosen', ['K2', 'Broad Peak', 'Gasherbrum I', 'Gasherbrum II'].every((n) => near.names.some((t) => new RegExp(`^${n} [\\d,]+ m$`).test(t))), near.names.join(', '));
    check('and still nothing overlaps', (await overlaps(page)).length === 0, (await overlaps(page)).join(' | '));
    check('the card says how far the route is mapped', /Abruzzi Spur\s+partly mapped, ends 2\.6 km from the summit/.test((await page.locator('.pk-card').innerText()).replace(/\n+/g, ' ')), await page.locator('.pk-card').innerText());
    await shot(page, '15-peaks-k2.png');
    await page.keyboard.press('Escape');
    check('Escape closes the card', await page.locator('.pk-card').isHidden());
    await settle(page, 200); await ready(page);

    // ----- the globe itself -----
    const pose = () => page.evaluate(() => document.querySelector('.pk').peaksView.globe.state.pose);
    const a = await pose();
    await page.mouse.move(800, 600); await page.mouse.down(); await page.mouse.move(700, 560, { steps: 4 }); await page.mouse.up();
    const b = await pose();
    check('dragging turns the globe', Math.abs(a.lon - b.lon) > 0.5, `${a.lon.toFixed(1)} to ${b.lon.toFixed(1)}`);
    await page.mouse.wheel(0, 400); await settle(page, 600);
    check('the wheel zooms', (await pose()).distKm > b.distKm * 1.2);
    await page.focus('.globe__canvas'); await page.keyboard.press('+'); await page.keyboard.press('ArrowLeft');
    check('keys turn and zoom', (await pose()).lon < b.lon);
    await page.keyboard.press('Home'); await settle(page, 300); await ready(page);
    check('Home goes back to High Asia', Math.abs((await pose()).lon - a.lon) < 0.01);
    await page.locator('.globe-label[data-kind="group"]').first().click();
    await settle(page, 300); await ready(page); await settle(page, 200);
    const split = await labelled(page);
    check('pressing a group moves closer until its peaks are named', (await pose()).distKm < 700 && split.shown.length >= 4 && split.names.filter((n) => !/\+\d$/.test(n)).length >= 4, split.names.join(', '));

    // ----- ways here -----
    await goView(page, 'weather');
    await page.click('#brand');
    await mounted(page, 'peaks');
    check('the brand leads to the globe', await page.evaluate(() => location.hash) === '#/peaks');
    await goView(page, 'live');
    const opened = await page.waitForFunction(() => window.__summit.store.get().terrain && document.querySelectorAll('canvas.tv__canvas').length === 1, null, { timeout: 20000 }).then(() => true, () => false);
    check('Live opened from the globe has its terrain', opened, JSON.stringify(await page.evaluate(() => ({ terrain: Boolean(window.__summit.store.get().terrain), canvases: document.querySelectorAll('canvas.tv__canvas').length, view: document.getElementById('view').innerText.slice(0, 120) }))));
    await page.selectOption('#peak-select', 'all-peaks');
    await mounted(page, 'peaks');
    check('so does the first entry of the peak list', await page.locator('.pk').count() === 1 && await page.evaluate(() => document.getElementById('peak-select').value) === 'everest');
    check('no console errors or page errors (desktop)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await context.close();
  }

  // ================= the arc of the peaks fills the picture =================
  for (const [w, h] of [[1280, 860], [1440, 900], [1920, 1080], [390, 844], [375, 667]]) {
    const { page, context } = await open(browser, { width: w, height: h });
    await start(page);
    const f = await page.evaluate(() => {
      const g = document.querySelector('.pk').peaksView.globe, xs = g.screenPoints(), side = document.querySelector('.pk-side.glass')?.getBoundingClientRect().right ?? 0, sheet = document.querySelector('.sheet').getBoundingClientRect();
      const foot = sheet.height ? sheet.top : innerHeight, plates = [...document.querySelectorAll('.globe-label__plate')].map((e) => e.getBoundingClientRect());
      const x = xs.map((p) => p.x), y = xs.map((p) => p.y);
      return { n: xs.length, across: (Math.max(...x) - Math.min(...x)) / (innerWidth - side), l: Math.min(...x) - side, r: innerWidth - Math.max(...x), foot: foot - Math.max(...y), up: Math.min(...y), whole: plates.every((r) => r.left >= Math.max(4, side) && r.right <= innerWidth - 4 && r.bottom <= foot) };
    });
    check(`${w}x${h}: the arc of the fourteen fills the free part, inside it, with whole labels`, f.n === 14 && f.across > 0.5 && f.l > 20 && f.r > 20 && f.foot > 40 && f.whole, JSON.stringify(f));
    await settle(page, 2500); // the picture fades in
    const px = await canvasPixels(page, 'canvas.globe__canvas'), light = (gx, gy) => (px.grid[(gy * 48 + gx) * 3] + px.grid[(gy * 48 + gx) * 3 + 1] + px.grid[(gy * 48 + gx) * 3 + 2]) / 3;
    const land = []; for (let gy = 12; gy < 20; gy++) for (let gx = 20; gx < 46; gx++) land.push(light(gx, gy));
    check(`${w}x${h}: sunlit ground under a dark sky`, land.reduce((a, b) => a + b) / land.length > 105 && (w < 760 || Math.min(light(0, 0), light(47, 0)) < 45), `ground ${(land.reduce((a, b) => a + b) / land.length).toFixed(0)}, corners ${light(0, 0).toFixed(0)} ${light(47, 0).toFixed(0)}`);
    await context.close();
  }

  // ================= contrast, material, controls =================
  for (const [w, h] of [[1440, 900], [390, 844], [375, 667], [360, 740], [1024, 768]]) {
    const { page, context, errors } = await open(browser, { width: w, height: h });
    await start(page);
    const name = `${w}x${h}`;
    check(`${name}: no two labels overlap`, (await overlaps(page)).length === 0, (await overlaps(page)).join(' | '));
    const s0 = await labelled(page);
    check(`${name}: Everest and K2 are named, and most peaks are`, s0.names.some((n) => /^Everest/.test(n)) && s0.names.some((n) => /^K2/.test(n)) && s0.shown.length >= 10, `${s0.names.join(', ')}; dots only: ${s0.rest.join(', ')}`);
    await contrast(page, `${name} opening`);
    await choose(page, 'everest');
    if (w !== 1024) await contrast(page, `${name} Everest chosen`);
    const seen = await page.evaluate(() => { const l = document.querySelector('.globe-label.is-selected')?.getBoundingClientRect(); const o = document.querySelector('.pk-open').getBoundingClientRect(); return { label: Boolean(l), open: o.width > 0 && o.bottom < innerHeight - 60 && o.top > 0 }; });
    check(`${name}: the chosen peak is named on the globe and its button is on screen`, seen.label && seen.open, JSON.stringify(seen));
    check(`${name}: no two labels overlap with one chosen`, (await overlaps(page)).length === 0, (await overlaps(page)).join(' | '));
    const m = await material(page);
    check(`${name}: at most six blurred surfaces, none inside another, no text on bare glass`, m.blurred <= 6 && m.nested === 0 && m.bare.length === 0, JSON.stringify(m));
    const small = await smallControls(page);
    check(`${name}: every control is 44 px or more`, small.filter((t) => !/globe-label/.test(t)).length === 0, small.join(' | '));
    const side = await sideways(page);
    check(`${name}: no sideways scroll`, side.over === 0 && side.wide.length === 0, JSON.stringify(side));
    console.log(`COVERAGE ${name} ${JSON.stringify(await coverage(page))}`);
    await shot(page, `15-peaks-${name}.png`);
    if (w === 390) {
      await choose(page, null);
      await page.focus('#pk-search');
      check('phone: searching raises the list', await page.evaluate(() => document.documentElement.dataset.sheet) === 'full' && await page.locator('.pk-row').first().isVisible());
      await page.click('#more-btn');
      check('phone: Peaks is in "More" and marked as open', await page.locator('#tabs-more a[data-view="peaks"]').isVisible() && await page.locator('#tabs-more a[data-view="peaks"]').getAttribute('aria-current') === 'page');
    }
    check(`${name}: no console errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }

  // ================= the flight =================
  {
    const { page, context, errors } = await open(browser, { width: 1280, height: 800 });
    await start(page);
    await choose(page, 'everest');
    await page.click('[data-route="everest-north-col"]');
    await page.evaluate(() => {
      // What is on screen, frame by frame: the flight layer, or a view with its terrain drawn.
      window.__gaps = 0; window.__t = [performance.now()];
      const look = () => { const f = document.querySelector('.flight:not(.is-over)'), live = document.querySelector('.live canvas.tv__canvas'), pk = document.querySelector('.pk .globe'); if (!f && !live && !pk) window.__gaps++; if (!live || f) requestAnimationFrame(look); else window.__t.push(performance.now()); };
      look();
    });
    await page.click('.pk-open');
    await page.waitForFunction(() => location.hash === '#/live', null, { timeout: 60000 });
    await page.waitForFunction(() => window.__t.length > 1, null, { timeout: 60000 });
    const took = await page.evaluate(() => ({ gaps: window.__gaps, ms: window.__t[1] - window.__t[0] }));
    check('it ends in the Live view of the chosen route, about three seconds later, with never an empty screen', took.gaps === 0 && took.ms > 2800 && await page.evaluate(() => window.__summit.store.get().route.id) === 'everest-north-col', JSON.stringify(took));
    await page.waitForFunction(() => !document.querySelector('.flight'));
    check('the layer is gone and the focus is on the view', await page.evaluate(() => document.activeElement.id) === 'view');
    await page.goBack();
    await mounted(page, 'peaks');
    check('Back returns to the globe', await page.evaluate(() => location.hash) === '#/peaks');

    // Four times slower, so that a busy machine does not end the flight before it can be skipped.
    await page.evaluate(() => { const raf = window.requestAnimationFrame.bind(window), t0 = performance.now(); window.requestAnimationFrame = (f) => raf((n) => f(t0 + (n - t0) / 4)); });
    for (const [how, act] of [['a key', () => page.keyboard.press('x')], ['a tap anywhere', () => page.mouse.click(200, 200)], ['Skip', () => page.click('.flight__skip')]]) {
      await ready(page);
      await choose(page, 'k2');
      await page.click('.pk-open');
      await page.waitForSelector('.flight__skip');
      if (how === 'a key') check('the flight shows a Skip button with the focus on it, and says where it goes', await page.evaluate(() => document.activeElement.textContent) === 'Skip' && /Flying to K2/.test(await page.locator('.flight').innerText()));
      const t = Date.now();
      await act();
      await page.waitForFunction(() => !document.querySelector('.flight__skip:not([hidden])'));
      const ms = Date.now() - t;
      await page.waitForFunction(() => location.hash === '#/live', null, { timeout: 60000 });
      check(`${how} skips the flight`, ms < 10000, `over ${ms} ms after it, of a flight slowed to 12,000 ms`);
      await mounted(page, 'live');
      await page.waitForFunction(() => !document.querySelector('.flight'));
      await goView(page, 'peaks');
    }
    // A slow network: the last picture stays, with words, until the terrain is there.
    let let_go;
    const gate = new Promise((r) => { let_go = r; });
    await page.route('**/terrain/**/makalu.bin', async (r) => { await gate; await r.continue(); });
    await ready(page);
    await choose(page, 'makalu');
    await page.click('.pk-open');
    await page.waitForSelector('.flight__skip');
    await page.keyboard.press('Escape');
    await settle(page, 900);
    check('while terrain loads the last picture stays up and says what is awaited', /Loading the terrain of Makalu/.test(await page.locator('.flight').innerText()) && (await canvasPixels(page, 'canvas.globe__canvas')).mean > 20 && await page.evaluate(() => location.hash) === '#/peaks');
    await page.evaluate(() => { location.hash = '#/weather'; });
    await mounted(page, 'weather');
    let_go();
    await settle(page, 900);
    check('leaving during the wait is respected', await page.evaluate(() => location.hash) === '#/weather' && await page.locator('.flight').count() === 0);
    check('no console errors or page errors (flight)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await context.close();
  }

  // ================= reduced motion, no WebGL, a failed picture =================
  {
    const { page, context, errors } = await open(browser, { width: 1280, height: 800, reducedMotion: 'reduce' });
    await start(page);
    await page.evaluate(() => { window.__flew = false; new MutationObserver(() => { if (document.querySelector('.flight')) window.__flew = true; }).observe(document.body, { childList: true }); });
    await choose(page, 'manaslu');
    await page.click('.pk-open');
    await page.waitForFunction(() => location.hash === '#/live');
    await mounted(page, 'live');
    check('with reduced motion there is no flight', await page.evaluate(() => window.__flew) === false && await page.evaluate(() => window.__summit.store.get().peak.id) === 'manaslu');
    check('no console errors (reduced motion)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }
  for (const [w, h] of [[1280, 800], [390, 844]]) {
    const { page, context, errors } = await open(browser, { width: w, height: h, init: () => { HTMLCanvasElement.prototype.getContext = (function (real) { return function (kind, ...a) { return /webgl/.test(kind) ? null : real.call(this, kind, ...a); }; }(HTMLCanvasElement.prototype.getContext)); } });
    await page.goto(APP);
    await page.evaluate(() => window.__summit.ready);
    await page.waitForSelector('.pk-row', { state: 'attached' }); // on a phone the list is below the map
    await ready(page);
    await settle(page, 700);
    const flat = await labelled(page), px = await canvasPixels(page, 'canvas.globe__canvas');
    check(`no WebGL at ${w} px: the flat map stands in, drawn, with every peak named or a dot, and the list has all fourteen`, await page.locator('.globe--flat').count() === 1 && new Set([...flat.shown, ...flat.rest]).size === 14 && flat.names.some((n) => /^Everest/.test(n)) && px.variance > 200 && await page.locator('.pk-row').count() === 14, `${flat.names.join(', ')}; variance ${px.variance.toFixed(0)}`);
    check(`no WebGL at ${w} px: no labels overlap`, (await overlaps(page)).length === 0, (await overlaps(page)).join(' | '));
    const x0 = await page.evaluate(() => document.querySelector('.pk').peaksView.globe.state.pose);
    await page.focus('.globe__canvas'); await page.keyboard.press('+'); await page.keyboard.press('ArrowLeft'); await settle(page, 200);
    const x1 = await page.evaluate(() => document.querySelector('.pk').peaksView.globe.state.pose);
    check(`no WebGL at ${w} px: the map moves and zooms`, x1.km < x0.km && x1.lon < x0.lon);
    await page.keyboard.press('Home'); await settle(page, 200); await ready(page);
    await choose(page, 'k2');
    const near = await labelled(page);
    check(`no WebGL at ${w} px: a chosen peak is named and its neighbours are told apart`, near.names.some((n) => /^K2/.test(n)) && (w < 760 || ['Broad Peak', 'Gasherbrum I', 'Gasherbrum II'].every((q) => near.names.some((n) => n.startsWith(q)))), near.names.join(', '));
    await shot(page, `15-peaks-no-webgl-${w}.png`);
    await page.click('.pk-open');
    await page.waitForFunction(() => location.hash === '#/live');
    await mounted(page, 'live');
    check(`no WebGL at ${w} px: a peak opens`, await page.evaluate(() => window.__summit.store.get().peak.id) === 'k2');
    check(`no console errors (no WebGL, ${w} px)`, errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }
  {
    const { page, context } = await open(browser, { width: 1280, height: 800, allow: [/404|Failed to load/] });
    await page.route('**/data/globe/high-asia.webp', (r) => r.fulfill({ status: 404, body: '' }));
    await page.goto(APP);
    await page.waitForFunction(() => document.querySelector('.pk')?.dataset.globe === 'none');
    check('a picture that does not load leaves the list, not a hole', await page.locator('.pk-row').count() === 14 && await page.locator('.globe').count() === 0);
    await context.close();
  }

  // ================= planned mountains, a real team, 500 rows =================
  {
    const { page, context, errors } = await open(browser, { width: 1440, height: 900 });
    const extra = manyMountains(500);
    await page.route('**/data/mountains.json', async (r) => { const res = await r.fetch(), json = await res.json(); json.mountains.push(...extra); await r.fulfill({ response: res, json }); });
    await start(page);
    check('500 more rows need no code', await page.locator('.pk-count').innerText() === '514 mountains');
    const nodes = await page.locator('.globe-label').count();
    check('only some of them are labelled, and no labels overlap', nodes > 4 && nodes <= 32 && (await overlaps(page)).length === 0, `${nodes} labels`);
    const ms = await page.evaluate(async () => { const i = document.getElementById('pk-search'), t = performance.now(); for (const v of ['t', 'te', 'test peak 4', 'test peak 42', '']) { i.value = v; i.dispatchEvent(new Event('input')); document.querySelector('.pk-list').getBoundingClientRect(); } return (performance.now() - t) / 5; });
    check('typing in the search stays quick', ms < 60, `${ms.toFixed(1)} ms a letter`);
    await page.fill('#pk-search', 'test peak 42');
    check('search finds made-up mountains', (await page.locator('.pk-row__name').allInnerTexts()).includes('Test Peak 42'));
    await page.click('.pk-row[data-id="test-peak-42"]');
    await settle(page, 400); await ready(page); await settle(page, 300);
    check('one without files is "Planned" and its card has nothing to open', /Planned/.test(await page.locator('.pk-card').innerText()) && await page.locator('.pk-open').count() === 0);
    await page.dblclick('.pk-row[data-id="test-peak-42"]');
    await settle(page, 300);
    check('pressing it again opens no empty Live view', await page.evaluate(() => location.hash) === '#/peaks');
    for (let i = 0; i < 9; i++) await page.click('.pk-hud [aria-label="Zoom out"]');
    await settle(page, 500);
    const out = await labelled(page);
    check('far out they gather into groups', out.names.some((n) => /\+\d+$/.test(n)) && (await overlaps(page)).length === 0, out.names.slice(0, 8).join(', '));
    await shot(page, '15-peaks-500.png');
    check('no console errors (500 rows)', errors.length === 0, errors.slice(0, 3).join(' | '));
    await context.close();
  }
  {
    const { page, context } = await open(browser, { width: 1280, height: 860 });
    await boot(page, 'live');
    await selectRoute(page, 'k2', 'k2-abruzzi');
    await page.click('.live__trackbtn');
    const now = Date.parse(await page.evaluate(() => window.__summit.store.get().now));
    const fixes = { type: 'FeatureCollection', features: [30, 20, 10].map((m, i) => ({ type: 'Feature', properties: { time: new Date(now - m * 60000).toISOString() }, geometry: { type: 'Point', coordinates: [76.52 - i * 0.001, 35.87 + i * 0.001, 6500 + i * 50] } })) };
    await page.locator('.live-import > summary').click();
    await page.fill('#live-imp-text', JSON.stringify(fixes));
    await page.locator('.live-import').getByRole('button', { name: /^Import/ }).first().click();
    await page.waitForFunction(() => Object.values(window.__summit.store.get().scenario.fixSources ?? {}).includes('user'));
    await goView(page, 'peaks');
    await page.waitForSelector('.pk-row');
    const team = await page.locator('.pk-row').evaluateAll((bs) => bs.filter((b) => b.querySelector('.pk-tag--team')).map((b) => b.dataset.id));
    check('"Live team" shows for the one peak with an imported tracker file', team.join() === 'k2', team.join());
    await context.close();
  }

  // ================= the other maps =================
  for (const [w, h] of [[1440, 900], [390, 844], [375, 667]]) {
    const { page, context } = await open(browser, { width: w, height: h });
    await boot(page, 'live');
    await settle(page, 1200);
    const r = await page.evaluate(() => {
      const plate = (id) => { const e = document.querySelector(`.tv-wp[data-wp="${id}"]`); return e && !e.classList.contains('is-compact') && !e.hidden ? e.querySelector('.tv-wp__text').getBoundingClientRect() : null; };
      const ids = window.__summit.store.get().route.waypoints, sum = plate(ids.at(-1).id), bar = document.querySelector('.topbar__where').getBoundingClientRect();
      const camp = [...ids].reverse().find((q) => q.kind === 'camp');
      return { gap: sum ? sum.top - bar.bottom : null, camp: camp.name, named: Boolean(plate(camp.id)), sum: sum && { x: sum.left, y: sum.top, width: sum.width, height: sum.height } };
    });
    check(`Live ${w}x${h}: air between the bar and the summit's label`, r.gap !== null && r.gap >= 20, `${r.gap?.toFixed(0)} px`);
    check(`Live ${w}x${h}: ${r.camp} has its name`, r.named);
    const px = await canvasPixels(page);
    const row = Math.round(84 / h * 32), sky = [0, 1, 2].map((k) => px.grid[(row * 48 + 24) * 3 + k]);
    check(`Live ${w}x${h}: sky shows under the bar`, sky[2] > sky[0] + 14, sky.join());
    // The route line's own colour under where the summit's label stands.
    const hide = await page.addStyleTag({ content: 'body *{visibility:hidden !important} canvas.tv__canvas{visibility:visible !important}' });
    const png = await page.screenshot({ clip: r.sum });
    await hide.evaluate((n) => n.remove());
    const amber = await page.evaluate(async (b64) => { const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d'); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 220 && d[i + 1] > 120 && d[i + 1] < 190 && d[i + 2] < 90) n++; return n; }, png.toString('base64'));
    check(`Live ${w}x${h}: the summit's label is not on the route line`, amber < 12, `${amber} px of line under it`);
    await context.close();
  }
  {
    const { page, context } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'hazards');
    for (const [peak, route] of [['k2', 'k2-abruzzi'], ['everest', 'everest-south-col'], ['gasherbrum-i', 'gasherbrum-i-japanese-couloir']]) {
      await selectRoute(page, peak, route);
      await page.click('.hz-open');
      await settle(page, 900);
      const state = () => page.evaluate(async () => {
        const { showsEdge } = await import('/summit8000/app/camera.js');
        const v = document.querySelector('.tv').terrainView, c = v.getCamera(), t = window.__summit.store.get().terrain, f = v.routeInView();
        const canvas = document.querySelector('.tv__canvas');
        return { c, edge: showsEdge(t, v.getPose(), { aspect: canvas.clientWidth / canvas.clientHeight }), f };
      });
      const up = await state();
      check(`Hazards ${peak}, table open: the terrain's edge is not in the picture`, up.edge === 0, JSON.stringify(up.edge));
      const marks = () => page.evaluate(() => { const l = document.querySelector('.hz-side').getBoundingClientRect().right, r = document.querySelector('.hz-right').getBoundingClientRect().left; return [...document.querySelectorAll('.tv-wp')].filter((e) => { const b = e.querySelector('.tv-wp__dot').getBoundingClientRect(); return !e.hidden && b.left > l && b.right < r && b.top > 80 && b.bottom < innerHeight - 40; }).map((e) => e.dataset.wp); });
      const top = await page.evaluate(() => window.__summit.store.get().route.waypoints.at(-1).id);
      check(`Hazards ${peak}, table open: the upper route is in the clear part`, (await marks()).includes(top) && (await marks()).length >= 2, (await marks()).join());
      await page.locator('.hz-full table button').nth(1).click();
      await settle(page, 900);
      check(`Hazards ${peak}: the chosen section takes its place, still without the edge`, (await state()).edge === 0 && (await marks()).length >= 1, (await marks()).join());
      await page.click('.hz-close');
      await settle(page, 300);
    }
    await context.close();
  }

  // ================= pictures for the owner =================
  if (process.env.GLOBE_SHOTS) {
    const dir = process.env.GLOBE_SHOTS;
    fs.mkdirSync(dir, { recursive: true });
    const at = async (w, h, fn) => {
      const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
      const page = await context.newPage();
      await fn(page, (n) => page.screenshot({ path: path.join(dir, n) }));
      await context.close();
    };
    await at(1440, 900, async (page, snap) => {
      await start(page); await settle(page, 4000); await snap('peaks-desktop.png');
      await choose(page, 'k2'); await snap('peaks-selected.png');
      // The flight held at 45 %, where drawing in software would otherwise be too slow to catch it.
      await page.evaluate(() => { const real = performance.now.bind(performance); void real; const raf = window.requestAnimationFrame.bind(window); let t = null; window.requestAnimationFrame = (f) => raf((n) => { t ??= n; f(Math.min(n, t + 1450)); }); });
      await page.click('.pk-open'); await page.waitForSelector('.flight'); await settle(page, 3500); await snap('flight-mid.png');
    });
    await at(390, 844, async (page, snap) => { await start(page); await settle(page, 4000); await snap('peaks-phone.png'); });
    await at(1440, 900, async (page, snap) => { await boot(page, 'hazards'); await selectRoute(page, 'k2', 'k2-abruzzi'); await page.click('.hz-open'); await settle(page, 1500); await snap('hazards-k2-table.png'); });
  }
});
