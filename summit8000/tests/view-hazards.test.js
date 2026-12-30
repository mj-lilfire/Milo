import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NO_SOURCED_VALUE, OVERLAY_CLASSES, compassPoint, normaliseDeg, hoursText, fixedRopeText, severityText,
  sectionAltRange, shareText, sectionSpan, sectionMidpoint, sectionPose, corridorPoints, classesOf,
  overlayCells, HAZARD_NOTE, HAZARD_COLOUR, HAZARD_KEY, HAZARD_SAY, OUTLINE_LEVELS, outlineFor, classLevel, sectionMarks, listedProfile, ticks, profileGeometry,
} from '../app/views/hazards-logic.js';
import { profileAlong } from '../core/terrain.js';
import { mergeWithRouteHazards } from '../core/hazard.js';

const poly = [
  { id: 'bc', name: 'Base', x: 0, y: 0, altM: 5000, altMinM: 5000, altMaxM: 5000 },
  { id: 'c1', name: 'Camp 1', x: 3, y: 0, altM: 6000, altMinM: 5900, altMaxM: 6100 },
  { id: 'top', name: 'Summit', x: 3, y: 4, altM: 8000, altMinM: 8000, altMaxM: 8000 },
];
const sections = [
  { id: 'low', name: 'Low', from: 'bc', to: 'c1' },
  { id: 'high', name: 'High', from: 'c1', to: 'top' },
];

test('nulls in documented fields read "no sourced value", never a blank or a zero', () => {
  assert.equal(hoursText(null), NO_SOURCED_VALUE);
  assert.equal(hoursText(undefined), NO_SOURCED_VALUE);
  assert.equal(fixedRopeText(null), NO_SOURCED_VALUE);
  assert.equal(hoursText({ min: 4, max: 8 }), '4\u20138 h');
  assert.equal(hoursText({ min: 3, max: 3 }), '3 h');
  assert.equal(fixedRopeText(true), 'yes');
  assert.equal(fixedRopeText(false), 'no');
});

test('severity is worded as an ordinal out of three', () => {
  assert.equal(severityText(2), 'severity 2 of 3');
  assert.equal(severityText(null), 'severity not given');
});

test('compass points and degree wrapping', () => {
  assert.equal(compassPoint(0), 'N');
  assert.equal(compassPoint(270), 'W');
  assert.equal(compassPoint(359), 'N');
  assert.equal(compassPoint(225), 'SW');
  assert.equal(compassPoint(NaN), '');
  assert.equal(normaliseDeg(-90), 270);
  assert.equal(normaliseDeg(720), 0);
});

test('shareText rounds a fraction and keeps a missing value visible', () => {
  assert.equal(shareText(0.276), '28%');
  assert.equal(shareText(0), '0%');
  assert.equal(shareText(null), '\u2014');
});

test('section altitude range spans both waypoints, using the sourced spread', () => {
  const route = { waypoints: [
    { id: 'a', altM: { min: 7162, max: 7400, typical: 7200 } },
    { id: 'b', altM: { min: 7925, max: 7925, typical: 7925 } },
  ] };
  assert.deepEqual(sectionAltRange(route, { from: 'a', to: 'b' }), { min: 7162, max: 7925, fromM: 7200, toM: 7925 });
  assert.equal(sectionAltRange(route, { from: 'a', to: 'missing' }), null);
});

test('section span and midpoint follow the polyline, in either direction', () => {
  assert.deepEqual(sectionSpan(poly, sections[1]), { fromIndex: 1, toIndex: 2 });
  assert.deepEqual(sectionSpan(poly, { from: 'top', to: 'c1' }), { fromIndex: 1, toIndex: 2 });
  assert.equal(sectionSpan(poly, { from: 'bc', to: 'nowhere' }), null);
  const mid = sectionMidpoint(poly, sections[1]);
  assert.equal(mid.x, 3);
  assert.equal(mid.y, 2);
  assert.equal(mid.altM, 7000);
  assert.equal(mid.lengthKm, 4);
  // a section spanning two legs: midpoint by distance, not by vertex count
  const whole = sectionMidpoint(poly, { from: 'bc', to: 'top' });
  assert.ok(Math.abs(whole.x - 3) < 1e-9 && Math.abs(whole.y - 0.5) < 1e-9);
});

