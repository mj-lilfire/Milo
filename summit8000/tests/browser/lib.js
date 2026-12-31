// Shared helpers for the browser scripts. Each script is a plain node program: it takes BASE
// (the served repo root) and SHOTS from the environment and exits non-zero on any failed check.
// The package is an ES module package; playwright is resolved the way require() finds it.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const BASE = (process.env.BASE || 'http://127.0.0.1:8747/').replace(/\/?$/, '/');
const APP = `${BASE}summit8000/index.html`;
const SHOTS = process.env.SHOTS || path.join(os.tmpdir(), 'summit8000-shots');
fs.mkdirSync(SHOTS, { recursive: true });

// The four views on the sample scenario, and the two whole-page views that came later.
const VIEWS = ['live', 'hazards', 'weather', 'view3d'];
const PAGE_VIEWS = ['plan', 'replay'];
const ALL_VIEWS = [...VIEWS, ...PAGE_VIEWS];

let failed = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ' \u2014 ' + detail : ''}`);
  if (!cond) { failed++; process.exitCode = 1; }
  return Boolean(cond);
}

/**
 * Opens a page that records every console error and uncaught page error.
 * allow: regexes for errors a script provokes on purpose (for example an aborted request).
 */
async function open(browser, { width = 1280, height = 860, allow = [], init = null, reducedMotion = null } = {}) {
  const context = await browser.newContext({
    viewport: { width, height }, deviceScaleFactor: 1, acceptDownloads: true,
    ...(reducedMotion ? { reducedMotion } : {}),
  });
  const page = await context.newPage();
  const errors = [];
  const allowed = (t) => allow.some((re) => re.test(t));
  page.on('console', (m) => { if (m.type() === 'error' && !allowed(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => { if (!allowed(e.message)) errors.push(`pageerror: ${e.message}`); });
  if (init) await page.addInitScript(init);
  return { page, context, errors };
}

/** Loads the app on a view and waits until that view is mounted. */
async function boot(page, view = 'live') {
  await page.goto(`${APP}#/${view}`);
  await page.evaluate(() => window.__summit.ready);
  await mounted(page, view);
}

async function mounted(page, view) {
  await page.waitForFunction((id) => {
    const v = document.getElementById('view');
    return v.dataset.view === id && v.firstElementChild && !v.querySelector('#loading');
  }, view);
}

async function goView(page, view) {
  await page.evaluate((id) => { location.hash = `#/${id}`; }, view);
  await mounted(page, view);
}

/**
 * Brings a list of the top bar into view. On a phone it is behind the peak capsule. After a change of the window's size
 * the layout follows a moment later, so the capsule seen now may be gone when it is pressed: then it is looked at again.
 */
async function showList(page, id) {
  for (let i = 0; i < 20 && !await page.locator(id).isVisible(); i++) {
    await page.click('#where-btn', { timeout: 1000 }).catch(() => {});
    await page.waitForTimeout(100);
  }
}

/** Picks a route through the top-bar selectors, as a user would. */
async function selectRoute(page, peakId, routeId) {
  const view = await page.evaluate(() => document.getElementById('view').dataset.view);
  await showList(page, '#peak-select');
  if (await page.locator('#peak-select').inputValue() !== peakId) await page.selectOption('#peak-select', peakId);
  await page.waitForFunction((id) => window.__summit.store.get().peak?.id === id, peakId);
  if (await page.evaluate(() => window.__summit.store.get().route.id) !== routeId) await showList(page, '#route-select');
  if (await page.evaluate(() => window.__summit.store.get().route.id) !== routeId) await page.selectOption('#route-select', routeId);
  await page.waitForFunction((id) => window.__summit.store.get().route?.id === id, routeId);
  await mounted(page, view);
  if (await page.locator('#selector.is-open').count()) await page.keyboard.press('Escape');
}

/**
 * All the words under a selector, folded ones included, with a space between text nodes. The
 * glass panels keep long explanations behind a tap; what they say is still checked.
 */
const words = (target, selector = '#view') => target.evaluate((sel) => {
  const root = document.querySelector(sel);
  if (!root) return '';
  const out = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!/^(SCRIPT|STYLE)$/.test(n.parentElement.tagName)) out.push(n.nodeValue);
  return out.join(' ').replace(/\s+/g, ' ').replace(/ ([.,;)])/g, '$1').replace(/\( /g, '(').trim();
}, selector);

/** Opens one member's row on the Live view (rows show a summary until chosen) and returns what it shows. */
async function memberRow(page, id) {
  await page.evaluate((mid) => window.__summit.store.set({ selectedMemberId: mid }), id);
  await page.waitForFunction((mid) => document.querySelector(`.live-member__head[data-member-id="${mid}"]`)?.getAttribute('aria-pressed') === 'true', id);
  return page.evaluate((mid) => document.querySelector(`.live-member__head[data-member-id="${mid}"]`).closest('li').innerText.replace(/\s+/g, ' '), id);
}

/** Shows one tab of the Live view's right-hand panel: turn, forecast, pro or log. */
const liveTab = (page, id) => page.click(`.live__side [data-seg="${id}"]`);

