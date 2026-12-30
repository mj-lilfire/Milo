// What a saved picture says about how far the mapped line goes, on all 15 routes and in every shape, read back from
// the pixels for K2 and Annapurna and from video frames; and Sources in the credit strip in reach at every width.
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, check, open, boot, goView, selectRoute, settle, cameraStill, shot, run } from './lib.js';
import { burned, checkBurned } from './burned.js';

const KEEP = process.env.NOTE_SHOTS || SHOTS;
fs.mkdirSync(KEEP, { recursive: true });
const SIZES = [[1920, 1080], [1440, 900], [1280, 800], [1190, 760], [1120, 700], [1000, 740], [844, 390], [761, 700], [760, 900], [390, 844], [375, 667], [320, 640]];

run('picture notes', async (browser) => {
  // ================= every route: the strip, and room for the words =================
  {
    const { page, errors } = await open(browser, { width: 1280, height: 800 });
    await boot(page, 'view3d');
    const peaks = await page.evaluate(() => window.__summit.store.get().peaks.map((p) => ({ id: p.id, routes: p.routes })));
    const out = [], words = [];
    for (const p of peaks) for (const r of p.routes) {
      await selectRoute(page, p.id, r);
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h }); await settle(page, 80);
        const bad = await page.evaluate(() => {
          const s = document.querySelector('.strip summary'), b = document.querySelector('.strip__open').getBoundingClientRect(), t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), l = document.querySelector('.strip__line').getBoundingClientRect();
          const cut = [...document.querySelectorAll('.strip__part')].filter((q) => { const c = q.getBoundingClientRect(); return c.width && (c.right > l.right + 1 || c.left < 0 || c.right > innerWidth); }).length;
          const over = [...document.querySelectorAll('.fly, .fl-left > *, .fl-right > *')].map((e) => e.getBoundingClientRect()).some((c) => c.width && c.bottom > l.top && l.right > c.left && l.left < c.right);
          return [!(b.width > 0 && b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && s.contains(t)) && 'Sources out of reach', cut && 'words cut', s.getBoundingClientRect().height < 43.5 && !s.closest('.sheet') && 'too low to press', over && 'under a panel'].filter(Boolean).join(', ');
        });
        if (bad) out.push(`${r} ${w}x${h}: ${bad}`);
      }
      await page.setViewportSize({ width: 1280, height: 800 });
      words.push(...await page.evaluate(async (id) => {
        const C = await import(new URL('./app/capture.js', location.href).href), F = await import(new URL('./app/flyover-path.js', location.href).href), f = document.querySelector('.v3d').flyover;
        const g = C.measurer(), w = f.video.wordsFor(true), notes = F.routeNotes(document.querySelector('.tv').terrainView.placement), flat = (t) => t.replace(/\s+/g, '');
        return C.SHAPES.flatMap((s) => ['picture', 'video'].map((k) => {
          const [a] = C.sizesFor(g, s, k, w);
          if (!a) return { id, s: s.id, k, none: true };
          const cap = C.layoutCaption(g, ...a, w), all = flat(cap.items.map((i) => i.text).join(''));
          return { id, s: s.id, k, share: cap.share, px: cap.minPx, said: notes.every((n) => all.includes(flat(n))), over: cap.items.some((i) => { g.font = i.font; return i.x + g.measureText(i.text).width > a[0]; }), full: a[0] === s[k][0] };
        }));
      }, r));
    }
    check('Sources is in reach on every route, at 12 sizes from 1920 to 320 px wide; no word of the strip is cut and no panel is over it', out.length === 0, out.slice(0, 6).join(' | '));
    const wrong = words.filter((s) => s.none || !s.said || !s.full || s.over || s.share > 0.46 || s.px < 12), most = words.reduce((a, b) => (b.share > a.share ? b : a));
    check('all 15 routes, three shapes, picture and video: the notes on the mapped line are there, at full size, within 46 % of the picture', words.length === 90 && wrong.length === 0, wrong.length ? JSON.stringify(wrong.slice(0, 4)) : `most ${(most.share * 100).toFixed(1)} % (${most.id}, ${most.s})`);
    await selectRoute(page, 'manaslu', 'manaslu-ne-face');
    for (const view of ['live', 'hazards']) {
      await goView(page, view);
      const bad = [];
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h }); await settle(page, 150);
        if (!await page.evaluate(() => { const b = document.querySelector('.strip__open').getBoundingClientRect(); return b.width > 0 && b.left >= 0 && b.right <= innerWidth && Boolean(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('.strip')); })) bad.push(`${w}x${h}`);
      }
      check(`${view}: Sources is in reach on Manaslu at the same sizes`, bad.length === 0, bad.join());
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await goView(page, 'view3d'); await cameraStill(page);
    await shot(page, '19-strip-manaslu-1280.png');
    await page.click('.strip__open');
    check('Manaslu, 1280 px: pressing Sources opens it', await page.locator('.strip__panel').isVisible());
    check('no errors over the routes', errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // ================= read back from the pixels =================
  const { page, errors } = await open(browser, { width: 1440, height: 900 });
  await boot(page, 'view3d');
  for (const [peak, route, note, time] of [['k2', 'k2-abruzzi', 'Mapped route ends 80 m beyond Camp 1. Upper route not shown.', 900], ['annapurna-i', 'annapurna-north-face', 'Mapped route ends 1,080 m beyond Camp 2. Upper route not shown.', 600]]) {
    await selectRoute(page, peak, route);
    await cameraStill(page);
    await page.evaluate((v) => { const e = document.querySelector('#v3d-time'); e.value = v; e.dispatchEvent(new Event('input')); }, time);
    await page.click('.fly__share');
    const has = (r) => r.all.replace(/\s+/g, '').includes(note.replace(/\s+/g, ''));
    for (const shape of ['16x9', '1x1', '9x16']) {
      await page.click(`.fly-share__pane:not([hidden]) [data-shape="${shape}"]`);
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-save="picture"]')]);
      const file = path.join(KEEP, `picture-${peak.replace(/-i$/, '')}-${shape}.jpg`);
      await d.saveAs(file);
      const r = await burned(page, { b64: fs.readFileSync(file).toString('base64'), type: 'image/jpeg' });
      checkBurned(`${peak}, picture ${shape}`, r);
      check(`${peak}, picture ${shape}: "${note}" is in the pixels`, has(r));
      const v = await page.evaluate(async (id) => {
        const C = await import(new URL('./app/capture.js', location.href).href), f = document.querySelector('.v3d').flyover, words = f.video.wordsFor(true), s = C.shapeOf(id);
        const rec = await C.recordVideo({ sizes: C.sizesFor(C.measurer(), s, 'video', words), seconds: 1, hold: 0.2, make: (w, h) => f.video.sceneFor(w, h, words, 1) });
        const b = new Uint8Array(await rec.blob.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
        return { b64: btoa(t), type: rec.blob.type };
      }, shape);
      for (const at of [0.2, 0.9]) {
        const q = await burned(page, { ...v, at });
        checkBurned(`${peak}, video ${shape} at ${at} s`, q);
        check(`${peak}, video ${shape} at ${at} s: the note is in the frame`, has(q));
      }
    }
    // Refused where the note is due and missing.
    const refused = await page.evaluate(async (n) => {
      const C = await import(new URL('./app/capture.js', location.href).href), f = document.querySelector('.v3d').flyover, tv = document.querySelector('.tv').terrainView, w = f.video.wordsFor(true);
      return C.takePicture(tv, { shape: C.SHAPES[0], words: { ...w, notes: w.notes.filter((t) => t !== n) }, placement: tv.placement }).then(() => 'made', (e) => e.message);
    }, note);
    check(`${peak}: no picture is made without the note`, /would not say/.test(refused), refused);
    await page.click('.fly-share [aria-label="Close"]');
  }
  check('no errors', errors.length === 0, errors.join(' | '));
  await page.context().close();
});