test('section pose looks at the midpoint from behind and above the lower end', () => {
  const pose = sectionPose(poly, sections[1]);
  assert.deepEqual(pose.target, { xKm: 3, yKm: 2, altM: 7000 });
  assert.equal(pose.position.xKm, 3);
  assert.ok(pose.position.yKm < 2, 'camera sits on the from-side of the section');
  assert.ok(pose.position.altM > pose.target.altM);
  assert.equal(sectionPose(poly, { from: 'x', to: 'y' }), null);
});

test('corridor points are unique cell centres within the half width and inside bounds', () => {
  const pts = corridorPoints(poly, { halfWidthKm: 0.25, cellKm: 0.1, originX: -10, originY: -10 });
  const keys = new Set(pts.map((p) => `${p.x.toFixed(4)},${p.y.toFixed(4)}`));
  assert.equal(keys.size, pts.length);
  for (const p of pts) {
    const dLow = Math.hypot(p.x - Math.min(3, Math.max(0, p.x)), p.y);
    const dHigh = Math.hypot(p.x - 3, p.y - Math.min(4, Math.max(0, p.y)));
    assert.ok(Math.min(dLow, dHigh) <= 0.25 + 1e-9);
    // centred on the grid: (x - origin) / cell is a half-integer
    assert.ok(Math.abs((((p.x + 10) / 0.1) % 1) - 0.5) < 1e-6);
  }
  // about corridor area / cell area (centres exactly on the edge count, hence the slack)
  assert.ok(pts.length > 300 && pts.length < 460, String(pts.length));
  const clipped = corridorPoints(poly, { halfWidthKm: 0.25, cellKm: 0.1, originX: -10, originY: -10, bounds: { x0: 0, x1: 1, y0: -1, y1: 1 } });
  assert.ok(clipped.length > 0 && clipped.every((p) => p.x >= 0 && p.x <= 1));
  assert.throws(() => corridorPoints(poly, { cellKm: 0 }), RangeError);
});

test('classesOf reads the core classes without inventing any', () => {
  const h = {
    inBounds: true,
    avalancheSlope: { inReleaseBand: true },
    runout: { exposed: false },
    fallConsequence: { class: 'very-high' },
    windLoading: { class: 'cross' },
  };
  assert.deepEqual(classesOf(h), { avalanche: true, runout: false, fall: 3, lee: false });
  assert.deepEqual(classesOf({ inBounds: false }), { avalanche: false, runout: false, fall: 0, lee: false });
  assert.equal(classesOf({ ...h, fallConsequence: { class: 'not-indicated' } }).fall, 0);
  assert.equal(classesOf({ ...h, windLoading: { class: 'lee' } }).lee, true);
});

test('overlay cells: one cell per point, enabled classes only, counts kept per class', () => {
  const samples = [
    { x: 0, y: 0, classes: { avalanche: true, runout: true, fall: 2, lee: false } },
    { x: 1, y: 0, classes: { avalanche: false, runout: true, fall: 0, lee: true } },
    { x: 2, y: 0, classes: { avalanche: false, runout: false, fall: 0, lee: false } },
  ];
  const all = overlayCells(samples, { avalanche: true, runout: true, fall: true, lee: true }, 0.06);
  assert.equal(all.cells.length, 2);
  assert.equal(all.cells[0].kind, 'avalanche');
  assert.equal(all.cells[1].kind, 'runout');
  assert.deepEqual(all.counts, { avalanche: 1, runout: 2, fall: 1, lee: 1 });
  assert.equal(all.sampled, 3);
  const fallOnly = overlayCells(samples, { avalanche: false, runout: false, fall: true, lee: false }, 0.06);
  assert.equal(fallOnly.cells.length, 1);
  assert.equal(fallOnly.cells[0].kind, 'fall');
  assert.equal(fallOnly.cells[0].color, OVERLAY_CLASSES.find((c) => c.id === 'fall').color);
  assert.equal(fallOnly.cells[0].sizeKm, 0.06);
  assert.equal(overlayCells(samples, {}, 0.06).cells.length, 0);
  // No field on a cell is a combined score: the level is that of the one class it is drawn as.
  for (const c of all.cells) assert.deepEqual(Object.keys(c).sort(), ['color', 'kind', 'level', 'sizeKm', 'x', 'y']);
  assert.deepEqual(all.cells.map((c) => c.level), [1, 0.6]);
  assert.equal(fallOnly.cells[0].level, 0.67);
});

