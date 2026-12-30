// The flyover of the 3D view, and saving a picture, a video or a link: play, pause, speed, scrubber,
// a drag that pauses, words where the mapped line stops, the words burned into the saved pixels in all
// three shapes, a blocked save, less motion, the link and its privacy, phone sizes, contrast, and a 3D host.
// FLY_SHOTS=<folder> keeps the pictures and videos it makes.
import fs from 'node:fs';
import path from 'node:path';
import { BASE, APP, SHOTS, check, open, boot, selectRoute, settle, cameraStill, shot, strayValues, run } from './lib.js';
import { textBoxes, SCENES, NO_BLUR, worstContrast, material, smallControls, sideways } from './glass-measure.js';

const KEEP = process.env.FLY_SHOTS || SHOTS;
fs.mkdirSync(KEEP, { recursive: true });
const cam = (page) => page.evaluate(() => { const c = document.querySelector('.tv').terrainView.getCamera(); return [c.xKm, c.yKm, c.altM]; });
const moved = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) / 1000);
const fly = (page) => page.evaluate(() => { const s = document.querySelector('.v3d').flyover.state; return { open: s.open, mode: s.mode, t: s.t, v: s.v, playing: s.playing, speed: s.speed, part: s.part, step: s.step, blend: Boolean(s.blend), ended: s.ended }; });
const said = (page) => page.locator('.fly__say').innerText();
const scrubTo = (page, v) => page.evaluate((n) => { const e = document.querySelector('.fly__scrub'); e.value = String(n); e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const paneText = (page) => page.locator('.fly-share__pane:not([hidden])').innerText();

/**
 * Whether the words are in the pixels of a saved picture or video frame: each line is drawn again by itself, and the
 * saved pixels under the middle of its strokes are compared with those just round them. The same is done for a
 * line of other words, which must not be found.
 */
const burned = (page, { b64, type, at = 0, routeOn = true }) => page.evaluate(async ({ b64: data, type: mime, at: sec, routeOn: on }) => {
  const C = await import(new URL('./app/capture.js', location.href).href);
  const st = window.__summit.store.get(), f = document.querySelector('.v3d').flyover;
  const blob = await (await fetch(`data:${mime};base64,${data}`)).blob();
  let img, w, h;
  if (mime.startsWith('video')) {
    img = document.createElement('video'); img.muted = true; img.src = URL.createObjectURL(blob);
    await new Promise((r, j) => { img.onloadeddata = r; img.onerror = () => j(new Error('the video does not play')); });
    img.currentTime = sec; await new Promise((r) => { img.onseeked = r; });
    w = img.videoWidth; h = img.videoHeight;
  } else { img = await createImageBitmap(blob); w = img.width; h = img.height; }
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
  const g = mk(); g.drawImage(img, 0, 0, w, h);
  const words = f.video.wordsFor(on), cap = C.layoutCaption(g, w, h, words), got = g.getImageData(0, 0, w, h).data;
  const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, lum = (k) => 0.2126 * lin(got[k]) + 0.7152 * lin(got[k + 1]) + 0.0722 * lin(got[k + 2]);
  const look = (it, text) => {
    const m = mk(); m.font = it.font; m.fillStyle = '#fff'; m.fillText(text, it.x, it.y);
    const size = parseFloat(it.font.match(/([\d.]+)px/)[1]), x0 = Math.max(0, Math.floor(it.x)), y0 = Math.floor(it.y - size), W = Math.ceil(m.measureText(text).width), H = Math.ceil(size * 1.3), d = m.getImageData(x0, y0, W, H).data;
    let ink = 0, ni = 0, out = 0, no = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = d[(y * W + x) * 4 + 3], k = ((y0 + y) * w + x0 + x) * 4;
      if (a > 250) { ink += lum(k); ni++; } else if (a === 0) { out += lum(k); no++; }
    }
    return (ink / ni + 0.05) / (out / no + 0.05);
  };
  const lines = cap.items.filter((i) => i.text.length > 1).map((i) => ({ text: i.text, ratio: look(i, i.text), wrong: look(i, [...i.text].reverse().join('')) }));
  return { w, h, share: cap.share, minPx: cap.minPx, all: lines.map((l) => l.text).join(' '), worst: lines.reduce((a, b) => (b.ratio < a.ratio ? b : a)), confused: lines.filter((l) => l.wrong > l.ratio * 0.75).length, n: lines.length, credits: st.terrain.credits.map((c) => c.text), words };
}, { b64, type, at, routeOn });
function checkBurned(name, r, { route = true } = {}) {
  check(`${name}: every line of words is in the saved pixels, light on dark`, r.worst.ratio >= 4.5 && r.confused === 0 && r.n >= 6, `${r.w} x ${r.h}, ${r.n} lines, worst ${r.worst.ratio.toFixed(1)} on "${r.worst.text.slice(0, 40)}", smallest text ${r.minPx.toFixed(1)} px`);
  const has = (t) => r.all.includes(t), flat = (t) => r.all.replace(/\s+/g, '').includes(t.replace(/\s+/g, ''));
  check(`${name}: they are the name and height, the three notes and the credits as the app has them`, has(r.words.name) && has(r.words.height) && ['Drawn from elevation data, not a photograph', 'Snow drawn from slope, not observed', 'Not for navigation'].every(flat) && r.credits.every(flat) && flat('\u00a9 OpenStreetMap contributors') === route, r.all.slice(0, 160));
}

async function contrast(page, name) {
  const boxes = await textBoxes(page);
  let low = null;
  for (const [label, css] of [['terrain', SCENES.terrain], ['white scene', SCENES['white scene']], ['white scene, no blur', SCENES['white scene'] + NO_BLUR], ['black scene', SCENES['black scene']]]) {
    const r = await worstContrast(page, boxes, css);
    if (!low || r.min < low.min) low = { ...r, label };
  }
  check(`${name}: every text is at least 4.5:1 on the pixels behind it`, low.min >= 4.5 && low.n > 8, `worst ${low.min.toFixed(2)} (${low.label}: ${low.low.map((l) => `"${l.text}" ${l.where} ${l.ratio.toFixed(2)}`).join('; ')})`);
  const m = await material(page), small = await smallControls(page), o = await sideways(page);
  check(`${name}: at most six blurred surfaces, one layer of glass, no words on the bare shell, controls of 44 px, no sideways scroll`, m.blurred <= 6 && m.nested === 0 && m.bare.length === 0 && small.length === 0 && o.over <= 1 && o.wide.length === 0, JSON.stringify({ ...m, small: small.slice(0, 4), ...o }));
}
const inWindow = (page, sel) => page.evaluate((q) => [...document.querySelectorAll(q)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5); }).length, sel);

