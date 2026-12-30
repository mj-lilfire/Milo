// The glass shell on Live and Hazards, desktop and phone: text contrast measured from the drawn
// pixels, how much of the map the panels cover, control size, no sideways scroll, the reader's
// panel setting and its saving, the bottom sheet, and no green for hazards, windows or camps.
//
// Contrast: the page is drawn with its text made transparent, and every pixel behind every text
// box is compared with that text's colour. The worst pixel counts. It is done over the terrain
// as drawn, over a pure white scene and over a near-black one, with the blur on, with the blur
// off, and with the tinted and solid settings. GLASS_JSON=<file> writes the figures.
import fs from 'node:fs';
import { APP, check, open, boot, goView, selectRoute, settle, openWind, shot, run } from './lib.js';

const FLOOR = 4.5;
const report = { contrast: {}, coverage: {}, blurred: {} };

// ---------- what is on screen ----------

/** Every visible text box: { x, y, w, h, color [r,g,b,a], text, halo }. Clipped to what scrolls. */
const textBoxes = (page) => page.evaluate(() => {
  const out = [];
  const vw = innerWidth, vh = innerHeight;
  const parse = (c) => { const m = (c.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue;
    if (!n.nodeValue.trim() || el.closest('script, style, noscript, option, title, .sr, .skip-link')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (cs.clipPath.startsWith('inset(50')) continue; // for screen readers only
    let clip = { l: 0, t: 0, r: vw, b: vh }, opacity = 1;
    for (let p = el; p; p = p.parentElement) {
      const ps = getComputedStyle(p);
      opacity *= Number(ps.opacity);
      if (p !== el && /auto|scroll|hidden/.test(ps.overflowX + ps.overflowY)) {
        const r = p.getBoundingClientRect();
        clip = { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) };
      }
    }
    const range = document.createRange();
    range.selectNodeContents(n);
    const svgText = el.closest('svg') !== null;
    for (const r of range.getClientRects()) {
      const x = Math.max(r.left, clip.l), y = Math.max(r.top, clip.t), w = Math.min(r.right, clip.r) - x, h = Math.min(r.bottom, clip.b) - y;
      if (w < 3 || h < 5) continue;
      // Under something else (a panel over a map label): not read, so not measured.
      // Partly under a panel counts as under it. Partly under a marker of the map does not: that is a fault to find.
      // The bare shell between two wells hides a map label as much as a well does.
      const mine = (t) => Boolean(t) && !(t.closest('.glass') && !t.closest('.glass').contains(el)) && (t === el || el.contains(t) || t.contains(el) || t.parentElement?.contains(el));
      const probe = [[0.5, 0.5], [0.04, 0.15], [0.96, 0.15], [0.04, 0.85], [0.96, 0.85]].map(([fx, fy]) => document.elementFromPoint(x + w * fx, y + h * fy));
      if (!mine(probe[0]) || probe.some((t) => !mine(t) && !t?.closest('.tv__labels'))) continue;
      const c = parse(svgText ? cs.fill : cs.color);
      c[3] *= opacity;
      out.push({ x, y, w, h, color: c, text: n.nodeValue.trim().slice(0, 40), halo: svgText && parseFloat(cs.strokeWidth) > 2 && cs.stroke !== 'none', where: String(el.className?.baseVal ?? el.className).split(' ')[0] || el.tagName.toLowerCase() });
    }
  }
  return out;
});

const HIDE_TEXT = `*, *::before, *::after, *::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; transition: none !important }
svg text { fill: transparent !important } .icon, .tv__needle::before { visibility: hidden !important }`;
const SCENES = {
  terrain: '',
  'white scene': '.tv, .tv--fallback { background: #fff !important } .tv__canvas { visibility: hidden !important } .tv-mk__stem { visibility: hidden !important }',
  'black scene': '.tv { background: #05070a !important } .tv__canvas { visibility: hidden !important }',
};
const NO_BLUR = '.glass { -webkit-backdrop-filter: none !important; backdrop-filter: none !important }';

/** Worst contrast over every text box for one scene. Chart text is measured on its own dark halo. */
async function worstContrast(page, boxes, css) {
  const style = await page.addStyleTag({ content: `${HIDE_TEXT}\n${css}` });
  await settle(page, 250);
  const plain = await page.screenshot();
  const mask = await page.addStyleTag({ content: 'svg text { stroke: #f0f !important }' });
  await settle(page, 80);
  const halo = boxes.some((b) => b.halo) ? await page.screenshot() : null;
  await mask.evaluate((n) => n.remove());
  await style.evaluate((n) => n.remove());
  return page.evaluate(async ({ a, m, boxes }) => {
    const read = async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
      return g.getImageData(0, 0, c.width, c.height);
    };
    const img = await read(a), hal = m ? await read(m) : null;
    const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    const lum = (r, g, b) => 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    const all = boxes.map((b) => {
      let worst = 99;
      const x1 = Math.min(img.width - 1, Math.ceil(b.x + b.w)), y1 = Math.min(img.height - 1, Math.ceil(b.y + b.h));
      for (let y = Math.max(0, Math.floor(b.y)); y < y1; y++) for (let x = Math.max(0, Math.floor(b.x)); x < x1; x++) {
        const k = (y * img.width + x) * 4;
        if (b.halo && !(hal.data[k] > 200 && hal.data[k + 1] < 60 && hal.data[k + 2] > 200)) continue;
        const [R, G, B] = [img.data[k], img.data[k + 1], img.data[k + 2]], al = b.color[3];
        const l1 = lum(b.color[0] * al + R * (1 - al), b.color[1] * al + G * (1 - al), b.color[2] * al + B * (1 - al)), l2 = lum(R, G, B);
        worst = Math.min(worst, (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
      }
      return { ratio: worst, text: b.text, where: b.where };
    }).filter((r) => r.ratio < 99).sort((p, q) => p.ratio - q.ratio);
    return { n: all.length, min: all[0]?.ratio ?? 0, low: all.slice(0, 4) };
  }, { a: plain.toString('base64'), m: halo?.toString('base64') ?? null, boxes });
}

/** Share of the window covered: by glass shells alone, and by everything of ours but the map's own labels. */
const coverage = (page) => page.evaluate(() => {
  const step = 4, W = Math.ceil(innerWidth / step), H = Math.ceil(innerHeight / step);
  const share = (els) => {
    const g = new Uint8Array(W * H);
    for (const e of els) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      for (let y = Math.max(0, Math.floor(r.top / step)); y < Math.min(H, r.bottom / step); y++) for (let x = Math.max(0, Math.floor(r.left / step)); x < Math.min(W, r.right / step); x++) g[y * W + x] = 1;
    }
    return g.reduce((a, b) => a + b, 0) / g.length;
  };
  const q = (s) => [...document.querySelectorAll(s)].filter((e) => !(e.closest('details:not([open])') && !e.closest('summary')));
  return { panels: share(q('.glass')), floating: share(q('.glass').filter((e) => !e.closest('.topbar'))), all: share(q('.glass, .glass-chip, .glass-plate, .tv__hud, .tv__wind')) };
});

const material = (page) => page.evaluate(() => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const glass = [...document.querySelectorAll('.glass')].filter(seen);
  const bare = [];
  for (const g of glass) {
    const w = document.createTreeWalker(g, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const e = n.parentElement;
      if (n.nodeValue.trim() && seen(e) && !e.closest('.glass-well, .glass-well-thin, .glass-well-thick, .glass-plate, .glass-chip, .topbar__more')) bare.push(n.nodeValue.trim().slice(0, 30));
    }
  }
  return {
    blurred: [...document.querySelectorAll('body *')].filter((e) => seen(e) && (getComputedStyle(e).backdropFilter ?? 'none') !== 'none').length,
    nested: glass.filter((g) => g.parentElement.closest('.glass')).length, bare,
  };
});

