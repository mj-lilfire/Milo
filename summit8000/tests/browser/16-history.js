// The History view: counts against the data, filters, an open route, sources, the link to Live,
// the names switch, phone sizes, control size, keyboard, and text contrast from the drawn pixels.
// FINAL_SHOTS=<folder> writes the five reference pictures at two device pixels per CSS pixel.
import fs from 'node:fs';
import path from 'node:path';
import { APP, check, open, boot, mounted, goView, settle, strayValues, words, shot, run } from './lib.js';

const DATA = new URL('../../data/history/', import.meta.url);
const data = (id, names = true) => JSON.parse(fs.readFileSync(new URL(`${names ? '' : 'unnamed/'}${id}.json`, DATA), 'utf8'));
const ready = (page) => page.waitForSelector('.hist[data-ready]');
const tab = async (page, id) => { await page.click(`.hs-tabs [data-seg="${id}"]`); await settle(page, 120); };
const count = (page, sel) => page.locator(sel).count();
/** What the list of sources prints for one: its quotation, or for a site that is not quoted what the page is used for. */
const said = (d, i) => d.src[i][1] ?? `Used for: ${d.src[i][2]}`;

/** Lowest contrast of the text on screen, against the pixels drawn behind it. */
async function contrast(page) {
  const boxes = await page.evaluate(() => {
    const out = [], walk = document.createTreeWalker(document.querySelector('.hist'), NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const e = n.parentElement;
      if (!n.nodeValue.trim() || e.closest('.sr, option, svg') || e.getBoundingClientRect().width < 2) continue;
      range.selectNodeContents(n);
      const clip = e.closest('.scroll')?.getBoundingClientRect() ?? { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      for (const r of range.getClientRects()) {
        const x = Math.max(r.left, clip.left), y = Math.max(r.top, clip.top), x1 = Math.min(r.right, clip.right), y1 = Math.min(r.bottom, clip.bottom);
        if (x1 - x < 3 || y1 - y < 6) continue;
        const c = getComputedStyle(e).color.match(/[\d.]+/g).map(Number);
        out.push({ x, y, x1, y1, c: c.slice(0, 3), a: c[3] ?? 1, t: n.nodeValue.trim().slice(0, 40) });
      }
    }
    return out;
  });
  const style = await page.addStyleTag({ content: '.hist *, .hist *::placeholder { color: transparent !important; transition: none !important } .hs-cell svg { visibility: hidden }' });
  await settle(page, 200);
  const png = (await page.screenshot()).toString('base64');
  await style.evaluate((n) => n.remove());
  return page.evaluate(async ({ png, boxes }) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }, lum = (r, gg, b) => 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b);
    let low = { ratio: 99 };
    for (const b of boxes) for (let y = Math.floor(b.y); y < Math.min(c.height, b.y1); y += 2) for (let x = Math.floor(b.x); x < Math.min(c.width, b.x1); x += 2) {
      const k = (y * c.width + x) * 4, p = [d[k], d[k + 1], d[k + 2]], l1 = lum(...b.c.map((v, i) => v * b.a + p[i] * (1 - b.a))), l2 = lum(...p), r = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      if (r < low.ratio) low = { ratio: r, text: b.t };
    }
    return { n: boxes.length, ...low };
  }, { png, boxes });
}
async function contrastOk(page, name) {
  const c = await contrast(page);
  check(`${name}: text contrast is 4.5:1 or more on the drawn pixels`, c.n > 5 && c.ratio >= 4.5, `${c.ratio.toFixed(2)} over ${c.n} pieces, lowest "${c.text}"`);
}
const layoutFacts = (page) => page.evaluate(() => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'); };
  const small = [...document.querySelectorAll('.hist button, .hist a, .hist input, .hist select, .hist summary')].filter(seen).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => `${e.className || e.tagName} ${e.textContent.trim().slice(0, 20)}`);
  const wide = [...document.querySelectorAll('.hist .scroll')].filter(seen).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className);
  const blurred = [...document.querySelectorAll('*')].filter(seen).filter((e) => (getComputedStyle(e).backdropFilter || 'none') !== 'none').length;
  const bare = [];
  for (const g of [...document.querySelectorAll('.hist .glass')].filter(seen)) { const w = document.createTreeWalker(g, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue.trim() && seen(n.parentElement) && !n.parentElement.closest('.glass-well, .glass-well-thin, .glass-well-thick')) bare.push(n.nodeValue.trim().slice(0, 30)); }
  const tiny = [...document.querySelectorAll('.hist *')].filter((e) => seen(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
  return { small, wide, blurred, bare, tiny, page: document.documentElement.scrollWidth <= innerWidth };
});
async function layoutOk(page, name) {
  const f = await layoutFacts(page);
  check(`${name}: controls are 44 px, nothing scrolls sideways, at most six blurred surfaces, every word in a well, no text under 12 px`,
    !f.small.length && !f.wide.length && f.page && f.blurred <= 6 && !f.bare.length && !f.tiny, JSON.stringify({ ...f, small: f.small.slice(0, 3), bare: f.bare.slice(0, 3) }));
}