run('flyover', async (browser) => {
  // ================= desktop: playing =================
  {
    const { page, errors } = await open(browser, { width: 1280, height: 800 });
    await boot(page, 'view3d');
    await cameraStill(page);
    check('the bar offers both flyovers, Play and Save or share', await page.locator('.fly').isVisible() && await page.locator('.fly [data-fly="circle"]').isEnabled() && await page.locator('.fly [data-fly="follow"]').isEnabled() && await page.locator('.fly__play').isVisible() && await page.locator('.fly__share').isVisible());
    await contrast(page, 'At rest, desktop');
    const home = await cam(page);
    await page.click('.fly__play');
    await page.waitForFunction(() => document.querySelector('.v3d').flyover.state.t > 0.005, null, { timeout: 60000 });
    check('Play folds the panels away and leaves the controls, the sample data label and the notes', await page.locator('.v3d__left').isHidden() && await page.locator('.v3d__right').isHidden() && await page.locator('#sample-chip').isVisible() && /not a photograph.*not observed.*Not for navigation.*OpenStreetMap/s.test(await page.locator('.fly__notes').innerText()) && await page.locator('.fly__play').innerText() === 'Pause');
    check('Follow says where the mapped line starts', /^The mapped line starts 660 m from Everest Base Camp\.$/.test(await said(page)), await said(page));
    const a = await cam(page); await settle(page, 1200); const b = await cam(page);
    check('the camera moves', moved(a, b) > 0.01 && moved(home, b) > 1, `${(moved(a, b) * 1000).toFixed(0)} m`);
    // A drag of the map.
    await page.mouse.move(640, 260); await page.mouse.down(); await page.mouse.move(700, 270, { steps: 4 }); await page.mouse.up();
    const p1 = await fly(page); await cameraStill(page); const c = await cam(page); await settle(page, 700);
    check('a drag of the map pauses at once, and the camera stays where it was put', !p1.playing && p1.v === 0 && (await fly(page)).t === p1.t && moved(c, await cam(page)) < 1e-6 && await page.locator('.fly__play').innerText() === 'Play');
    await page.click('.fly__play');
    check('Play after a drag eases back to the path instead of jumping', (await fly(page)).blend && moved(c, await cam(page)) < 0.6);
    await page.waitForFunction(() => !document.querySelector('.v3d').flyover.state.blend, null, { timeout: 60000 });
    await page.keyboard.press('Space'); // the focused button
    await page.waitForFunction(() => document.querySelector('.v3d').flyover.state.v === 0, null, { timeout: 30000 });
    check('the space bar on the button pauses, slowing down first', !(await fly(page)).playing);
    await page.click('.fly [data-speed="2"]');
    check('speed 2 is taken and shown', (await fly(page)).speed === 2 && await page.locator('.fly [data-speed="2"]').getAttribute('aria-pressed') === 'true');
    await scrubTo(page, 520); await settle(page, 500);
    const words = await said(page);
    check('the scrubber moves along the line, and a camp passed is named with its height and status', /^Camp 2 \u00b7 6,400\u20136,500 m \u00b7 position sourced$/.test(words), words);
    check('only the camp being passed and the summit have their names written on the map', await page.evaluate(() => [...document.querySelectorAll('.tv-wp:not([hidden]):not(.is-compact) .tv-wp__name')].map((n) => n.textContent).filter((t) => !/^(Camp 2|Summit)$/.test(t)).length) === 0);
    check('the scrubber says where it is', /km along the mapped line/.test(await page.locator('.fly__scrub').getAttribute('aria-valuetext')));
    const under = await page.evaluate(() => { const n = document.querySelector('.tv-wp[data-wp="c2"] .tv-wp__dot').getBoundingClientRect(), x = n.left + n.width / 2, y = n.top + n.height / 2; return document.elementFromPoint(x, y)?.closest('.fly, .topbar, .strip') === null && x > 0 && x < innerWidth && y > 0 && y < innerHeight; });
    check('the subject is not under a panel', under);
    await contrast(page, 'Flying, desktop');
    await shot(page, '18-flying-desktop.png');
    await scrubTo(page, 1000);
    check('at the end it says that the line ends, and offers to play again', await said(page) === 'The mapped line ends at the summit.' && await page.locator('.fly__play').innerText() === 'Play again');
    await page.click('.fly__done');
    check('Done brings the panels back', await page.locator('.v3d__left').isVisible() && await page.locator('.v3d__right').isVisible() && await page.locator('.fly__scrub').isHidden());

    // The line that breaks, one that stops short, and none.
    await selectRoute(page, 'everest', 'everest-north-col');
    await page.click('.fly__play'); await scrubTo(page, 1000);
    const br = await said(page), piece = page.locator('.fly__piece');
    check('at a break it stops and says so', /breaks here.*nothing is drawn or flown between/.test(br) && (await fly(page)).ended && await piece.innerText() === 'Fly piece 2', br);
    const last = await page.evaluate(() => document.querySelector('.v3d').flyover.state.part);
    await piece.click();
    check('the next piece is a flight of its own', last === 0 && (await fly(page)).part === 1);
    await page.click('.fly__done');
    await selectRoute(page, 'k2', 'k2-abruzzi');
    await page.click('.fly__play'); await scrubTo(page, 1000);
    check('K2: it stops where the line stops, at Camp 1, and says so', /^The mapped line ends 80 m \w+ Camp 1\. Nothing is mapped above that\.$/.test(await said(page)), await said(page));
    await page.click('.fly__done');
    await selectRoute(page, 'makalu', 'makalu-nw-ridge');
    check('without a mapped line Follow is off and says why; Circle still works', await page.locator('.fly [data-fly="follow"]').isDisabled() && await page.locator('.fly__why').innerText() === 'No mapped line for this route' && (await fly(page)).mode === 'circle');
    await page.click('.fly__play');
    await page.waitForFunction(() => document.querySelector('.v3d').flyover.state.t > 0.002, null, { timeout: 60000 });
    check('Circle plays', (await fly(page)).playing);
    await page.keyboard.press('Escape');
    check('Escape ends it', !(await fly(page)).open);
    check('no stray values and no errors', (await strayValues(page)).length === 0 && errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // ================= pictures and video =================
  {
    const { page, errors } = await open(browser, { width: 1280, height: 800 });
    await boot(page, 'view3d');
    await cameraStill(page);
    const before = await cam(page), size0 = await page.evaluate(() => { const c = document.querySelector('.tv__canvas'); return [c.width, c.height]; });
    await page.click('.fly__share');
    await contrast(page, 'Save or share, picture');
    for (const [shape, W, H] of [['16x9', 3840, 2160], ['1x1', 2880, 2880], ['9x16', 2160, 3840]]) {
      await page.click(`.fly-share__pane:not([hidden]) [data-shape="${shape}"]`);
      const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-save="picture"]')]);
      const file = path.join(KEEP, `18-${d.suggestedFilename()}`);
      await d.saveAs(file);
      const buf = fs.readFileSync(file);
      const r = await burned(page, { b64: buf.toString('base64'), type: 'image/jpeg' });
      check(`picture ${shape}: saved at ${W} x ${H}`, r.w === W && r.h === H && d.suggestedFilename() === `summit8000-everest-${shape}.jpg`, `${r.w} x ${r.h}, ${(buf.length / 1e6).toFixed(1)} MB`);
      checkBurned(`picture ${shape}`, r);
      check(`picture ${shape}: the size and format are stated and the picture is shown`, new RegExp(`Saved to your downloads\\. ${W} \u00d7 ${H}, JPEG, `).test(await paneText(page)) && await page.locator('.fly-share__pane:not([hidden]) img').evaluate((i) => i.decode().then(() => i.naturalWidth)) === W);
    }
    await page.click('.fly-share__route');
    const [bare] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-save="picture"]')]);
    checkBurned('picture without the route', await burned(page, { b64: fs.readFileSync(await bare.path()).toString('base64'), type: 'image/jpeg', routeOn: false }), { route: false });
    await page.click('.fly-share__route');
    check('making pictures leaves the map as it was', moved(before, await cam(page)) < 1e-9 && JSON.stringify(size0) === JSON.stringify(await page.evaluate(() => { const c = document.querySelector('.tv__canvas'); return [c.width, c.height]; })));

    await page.click('.fly-share [data-share="link"]');
    await contrast(page, 'Save or share, link');
    await page.click('.fly-share [data-share="picture"]');

    // Hazard areas on: refused without their words, and made with them.
    const hz = await page.evaluate(async () => {
      const C = await import(new URL('./app/capture.js', location.href).href), st = window.__summit.store.get(), tv = document.querySelector('.tv').terrainView, pl = window.__summit && tv.placement;
      const say = (drawn) => C.captionWords({ peak: st.peak, route: st.route, terrain: st.terrain, placement: pl, drawn });
      const plain = say({});
      tv.setHazardCells([{ xKm: 0, yKm: -1, sizeKm: 0.5, kind: 'avalanche', level: 1 }]); tv.setLayers({ hazards: true });
      const shown = tv.drawn();
      const refused = await C.takePicture(tv, { shape: C.SHAPES[0], words: plain, placement: pl }).then(() => null, (e) => e.message);
      const made = await C.takePicture(tv, { shape: C.SHAPES[0], words: say(shown), placement: pl }).then((r) => r.blob.size, (e) => e.message);
      tv.setLayers({ hazards: false }); tv.setHazardCells([]);
      return { shown, refused, made };
    });
    check('hazard areas are refused in a picture without the words that belong to them, and drawn with them', hz.shown.hazards && /would not say/.test(hz.refused) && hz.made > 2000, JSON.stringify(hz));

    // Video through the page: K2 is the shortest line; at double speed 15 seconds.
    await page.click('.fly-share [aria-label="Close"]');
    await selectRoute(page, 'k2', 'k2-abruzzi');
    await page.click('.fly__share');
    await page.click('.fly-share [data-share="video"]');
    await page.click('.fly-share__choices [data-speed="2"]');
    const facts = await page.locator('[data-video="facts"]').innerText();
    check('the length, size and format of the video are stated before it starts', /mapped line, 5\.4 km: 15 seconds, up to 1920 \u00d7 1080, (MP4|WebM) \(/.test(facts), facts);
    await contrast(page, 'Save or share, video');
    await page.click('[data-save="video"]');
    await page.waitForFunction(() => /[1-9]\d* %/.test(document.querySelector('.fly-share__pane:not([hidden])').innerText), null, { timeout: 120000 });
    check('while recording: progress, what is left, and Cancel', await page.locator('.fly-share__bar').isVisible() && /left/.test(await paneText(page)) && await page.locator('.fly-rec canvas').isVisible());
    await shot(page, '18-recording.png');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.waitForFunction(() => /Cancelled\. Nothing was saved\./.test(document.querySelector('.fly-share__pane:not([hidden])').innerText));
    check('Cancel stops it and gives the map back', await page.locator('.fly-rec').count() === 0 && await page.locator('.tv__canvas').isVisible());
    const [vd] = await Promise.all([page.waitForEvent('download', { timeout: 500000 }), page.click('[data-save="video"]')]);
    const vfile = path.join(KEEP, `18-${vd.suggestedFilename()}`);
    await vd.saveAs(vfile);
    const text = await paneText(page), type = vfile.endsWith('mp4') ? 'video/mp4' : 'video/webm';
    check('the format, size and length it produced are stated', /Saved to your downloads\. (MP4|WebM) \([\w.]+\), \d+ \u00d7 \d+, 1[56] seconds, [\d.]+ (MB|kB)\./.test(text), text.replace(/\s+/g, ' ').slice(0, 260));
    const long = await page.locator('.fly-share__pane:not([hidden]) video').evaluate((v) => new Promise((r) => { const go = () => r(v.duration); if (v.readyState) go(); else v.onloadedmetadata = go; }));
    check('the video lasts as long as it said', !Number.isFinite(long) || Math.abs(long - 15.6) < 1.5, `${long} s`);
    checkBurned('video 16x9', await burned(page, { b64: fs.readFileSync(vfile).toString('base64'), type, at: 8 }));
    // The other two shapes through the same recorder, cut short.
    for (const shape of ['1x1', '9x16']) {
      const v = await page.evaluate(async (id) => {
        const C = await import(new URL('./app/capture.js', location.href).href), f = document.querySelector('.v3d').flyover, words = f.video.wordsFor(true), s = C.shapeOf(id);
        const r = await C.recordVideo({ sizes: C.sizesFor(C.measurer(), s, 'video', words), seconds: 1.2, hold: 0.2, make: (w, h) => f.video.sceneFor(w, h, words, 1.2) });
        const b = new Uint8Array(await r.blob.arrayBuffer()); let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192));
        return { b64: btoa(t), type: r.blob.type, w: r.width, h: r.height };
      }, shape);
      fs.writeFileSync(path.join(KEEP, `18-short-${shape}.${v.type.includes('mp4') ? 'mp4' : 'webm'}`), Buffer.from(v.b64, 'base64'));
      const r = await burned(page, { b64: v.b64, type: v.type, at: 0.6 });
      check(`video ${shape}: the shape is right`, Math.abs(r.w / r.h - (shape === '1x1' ? 1 : 9 / 16)) < 0.01, `${r.w} x ${r.h}`);
      checkBurned(`video ${shape}`, r);
    }
    // What a fast machine does: a scene that takes no time to draw is recorded as it plays.
    const quick = await page.evaluate(async () => {
      const C = await import(new URL('./app/capture.js', location.href).href);
      const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); return { canvas: c, draw(t) { g.fillStyle = `hsl(${t * 90}, 60%, 50%)`; g.fillRect(0, 0, w, h); }, close() {} }; };
      const r = await C.recordVideo({ sizes: [[320, 180]], seconds: 2, hold: 0.2, make });
      const v = document.createElement('video'); v.src = URL.createObjectURL(r.blob);
      await new Promise((d) => { v.onloadedmetadata = d; });
      return { slow: r.slow, w: v.videoWidth, d: v.duration };
    });
    check('a machine that keeps up is recorded in real time, at the full size', !quick.slow && quick.w === 320 && (!Number.isFinite(quick.d) || Math.abs(quick.d - 2.2) < 0.7), JSON.stringify(quick));
    check('no errors while saving', errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // ================= a browser that cannot record =================
  {
    const { page } = await open(browser, { width: 1280, height: 800, init: () => { delete window.MediaRecorder; } });
    await boot(page, 'view3d');
    await page.click('.fly__share'); await page.click('.fly-share [data-share="video"]');
    check('a browser that cannot record says so', /cannot record video.*Pictures still work/.test(await paneText(page)) && await page.locator('[data-save="video"]').count() === 0);
    await page.context().close();
  }

  // ================= links =================
  {
    const { page, context, errors } = await open(browser, { width: 1280, height: 800 });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await boot(page, 'view3d');
    await selectRoute(page, 'manaslu', 'manaslu-ne-face');
    await cameraStill(page);
    await page.evaluate(() => { document.querySelector('.tv').terrainView.setCamera({ position: { xKm: 6, yKm: 5, altM: 8200 }, target: { xKm: 0, yKm: 0, altM: 7600 } }); const e = document.querySelector('#v3d-time'); e.value = '1000'; e.dispatchEvent(new Event('input')); });
    await page.click('.v3d__routebtn');
    const linkNow = async () => { await page.click('.fly__share'); await page.click('.fly-share [data-share="link"]'); const v = await page.inputValue('#fly-link'); return v; };
    const link = await linkNow();
    await page.click('[data-save="link"]');
    check('Copy link puts it on the clipboard', await page.evaluate(() => navigator.clipboard.readText()) === link && /Copied/.test(await paneText(page)), link);
    await page.click('.fly-share [aria-label="Close"]');
    // Everything personal the page can hold, filled in; and the link again.
    await page.evaluate(() => {
      const s = window.__summit.store, st = s.get(), who = 'Ada Lovelace';
      localStorage.setItem('summit8000.names', who);
      const mark = (o) => ({ ...o, name: who, note: who });
      s.set({
        scenario: { ...st.scenario, members: (st.scenario.members ?? []).map(mark), log: [{ time: st.now, text: `${who} turns back` }], decisions: [who], team: who, tracker: { url: `https://share.garmin.com/${who}` }, importedTracks: [{ name: who, points: [[28.5, 84.5]] }] },
        importedFixes: [{ id: who, lat: 28.5, lon: 84.5 }], planDraft: { climber: who, note: who }, plan: { who }, showNames: true, selectedMemberId: 'climber-b', thresholdKmh: 41.5, weatherSeries: { source: who }, sampleData: false,
      });
    });
    const full = await linkNow();
    check('a team, log, tracker, plan, imported tracks and the names setting change nothing in the link', full === link && !/ada|lovelace|garmin|climber|41\.5|names/i.test(full), full);
    await page.click('.fly-share [aria-label="Close"]');
    // Opened somewhere else.
    const other = await open(browser, { width: 1280, height: 800 });
    await other.page.goto(link);
    await other.page.evaluate(() => window.__summit.ready);
    await cameraStill(other.page);
    const got = await other.page.evaluate(() => { const st = window.__summit.store.get(), v = document.querySelector('.tv').terrainView.getView(); return { route: st.route.id, view: v, time: document.querySelector('.v3d__timeout').textContent, line: document.querySelector('.v3d__routebtn').getAttribute('aria-pressed'), layer: st.layers.route, left: st.sharedView ?? null }; });
    check('opening it gives the same peak, camera, layers and time of day', got.route === 'manaslu-ne-face' && Math.hypot(got.view.position.xKm - 6, got.view.position.yKm - 5, (got.view.position.altM - 8200) / 1000) < 0.01 && /^16:40/.test(got.time) && got.line === 'false' && got.layer === false && got.left === null, JSON.stringify(got));
    await other.page.evaluate(() => { location.hash = '#view3d-k2-abruzzi'; });
    await other.page.waitForFunction(() => window.__summit.store.get().route.id === 'k2-abruzzi' && document.querySelector('.fly'));
    check('the short form opens the peak, the route and the view', await other.page.evaluate(() => document.getElementById('view').dataset.view) === 'view3d');
    await selectRoute(other.page, 'everest', 'everest-south-col');
    check('once another route is chosen the address no longer names the old one', await other.page.evaluate(() => location.hash) === '#/view3d');
    const bad = await open(browser, { width: 1280, height: 800 });
    await bad.page.goto(`${APP}#/view3d?p=k2&r=%3Cimg%20src=x%20onerror=alert(1)%3E&cam=1,2,<b>,4,5,6&t=9999&w=<script>&c=evil,1&at=<i>,1,1,20`);
    await bad.page.evaluate(() => window.__summit.ready); await cameraStill(bad.page);
    check('a link with bad values opens the peak it can, and ignores the rest', await bad.page.evaluate(() => { const st = window.__summit.store.get(); return st.route.id === 'k2-abruzzi' && !st.cloudLook && !st.weatherScenario && !document.querySelector('#view img, #view script'); }) && bad.errors.length === 0, bad.errors.join(' | '));
    check('no errors with links', errors.length === 0 && other.errors.length === 0, [...errors, ...other.errors].join(' | '));
    await bad.context.close(); await other.context.close(); await context.close();
  }

  // ================= a frame that may not save =================
  {
    const { page, errors } = await open(browser, { width: 1280, height: 800, allow: [/sandboxed|allow-downloads|Permissions policy|clipboard/i] });
    await page.route('**/framed.html', (r) => r.fulfill({ contentType: 'text/html', body: `<body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="${APP}#/view3d" style="border:0;width:100vw;height:100vh"></iframe>` }));
    let downloads = 0;
    page.on('download', () => { downloads += 1; });
    await page.goto(`${BASE}framed.html`);
    const app = await (await page.waitForSelector('iframe')).contentFrame();
    await app.waitForFunction(() => window.__summit?.ready); await app.evaluate(() => window.__summit.ready);
    await app.click('.fly__share');
    const blocked = 'Saving is blocked in this view. Open the tool on your own computer to save.';
    const pane = () => app.locator('.fly-share__pane:not([hidden])').innerText();
    check('a frame that may not save says so on the control before anything is pressed', (await pane()).includes(blocked) && await app.locator('[data-save="picture"]').innerText() === 'Show the picture here' && await app.locator('[data-save="picture"]').getAttribute('aria-describedby') === 'fly-block-pic');
    await app.click('[data-save="picture"]');
    await app.waitForSelector('.fly-share__pane:not([hidden]) img', { timeout: 120000 });
    check('there the picture is shown to press and hold, and nothing claims to have been saved', await app.locator('.fly-share__pane:not([hidden]) img').evaluate((i) => i.decode().then(() => i.naturalWidth)) === 3840 && /press and hold/.test(await pane()) && !/Saved/.test(await pane()) && downloads === 0);
    await app.click('.fly-share [data-share="video"]');
    check('the video says the same', (await pane()).includes(blocked));
    await app.click('.fly-share [data-share="link"]');
    const t = await pane();
    check('there the link is the short form, and what it does not keep is said', await app.locator('#fly-link').inputValue() === '#view3d-everest-south-col' && /does not keep the camera, the layers, the time of day or the weather/.test(t), t.replace(/\s+/g, ' '));
    check('no errors in the frame', errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // ================= less motion =================
  {
    const { page, errors } = await open(browser, { width: 1280, height: 800, reducedMotion: 'reduce' });
    await boot(page, 'view3d');
    await cameraStill(page);
    const a = await cam(page);
    check('less motion: steps are offered in place of Play', await page.locator('.fly__play').innerText() === 'Step through');
    await page.click('.fly__play');
    await page.waitForFunction(() => document.querySelector('.v3d').flyover.state.step === 0);
    const b = await cam(page); await settle(page, 900); const c = await cam(page);
    check('less motion: the camera goes to the first view at once and then stands still', moved(a, b) > 1 && moved(b, c) < 1e-9 && /^View 1 of \d+\. The mapped line starts/.test(await said(page)) && await page.locator('.fly__scrub').isHidden() && await page.locator('.fly [data-speed="1"]').isHidden(), await said(page));
    await page.click('[aria-label="Next view"]'); await settle(page, 300);
    const d = await cam(page); await settle(page, 600);
    check('less motion: Next goes to the next camp', moved(c, d) > 0.3 && moved(d, await cam(page)) < 1e-9 && /^View 2 of \d+\. Camp 1 \u00b7 .*position sourced/.test(await said(page)), await said(page));
    await contrast(page, 'Steps, desktop');
    check('no errors with less motion', errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // ================= phones =================
  for (const [w, h] of [[390, 844], [375, 667]]) {
    const { page, errors } = await open(browser, { width: w, height: h });
    await boot(page, 'view3d');
    await cameraStill(page);
    const name = `${w} x ${h}`;
    check(`${name}: Fly and Share stand over the sheet`, await page.locator('.fly-chip').count() === 2 && await page.locator('.fly-chip').first().isVisible() && await inWindow(page, '.fly-chip') === 0);
    await page.click('.fly-chip >> nth=0'); await page.click('.fly__play');
    await page.waitForFunction(() => document.querySelector('.v3d').flyover.state.t > 0, null, { timeout: 60000 });
    await scrubTo(page, 520); await settle(page, 500);
    check(`${name}: the sheet is away; controls, sample label and notes are in view`, await page.locator('.sheet').isHidden() && await page.locator('#sample-chip').isVisible() && await page.locator('.fly__notes').isVisible() && await inWindow(page, '.fly, .fly button') === 0);
    const free = await page.evaluate(() => document.querySelector('.fly').getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('.topbar__status, .topbar__where')].map((e) => e.getBoundingClientRect().bottom)));
    check(`${name}: at least 35 % of the height is left to the mountain`, free / h > 0.35, `${Math.round(free)} px`);
    await contrast(page, `Flying, ${name}`);
    await shot(page, `18-flying-${w}.png`);
    await page.click('.fly__share'); await settle(page, 300);
    check(`${name}: the save panel is whole inside the window`, await inWindow(page, '.fly-share') === 0);
    await contrast(page, `Save or share, ${name}`);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    check(`${name}: Escape closes the panel, then the flyover, and focus goes back`, !(await fly(page)).open && await page.evaluate(() => document.activeElement?.classList.contains('fly-chip')));
    check(`${name}: no errors`, errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // ================= in a 3D host =================
  {
    const { page, errors } = await open(browser, { width: 1600, height: 1000 });
    await page.goto(`${BASE}summit8000/app/embed/mock-host.html?layout=overlay`);
    let app = null;
    for (let i = 0; i < 100 && !app; i++) { app = page.frames().find((f) => f.url().includes('embed=overlay')); await settle(page, 100); }
    await app.waitForFunction(() => window.__summit?.store.get().viewerPresent === true, null, { timeout: 60000 });
    await app.evaluate(() => { location.hash = '#/view3d'; });
    await app.waitForSelector('.fly', { timeout: 30000 });
    check('3D host: the flyover is offered', await app.locator('.fly__play').isVisible());
    const hostCam = () => page.evaluate(() => JSON.stringify(window.__mockHost.model.state.camera));
    await app.click('.fly__play');
    await app.waitForFunction(() => document.querySelector('.v3d').flyover.state.t > 0.002, null, { timeout: 90000 });
    const seen = await page.evaluate(() => new Promise((r) => { const m = window.__mockHost.model; let last = null, n = 0; const t0 = performance.now(); const go = () => { const c = JSON.stringify(m.state.camera); if (c !== last) { n++; last = c; } if (performance.now() - t0 < 3000) requestAnimationFrame(go); else r(n / 3); }; go(); }));
    check('3D host: its camera is driven with camera messages, at most 20 a second', seen > 2 && seen <= 21, `${seen.toFixed(1)} a second`);
    check('3D host: the terrain was read first, so that the camera keeps above the ground', await app.evaluate(() => Boolean(document.querySelector('.v3d').flyover.state.ground)) && await app.locator('canvas').count() === 0);
    await page.evaluate(() => { document.getElementById('send-camera').click(); });
    await app.waitForFunction(() => !document.querySelector('.v3d').flyover.state.playing, null, { timeout: 10000 });
    const after = await hostCam(); await settle(page, 700);
    check('3D host: moving the camera there pauses the flyover', after === await hostCam());
    await app.click('.fly__share');
    check('3D host: a link can be copied; pictures are said to be the host\u2019s', await app.locator('#fly-link').isVisible() && await app.locator('[data-save="picture"]').count() === 0 && /host draws this picture/.test(await app.locator('.fly-share').innerText()));
    check('3D host: no errors', errors.length === 0, errors.join(' | '));
    await page.context().close();
  }
});