const smallControls = (page) => page.evaluate(() => [...document.querySelectorAll('button, select, a[href], summary, input:not([type=file]), textarea')].filter((e) => {
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && !e.classList.contains('skip-link') && !(e.closest('details:not([open])') && e.tagName !== 'SUMMARY') && (r.height < 43.5 || r.width < 43.5);
}).map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} ${Math.round(r.width)}x${Math.round(r.height)}`; }));

const sideways = (page) => page.evaluate(() => {
  const wide = [...document.querySelectorAll('#view *, .topbar *')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (!r.width || r.right <= innerWidth + 1) return false;
    for (let p = e.parentElement; p && p.id !== 'view'; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowX) && !p.classList.contains('immersive')) return false;
    return true;
  }).map((e) => String(e.className?.baseVal ?? e.className).split(' ')[0]);
  return { over: document.documentElement.scrollWidth - innerWidth, wide: [...new Set(wide)].slice(0, 5) };
});

/** Text cut off by its own box, or by a panel edge sideways. An ellipsis is a choice and not counted. */
const cutText = (page) => page.evaluate(() => [...document.querySelectorAll('.immersive *, .topbar *')].filter((e) => {
  const cs = getComputedStyle(e), r = e.getBoundingClientRect();
  if (!r.width || cs.textOverflow === 'ellipsis' || cs.clipPath.startsWith('inset(50') || e.closest('svg, .sr, .tv__labels, .strip__panel') || !/hidden|clip/.test(cs.overflowX)) return false;
  return e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('immersive');
}).map((e) => String(e.className).split(' ')[0]));

/** Anything painted green among hazards, windows, camps, people and labels. */
const greens = (page) => page.evaluate(() => {
  const out = new Set();
  const isGreen = (c) => {
    for (const m of String(c).matchAll(/rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)/g)) {
      const [r, g, b, a] = [m[1], m[2], m[3], m[4] ?? 1].map(Number);
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      if (a > 0.03 && g === max && max - min > 24 && g - r > 24 && g - b > 12) return true;
    }
    return false;
  };
  for (const e of document.querySelectorAll('#view *, .topbar *')) {
    for (const pseudo of [null, '::before', '::after']) {
      const cs = getComputedStyle(e, pseudo);
      for (const p of ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'fill', 'stroke', 'outlineColor']) if (isGreen(cs[p])) out.add(`${String(e.className?.baseVal ?? e.className).split(' ')[0]} ${p} ${cs[p].slice(0, 60)}`);
    }
  }
  return [...out];
});

/** Waypoint labels: whole inside the window and not under a panel, a note or a button. */
const labelsHidden = (page) => page.evaluate(() => [...document.querySelectorAll('.tv-wp')].flatMap((e) => {
  const name = e.querySelector('.tv-wp__name').textContent, dot = e.querySelector('.tv-wp__dot').getBoundingClientRect();
  if (e.hidden || !dot.width) return [`${name}: not on screen`];
  const x = dot.left + dot.width / 2, y = dot.top + dot.height / 2, top = document.elementFromPoint(x, y);
  if (!top || !top.closest('.tv') || top.closest('.tv__hud, .tv__wind')) return [`${name}: under ${top ? top.className || top.tagName : 'nothing'}`];
  const t = e.querySelector('.tv-wp__text').getBoundingClientRect();
  return t.width && (t.left < -1 || t.right > innerWidth + 1) ? [`${name}: label cut`] : [];
}));

const setReader = (page, value) => page.evaluate((v) => document.querySelector(`[data-reader="${v}"]`).click(), value);

async function contrastSweep(page, name) {
  const boxes = await textBoxes(page);
  const figures = {};
  const runs = [
    ['clear, terrain', 'clear', SCENES.terrain], ['clear without blur, terrain', 'clear', `${SCENES.terrain}${NO_BLUR}`],
    ['clear, white scene', 'clear', SCENES['white scene']], ['clear without blur, white scene', 'clear', `${SCENES['white scene']}${NO_BLUR}`],
    ['clear, black scene', 'clear', SCENES['black scene']],
    ['tinted, white scene', 'tinted', SCENES['white scene']], ['solid, terrain', 'solid', SCENES.terrain],
  ];
  let low = null;
  for (const [label, reader, css] of runs) {
    await setReader(page, reader);
    const r = await worstContrast(page, boxes, css);
    figures[label] = Number(r.min.toFixed(2));
    if (!low || r.min < low.min) low = { ...r, label };
  }
  await setReader(page, 'clear');
  report.contrast[name] = { boxes: low.n, ...figures };
  check(`${name}: every text is at least ${FLOOR}:1 on the pixels behind it, in ${runs.length} scenes and settings`, low.n > 15 && low.min >= FLOOR,
    `worst ${low.min.toFixed(2)} (${low.label}: ${low.low.map((l) => `"${l.text}" ${l.where} ${l.ratio.toFixed(2)}`).join('; ')}); ${low.n} boxes`);
}

async function layoutChecks(page, name, { panels = null } = {}) {
  const cov = await coverage(page);
  report.coverage[name] = { panelsWithoutBars: Number((cov.floating * 100).toFixed(1)), panelsAndBars: Number((cov.panels * 100).toFixed(1)), everything: Number((cov.all * 100).toFixed(1)) };
  if (name.startsWith('Live desktop')) check(`${name}: at least 60 % of the window is clear of everything of ours but the map's own labels`, cov.all <= 0.4, `${(100 - cov.all * 100).toFixed(1)} % clear`);
  if (panels !== null) check(`${name}: the panels leave the map in view (panels at most ${Math.round(panels * 100)} %, with the bars ${Math.round(panels * 100) + 5} %)`, cov.floating <= panels && cov.panels <= panels + 0.05, `panels ${(cov.floating * 100).toFixed(1)} %, with the bars ${(cov.panels * 100).toFixed(1)} %, with buttons, chips and strip ${(cov.all * 100).toFixed(1)} %`);
  const mat = await material(page);
  report.blurred[name] = mat.blurred;
  check(`${name}: at most six blurred surfaces, no glass inside glass, no words on the bare shell`, mat.blurred <= 6 && mat.nested === 0 && mat.bare.length === 0, JSON.stringify(mat));
  const small = await smallControls(page);
  check(`${name}: every control is at least 44 px`, small.length === 0, small.slice(0, 5).join('; '));
  const o = await sideways(page);
  check(`${name}: no sideways scroll`, o.over <= 1 && o.wide.length === 0, JSON.stringify(o));
  const cut = await cutText(page);
  check(`${name}: no text is cut at the side of its box`, cut.length === 0, cut.slice(0, 5).join(', '));
  const green = await greens(page);
  check(`${name}: nothing is green`, green.length === 0, green.slice(0, 4).join(' | '));
}