run('history view', async (browser) => {
  const ev = data('everest');
  const { page, errors } = await open(browser, { width: 1440, height: 900 });
  const asked = [];
  page.on('request', (r) => { if (/data\/history/.test(r.url())) asked.push(r.url().replace(/^.*data\//, '')); });
  await boot(page, 'history');
  await ready(page);

  // ---- counts and firsts ----
  check('one history file is fetched, for the peak in the top bar', asked.join() === 'history/everest.json', asked.join());
  check('every route has a row, and the count says so', await count(page, '.hs-row') === ev.routes.length && (await page.locator('.hs-pane:not([hidden]) .hs-count').innerText()).startsWith(`${ev.routes.length} routes: `));
  check('the six firsts are shown', await count(page, '.hs-first') === 6);
  check('a disputed first says so on the item itself', await page.locator('.hs-first', { hasText: 'First solo' }).locator('.glass-label-safety').isVisible());
  check('the top bar does not call it sample data', !await page.locator('#sample-chip').isVisible() && /Published history/.test(await page.locator('#clock').innerText()));
  await layoutOk(page, 'desk, routes');
  await contrastOk(page, 'desk, routes');

  // ---- sources ----
  const first = page.locator('.hs-first').first();
  await first.locator('.hs-srcbtn', { hasText: 'source' }).click();
  const link = first.locator('.hs-src__link').first();
  check('one tap shows the quotation, or what the page is used for, and the link of a first', (await first.locator('.hs-src__quote, .hs-src__used').first().innerText()).includes(said(ev, ev.firsts[0].s[0]).slice(0, 40)) && await link.getAttribute('href') === ev.urls[ev.src[ev.firsts[0].s[0]][0]] && await link.getAttribute('rel') === 'noopener noreferrer');

  // ---- filters ----
  await page.selectOption('#hs-f-status', 'attempted');
  check('the status filter leaves the attempted routes', await count(page, '.hs-row') === ev.routes.filter((r) => r.status === 'attempted').length);
  await page.click('text=Clear filters');
  await page.fill('#hs-q', 'hornbein 1963');
  await page.waitForFunction((n) => document.querySelectorAll('.hs-row').length < n, ev.routes.length);
  const found = await count(page, '.hs-row');
  check('search finds a route by climber and year, and the count follows', found >= 1 && (await page.locator('.hs-pane:not([hidden]) .hs-count').innerText()) === `${found} of ${ev.routes.length} routes`);
  await page.fill('#hs-q', 'zzzz'); await settle(page, 250);
  check('no match is said in words', /No route fits/.test(await page.locator('.hs-list').innerText()));
  await page.fill('#hs-q', ''); await settle(page, 250);

  // ---- a route ----
  await page.locator('[data-route="r4"] button').focus();
  await page.keyboard.press('Enter');
  const detail = await words(page, '.hs-detail');
  const r4 = ev.routes[3];
  check('Enter opens a route: line, first ascent, sources with a quotation or a note, repeats, notable points', [r4.desc.slice(0, 60), r4.fa.people[0][0], said(ev, r4.fa.s[0]).slice(0, 30), 'First winter ascent', 'Repeats', 'Notable points'].every((t) => detail.includes(t)));
  check('a route without a line says so', detail.includes('No mapped line, so it is not drawn on the terrain'));
  check('focus is on the route\u2019s name', await page.evaluate(() => document.activeElement.tagName === 'H2'));
  await layoutOk(page, 'desk, route open');
  await contrastOk(page, 'desk, route open');
  await page.keyboard.press('Escape');
  check('Escape closes it and focus returns to its row', await page.evaluate(() => document.activeElement.closest('[data-route]')?.dataset.route === 'r4') && !await page.locator('.hs-detail').isVisible());
  let whole = 0;
  for (const r of ev.routes) {
    await page.click(`[data-route="${r.id}"] button`);
    const t = await words(page, '.hs-detail');
    if (t.includes(r.name.replace(/\s+/g, ' ')) && /No mapped line/.test(t) !== Boolean(r.live && r.normal) && await count(page, '.hs-detail .hs-srcbtn') >= 1) whole++;
  }
  check('every Everest route opens, with sources, and only the tool\u2019s own routes offer Live', whole === ev.routes.length, `${whole}`);

  // ---- the other tabs ----
  await tab(page, 'seasons');
  const cells = await page.locator('.hs-chart tfoot td').allInnerTexts();
  check('the season picture adds up to the dated first ascents', cells.reduce((n, t) => n + Number(t), 0) === ev.routes.filter((r) => /^\d{4}-\d\d/.test(r.fa?.date ?? '')).length, cells.join(' '));
  await contrastOk(page, 'desk, seasons'); await layoutOk(page, 'desk, seasons');
  await tab(page, 'timeline');
  check('every notable item is in the timeline', await count(page, '.hs-item') === ev.timeline.length);
  await page.click('[data-kind="accident"]');
  check('the kind filter leaves its kind, with the count', await count(page, '.hs-item') === ev.timeline.filter((t) => t.kind === 'accident').length && await page.locator('[data-kind="accident"]').getAttribute('aria-pressed') === 'true');
  await contrastOk(page, 'desk, timeline'); await layoutOk(page, 'desk, timeline');
  await tab(page, 'disputes');
  check('every dispute with every version', await count(page, '.hs-dispute') === ev.disputes.length && await count(page, '.hs-versions > li') === ev.disputes.reduce((n, d) => n + d.versions.length, 0));
  check('the tool says that it does not choose', /does not choose/.test(await words(page, '.hs-pane:not([hidden])')));
  await contrastOk(page, 'desk, disputes'); await layoutOk(page, 'desk, disputes');
  await tab(page, 'gaps');
  check('what could not be found is listed', await page.locator('.hs-pane:not([hidden]) .hs-gaps > li').count() === ev.gaps.length);
  check('amber is on "disputed" and the one primary action only', await page.evaluate(() => [...document.querySelectorAll('.hist *')].every((e) => !/255, 162, 58/.test(getComputedStyle(e).color + getComputedStyle(e).backgroundColor) || e.matches('.glass-label-safety, .glass-button-primary'))));

  // ---- Live ----
  await tab(page, 'routes');
  await page.click('[data-route="r2"] button');
  await page.click('.hs-detail [data-live]');
  await mounted(page, 'live');
  await page.waitForFunction(() => window.__summit.store.get().route.id === 'everest-north-col');
  check('the north side normal route opens Live on that route', true);
  await mounted(page, 'live');

  // ---- names ----
  await goView(page, 'history'); await ready(page);
  await page.click('#hs-names'); await ready(page);
  const bare = data('everest', false);
  check('with names off the other file is fetched and focus stays on the switch', asked.at(-1) === 'history/unnamed/everest.json' && await page.evaluate(() => document.activeElement.id === 'hs-names' && document.activeElement.getAttribute('aria-checked') === 'false'));
  const names = [...new Set([...ev.routes.flatMap((r) => r.fa?.people ?? []), ...ev.timeline.flatMap((t) => t.people ?? [])].map((p) => p[0].split(' ').pop()).filter((w) => w.length > 4 && !/^(Hornbein|Norton|Hillary|Sherpa)$/.test(w)))];
  let seen = [];
  const word = names.map((n) => [n, new RegExp(`(?<!\\p{L})${n.replace(/[^\p{L}\p{M}'\u2019-]/gu, '')}(?!\\p{L})`, 'u')]), inPage = (html) => word.filter(([, re]) => re.test(html)).map(([n]) => n);
  for (const id of ['routes', 'seasons', 'timeline', 'disputes', 'gaps']) {
    await tab(page, id);
    if (id === 'routes') for (const b of await page.locator('.hs-row button').all()) { await b.click(); const html = await page.locator('.hist').innerHTML(); seen.push(...inPage(html)); }
    await page.evaluate(() => { for (const b of document.querySelectorAll('.hist .hs-srcbtn[aria-expanded="false"]')) b.click(); document.querySelector('.hs-other').open = true; });
    await settle(page, 100);
    const html = await page.locator('.hist').innerHTML();
    seen.push(...inPage(html));
    if (/https?:\/\/(?!www\.w3\.org)/.test(html)) seen.push('an address');
    if (await count(page, '.hist blockquote, .hist .hs-src__used')) seen.push('a quotation or a note');
  }
  check('names off: no name, quotation or address anywhere in the page', seen.length === 0 && names.length > 60, [...new Set(seen)].slice(0, 6).join(', '));
  check('names off: people are counted instead', (await page.locator('.hs-first').first().innerText()).includes('2 climbers') && bare.routes.length === ev.routes.length);
  await tab(page, 'routes');
  await contrastOk(page, 'desk, names off');
  await page.reload(); await page.evaluate(() => window.__summit.ready); await ready(page);
  check('the choice is kept after a reload', await page.locator('#hs-names').getAttribute('aria-checked') === 'false');
  await goView(page, 'replay');
  await page.waitForSelector('#rp-names');
  check('Replay follows the same setting', await page.locator('#rp-names').getAttribute('aria-checked') === 'false');
  await page.click('#rp-names'); await page.waitForSelector('#rp-names[aria-checked="true"]');
  await goView(page, 'history'); await ready(page);
  check('and History follows Replay', await page.locator('#hs-names').getAttribute('aria-checked') === 'true');

  // ---- every peak ----
  const index = data('index').peaks, bad = [];
  for (const [id, n] of Object.entries(index)) {
    await page.evaluate((pid) => window.__summit.selectRoute(window.__summit.store.get().peaks.find((p) => p.id === pid).routes[0]), id);
    await ready(page);
    const got = [await count(page, '.hs-row'), await count(page, '.hs-item'), await count(page, '.hs-dispute')];
    if (got.join() !== [n.routes, n.timeline, n.disputes].join()) bad.push(`${id} ${got}`);
    const stray = await strayValues(page);
    if (stray.length) bad.push(`${id} ${stray[0]}`);
  }
  check('all fourteen peaks: routes, items and disputes shown match the index, no stray values', bad.length === 0, bad.join('; '));
  check('no console errors on the desk', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.context().close();

  // ---- phones and tablet ----
  for (const [w, h] of [[390, 844], [375, 667], [360, 740], [900, 700]]) {
    const { page: p, errors: e } = await open(browser, { width: w, height: h });
    await boot(p, 'history'); await ready(p);
    const name = `${w}x${h}`;
    check(`${name}: opens on the firsts`, await p.locator('.hs-firsts').isVisible());
    for (const id of ['firsts', 'routes', 'seasons', 'timeline', 'disputes']) {
      await tab(p, id); await layoutOk(p, `${name}, ${id}`);
      if (w === 390) await contrastOk(p, `${name}, ${id}`);
    }
    if (w < 760) check(`${name}: what could not be found stands under the disputes`, await p.locator('.hs-gapsbelow').isVisible());
    await tab(p, 'routes');
    if (w < 760) { await p.click('.hs-filterbtn'); check(`${name}: the filters open`, await p.locator('#hs-f-season').isVisible()); }
    await p.click('[data-route="r1"] button');
    await layoutOk(p, `${name}, route open`);
    await shot(p, `history-${w}.png`);
    await p.click('.hs-close');
    check(`${name}: closing a route goes back to its row`, await p.evaluate(() => document.activeElement.closest('[data-route]')?.dataset.route === 'r1'));
    check(`${name}: no console errors`, e.length === 0, e.slice(0, 3).join(' | '));
    await p.context().close();
  }

  // ---- a missing file ----
  {
    const { page: p } = await open(browser, { width: 1280, height: 800, allow: [/404|500|Failed to load/] });
    await p.route('**/data/history/everest.json', (r) => r.fulfill({ status: 500, body: '' }));
    await boot(p, 'history');
    await p.waitForSelector('.hist .error-panel');
    check('a file that cannot be read is said in words', /could not be shown/.test(await p.locator('.hist .error-panel').innerText()));
    await p.context().close();
  }

  // ---- reference pictures ----
  if (process.env.FINAL_SHOTS) {
    fs.mkdirSync(process.env.FINAL_SHOTS, { recursive: true });
    const take = async (file, size, act) => {
      const c = await browser.newContext({ viewport: size, deviceScaleFactor: 2 }), p = await c.newPage();
      await p.goto(`${APP}#/history`); await p.evaluate(() => window.__summit.ready); await ready(p);
      await act?.(p); await settle(p, 900);
      await p.screenshot({ path: path.join(process.env.FINAL_SHOTS, file) });
      await c.close();
    };
    const desk = { width: 1440, height: 900 };
    await take('history-everest.png', desk);
    await take('history-route-open.png', desk, (p) => p.click('[data-route="r4"] button'));
    await take('history-timeline.png', desk, (p) => tab(p, 'timeline'));
    await take('history-disputes.png', desk, (p) => tab(p, 'disputes'));
    await take('history-phone.png', { width: 390, height: 844 });
  }
});