/** Opens the Live view's wind strip to its chart, clock slider and limit, if it is closed. It stays open on this page. */
async function openWind(page) {
  const t = page.locator('.live__bandtoggle');
  if (await t.isVisible() && await t.getAttribute('aria-expanded') === 'false') await t.click();
  await page.waitForTimeout(150);
}

/** Opens the Hazards section table, on one of its tabs: table, limits or waypoints. */
async function hazardTable(page, tab = 'table') {
  if (await page.locator('.hz-open').isVisible()) await page.click('.hz-open');
  await page.click(`.hz-full [data-seg="${tab}"]`);
}

/** Lets the terrain view finish its on-demand renders. */
const settle = (page, ms = 700) => page.waitForTimeout(ms);

/**
 * Waits until the camera has come to rest: its pose and the page's readouts unchanged over at
 * least `frames` drawn frames and `ms` milliseconds. Frames are counted because a busy machine can
 * pass any fixed time without drawing one. Returns false if it is still moving after `limit` ms.
 */
const cameraStill = (page, { ms = 500, frames = 12, limit = 30000 } = {}) => page.evaluate((o) => new Promise((resolve) => {
  const read = () => {
    const cam = document.querySelector('#view .tv')?.terrainView?.getCamera?.() ?? null;
    return JSON.stringify([cam, [...document.querySelectorAll('#view .v3d-ro:not([data-readout="cursor"])')].map((n) => n.textContent)]);
  };
  const start = performance.now();
  let last = read(), since = start, same = 0;
  const tick = () => {
    const now = performance.now(), next = read();
    if (next !== last) { last = next; since = now; same = 0; } else same++;
    if (same >= o.frames && now - since >= o.ms) resolve(true);
    else if (now - start > o.limit) resolve(false);
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}), { ms, frames, limit });

/**
 * Pixels of the terrain canvas alone. Everything else on the page is hidden for the capture,
 * so labels and panels drawn over the canvas do not count. Returns the per-channel variance,
 * mean brightness and a coarse grid of colours for comparing two captures.
 */
async function canvasPixels(page, selector = 'canvas.tv__canvas') {
  const box = await page.locator(selector).first().boundingBox();
  if (!box || box.width < 2 || box.height < 2) return null;
  const style = await page.addStyleTag({ content: `body *{visibility:hidden !important} ${selector}{visibility:visible !important}` });
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const vp = page.viewportSize();
  const clip = {
    x: Math.max(0, box.x), y: Math.max(0, box.y),
    width: Math.min(box.width, vp.width - Math.max(0, box.x)), height: Math.min(box.height, vp.height - Math.max(0, box.y)),
  };
  const png = await page.screenshot({ clip });
  await style.evaluate((n) => n.remove());
  return page.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0, sum = 0, sumSq = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
      sum += l; sumSq += l * l; n++;
    }
    const GW = 48, GH = 32, grid = [];
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const x = Math.floor((gx + 0.5) * c.width / GW), y = Math.floor((gy + 0.5) * c.height / GH), k = (y * c.width + x) * 4;
        grid.push(d[k], d[k + 1], d[k + 2]);
      }
    }
    const mean = sum / n;
    return { width: c.width, height: c.height, mean, variance: sumSq / n - mean * mean, grid };
  }, png.toString('base64'));
}

/** Share of grid cells whose colour differs by more than tol between two captures. */
function gridDiff(a, b, tol = 12) {
  if (!a || !b || a.grid.length !== b.grid.length) return 1;
  let diff = 0;
  for (let i = 0; i < a.grid.length; i += 3) {
    if (Math.abs(a.grid[i] - b.grid[i]) + Math.abs(a.grid[i + 1] - b.grid[i + 1]) + Math.abs(a.grid[i + 2] - b.grid[i + 2]) > tol) diff++;
  }
  return diff / (a.grid.length / 3);
}

/**
 * Text nodes that are a value written out by mistake: a node that is only "null", "false" or
 * "true", or any text with "undefined", "NaN" or "[object ...]" in it. Works on a page or a
 * frame; hidden nodes count too, since the same node shows in another layout.
 */
const strayValues = (target) => target.evaluate(() => {
  const out = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const tag = n.parentElement?.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') continue;
    const t = n.nodeValue.trim();
    if (/^(null|false|true)$/.test(t) || /\bundefined\b|\bNaN\b|\[object /.test(t)) {
      out.push(`"${t.slice(0, 40)}" in ${tag.toLowerCase()}.${String(n.parentElement.className?.baseVal ?? n.parentElement.className).split(' ')[0]}`);
    }
  }
  return out;
});

const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name) });

async function run(name, fn) {
  const browser = await chromium.launch();
  try {
    await fn(browser);
  } catch (err) {
    check(`${name} ran to the end`, false, String(err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err));
  } finally {
    await browser.close();
  }
  console.log(failed ? `\n${name}: ${failed} check(s) failed` : `\n${name}: all checks passed`);
}

export { BASE, APP, SHOTS, VIEWS, PAGE_VIEWS, ALL_VIEWS, check, open, boot, mounted, goView, selectRoute, settle, cameraStill, canvasPixels, gridDiff, strayValues, words, memberRow, liveTab, openWind, hazardTable, shot, run };
