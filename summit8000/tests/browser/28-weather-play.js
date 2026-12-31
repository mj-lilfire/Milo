// Weather that changes by itself in the 3D view (app/weather-play.js; unreal/EMBED.md, section 8b), against the mock host:
// order and timing on a fast clock, what holds it and what ends it, the note on the picture, hosts that cannot, come
// late or start anew, the keyboard, phones, and a system that asks for less motion. WEATHER_SHOTS=<folder> keeps pictures.
import fs from 'node:fs';
import path from 'node:path';
import { BASE, SHOTS, check, open, boot, settle, strayValues, run } from './lib.js';
import { textBoxes, SCENES, worstContrast, material, smallControls } from './glass-measure.js';

const OUT = process.env.WEATHER_SHOTS || SHOTS, NOTE = 'Illustrative, not a forecast';
fs.mkdirSync(OUT, { recursive: true });
const picture = (page, name) => page.screenshot({ path: path.join(OUT, `28-${name}.png`) });
const until = async (fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 60)); } };
async function start(browser, { query = '', clock = true, tab = true, ...opts } = {}) {
  const { page, context, errors } = await open(browser, { width: 1600, height: 900, ...opts });
  if (clock) await page.clock.install({ time: new Date('2027-05-20T04:00:00Z') });
  await page.goto(`${BASE}summit8000/app/embed/mock-host.html?layout=overlay&view=view3d&route=everest-south-col&says=level${query}`);
  const app = await until(() => page.frames().find((f) => f.url().includes('embed=overlay')));
  await app.waitForFunction(() => window.__summit); await app.evaluate(() => window.__summit.ready);
  await app.waitForFunction(() => document.querySelector('.v3d') && !document.documentElement.dataset.cover, null, { timeout: 60000 });
  if (!/late/.test(query)) await app.waitForFunction(() => window.__summit.store.get().viewerPresent === true, null, { timeout: 60000 });
  if (tab) await app.locator('[data-seg="weather"]').click();
  return { page, context, errors, app };
}
const host = (page) => page.evaluate(() => { const w = window.__mockHost.weather; return { got: w.got, at: [...document.querySelectorAll('.log__row--in')].map((r) => r.textContent.match(/"type":"weatherLook".*?"time":(\d+)/)).filter(Boolean).map((m) => Number(m[1]) / 1000), // by the page's own clock
     held: w.held, set: w.set, refused: w.refused, line: document.getElementById('placeholder-text').textContent.split('\n').find((l) => /^changing weather/.test(l)) }; });
// The page and the host each have a clock here: they are moved on together, a second at a time.
const pass = async (page, s) => { for (let k = 0; k < s; k++) await page.clock.runFor(1000); };
const names = (h) => h.got.map((m) => (m.hold ? 'hold' : m.look ? `${m.phase} ${m.look}` : '{}'));
const now = (app) => app.evaluate(() => window.__summit.store.get().weatherPlay);
const plate = async (app) => { const p = app.locator('.wplay'); return await p.isVisible() ? (await p.innerText()).replace(/\s+/g, ' ').trim() : null; };
const inBox = (app) => app.locator('.wplay__box');
const inside = (page, app, frame) => ({ addStyleTag: (o) => app.addStyleTag(o), evaluate: (...a) => app.evaluate(...a), waitForTimeout: (ms) => page.waitForTimeout(ms), screenshot: () => page.screenshot({ clip: frame }) });
/** What of the plate lies under or outside something else, on the page. */
const covered = (app) => app.evaluate(() => {
  const p = document.querySelector('.wplay'), b = p.getBoundingClientRect(), hits = [];
  if (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight) hits.push('outside the window');
  for (const e of document.querySelectorAll('.glass, .fly-share, .fly, .topbar__host')) { if (!e.getClientRects().length || e.contains(p)) continue; const r = e.getBoundingClientRect(); if (r.left < b.right - 1 && r.right > b.left + 1 && r.top < b.bottom - 1 && r.bottom > b.top + 1) hits.push(String(e.className).slice(0, 40)); }
  return hits;
});

