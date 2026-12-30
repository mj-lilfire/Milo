// The route as a GPX file, and a track of the user's own: drawn, labelled, kept in this browser only.
import fs from 'node:fs';
import path from 'node:path';
import { BASE, APP, SHOTS, check, open, boot, selectRoute, settle, cameraStill, shot, strayValues, run } from './lib.js';
import { textBoxes, SCENES, NO_BLUR, worstContrast, material, smallControls, sideways } from './glass-measure.js';
import { burned, checkBurned } from './burned.js';

const gpxFile = (name, buffer) => ({ name, mimeType: 'application/gpx+xml', buffer: Buffer.from(buffer) });
const walk = (lat, lon, name = 'My walk') => `<?xml version="1.0"?><gpx version="1.1"><trk><name>${name}</name><trkseg>${Array.from({ length: 300 }, (_, i) => `<trkpt lat="${lat - 0.05 + i * 0.0003}" lon="${lon - 0.04 + Math.sin(i / 20) * 0.008 + i * 0.0001}"><time>2024-05-01T00:00:00Z</time></trkpt>`).join('')}</trkseg></trk></gpx>`;
const pane = (page) => page.locator('.fly-share__pane:not([hidden])');
const openGpx = async (page) => { if (await page.locator('.fly-share').isHidden()) await page.locator('.fly__share:visible, .fly-chip:has-text("Share"):visible').first().click(); await page.click('.fly-share [data-share="gpx"]'); };
async function contrast(page, name) {
  const boxes = await textBoxes(page);
  let low = null;
  for (const css of [SCENES.terrain, SCENES['white scene'] + NO_BLUR, SCENES['black scene']]) { const r = await worstContrast(page, boxes, css); if (!low || r.min < low.min) low = r; }
  check(`${name}: every text is at least 4.5:1`, low.min >= 4.5, `worst ${low.min.toFixed(2)}: ${low.low.map((l) => `"${l.text}" ${l.ratio.toFixed(2)}`).join('; ')}`);
  const m = await material(page), small = await smallControls(page), o = await sideways(page);
  check(`${name}: at most six blurred surfaces, controls of 44 px, no sideways scroll`, m.blurred <= 6 && m.nested === 0 && m.bare.length === 0 && small.length === 0 && o.over <= 1 && o.wide.length === 0, JSON.stringify({ ...m, small: small.slice(0, 4), ...o }));
}

