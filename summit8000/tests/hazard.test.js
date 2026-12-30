import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTerrain } from '../core/terrain.js';
import { loadIndexedTerrain } from './helpers/terrain-files.js';
import {
  BASIS, LIMITS, FLAGS, PARAMS, computeRunout, terrainHazardAt, hazardAlongRoute, mergeWithRouteHazards, limitsFor,
} from '../core/hazard.js';

function synth(fn, { x0 = -1, x1 = 1, y0 = -0.2, y1 = 0.2, cols = 101, rows = 21 } = {}) {
  const meta = { id: 'synth', lat0: 28, lon0: 87, x0Km: x0, x1Km: x1, y0Km: y0, y1Km: y1, cols, rows, elevScale: 4 };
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

const tan = (deg) => Math.tan((deg * Math.PI) / 180);
const EXACT_BASIS = 'geometry-only, 30 m terrain, not an avalanche forecast';
// The synthetic grids here are 20 m (2 km over 101 nodes). The basis names the grid in hand: a
// 20 m grid is used at its own spacing and is said not to be comparable with the 30 m peaks.
const SYNTH_BASIS = 'geometry-only, 20 m terrain at its own spacing (classes not comparable with peaks on 30 m terrain), not an avalanche forecast';

// Ridge crest along x = 0 at 5400 m. East side drops 400 m at 35 degrees to a flat foot
// (reached at x = 0.571 km). West side, behind the ridge, falls away at a gentle 15 degrees.
const FOOT_X = 400 / tan(35) / 1000;
const ridge = () => synth((x) => (x >= 0 ? 5000 + Math.max(0, 400 - x * 1000 * tan(35)) : 5400 + x * 1000 * tan(15)));

test('basis string and LIMITS', () => {
  assert.equal(BASIS, EXACT_BASIS);
  assert.equal(LIMITS.basis, EXACT_BASIS);
  const features = LIMITS.cannotSee.map((l) => l.feature);
  for (const f of ['crevasses', 'seracs', 'snowpack', 'cornices']) assert.ok(features.includes(f), f);
  assert.match(LIMITS.bulletin.quote, /avalanche bulletins .* do not exist for the high Himalaya/);
  assert.equal(LIMITS.bulletin.verified, false);
  assert.ok(FLAGS.some((f) => /30-45 degree/.test(f) && /not taken from the research notes/.test(f)));
  assert.equal(PARAMS.releaseMinDeg, 30);
  assert.equal(PARAMS.releaseMaxDeg, 45);
});

test('avalanche slope band classes', () => {
  const at = (deg) => terrainHazardAt(synth((x) => 6000 - x * 1000 * tan(deg)), 0, 0).avalancheSlope;
  assert.equal(at(20).class, 'below-band');
  assert.equal(at(20).inReleaseBand, false);
  assert.equal(at(35).class, 'in-release-band');
  assert.equal(at(35).inReleaseBand, true);
  assert.equal(at(55).class, 'above-band');
  assert.equal(at(55).inReleaseBand, false);
});

test('point output: slope, aspect, range and basis on the release slope', () => {
  const t = ridge();
  const h = terrainHazardAt(t, 0.3, 0);
  assert.equal(h.basis, SYNTH_BASIS);
  assert.equal(h.inBounds, true);
  assert.ok(Math.abs(h.slopeDeg - 35) < 0.3);
  assert.ok(Math.abs(h.aspectDeg - 90) < 0.5);
  assert.ok(h.slopeDegRange.min <= h.slopeDeg && h.slopeDegRange.max >= h.slopeDeg);
  assert.equal(h.avalancheSlope.inReleaseBand, true);
  assert.equal(h.windLoading.class, 'unknown');
  for (const k of ['runout', 'fallConsequence']) assert.equal(typeof h[k].uncertainty, 'string');
});

test('runout reaches the foot of the slope and not the ridge behind it', () => {
  const t = ridge();
  const ro = computeRunout(t);
  assert.ok(ro.releaseCells > 0);
  assert.equal(computeRunout(t), ro, 'cached per terrain');

  // On the flat foot, beyond the base of the slope: itself not release terrain, but exposed.
  for (const x of [FOOT_X + 0.06, 0.7, 0.9]) {
    const h = terrainHazardAt(t, x, 0);
    assert.equal(h.avalancheSlope.inReleaseBand, false, `foot x=${x} is flat`);
    assert.equal(h.runout.exposed, true, `foot x=${x} is in the runout`);
    assert.equal(h.runout.class, 'beneath-release-slope');
    assert.ok(h.runout.maxReleaseDropM > 100);
  }
  // Mid-slope is release terrain and also has release cells above it.
  assert.equal(terrainHazardAt(t, 0.3, 0).runout.exposed, true);
  // Crest and everything behind it: nothing above, nothing traced.
  for (const x of [0, -0.04, -0.2, -0.5, -0.9]) {
    const h = terrainHazardAt(t, x, 0.02);
    assert.equal(h.runout.exposed, false, `x=${x} behind the ridge`);
    assert.equal(h.runout.class, 'no-trace-reaches');
    assert.equal(h.runout.maxReleaseDropM, null);
  }
  // Whole-grid check: no runout cell lies west of the crest.
  const crestCol = Math.round(t.kmToGrid(0, 0).col);
  for (let r = 0; r < t.rows; r++) for (let c = 0; c <= crestCol; c++) assert.equal(ro.pathCount[r * t.cols + c], 0);
});

test('runout stops at the alpha angle on a long flat', () => {
  // 100 m of 35 degree slope, then 1.6 km of flat: alpha 20 gives about 275 m total reach.
  const t = synth((x) => 5000 + Math.max(0, 100 - Math.max(0, x + 0.8) * 1000 * tan(35)), { cols: 201 });
  const reach = -0.8 + 100 / tan(20) / 1000;
  assert.equal(terrainHazardAt(t, reach - 0.05, 0).runout.exposed, true);
  assert.equal(terrainHazardAt(t, reach + 0.05, 0).runout.exposed, false);
  assert.equal(terrainHazardAt(t, 0.5, 0).runout.exposed, false);
  // A shallower cut-off angle runs further.
  assert.equal(terrainHazardAt(t, reach + 0.05, 0, { alphaMinDeg: 15 }).runout.exposed, true);
});

test('lee and windward loading from aspect versus wind direction', () => {
  const t = ridge(); // east-facing release slope
  const cls = (windFromDeg, x = 0.3) => terrainHazardAt(t, x, 0, { windFromDeg }).windLoading;
  assert.equal(cls(270).class, 'lee'); // westerly wind loads the east face
  assert.ok(cls(270).angleFromLeeDeg < 1);
  assert.equal(cls(300).class, 'lee');
  assert.equal(cls(90).class, 'windward');
  assert.equal(cls(0).class, 'cross');
  assert.equal(cls(180).class, 'cross');
  assert.equal(cls(630).class, 'lee'); // 630 = 270
  // The 15 degree west face is lee to an easterly.
  assert.equal(cls(90, -0.5).class, 'lee');
  assert.equal(cls(270, 0.8).class, 'not-applicable-gentle');
  assert.equal(cls(undefined).class, 'unknown');
});

test('fall consequence grows with steepness and the drop below', () => {
  const t = ridge();
  const high = terrainHazardAt(t, 0.05, 0).fallConsequence; // near the top of a 400 m, 35 degree face
  assert.equal(high.class, 'very-high');
  assert.equal(high.dropBelowM.min, 0); // never reaches the 40 degree threshold
  assert.ok(high.dropBelowM.max > 300 && high.dropBelowM.max <= 400, `drop ${high.dropBelowM.max}`);
  const low = terrainHazardAt(t, FOOT_X - 0.06, 0).fallConsequence; // just above the foot
  assert.ok(low.dropBelowM.max < 60);
  assert.ok(['moderate', 'high'].includes(low.class));
  assert.equal(terrainHazardAt(t, 0.8, 0).fallConsequence.class, 'not-indicated');
  assert.equal(terrainHazardAt(t, -0.5, 0).fallConsequence.class, 'not-indicated');
  // A 60 degree wall: min and max both see the whole drop.
  const wall = synth((x) => 5000 + Math.max(0, Math.min(500, -x * 1000 * tan(60))));
  const w = terrainHazardAt(wall, -0.1, 0).fallConsequence;
  assert.ok(w.dropBelowM.min > 100 && w.dropBelowM.min <= w.dropBelowM.max);
  assert.equal(w.class, 'high');
});

// A square synthetic terrain with 20 m cells, for crest and cliff-top cases.
const square = (fn) => synth(fn, { y0: -1, y1: 1, rows: 101 });

test('knife-edge ridge crest is not classed from its zero central-difference slope', () => {
  // North-south crest at 8000 m with 50 degree flanks on both sides.
  const t = square((x) => 8000 - Math.abs(x) * 1000 * tan(50));
  const h = terrainHazardAt(t, 0, 0);
  assert.ok(h.slopeDeg < 1, 'the central difference cancels on a symmetric crest');
  const f = h.fallConsequence;
  assert.equal(f.class, 'very-high');
  assert.ok(Math.abs(f.steepestDescentDeg - 50) < 1, `steepest descent ${f.steepestDescentDeg}`);
  assert.ok(f.fallSlopeDeg >= f.steepestDescentDeg);
  assert.equal(f.traceFrom, 'adjacent-ground');
  assert.ok(f.dropBelowM.max > 900, `drop ${f.dropBelowM.max}`);

  const sec = hazardAlongRoute(t, [[0, -0.8], [0, 0.8]]).sections[0];
  assert.equal(sec.fallConsequence.worstClass, 'very-high');
  assert.equal(sec.fallConsequence.classCounts['not-indicated'], 0);
  assert.ok(sec.fallConsequence.steepestDescentDeg > 49);
  assert.ok(sec.fallConsequence.largestDropBelowM.max > 900);
});

test('conical summit is not classed as benign', () => {
  const t = square((x, y) => 8000 - Math.hypot(x, y) * 1000 * tan(45));
  const f = terrainHazardAt(t, 0, 0).fallConsequence;
  assert.notEqual(f.class, 'not-indicated');
  assert.ok(f.steepestDescentDeg > 40);
  assert.ok(f.dropBelowM.max > 300);
});

test('flat bench near the lip of a cliff picks up the drop; the blind spot is stated', () => {
  // Flat at 7000 m for x < 0, then a 60 degree, roughly 800 m cliff.
  const t = square((x) => (x < 0 ? 7000 : 7000 - Math.min(x, 0.46) * 1000 * tan(60)));
  for (const x of [-0.02, -0.04]) {
    const h = terrainHazardAt(t, x, 0);
    assert.ok(h.slopeDeg < 1);
    assert.equal(h.fallConsequence.class, 'very-high', `bench at ${x}`);
    assert.ok(h.fallConsequence.dropBelowM.max > 700);
  }
  // Beyond the search radius nothing is found; the output must say what that means.
  const far = terrainHazardAt(t, -0.3, 0).fallConsequence;
  assert.equal(far.class, 'not-indicated');
  assert.match(far.uncertainty, /ridge crest, summit or cliff-top bench/);
  assert.match(far.uncertainty, /not that a fall is harmless/);
  assert.ok(LIMITS.other.some((l) => /bench or broad crest/.test(l) && /not-indicated/.test(l)));
  assert.ok(FLAGS.some((f) => /not-indicated/.test(f) && /does not assert/.test(f)));
});

test('no fall-consequence class is called low or safe', () => {
  const t = ridge();
  const res = hazardAlongRoute(t, line, { sections: route.sections });
  for (const s of res.sections.filter((x) => x.resolved)) {
    for (const k of Object.keys(s.fallConsequence.classCounts)) assert.ok(!/low|safe|none/.test(k), k);
  }
});

test('elevation carries a range and an uncertainty record', () => {
  const h = terrainHazardAt(ridge(), 0.2, 0);
  assert.ok(h.elevRangeM.min < h.elevM && h.elevRangeM.max > h.elevM);
  assert.equal(h.elevUncertainty.verified, false);
  assert.ok(h.elevUncertainty.plusMinusM > 0);
  const out = terrainHazardAt(ridge(), 5, 5);
  assert.equal(out.elevRangeM, null);
});

test('out-of-bounds point returns nulls and still carries the basis', () => {
  const h = terrainHazardAt(ridge(), 5, 5, { windFromDeg: 270 });
  assert.equal(h.basis, SYNTH_BASIS);
  assert.equal(h.inBounds, false);
  assert.equal(h.slopeDeg, null);
  assert.equal(h.runout, null);
});

const route = {
  sections: [
    { id: 'back-slope', name: 'Back slope', from: 'bc', to: 'crest', hazards: [{ type: 'crevasse', severity: 2, note: 'documented' }], hoursUp: null, hoursDown: null, fixedRope: null },
    { id: 'east-face', name: 'East face', from: 'crest', to: 'foot', hazards: [{ type: 'avalanche', severity: 3, note: 'documented' }, { type: 'serac', severity: 3, note: 'documented' }], hoursUp: null, hoursDown: null, fixedRope: true },
    { id: 'flat', name: 'Flat', from: 'foot', to: 'far', hazards: [], hoursUp: null, hoursDown: null, fixedRope: false },
    { id: 'ghost', name: 'Not on line', from: 'far', to: 'nowhere', hazards: [], hoursUp: null, hoursDown: null, fixedRope: null },
  ],
};
const line = [
  { id: 'bc', x: -0.8, y: 0 }, { id: 'crest', x: 0, y: 0 }, { id: 'foot', x: FOOT_X, y: 0 }, { id: 'far', x: 0.95, y: 0 },
];

test('hazardAlongRoute aggregates per route section', () => {
  const t = ridge();
  const res = hazardAlongRoute(t, line, { sections: route.sections, windFromDeg: 270 });
  assert.equal(res.basis, SYNTH_BASIS);
  // A 20 m grid cannot be averaged to 30 m cells in whole steps: LIMITS says so beside the rest.
  assert.deepEqual(res.limits, limitsFor(t));
  assert.equal(res.limits.cannotSee, LIMITS.cannotSee);
  assert.ok(res.limits.other.some((l) => /not comparable with peaks on 30 m terrain/.test(l)));
  assert.equal(res.slopeGrid.baselineMatches30m, false);
  assert.equal('comparableWith30m' in res.slopeGrid, false);
  assert.deepEqual(res.sections.map((s) => s.sectionId), ['back-slope', 'east-face', 'flat', 'ghost']);
  for (const s of res.sections) assert.equal(s.basis, SYNTH_BASIS);
  const [back, face, flat, ghost] = res.sections;

  assert.equal(back.avalancheSlope.fractionInReleaseBand, 0);
  assert.equal(back.runout.fractionExposed, 0);
  // The gentle back slope itself is 'not-indicated', but the section ends on the crest
  // above the 400 m east face, and the crest must not be reported as benign.
  assert.ok(back.fallConsequence.classCounts['not-indicated'] > 30);
  assert.equal(back.fallConsequence.worstClass, 'very-high');
  assert.ok(back.fallConsequence.steepestDescentDeg > 30);
  assert.ok(back.windLoading.fractionWindward > 0.8);
  assert.ok(Math.abs(back.ascentM - 800 * tan(15)) < 2);

  assert.ok(face.avalancheSlope.fractionInReleaseBand > 0.85);
  assert.ok(face.runout.fractionExposed > 0.85);
  assert.ok(face.windLoading.fractionLee > 0.85);
  assert.equal(face.fallConsequence.worstClass, 'very-high');
  assert.ok(face.slopeDeg.max > 34 && face.slopeDeg.max < 36);
  assert.ok(Math.abs(face.distanceKm - FOOT_X) < 1e-9);
  // The foot falls between grid nodes, so the kink is rounded by a few metres.
  assert.ok(Math.abs(face.descentM - 400) < 10, `descent ${face.descentM}`);

  assert.equal(flat.avalancheSlope.fractionInReleaseBand, 0);
  assert.ok(flat.runout.fractionExposed > 0.9, 'flat below the face is in the runout');
  // Only the first sample, on the kink at the foot, still has a lee-facing slope.
  assert.ok(flat.windLoading.fractionLee < 0.1);

  assert.equal(ghost.resolved, false);
  assert.equal(ghost.samples, 0);

  // No single score anywhere.
  for (const s of res.sections) for (const k of ['score', 'rating', 'risk', 'verdict', 'go']) assert.ok(!(k in s));
});

test('hazardAlongRoute without sections uses polyline legs; no wind gives null fractions', () => {
  const res = hazardAlongRoute(ridge(), [[-0.8, 0], [0, 0], [0.9, 0], [1.5, 0]]);
  assert.deepEqual(res.sections.map((s) => s.sectionId), ['leg-1', 'leg-2', 'leg-3']);
  assert.equal(res.sections[0].windLoading.fractionLee, null);
  assert.ok(res.sections[2].outOfBounds > 0);
  assert.ok(res.sections[2].samples > 0);
});

test('mergeWithRouteHazards keeps documented and derived side by side', () => {
  const t = ridge();
  const derived = hazardAlongRoute(t, line, { sections: route.sections });
  const before = JSON.stringify(route);
  const merged = mergeWithRouteHazards(derived, route.sections);
  assert.equal(JSON.stringify(route), before, 'route data is not mutated');
  assert.equal(merged.basis, SYNTH_BASIS);
  assert.equal(merged.combinedScore, null);
  assert.equal(merged.sections.length, route.sections.length);
  const face = merged.sections[1];
  assert.equal(face.basis, SYNTH_BASIS);
  assert.equal(face.sectionId, 'east-face');
  assert.deepEqual(face.documented.hazards, route.sections[1].hazards);
  assert.equal(face.documented.fixedRope, true);
  assert.deepEqual(face.documented.notVisibleInTerrain, ['serac']);
  assert.equal(face.terrainDerived, derived.sections[1]);
  assert.deepEqual(merged.sections[0].documented.notVisibleInTerrain, ['crevasse']);
  for (const s of merged.sections) for (const k of ['score', 'rating', 'risk', 'verdict']) assert.ok(!(k in s));
  // Accepts the bare section array too, and tolerates sections with no derived entry.
  const partial = mergeWithRouteHazards(derived.sections.slice(0, 1), route.sections);
  assert.ok(partial.sections[0].terrainDerived);
  assert.equal(partial.sections[1].terrainDerived, null);
  assert.equal(mergeWithRouteHazards(null, route.sections).sections[2].terrainDerived, null);
});

const everestJson = fileURLToPath(new URL('../terrain/everest.json', import.meta.url));
const everestBin = fileURLToPath(new URL('../terrain/everest.bin', import.meta.url));
const haveEverest = existsSync(everestJson) && existsSync(everestBin);

test('Everest terrain as the web tool loads it (finer grid): hazard layer runs end to end on slopes averaged to 30 m cells', () => {
  const t = loadIndexedTerrain('everest');
  assert.equal(t.cols, 2305);
  const ro = computeRunout(t);
  assert.equal(ro.cols, 1153, 'runout is traced on the averaged grid, not on 5.3 million nodes');
  assert.ok(ro.releaseCells > 0);
  const h = terrainHazardAt(t, 0.2, -0.2, { windFromDeg: 270 });
  assert.equal(h.basis, 'geometry-only, 16 m terrain averaged to 30 m cells (slope over 30-60 m as on the 30 m peaks; classes not directly comparable with theirs), not an avalanche forecast');
  assert.ok(h.slopeDeg >= 0 && h.slopeDeg < 90);
  assert.equal(h.elevM, t.elevationAt(0.2, -0.2), 'height comes from the finer grid');
  const res = hazardAlongRoute(t, [[t.x0Km * 0.5, t.y0Km * 0.5], [0, 0]], { windFromDeg: 270, stepKm: 0.1 });
  assert.equal(res.sections.length, 1);
  assert.ok(res.sections[0].samples > 0);
  // The summit and the highest node sit on the most exposed ground of the massif.
  const top = t.meta.highestNode;
  for (const [x, y] of [[0, 0], [top.xKm, top.yKm]]) {
    const s = terrainHazardAt(t, x, y);
    assert.notEqual(s.fallConsequence.class, 'not-indicated', `summit area at ${x}, ${y}`);
    assert.ok(s.elevRangeM.max >= 8849 - 1, 'range reaches the surveyed height');
    // The fill mask says both heights rest on measured nodes, so the range is the finer grid's
    // own one-point figure. A filled patch lies within reach of the hazard figures (about 110 m
    // east of the summit), and that is marked.
    assert.equal(t.gapFill.mode, 'mask');
    assert.equal(t.filledAt(x, y), false);
    assert.equal(s.elevRangeM.max - s.elevRangeM.min, 2 * t.elevUncertainty.plusMinusM);
    assert.equal(s.gapFill.mode, 'mask');
    assert.equal(s.gapFill.heightFilled, false);
    assert.match(s.elevUncertainty.basis, /not a measured accuracy/);
  }
  // Without the mask the older block rule applies: the summit's block holds filled nodes, so
  // the range there is the 30 m model's.
  const blocks = loadIndexedTerrain('everest', { noMask: true });
  assert.equal(blocks.gapFill.mode, 'blocks');
  const b = terrainHazardAt(blocks, 0, 0);
  assert.equal(b.elevRangeM.max - b.elevRangeM.min, 2 * blocks.gapFill.fillAllowanceM);
  assert.equal(b.gapFill.filledNearby, true);
});

test('Everest 30 m terrain (the fallback): hazard layer runs end to end', { skip: haveEverest ? false : 'terrain/everest.json/.bin not present' }, () => {
  const t = createTerrain(JSON.parse(readFileSync(everestJson, 'utf8')), readFileSync(everestBin));
  const ro = computeRunout(t);
  assert.ok(ro.releaseCells > 0, 'a Himalayan massif has ground in the release band');
  const h = terrainHazardAt(t, 0.2, -0.2, { windFromDeg: 270 });
  assert.equal(h.basis, EXACT_BASIS);
  assert.ok(h.slopeDeg >= 0 && h.slopeDeg < 90);
  const res = hazardAlongRoute(t, [[t.x0Km * 0.5, t.y0Km * 0.5], [0, 0]], { windFromDeg: 270, stepKm: 0.1 });
  assert.equal(res.sections.length, 1);
  assert.ok(res.sections[0].samples > 0);

  // The summit and the highest DEM cell sit on the most exposed ground of the massif.
  const top = t.meta.summit;
  for (const [x, y] of [[0, 0], [top.demMaxXKm, top.demMaxYKm]]) {
    const s = terrainHazardAt(t, x, y);
    assert.notEqual(s.fallConsequence.class, 'not-indicated', `summit area at ${x}, ${y}`);
    assert.ok(s.elevRangeM.max >= 8849 - 1, 'range reaches the surveyed height');
    assert.ok(s.elevRangeM.max - s.elevRangeM.min >= 200);
  }
});
