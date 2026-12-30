// What a saved picture says about how far the mapped line goes, on all 15 routes and in every shape, read back from
// the pixels for K2 and Annapurna and from video frames; and Sources in the credit strip in reach at every width.
import fs from 'node:fs';
import path from 'node:path';
import { SHOTS, check, open, boot, goView, selectRoute, settle, cameraStill, canvasPixels, shot, run } from './lib.js';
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
        const g = C.measurer(), w = f.video.wordsFor(true), notes = C.lineNotes(document.querySelector('.tv').terrainView.placement), flat = (t) => t.replace(/\s+/g, '');
        return C.SHAPES.flatMap((s) => ['picture', 'video'].map((k) => {
          const [a] = C.sizesFor(g, s, k, w);
          if (!a) return { id, s: s.id, k, none: true };
          const cap = C.layoutCaption(g, ...a, w), all = flat(cap.items.map((i) => i.text).join(''));
          return { id, s: s.id, k, share: cap.share, px: cap.minPx, said: notes.every((n) => all.includes(flat(n)) || (w.optional.includes(n) && id === 'broad-peak-west-face' && s.id === '1x1')), over: cap.items.some((i) => { g.font = i.font; return i.x + g.measureText(i.text).width > a[0]; }), full: a[0] === s[k][0] };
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
  // ================= the light =================
  await selectRoute(page, 'k2', 'k2-abruzzi');
  await cameraStill(page);
  const light = () => page.evaluate(() => ({ time: document.querySelector('.v3d__timeout').textContent, sun: document.querySelector('[data-readout="sun"] .v3d-ro__value').textContent, drawn: document.querySelector('.tv').terrainView.drawn().light, pressed: [...document.querySelectorAll('.fly-share__pane:not([hidden]) [data-light][aria-pressed="true"]')].map((b) => b.dataset.light), main: [...document.querySelectorAll('.v3d__right [data-preset][aria-pressed="true"]')].map((b) => b.dataset.preset) }));
  const warned = () => page.evaluate(() => { const n = document.querySelector('.fly-share__pane:not([hidden]) .fly-share__light'); return n.hidden ? '' : n.textContent; });
  const start = await light();
  await page.click('.fly__share');
  await page.click('.fly-share [data-share="picture"]');
  let l = await light();
  check('light: opening the panel changes nothing, and the scenario clock is shown as chosen', l.time === start.time && l.drawn === start.drawn && l.pressed.join() === 'clock' && /^05:42/.test(l.time), JSON.stringify(l));
  const set = (v) => page.evaluate((m) => { const e = document.querySelector('#v3d-time'); e.value = m; e.dispatchEvent(new Event('input')); }, v);
  check('light: K2 opens in daylight, with nothing to say about it', await warned() === '', await warned());
  await set(300); await settle(page, 300);
  check('light: K2 at 05:00 has the sun 1 degree up, and the panel says what that does to a picture', await warned() === 'The sun is only 1\u00b0 above the horizon at 05:00: the picture will be dim and flat.', await warned());
  const before = await canvasPixels(page);
  await page.click('.fly-share__pane:not([hidden]) [data-light="dawn"]'); await settle(page, 700);
  l = await light();
  const after = await canvasPixels(page);
  check('light: pressing one moves the one time control and lights the scene at once', l.pressed.join() === 'dawn' && l.main.join() === 'dawn' && /^05:40/.test(l.time) && after.mean > before.mean * 1.15 && await warned() === '', `${JSON.stringify(l)} brightness ${before.mean.toFixed(0)} to ${after.mean.toFixed(0)}`);
  for (const [w, h] of [[390, 844], [375, 667]]) {
    await page.setViewportSize({ width: w, height: h }); await set(300); await settle(page, 200);
    check(`light: on ${w} x ${h} the line about the light and Save picture are both in view without scrolling`, await page.evaluate(() => ['.fly-share__light', '[data-save="picture"]'].every((q) => { const b = document.querySelector(`.fly-share__pane:not([hidden]) ${q}`).getBoundingClientRect(), p = document.querySelector('.fly-share').getBoundingClientRect(); return b.height > 20 && b.top >= p.top && b.bottom <= p.bottom; })));
    await page.click('.fly-share__pane:not([hidden]) [data-light="dawn"]');
  }
  await page.setViewportSize({ width: 1440, height: 900 }); await settle(page, 200);
  check('light: the words for the picture are the time, the zone and the day', l.drawn === 'Light drawn for 05:40 PKT, 20 Jul', l.drawn);
  await set(280); check('light: before sunrise it says so, in the panel too', await warned() === 'Before sunrise at 04:40: the picture will be flat and grey.', await warned());
  await set(1200); check('light: and after sunset', await warned() === 'After sunset at 20:00: the picture will be flat and grey.', await warned());
  await page.click('.fly-share__pane:not([hidden]) [data-light="sunset"]');
  await page.click('.fly-share [data-share="video"]');
  check('light: the video has the same choices, on the same light', (await light()).pressed.join() === 'sunset');
  await page.click('.fly-share__pane:not([hidden]) [data-light="dawn"]');
  await page.click('.fly-share [data-share="picture"]');
  for (const shape of ['16x9', '1x1', '9x16']) {
    await page.click(`.fly-share__pane:not([hidden]) [data-shape="${shape}"]`);
    const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-save="picture"]')]);
    const file = path.join(KEEP, `picture-k2-morning-${shape}.jpg`);
    await d.saveAs(file);
    const r = await burned(page, { b64: fs.readFileSync(file).toString('base64'), type: 'image/jpeg' });
    checkBurned(`k2 in low morning sun, ${shape}`, r);
    check(`k2 in low morning sun, ${shape}: the light is in the pixels`, r.all.includes('Light drawn for 05:40 PKT, 20 Jul'), r.all.slice(0, 200));
  }
  const vid = await page.evaluate(async () => {
    const C = await import(new URL('./app/capture.js', location.href).href), f = document.querySelector('.v3d').flyover, words = f.video.wordsFor(true);
    const rec = await C.recordVideo({ sizes: C.sizesFor(C.measurer(), C.SHAPES[0], 'video', words), seconds: 1, hold: 0.2, make: (w, h) => f.video.sceneFor(w, h, words, 1) });
    const b = new Uint8Array(await rec.blob.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
    const stale = f.video.sceneFor(640, 360, words, 1); let refused = '';
    document.querySelector('.fly-share__pane:not([hidden]) [data-light="midday"]').click();
    try { stale.draw(0.5); } catch (e) { refused = e.message; } finally { stale.close(); }
    document.querySelector('.fly-share__pane:not([hidden]) [data-light="dawn"]').click();
    return { b64: btoa(t), type: rec.blob.type, refused };
  });
  const vr = await burned(page, { ...vid, at: 0.6 });
  checkBurned('video in low morning sun', vr);
  check('video: the light is in the frame, and a frame in another light than the words say is refused', vr.all.includes('Light drawn for 05:40 PKT, 20 Jul') && /would not say/.test(vid.refused), vid.refused);
  check('no errors', errors.length === 0, errors.join(' | '));
  await page.context().close();
});
