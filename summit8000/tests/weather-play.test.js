// Weather that changes by itself (app/weather-play.js), on a clock of the test's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createWeatherPlay, looksIllustrative, lookMessage, CYCLE, CALM_CYCLE, PHASES, PLAY_NOTE } from '../app/weather-play.js';
import { sanitizePayload } from '../app/bridge.js';
import { MockWeather } from '../app/embed/mock-weather.js';
import { toShared, syncCloudLook } from '../app/embed.js';
import { shareHash } from '../app/share.js';
import { requiredNotes, LOOK_NOTE } from '../app/capture.js';
import { createStore } from '../app/store.js';

/** Time by hand. sleep(s): the machine sleeps, so the clock runs on and the timers do not until it wakes. */
function clock() {
  let t = 0, id = 0;
  const due = new Map();
  const fire = (until) => { for (;;) { const next = [...due].filter(([, d]) => d.at <= until).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; due.delete(next[0]); t = Math.max(t, next[1].at); next[1].fn(); } };
  return { now: () => t, timers: { setTimeout: (fn, ms) => { due.set(++id, { fn, at: t + ms }); return id; }, clearTimeout: (n) => due.delete(n) }, run(s) { const end = t + s * 1000; fire(end); t = end; }, sleep(s) { t += s * 1000; fire(t); }, waiting: () => due.size };
}
function made(opts = {}) {
  const c = clock(), sent = [], states = [];
  const p = createWeatherPlay({ send: (m) => sent.push([Math.round(c.now() / 100) / 10, m]), onChange: (s) => states.push(s), now: c.now, timers: c.timers, ...opts });
  return { p, c, sent, states };
}
const brief = (sent) => sent.map(([t, m]) => (m.hold ? [t, 'hold'] : m.phase ? [t, m.phase, m.look, m.amount, m.snow, m.wind, m.grey, m.overSeconds] : [t, '{}']));
const TABLE = [[0, 'clear', 'clear', 0.5, 0, 0.2, 0, 12], [30, 'building', 'collar', 0.5, 0, 0.4, 0.3, 12], [45, 'building', 'sea', 0.5, 0, 0.4, 0.3, 12], [60, 'storm', 'closed-in', 0.7, 0, 0.7, 0.3, 12], [66, 'storm', 'closed-in', 0.7, 0.8, 0.7, 0.9, 6], [90, 'clearing', 'collar', 0.5, 0, 0.8, 0.9, 6], [96, 'clearing', 'collar', 0.5, 0, 0.8, 0.2, 8], [105, 'clearing', 'wisps', 0.5, 0, 0.8, 0.2, 12]];

test('one cycle sends the agreed steps at the agreed seconds, whole, and goes round', () => {
  const { p, c, sent, states } = made();
  c.run(300);
  assert.deepEqual([sent, p.state, c.waiting()], [[], null, 0], 'nothing before a press');
  p.play(); const t0 = 300;
  c.run(239);
  assert.deepEqual(brief(sent), [...TABLE, ...TABLE.map(([t, ...r]) => [t + 120, ...r])].map(([t, ...r]) => [t + t0, ...r]));
  assert.deepEqual(states.map((s) => s.name), ['Clear', 'Building', 'Storm', 'Clearing', 'Clear', 'Building', 'Storm', 'Clearing']);
  for (const [, m] of sent) { assert.equal(m.windFromDeg, 270); assert.equal('baseM' in m, false); assert.deepEqual(sanitizePayload('weatherLook', m), { ok: true, payload: m }); }
});

test('half speed doubles every time, double speed halves it; a new speed sends the same target with the seconds left', () => {
  for (const [v, k] of [[0.5, 2], [2, 0.5]]) {
    const { p, c, sent } = made(); p.speed(v); p.play(); c.run(120 * k - 1);
    assert.deepEqual(brief(sent), TABLE.map(([t, ...r]) => [t * k, ...r.slice(0, -1), r.at(-1) * k]), `speed ${v}`);
  }
  const { p, c, sent } = made(); p.play(); c.run(33); p.speed(2); c.run(1);
  assert.deepEqual(brief(sent).slice(1), [[30, 'building', 'collar', 0.5, 0, 0.4, 0.3, 12], [33, 'building', 'collar', 0.5, 0, 0.4, 0.3, 4.5]]);
  c.run(5); assert.equal(brief(sent).at(-1)[0], 39, 'the sea at 45 s: twelve seconds away at normal speed, six now');
  p.speed(2); p.speed(7); assert.equal(sent.length, 4, 'the same speed and one that is not there send nothing');
});

