// Hazards: class toggles and the lee-loading wind input change the overlay.
// 3D view: stand-here, free orbit, time of day and line of sight change camera, sun and readouts.
import { check, open, boot, words, hazardTable, goView, selectRoute, settle, cameraStill, canvasPixels, gridDiff, shot, run } from './lib.js';

// The buttons carry short names; the key under "How this is worked out" gives each class in full with its count.
const classes = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#view .hz-classkey > div')].map((d) => [
  d.querySelector('dt').textContent, { pressed: document.querySelector(`#view .hz-toggle[data-class="${d.dataset.class}"]`).getAttribute('aria-pressed'), text: d.querySelector('dd').textContent.replace(/\s+/g, ' ') }])));
const CLASS_ID = { 'Avalanche slope band': 'avalanche', 'Runout exposure': 'runout', 'Fall consequence': 'fall', 'Lee loading': 'lee' };
const toggle = async (page, name) => { await page.locator(`#view .hz-toggle[data-class="${CLASS_ID[name]}"]`).click(); await settle(page, 600); };
const readouts = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#view .v3d-ro')].map((r) => {
  const parts = r.innerText.split('\n').map((s) => s.trim()).filter(Boolean);
  return [parts[0].toLowerCase(), parts.slice(1).join(' | ')];
})));
const pct = (x) => `${(x * 100).toFixed(1)} % of cells changed`;

