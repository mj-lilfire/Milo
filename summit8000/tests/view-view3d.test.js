import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../app/views/view3d-logic.js';
import { routePolylineKm } from '../core/routes.js';
import { losAllowance, lineOfSight } from '../core/terrain.js';
import { loadIndexedTerrain, loadGlo30Terrain } from './helpers/terrain-files.js';

const dir = new URL('../data/', import.meta.url);
const peaks = JSON.parse(readFileSync(new URL('peaks.json', dir), 'utf8'));
const route = JSON.parse(readFileSync(new URL('routes/everest-south-col.json', dir), 'utf8'));
const everest = peaks.find((p) => p.id === 'everest');
const poly = routePolylineKm(route, everest);

test('compass words cover the circle and wrap', () => {
  assert.equal(L.compassWord(0), 'north');
  assert.equal(L.compassWord(359), 'north');
  assert.equal(L.compassWord(102), 'east');
  assert.equal(L.compassWord(225), 'south-west');
  assert.equal(L.compassWord(-90), 'west');
  assert.equal(L.compassWord(NaN), null);
});

test('bearingBetween uses x east, y north', () => {
  assert.equal(L.bearingBetween({ x: 0, y: 0 }, { x: 0, y: 1 }), 0);
  assert.equal(L.bearingBetween({ x: 0, y: 0 }, { x: 1, y: 0 }), 90);
  assert.equal(L.bearingBetween({ x: 0, y: 0 }, { x: -1, y: -1 }), 225);
  assert.equal(L.bearingBetween({ x: 2, y: 2 }, { x: 2, y: 2 }), null);
});

test('standBearing looks to the next waypoint, and back down from the top', () => {
  const pts = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 1, y: 0 }, { id: 'b2', x: 1, y: 0 }, { id: 'c', x: 1, y: 1 }];
  assert.deepEqual(L.standBearing(pts, 'a'), { bearingDeg: 90, towardId: 'b', upRoute: true });
  assert.deepEqual(L.standBearing(pts, 'b'), { bearingDeg: 0, towardId: 'c', upRoute: true }); // skips the coincident point
  assert.deepEqual(L.standBearing(pts, 'c'), { bearingDeg: 180, towardId: 'b2', upRoute: false });
  assert.equal(L.standBearing(pts, 'nope'), null);
  assert.equal(L.standBearing([{ id: 'only', x: 0, y: 0 }], 'only'), null);
});

test('every waypoint of the Everest route has a stand-here bearing', () => {
  for (const w of poly) {
    const s = L.standBearing(poly, w.id);
    assert.ok(s && s.bearingDeg >= 0 && s.bearingDeg < 360, w.id);
    assert.equal(s.upRoute, w.id !== poly.at(-1).id);
  }
});

test('distanceToSummit is the 3D chord with a range from the elevation allowance', () => {
  const d = L.distanceToSummit({ xKm: 3, yKm: 4, altM: 6849 }, { x: 0, y: 0, altM: 8849 }, 132);
  assert.ok(Math.abs(d.km - Math.hypot(5, 2)) < 1e-9);
  assert.equal(d.horizontalKm, 5);
  assert.ok(d.minKm < d.km && d.km < d.maxKm);
  assert.ok(Math.abs(d.maxKm - Math.hypot(5, 2.132)) < 1e-9);
  // level with the summit: the allowance can only lengthen the chord
  const flat = L.distanceToSummit({ xKm: 1, yKm: 0, altM: 8849 }, { x: 0, y: 0, altM: 8849 }, 132);
  assert.equal(flat.minKm, 1);
  assert.ok(flat.maxKm > 1);
  assert.equal(L.distanceToSummit(null, { x: 0, y: 0, altM: 1 }), null);
  assert.equal(L.distanceToSummit({ xKm: 0, yKm: 0, altM: NaN }, { x: 0, y: 0, altM: 1 }), null);
});

test('local day arithmetic at a non-whole-hour offset (Nepal, UTC+5:45)', () => {
  const now = Date.parse('2027-05-20T01:03:00Z'); // 06:48 NPT
  const start = L.localDayStartMs(now, 345);
  assert.equal(new Date(start).toISOString(), '2027-05-19T18:15:00.000Z');
  assert.equal(L.minutesOfLocalDay(now, 345), 6 * 60 + 48);
  assert.equal(L.clockFromMinutes(L.minutesOfLocalDay(now, 345)), '06:48');
  assert.equal(L.localDateText(start, 345), '20 May 2027');
  // just before local midnight belongs to the previous local day
  assert.equal(L.localDateText(L.localDayStartMs(Date.parse('2027-05-19T18:14:00Z'), 345), 345), '19 May 2027');
  assert.equal(L.clockFromMinutes(1440), '00:00');
  assert.equal(L.clockFromMinutes(null), '\u2014');
});

