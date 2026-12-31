// Lying still, going down faster than on foot, and what is neither (core/movement.js, through core/tracking.js).
// The statistics use a fixed seed, so a change of a limit shows as a changed share, not as a test that fails now and then.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../core/tracking.js';
import * as W from '../core/weather.js';

const M = 60000, H = 3600000, t0 = Date.parse('2027-05-20T00:00:00Z'), iso = (m) => new Date(t0 + m * M).toISOString();
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const gauss = (R) => Math.sqrt(-2 * Math.log(R() || 1e-9)) * Math.cos(2 * Math.PI * R());
const fix = (m, xM, yM, h, more = {}) => ({ time: iso(m), lat: 28 + yM / 110950, lon: 87 + xM / (111320 * Math.cos(28 * Math.PI / 180)), elevM: h, ...more });
const steps = (from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
/** A track: at(m) -> [x, y, height] in metres; map and height scatter as standard deviations. */
const track = (mins, at, R = null, sMap = 0, sH = 0) => mins.map((m) => { const [x, y, h] = at(m), g = (s) => (R && s ? gauss(R) * s : 0); return fix(m, x + g(sMap), y + g(sMap), h + g(sH)); });
const drops = (fx, m) => T.fastDrops(fx, { now: iso(m) }), of = (list, kind) => list.filter((d) => d.kind === kind);

// ---------- A. falls ----------

test('A: 7,079 to 6,667 m in ten minutes and then still is a drop, and stays one', () => {
  const fx = track(steps(0, 90, 10), (m) => (m <= 20 ? [0, 0, 7079] : [150, 0, 6667]));
  assert.equal(typeof T.fastDrops, 'function');
  for (const end of [40, 60, 90]) {
    const [d, ...more] = drops(fx, end);
    assert.deepEqual([d.kind, d.fromM, d.toM, d.dropM, d.minutes, d.fromTime, d.toTime, more.length], ['drop', 7079, 6667, 412, 10, iso(20), iso(30), 0], `${end} min`);
  }
  assert.equal(drops(fx, 90)[0].after, 'still');
  assert.equal(drops(fx, 40)[0].after, 'unknown', 'one fix ten minutes on is too little to say no movement');
  assert.equal(drops(fx, 50)[0].after, 'still');
  assert.equal(drops([...fx.slice(0, 4), fix(40, 400, 0, 6500)], 40)[0].after, 'moving', 'movement shows at once');
  assert.equal(drops(fx.slice(0, 4), 60)[0].after, 'unknown', 'no fix since');
});

test('A: the newest reading alone is not yet a drop; the next one decides, or time does', () => {
  const low = track(steps(0, 30, 10), (m) => (m <= 20 ? [0, 0, 7079] : [150, 0, 6667]));
  assert.deepEqual(drops(low, 31).map((d) => d.kind), ['one-reading']);
  assert.deepEqual(drops([...low, fix(40, 150, 0, 6670)], 41).map((d) => d.kind), ['drop']);
  assert.deepEqual(drops([...low, fix(40, 0, 0, 7081)], 41).map((d) => d.kind), ['odd-reading']);
  const [d] = drops(low, 52); // the tracker sent every ten minutes and has been silent for 22
  assert.deepEqual([d.kind, d.confirmed, d.after], ['drop', false, 'unknown']);
});

test('A: a reading that comes back is counted as an odd reading, never hidden and never a drop', () => {
  for (const off of [-300, -1000, 300, 1000]) for (const n of [1, 2]) {
    const fx = track(steps(0, 120, 10), (m) => [0, 0, 7000 + (m >= 50 && m < 50 + 10 * n ? off : 0)]);
    const got = drops(fx, 121);
    assert.deepEqual(got.map((d) => [d.kind, d.readings, d.dropM]), [['odd-reading', n, -off]], `${off} m, ${n}`);
  }
});

test('A: a drop is found across missing heights and fixes marked poor', () => {
  const fx = track(steps(0, 80, 10), (m) => (m <= 20 ? [0, 0, 7200] : [200, 0, 6500]));
  fx[3] = { ...fx[3], elevM: null }; fx[4] = { ...fx[4], elevM: 5000, validGpsFix: false };
  const [d] = drops(fx, 81);
  assert.deepEqual([d.kind, d.fromTime, d.toTime, d.dropM, d.minutes], ['drop', iso(20), iso(50), 700, 30]);
  assert.equal(drops(track(steps(0, 60, 2), (m) => [0, 0, m < 30 ? 7000 : m < 34 ? 6900 : 6800]), 61).length, 1, 'in stages: told once');
});

test('A: after it, moving and still are told apart', () => {
  const on = (m) => (m <= 20 ? [0, 0, 7000] : [200 + (m - 30) * 4, 0, 6600 - (m - 30) * 3]);
  assert.equal(of(drops(track(steps(0, 120, 10), on), 121), 'drop')[0].after, 'moving');
});

test('A: a long silence is stated plainly as a gap, and after hours nothing is compared', () => {
  const off = (min, d) => drops([...track(steps(0, 60, 10), () => [0, 0, 7000]), ...track(steps(60 + min, 120 + min, 10), () => [0, 0, 7000 - d])], 121 + min);
  assert.deepEqual(off(50, 412).map((d) => [d.kind, d.dropM, d.minutes]), [['gap', 412, 50]]);
  assert.deepEqual(off(240, 900), []);
  assert.deepEqual(off(600, 1500), []);
  assert.deepEqual(off(50, 1200).map((d) => d.kind), ['drop'], 'nobody walks down 1,200 m in 50 minutes');
});

test('A: nothing in the result names a cause', () => {
  const fx = track(steps(0, 90, 10), (m) => (m <= 20 ? [0, 0, 7079] : [150, 0, 6667]));
  assert.doesNotMatch(JSON.stringify(drops(fx, 90)), /fall|fell|ski|paraglid|helicopter|avalanch|accident/i);
});

const share = (n, one) => { let c = 0; for (let k = 0; k < n; k++) if (one(k)) c++; return 100 * c / n; };
test('A, statistics: which drops are seen, by size and time between fixes (100 m an hour up, then still)', () => {
  const seen = (D, step, sH) => { const R = rng(5 + D + step); return share(300, () => {
    const at = step * 12 + R() * step, end = at + Math.max(60, 3 * step);
    return of(drops(track(steps(0, end, step), (m) => [0, 0, 7000 + Math.min(m, at) * 100 / 60 - (m > at ? D : 0)], R, sH / 2, sH), end), 'drop').length;
  }); };
  for (const [D, step, sH, least] of [[150, 2, 10, 98], [150, 2, 15, 80], [200, 2, 15, 99], [200, 5, 10, 85], [200, 10, 5, 90], [200, 10, 10, 45], [250, 10, 10, 95], [250, 10, 15, 65], [300, 10, 15, 90], [400, 15, 15, 95], [600, 30, 15, 80]]) {
    const got = seen(D, step, sH);
    assert.ok(got >= least, `${D} m, every ${step} min, scatter ${sH} m: ${got.toFixed(0)} %`);
  }
});

test('A, statistics: ordinary ways down, abseils and scatter raise no drop', () => {
  const R = rng(77), N = 150, bad = {};
  const raise = (name, mins, at, sH) => { bad[name] = share(N, () => of(drops(track(mins, at(), R, sH / 2, sH), mins[mins.length - 1] + 1), 'drop').length); };
  for (const sH of [5, 15, 25]) for (const step of [2, 10]) {
    const mins = steps(0, 300, step), id = `${sH} m, every ${step}`;
    raise(`600 m/h for 5 h, ${id}`, mins, () => (m) => [m * 10, 0, 8000 - m * 10], sH);
    raise(`uneven, up to 900 m/h, ${id}`, mins, () => { const sum = [0]; for (let i = 0; i < 31; i++) sum.push(sum[i] + R() * 150); return (m) => { const i = Math.floor(m / 10); return [m * 10, 0, 8000 - sum[i] - (sum[i + 1] - sum[i]) * (m % 10) / 10]; }; }, sH);
    raise(`abseils of 50 m, ${id}`, mins, () => (m) => [0, 0, 8000 - 50 * Math.floor(m / 10) - 50 * Math.min(1, (m % 10) / 3)], sH);
    raise(`still, ${id}`, steps(0, 720, step), () => () => [0, 0, 7000], sH);
  }
  const all = Object.values(bad).reduce((a, b) => a + b, 0) / Object.keys(bad).length;
  assert.ok(Object.values(bad).every((v) => v <= 1.4) && all <= 0.3, JSON.stringify(bad)); // at most 2 of 150 tracks anywhere
});

// ---------- B. lying still ----------

const upThenStill = (m) => (m <= 240 ? [m * 3, 0, 6000 + m * 3.7] : [720, 0, 6888]);
const MODELS = [[5, 10], [10, 15], [15, 15], [15, 25], [20, 30]]; // metres on the map and in height, as the reviewer had them

test('B: lying still for 90 minutes is said, with the time of the first still fix', () => {
  const fx = track(steps(0, 330, 10), upThenStill), r = T.noMovement(fx, { now: iso(331) });
  assert.deepEqual([r.since, r.minutes, r.answer], [iso(240), 90, 'still']);
  assert.equal(T.noMovement(fx, { now: iso(200) }), null);
  assert.equal(T.noMovement([], { now: iso(0) }), null);
  assert.ok(T.noMovement(fx, { now: iso(275) }).minutes >= 20, 'the quiet line does not wait for 45 minutes');
});

test('B, statistics: 90 minutes still in five kinds of scatter is not taken for movement, up or down', () => {
  const route = { waypoints: [{ id: 'a', lat: 28, lon: 87, altM: { min: 6000, typical: 6000, max: 6000 } }, { id: 'b', lat: 28, lon: 87.02, altM: { min: 8000, typical: 8000, max: 8000 } }], sections: [] };
  for (const [sMap, sH] of MODELS) for (const step of [10, 2]) {
    const R = rng(23); let movingUp = 0, movingDown = 0;
    for (let k = 0; k < 1000; k++) {
      const p = T.progressFor(track(steps(0, 330, step), upThenStill, R, sMap, sH), route, { now: iso(331), heightMisfitM: Infinity, heightMisfitLinkM: Infinity });
      const quiet = p.movement && p.movement.minutes >= 45 && p.movement.answer !== 'moving';
      if (!quiet) movingUp++;
      if (p.state === 'descending') movingDown++;
    }
    assert.ok(movingUp / 10 < (sMap === 20 ? 1.5 : 1) && movingDown / 10 < 1, `${sMap}/${sH} m every ${step}: no quiet ${(movingUp / 10).toFixed(1)} %, down ${(movingDown / 10).toFixed(1)} %`);
  }
});

test('B, statistics: a climb of 35 m an hour or more and a slow traverse are never called still', () => {
  for (const [name, at] of [['35 m/h, steep', (m) => [m * 16 / 60, 0, 7000 + m * 35 / 60]], ['35 m/h', (m) => [m * 35 / 60, 0, 7000 + m * 35 / 60]], ['60 m/h', (m) => [m, 0, 7000 + m]], ['traverse, 100 m/h', (m) => [m * 100 / 60, 0, 7000]]]) {
    for (const [sMap, sH] of [[0, 0], ...MODELS]) for (const step of [10, 2]) {
      const R = rng(31); let still = 0;
      for (let k = 0; k < 60; k++) { const fx = track(steps(0, 240, step), at, R, sMap, sH); for (const end of [60, 120, 180, 240]) if (T.movement(fx, { now: iso(end) }).answer === 'still') still++; }
      assert.equal(still, 0, `${name}, ${sMap}/${sH} m, every ${step}`);
    }
  }
});

test('B: three answers, and unsure is not moving; a single wild fix does not end a stillness', () => {
  const slow = T.movement(track(steps(0, 180, 10), (m) => [m * 0.5, 0, 7000 + m * 0.58], rng(3), 15, 25), { now: iso(181) });
  assert.notEqual(slow.answer, 'still');
  assert.equal(T.movement(track(steps(0, 60, 10), (m) => [m * 4, 0, 7000 + m * 2.5]), { now: iso(61) }).answer, 'moving');
  assert.equal(T.movement([fix(0, 0, 0, 7000), fix(5, 0, 0, 7000)], {}).answer, 'unknown');
  const fx = track(steps(0, 330, 10), upThenStill); fx[28] = fix(280, 900, 300, 6500);
  assert.equal(T.noMovement(fx, { now: iso(331) }).since, iso(240));
});

test('B: the 45 minute state comes from the same function', () => {
  const route = { waypoints: [{ id: 'a', lat: 28, lon: 87, altM: { min: 6000, typical: 6000, max: 6000 } }, { id: 'b', lat: 28, lon: 87.02, altM: { min: 8000, typical: 8000, max: 8000 } }], sections: [] };
  const fx = track(steps(0, 330, 10), upThenStill), p = (end) => T.progressFor(fx, route, { now: iso(end), heightMisfitM: Infinity, heightMisfitLinkM: Infinity });
  assert.deepEqual([p(331).stoppedSince, p(331).stoppedAnswer], [iso(240), 'still']);
  const rough = T.progressFor(track(steps(0, 330, 10), upThenStill, rng(23), 15, 25), route, { now: iso(331), heightMisfitM: Infinity, heightMisfitLinkM: Infinity });
  assert.ok(rough.stoppedSince && rough.stoppedAnswer === 'unsure' && rough.state === 'stationary', 'unsure withholds an arrival too, and is not called moving');
  assert.equal(p(331).stateBasis, 'no-movement');
  const early = T.progressFor(fx.slice(0, 28), route, { now: iso(271), heightMisfitM: Infinity, heightMisfitLinkM: Infinity });
  assert.equal(early.stoppedSince, null);
});

// ---------- third review: the whole of a stillness, and what came after a drop ----------

/** Up for four hours, then still at 0, 0, 6888 from minute 240 on. off(m): no fix then. */
const longStill = (end, off = () => false, R = null, sMap = 0, sH = 0, step = 10) => track(steps(0, end, step).filter((m) => !off(m)), (m) => (m <= 240 ? [(m - 240) * 3, 0, 6888 + (m - 240) * 3.7] : [0, 0, 6888]), R, sMap, sH);

test('A4: after 5, 9, 14 and 60 hours still, the start stays where it was', () => {
  for (const hours of [5, 9, 14, 60]) {
    const end = 240 + hours * 60, r = T.noMovement(longStill(end), { now: iso(end) });
    assert.deepEqual([r.since, r.minutes, r.answer, r.gapMinutes, r.atLeast], [iso(240), hours * 60, 'still', 0, false], `${hours} h`);
  }
});

test('A4: across a night with the device off, when both sides are the same place; the silence is told', () => {
  const end = 240 + 26 * 60, night = (m) => m > 600 && m < 1200, r = T.noMovement(longStill(end, night), { now: iso(end) });
  assert.deepEqual([r.since, r.minutes, r.gapMinutes, r.atLeast], [iso(240), 26 * 60, 600, false]);
  const two = T.noMovement(longStill(240 + 50 * 60, (m) => night(m) || (m > 2040 && m < 2640)), { now: iso(240 + 50 * 60) });
  assert.deepEqual([two.since, two.gapMinutes], [iso(240), 1200]);
  // The other side of the night is elsewhere: the start lies somewhere in the silence.
  const moved = track(steps(0, end, 10).filter((m) => !night(m)), (m) => (m <= 600 ? [-400, 0, 6700] : [0, 0, 6888])), q = T.noMovement(moved, { now: iso(end) });
  assert.deepEqual([q.since, q.gapMinutes, q.atLeast], [iso(1200), 0, true]);
});

test('A4: a file that begins in the stillness gives "at least"; one that was left and come back to begins at the return', () => {
  const from = longStill(1200).filter((f) => f.time >= iso(300)), r = T.noMovement(from, { now: iso(1200) });
  assert.deepEqual([r.since, r.atLeast], [iso(300), true]);
  const back = track(steps(0, 1500, 10), (m) => (m >= 500 && m < 700 ? [(m < 600 ? m - 500 : 700 - m) * 5, 0, 6888] : [0, 0, 6888])), q = T.noMovement(back, { now: iso(1500) });
  assert.ok(q.since >= iso(690) && q.since <= iso(710) && !q.atLeast, q.since);
});

test('A4, statistics: in every scatter the start of 14 hours is found to within half an hour, and never drifts', () => {
  for (const [sMap, sH] of MODELS) for (const step of [10, 2]) {
    const R = rng(1234567); let bad = 0, none = 0;
    for (let k = 0; k < 60; k++) {
      const r = T.noMovement(longStill(240 + 14 * 60, () => false, R, sMap, sH, step), { now: iso(240 + 14 * 60) });
      if (!r) none++; else if (Math.abs(Date.parse(r.since) - Date.parse(iso(240))) > 30 * M) bad++;
    }
    assert.ok(none <= 1 && bad <= (step === 2 ? 1 : 5), `${sMap}/${sH} m, every ${step}: none ${none}, off ${bad} of 60`);
  }
});

test('A6: what came after a drop is judged from the hours after it, whatever the file shows days later', () => {
  // Down 600 m in ten minutes, an hour of rest, then on; six days of camp life after it.
  const at = (m) => (m <= 60 ? [0, 0, 7200] : m <= 130 ? [300, 0, 6600] : m <= 330 ? [300 + (m - 130) * 6, 0, 6600 - (m - 130) * 2.5] : [1500, 0, 6100]);
  const six = drops(track(steps(0, 6 * 1440, 10), at, rng(5), 8, 12), 6 * 1440)[0];
  assert.deepEqual([six.kind, six.after], ['drop', 'moving']);
  assert.ok(six.movedAt > iso(130) && six.movedAt < iso(180), six.movedAt);
  // Still for the whole of those hours, and left two days later: it has moved, and since when is told.
  const late = drops(track(steps(0, 5760, 10), (m) => (m <= 60 ? [0, 0, 7200] : m <= 2880 ? [300, 0, 6600] : [2000, 0, 6000]), rng(5), 8, 12), 5760)[0];
  assert.equal(late.after, 'moving');
  assert.ok(Math.abs(Date.parse(late.movedAt) - Date.parse(iso(2890))) <= 20 * M, late.movedAt);
  const stays = drops(track(steps(0, 5760, 10), (m) => (m <= 60 ? [0, 0, 7200] : [300, 0, 6600]), rng(5), 15, 25), 5760)[0];
  assert.deepEqual([stays.after, stays.movedAt], ['still', null], 'four days at the same place are not movement');
});

test('A6: drops that follow each other are one, with the total and its parts', () => {
  const ski = (m) => (m <= 60 ? [0, 0, 6500] : m < 100 ? [(m - 60) * 60, 0, 6500 - (m - 60) * 30] : [2400, 0, 5300]);
  const all = drops(track(steps(0, 300, 10), ski), 301), [d] = all;
  assert.deepEqual([all.length, d.kind, d.fromTime, d.toTime, d.dropM, d.minutes, d.parts.length], [1, 'drop', iso(60), iso(100), 1200, 40, 4]);
  assert.equal(d.parts.reduce((n, p) => n + p.dropM, 0), 1200);
  assert.deepEqual(Object.keys(d.parts[0]), ['fromTime', 'toTime', 'fromM', 'toM', 'dropM', 'minutes']);
  // Two with an hour between them stay two, and a single one has no parts.
  const two = drops(track(steps(0, 300, 10), (m) => [0, 0, m <= 60 ? 7500 : m <= 130 ? 7000 : 6500]), 301);
  assert.deepEqual(two.map((q) => [q.dropM, q.parts]), [[500, undefined], [500, undefined]]);
});

test('B, statistics: 35 m an hour for five hours, a fix every ten minutes: "unsure" at most, never "still"', () => {
  const R = rng(9), seen = {};
  for (let k = 0; k < 400; k++) { const a = T.movement(track(steps(0, 300, 10), (m) => [m * 0.6, 0, 6500 + m * 35 / 60], R, 10, 15), { now: iso(300) }).answer; seen[a] = (seen[a] ?? 0) + 1; }
  assert.equal(seen.still ?? 0, 0, JSON.stringify(seen));
});

test('both are quick enough for every redraw with 5,000 fixes', () => {
  const R = rng(9), fx = track(steps(0, 9998, 2), () => [0, 0, 7000], R, 10, 15), best = { drops: Infinity, movement: Infinity };
  T.fastDrops(fx); // the first reading of a file parses its times, once
  for (let k = 0; k < 25; k++) {
    const again = fx.slice(); // a new list, as a redraw makes one
    let a = performance.now(); T.fastDrops(again); best.drops = Math.min(best.drops, performance.now() - a);
    a = performance.now(); T.movement(again); best.movement = Math.min(best.movement, performance.now() - a);
  }
  assert.ok(best.drops < 5 && best.movement < 5, JSON.stringify(best));
});

// ---------- C. a model that starts late ----------

test('C: a model silent before its first value opens no window and is named; one with no value at all is absent', () => {
  const n = 48, times = steps(0, (n - 1) * 60, 60).map(iso), of3 = (gfs) => ({ times, models: { a: { windKmh: Array(n).fill(30) }, b: { windKmh: Array(n).fill(25) }, gfs: { windKmh: Array.from({ length: n }, (_, i) => gfs(i)) } } });
  const late = W.findWindows(of3((i) => (i < 24 ? null : 95)), { maxWindKmh: 50 });
  assert.deepEqual(late.windows, []);
  assert.deepEqual(late.dropouts.map((d) => [d.model, d.startIndex, d.endIndex, d.fromStart, d.hidesWindow, d.lastValueKmh]), [['gfs', 0, 23, true, true, null]]);
  assert.deepEqual(late.absentModels, []);
  const calm = W.findWindows(of3((i) => (i < 24 ? null : 30)), { maxWindKmh: 50 });
  assert.deepEqual(calm.windows.map((w) => [w.startIndex, w.endIndex, w.touchesSeriesStart, w.minModels]), [[24, 47, true, 3]]);
  const never = W.findWindows(of3(() => null), { maxWindKmh: 50 });
  assert.deepEqual([never.absentModels, never.windows.length, never.dropouts], [['gfs'], 1, []]);
});

test('C: what is said of it has no last value and no invented one', async () => {
  const { silentText } = await import('../app/views/wind-words.js'), times = steps(0, 47 * 60, 60).map(iso);
  const r = W.findWindows({ times, models: { a: { windKmh: Array(48).fill(30) }, ncep_gfs_seamless: { windKmh: times.map((_, i) => (i < 24 ? null : 95)) } } }, { maxWindKmh: 50 });
  const [text] = silentText(r, (ms) => new Date(ms).toISOString().slice(5, 16));
  assert.equal(text, 'NOAA GFS has no data up to 05-20T23:00, so no candidate window is given there, although the other models are at or below the limit. Before that hour it is not known what it would have shown.');
});