test('pause holds, go on sends the same target with the seconds left, stop hands the sky back', () => {
  const { p, c, sent } = made(); p.play(); c.run(64); p.pause(); p.pause(); c.run(500);
  assert.deepEqual(brief(sent).slice(-2), [[60, 'storm', 'closed-in', 0.7, 0, 0.7, 0.3, 12], [64, 'hold']]);
  p.speed(2); assert.equal(brief(sent).at(-1)[1], 'hold', 'a new speed while it waits is not sent');
  p.speed(1); p.play(); c.run(2);
  assert.deepEqual(brief(sent).slice(-2), [[564, 'storm', 'closed-in', 0.7, 0, 0.7, 0.3, 8], [566, 'storm', 'closed-in', 0.7, 0.8, 0.7, 0.9, 6]]);
  p.stop(); p.stop(); c.run(200);
  assert.deepEqual([brief(sent).at(-1), p.state, c.waiting()], [[566, '{}'], null, 0]);
  p.play(); assert.equal(brief(sent).at(-1)[1], 'clear', 'from the beginning');
});

test('an alert holds it and says why, and only play() lets it go on', () => {
  const { p, c, sent, states } = made(); p.pause('alert (Anna)'); assert.equal(sent.length, 0, 'nothing to hold');
  p.play(); c.run(10); p.pause('alert (Anna)'); c.run(1000);
  assert.deepEqual(states.at(-1), { playing: false, phase: 'clear', name: 'Clear', speed: 1, why: 'alert (Anna)' });
  p.joined(); p.speed(2); c.run(1000); assert.equal(p.state.playing, false);
  p.play(); assert.equal(p.state.why, null);
});

test('after a sleep of hours it waits where it was, says why, and goes on from there at a click', () => {
  const { p, c, sent } = made(); p.play(); c.run(40); c.sleep(7 * 3600);
  assert.deepEqual([brief(sent).at(-1)[1], sent.length, p.state.why, p.state.phase], ['hold', 3, 'the page was asleep', 'building']);
  c.run(500); assert.equal(sent.length, 3);
  p.play(); c.run(7); assert.deepEqual(brief(sent).slice(3).map((m) => m[2]), ['collar', 'sea'], 'forty seconds in: the next step is five away');
  // Whoever notices first: the reason stays the sleep.
  const b = made(); b.p.play(); b.c.run(5.5); b.p.pause('the 3D host has gone'); assert.equal(b.p.state.why, 'the 3D host has gone');
});

test('a height goes along only when the user had set one', () => {
  let base; const { p, sent } = made({ baseM: () => base }); p.play(); p.stop(); base = 6400; p.play();
  assert.deepEqual([sent[0][1].baseM, sent[2][1].baseM], [undefined, 6400]);
});

test('reduced motion: one slow change for each picture, each held long; asked for on the way, the phase stays', () => {
  let calm = true; const { p, c, sent } = made({ reduced: () => calm }); p.play(); c.run(359);
  assert.equal(sent.length, CALM_CYCLE.steps.length);
  sent.forEach(([t, m], i) => { assert.equal(m.overSeconds, 30); assert.ok((sent[i + 1]?.[0] ?? 360) - t >= 45); });
  assert.equal(new Set(CALM_CYCLE.steps.map((s) => s.phase)).size, 4);
  p.stop(); calm = false; p.play(); c.run(70); calm = true; p.calmChanged();
  assert.deepEqual([p.state.phase, sent.at(-1)[1].overSeconds, sent.at(-1)[1].snow], ['storm', 30, 0.8]);
  p.calmChanged(); const n = sent.length; p.calmChanged(); assert.equal(sent.length, n);
});

test('the figures: within their limits, snow only in closed-in cloud, and gone before the sun is back', () => {
  for (const cycle of [CYCLE, CALM_CYCLE]) cycle.steps.forEach((s, i) => {
    const next = cycle.steps[i + 1]?.at ?? cycle.seconds;
    assert.ok(s.over <= next - s.at || (s.at === 60 && cycle === CYCLE), `${s.at}`);
    assert.equal(sanitizePayload('weatherLook', lookMessage(s, s.over * 2, undefined)).ok, true);
    if (s.snow > 0) assert.equal(s.look, 'closed-in');
    if (s.phase === 'clearing') assert.equal(s.snow, 0);
    assert.ok(PHASES[s.phase]);
  });
});

