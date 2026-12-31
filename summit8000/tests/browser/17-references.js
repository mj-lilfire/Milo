// The References page: ways in, counts against data/references.json, filters, the peak it starts on,
// credits, the names switch, phone sizes, control size, keyboard, speed, and text contrast from the
// drawn pixels. FINAL_SHOTS=<folder> writes three reference pictures at two device pixels per CSS pixel.
import fs from 'node:fs';
import path from 'node:path';
import { APP, check, open, boot, mounted, goView, settle, strayValues, words, shot, run } from './lib.js';
import * as R from '../../app/views/references-logic.js';

const file = (n) => JSON.parse(fs.readFileSync(new URL(`../../data/${n}.json`, import.meta.url), 'utf8'));
const full = R.unpack(file('references'), true), bare = R.unpack(file('references-unnamed'), false);
const ready = (page) => page.waitForSelector('.refs[data-ready]');
const tab = async (page, id) => { await page.click(`.rf-tabs [data-seg="${id}"]`); await settle(page, 120); };
const count = (page, sel) => page.locator(sel).count();
const n = (x) => x.toLocaleString('en-GB');
const status = (page) => page.locator('.hs-pane:not([hidden]) .hs-count').innerText();

/** Lowest contrast of the text on screen, against the pixels drawn behind it. */
async function contrastOk(page, name) {
  const boxes = await page.evaluate(() => {
    const out = [], walk = document.createTreeWalker(document.querySelector('.refs'), NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const e = t.parentElement;
      if (!t.nodeValue.trim() || e.closest('.sr, option, svg, [hidden]') || e.getBoundingClientRect().width < 2) continue;
      range.selectNodeContents(t);
      const clip = e.closest('.scroll')?.getBoundingClientRect() ?? { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      for (const r of range.getClientRects()) {
        const x = Math.max(r.left, clip.left), y = Math.max(r.top, clip.top), x1 = Math.min(r.right, clip.right), y1 = Math.min(r.bottom, clip.bottom);
        if (x1 - x > 3 && y1 - y > 6) out.push({ x, y, x1, y1, c: getComputedStyle(e).color.match(/[\d.]+/g).map(Number), t: t.nodeValue.trim().slice(0, 40) });
      }
    }
    return out;
  });
  const style = await page.addStyleTag({ content: '.refs *, .refs *::placeholder, .refs *::before { color: transparent !important; text-decoration-color: transparent !important; transition: none !important }' });
  await settle(page, 200);
  const png = (await page.screenshot()).toString('base64');
  await style.evaluate((s) => s.remove());
  const low = await page.evaluate(async ({ png, boxes }) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data, f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }, lum = (r, gg, b) => 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b);
    let out = { ratio: 99 };
    for (const b of boxes) for (let y = Math.floor(b.y); y < Math.min(c.height, b.y1); y += 2) for (let x = Math.floor(b.x); x < Math.min(c.width, b.x1); x += 2) {
      const k = (y * c.width + x) * 4, p = [d[k], d[k + 1], d[k + 2]], a = b.c[3] ?? 1, l1 = lum(...b.c.slice(0, 3).map((v, i) => v * a + p[i] * (1 - a))), l2 = lum(...p), r = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      if (r < out.ratio) out = { ratio: r, text: b.t };
    }
    return out;
  }, { png, boxes });
  check(`${name}: text contrast is 4.5:1 or more on the drawn pixels`, boxes.length > 5 && low.ratio >= 4.5, `${low.ratio.toFixed(2)} over ${boxes.length} pieces, lowest "${low.text}"`);
}
async function layoutOk(page, name) {
  const f = await page.evaluate(() => {
    const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'); };
    const small = [...document.querySelectorAll('.refs button, .refs a, .refs input, .refs select, #refs-link')].filter(seen).filter((e) => { const r = e.getBoundingClientRect(); return r.height < 43.5 || r.width < 43.5; }).map((e) => `${e.className || e.tagName} ${e.textContent.trim().slice(0, 20)}`);
    const wide = [...document.querySelectorAll('.refs .scroll')].filter(seen).filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className);
    const blurred = [...document.querySelectorAll('*')].filter(seen).filter((e) => (getComputedStyle(e).backdropFilter || 'none') !== 'none').length;
    const nested = document.querySelectorAll('.refs .glass .glass, .refs .glass .glass-plate').length;
    const bareText = [];
    for (const g of [...document.querySelectorAll('.refs .glass')].filter(seen)) { const w = document.createTreeWalker(g, NodeFilter.SHOW_TEXT); for (let t = w.nextNode(); t; t = w.nextNode()) if (t.nodeValue.trim() && seen(t.parentElement) && !t.parentElement.closest('.glass-well, .glass-well-thin, .glass-well-thick')) bareText.push(t.nodeValue.trim().slice(0, 30)); }
    const tiny = [...document.querySelectorAll('.refs *')].filter((e) => seen(e) && [...e.childNodes].some((t) => t.nodeType === 3 && t.nodeValue.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).length;
    // A tab whose words do not fit its button.
    const cut = [...document.querySelectorAll('.rf-tabs button')].filter(seen).filter((e) => e.scrollWidth > e.clientWidth + 1).length;
    return { small, wide, blurred, nested, bareText, tiny, cut, page: document.documentElement.scrollWidth <= innerWidth };
  });
  check(`${name}: controls are 44 px, nothing scrolls sideways, one layer of glass, every word in a well, no text under 12 px`,
    !f.small.length && !f.wide.length && f.page && f.blurred <= 6 && !f.nested && !f.bareText.length && !f.tiny && !f.cut, JSON.stringify({ ...f, small: f.small.slice(0, 3), bareText: f.bareText.slice(0, 3) }));
}

