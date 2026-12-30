import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTerrain, profileAlong, lineOfSight, toMeshData, FLAGS } from '../core/terrain.js';

// Builds a synthetic terrain from fn(xKm, yKm) -> metres, written little-endian via DataView.
export function synth(fn, { x0 = -1, x1 = 1, y0 = -1, y1 = 1, cols = 101, rows = 101, metaExtra = {} } = {}) {
  const meta = { id: 'synth', lat0: 28, lon0: 87, x0Km: x0, x1Km: x1, y0Km: y0, y1Km: y1, cols, rows, elevScale: 4, source: 'synthetic', attribution: 'none', ...metaExtra };
  const buf = new ArrayBuffer(cols * rows * 2);
  const dv = new DataView(buf);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = x0 + (c * (x1 - x0)) / (cols - 1);
      const y = y1 - (r * (y1 - y0)) / (rows - 1);
      dv.setUint16((r * cols + c) * 2, Math.round(fn(x, y) * 4), true);
    }
  }
  return createTerrain(meta, buf);
}

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${b} +/- ${tol}, got ${a}`);
const tan = (deg) => Math.tan((deg * Math.PI) / 180);

test('plane: slope, aspect and normal match the analytic values', () => {
  // Rises to the west at 30 degrees, so it faces east.
  const t = synth((x) => 5000 - x * 1000 * tan(30));
  // 0.25 m height quantisation over a 40 m baseline allows about 0.3 degrees of error.
  near(t.slopeDegAt(0.2, -0.3), 30, 0.3, 'slope');
  near(t.aspectDegAt(0.2, -0.3), 90, 0.1, 'aspect');
  const n = t.normalAt(0.2, -0.3);
  near(n.x, Math.sin(Math.PI / 6), 0.005, 'normal east');
  near(n.y, 0, 0.005, 'normal north');
  near(n.z, Math.cos(Math.PI / 6), 0.005, 'normal up');
  near(Math.hypot(n.x, n.y, n.z), 1, 1e-9, 'unit normal');
  // Slope holds at the edges too (one-sided difference).
  near(t.slopeDegAt(-1, 1), 30, 0.5, 'edge slope');
});

test('plane: the four cardinal aspects and a diagonal', () => {
  const k = 1000 * tan(20);
  near(synth((x, y) => 5000 - y * k).aspectDegAt(0, 0), 0, 0.1, 'north-facing');
  near(synth((x, y) => 5000 + y * k).aspectDegAt(0, 0), 180, 0.1, 'south-facing');
  near(synth((x) => 5000 + x * k).aspectDegAt(0, 0), 270, 0.1, 'west-facing');
  const d = synth((x, y) => 5000 - (x + y) * k);
  near(d.aspectDegAt(0.1, 0.1), 45, 0.1, 'north-east-facing');
  near(d.slopeDegAt(0.1, 0.1), (Math.atan(Math.SQRT2 * tan(20)) * 180) / Math.PI, 0.1, 'diagonal slope');
});

test('cone: constant slope, aspect points away from the apex', () => {
  const t = synth((x, y) => 7000 - Math.hypot(x, y) * 1000 * tan(40));
  for (const [x, y, bearing] of [[0.5, 0, 90], [0, 0.5, 0], [-0.5, 0, 270], [0, -0.5, 180], [0.4, 0.4, 45], [-0.3, 0.52, 330]]) {
    near(t.slopeDegAt(x, y), 40, 0.5, `slope at ${x},${y}`);
    near(t.aspectDegAt(x, y), bearing, 1.5, `aspect at ${x},${y}`);
  }
});

test('flat ground: zero slope, null aspect, vertical normal', () => {
  const t = synth(() => 4321.25);
  assert.equal(t.slopeDegAt(0, 0), 0);
  assert.equal(t.aspectDegAt(0, 0), null);
  assert.deepEqual(t.normalAt(0, 0), { x: -0, y: -0, z: 1 });
  assert.equal(t.elevationAt(0.123, -0.456), 4321.25);
});

test('bilinear interpolation and grid orientation (row 0 north, col 0 west)', () => {
  const meta = { x0Km: 0, x1Km: 1, y0Km: 0, y1Km: 1, cols: 2, rows: 2, elevScale: 4 };
  // Row-major: NW, NE, SW, SE.
  const t = createTerrain(meta, new Uint16Array([100, 200, 300, 400].map((m) => m * 4)).buffer);
  assert.equal(t.elevationAt(0, 1), 100);
  assert.equal(t.elevationAt(1, 1), 200);
  assert.equal(t.elevationAt(0, 0), 300);
  assert.equal(t.elevationAt(1, 0), 400);
  assert.equal(t.elevationAt(0.5, 0.5), 250);
  assert.equal(t.elevationAt(0.25, 1), 125);
  assert.deepEqual(t.gridToKm(0, 0), { x: 0, y: 1 });
  assert.deepEqual(t.kmToGrid(1, 0), { col: 1, row: 1 });
  const g = t.kmToGrid(0.3, 0.8);
  const back = t.gridToKm(g.col, g.row);
  near(back.x, 0.3, 1e-12);
  near(back.y, 0.8, 1e-12);
});

test('endianness: bytes are read little-endian whatever the view alignment', () => {
  const meta = { x0Km: 0, x1Km: 1, y0Km: 0, y1Km: 1, cols: 2, rows: 2, elevScale: 4 };
  // 0x8A40 = 35392 = 8848 m * 4, stored low byte first.
  const bytes = [0x40, 0x8a, 0x00, 0x01, 0x01, 0x00, 0xff, 0xff];
  const aligned = createTerrain(meta, new Uint8Array(bytes).buffer);
  assert.equal(aligned.elevationAtGrid(0, 0), 8848);
  assert.equal(aligned.elevationAtGrid(1, 0), 0x0100 / 4);
  assert.equal(aligned.elevationAtGrid(0, 1), 0x0001 / 4);
  assert.equal(aligned.elevationAtGrid(1, 1), 65535 / 4);
  // Odd byte offset forces the DataView path.
  const padded = new Uint8Array([0xee, ...bytes]);
  const odd = createTerrain(meta, padded.subarray(1));
  assert.deepEqual(Array.from(odd.data), Array.from(aligned.data));
  // A Node Buffer (a Uint8Array view into a pool) works as well.
  const buf = createTerrain(meta, Buffer.from(bytes));
  assert.equal(buf.elevationAtGrid(0, 0), 8848);
});

test('bounds: outside points give NaN, bad input throws', () => {
  const t = synth((x) => 5000 + x * 100);
  assert.equal(t.inBounds(1, 1), true);
  assert.equal(t.inBounds(-1, -1), true);
  assert.equal(t.inBounds(1.0001, 0), false);
  assert.equal(t.inBounds(0, -1.0001), false);
  assert.ok(Number.isNaN(t.elevationAt(2, 0)));
  assert.ok(Number.isNaN(t.slopeDegAt(0, 5)));
  assert.ok(Number.isNaN(t.aspectDegAt(-3, 0)));
  assert.equal(t.normalAt(9, 9), null);
  assert.ok(Number.isFinite(t.elevationAt(1, -1)));
  const meta = { x0Km: 0, x1Km: 1, y0Km: 0, y1Km: 1, cols: 3, rows: 3 };
  assert.throws(() => createTerrain(meta, new ArrayBuffer(10)), RangeError);
  assert.throws(() => createTerrain({ ...meta, cols: 1 }, new ArrayBuffer(6)), RangeError);
  assert.throws(() => createTerrain(meta, 'nope'), TypeError);
});

test('latLonToKm follows the project convention', () => {
  const t = synth(() => 5000);
  const p = t.latLonToKm(28.01, 87.01);
  near(p.y, 0.01 * 110.95, 1e-9);
  near(p.x, 0.01 * Math.cos((28 * Math.PI) / 180) * 111.32, 1e-9);
});

test('profileAlong: distance, grade, ascent and descent', () => {
  const t = synth((x) => 5000 + x * 1000 * tan(20));
  const up = profileAlong(t, [[-0.5, 0], [0.5, 0]], 0.05);
  near(up.totalDistKm, 1, 1e-9);
  near(up.ascentM, 1000 * tan(20), 1);
  near(up.descentM, 0, 1e-6);
  near(up.surfaceDistKm, 1 / Math.cos((20 * Math.PI) / 180), 0.002);
  assert.equal(up.samples.length, 21);
  near(up.samples[3].gradeDeg, 20, 0.2);
  near(up.samples[3].terrainSlopeDeg, 20, 0.2);
  assert.equal(up.samples.at(-1).gradeDeg, null);
  assert.equal(typeof up.uncertainty, 'string');

  // Out and back: equal ascent and descent; a contouring leg has no grade.
  const loop = profileAlong(t, [{ x: -0.5, y: 0 }, { x: 0.5, y: 0 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0 }], 0.05);
  near(loop.ascentM, loop.descentM, 1);
  near(loop.ascentM, 1000 * tan(20), 1);
  const contour = loop.samples.find((s) => s.x === 0.5 && s.y > 0.1 && s.y < 0.4);
  near(contour.gradeDeg, 0, 0.01);
  near(contour.terrainSlopeDeg, 20, 0.2);
  assert.deepEqual(loop.samples.filter((s) => s.vertexIndex !== null).map((s) => s.vertexIndex), [0, 1, 2, 3]);
});

test('profileAlong: samples outside the terrain are counted, not invented', () => {
  const t = synth(() => 5000);
  const p = profileAlong(t, [[0.8, 0], [1.4, 0]], 0.1);
  assert.ok(p.outOfBounds >= 3);
  assert.equal(p.samples.at(-1).elevM, null);
  assert.equal(p.ascentM, 0);
});

test('lineOfSight: a ridge blocks, open ground does not', () => {
  // 300 m ridge running north-south at x = 0 between two flats.
  const ridge = synth((x) => 5000 + Math.max(0, 300 - Math.abs(x) * 1000));
  const blocked = lineOfSight(ridge, [-0.8, 0], [0.8, 0]);
  assert.equal(blocked.visible, false);
  near(blocked.blockedAt.x, 0, 0.03);
  assert.ok(blocked.minClearanceM < -250);
  // Along the valley floor, parallel to the ridge.
  const open = lineOfSight(ridge, [-0.8, -0.8], [-0.8, 0.8]);
  assert.equal(open.visible, true);
  near(open.minClearanceM, 1.7, 0.1);
  // From the crest down to the flat.
  assert.equal(lineOfSight(ridge, [0, 0], [0.8, 0]).visible, true);
  // Tall masts on both sides clear the ridge.
  assert.equal(lineOfSight(ridge, [-0.8, 0], [0.8, 0], { heightAM: 400, heightBM: 400 }).visible, true);
  assert.equal(lineOfSight(ridge, [-0.8, 0], [3, 0]).visible, null);
  assert.match(blocked.basis, /geometric/);
});

test('toMeshData: sizes, frame, normals and winding', () => {
  const t = synth((x) => 5000 - x * 1000 * tan(30), { cols: 11, rows: 7 });
  const m = toMeshData(t, { step: 1 });
  assert.equal(m.cols, 11);
  assert.equal(m.rows, 7);
  assert.ok(m.positions instanceof Float32Array && m.normals instanceof Float32Array && m.indices instanceof Uint32Array);
  assert.equal(m.positions.length, 11 * 7 * 3);
  assert.equal(m.normals.length, m.positions.length);
  assert.equal(m.indices.length, 10 * 6 * 6);
  // First vertex is the north-west corner: X = east, Y = up (km), Z = -north.
  near(m.positions[0], -1, 1e-6);
  near(m.positions[1], (5000 + 1000 * tan(30)) / 1000, 1e-3);
  near(m.positions[2], -1, 1e-6);
  // East-facing 30 degree plane: normal tilts toward +X.
  near(m.normals[0], 0.5, 0.01);
  near(m.normals[1], Math.cos(Math.PI / 6), 0.01);
  near(m.normals[2], 0, 0.01);
  // Every triangle's geometric normal points up (counter-clockwise from above).
  for (let i = 0; i < m.indices.length; i += 3) {
    const [a, b, c] = [m.indices[i], m.indices[i + 1], m.indices[i + 2]].map((k) => [m.positions[k * 3], m.positions[k * 3 + 1], m.positions[k * 3 + 2]]);
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    assert.ok(u[2] * v[0] - u[0] * v[2] > 0, 'triangle faces up');
  }
  assert.ok(Math.max(...m.indices) < 11 * 7);

  // Decimation keeps the far edges.
  const d = toMeshData(t, { step: 4 });
  assert.equal(d.cols, 4); // cols 0, 4, 8, 10
  assert.equal(d.rows, 3); // rows 0, 4, 6
  near(d.positions[(d.cols - 1) * 3], 1, 1e-6);
  near(d.positions[((d.rows - 1) * d.cols) * 3 + 2], 1, 1e-6);
  assert.throws(() => toMeshData(t, { step: 0 }), RangeError);
});

test('FLAGS documents the grid-spacing and registration caveats', () => {
  // The general notes say that spacing differs between files (30 m GLO-30, finer where a file
  // says so); the wording for one terrain comes from flagsFor (tests/terrain-hma.test.js).
  assert.ok(FLAGS.some((f) => /GLO-30 files are about 30 m; a finer file states its own spacing/.test(f)));
  assert.ok(!FLAGS.some((f) => /^Source DEM is about 30 m/.test(f)));
  assert.ok(FLAGS.some((f) => /node/.test(f)));
});

// terrain/everest.* is the Copernicus GLO-30 file. The web tool now shows the finer
// terrain/hma/everest.* for Everest (tests/terrain-hma.test.js) and keeps this file as the
// fallback, so the checks below still hold for it and are kept as they were.
const everestJson = fileURLToPath(new URL('../terrain/everest.json', import.meta.url));
const everestBin = fileURLToPath(new URL('../terrain/everest.bin', import.meta.url));
const haveEverest = existsSync(everestJson) && existsSync(everestBin);

test('Everest 30 m terrain file (the fallback) obeys the contract', { skip: haveEverest ? false : 'terrain/everest.json/.bin not present' }, () => {
  const meta = JSON.parse(readFileSync(everestJson, 'utf8'));
  const bin = readFileSync(everestBin);
  assert.equal(meta.id, 'everest');
  assert.equal(meta.elevScale, 4);
  assert.equal(bin.byteLength, meta.cols * meta.rows * 2);
  const t = createTerrain(meta, bin);
  let lo = Infinity, hi = -Infinity;
  for (const v of t.data) { if (v < lo) lo = v; if (v > hi) hi = v; }
  near(lo / 4, meta.minElevM, 1, 'meta.minElevM');
  near(hi / 4, meta.maxElevM, 1, 'meta.maxElevM');
  assert.ok(t.inBounds(0, 0), 'summit origin lies inside the terrain');
  // Loose check: the highest ground within 0.5 km of the origin is above 8000 m.
  let top = -Infinity;
  for (let x = -0.5; x <= 0.5; x += 0.05) for (let y = -0.5; y <= 0.5; y += 0.05) top = Math.max(top, t.elevationAt(x, y));
  assert.ok(top > 8000 && top < 9000, `summit area elevation ${top}`);
  const s = t.slopeDegAt(0.3, 0.3);
  assert.ok(s >= 0 && s < 90);
});

const peaksJson = fileURLToPath(new URL('../data/peaks.json', import.meta.url));
const havePeaks = existsSync(peaksJson);

test('Everest 30 m terrain origin is the peaks.json summit position, not the DEM maximum',
  { skip: haveEverest && havePeaks ? false : 'terrain/everest.* or data/peaks.json not present' }, () => {
    const meta = JSON.parse(readFileSync(everestJson, 'utf8'));
    const peak = JSON.parse(readFileSync(peaksJson, 'utf8')).find((p) => p.id === 'everest');
    assert.equal(meta.lat0, peak.lat);
    assert.equal(meta.lon0, peak.lon);
    const t = createTerrain(meta, readFileSync(everestBin));
    const o = t.latLonToKm(peak.lat, peak.lon);
    assert.equal(o.x, 0);
    assert.equal(o.y, 0);
    // The DEM maximum is recorded as a diagnostic and really is where the file says.
    const m = meta.summit;
    assert.equal(m.originIsRequestedPosition, true);
    near(Math.hypot(m.demMaxXKm, m.demMaxYKm) * 1000, m.demMaxOffsetM, 1, 'demMaxOffsetM');
    let hi = -Infinity, at = 0;
    for (let i = 0; i < t.data.length; i++) if (t.data[i] > hi) { hi = t.data[i]; at = i; }
    const p = t.gridToKm(at % t.cols, Math.floor(at / t.cols));
    assert.ok(Math.hypot(p.x - m.demMaxXKm, p.y - m.demMaxYKm) < 2 * t.cellXKm, `grid maximum at ${p.x}, ${p.y}`);
  });

test('Everest 30 m elevations carry an uncertainty that covers the surveyed summit height',
  { skip: haveEverest ? false : 'terrain/everest.json/.bin not present' }, () => {
    const meta = JSON.parse(readFileSync(everestJson, 'utf8'));
    const t = createTerrain(meta, readFileSync(everestBin));
    const u = t.elevUncertainty;
    assert.equal(u.verified, false);
    assert.ok(u.plusMinusM >= Math.abs(meta.demError.demMinusTrueM));
    assert.equal(u.demMinusTrueAtSummitM, meta.demError.demMinusTrueM);
    const r = t.elevRangeAt(0, 0);
    assert.ok(r.min < t.elevationAt(0, 0) && r.max >= meta.demError.trueElevM - 1, `range ${r.min}-${r.max}`);
    const prof = profileAlong(t, [[-1, -1], [0, 0]], 0.1);
    assert.equal(prof.elevUncertainty, u);
    for (const smp of prof.samples) assert.ok(smp.elevRangeM.max - smp.elevRangeM.min === 2 * u.plusMinusM || Math.abs(smp.elevRangeM.max - smp.elevRangeM.min - 2 * u.plusMinusM) < 1e-6);
  });

test('elevation uncertainty: default allowance when the terrain file has no demError', () => {
  const t = synth((x) => 5000 + x * 100);
  assert.equal(t.elevUncertainty.verified, false);
  assert.ok(t.elevUncertainty.plusMinusM > 0);
  assert.match(t.elevUncertainty.basis, /unsourced default/);
  assert.equal(t.elevRangeAt(99, 99), null);
  const prof = profileAlong(t, [[t.x0Km, 0], [t.x1Km + 1, 0]]);
  assert.equal(prof.samples.at(-1).elevRangeM, null);
  assert.ok(prof.samples[0].elevRangeM.min < prof.samples[0].elevM);
  assert.ok(FLAGS.some((f) => /DEM estimates/.test(f) && /100 m or more/.test(f)));
});

const unrealJson = fileURLToPath(new URL('../terrain/unreal/everest_unreal.json', import.meta.url));

test('Unreal JSON matches the heightmap it names and says it is valid for no other',
  { skip: existsSync(unrealJson) ? false : 'terrain/unreal/everest_unreal.json not present' }, () => {
    const u = JSON.parse(readFileSync(unrealJson, 'utf8'));
    const r16 = fileURLToPath(new URL(`../terrain/unreal/${u.heightmap}`, import.meta.url));
    assert.ok(existsSync(r16), `${u.heightmap} is present next to the JSON`);
    const [n, m] = u.size;
    assert.equal(readFileSync(r16).byteLength, n * m * 2);
    assert.equal(u.heightmapBytes, n * m * 2);
    assert.ok(u.heightmap.includes(String(n)));
    assert.ok(u.validOnlyFor.includes(u.heightmap));
    near(u.landscapeScale.x, u.extentKm * 1e5 / (n - 1), 1e-3, 'X scale follows the sample count');
    near(u.landscapeScale.z, (u.zMaxM - u.zMinM) * 100 / 512, 1e-5, 'Z scale follows the height range');
    // Older files carry one conventionVerified flag; newer ones split it. Axis orientation has
    // not been checked against an import in either form.
    if ('conventionVerified' in u) assert.equal(u.conventionVerified, false);
    else {
      assert.equal(typeof u.zScaleConventionVerified, 'boolean');
      assert.equal(u.axesVerified, false);
    }
    if (haveEverest) {
      const meta = JSON.parse(readFileSync(everestJson, 'utf8'));
      assert.equal(u.lat0, meta.lat0);
      assert.equal(u.lon0, meta.lon0);
    }
  });

test('profileAlong: ascent and descent carry ranges that follow the elevation allowance', () => {
  const rise = 1000 * tan(20); // about 364 m over the 1 km line
  const withPm = (pm, fn) => synth(fn, { metaExtra: { demError: { demMinusTrueM: -pm } } });
  const slope = (x) => 5000 + x * 1000 * tan(20);

  // one sustained climb, allowance 20 m: each end may be 20 m off
  const up = profileAlong(withPm(20, slope), [[-0.5, 0], [0.5, 0]], 0.05);
  assert.equal(up.elevAllowanceM, 20);
  near(up.ascentM, rise, 1); // the plain sums are unchanged
  near(up.ascentRangeM.min, rise - 40, 1);
  near(up.ascentRangeM.max, rise + 40, 1);
  near(up.descentRangeM.min, 0, 1e-6);
  near(up.descentRangeM.max, 40, 1e-6); // a drop hidden inside the allowance cannot be ruled out
  assert.match(up.rangeBasis, /\+\/- 20 m/);
  assert.ok(up.ascentRangeM.min <= up.ascentM && up.ascentM <= up.ascentRangeM.max);

  // a wider allowance gives a wider range, and can swallow the whole climb
  const wide = profileAlong(synth(slope), [[-0.5, 0], [0.5, 0]], 0.05); // default 150 m
  assert.equal(wide.elevAllowanceM, 150);
  near(wide.ascentRangeM.min, rise - 300, 1);
  near(wide.ascentRangeM.max, rise + 300, 1);
  const swallowed = profileAlong(withPm(200, slope), [[-0.5, 0], [0.5, 0]], 0.05);
  assert.equal(swallowed.ascentRangeM.min, 0);
  near(swallowed.ascentRangeM.max, rise + 400, 1);

  // out and back: one climb and one drop
  const loop = profileAlong(withPm(20, slope), [[-0.5, 0], [0.5, 0], [-0.5, 0]], 0.05);
  near(loop.ascentRangeM.min, rise - 40, 1);
  near(loop.descentRangeM.min, rise - 40, 1);
  near(loop.descentRangeM.max, rise + 40, 1);

  // ripples smaller than the allowance do not count as climbs: min ignores them, max adds the allowance once
  const ripple = profileAlong(withPm(20, (x) => 5000 + 10 * Math.sin(x * 40)), [[-0.9, 0], [0.9, 0]], 0.02);
  assert.ok(ripple.ascentM > 50, `rippled ascent ${ripple.ascentM}`);
  assert.equal(ripple.ascentRangeM.min, 0);
  near(ripple.ascentRangeM.max, ripple.ascentM + 40, 1e-6);
  // two separate climbs each add their own allowance
  const twoHills = profileAlong(withPm(20, (x) => 5000 + 200 * Math.abs(Math.sin(x * Math.PI))), [[-1, 0], [1, 0]], 0.02);
  near(twoHills.ascentRangeM.max, twoHills.ascentM + 80, 1e-6);
  near(twoHills.ascentRangeM.min, twoHills.ascentM - 80, 2);

  // no data, no range
  const flat = synth(() => 5000);
  assert.equal(profileAlong(flat, [[1.2, 0], [1.6, 0]], 0.1).ascentRangeM, null);
  const edge = profileAlong(flat, [[0.8, 0], [1.4, 0]], 0.1);
  assert.deepEqual(edge.ascentRangeM, { min: 0, max: 300 });
  assert.ok(FLAGS.some((f) => /ascentRangeM/.test(f) && /modelling choice/.test(f)));
});
