// One test per finding of the review of 2026-12-30: each asserts that what the reviewer saw is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadIndexedTerrain, loadGlo30Terrain, peaks, peakById, readJson, terrainIndex } from './helpers/terrain-files.js';
import { disagreementFor } from '../tools/terrain_disagreement.mjs';
import { createTerrain, flagsFor, lineOfSight, losAllowance, profileAlong, terrainWording } from '../core/terrain.js';
import {
  routePlacement, placementNotes, sampledLineText, waypointStatusLine, waypointStatusText, validateRoute, validatePeaks,
  routeLines, NOT_PLACED_LIMIT_M, SUMMIT_LOW_NOTE_M,
} from '../core/routes.js';
import * as hazard from '../core/hazard.js';
import { losSummary } from '../app/views/view3d-logic.js';
import { profileOverRuns, profileGeometry } from '../app/views/hazards-logic.js';
import { summitHeightNote } from '../app/ui.js';
import { teamView } from '../app/views/live-logic.js';
import { buildSampleScenario } from '../app/scenario.js';
import { routeScene, markersScene } from '../app/embed.js';
import { sanitizePayload, PROTOCOL_VERSION } from '../app/bridge.js';

const routes = Object.fromEntries(peaks.flatMap((p) => p.routes).map((id) => [id, readJson(`data/routes/${id}.json`)]));
const FINE = Object.keys(terrainIndex.peaks).filter((id) => terrainIndex.peaks[id].fallback);
const terrains = new Map();
const terrainOf = (id) => { if (!terrains.has(id)) terrains.set(id, loadIndexedTerrain(id)); return terrains.get(id); };
const placed = (id) => { const r = routes[id], p = peakById(r.peakId), t = terrainOf(p.id); return { r, p, t, pl: routePlacement(r, p, t) }; };
const clone = (o) => JSON.parse(JSON.stringify(o));
const wp = (pl, id) => pl.waypoints.find((w) => w.id === id);
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} vs ${b}`);

test('M1: no sight line between waypoints is settled inside the 30 m allowance or the model disagreement', () => {
  let inside = 0;
  for (const id of ['everest-south-col', 'everest-north-col', 'cho-oyu-nw-ridge']) {
    const { t, p, pl } = placed(id);
    const glo = loadGlo30Terrain(p.id).elevUncertainty.plusMinusM;
    for (const a of pl.placed) for (const b of pl.placed) {
      if (a.index >= b.index) continue;
      const los = lineOfSight(t, a, b), la = losAllowance(t, los);
      assert.ok(la.settleM >= glo && la.settleM >= p.terrainCheck.p95M && la.settleM > t.elevUncertainty.onePointM, `${id} ${a.id}-${b.id}`);
      if (los.visible === null || los.minClearanceM === null || Math.abs(los.minClearanceM) > glo) continue;
      inside++;
      assert.equal(losSummary(los, la.settleM).state, 'unsettled', `${id} ${a.id}-${b.id}: ${los.minClearanceM.toFixed(0)} m`);
    }
  }
  assert.ok(inside >= 19, `${inside} pairs lie inside the allowance`);
  // An all-measured line gets no narrower figure, and the notes say so.
  const t = terrainOf('cho-oyu');
  assert.equal(losAllowance(t, { gapFill: { allMeasured: true, crossesFilled: false } }).settleM, 153);
  assert.match(flagsFor(t).join('\n'), /clears \u00b1153 m.*the larger of.*\u00b14 m at one point\) never settles a sight line/);
  // Where the disagreement is the larger of the two, it is the one used.
  const more = createTerrain(t.meta, t.data, { trueSummitElevM: 8188, fillMask: t.fillMask, gapFillMeta: t.gapFillMeta, terrainCheck: { p95M: 200.2 } });
  assert.deepEqual([losAllowance(more).settleM, losAllowance(more).applied], [201, 'disagreement']);
});

test('M6: a measured height is never shown with less than the two models differ by, on any finer peak', () => {
  assert.equal(FINE.length, 11);
  for (const id of FINE) {
    const p = peakById(id), t = terrainOf(id), c = p.terrainCheck;
    // The recorded figures are what the script measures on the files in hand.
    const d = disagreementFor(id);
    assert.deepEqual([c.p95M, c.medianM, c.nodes, c.tileP95M, c.tileNodes, c.radiusKm, c.bySlope], [d.p95M, d.medianM, d.nodes, d.tileP95M, d.tileNodes, 5, d.bySlope], id);
    assert.ok(c.p95M >= c.tileP95M, `${id}: the ground near the summit is the stricter sample`);
    assert.match(c.basis, /not a measured accuracy/);
    const u = t.elevUncertainty;
    assert.equal(u.plusMinusM, Math.max(u.onePointM, u.spreadFloorM ?? 0, Math.ceil(c.p95M)), id);
  }
  assert.deepEqual(validatePeaks(peaks), []);
  assert.ok(validatePeaks([{ ...clone(peaks[0]), terrainCheck: { p95M: -1 } }]).some((e) => /terrainCheck\.p95M/.test(e)));
  const t = terrainOf('cho-oyu'), r = t.elevRangeAt(0, 0);
  assert.equal(r.max - r.min, 166, 'the \u00b14 m of the summit check is gone');
  assert.equal(terrainWording(t).heightNote, '\u00b183 m: the two terrain models differ by up to this much at 95% of measured points within 5 km of the summit; not a measured accuracy');
});

test('M2: the North Col line is two pieces that nothing joins, and no distance counts the jump', () => {
  const { r, p, t, pl } = placed('everest-north-col');
  assert.deepEqual(r.routeLine.breaksAfter, [372]);
  assert.deepEqual(pl.lines.map((l) => [l.kind, l.points.length]), [['mapped', 373], ['mapped', 647]]);
  const m = pl.mapped;
  const jump = Math.hypot(m.points[373].x - m.points[372].x, m.points[373].y - m.points[372].y);
  near(jump, 0.118, 0.001);
  let all = 0;
  for (let i = 1; i < m.points.length; i++) all += Math.hypot(m.points[i].x - m.points[i - 1].x, m.points[i].y - m.points[i - 1].y);
  near(m.lengthKm, all - jump, 1e-9);
  // No drawn line, no leg and no profiled stretch goes from the one end to the other.
  const same = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-9;
  const crosses = (pts) => pts.some((q, i) => i && same(pts[i - 1], m.points[372]) && same(q, m.points[373]));
  for (const pts of [...pl.lines.map((l) => l.points), ...pl.legs.map((l) => l.path), ...routeLines(pl)]) assert.equal(crosses(pts), false);
  // The two ways share a point, so the leg over the break still follows the map from end to end.
  assert.equal(pl.legs[0].kind, 'mapped');
  assert.ok(placementNotes(pl).some((n) => /^Break in the mapped line, .*Interim Camp: .*118 m apart.*No line is drawn across the break/.test(n)));
  // The host gets one mapped line per piece; the older field holds the longest.
  const s = routeScene(r, p, { placement: pl, terrain: t });
  assert.deepEqual(s.lines.map((l) => l.points.length), [373, 647]);
  assert.deepEqual(s.polyline, s.lines[1].points);
  assert.match(s.basis, /in 2 pieces that are not joined/);
  assert.equal(sanitizePayload('route', s).ok, true);
});

test('M2: a break with no shared point is not bridged, in either stored direction', () => {
  const { r, p, t } = placed('everest-south-col');
  const cut = clone(r);
  // Take twenty vertices out between Camp 1 and Camp 2.
  cut.routeLine.points.splice(140, 20);
  cut.routeLine.breaksAfter = [139];
  assert.deepEqual(validateRoute(cut), []);
  const flip = clone(cut);
  flip.routeLine.points.reverse();
  flip.routeLine.breaksAfter = [cut.routeLine.points.length - 2 - 139];
  for (const route of [cut, flip]) {
    const pl = routePlacement(route, p, t);
    assert.deepEqual(pl.lines.map((l) => l.points.length), [140, 451]);
    const kinds = pl.legs.map((l) => l.kind);
    assert.equal(kinds.filter((k) => k === 'chord').length, 1, 'the leg over the break is measured straight and said to be');
    assert.match(sampledLineText(pl), /where nothing is mapped, straight lines/);
    assert.ok(placementNotes(pl).some((n) => /^Break in the mapped line, .*nothing is mapped for \d+ m between one piece and the next/.test(n)));
  }
  for (const bad of [[], [0], [610], [5, 6], ['5'], 5]) assert.ok(validateRoute({ ...cut, routeLine: { ...cut.routeLine, breaksAfter: bad } }).some((e) => /breaksAfter/.test(e)), JSON.stringify(bad));
});

test('M3: positions the checker would not call verified are sourced, not verified, and say why', () => {
  for (const [route, id, why] of [['k2-abruzzi', 'c1', /Estimated by the mapper, not a GPS fix/], ['k2-abruzzi', 'c2', /Estimated by the mapper/],
    ['broad-peak-west-face', 'bc', /no accuracy stated/], ['everest-south-col', 'bc', /Nominal point.*617 m from the start of the mapped line/], ['lhotse-west-face', 'bc', /Nominal point/]]) {
    const w = wp(placed(route).pl, id);
    assert.deepEqual([w.positionVerified, w.mark, w.placed], [false, 'sourced', true], `${route}/${id}`);
    assert.match(waypointStatusLine(w), why);
    assert.match(waypointStatusLine(w), /Source: .*read 2026-12-30/);
  }
  for (const id of Object.keys(routes)) {
    const { pl } = placed(id);
    for (const w of pl.waypoints) {
      assert.ok(['sourced', 'derived', 'unverified'].includes(w.mark));
      const line = waypointStatusLine(w);
      if (w.mark === 'sourced') assert.match(line, /Source: /, `${id}/${w.id}`);
      if (w.mark === 'derived') assert.match(line, /Basis: worked out on .*sideways error is not known/, `${id}/${w.id}`);
      if (w.mark === 'unverified') assert.match(line, /position has no source|no source was found/i, `${id}/${w.id}`);
      assert.doesNotMatch(waypointStatusText(w), /(?<!un)verified/, `${id}/${w.id}`);
      // Off the ground is off the ground, sourced or not; only a main summit is excepted.
      if (w.offM !== null && Math.abs(w.offM) > NOT_PLACED_LIMIT_M) assert.equal(w.placed, w.kind === 'summit', `${id}/${w.id}`);
    }
    assert.match(placementNotes(pl)[0], /\u201cSourced\u201d means read from a named map object or page; not surveyed\./);
    assert.doesNotMatch(placementNotes(pl)[0], /\d verified/);
  }
  // A verified flag no longer keeps a camp on ground that does not fit it.
  const { r, p, t } = placed('everest-north-col'), c = clone(r);
  c.waypoints.find((w) => w.id === 'c1').altM = { min: 7500, max: 7500, typical: 7500 };
  assert.equal(wp(routePlacement(c, p, t), 'c1').placed, false);
  // A sourced position with positionVerified false has to say why.
  const k = clone(routes['k2-abruzzi']);
  delete k.waypoints.find((w) => w.id === 'c1').positionCaveat;
  assert.ok(validateRoute(k).some((e) => /needs a positionConflict or positionCaveat/.test(e)));
});

test('M4: the host gets no position for a waypoint that is not placed, and sample markers on unsourced camps are estimates', () => {
  assert.equal(PROTOCOL_VERSION, 1);
  let unsourced = 0;
  for (const id of Object.keys(routes)) {
    const { r, p, t, pl } = placed(id);
    const s = sanitizePayload('route', routeScene(r, p, { placement: pl, terrain: t })).payload;
    assert.ok(s.waypoints.every((w) => w.placed === true && w.placement !== 'unverified'), id);
    for (const w of s.notPlaced) assert.equal('positionKm' in w, false, `${id}/${w.id}`);
    assert.equal(s.waypoints.length + s.notPlaced.length, r.waypoints.length, id);
    for (const w of pl.placed.filter((q) => q.sourcing === 'unverified')) { unsourced++; assert.equal(s.notPlaced.find((q) => q.id === w.id).reason, 'position has no source'); }

    const sc = buildSampleScenario(r, p);
    const team = teamView({ scenario: sc, route: r, peak: p, now: sc.now, placement: pl });
    const at = Date.parse(sc.now);
    for (const k of markersScene(team, { now: sc.now }).markers) {
      const last = sc.fixes[k.id].filter((f) => Date.parse(f.time) <= at).at(-1);
      if (last.basisWaypointIds.some((b) => wp(pl, b).sourcing === 'unverified')) assert.equal(k.estimated, true, `${id}/${k.id}`);
    }
  }
  assert.ok(unsourced > 5);
  // K2's sample team stands at Camp 4, which nobody could source; Everest's stands on sourced camps.
  const markers = (id) => { const { r, p, pl } = placed(id), sc = buildSampleScenario(r, p); return markersScene(teamView({ scenario: sc, route: r, peak: p, now: sc.now, placement: pl }), { now: sc.now }).markers; };
  assert.equal(markers('k2-abruzzi').find((k) => k.id === 'support').estimated, true);
  assert.equal(markers('everest-south-col').find((k) => k.id === 'support').estimated, false);
});

test('M5: the note gives the distance from the drawn summit to the terrain\u2019s high point, on every peak', () => {
  for (const id of Object.keys(routes)) {
    const { p, t, pl } = placed(id), top = pl.waypoints.at(-1);
    const high = t.highestNear(0.3, top.x, top.y);
    near(Math.hypot(high.xKm - top.x, high.yKm - top.y) * 1000, high.offsetM, 1e-6);
    assert.ok(summitHeightNote(p, t, top).includes(`The summit is drawn ${Math.round(high.offsetM)} m from the terrain\u2019s highest point within 300 m of it`), id);
  }
  const { p, t, pl } = placed('makalu-nw-ridge'), top = pl.waypoints.at(-1);
  assert.match(summitHeightNote(p, t, top), /drawn 156 m from .*reads 8,243 m where it is drawn and 8,464 m at that point\. The terrain does not settle which/);
  assert.match(top.conflict, /30 m model \(Copernicus GLO-30\).*finer grid.*8,464 m, is about 156 m away.*Which of the two places is the true summit is not settled/);
  assert.doesNotMatch(JSON.stringify(routes['makalu-nw-ridge']), /coincides with/);
});

test('minor 1: a leg with a straight join at an end says so with its length', () => {
  for (const [id, leg, text] of [['everest-south-col', 0, /0\.62 km at Everest Base Camp/], ['lhotse-west-face', 0, /0\.62 km at Everest Base Camp/], ['broad-peak-west-face', 0, /0\.21 km at Base Camp/]]) {
    const { r, t, pl } = placed(id);
    assert.match(pl.legs[leg].joinText, text, id);
    assert.ok(placementNotes(pl).some((n) => n.startsWith('Straight joins:') && text.test(n)), id);
    assert.match(sampledLineText(pl), /with straight joins, not mapped, to waypoints off it: 0\.\d\d km in all/, id);
    const sec = hazard.hazardAlongRoute(t, pl.waypoints, { sections: r.sections, placement: pl }).sections[leg];
    assert.match(sec.lineJoins, text, id);
    assert.match(sec.uncertainty, text, id);
  }
});

// Flat measured ground with one filled node, for the two profile findings.
function flat(filledCols) {
  const n = 65, meta = { id: 'x', cols: n, rows: n, x0Km: -1, x1Km: 1, y0Km: -1, y1Km: 1, lat0: 0, lon0: 0, elevScale: 4, source: 'HMA 8 m, gaps from GLO-30', fillMask: { file: 'x.fill.bin' }, gapFilledShareGrid: { size: 1, values: [[0.01]] } };
  const mask = new Uint8Array(n * n);
  for (const c of filledCols) mask[32 * n + c] = 4;
  return createTerrain(meta, new Uint16Array(n * n).fill(20000), { trueSummitElevM: 5000, fillMask: mask });
}

test('minor 2: a profile\u2019s summary never says all measured over a sample marked filled', () => {
  const t = flat([33]), c = t.cellXKm;
  // A north-south line that meets the filled node only at the sample on its middle vertex.
  const prof = profileAlong(t, [[c, -c], [c, 0], [c, c]], c);
  assert.equal(prof.samples.filter((s) => s.filled).length, 1);
  assert.deepEqual([prof.gapFill.crossesFilled, prof.gapFill.allMeasured, prof.gapFill.filledSamples], [true, false, 1]);
  assert.ok(prof.gapFill.filledKm > 0);
  assert.match(prof.gapFill.note, /not measured 8 m data/);
  for (const id of Object.keys(routes)) {
    const { t: terrain, pl } = placed(id);
    for (const line of routeLines(pl)) {
      const q = profileAlong(terrain, line);
      if (q.gapFill) assert.equal(q.gapFill.allMeasured, !q.gapFill.crossesFilled && !q.samples.some((s) => s.filled || s.elevM === null), id);
      if (q.samples.some((s) => s.filled)) assert.equal(q.gapFill.crossesFilled, true, id);
    }
  }
});

test('minor 3: a slope worked out from a filled neighbour is marked, on the sample and on the chart', () => {
  const t = flat([33]), c = t.cellXKm;
  assert.deepEqual([t.filledAt(0, 0), t.slopeFilledAt(0, 0)], [false, true], 'measured height, slope from a filled node');
  assert.equal(t.slopeFilledAt(-3 * c, 0), false);
  assert.equal(t.slopeFilledAt(99, 0), null);
  const prof = profileAlong(t, [[0, -4 * c], [0, 4 * c]], c);
  assert.deepEqual(prof.samples.map((s) => s.slopeFilled), [false, false, false, false, true, false, false, false, false]);
  assert.equal(prof.gapFill.slopeFilledSamples, 1);
  assert.equal(profileGeometry({ samples: prof.samples }).slopeFilledSpans.length, 1);
  const { t: ev, pl } = placed('everest-north-col');
  const all = profileOverRuns(profileAlong, ev, pl);
  assert.equal(all.gapFill.slopeFilledSamples, all.samples.filter((s) => s.slopeFilled).length);
  assert.equal('slopeFilled' in profileAlong(terrainOf('dhaulagiri'), [[0, 0], [1, 1]]).samples[0], false);
});

test('minor 4: a summit drawn on terrain 50 m or more too low says so', () => {
  for (const id of Object.keys(routes)) {
    const top = placed(id).pl.waypoints.at(-1);
    assert.equal(top.terrainLow !== null, top.offM <= -SUMMIT_LOW_NOTE_M, `${id}: ${top.offM}`);
  }
  assert.match(waypointStatusText(placed('lhotse-west-face').pl.waypoints.at(-1)), /terrain model is low at this point \(terrain 8,443 m, listed 8,516 m\)/);
});

test('minor 6: no route flag still says a sourced waypoint has positionVerified false', () => {
  for (const [id, r] of Object.entries(routes)) {
    const top = r.waypoints.at(-1);
    for (const f of [...r.flags, ...(r.verification?.stillUnverified ?? [])]) {
      if (f.startsWith('positions-2026-12-30')) continue;
      const claims = /positionVerified[^.;]*(stays?|should stay|stay) false|positionVerified:false/.test(f);
      if (claims && top.positionVerified && /summit|positions/i.test(f)) assert.ok(/superseded/.test(f), `${id}: ${f.slice(0, 120)}`);
    }
  }
  assert.match(routes['everest-north-col'].flags.find((f) => f.startsWith('terrain-fit')), /^terrain-fit: \[superseded 2026-12-30/);
});

test('minor 7: the user guide names eleven peaks on finer terrain and explains the marks', () => {
  const guide = fs.readFileSync(new URL('../USER-GUIDE.md', import.meta.url), 'utf8');
  assert.match(guide, /live for eleven peaks/);
  for (const word of ['Sourced', 'Derived', 'Unverified', 'Not placed']) assert.ok(guide.includes(`**${word}**`), word);
  assert.doesNotMatch(guide, /live for Everest only/);
});