run('references page', async (browser) => {
  const k2 = full.peaks.findIndex((p) => p.id === 'k2'), everest = full.peaks.findIndex((p) => p.id === 'everest');
  const { page, errors } = await open(browser, { width: 1440, height: 900 });
  const asked = [];
  page.on('request', (r) => { if (/data\/references/.test(r.url())) asked.push(r.url().replace(/^.*data\//, '')); });

  // ---- ways in ----
  await boot(page, 'live');
  check('no eighth pill in the bar', await page.locator('#tabwell a:visible').count() === 7);
  await page.locator('.strip summary').first().click();
  await page.locator('.strip__all a').first().click();
  await mounted(page, 'references'); await ready(page);
  check('the Sources panel of Live opens the page', true);
  await goView(page, 'weather');
  await page.locator('.strip summary').first().click(); await page.locator('.strip__all a').first().click();
  await mounted(page, 'references'); await ready(page);
  check('so does the one of Weather', true);
  await goView(page, 'plan');
  await page.locator('.strip summary').first().click(); await page.locator('.strip__all a').first().click();
  await mounted(page, 'references'); await ready(page);
  check('and the one of Plan', true);
  await goView(page, 'history'); await page.focus('#refs-link'); await page.keyboard.press('Enter');
  await mounted(page, 'references'); await ready(page);
  check('and the small link in the shell, by keyboard; it is marked as the open page', await page.locator('#refs-link').getAttribute('aria-current') === 'page' && !await page.locator('#sample-chip').isVisible());
  check('one list is fetched, once', asked.join() === 'references.json', asked.join());

  // ---- the peak it starts on, and the way out ----
  const forPeak = (peak, more = {}) => R.filterSources(full, { peak, ...more }).length;
  check('it starts on the peak of the top bar, and the count says so', (await status(page)).startsWith(`${forPeak(everest)} of ${n(full.sources.length)} sources: `) && await page.locator('#rf-f-peak').inputValue() === String(everest));
  await page.evaluate(() => window.__summit.selectRoute('k2-abruzzi')); await ready(page);
  check('and follows it', (await status(page)).startsWith(`${forPeak(k2)} of `) && /for K2/.test(await status(page)));
  await layoutOk(page, 'desk, one peak'); await contrastOk(page, 'desk, one peak');
  await page.click('#rf-peakbtn');
  check('one press shows all peaks, and offers the peak again; focus stays', await status(page) === `${n(full.sources.length)} sources` && await page.evaluate(() => document.activeElement.id === 'rf-peakbtn' && document.activeElement.textContent === 'Only K2'));
  check('the head gives the totals of the data', (await page.locator('.hs-head__sub').innerText()) === `${n(full.totals.sources)} sources on ${full.totals.sites} sites \u00b7 cited ${n(full.totals.citations)} times`);

  // ---- the list ----
  const groups = R.groupSources(full, full.sources, {});
  check('a section for each kind of use, with its count', (await page.locator('.rf-list .hs-group__head span').allInnerTexts()).join('|') === groups.map((g) => n(g.items.length)).join('|'));
  const first = groups[0].items[0].s, row = page.locator('.rf-row').first();
  await row.locator('a').filter({ hasText: first.label }).or(row.filter({ hasText: first.label })).first().waitFor();
  check('a row gives title, site, address, use, count and how it was read', [first.label, first.site, R.addressText(first.url), R.usesText(first, full), R.READ_WORDS[first.read].word].every((t) => (full && t)) && (await words(page, '.rf-row')).includes(first.label) && (await row.innerText()).includes(R.usesText(first, full)) && await row.locator('a').getAttribute('href') === first.url && await row.locator('a').getAttribute('rel') === 'noopener noreferrer');
  const hist = groups.find((g) => g.id === 'history');
  const took = await page.evaluate(async () => { const t = performance.now(); document.querySelector('[data-group="history"] .rf-all').click(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t; });
  check('"Show all" shows every source of a section and moves focus to the first new one', await count(page, '[data-group="history"] .rf-row') === hist.items.length && await page.evaluate(() => Boolean(document.activeElement.closest('.rf-row'))), `${hist.items.length} rows in ${Math.round(took)} ms`);
  check('and does so quickly', took < 2500, `${Math.round(took)} ms`);

  // ---- filters ----
  await page.selectOption('#rf-f-site', '8000ers.com');
  check('the site filter', (await status(page)).startsWith(`${full.sources.filter((s) => s.site === '8000ers.com').length} of `) && await page.evaluate(() => document.activeElement.id === 'rf-f-site'));
  await page.click('text=Clear filters');
  await page.selectOption('#rf-f-kind', 'cases');
  check('sources by case: one section for each case', await count(page, '.rf-list .hs-group') === 6);
  await page.selectOption('#rf-f-kind', 'routes');
  check('sources by route: one section for each route, and the peak positions', await count(page, '.rf-list .hs-group') === R.groupSources(full, R.filterSources(full, { kind: 'routes' }), { kind: 'routes' }).length);
  await page.selectOption('#rf-f-kind', '');
  await page.selectOption('#rf-f-read', 'extract');
  check('search extracts can be listed', (await status(page)).startsWith(`${full.totals.read[1]} of `));
  await page.click('text=Clear filters');
  await page.fill('#rf-q', 'hinkes nanga'); await settle(page, 300);
  check('search finds a title', (await status(page)).startsWith(`${R.filterSources(full, { q: 'hinkes nanga' }).length} of `) && R.filterSources(full, { q: 'hinkes nanga' }).length >= 1);
  await page.fill('#rf-q', 'zzzz'); await settle(page, 300);
  check('no match is said in words', /No source fits/.test(await page.locator('.rf-list').innerText()));
  await page.click('text=Clear filters');

  // ---- credits ----
  const credits = await words(page, '.rf-credits');
  check('every credit line is shown word for word', full.credits.every((c) => credits.includes(c.name) && c.lines.every((t) => credits.includes(t.replace(/\s+/g, ' ')))), `${full.credits.length} entries`);
  for (const b of await page.locator('.rf-credit .hs-srcbtn').all()) await b.click();
  check('use, conditions and what was not confirmed open beside them', await count(page, '.rf-more:visible') === full.credits.length && (await words(page, '.rf-credits')).includes(full.credits[0].status));
  check('what only the Unreal viewer uses is marked', await page.locator('.rf-credit', { hasText: 'Unreal viewer only' }).count() === full.credits.filter((c) => c.tag === 'Unreal viewer only').length);
  await layoutOk(page, 'desk, credits open'); await contrastOk(page, 'desk, all peaks');

  // ---- the other tabs ----
  await tab(page, 'reuse');
  const reuse = await words(page, '.hs-pane:not([hidden])');
  check('reuse: consent, non-commercial, share-alike, quotations, licensed files, and a legal review', full.conditions.every((c) => reuse.includes(c.head)) && /Get a legal review before/.test(reuse) && /not legal advice/.test(reuse));
  check('reuse: the page says that five sites are not quoted', /holds no quotations from these sites/.test(reuse) && /in our own words, with a link/.test(reuse));
  await layoutOk(page, 'desk, reuse'); await contrastOk(page, 'desk, reuse');
  await tab(page, 'checks');
  const checks = await words(page, '.hs-pane:not([hidden])');
  check('checks: the tallies of the data', [n(full.totals.read[0]), n(full.checks.cases.quotes), n(full.checks.cases.entries), n(full.checks.history.quotes), n(full.checks.history.noted)].every((t) => checks.includes(t)));
  await layoutOk(page, 'desk, checks'); await contrastOk(page, 'desk, checks');
  await tab(page, 'gaps');
  check('what could not be read is listed', await count(page, '.rf-gaplist li') === full.gaps.length);
  await page.click('#rf-gappeakbtn');
  check('and can be held to the peak', await count(page, '.rf-gaplist li') === R.filterGaps(full, k2).length);
  await layoutOk(page, 'desk, gaps'); await contrastOk(page, 'desk, gaps');
  const stray = await strayValues(page);
  check('no stray values', stray.length === 0, stray.slice(0, 3).join('; '));

  // ---- names ----
  await tab(page, 'sources');
  await page.click('#rf-names'); await page.waitForSelector('#rf-names[aria-checked="false"]'); await ready(page);
  check('with names off the other list is fetched and focus stays on the switch', asked.at(-1) === 'references-unnamed.json' && await page.evaluate(() => document.activeElement.id === 'rf-names'));
  if (/Show all peaks/.test(await page.locator('#rf-peakbtn').innerText())) await page.click('#rf-peakbtn');
  await page.evaluate(() => { for (const b of [...document.querySelectorAll('.rf-all')]) b.click(); });
  const shown = await page.evaluate(() => [...document.querySelectorAll('.rf-list a')].map((a) => a.href + a.textContent).join('\n') + document.querySelector('.rf-list').innerText);
  const named = full.sources.filter((s, i) => !bare.sources[i].label);
  check('names off: no hidden title or address is in the page', named.length > 200 && named.every((s) => !shown.includes(s.url)) && !/Messner|Urubko|Arnette/i.test(shown), `${named.length} hidden`);
  check('names off: the hidden ones say why and are no links', await count(page, '.rf-row--hidden a') === 0 && (await page.locator('.rf-row--hidden').first().textContent()).includes(R.HIDDEN_TITLE));
  await contrastOk(page, 'desk, names off');
  await goView(page, 'history'); await page.waitForSelector('.hist[data-ready]');
  check('History follows the same setting', await page.locator('#hs-names').getAttribute('aria-checked') === 'false');
  await page.click('#hs-names'); await page.waitForSelector('#hs-names[aria-checked="true"]');
  await goView(page, 'references'); await ready(page);
  check('and References follows History', await page.locator('#rf-names').getAttribute('aria-checked') === 'true');
  check('no console errors on the desk', errors.length === 0, errors.slice(0, 3).join(' | '));
  await page.context().close();

  // ---- phones and tablet ----
  for (const [w, h] of [[390, 844], [375, 667], [360, 740], [900, 700]]) {
    const { page: p, errors: e } = await open(browser, { width: w, height: h });
    await boot(p, 'live');
    if (w < 760) { await p.click('#more-btn'); await p.click('#tabs-more [data-view="references"]'); } else { await p.click('#reader-btn'); await p.click('.pop__refs'); }
    await mounted(p, 'references'); await ready(p);
    const name = `${w}x${h}`;
    check(`${name}: opens from the menu, on the list`, await p.locator('.rf-list').isVisible());
    for (const id of ['credits', 'sources', 'reuse', 'checks', 'gaps']) { await tab(p, id); await layoutOk(p, `${name}, ${id}`); if (w === 390) await contrastOk(p, `${name}, ${id}`); }
    await tab(p, 'sources');
    if (w < 760) { await p.click('.hs-filterbtn'); check(`${name}: the filters open`, await p.locator('#rf-f-site').isVisible()); await layoutOk(p, `${name}, filters open`); }
    await shot(p, `references-${w}.png`);
    check(`${name}: no console errors`, e.length === 0, e.slice(0, 3).join(' | '));
    await p.context().close();
  }

  // ---- a missing file ----
  {
    const { page: p } = await open(browser, { width: 1280, height: 800, allow: [/500|Failed to load/] });
    await p.route('**/data/references.json', (r) => r.fulfill({ status: 500, body: '' }));
    await boot(p, 'references'); await p.waitForSelector('.refs .error-panel');
    check('a list that cannot be read is said in words', /could not be shown/.test(await p.locator('.refs .error-panel').innerText()));
    await p.context().close();
  }

  // ---- reference pictures ----
  if (process.env.FINAL_SHOTS) {
    fs.mkdirSync(process.env.FINAL_SHOTS, { recursive: true });
    const take = async (name, size, act) => {
      const c = await browser.newContext({ viewport: size, deviceScaleFactor: 2 }), p = await c.newPage();
      await p.goto(`${APP}#/references`); await p.evaluate(() => window.__summit.ready); await ready(p);
      await act?.(p); await p.mouse.move(2, 2); await p.evaluate(() => document.activeElement?.blur()); await settle(p, 900);
      await p.screenshot({ path: path.join(process.env.FINAL_SHOTS, name) });
      await c.close();
    };
    const desk = { width: 1440, height: 900 };
    await take('references-desktop.png', desk, (p) => p.click('#rf-peakbtn'));
    await take('references-peak.png', desk, async (p) => { await p.evaluate(() => window.__summit.selectRoute('k2-abruzzi')); await ready(p); });
    await take('references-phone.png', { width: 390, height: 844 });
  }
});