test('time presets are ordered through the day and the sun matches their meaning', () => {
  const start = L.localDayStartMs(Date.parse('2027-05-20T01:03:00Z'), 345);
  const { presets, landmarks } = L.timePresets(start, everest.lat, everest.lon);
  const by = Object.fromEntries(presets.map((p) => [p.id, p]));
  // Not named Dawn and Sunset: their times differ from the sunrise and sunset printed beside them.
  assert.deepEqual(presets.map((p) => p.label), ['Low sun, morning', 'Midday', 'Low sun, evening', 'Night']);
  assert.ok(presets.every((p) => !/^(dawn|sunrise|sunset)$/i.test(p.label)));
  assert.ok(by.dawn.minutes < by.midday.minutes && by.midday.minutes < by.sunset.minutes);
  const el = (id) => L.sunAt(start, by[id].minutes, everest.lat, everest.lon).elevationDeg;
  assert.ok(Math.abs(el('dawn') - 8) < 0.3 && Math.abs(el('sunset') - 8) < 0.3);
  assert.ok(el('midday') > 80);
  assert.ok(el('night') < -40);
  assert.ok(L.sunAt(start, by.dawn.minutes, everest.lat, everest.lon).azimuthDeg < 180);
  assert.ok(L.sunAt(start, by.sunset.minutes, everest.lat, everest.lon).azimuthDeg > 180);
  assert.ok(landmarks.sunriseMin < by.dawn.minutes && by.sunset.minutes < landmarks.sunsetMin);
});

test('a preset that does not occur has no minutes', () => {
  const { presets } = L.timePresets(Date.parse('2026-12-21T00:00:00Z'), 80, 0);
  assert.equal(presets.find((p) => p.id === 'dawn').minutes, null);
  assert.equal(presets.find((p) => p.id === 'sunset').minutes, null);
  assert.ok(Number.isInteger(presets.find((p) => p.id === 'midday').minutes));
});

test('sunText never reads as a bare number', () => {
  assert.equal(L.sunText(9.2), '9\u00b0 above horizon');
  assert.equal(L.sunText(-12.6), '13\u00b0 below horizon');
  assert.equal(L.sunText(0.3), 'on the horizon');
  assert.equal(L.sunText(undefined), '\u2014');
});

test('losSummary: states, and a shallow blockage is not called settled', () => {
  assert.equal(L.losSummary(null).state, 'none');

  // A clearance inside the elevation allowance is no more settled than a shallow blockage.
  for (const c of [1, 3.4, 5, 7, 132]) {
    const thin = L.losSummary({ visible: true, reason: null, blockedAt: null, minClearanceM: c, distKm: 2.345 }, 132);
    assert.equal(thin.state, 'unsettled', `+${c} m`);
    assert.equal(thin.tag, 'Not settled');
    assert.match(thin.headline, /less than the \u00b1132 m elevation allowance/);
  }
  const clear = L.losSummary({ visible: true, reason: null, blockedAt: null, minClearanceM: 3.4, distKm: 2.345 }, 2);
  assert.equal(clear.state, 'clear');
  assert.equal(clear.tag, 'Not blocked');
  assert.equal(L.losSummary({ visible: true, reason: null, blockedAt: null, minClearanceM: 400, distKm: 2 }, 132).state, 'clear');
  assert.deepEqual(clear.facts[0], { label: 'Distance on the map', value: '2.35 km' });
  assert.equal(clear.facts[1].value, '+3 m');
  assert.match(clear.facts[1].note, /\u00b12 m/);

  const blockedAt = { x: 1, y: 1, distKm: 1.2, terrainM: 7800, rayM: 7400 };
  const blocked = L.losSummary({ visible: false, reason: 'terrain obstructs', blockedAt, minClearanceM: -400, distKm: 3 }, 132);
  assert.equal(blocked.state, 'blocked');
  assert.equal(blocked.facts.find((f) => f.label === 'Lowest clearance').value, '\u2212400 m');
  assert.match(blocked.facts.find((f) => f.label === 'Deepest obstruction').value, /1\.20 km from A/);

  const shallow = L.losSummary({ visible: false, reason: 'terrain obstructs', blockedAt: { ...blockedAt, terrainM: 7440 }, minClearanceM: -40, distKm: 3 }, 132);
  assert.equal(shallow.state, 'unsettled');
  assert.match(shallow.headline, /does not settle/);

  const outside = L.losSummary({ visible: null, reason: 'endpoint outside terrain', blockedAt: null, minClearanceM: null, distKm: null }, 132);
  assert.equal(outside.state, 'unknown');
  assert.match(outside.headline, /outside the terrain model/);
  assert.deepEqual(outside.facts, []);
});