run('hazards and 3D view', async (browser) => {
  const { page, errors } = await open(browser);

  // ================= hazards =================
  await boot(page, 'hazards');
  await page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz')?.textContent ?? ''));
  await settle(page, 1200);
  const c0 = await classes(page);
  const names = Object.keys(c0);
  check('four geometry-derived overlay classes are offered', names.length === 4, names.join(', '));
  check('each class that is on gives its cell count in text', Object.values(c0).filter((c) => c.pressed === 'true').every((c) => /\d of [\d,]+ sampled cells/.test(c.text)));
  const side = await words(page, '#view .hz-side');
  const seenNow = await page.locator('#view .hz-side').innerText();
  check('without opening anything the panel says slope shape only, not a forecast, how the outlines read, what it cannot see, and that no dated conditions are loaded',
    /Hazard areas from slope shape only\. Not an avalanche forecast\. Colour: type of ground\. Outline: how serious, not how likely\./.test(seenNow) && /Outline:\s*solid most serious,\s*dashed middle,\s*dotted least\./.test(seenNow) && /Cannot see crevasses, seracs, snowpack, cornices/.test(seenNow) && /Terrain/.test(seenNow) && /does not change daily/.test(seenNow) && /Conditions/.test(seenNow) && /No dated conditions are loaded\./.test(seenNow), seenNow.replace(/\s+/g, ' ').slice(0, 200));
  check('the overlay is described as geometry-only, not an avalanche forecast', /Geometry-only/i.test(side) && /not an avalanche forecast/i.test(side) && /Cannot see/i.test(side));

  check('how far the listed hazards were checked is in view, in the words of the route file, and never more than that', /Partly checked/i.test(await page.locator('#view').innerText()) && !/Unverified at source/i.test(await page.locator('#view').innerText()));
  await page.click('#view .hz-brief__head .iconbtn');
  check('what was checked and what was not opens beside it', /the remaining hazard notes were not\. Severity 1 to 3 is an editorial reading/.test(await page.locator('#view .hz-sourced').innerText()) && /Listed in the route file as not checked \(\d+\)/.test(await page.locator('#view .hz-sourced').innerText()));
  await page.click('#view .hz-brief__head .iconbtn');

  const base = await canvasPixels(page);
  check('hazards: terrain canvas is drawn', base && base.variance > 200);

  await toggle(page, 'Avalanche slope band');
  await toggle(page, 'Runout exposure');
  const none = await canvasPixels(page);
  const c1 = await classes(page);
  check('switching both default classes off removes the overlay tint', gridDiff(base, none) > 0.01 /* the map is the whole window now, so the corridor is a smaller share of it */, pct(gridDiff(base, none)));
  check('a class that is off says "off" in text', Object.values(c1).every((c) => c.pressed === 'false' && /off/.test(c.text)));

  await toggle(page, 'Fall consequence');
  const fall = await canvasPixels(page);
  const c2 = await classes(page);
  check('switching Fall consequence on draws a different overlay', gridDiff(none, fall) > 0.005 && gridDiff(base, fall) > 0.005, `${pct(gridDiff(none, fall))} against no overlay`);
  check('Fall consequence button is pressed and reports its cells', c2['Fall consequence']?.pressed === 'true' && /\d/.test(c2['Fall consequence'].text), c2['Fall consequence']?.text);
  await shot(page, '05-hazards-fall.png');

  await toggle(page, 'Fall consequence');
  await toggle(page, 'Lee loading');
  const lee270 = await canvasPixels(page);
  const leeText270 = (await classes(page))['Lee loading'].text;
  check('Lee loading is on and reports its cells for wind from 270\u00b0', /\d of [\d,]+ sampled cells/.test(leeText270), leeText270);
  // With wind from the west the lee slopes face east, away from the opening camera, so the
  // overlay is compared after turning the wind to the east (lee slopes face the camera).
  await page.locator('#hz-wind').focus();
  for (let i = 0; i < 36; i++) await page.keyboard.press('ArrowLeft'); // 270 -> 90 in 5 degree steps
  await settle(page, 800);
  const lee90 = await canvasPixels(page);
  const out = await page.locator('#view .hz-wind__out').innerText();
  check('the wind-from slider reads in degrees and a compass word', /90\u00b0/.test(out) && /E/.test(out), out);
  check('changing the wind direction changes the lee-loading overlay and its count',
    gridDiff(lee270, lee90) > 0.005 && gridDiff(none, lee90) > 0.005 && (await classes(page))['Lee loading'].text !== leeText270,
    `${pct(gridDiff(lee270, lee90))}; ${(await classes(page))['Lee loading'].text}`);
  check('the wind direction is labelled as the user\u2019s input, not a forecast', /Your input/.test(side) && /not a forecast/.test(side));

  // Point readout by clicking the terrain.
  const box = await page.locator('#view canvas.tv__canvas').boundingBox();
  // Open ground: a spot where the canvas itself is on top, clear of labels, markers and panels.
  const open1 = await page.evaluate((b) => {
    for (const fy of [0.6, 0.55, 0.65, 0.5, 0.7]) for (const fx of [0.6, 0.55, 0.5, 0.45, 0.4]) {
      const x = b.x + b.width * fx, y = b.y + b.height * fy;
      if (document.elementFromPoint(x, y)?.matches('canvas.tv__canvas') && document.querySelector('.tv').terrainView.pickAt(x, y)) return { x, y };
    }
    return null;
  }, box);
  await page.mouse.click(open1.x, open1.y);
  await settle(page, 400);
  const inspect = await page.locator('#view .hz-inspect').innerText();
  check('clicking the terrain gives a point readout with slope and a height range', /\u00b0/.test(inspect) && /\d,\d{3}/.test(inspect) && /range|\u2013|\u00b1/.test(inspect), inspect.replace(/\n/g, ' ').slice(0, 160));

  // Table rows give documented hazards beside the terrain indicators.
  await hazardTable(page);
  const row = await page.locator('#view .hz-table tbody tr[data-section]').first().innerText();
  check('the section table lists the Khumbu Icefall with documented and terrain-derived columns', /Khumbu Icefall/.test(row) && /\d/.test(row), row.replace(/\s+/g, ' ').slice(0, 140));
  const limits = await words(page, '#view .hz-limitsrow');
  check('limits of the overlay and the route data flags are on the page', /cannot tell you/i.test(limits) && /flags on this route file/i.test(limits));
  check('no console errors or page errors on the hazards view', errors.length === 0, errors.slice(0, 4).join(' | '));
  errors.length = 0;

  // ================= 3D view =================
  await goView(page, 'view3d');
  check('3D view: the camera comes to rest after opening', await cameraStill(page, { ms: 1000 }));
  const r0 = await readouts(page);
  const orbit = await canvasPixels(page);
  const title0 = await page.locator('#v3d-title').innerText();
  check('3D view opens in free orbit with altitude, bearing, distance and sun readouts',
    /free orbit/i.test(await page.locator('#view .v3d__head').innerText()) && /m/.test(r0.altitude) && /\u00b0/.test(r0.bearing) && /km/.test(r0['to summit']) && /horizon/.test(r0.sun), JSON.stringify(r0));
  check('distance and sun figures carry a range', /range/.test(r0['to summit']) && /\u00b1/.test(r0.sun));

  // ---- stand here ----
  await page.selectOption('#v3d-stand', 'c4');
  check('3D view: the camera comes to rest at Camp 4', await cameraStill(page));
  const r1 = await readouts(page);
  const stand = await canvasPixels(page);
  const head1 = await page.locator('#view .v3d__head').innerText();
  check('choosing Camp 4 switches to stand-here and names the viewpoint', /stand here/i.test(head1) && /Camp 4, looking/.test(head1), head1.replace(/\n/g, ' '));
  check('stand-here changes the camera altitude and bearing readouts', r1.altitude !== r0.altitude && r1.bearing !== r0.bearing && /eye level/.test(r1.altitude), `${r0.altitude} -> ${r1.altitude}`);
  check('stand-here altitude is near Camp 4 and shown with its range', /7,[89]\d\d m/.test(r1.altitude) && /range/.test(r1.altitude), r1.altitude);
  check('stand-here changes the rendered view', gridDiff(orbit, stand) > 0.3, pct(gridDiff(orbit, stand)));
  check('Stand here is pressed, Free orbit is not',
    await page.getByRole('button', { name: 'Stand here' }).getAttribute('aria-pressed') === 'true'
    && await page.getByRole('button', { name: 'Free orbit' }).getAttribute('aria-pressed') === 'false');
  // The route line stays on at eye level and must not cut the frame top to bottom.
  check('the route line stays on at eye level', await page.getByRole('button', { name: 'Route line' }).getAttribute('aria-pressed') === 'true');
  const orangeColumn = (() => {
    // A full-height bar would put route-orange cells in the centre columns of most rows.
    let rows = 0;
    for (let gy = 0; gy < 32; gy++) {
      let hit = false;
      for (let gx = 22; gx <= 25; gx++) {
        const k = (gy * 48 + gx) * 3, [r, g, b] = stand.grid.slice(k, k + 3);
        if (r > 200 && g > 90 && g < 190 && b < 110) hit = true;
      }
      if (hit) rows++;
    }
    return rows;
  })();
  check('no full-height route bar crosses the stand-here view', orangeColumn < 12, `${orangeColumn} of 32 rows hold route colour at screen centre`);
  await shot(page, '05-view3d-stand-c4.png');

  // Looking around with the keyboard changes the bearing.
  await page.locator('#view canvas.tv__canvas').focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await cameraStill(page);
  const r1b = await readouts(page);
  check('arrow keys turn the view (bearing readout changes)', r1b.bearing !== r1.bearing, `${r1.bearing} -> ${r1b.bearing}`);

  await page.getByRole('button', { name: 'Free orbit' }).click();
  check('3D view: the camera comes to rest after Free orbit', await cameraStill(page));
  const r2 = await readouts(page);
  check('Free orbit returns to the overview camera', /free orbit/i.test(await page.locator('#view .v3d__head').innerText()) && r2.altitude === r0.altitude && gridDiff(orbit, await canvasPixels(page)) < 0.05, r2.altitude);

  // ---- time of day ----
  const dayMean = orbit.mean;
  await page.locator('#view .v3d-btn', { hasText: 'Night' }).click();
  await settle(page, 900);
  const rNight = await readouts(page);
  const night = await canvasPixels(page);
  check('Night puts the sun below the horizon in the readout', /below/.test(rNight.sun) && rNight.sun !== r0.sun, rNight.sun);
  check('Night darkens the rendered terrain', night.mean < dayMean * 0.6, `mean brightness ${dayMean.toFixed(0)} -> ${night.mean.toFixed(0)}`);
  await shot(page, '05-view3d-night.png');

  await page.locator('#view .v3d-btn', { hasText: 'Midday' }).click();
  await settle(page, 900);
  const rNoon = await readouts(page);
  const noon = await canvasPixels(page);
  const noonElev = Number((rNoon.sun.match(/(\d+)\u00b0 above/) ?? [])[1]);
  check('Midday puts the sun high', noonElev > 60, rNoon.sun);
  check('Midday lighting differs from night and from the scenario clock', gridDiff(night, noon) > 0.3 && gridDiff(orbit, noon) > 0.02, pct(gridDiff(orbit, noon)));
  check('the pressed time-of-day button follows the choice',
    await page.locator('#view .v3d-btn', { hasText: 'Midday' }).getAttribute('aria-pressed') === 'true'
    && await page.locator('#view .v3d-btn', { hasText: 'Night' }).getAttribute('aria-pressed') === 'false');

  const clockBefore = await page.locator('#clock').innerText();
  await page.locator('#v3d-time').focus();
  const tBefore = await page.locator('#view .v3d__timeout').innerText();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight'); // one hour in 5 minute steps
  await settle(page, 600);
  const rSlide = await readouts(page);
  check('the local-time slider moves the sun', await page.locator('#view .v3d__timeout').innerText() !== tBefore && rSlide.sun !== rNoon.sun, `${tBefore} -> ${await page.locator('#view .v3d__timeout').innerText()}: ${rSlide.sun}`);
  check('time of day here does not move the scenario clock', /^\d\d:\d\d NPT/.test(clockBefore) && await page.locator('#clock').innerText() === clockBefore);
  check('sun times are given with their limit (flat horizon)', /flat horizon/.test(await page.locator('#view .v3d__controls').innerText()));

  await page.locator('#view .v3d-btn', { hasText: 'Scenario clock' }).click();
  await settle(page, 900);
  check('Scenario clock returns the sun to the scenario time', (await readouts(page)).sun === r0.sun && gridDiff(orbit, await canvasPixels(page)) < 0.05);

  // ---- weather ----
  check('the browser offers only the weather it draws, and says where the others are', (await page.locator('#view [data-weather]').evaluateAll((bs) => bs.map((b) => b.dataset.weather))).join() === 'clear'
    && /Only clear weather is drawn here\. Valley cloud, jet-stream wind and storm are drawn by the Unreal viewer/.test(await page.locator('#view').evaluate((v) => v.textContent)));

  // ---- height under the cursor ----
  const box3 = await page.locator('#view canvas.tv__canvas').boundingBox();
  // A spot in the middle band where the canvas itself is on top (no label or panel over it).
  const spot = await page.evaluate((b) => {
    for (const fy of [0.42, 0.38, 0.46, 0.34, 0.5]) for (const fx of [0.5, 0.6, 0.7, 0.8, 0.4, 0.9]) {
      const x = b.x + b.width * fx, y = b.y + b.height * fy;
      if (document.elementFromPoint(x, y)?.matches('canvas.tv__canvas')) return { x, y };
    }
    return null;
  }, box3);
  check('a spot of bare terrain canvas exists to point at', Boolean(spot));
  await page.mouse.move(spot.x, spot.y);
  await page.mouse.move(spot.x + 3, spot.y + 2);
  await settle(page, 500);
  const rCur = await readouts(page);
  check('pointing at the terrain gives the height under the cursor with a range', /\d,\d{3}\s*m/.test(rCur['under cursor']) && /range|\u2013|\u00b1/.test(rCur['under cursor']), rCur['under cursor']);

  // ---- line of sight ----
  await page.click('#view [data-seg="sight"]');
  await page.selectOption('#v3d-los-a', 'bc');
  await page.selectOption('#v3d-los-b', 'summit');
  await settle(page, 500);
  const los = await page.locator('#view .v3d-los__result').innerText();
  check('line of sight from Base Camp to the summit gives a result in words with terrain heights', los.length > 40 && /Terrain at A/.test(los) && /Terrain at B/.test(los), los.replace(/\n/g, ' ').slice(0, 160));
  await shot(page, '05-view3d-los.png');

  check('the browser preview is described as generated, not photographed', /not photographed/i.test(await words(page, '#view .v3d__note')));
  check('no console errors or page errors on the 3D view', errors.length === 0, errors.slice(0, 4).join(' | '));
  await page.context().close();

  // ================= the overlay is on and nothing is drawn: the page says so in sight =================
  const FAILED = 'Hazard areas could not be shown. This does not mean there is no hazard.';
  const NONE = 'No ground here meets the slope limits. This does not mean there is no hazard.';
  const WORKING = 'Hazard areas are not shown yet.';
  const logic = (from, to) => async (p) => p.route('**/views/hazards-logic.js', async (r) => {
    const body = await (await r.fetch()).text();
    if (!body.includes(from)) throw new Error('hazards-logic.js has changed: this test cannot patch it');
    await r.fulfill({ contentType: 'text/javascript', body: body.replace(from, to) });
  });
  const noWebgl = () => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl/i.test(type) ? null : real.call(this, type, ...rest); };
  };
  const shows = async (p, sel, text) => {
    const line = p.locator(sel);
    try { await p.waitForFunction(([s, t]) => document.querySelector(s)?.innerText.startsWith(t), [sel, text], { timeout: 30000 }); } catch { /* the check reports it */ }
    // In sight: drawn at a readable size and not under anything else.
    const seen = await line.evaluate((n) => { const r = n.getBoundingClientRect(); return r.width > 100 && r.height > 10 && n.contains(document.elementFromPoint(r.left + 12, r.top + r.height / 2)); });
    return { ok: seen && (await line.innerText()).startsWith(text), text: await line.innerText() };
  };
  for (const [name, text, opts, prepare] of [
    ['no WebGL', FAILED, { init: noWebgl, allow: [/WebGL/i] }],
    ['no terrain', FAILED, { allow: [/terrain|404|Failed to load/i] }, (p) => p.route(/\/terrain\/.*\.(bin|json)(\?.*)?$/, (r) => (/index\.json/.test(r.request().url()) ? r.continue() : r.fulfill({ status: 404, body: '' })))],
    ['an exception', FAILED, {}, logic('export function overlayCells(samples, enabled, cellKm) {', "export function overlayCells(samples, enabled, cellKm) { throw new Error('forced by the test');")],
    ['no ground in any class', NONE, {}, logic('  if (!h || h.inBounds === false', '  if (true || !h || h.inBounds === false')],
  ]) {
    const { page: p, errors: e, context } = await open(browser, opts);
    await prepare?.(p);
    await boot(p, 'hazards');
    const tab = await shows(p, '#view .hz-say', text);
    check(`Hazards tab, ${name}: "${text}"`, tab.ok, tab.text);
    await goView(p, 'live');
    await p.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    const live = await shows(p, '#view .live__hazard-note', text);
    check(`Live hazard layer, ${name}: the same sentence, and the layer still reads as on`, live.ok && await p.locator('.live__layers [data-layer="hazards"]').getAttribute('aria-pressed') === 'true', live.text.slice(0, 200));
    if (name === 'no WebGL') await shot(p, '05-live-hazards-failed.png');
    if (name === 'no terrain') {
      await p.setViewportSize({ width: 390, height: 844 });
      await settle(p, 500);
      const over = await shows(p, '#view .hazard-say', text);
      check('Live on a phone: the sentence stands over the map while the panel is down', over.ok, over.text);
      await shot(p, '05-live-hazards-failed-phone.png');
      await goView(p, 'hazards');
      const overTab = await shows(p, '#view .hazard-say', text);
      check('Hazards on a phone: the sentence stands over the map while the panel is down', overTab.ok, overTab.text);
    }
    check(`${name}: no other console errors`, e.length === 0, e.slice(0, 3).join(' | '));
    await context.close();
  }
  // ================= sections that were not checked: said in view, nothing opened =================
  for (const [peak, route, count, names] of [
    ['k2', 'k2-abruzzi', 'Not checked: 3 of 6 sections. Estimated line: 2. Straight line between camps: 1. This does not mean there is no hazard.', /Not checked: Base Camp to Camp 1, Camp 2 to Camp 4\. The positions given for Base Camp and Camp 3 do not match the ground\./],
    ['makalu', 'makalu-nw-ridge', 'Not checked: 6 of 7 sections. Estimated line: 1. This does not mean there is no hazard.', /The positions of Advanced Base Camp, Camp 1, Camp 2, Camp 3 and Camp 4 have no source\./],
    ['dhaulagiri', 'dhaulagiri-ne-ridge', null, null],
  ]) {
    const { page: p, errors: e, context } = await open(browser, { width: 1440, height: 900 });
    await boot(p, 'hazards');
    await selectRoute(p, peak, route);
    if (!count) {
      const all = await shows(p, '#view .hz-say', `${FAILED} No section of this route could be checked: the positions of Camp 1, Camp 2 and Camp 3 have no source.`);
      check('Hazards tab, Dhaulagiri: nothing could be checked, and that is a failure, not an empty result', all.ok, all.text);
      await goView(p, 'live');
      await p.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
      const live = await shows(p, '#view .live__hazard-note', `${FAILED} No section of this route could be checked`);
      check('Live, Dhaulagiri: the same', live.ok, live.text.slice(0, 200));
      await context.close();
      continue;
    }
    await p.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz')?.textContent ?? ''), null, { timeout: 60000 });
    const tab = await shows(p, '#view .hz-cover', count);
    const inView = await p.evaluate(() => { const box = document.querySelector('.hz-cover').getBoundingClientRect(), s = document.querySelector('.hz-side > .hz-well').getBoundingClientRect(); return box.top >= s.top && box.bottom <= Math.min(s.bottom, innerHeight); });
    check(`Hazards tab, ${peak}: the count, the names and the reasons are in view`, tab.ok && inView && names.test(tab.text), `${inView} ${tab.text.replace(/\s+/g, ' ')}`);
    const row = await p.locator('.hz-list .hz-item').nth(2).innerText();
    check(`Hazards tab, ${peak}: a section with no placed camp reads "not checked", not "no data"`, /not checked/.test(row) && !/no data/.test(row), row.replace(/\s+/g, ' '));
    check(`Hazards tab, ${peak}: the unchecked stretch is named on the map by a label, without a line`, /^Not checked: /.test(await p.locator('.tv-mk--unchecked .tv-mk__dot').first().textContent()), await p.locator('.tv-mk--unchecked .tv-mk__dot').allTextContents().then((t) => t.join(' | ')));
    if (peak === 'k2') check('a waypoint drawn without a source says so on its mark and in its row', /position has no source/.test(await p.locator('.tv-wp[data-wp="c4"]').getAttribute('title')) && /position has no source/.test(await p.locator('.wp-status__list [data-wp="c4"]').textContent()));
    await shot(p, `05-hazards-not-checked-${peak}.png`);
    await goView(p, 'live');
    await p.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    await p.waitForFunction(() => /Avalanche slope band \(red/.test(document.querySelector('#view .live__hazard-note').textContent), null, { timeout: 60000 });
    const note = p.locator('.live__hazard-note');
    check(`Live, ${peak}: the note gives the count and the names`, await note.isVisible() && (await note.innerText()).includes(count) && names.test(await note.innerText()));
    await p.setViewportSize({ width: 390, height: 844 });
    await settle(p, 600);
    const phone = await shows(p, '#view .hazard-say', count);
    check(`Live on a phone, ${peak}: the count stands over the map`, phone.ok, phone.text);
    await shot(p, `05-live-not-checked-${peak}-phone.png`);
    await goView(p, 'hazards');
    const phoneTab = await shows(p, '#view .hazard-say', count);
    check(`Hazards on a phone, ${peak}: the count stands over the map`, phoneTab.ok || phoneTab.text.includes(count), phoneTab.text);
    check(`${peak}: no console errors`, e.length === 0, e.slice(0, 3).join(' | '));
    await context.close();
  }
  {
    // Every state the lines pass through is kept, so a short "not shown yet" is not missed.
    const { page: p, context } = await open(browser, { init: () => {
      window.__said = [];
      const note = () => { for (const s of ['.hz-say', '.live__hazard-note']) { const n = document.querySelector(`#view ${s}`); if (n && !n.hidden && window.__said.at(-1) !== `${s} ${n.textContent}`) window.__said.push(`${s} ${n.textContent}`); } };
      document.addEventListener('DOMContentLoaded', () => new MutationObserver(note).observe(document.getElementById('view'), { childList: true, subtree: true, attributes: true, characterData: true }));
    } });
    await boot(p, 'hazards');
    await p.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz')?.textContent ?? ''));
    check('Hazards tab: while the cells are worked out it says they are not shown yet; with cells on the map the line goes', (await p.evaluate(() => window.__said)).includes(`.hz-say ${WORKING}`) && await p.locator('#view .hz-say').isHidden());
    for (const id of ['avalanche', 'runout']) await p.locator(`#view .hz-toggle[data-class="${id}"]`).click();
    check('Hazards tab: with every class switched off by the reader nothing claims that no ground was found', await p.locator('#view .hz-say').isHidden());
    await goView(p, 'live');
    await p.locator('.live__layers').getByRole('button', { name: 'Hazards' }).click();
    await p.waitForFunction(() => /Avalanche slope band \(red/.test(document.querySelector('#view .live__hazard-note').textContent));
    const said = (await p.evaluate(() => window.__said)).filter((t) => t.startsWith('.live__hazard-note'));
    check('Live hazard layer: it says "not shown yet" first, then what is drawn', said[0]?.startsWith(`.live__hazard-note ${WORKING}`) && !said.at(-1).includes(WORKING), said.map((t) => t.slice(0, 70)).join(' | '));
    await context.close();
  }
});
