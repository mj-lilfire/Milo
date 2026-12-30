// Wording (no verdicts), layout at desktop and phone width, control size, focus, contrast,
// and the final desktop screenshot of each view.
import path from 'node:path';
import { VIEWS, PAGE_VIEWS, SHOTS, check, open, boot, goView, selectRoute, settle, strayValues, run } from './lib.js';

const FINAL = process.env.FINAL_SHOTS || SHOTS;

// A verdict word is allowed only inside a sentence that denies it ("No authoritative go/no-go
// wind threshold exists", "does not assert that the ground is safe").
const VERDICT = [/\bsafe to\b/i, /\bsafe\b/i, /\bunsafe\b/i, /\brecommend(ed|s|ation)?\b/i, /\bgo\s*\/\s*no[- ]go\b/i, /\bno[- ]go\b/i, /\bgood to go\b/i, /\bgreen light\b/i];
const DENIAL = /\b(no|not|never|nor|cannot|without|neither)\b|n't\b/i;

function verdictHits(text) {
  const hits = [];
  for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
    for (const re of VERDICT) {
      if (re.test(sentence) && !DENIAL.test(sentence)) { hits.push(sentence.trim().slice(0, 140)); break; }
    }
  }
  return [...new Set(hits)];
}

const allText = (page) => page.evaluate(() => {
  for (const d of document.querySelectorAll('details')) d.open = true;
  // Folded text counts as much as text in view: everything is unfolded for the reading, then put back.
  const folded = [...document.querySelectorAll('#view [hidden]')].filter((n) => !n.closest('.tv'));
  for (const n of folded) n.hidden = false;
  const inView = document.body.innerText;
  for (const n of folded) n.hidden = true;
  for (const b of document.querySelectorAll('#view .foldbtn[aria-expanded="false"]')) b.click();
  const attrs = [...document.querySelectorAll('[aria-label],[title],[placeholder],[alt]')]
    .flatMap((e) => ['aria-label', 'title', 'placeholder', 'alt'].map((a) => e.getAttribute(a)).filter(Boolean));
  const svgText = [...document.querySelectorAll('svg text, svg title, svg desc')].map((t) => t.textContent);
  return [inView, ...attrs, ...svgText].join('\n');
});

const overflow = (page) => page.evaluate(() => {
  const de = document.documentElement;
  const wide = [...document.querySelectorAll('#view *, .topbar *')].filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.right <= de.clientWidth + 1) return false;
    // Content inside a scroll container (a wide table, the tab strip) may extend; the page may not.
    for (let p = e.parentElement; p; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return false;
    }
    return true;
  }).slice(0, 4).map((e) => `${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).split(' ')[0]}`);
  return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, wide };
});

// Interactive controls smaller than 44 px in either direction (range inputs: track height is
// exempt, the thumb is the target; the skip link is off-screen until focused).
const smallControls = (page) => page.evaluate(() => [...document.querySelectorAll('button, select, a[href], summary, input:not([type=range]):not([type=file]):not([hidden]), textarea')]
  .filter((e) => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || e.classList.contains('skip-link')) return false;
    if (e.closest('details:not([open])') && e.tagName !== 'SUMMARY') return false;
    return r.height < 43.5 || r.width < 43.5;
  })
  .map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} "${(e.textContent || e.id).trim().slice(0, 18)}" ${Math.round(r.width)}x${Math.round(r.height)}`; }));

// Text contrast against the nearest opaque background. Text drawn over the terrain canvas is
// skipped: its background is the rendered image (those labels carry their own scrim or halo).
const lowContrast = (page) => page.evaluate(() => {
  const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 }; };
  const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const bgOf = (el) => {
    const stack = [];
    for (let p = el; p; p = p.parentElement) {
      const c = parse(getComputedStyle(p).backgroundColor);
      if (c.a > 0) stack.push(c);
      if (c.a === 1) break;
    }
    let bg = { r: 10, g: 13, b: 16, a: 1 };
    for (const c of stack.reverse()) bg = over(c, bg);
    return bg;
  };
  const out = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || seen.has(el) || el.closest('.tv, svg, script, style, noscript, option')) continue;
    seen.add(el);
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
    let opacity = 1;
    for (let p = el; p; p = p.parentElement) opacity *= Number(getComputedStyle(p).opacity);
    const bg = bgOf(el);
    const fg0 = parse(cs.color);
    const fg = over({ ...fg0, a: fg0.a * opacity }, bg);
    const l1 = lum(fg), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${n.textContent.trim().slice(0, 20)}" ${ratio.toFixed(2)}:1`);
  }
  return [...new Set(out)];
});