test('no line-of-sight wording gives a verdict', () => {
  const cases = [
    L.losSummary(null),
    L.losSummary({ visible: true, blockedAt: null, minClearanceM: 50, distKm: 1 }, 100),
    L.losSummary({ visible: false, blockedAt: { distKm: 1, terrainM: 1, rayM: 0 }, minClearanceM: -500, distKm: 2 }, 100),
    L.losSummary({ visible: false, blockedAt: { distKm: 1, terrainM: 1, rayM: 0 }, minClearanceM: -5, distKm: 2 }, 100),
    L.losSummary({ visible: null, reason: 'part of the path is outside the terrain', blockedAt: null, minClearanceM: 4, distKm: 2 }, 100),
  ];
  for (const c of cases) {
    const text = [c.headline, c.tag, ...c.facts.flatMap((f) => [f.label, f.value, f.note])].join(' ');
    assert.doesNotMatch(text, /\bsafe|recommend|\bgo\b|no-go|radio (works|coverage ok)/i);
  }
});

// The Everest terrain the web tool shows (the finer grid, through terrain/index.json) and the
// 30 m file it falls back to: the summary has to read a core result from either.
for (const [name, terrain] of [['finer grid', loadIndexedTerrain('everest')], ['30 m fallback', loadGlo30Terrain('everest')]]) {
  test(`losSummary reads a real core result between two Everest waypoints (${name})`, () => {
    const a = poly.find((w) => w.id === 'c2'), b = poly.at(-1);
    const los = lineOfSight(terrain, { x: a.x, y: a.y }, { x: b.x, y: b.y });
    // As the view does: core losAllowance says what the result is weighed against. On the 30 m
    // file that is its own 122 m. On the finer grid it is the grid's own 19 m only when every
    // sample on the line is measured data, and the 30 m model's 122 m otherwise.
    const la = losAllowance(terrain, los);
    if (terrain.gapFill) {
      assert.equal(typeof los.gapFill.allMeasured, 'boolean');
      assert.equal(la.settleM, los.gapFill.allMeasured ? 19 : 122);
      assert.equal(la.applied, los.gapFill.allMeasured ? 'measured' : 'fill');
      assert.match(la.note, los.gapFill.allMeasured ? /every sample on this line is measured 8 m data/ : /30 m model\u2019s allowance/);
    } else assert.equal(la.settleM, 122);
    const s = L.losSummary(los, la.settleM, { allowanceNote: la.note });
    assert.ok(['clear', 'blocked', 'unsettled'].includes(s.state));
    assert.ok(s.facts.some((f) => f.label === 'Distance on the map'));
    assert.equal(los.basis, `geometric, about ${terrain.nominalM} m terrain surface, no refraction or diffraction`);
    assert.equal('gapFill' in los, terrain.gapFill !== null);
  });
}

test('offsetText names the direction instead of using a sign', () => {
  assert.equal(L.offsetText(-0.268, -1.634), '0.27 km W, 1.63 km S');
  assert.equal(L.offsetText(0.5, 2), '0.50 km E, 2.00 km N');
  assert.equal(L.offsetText(NaN, 1), '\u2014');
});

test('cameraKey changes only when a shown figure would', () => {
  const cam = { mode: 'orbit', xKm: 1, yKm: 2, altM: 7000.2, bearingDeg: 101.6 };
  assert.equal(L.cameraKey(cam), L.cameraKey({ ...cam, altM: 7000.4, bearingDeg: 101.9 }));
  assert.notEqual(L.cameraKey(cam), L.cameraKey({ ...cam, mode: 'look' }));
  assert.notEqual(L.cameraKey(cam), L.cameraKey({ ...cam, bearingDeg: 103 }));
  assert.equal(L.cameraKey(null), 'none');
});
