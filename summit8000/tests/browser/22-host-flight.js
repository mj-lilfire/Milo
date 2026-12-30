// Smooth flyovers in a 3D host (unreal/EMBED.md, section 11), against the mock host, which flies as the C++ does:
// the path goes out once, the page follows the host's word, and every way a flight can end is said in words.
// FLIGHT_SHOTS=<folder> keeps pictures.
import path from 'node:path';
import { BASE, SHOTS, check, open, settle, strayValues, run } from './lib.js';
import { textBoxes, SCENES, worstContrast, material, smallControls } from './glass-measure.js';

const until = async (fn, ms = 40000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 60)); } };
async function start(browser, query = '', opts = {}) {
  const { page, context, errors } = await open(browser, { width: 1600, height: 900, ...opts });
  await page.goto(`${BASE}summit8000/app/embed/mock-host.html?layout=overlay&view=view3d&route=everest-south-col${query}`);
  const app = await until(() => page.frames().find((f) => f.url().includes('embed=overlay')));
  await app.waitForFunction(() => window.__summit); await app.evaluate(() => window.__summit.ready);
  await app.waitForFunction(() => document.querySelector('.v3d') && !document.documentElement.dataset.cover && window.__summit.store.get().viewerPresent === true, null, { timeout: 60000 });
  return { page, context, errors, app };
}
const host = (page, n = 0) => page.evaluate((i) => { const h = window.__mockHosts[i]; return { state: h.flight.state, reason: h.flight.reason, t: h.flight.t, speed: h.flight.speed, id: h.flight.id, peak: h.flight.peakId, closed: h.flight.closed, fov: h.flight.fov, sent: h.model.flights.map((f) => [f.action, f.poses?.length ?? 0, f.fromT ?? null, f.id]) }; }, n);
const bar = (app) => app.evaluate(() => { const s = document.querySelector('.v3d')?.flyover?.state; return s && { open: s.open, playing: s.playing, t: s.t, ended: s.ended, seconds: s.path?.seconds ?? null, says: document.querySelector('.fly__say').textContent, play: document.querySelector('.fly__play').textContent, slider: Number(document.querySelector('.fly__scrub').value), left: [...document.querySelectorAll('.fly__ended:not([hidden])')].map((n) => n.textContent).join(' ') }; });
const says = (app, re) => app.waitForFunction((r) => new RegExp(r).test(document.querySelector('.fly__say')?.textContent ?? ''), re, { timeout: 40000 }).then(() => true, () => false);
const scrubTo = (app, v) => app.evaluate((n) => { const e = document.querySelector('.fly__scrub'); e.value = String(n); e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const flying = (page, n = 0) => until(async () => (await host(page, n)).state === 'playing');
const close = (a, b, by) => Math.abs(a - b) <= by;

run('flight in a 3D host', async (browser) => {
  // ================= play, pause, speed, place, the end =================
  {
    const { page, context, errors, app } = await start(browser, '&lift=140', { width: 2040, height: 1000 });
    check('nothing is sent before a press', (await host(page)).sent.length === 0);
    await app.click('.fly__play');
    await flying(page); await says(app, 'mapped line starts');
    let h = await host(page), b = await bar(app);
    check('Play sends the whole path once, named, with the page\u2019s lens', h.sent.length === 1 && h.sent[0][0] === 'play' && h.sent[0][1] >= 30 && h.peak === 'everest' && h.fov === 38 && h.closed === false && /^follow-everest-south-col-/.test(h.id), JSON.stringify(h.sent));
    check('the panels fold, and the controls, the sample label and the notes stay', await app.locator('.v3d__left').isHidden() && await app.locator('.v3d__right').isHidden() && await app.locator('#sample-chip').isVisible() && /not a photograph.*not observed.*Not for navigation/s.test(await app.locator('.fly__notes').innerText()) && b.play === 'Pause');
    await until(async () => (await host(page)).t > 3);
    h = await host(page); b = await bar(app);
    check('the scrubber follows the host', close(b.t * b.seconds, h.t, 1.2) && b.slider > 0, `${(b.t * b.seconds).toFixed(1)} s and ${h.t.toFixed(1)} s`);
    check('no camera is sent beside the flight, and a path lifted by the host is no trouble', h.state === 'playing' && (await app.evaluate(() => window.__summit.store.get().camera.altM)) > 0 && !/stopp|not/.test(b.says), b.says);
    // The page is in a frame: styles go into it, and the picture is cut to it.
    const frame = await page.locator('iframe').boundingBox(), inside = { addStyleTag: (o) => app.addStyleTag(o), evaluate: (...a) => app.evaluate(...a), waitForTimeout: (ms) => page.waitForTimeout(ms), screenshot: () => page.screenshot({ clip: frame }) };
    const boxes = await textBoxes(app), low = await worstContrast(inside, boxes, SCENES['white scene']);
    check('every word of the page can be read over a white mountain', low.min >= 4.5 && low.n > 8, `${low.min.toFixed(2)}: ${low.low.map((q) => `"${q.text}" ${q.ratio.toFixed(2)}`).join('; ')}`);
    const m = await material(app), small = await smallControls(app);
    check('no glass in glass, no words on the bare shell, controls of 44 px', m.nested === 0 && m.bare.length === 0 && small.length === 0, JSON.stringify({ ...m, small }));
    await page.screenshot({ path: path.join(process.env.FLIGHT_SHOTS || SHOTS, '22-flying.png') });
    await app.click('.fly__play');
    await until(async () => (await host(page)).state === 'paused');
    h = await host(page); await settle(page, 500); b = await bar(app);
    check('Pause holds it, under the same name and without the poses', h.state === 'paused' && h.sent.at(-1)[0] === 'pause' && h.sent.at(-1)[1] === 0 && h.sent.at(-1)[3] === h.sent[0][3] && !b.playing && close(b.t * b.seconds, h.t, 0.4), JSON.stringify(h.sent));
    await app.click('.fly [data-speed="2"]');
    await until(async () => (await host(page)).speed === 2);
    check('the speed goes out, and it stays paused', (await host(page)).state === 'paused');
    await scrubTo(app, 520);
    check('the scrubber sets the place, and the camp there is named with its status', await says(app, '^Camp 2 \u00b7 6,400\u20136,500 m \u00b7 position sourced$') && await until(async () => close((await host(page)).t, 29.6, 1)), (await bar(app)).says);
    await app.click('.fly__play'); await flying(page);
    const t0 = (await host(page)).t; await settle(page, 1500); const t1 = (await host(page)).t;
    check('Play goes on from there, at double speed', t1 - t0 > 1.8 && t0 > 28, `${t0.toFixed(1)} to ${t1.toFixed(1)} s`);
    check('Camp 3 is named as the host passes it', await says(app, '^Camp 3 '));
    check('at the end it says that the line ends', await says(app, 'The mapped line ends at the summit') && (await bar(app)).play === 'Play again' && (await host(page)).state === 'ended');
    await app.click('.fly__play'); await flying(page);
    check('Play again starts from the beginning', (await host(page)).t < 6 && (await host(page)).sent.every((s, i) => i === 0 || s[1] === 0));
    await app.click('.fly__done');
    check('Done stops it and brings the panels back', await until(async () => (await host(page)).state === 'stopped') && (await host(page)).reason === 'page' && await app.locator('.v3d__left').isVisible());

    // Round the peak: until it is stopped.
    await app.click('.fly [data-fly="circle"]'); await app.click('.fly__play'); await flying(page);
    h = await host(page);
    check('Circle goes out as a closed flight, and the page says that it goes on', h.closed && h.sent.at(-1)[1] === 41 && await says(app, 'until you stop it'), JSON.stringify(h.sent.at(-1)));
    await scrubTo(app, 990); await app.click('.fly__play'); await until(async () => (await host(page)).t < 10 && (await host(page)).state === 'playing');
    b = await bar(app);
    check('it goes round past its start', b.playing && !b.ended && b.t < 0.3, JSON.stringify(b));

    // The person at the mountain.
    await page.evaluate(() => window.__mockHost.touch());
    check('a click on the mountain stops it, and the page says so', await says(app, 'camera was moved in the 3D host') && (await bar(app)).play === 'Play');
    await settle(page, 400);
    check('the page leaves the camera alone then', (await host(page)).reason === 'user');
    await app.click('.fly__play');
    check('Play takes it up again from that place', await flying(page) && (await bar(app)).playing);
    await app.click('.fly__share');
    check('saving pictures stays with the host', await app.locator('#fly-link').isVisible() && await app.locator('[data-save="picture"]').count() === 0 && await until(async () => (await host(page)).state === 'paused'));
    check('no errors, no stray values', errors.length === 0 && (await strayValues(app)).length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= the host goes, and comes back =================
  {
    const { page, context, errors, app } = await start(browser);
    await app.click('.fly__play'); await until(async () => (await host(page)).t > 4);
    await page.evaluate(() => window.__mockHost.leave());
    check('a host that falls silent: said within seconds, and the page does not fly on alone', await says(app, 'not answering') && (await bar(app)).t * 57 < 8, (await bar(app)).says);
    check('once it is gone: said, and Play is off', await says(app, '3D host has gone') && await app.locator('.fly__play').isDisabled() && await app.locator('.fly').isVisible(), (await bar(app)).says);
    await page.evaluate(() => window.__mockHost.comeBack());
    check('a host started anew: said', await says(app, '3D host is there again') && await app.locator('.fly__play').isEnabled());
    const n = (await host(page)).sent.length;
    await settle(page, 600); check('nothing is sent to it without a press', (await host(page)).sent.length === n);
    await app.click('.fly__play'); await flying(page);
    const h = await host(page);
    check('Play sends it the whole flight again, under a new name, from the same place', h.sent.at(-1)[1] > 30 && h.sent.at(-1)[2] > 3 && h.sent.at(-1)[3] !== h.sent[0][3], JSON.stringify(h.sent));
    // It restarts so fast that the page never missed it.
    await page.evaluate(() => { const m = window.__mockHost; m.leave(); m.comeBack(); });
    check('a host that restarts in mid-flight is sent the flight again and goes on', await until(async () => { const q = await host(page); return q.state === 'playing' && q.t > 4 && q.sent.length > h.sent.length; }));
    check('no errors', errors.length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= refusals, another peak, another view =================
  {
    const { page, context, errors, app } = await start(browser);
    await page.evaluate(() => { const f = window.__mockHost.flight, real = f.receive; f.receive = function (p) { real.call(this, p.poses ? { ...p, poses: p.poses.slice(0, 1) } : p); }; window.__mend = () => { delete f.receive; }; });
    await app.click('.fly__play');
    check('a list the host refuses: its reason is said', await says(app, 'did not fly this: a flight needs 2 to 400 poses'), (await bar(app)).says);
    await page.evaluate(() => window.__mend());
    await app.click('.fly__play');
    check('the next try is a new flight', await flying(page) && new Set((await host(page)).sent.map((s) => s[3])).size === 2);
    await app.evaluate(() => { location.hash = '#/live'; });
    check('another view opened in mid-flight stops it', await until(async () => (await host(page)).state === 'stopped') && (await host(page)).reason === 'page');
    await app.evaluate(() => { location.hash = '#/view3d'; }); await app.waitForSelector('.fly');
    check('and back in the 3D view that is said', /flyover of Everest ended when another view was opened/.test((await bar(app)).left), (await bar(app)).left);
    await app.click('.fly__play'); await flying(page);
    check('the word about it goes with the next flight', (await bar(app)).left === '');
    await app.selectOption('#peak-select', 'k2');
    check('another peak chosen in mid-flight stops it before the level changes', await until(async () => (await host(page)).state === 'stopped'));
    await app.waitForFunction(() => window.__summit.store.get().peak.id === 'k2' && document.querySelector('.v3d .fly') && !document.documentElement.dataset.cover, null, { timeout: 60000 });
    check('and that is said too', /flyover of Everest ended when another mountain was opened/.test((await bar(app)).left), (await bar(app)).left);
    await until(async () => page.evaluate(() => window.__mockHost.standing === 'k2'));
    await app.click('.fly__play');
    check('K2 flies then, and says where its line stops', await flying(page) && (await host(page)).peak === 'k2' && (await scrubTo(app, 1000), await says(app, 'ends 80 m beyond Camp 1')) , (await bar(app)).says);
    // The peak is changed at the host.
    await app.click('.fly__play'); await flying(page);
    await page.evaluate(() => window.__mockHost.openLevel('manaslu'));
    check('another mountain opened at the host: it stops', await until(async () => (await host(page)).state === 'stopped'), JSON.stringify(await host(page)).slice(0, 200));
    check('no errors', errors.length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= two hosts =================
  {
    const { page, context, errors, app } = await start(browser, '&hosts=2');
    await app.click('.fly__play');
    check('two hosts: both fly', await flying(page, 0) && await flying(page, 1));
    await page.evaluate(() => window.__mockHosts[1].touch());
    check('a click at one stops both, and is said', await says(app, 'camera was moved in the 3D host') && await until(async () => (await host(page, 0)).state === 'stopped' && (await host(page, 1)).state === 'stopped'));
    await app.click('.fly__play'); check('Play starts both', await flying(page, 0) && await flying(page, 1));
    check('no errors with two hosts', errors.length === 0, errors.join(' | '));
    await context.close();
  }
  for (const [name, query] of [['a host without flight', '&flight=0'], ['two hosts, one without flight', '&hosts=2&flight2=0']]) {
    const { page, context, errors, app } = await start(browser, query);
    await app.click('.fly__play');
    await app.waitForFunction(() => document.querySelector('.v3d').flyover.state.t > 0.001, null, { timeout: 60000 });
    const n = await page.evaluate(() => new Promise((r) => { let last = null, k = 0; const t0 = performance.now(), go = () => { const c = JSON.stringify(window.__mockHost.model.state.camera); if (c !== last) { k++; last = c; } if (performance.now() - t0 < 2000) requestAnimationFrame(go); else r(k / 2); }; go(); }));
    check(`${name}: led by camera messages as before, and no flight is sent`, n > 2 && n <= 21 && (await host(page)).sent.length === 0 && errors.length === 0, `${n} a second ${errors.join(' | ')}`);
    await context.close();
  }

  // ================= a host that starts late =================
  {
    const { page, context, errors } = await open(browser, { width: 1600, height: 900 });
    await page.goto(`${BASE}summit8000/app/embed/mock-host.html?layout=overlay&view=view3d&route=everest-south-col&late=6000`);
    const app = await until(() => page.frames().find((f) => f.url().includes('embed=overlay')));
    await app.waitForFunction(() => window.__summit); await app.evaluate(() => window.__summit.ready); await app.waitForSelector('.v3d', { state: 'attached' });
    check('before a host is there no flyover is offered', await app.locator('.fly').isHidden());
    await app.waitForFunction(() => !document.documentElement.dataset.cover && document.querySelector('.fly')?.getClientRects().length, null, { timeout: 60000 });
    await app.click('.fly__play');
    check('a late host: the flyover comes with it, and flies as one flight', await flying(page) && (await host(page)).sent[0][1] > 30);
    check('no errors with a late host', errors.length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= less motion =================
  {
    const { page, context, errors, app } = await start(browser, '', { reducedMotion: 'reduce' });
    await app.click('.fly__play'); await says(app, '^View 1 of');
    await app.click('[aria-label="Next view"]');
    check('less motion: steps by the camera, and no flight at all', await says(app, '^View 2 of \\d+\\. Camp 1') && (await host(page)).sent.length === 0);
    check('no errors with less motion', errors.length === 0, errors.join(' | '));
    await context.close();
  }
});