run('wording and layout', async (browser) => {
  // ================= wording, desktop layout, control size, contrast =================
  const { page, errors } = await open(browser);
  await boot(page, 'live');
  for (const [peakId, routeId] of [['everest', 'everest-south-col'], ['k2', 'k2-abruzzi'], ['cho-oyu', null]]) {
    const rid = routeId ?? await page.evaluate((id) => window.__summit.store.get().peaks.find((p) => p.id === id).routes[0], peakId);
    await selectRoute(page, peakId, rid);
    for (const view of VIEWS) {
      await goView(page, view);
      await settle(page, peakId === 'everest' ? 1300 : 400);
      if (peakId === 'everest') {
        const o = await overflow(page);
        check(`${view} at 1280 px: no horizontal scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
        const small = await smallControls(page);
        check(`${view}: every control is at least 44 px`, small.length === 0, small.slice(0, 5).join('; '));
        const low = await lowContrast(page);
        check(`${view}: text contrast is at least 4.5:1`, low.length === 0, low.slice(0, 5).join('; '));
      }
      const stray = await strayValues(page);
      check(`${rid} / ${view}: no value written out as "null", "undefined" or "NaN"`, stray.length === 0, stray.slice(0, 4).join('; '));
      const hits = verdictHits(await allText(page));
      check(`${rid} / ${view}: no verdict wording ("safe to", "recommended", "go/no-go")`, hits.length === 0, hits.slice(0, 3).join(' || '));
      if (peakId === 'everest') {
        const low = await lowContrast(page); // again with every details block open
        check(`${view}: contrast holds with every limits list open`, low.length === 0, low.slice(0, 5).join('; '));
      }
    }
  }
  // ---- the two whole-page views get the same sweeps (case text is the sources' wording, so it is left out) ----
  await selectRoute(page, 'everest', 'everest-south-col');
  for (const view of PAGE_VIEWS) {
    await goView(page, view);
    await page.waitForSelector(view === 'plan' ? '#view .plan' : '#view .rp-entry');
    if (view === 'plan') { await page.click('#view .pl-simulate'); await page.waitForSelector('#view .pl-reshead'); }
    await settle(page, 800);
    const o = await overflow(page);
    check(`${view} at 1280 px: no horizontal scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
    const stray = await strayValues(page);
    check(`${view}: no value written out as "null", "undefined" or "NaN"`, stray.length === 0, stray.slice(0, 4).join('; '));
    const text = await page.evaluate(() => {
      for (const d of document.querySelectorAll('details')) d.open = true;
      const root = document.body.cloneNode(true);
      for (const n of root.querySelectorAll('[data-from-case], script, style')) n.remove();
      for (const n of root.querySelectorAll('.plan [hidden]')) n.hidden = false; // the parts of the plan behind tabs and folds
      const holder = document.createElement('div');
      holder.style.cssText = 'position:absolute;left:-9999px;top:0;width:900px';
      holder.append(root);
      document.body.append(holder);
      const t = holder.innerText;
      holder.remove();
      return t;
    });
    const hits = verdictHits(text);
    check(`${view}: no verdict wording in the tool's own text`, hits.length === 0, hits.slice(0, 3).join(' || '));
  }

  check('the wording check itself catches a verdict and passes a denial',
    verdictHits('Conditions are safe to climb.').length === 1 && verdictHits('Recommended window: Thursday').length === 1
    && verdictHits('No authoritative go/no-go wind threshold exists.').length === 0);

  // ---- keyboard focus is visible ----
  await selectRoute(page, 'everest', 'everest-south-col');
  for (const view of VIEWS) {
    await goView(page, view);
    await settle(page, 500);
    await page.locator('#peak-select').focus();
    const missing = [];
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => {
        const e = document.activeElement, cs = getComputedStyle(e);
        const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2) || cs.boxShadow !== 'none';
        return { ring, name: `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}` };
      });
      if (f.name.startsWith('body')) break; // tabbed past the last control on the page
      if (!f.ring) missing.push(f.name);
    }
    check(`${view}: keyboard focus shows a visible ring on the first tab stops (up to 14)`, missing.length === 0, missing.join(', '));
  }
  await page.goto('about:blank');
  check('no console errors or page errors during the wording and desktop checks', errors.length === 0, errors.slice(0, 4).join(' | '));
  await page.context().close();

  // ================= phone width =================
  {
    const { page: p, errors: e } = await open(browser, { width: 390, height: 844 });
    await boot(p, 'live');
    for (const [peakId, routeId] of [['everest', 'everest-south-col'], ['k2', 'k2-abruzzi']]) {
      await selectRoute(p, peakId, routeId);
      for (const view of VIEWS) {
        await goView(p, view);
        await settle(p, 900);
        const o = await overflow(p);
        check(`${routeId} / ${view} at 390 px: no horizontal scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
        if (peakId === 'everest') {
          const small = await smallControls(p);
          check(`${view} at 390 px: every control is at least 44 px`, small.length === 0, small.slice(0, 5).join('; '));
          await p.screenshot({ path: path.join(SHOTS, `06-phone-${view}.png`) });
        }
      }
    }
    // One map, one sheet: the panels of the desktop are one column inside the sheet.
    await selectRoute(p, 'everest', 'everest-south-col');
    await goView(p, 'live');
    await settle(p, 600);
    await p.getByRole('button', { name: 'Raise the panel' }).click();
    const cols = await p.evaluate(() => ['.live__rail', '.live__side', '.live__band'].map((s) => {
      const e = document.querySelector(s), r = e.getBoundingClientRect();
      return { left: Math.round(r.left), width: Math.round(r.width), top: Math.round(r.top), inSheet: Boolean(e.closest('.sheet__body')) };
    }));
    const map = await p.evaluate(() => { const r = document.querySelector('canvas.tv__canvas').getBoundingClientRect(); return { w: r.width, h: r.height }; });
    check('live view at phone width: the map fills the screen and the panels are one column in the sheet', map.w === 390 && map.h === 844 && cols.every((c) => c.inSheet && c.left <= 24 && c.width >= 340) && cols[0].top < cols[1].top && cols[1].top < cols[2].top, JSON.stringify({ map, cols }));
    await goView(p, 'weather');
    const wxCols = await p.evaluate(() => [...document.querySelectorAll('#view .sheet .fl-well')].filter((c) => c.getClientRects().length).map((c) => Math.round(c.getBoundingClientRect().left)));
    check('weather view is a single column in the sheet at phone width', wxCols.length >= 4 && new Set(wxCols).size === 1, wxCols.join(','));
    const tabBoxes = await p.evaluate(() => [...document.querySelectorAll('#tabs a, #more-btn')].filter((a) => a.getClientRects().length).map((a) => { const r = a.getBoundingClientRect(); return { view: a.dataset.view ?? 'more', left: Math.round(r.left), right: Math.round(r.right) }; }));
    await p.click('#where-btn');
    check('peak and route selectors are one tap away at phone width', await p.locator('#peak-select').isVisible() && await p.locator('#route-select').isVisible());
    await p.keyboard.press('Escape');
    check('the tab bar shows four views and More, whole inside the phone screen; More holds the globe and the other three and References', tabBoxes.map((b) => b.view).join() === 'live,hazards,weather,replay,more' && tabBoxes.every((b) => b.left >= 0 && b.right <= 390) && await p.locator('#tabs a').count() === 9, JSON.stringify(tabBoxes));
    for (const view of PAGE_VIEWS) {
      await goView(p, view);
      await p.waitForSelector(view === 'plan' ? '#view .plan' : '#view .rp-entry');
      await settle(p, 700);
      const o = await overflow(p);
      check(`${view} at 390 px: no horizontal scroll`, o.scrollWidth <= o.clientWidth + 1 && o.wide.length === 0, `${o.scrollWidth}/${o.clientWidth} ${o.wide.join(', ')}`);
    }
    check('no console errors or page errors at phone width', e.length === 0, e.slice(0, 4).join(' | '));
    await p.context().close();
  }

  // ================= final desktop screenshots =================
  {
    const { page: p, errors: e } = await open(browser, { width: 1280, height: 860 });
    await boot(p, 'live');
    for (const view of VIEWS) {
      await goView(p, view);
      await settle(p, 2000);
      await p.screenshot({ path: path.join(FINAL, `final-${view}.png`) });
    }
    check('final screenshots written without errors', e.length === 0, e.slice(0, 3).join(' | '));
    await p.context().close();
  }
});