test('hazard areas: the outlines and the words are the ones the Unreal viewer uses', () => {
  const cpp = fs.readFileSync(new URL('../unreal/Source/Summit8000/Embed/S8KEmbedSubsystem.cpp', import.meta.url), 'utf8');
  assert.ok(cpp.includes(`TEXT("${HAZARD_NOTE}")`), HAZARD_NOTE);
  assert.ok(cpp.includes(`TEXT("${HAZARD_KEY}")`), HAZARD_KEY);
  assert.equal(HAZARD_COLOUR, 'Colour: type of ground. Outline: how serious, not how likely.');
  assert.ok(cpp.includes(`TEXT("${HAZARD_COLOUR}")`), HAZARD_COLOUR);
  assert.ok(cpp.includes(`TEXT("${HAZARD_SAY.failed}")`), HAZARD_SAY.failed);
  assert.equal(HAZARD_SAY.none, 'No ground here meets the slope limits. This does not mean there is no hazard.');
  assert.equal(HAZARD_SAY.working, 'Hazard areas are not shown yet.');
  const band = cpp.match(/Cell\.Level >= ([\d.]+)f \? 2 : \(Cell\.Level >= ([\d.]+)f \? 1 : 0\)/);
  assert.deepEqual([Number(band[1]), Number(band[2])], [OUTLINE_LEVELS.solid, OUTLINE_LEVELS.dashed]);
  assert.deepEqual(['avalanche', 'runout', 'lee'].map((c) => outlineFor(classLevel(c))), ['solid', 'dashed', 'dotted']);
  assert.deepEqual([3, 2, 1].map((v) => outlineFor(classLevel('fall', v))), ['solid', 'dashed', 'dotted']);
});

// Tilted plane rising 100 m per km north of y = 0.
const fakeTerrain = {
  cellXKm: 0.5, cellYKm: 0.5,
  elevUncertainty: { plusMinusM: 100 },
  elevationAt: (x, y) => (x < 0 ? NaN : 5000 + y * 100 + x * 300),
  slopeDegAt: () => 17.5,
};

test('section marks take their distances from the core profile vertices', () => {
  const prof = profileAlong(fakeTerrain, poly, 0.5);
  const marks = sectionMarks(prof.samples, poly, sections);
  assert.deepEqual(marks.map((m) => [m.number, m.startKm, m.endKm]), [[1, 0, 3], [2, 3, 7]]);
  const missing = sectionMarks(prof.samples, poly, [{ id: 'x', from: 'bc', to: 'gone' }]);
  assert.equal(missing[0].startKm, null);
});

test('listed profile accumulates chord distance and keeps the altitude spread', () => {
  const lp = listedProfile(poly);
  assert.deepEqual(lp.map((p) => p.distKm), [0, 3, 7]);
  assert.deepEqual([lp[1].altMinM, lp[1].altMaxM], [5900, 6100]);
});