test('a host blends, holds in the middle of a change, goes on, and refuses a bad message whole', () => {
  const h = new MockWeather(), storm = lookMessage(CYCLE.steps[4], 10, undefined);
  h.receive(lookMessage(CYCLE.steps[3], 0, undefined)); h.receive(storm); h.advance(5);
  assert.ok(Math.abs(h.shown.snow - 0.4) < 1e-9);
  h.receive({ hold: true }); h.advance(50); assert.ok(Math.abs(h.shown.snow - 0.4) < 1e-9);
  assert.equal(h.receive({ ...storm, snow: 2 }), false); assert.deepEqual([h.held, h.refused], [true, 1]);
  h.receive({ ...storm, overSeconds: 5 }); h.advance(5); assert.ok(Math.abs(h.shown.snow - 0.8) < 1e-9);
  h.receive({}); assert.equal(h.set, null);
});

test('a host that joins while it is held is given the picture, then the hold', () => {
  const { p, c, sent } = made(); p.play(); c.run(70); p.pause(); const n = sent.length; p.joined();
  assert.deepEqual(brief(sent.slice(n)), [[70, 'storm', 'closed-in', 0.7, 0.8, 0.7, 0.9, 0], [70, 'hold']]);
  p.play(); const m = sent.length; p.joined(); assert.equal(sent.length, m, 'while it plays the bridge repeats the newest');
});

test('a look the user picks: {} first, then cloudLook', () => {
  const store = createStore({ peak: { id: 'k2' }, weatherScenario: null, cloudLook: null, weatherPlay: null }), sent = [], c = clock();
  const p = createWeatherPlay({ send: (m) => sent.push(['weatherLook', m]), now: c.now, timers: c.timers, onChange: (s) => store.set({ weatherPlay: s }) });
  store.subscribe((st, prev) => { if (st.cloudLook !== prev.cloudLook) p.stop(); }); // as app/main.js, before the next line
  syncCloudLook({ store, send: (type, m) => sent.push([type, m]) });
  p.play(); store.set({ cloudLook: { look: 'sea', amount: 0.5 } });
  assert.deepEqual(sent.slice(1), [['weatherLook', {}], ['cloudLook', { look: 'sea', amount: 0.5 }]]);
});

test('the note: on whatever is saved while it plays, waits, or a look or scenario is chosen', () => {
  for (const [st, want] of [[{}, false], [{ weatherScenario: 'clear' }, false], [{ weatherScenario: 'storm' }, true], [{ cloudLook: { look: 'sea' } }, true], [{ weatherPlay: { playing: false } }, true], [{ weatherPlay: { playing: true } }, true]]) {
    assert.equal(looksIllustrative(st), want, JSON.stringify(st));
    assert.equal(requiredNotes({ light: 'x', look: looksIllustrative(st) }).includes(LOOK_NOTE), want);
  }
  assert.equal(PLAY_NOTE, 'Illustrative, not a forecast');
});

test('no number is read from it: only the drawing side knows of it, and nothing that is shared, kept or linked holds it', () => {
  const app = new URL('../app/', import.meta.url), files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(new URL(`${e.name}/`, dir)) : e.name.endsWith('.js') ? [new URL(e.name, dir)] : []));
  const names = (dir) => files(dir).filter((f) => /weatherPlay|weather-play|weatherLook|WeatherPlay/.test(fs.readFileSync(f, 'utf8'))).map((f) => f.pathname.split('/').pop()).sort();
  assert.deepEqual(names(app), ['bridge.js', 'flyover.js', 'main.js', 'mock-host.js', 'mock-weather.js', 'store.js', 'view3d.js', 'weather-control.js', 'weather-play.js']);
  assert.deepEqual(names(new URL('../core/', import.meta.url)), []);
  // It reads nothing either: no forecast, no clock of the scenario.
  assert.doesNotMatch(fs.readFileSync(new URL('../app/weather-play.js', import.meta.url), 'utf8'), /^import/m);
  const st = { now: '2027-05-20T00:00:00.000Z', layers: {}, weatherPlay: { playing: true, phase: 'storm', name: 'Storm', speed: 1 }, hostWeather: true };
  assert.doesNotMatch(JSON.stringify(toShared(st)), /storm|playing/i);
  assert.equal(shareHash({ ...st, peakId: 'k2', routeId: 'k2-abruzzi' }), shareHash({ layers: {}, peakId: 'k2', routeId: 'k2-abruzzi' }));
});