const hazardsReady = (page) => page.waitForFunction(() => /\d of [\d,]+ sampled cells/.test(document.querySelector('#view .hz')?.textContent ?? ''), null, { timeout: 60000 });
const always = (page) => page.evaluate(() => {
  const vis = (s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight && Boolean(t && (e.contains(t) || t.contains(e))); };
  return { sample: vis('#sample-chip'), conditions: vis('.hz-conditions__none') && vis('.hz-conditions .ptitle'), none: document.querySelector('.hz-conditions__none')?.textContent };
});

run('glass shell', async (browser) => {
  // ================= desktop =================
  {
    const { page, errors } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'live');
    check('the page starts with clear glass and one source of tokens is loaded', await page.evaluate(() => document.documentElement.dataset.glass === 'full' && getComputedStyle(document.documentElement).getPropertyValue('--shell-a').trim() === '0.28'));
    const tints = async (reader) => { await setReader(page, reader); return page.evaluate(() => ['thin', '', 'thick'].map((k) => Number(getComputedStyle(document.documentElement).getPropertyValue(`--well${k ? `-${k}` : ''}-a`)))); };
    const wells = { solid: await tints('solid'), tinted: await tints('tinted'), clear: await tints('clear') };
    check('Clear has lighter wells than Tinted and Solid, whose tints are as approved, and thick wells stay the darkest', [wells.solid, wells.tinted].every((w) => w.join() === '0.542,0.667,0.806') && wells.clear.every((a, i) => a < wells.tinted[i]) && wells.clear[0] < wells.clear[1] && wells.clear[1] < wells.clear[2], JSON.stringify(wells));
    for (const [peak, route] of [['everest', 'everest-south-col'], ['k2', 'k2-abruzzi']]) {
      await selectRoute(page, peak, route);
      await goView(page, 'live');
      await settle(page, 1500);
      await layoutChecks(page, `Live desktop, ${peak}`, { panels: 1 / 3 });
      const hid = await labelsHidden(page);
      check(`Live desktop, ${peak}: no waypoint is under a panel`, hid.length === 0, hid.join('; '));
      check(`Live desktop, ${peak}: Sample data is in view`, (await always(page)).sample);
      await contrastSweep(page, `Live desktop, ${peak}`);
    }
    await shot(page, '14-live-k2.png');
    // Every tab, and a member opened with how it is worked out.
    await openWind(page);
    await page.click('[data-member-id="climber-b"]');
    await page.click('[data-member-how]');
    for (const seg of ['forecast', 'pro', 'log', 'turn']) {
      await page.click(`[data-seg="${seg}"]`);
      if (seg === 'turn') await page.locator('.live__side').getByRole('button', { name: 'How this is worked out' }).first().click();
      await settle(page, 300);
      await contrastSweep(page, `Live desktop, member open, ${seg} tab`);
    }
    const dup = await page.evaluate(() => document.querySelectorAll('.glass-button-primary:not([hidden])').length && [...document.querySelectorAll('.glass-button-primary')].filter((b) => b.getClientRects().length).length);
    check('Live: one primary button is on screen', dup === 1, String(dup));

    await goView(page, 'hazards');
    await hazardsReady(page);
    await settle(page, 900);
    await layoutChecks(page, 'Hazards desktop, table closed', { panels: 0.35 });
    let a = await always(page);
    check('Hazards desktop: "Conditions" is in view and says plainly that none are loaded', a.conditions && a.none === 'No dated conditions are loaded.' && a.sample, JSON.stringify(a));
    await contrastSweep(page, 'Hazards desktop, table closed');
    await page.click('.hz-open');
    await page.click('.hz-table tr[data-section] >> nth=4');
    await settle(page, 1200);
    await layoutChecks(page, 'Hazards desktop, table open');
    a = await always(page);
    check('Hazards desktop, table open: "Conditions" is still in view', a.conditions, JSON.stringify(a));
    await contrastSweep(page, 'Hazards desktop, table open');
    const words = await page.evaluate(() => document.querySelector('.hz').textContent);
    check('Hazards: what has no terrain figures is hatched and named "no data"', /no data/.test(words) && await page.locator('.hz-table .nodata').count() > 0 && await page.evaluate(() => /repeating-linear-gradient/.test(getComputedStyle(document.querySelector('.hz-table .nodata')).backgroundImage)));
    await page.click('.hz-close');
    check('Hazards: the table closes again and focus returns to its button', await page.locator('.hz-full').isHidden() && await page.evaluate(() => document.activeElement.classList.contains('hz-open')));
    await page.click('.hz-toggle[data-class="fall"]');
    await page.click('.hz-toggle[data-class="lee"]');
    await page.click('.tv-wp[data-wp="c4"]');
    await settle(page, 600);
    await layoutChecks(page, 'Hazards desktop, all classes and a point open');
    await contrastSweep(page, 'Hazards desktop, all classes and a point open');

    // ================= Weather and the 3D view =================
    for (const [view, name, tabs] of [['weather', 'Weather', ['windows', 'route', 'pressure', 'notes']], ['view3d', '3D view', ['light', 'weather', 'sight', 'notes']]]) {
      await goView(page, view);
      await settle(page, 1200);
      for (const tab of tabs) {
        await page.click(`#view [data-seg="${tab}"]`);
        if (tab === 'notes') await page.evaluate(() => { for (const d of document.querySelectorAll('#view .fl-pane details')) d.open = true; });
        await settle(page, 300);
        // Weather is all charts and stands over a dimmed scene; the 3D view leaves the picture clear.
        await layoutChecks(page, `${name} desktop, ${tab} tab`, { panels: view === 'weather' ? null : 0.36 });
        await contrastSweep(page, `${name} desktop, ${tab} tab`);
      }
      check(`${name} desktop: Sample data is in view`, (await always(page)).sample);
      if (view === 'view3d') { const hid = await labelsHidden(page); check('3D view desktop: no waypoint is under a panel', hid.length === 0, hid.join('; ')); }
      await shot(page, `14-${view}.png`);
    }
    await goView(page, 'hazards');
    await hazardsReady(page);
    await settle(page, 600);

    // ---- the strip ----
    await page.locator('.strip summary').click();
    const strip = await page.locator('.strip__panel').innerText();
    check('the credit strip opens to the caption in full, both credits and the page credits', /True vertical scale/.test(strip) && /Citation: Shean/.test(strip) && /Copernicus/.test(strip) && /Open Database Licence/.test(strip) && /generated from slope/.test(strip));
    await contrastSweep(page, 'Hazards desktop, sources open');
    check('no console errors or page errors (desktop)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= the reader's setting =================
  {
    const { page, context, errors } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'live');
    for (const [name, attr] of [['Solid', 'solid'], ['Tinted', 'lite'], ['Clear', 'full']]) {
      if (await page.locator('#reader-pop').isHidden()) await page.click('#reader-btn');
      await page.locator('#reader-pop').getByRole('button', { name }).click();
      check(`panel style ${name} sets data-glass="${attr}"`, await page.evaluate(() => document.documentElement.dataset.glass) === attr);
    }
    await page.locator('#reader-pop').getByRole('button', { name: 'Solid' }).click();
    await page.keyboard.press('Escape');
    check('Escape closes the panel-style menu and returns focus to its button', await page.locator('#reader-pop').isHidden() && await page.evaluate(() => document.activeElement.id) === 'reader-btn');
    const second = await context.newPage();
    await boot(second, 'hazards');
    check('the choice is kept on this device', await second.evaluate(() => document.documentElement.dataset.glass) === 'solid');
    check('solid means no blur at all', (await material(second)).blurred === 0);
    await page.reload();
    await page.evaluate(() => window.__summit.ready);
    check('and survives a reload', await page.evaluate(() => document.documentElement.dataset.glass) === 'solid');
    for (const [q, want] of [['?embed=panel&panel=left', 'solid'], ['?embed=overlay', 'lite']]) {
      await second.goto(`${APP}${q}`);
      await second.evaluate(() => window.__summit.ready);
      check(`${q} starts ${want}, whatever the browser page was set to`, await second.evaluate(() => document.documentElement.dataset.glass) === want);
    }
    check('no console errors or page errors (setting)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await context.close();
  }
  {
    const { page, errors } = await open(browser, { width: 1440, height: 900, init: () => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }); } });
    await boot(page, 'live');
    await page.click('#reader-btn');
    await page.locator('#reader-pop').getByRole('button', { name: 'Tinted' }).click();
    check('with storage blocked the setting still works and says it is not saved', await page.evaluate(() => document.documentElement.dataset.glass) === 'lite' && /does not allow saving/.test(await page.locator('#reader-pop').innerText()));
    check('no console errors or page errors (storage blocked)', errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }
  // ---- the overlay leaves the host's own notes room ----
  {
    const { page } = await open(browser, { width: 1920, height: 1080 });
    for (const view of ['live', 'hazards', 'weather', 'view3d']) {
      await page.goto('about:blank');
      await page.goto(`${APP}?embed=overlay#/${view}`);
      await page.evaluate(() => window.__summit.ready);
      await settle(page, 900);
      const inWay = await page.evaluate(() => [...document.querySelectorAll('.glass, .glass-chip, .glass-plate')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.left < 900 && r.bottom > innerHeight - 144; }).map((e) => e.className));
      check(`overlay ${view} at 1920x1080: nothing of ours stands in the bottom-left 900 x 120 px, 24 px from the edge, where the host writes its notes`, inWay.length === 0, inWay.join(' | '));
    }
    await page.context().close();
  }

  // ================= phone =================
  for (const [w, h] of [[390, 844], [375, 667], [360, 740]]) {
    const { page, errors } = await open(browser, { width: w, height: h });
    const at = `${w}x${h}`;
    await boot(page, 'live');
    await settle(page, 1200);
    for (const [peak, route] of w === 390 ? [['everest', 'everest-south-col'], ['k2', 'k2-abruzzi']] : [['everest', 'everest-south-col']]) {
      await selectRoute(page, peak, route);
      for (const view of ['live', 'hazards']) {
        await goView(page, view);
        if (view === 'hazards') await hazardsReady(page);
        await settle(page, 900);
        const name = `${view === 'live' ? 'Live' : 'Hazards'} phone ${at}, ${peak}`;
        for (const height of ['low', 'half', 'full']) {
          if (height !== 'low') { await page.getByRole('button', { name: 'Raise the panel' }).click(); await settle(page, 700); }
          check(`${name}: the sheet is at ${height}`, await page.locator('.sheet').getAttribute('data-height') === height);
          await layoutChecks(page, `${name}, sheet ${height}`, { panels: height === 'low' ? (h < 700 ? 0.37 : 1 / 3) : null /* the bars and the two-line head are the same height on a short phone */ });
          if (height !== 'full') {
            const hid = await labelsHidden(page);
            check(`${name}, sheet ${height}: no waypoint, the base camp included, is under the sheet or a note`, hid.length === 0, hid.join('; '));
          }
          const a = await always(page);
          check(`${name}, sheet ${height}: Sample data${view === 'hazards' ? ' and the Conditions heading are' : ' is'} in view`, a.sample && (view === 'live' || a.conditions), JSON.stringify(a));
          if (w === 390 || height === 'half') await contrastSweep(page, `${name}, sheet ${height}`);
        }
        if (w === 390) await shot(page, `14-${view}-phone-${peak}.png`);
      }
    }
    for (const [view, name] of [['weather', 'Weather'], ['view3d', '3D view']]) {
      await goView(page, view);
      await settle(page, 1000);
      check(`${name} phone ${at}: ${view === 'weather' ? 'the charts are the view, so the sheet opens whole' : 'the sheet opens low, over the picture'}`, await page.locator('.sheet').getAttribute('data-height') === (view === 'weather' ? 'full' : 'low'));
      for (const height of ['low', 'half', 'full']) {
        await page.locator('.sheet__grip').focus();
        await page.keyboard.press(height === 'full' ? 'End' : 'Home');
        if (height === 'half') await page.keyboard.press('ArrowUp');
        await settle(page, 500);
        await layoutChecks(page, `${name} phone ${at}, sheet ${height}`, { panels: height === 'low' ? (h < 700 ? 0.41 : 0.38) : null }); // the bars take the same height on a short phone
        check(`${name} phone ${at}, sheet ${height}: Sample data is in view`, (await always(page)).sample);
        if (w === 390) await contrastSweep(page, `${name} phone ${at}, sheet ${height}`);
      }
      // Every tab, scrolled to the end of the sheet.
      for (const tab of await page.evaluate(() => [...document.querySelectorAll('#view [data-seg]')].map((b) => b.dataset.seg))) {
        await page.click(`#view [data-seg="${tab}"]`);
        await page.evaluate(() => { document.querySelector('.sheet__body').scrollTop = 1e6; });
        await settle(page, 900); // the sight-line markers have found their places
        const o = await sideways(page), cut = await cutText(page), small = await smallControls(page);
        check(`${name} phone ${at}, ${tab} tab: nothing sideways, cut or under 44 px`, o.over <= 1 && o.wide.length === 0 && cut.length === 0 && small.length === 0, JSON.stringify({ o, cut, small: small.slice(0, 4) }));
        if (w === 390) await contrastSweep(page, `${name} phone ${at}, ${tab} tab`);
      }
      if (w === 390) await shot(page, `14-${view}-phone.png`);
    }
    // The sheet by keyboard and by drag.
    await goView(page, 'live');
    await settle(page, 500);
    const height = () => page.locator('.sheet').getAttribute('data-height');
    await page.locator('.sheet__grip').focus();
    const seq = [];
    for (const k of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'Home', 'End']) { await page.keyboard.press(k); seq.push(await height()); }
    check(`phone ${at}: the grip works from the keyboard`, seq.join() === 'half,full,half,low,full', seq.join());
    await page.keyboard.press('Home');
    await settle(page, 300);
    const box = await page.locator('.sheet__grip').boundingBox();
    const gx = box.x + box.width / 2, gy = box.y + box.height / 2;
    await page.mouse.move(gx, gy); await page.mouse.down(); await page.mouse.move(gx, gy - 100, { steps: 4 }); await page.mouse.move(gx, h * 0.55, { steps: 6 }); await page.mouse.up();
    await settle(page, 300);
    check(`phone ${at}: dragging the bar up raises the sheet`, await height() !== 'low', await height());
    const names = await page.evaluate(() => [...document.querySelectorAll('#tabs a, #more-btn')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), ok: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; }));
    check(`phone ${at}: the tab bar holds Live, Hazards, Weather, Replay and More, whole`, names.map((n) => n.t).join() === 'Live,Hazards,Weather,Replay,More' && names.every((n) => n.ok), JSON.stringify(names));
    await page.click('#more-btn');
    check(`phone ${at}: More opens the 3D view, Plan and the panel style`, await page.locator('#tabs a[data-view="view3d"]').isVisible() && await page.locator('#tabs a[data-view="plan"]').isVisible() && await page.locator('#reader-btn-phone').isVisible());
    await page.click('#tabs a[data-view="plan"]');
    await page.waitForSelector('#view .plan');
    check(`phone ${at}: a view chosen there opens and the menu closes`, await page.locator('#reader-btn-phone').isHidden());
    check(`no console errors or page errors (phone ${at})`, errors.length === 0, errors.slice(0, 4).join(' | '));
    await page.context().close();
  }

  // ================= system settings =================
  {
    const { page, context } = await open(browser, { width: 390, height: 844, reducedMotion: 'reduce' });
    await boot(page, 'live');
    await page.getByRole('button', { name: 'Raise the panel' }).click();
    check('with reduced motion the sheet does not slide', await page.evaluate(() => document.querySelector('.sheet').getAnimations().length) === 0);
    await page.emulateMedia({ forcedColors: 'active' });
    await settle(page, 300);
    check('in forced colours the shells and wells keep an edge', await page.evaluate(() => [...document.querySelectorAll('.glass, .glass-well-thick')].filter((e) => e.getClientRects().length).every((e) => getComputedStyle(e).borderTopStyle === 'solid')));
    await context.close();
  }

  console.log(`GLASS ${JSON.stringify(report)}`);
  if (process.env.GLASS_JSON) fs.writeFileSync(process.env.GLASS_JSON, JSON.stringify(report, null, 1));
});