test('ticks are round numbers inside the range', () => {
  assert.deepEqual(ticks(0, 10, 5), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(ticks(5200, 8900, 4), [6000, 7000, 8000]);
  assert.deepEqual(ticks(1, 1), []);
});

test('profile geometry scales cover the elevation range band and the listed altitudes', () => {
  const prof = profileAlong(fakeTerrain, poly, 0.5);
  const g = profileGeometry({ samples: prof.samples, listed: listedProfile(poly), width: 800 });
  assert.equal(g.totalKm, 7);
  assert.ok(g.elevMin <= 4900 && g.elevMax >= 8000);
  assert.equal(g.x(0), g.padL);
  assert.equal(g.x(7), 800 - g.padR);
  assert.ok(g.yElev(8000) < g.yElev(5000));
  assert.ok(g.ySlope(45) < g.ySlope(30));
  assert.ok(g.ySlope(30) <= g.slopeTop + g.slopeH && g.ySlope(999) === g.slopeTop);
  assert.match(g.elevPath, /^M/);
  assert.match(g.elevBandPath, /Z$/);
  assert.match(g.slopePath, /^M/);
  assert.equal(g.hasSlope, true);
});

test('profile geometry without terrain draws the listed altitudes only', () => {
  const g = profileGeometry({ listed: listedProfile(poly), width: 360 });
  assert.equal(g.hasSlope, false);
  assert.equal(g.elevPath, '');
  assert.match(g.listedPath, /^M/);
  assert.ok(g.height < 260);
});

test('a gap in the profile (samples outside the terrain) breaks the line instead of joining across it', () => {
  const gappy = [{ ...poly[0], x: -1 }, poly[1], poly[2]];
  const prof = profileAlong(fakeTerrain, gappy, 0.5);
  assert.ok(prof.outOfBounds > 0);
  const g = profileGeometry({ samples: prof.samples, width: 800 });
  assert.equal((g.elevPath.match(/M/g) || []).length, 1);
  assert.ok(!g.elevPath.startsWith(`M${g.x(0).toFixed(1)}`));
});

test('documented and derived values stay side by side: the merged structure has no combined score', () => {
  const merged = mergeWithRouteHazards(
    [{ sectionId: 'low', resolved: true }],
    [{ id: 'low', name: 'Low', from: 'bc', to: 'c1', hazards: [{ type: 'serac', severity: 3, note: 'n' }], fixedRope: null },
      { id: 'high', name: 'High', from: 'c1', to: 'top', hazards: [], fixedRope: true }]);
  assert.equal(merged.combinedScore, null);
  assert.deepEqual(merged.sections[0].documented.notVisibleInTerrain, ['serac']);
  assert.equal(merged.sections[1].terrainDerived, null);
});

test('hazard class colours: the table for the Unreal session is the colours the page uses', () => {
  const doc = fs.readFileSync(new URL('../tools/README-terrain.md', import.meta.url), 'utf8');
  for (const c of OVERLAY_CLASSES) assert.ok(doc.includes(`\`"${c.id}"\` ${c.color}`), c.id);
});

test('how far the hazards of a route were checked is what its file says, and no check never reads as one', async () => {
  const { hazardSourcing } = await import('../app/views/hazards-logic.js');
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../data/routes/', import.meta.url);
  const files = readdirSync(dir).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')));
  const by = Object.fromEntries(files.map((r) => [r.id, hazardSourcing(r)]));
  assert.equal(by['everest-south-col'].label, 'Partly checked');
  assert.match(by['everest-south-col'].text, /the remaining hazard notes were not/);
  assert.equal(by['k2-abruzzi'].level, 'notes');
  assert.match(by['manaslu-ne-face'].text, /take none of them as checked/);
  for (const [id, s] of Object.entries(by)) { assert.match(s.text, /Severity 1 to 3 is an editorial reading, not a sourced figure/, id); assert.ok(s.open.length > 0, id); }
  for (const r of [{}, { verification: null }, { verification: {}, flags: ['unverified-at-source: the hazard notes were read at source'] }]) assert.equal(hazardSourcing(r).label, 'Unverified at source');
});
