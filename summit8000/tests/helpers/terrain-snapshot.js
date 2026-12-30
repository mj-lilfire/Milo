// The figures recorded in tests/fixtures/*-glo30-baseline.json. The fixtures were written by
// this same reading of the code as it was before the finer Everest grid was added, so a 30 m
// peak that still matches them has not changed.
import crypto from 'node:crypto';
import { profileAlong, lineOfSight, toMeshData } from '../../core/terrain.js';
import * as hazard from '../../core/hazard.js';
import { routePolylineKm } from '../../core/routes.js';
import { routeHazardCells } from '../../app/views/hazards-logic.js';

const r6 = (v) => (typeof v === 'number' ? +v.toFixed(6) : v);
const sha = (a) => crypto.createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex');

export function terrainSnapshot(t, route, peak) {
  const poly = routePolylineKm(route, peak);
  const prof = profileAlong(t, poly);
  const hz = hazard.hazardAlongRoute(t, poly, { sections: route.sections, windFromDeg: 270 });
  const cells = routeHazardCells(hazard, t, poly);
  const ro = hazard.computeRunout(t);
  const md = toMeshData(t, { step: 2 });
  const mid = poly[Math.floor(poly.length / 2)];
  const at = hazard.terrainHazardAt(t, mid.x, mid.y, { windFromDeg: 270 });
  const los = lineOfSight(t, poly[0], poly[poly.length - 1]);
  return {
    elevPlusMinusM: t.elevUncertainty.plusMinusM,
    profile: { samples: prof.samples.length, stepKm: r6(prof.stepKm), ascentM: r6(prof.ascentM), descentM: r6(prof.descentM), ascentRangeM: { min: r6(prof.ascentRangeM.min), max: r6(prof.ascentRangeM.max) }, totalDistKm: r6(prof.totalDistKm) },
    runout: { releaseCells: ro.releaseCells, pathCountSha: sha(ro.pathCount) },
    sections: hz.sections.map((s) => ({ id: s.sectionId, samples: s.samples, slopeDeg: { min: r6(s.slopeDeg.min), max: r6(s.slopeDeg.max), mean: r6(s.slopeDeg.mean) }, band: r6(s.avalancheSlope.fractionInReleaseBand), runout: r6(s.runout.fractionExposed), fall: s.fallConsequence.worstClass, classCounts: s.fallConsequence.classCounts, drop: { min: r6(s.fallConsequence.largestDropBelowM.min), max: r6(s.fallConsequence.largestDropBelowM.max) }, lee: r6(s.windLoading.fractionLee), ascentM: r6(s.ascentM) })),
    point: { x: r6(mid.x), y: r6(mid.y), elevM: r6(at.elevM), slopeDeg: r6(at.slopeDeg), aspectDeg: r6(at.aspectDeg), avalanche: at.avalancheSlope.class, runoutTraces: at.runout.releaseTracesThrough, fall: at.fallConsequence.class, fallSlopeDeg: r6(at.fallConsequence.fallSlopeDeg), wind: at.windLoading.class, basis: at.basis },
    cells: { count: cells.cells.length, sampled: cells.sampled, counts: cells.counts, cellKm: r6(cells.cellKm) },
    mesh: { cols: md.cols, rows: md.rows, triangles: md.indices.length / 3, positionsSha: sha(md.positions) },
    lineOfSight: { visible: los.visible, minClearanceM: r6(los.minClearanceM), distKm: r6(los.distKm), basis: los.basis },
  };
}