run('GPX', async (browser) => {
  // ================= export and import =================
  {
    const { page, context, errors } = await open(browser, { width: 1280, height: 800 });
    const sent = [];
    page.on('request', (r) => { if (r.method() !== 'GET' || !r.url().startsWith(BASE)) if (!/^(blob|data):/.test(r.url())) sent.push(`${r.method()} ${r.url()}`); });
    await boot(page, 'view3d');
    await selectRoute(page, 'k2', 'k2-abruzzi');
    await cameraStill(page);
    await openGpx(page);
    check('GPX: what the file holds and leaves out is said', /The mapped line in 1 piece, and 3 placed waypoints.*Left out, no source: Camp 4, The Bottleneck\..*Not for navigation/s.test(await pane(page).innerText()), (await pane(page).innerText()).replace(/\s+/g, ' ').slice(0, 260));
    const save = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-save="gpx"]')]); return [d.suggestedFilename(), fs.readFileSync(await d.path(), 'utf8')]; };
    const [name, plain] = await save();
    await page.click('.fly-share__pane:not([hidden]) .fly-share__route');
    const [, full] = await save();
    const xml = (t) => page.evaluate((x) => { const d = new DOMParser().parseFromString(x, 'application/xml'); return { bad: Boolean(d.querySelector('parsererror')), wpt: [...d.querySelectorAll('wpt > name')].map((n) => n.textContent), segs: d.querySelectorAll('trkseg').length, license: d.querySelector('license')?.textContent }; }, t);
    const a = await xml(plain), b = await xml(full);
    check('GPX: the file saved is sound, with the licence, and no waypoint without a source', name === 'summit8000-k2-abruzzi.gpx' && !a.bad && a.segs === 1 && a.wpt.length === 3 && /Mapped route ends 80 m beyond Camp 1/.test(plain) && /opendatacommons/.test(a.license), JSON.stringify(a));
    check('GPX: they are put in, marked, when asked for', !b.bad && b.wpt.length === 5 && b.wpt.filter((t) => / \(no source\)$/.test(t)).length === 2, JSON.stringify(b.wpt));
    fs.writeFileSync(path.join(SHOTS, `21-${name}`), plain);

    const peak = await page.evaluate(() => { const p = window.__summit.store.get().peak; return { lat: p.lat, lon: p.lon }; });
    const link = async () => { await page.click('.fly-share [data-share="link"]'); const v = await page.inputValue('#fly-link'); await openGpx(page); return v; };
    const input = page.locator('.fly-share input[type="file"]'), before = await link();
    const give = async (n, t) => { await input.setInputFiles(gpxFile(n, t)); await page.waitForFunction(() => !/Reading/.test(document.querySelector('.fly-share__pane:not([hidden])').innerText)); return (await pane(page).innerText()).replace(/\s+/g, ' '); };
    const drawn = () => page.evaluate(() => Number(document.querySelector('.tv').dataset.importedTrack ?? 0));
    check('import: a file that is not GPX, one with a document type and one that is too large are refused in words', /not a GPX file/.test(await give('a.gpx', '<html></html>')) && /document type/.test(await give('a.gpx', `<!DOCTYPE g [<!ENTITY a "b">]>${walk(1, 1)}`)) && /larger than 10 MB/.test(await give('a.gpx', 'x'.repeat(10e6 + 10))) && await drawn() === 0);
    check('import: a track far away is not drawn, and that is said', /not at K2: its nearest point is [\d,]+ km from the summit/.test(await give('a.gpx', walk(45.8, 6.8))) && await drawn() === 0);
    const text = await give('a.gpx', walk(peak.lat, peak.lon, '&lt;img src=x onerror=alert(1)&gt; Ada'));
    check('import: a track here is drawn, named as plain text and said to be kept', await drawn() === 1 && /Imported track: not checked\..*<img src=x onerror=alert\(1\)> Ada.*Its nearest point is .* from the summit\..*Kept in this browser/.test(text) && await page.locator('#view img').count() === 0, text.slice(-330));
    check('import: it stays labelled on the map', await page.locator('.fly-track').isVisible() && /Imported track: not checked/i.test(await page.locator('.fly-track').innerText()));
    await contrast(page, 'With an imported track');
    const noCam = (t) => t.replace(/&cam=[^&]*/, '');
    const after = await link();
    check('import: nothing of it is in the link; only the camera has turned to it', noCam(after) === noCam(before) && /&cam=(-?[\d.]+,){5}-?[\d.]+&/.test(after), after);
    check('import: the whole track is brought into view', await page.evaluate(() => { const tv = document.querySelector('.tv').terrainView, v = tv.getView(); return Math.hypot(v.position.xKm, v.position.yKm) < 45 && v.position.altM < 35000; }));
    await page.click('.fly-share [data-share="picture"]');
    const [pd] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click('[data-save="picture"]')]);
    await pd.saveAs(path.join(SHOTS, '21-k2-with-track.jpg'));
    const read = await burned(page, { b64: fs.readFileSync(path.join(SHOTS, '21-k2-with-track.jpg')).toString('base64'), type: 'image/jpeg' });
    checkBurned('picture with an imported track', read);
    check('import: the label is read back from the pixels of the picture', /Imported track: not checked \(white dashes\)/.test(read.all), read.all.slice(0, 260));
    const said = await page.evaluate(async () => { const C = await import(new URL('./app/capture.js', location.href).href), f = document.querySelector('.v3d').flyover, tv = document.querySelector('.tv').terrainView; const w = f.video.wordsFor(true); let refused = ''; try { C.assertSaid({ ...w, notes: w.notes.filter((n) => !/Imported/.test(n)) }, tv.drawn(), tv.placement); } catch (e) { refused = e.message; } return { notes: w.notes, refused }; });
    check('import: a picture carries the label, and is refused without it', said.notes.includes('Imported track: not checked (white dashes)') && /Imported track/.test(said.refused), JSON.stringify(said));
    await page.click('.fly-share [aria-label="Close"]');
    await settle(page, 400); await shot(page, '21-track-desktop.png');
    await page.click('.fly__play'); await page.waitForFunction(() => document.querySelector('.v3d').flyover.state.open);
    check('import: the label stays while flying', await page.locator('.fly-track').isVisible());
    await page.click('.fly__done');
    // Another peak, and back; then a new page of the same browser.
    await selectRoute(page, 'everest', 'everest-south-col');
    check('import: it is not shown on another peak', await drawn() === 0 && await page.locator('.fly-track').isHidden());
    await page.reload(); await page.evaluate(() => window.__summit.ready); await selectRoute(page, 'k2', 'k2-abruzzi'); await cameraStill(page);
    check('import: it is there again after a reload, with its label', await drawn() === 1 && await page.locator('.fly-track').isVisible());
    await page.click('[aria-label="Remove the imported track"]');
    check('import: Remove takes it off the map and out of the browser', await drawn() === 0 && await page.locator('.fly-track').isHidden() && await page.evaluate(() => Object.keys(localStorage).filter((k) => /importedTrack/.test(k)).length) === 0);
    check('import: nothing was sent anywhere', sent.length === 0, sent.join(' | '));
    check('no errors, no stray values', errors.length === 0 && (await strayValues(page)).length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= phone =================
  for (const [w, h] of [[390, 844], [375, 667]]) {
    const { page, errors } = await open(browser, { width: w, height: h });
    await boot(page, 'view3d'); await cameraStill(page);
    await openGpx(page);
    const p = await page.evaluate(() => { const q = window.__summit.store.get().peak; return [q.lat, q.lon]; });
    await page.locator('.fly-share input[type="file"]').setInputFiles(gpxFile('a.gpx', walk(...p)));
    await page.waitForSelector('.fly-track', { state: 'attached' });
    await contrast(page, `GPX, ${w} x ${h}`);
    await page.click('.fly-share [aria-label="Close"]'); await settle(page, 400);
    const free = await page.evaluate(() => { const r = [...document.querySelectorAll('.fly-track, .fly-chip, .strip summary')].map((e) => e.getBoundingClientRect()); return r.every((a) => a.width > 0 && a.left >= 0 && a.right <= innerWidth) && !r.some((a, i) => r.some((b, j) => i < j && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1)); });
    check(`${w} x ${h}: the label, the two buttons and Sources stand clear of each other over the sheet`, free);
    await shot(page, `21-track-${w}.png`);
    check(`${w} x ${h}: no errors`, errors.length === 0, errors.join(' | '));
    await page.context().close();
  }

  // ================= a frame that may not save =================
  {
    const { page } = await open(browser, { width: 1280, height: 800, allow: [/./] });
    await page.route('**/framed.html', (r) => r.fulfill({ contentType: 'text/html', body: `<body style="margin:0"><iframe sandbox="allow-scripts allow-same-origin" src="${APP}#/view3d" style="border:0;width:100vw;height:100vh"></iframe>` }));
    await page.goto(`${BASE}framed.html`);
    const app = await (await page.waitForSelector('iframe')).contentFrame();
    await app.waitForFunction(() => window.__summit?.ready); await app.evaluate(() => window.__summit.ready);
    await app.click('.fly__share'); await app.click('.fly-share [data-share="gpx"]'); await app.click('[data-save="gpx"]');
    check('where saving is blocked it is said, and the file is shown as text to copy', /Saving is blocked in this view/.test(await app.locator('.fly-share__pane:not([hidden])').innerText()) && /^<\?xml/.test(await app.locator('.fly-share__gpx').inputValue()));
    await page.context().close();
  }
});