run('changing weather in the 3D view', async (browser) => {
  // ================= order and timing, the note, nothing else touched =================
  {
    const { page, context, errors, app } = await start(browser);
    check('off when the app opens: nothing sent, no control and no note over the picture', (await host(page)).got.length === 0 && await now(app) === null && await plate(app) === null && await inBox(app).isVisible());
    await picture(page, 'at-rest');
    const rest = () => app.evaluate(() => { const { weatherPlay, camera, hostCameraMoving, ...st } = window.__summit.store.get(); return JSON.stringify(st, (k, v) => (['terrain', 'scenario', 'peaks'].includes(k) ? undefined : v)) + JSON.stringify(st.scenario) + document.getElementById('clock')?.textContent; });
    const before = await rest(), hash = await app.evaluate(() => location.hash);
    await inBox(app).locator('[data-weather-play]').click();
    await pass(page, 121);
    const h = await host(page), t = h.at.map((v) => Math.round(v - h.at[0]));
    check('one cycle: the agreed steps in their order', names(h).slice(0, 9).join() === 'clear clear,building collar,building sea,storm closed-in,storm closed-in,clearing collar,clearing collar,clearing wisps,clear clear', names(h).join());
    check('at their seconds: 0, 30, 45, 60, 66, 90, 96, 105 and round at 120', [0, 30, 45, 60, 66, 90, 96, 105, 120].every((want, i) => Math.abs(t[i] - want) <= 1), t.join());
    check('snow and grey come after the cloud, and the snow ends before the sun is back', h.got[3].snow === 0 && h.got[4].snow === 0.8 && h.got[4].grey === 0.9 && h.got[5].snow === 0 && h.got[5].grey === 0.9 && h.got[6].grey === 0.2 && h.got.every((m) => m.windFromDeg === 270 && !('baseM' in m)) && h.refused === 0);
    check('nothing else in the tool has changed: no figure, no clock, no address, nothing kept', await rest() === before && await app.evaluate(() => location.hash) === hash && await app.evaluate(() => !JSON.stringify({ ...localStorage }).includes('weatherPlay')));
    await pass(page, 68);
    const s = await plate(app);
    check('over the picture: the phase, pause, the speed, stop, and the note', /Storm/.test(s) && /Pause/.test(s) && /Normal speed/.test(s) && /Stop/.test(s) && s.endsWith(NOTE), s);
    check('the host has a line on it', /^changing weather: storm, closed-in \d+ %, snow \d+ %, wind \d+ % from 270, grey \d+ %, (\d+\.\d s to go|there)$/.test((await host(page)).line), (await host(page)).line);
    await picture(page, 'storm');
    check('it covers no panel and stands whole in the window', (await covered(app)).length === 0, (await covered(app)).join());
    const frame = await page.locator('iframe').boundingBox();
    await page.clock.resume?.().catch(() => {});
    const low = await worstContrast(inside(page, app, frame), await textBoxes(app), SCENES['white scene']);
    const m = await material(app), small = await smallControls(app);
    check('every word can be read over a white mountain; controls of 44 px; no glass in glass', low.min >= 4.5 && m.nested === 0 && m.bare.length === 0 && small.length === 0, `${low.min.toFixed(2)} ${JSON.stringify({ ...m, small })}`);
    check('no errors, no stray values', errors.length === 0 && (await strayValues(app)).length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= pause, speed, what ends it =================
  {
    const { page, context, errors, app } = await start(browser), go = inBox(app).locator('[data-weather-play]'), last = async () => (await host(page)).got.at(-1);
    await go.click(); await pass(page, 33); await go.click();
    check('pause: the host holds, and the page says so', (await last()).hold === true && (await host(page)).held && /HELD/.test((await host(page)).line) && /Building.*Go on.*Paused|Go on.*Building.*Paused/.test(await plate(app)), await plate(app));
    check('the note stays while it waits', (await plate(app)).endsWith(NOTE));
    await pass(page, 60);
    check('nothing is sent while it waits', (await last()).hold === true);
    await app.locator('.wplay [data-weather-turn]').click();
    await app.locator('.wplay [data-weather-play]').click();
    let q = await last();
    check('go on, at double speed: the same picture with the seconds that are left', q.look === 'collar' && q.overSeconds > 3 && q.overSeconds < 5 && /Double speed/.test(await plate(app)), JSON.stringify(q));
    await app.locator('[data-weather-speed="0.5"]').click(); q = await last();
    check('half speed: the same picture, more time', q.look === 'collar' && q.overSeconds > 14 && await app.locator('[data-weather-speed="0.5"]').getAttribute('aria-pressed') === 'true', JSON.stringify(q));
    const order = () => page.evaluate(() => [...document.querySelectorAll('.log__row--in')].map((r) => r.textContent.match(/"type":"(weatherLook|cloudLook)".*"payload":(\{.*\})\}/)).filter(Boolean).map((m) => m[1] + m[2]));
    await app.locator('[data-cloud="sea"]').click();
    let o = (await order()).slice(-2);
    check('a look picked: {} first, then the look; the play is over and the note stays', o[0] === 'weatherLook{}' && /^cloudLook\{"look":"sea"/.test(o[1]) && await now(app) === null && await plate(app) === NOTE, o.join(' then '));
    await app.fill('#v3d-cloud-height', '6400'); await go.click();
    check('a height the user had set goes along', (await last()).baseM === 6400);
    await app.fill('#v3d-cloud-amount', '80'); o = (await order()).slice(-2);
    check('a slider moved ends it the same way', o[0] === 'weatherLook{}' && /"amount":0.8/.test(o[1]), o.join(' then '));
    await go.click(); await app.locator('[data-weather="storm"]').click();
    check('a scenario chosen ends it; it is called Storm, and names no forecast', await now(app) === null && (await last()).look === undefined && (await app.locator('[data-weather="storm"]').innerText()).trim() === 'Storm' && await plate(app) === NOTE);
    await app.locator('[data-weather="clear"]').click();
    check('with nothing chosen the note is gone', await plate(app) === null);
    await go.click(); await app.locator('.wplay [data-weather-stop]').click();
    check('Stop hands the sky back, and the keyboard is not lost', JSON.stringify(await last()) === '{}' && await plate(app) === null && await app.evaluate(() => document.activeElement?.closest('.wplay__box') !== null));
    await go.click(); await app.evaluate(() => { location.hash = '#/plan'; }); await app.waitForSelector('.plan, .pl-variantwell');
    check('another view ends it', JSON.stringify(await last()) === '{}' && await now(app) === null);
    await app.evaluate(() => { location.hash = '#/view3d'; }); await app.waitForSelector('.wplay__box', { state: 'attached' }); await app.locator('[data-seg="weather"]').click();
    check('and it does not start again on the way back', await now(app) === null);
    await go.click(); await app.selectOption('#peak-select', 'k2');
    check('another peak ends it', await until(async () => JSON.stringify(await last()) === '{}' && await now(app) === null));
    check('no errors (ends)', errors.length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= an alert, a hidden page, a sleep, a flight =================
  {
    const { page, context, errors, app } = await start(browser), go = inBox(app).locator('[data-weather-play]');
    await go.click(); await pass(page, 70);
    await app.evaluate(async () => {
      const O = await import(new URL('app/own-team.js', document.baseURI).href), st = window.__summit.store.get(), own = st.scenario.own ?? O.emptyOwn();
      const alert = { kind: 'sos', member: st.scenario.team[0].id, name: 'Anna', id: 'sos-1', imported: '', time: st.now, lat: null, lon: null, event: 'SOS', text: 'broken leg', raisedAt: st.now, clockKind: 'scenario', dismissed: null, handled: [] };
      window.__summit.store.set({ scenario: O.withOwn(st.scenario, { ...own, alerts: [alert] }, st.route) });
    });
    await page.clock.runFor(500);
    const held = await until(async () => (await now(app))?.playing === false), text = await plate(app);
    check('an SOS holds the weather, and the page says why', held && (await host(page)).got.at(-1).hold === true && /Weather paused: alert \(Anna\)/.test(text), text);
    await pass(page, 200);
    check('it does not go on by itself', (await now(app)).playing === false && (await host(page)).got.at(-1).hold === true);
    check('under the alert bar it is still whole', (await covered(app)).length === 0, (await covered(app)).join());
    await picture(page, 'alert');
    await app.locator('.wplay [data-weather-play]').click();
    check('a click lets it go on, with the alert still open', (await now(app)).playing && (await host(page)).got.at(-1).phase === 'storm' && await app.locator('#alertbar').isVisible());
    let n = (await host(page)).got.length;
    await page.clock.fastForward(6 * 3600 * 1000);
    check('after a sleep of six hours it waits where it was and says why; no step is run through', await until(async () => /Weather paused: the page was asleep/.test(await plate(app))) && names(await host(page)).slice(n).every((q) => q === 'hold' || q === 'storm closed-in') && (await host(page)).got.at(-1).hold === true && (await now(app)).phase === 'storm', `${await plate(app)} ${names(await host(page)).slice(-3).join()}`);
    await until(() => app.locator('.wplay [data-weather-play]').isEnabled()); await app.locator('.wplay [data-weather-play]').click();
    await app.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    check('a hidden page: it waits, and says why', /Weather paused: the page was hidden/.test(await plate(app)));
    await app.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await pass(page, 3);
    check('and does not go on by itself', (await now(app)).playing === false);
    await app.locator('.wplay [data-weather-play]').click();
    await app.click('.fly__play');
    check('a flight goes on with it, and the small control stays', await until(async () => { await page.clock.runFor(200); return page.evaluate(() => window.__mockHost.flight.state === 'playing'); }) && (await now(app)).playing && await app.locator('.v3d__right').isHidden() && /Storm|Clearing/.test(await plate(app)) && (await covered(app)).length === 0, `${await plate(app)} ${(await covered(app)).join()}`);
    n = (await host(page)).got.length; await pass(page, 32);
    check('and the weather moves on in flight', (await host(page)).got.length > n && await page.evaluate(() => window.__mockHost.flight.state) === 'playing');
    await picture(page, 'flight');
    check('no errors (alert, sleep, flight)', errors.length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= hosts =================
  {
    const none = await start(browser, { query: '&weather=0' });
    check('a host that cannot do it: no play button, and the cloud control as before', await inBox(none.app).isHidden() && await none.app.locator('.v3d__cloud').isVisible() && await none.app.locator('[data-weather-play]:visible').count() === 0);
    await none.context.close();
    const late = await start(browser, { query: '&late=4000', clock: false });
    check('before the host is there: no play button', await inBox(late.app).isHidden());
    check('once it is there: the button, and nothing sent', await until(() => inBox(late.app).isVisible()) && (await host(late.page)).got.length === 0);
    await late.context.close();
    const { page, context, app } = await start(browser), go = inBox(app).locator('[data-weather-play]');
    await go.click(); await pass(page, 47);
    await page.evaluate(() => { const m = window.__mockHost; m.leave(); m.comeBack({ readyMs: 0 }); }); await page.clock.runFor(300);
    check('a host that starts anew is sent the newest picture', await until(async () => (await host(page)).set?.look === 'sea'), JSON.stringify((await host(page)).set));
    await go.click();
    await page.evaluate(() => { const m = window.__mockHost; m.leave(); m.comeBack({ readyMs: 0 }); }); await page.clock.runFor(300);
    check('while it is held: the picture at once, and the hold', await until(async () => { const h = await host(page); return h.held && h.set?.look === 'sea' && h.set.overSeconds === 0; }), JSON.stringify((await host(page)).set));
    await go.click(); await page.evaluate(() => window.__mockHost.leave()); await pass(page, 30);
    check('a host that goes: it waits, and says so', await until(async () => /Weather paused: the 3D host has gone/.test(await plate(app) ?? '')) && await app.locator('.wplay [data-weather-play]').isDisabled(), await plate(app));
    await page.evaluate(() => window.__mockHost.comeBack({ readyMs: 0 })); await page.clock.runFor(500);
    check('and can go on when it is back', await until(() => app.locator('.wplay [data-weather-play]').isEnabled()) && (await now(app)).playing === false);
    const refused = await page.evaluate(() => { const w = window.__mockHost.weather, was = JSON.stringify(w.set); return [w.receive({ phase: 'storm', look: 'closed-in', amount: 0.7, snow: 9, wind: 0, windFromDeg: 270, grey: 0, overSeconds: 1 }), JSON.stringify(w.set) === was]; });
    check('the host refuses a bad message whole', refused[0] === false && refused[1]);
    await context.close();
    const panels = await open(browser, { width: 1600, height: 900 });
    await panels.page.goto(`${BASE}summit8000/app/embed/mock-host.html?layout=panels`); await settle(panels.page, 3000);
    check('docked panels have no part in it', await panels.page.evaluate(() => window.__mockHost.weather.got.length === 0) && (await Promise.all(panels.page.frames().map((f) => f.locator('[data-weather-play]').count()))).every((n) => n === 0));
    await panels.context.close();
  }

  // ================= keyboard =================
  {
    const { page, context, app } = await start(browser), go = inBox(app).locator('[data-weather-play]');
    await go.focus(); await page.keyboard.press('Enter');
    check('Enter plays, and the focus stays', (await now(app)).playing && await go.evaluate((e) => e === document.activeElement));
    await page.keyboard.press('Space'); check('Space holds', (await now(app)).playing === false);
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    const at = await app.evaluate(() => document.activeElement?.dataset.weatherSpeed); await page.keyboard.press('Enter');
    check('Tab reaches the speeds', at === '2' && (await now(app)).speed === 2, at);
    await app.locator('.wplay [data-weather-play]').focus(); await page.keyboard.press('Enter');
    check('the small control works by keyboard, and says what it is', (await now(app)).playing && await app.locator('.wplay [data-weather-play]').getAttribute('aria-label') === 'Pause: changing weather' && await app.locator('.wplay').getAttribute('aria-label') === 'Changing weather');
    await context.close();
  }

  // ================= phones =================
  for (const [width, height] of [[390, 844], [375, 667], [844, 390]]) {
    const { page, context, errors, app } = await start(browser, { width: width + 700, height: height + 38, tab: false }), size = `${width}x${height}`;
    // The page's own frame gets the size of the phone; the rest of the mock host stands beside it.
    await page.addStyleTag({ content: `iframe.widget { width: ${width}px !important; height: ${height}px !important; right: auto !important; bottom: auto !important; }` }); await settle(page, 200);
    check(`${size}: the page has the size of the phone`, await app.evaluate(() => `${innerWidth}x${innerHeight}`) === size, await app.evaluate(() => `${innerWidth}x${innerHeight}`));
    await app.evaluate(() => document.querySelector('.wplay__box [data-weather-play]').click()); await pass(page, 68);
    check(`${size}: the small control is whole, clear of the panels, with its note`, (await plate(app))?.endsWith(NOTE) && (await covered(app)).length === 0, `${await plate(app)} ${(await covered(app)).join()}`);
    const small = await app.evaluate(() => [...document.querySelectorAll('.wplay button')].filter((b) => b.getClientRects().length).map((b) => b.getBoundingClientRect()).filter((r) => r.width < 43.5 || r.height < 43.5).length);
    check(`${size}: its buttons are 44 px`, small === 0);
    await page.locator('iframe').screenshot({ path: path.join(OUT, `28-phone-${size}.png`) });
    await app.locator('.wplay [data-weather-play]').click();
    check(`${size}: it answers a tap, and is on one row; no errors`, (await now(app)).playing === false && await app.evaluate(() => document.querySelector('.wplay__row:not(.wplay__box *)').getBoundingClientRect().height < 50) && errors.length === 0, errors.join(' | '));
    await context.close();
  }

  // ================= less motion =================
  {
    const { page, context, app } = await start(browser, { reducedMotion: 'reduce' });
    await inBox(app).locator('[data-weather-play]').click(); await pass(page, 358);
    const h = await host(page), t = h.at.map((v) => Math.round(v - h.at[0]));
    check('less motion: single steps, each with 30 s for its change and held for 45 s or more', h.got.length === 6 && h.got.every((m) => m.overSeconds === 30) && t.slice(1).every((v, i) => v - t[i] >= 44), t.join());
    check('nothing of it moves on the page', await app.evaluate(() => document.getAnimations().filter((a) => a.effect?.target?.closest?.('.wplay, .wplay__box')).length === 0));
    await context.close();
  }

  // ================= what the page saves =================
  {
    const { page, context } = await open(browser, { width: 1440, height: 900 });
    await boot(page, 'view3d');
    const notes = () => page.evaluate(() => document.querySelector('.v3d').flyover.video.wordsFor(true).notes);
    const plain = await notes();
    await page.evaluate(() => window.__summit.store.set({ weatherPlay: { playing: false, phase: 'storm', name: 'Storm', speed: 1, why: null } }));
    const said = await notes();
    check('a picture or video saved while it plays or waits carries the note, and otherwise not', !plain.some((n) => /illustrative/i.test(n)) && said.includes('Cloud and weather illustrative, not a forecast'), said.join(' | '));
    await page.locator('.fly__share:visible, .fly-chip:visible').last().click();
    await page.locator('[data-save="picture"]').click();
    await page.waitForSelector('.fly-share__out img', { timeout: 60000 });
    const bytes = await page.evaluate(async () => { const b = await (await fetch(document.querySelector('.fly-share__out img').src)).arrayBuffer(); let s = ''; for (const v of new Uint8Array(b)) s += String.fromCharCode(v); return btoa(s); });
    fs.writeFileSync(path.join(OUT, '28-saved-picture.jpg'), Buffer.from(bytes, 'base64'));
    check('and the picture is made with it', bytes.length > 10000);
    check('a plain browser has no play of weather', await page.locator('[data-weather-play]:visible').count() === 0 && await page.locator('[data-weather="storm"]').count() === 0);
    await context.close();
  }
});
