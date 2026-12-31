// How each mapped line came about: said to the reader, and true to the tags in our own copies.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routePlacement, placementNotes, validateRoute } from '../core/routes.js';
import { followParts, madeAt } from '../app/flyover-path.js';
import { requiredNotes } from '../app/capture.js';
import { routeGpx } from '../app/gpx.js';

const at = (p) => new URL(`../${p}`, import.meta.url), read = (p) => JSON.parse(fs.readFileSync(at(p), 'utf8'));
const peaks = read('data/peaks.json'), routes = fs.readdirSync(at('data/routes/')).map((f) => read(`data/routes/${f}`)), mapped = routes.filter((r) => r.routeLine);
const COPIES = '../research_notes/8000m peaks simulator research foundation/camp-positions/';
// Every way whose tags the research copies hold: "way/123" -> tags.
const copied = new Map();
const walk = (v) => { if (!v || typeof v !== 'object') return; if (typeof v.osmId === 'string' && v.osmId.startsWith('way/') && (v.osmTags ?? v.tags)) copied.set(v.osmId, v.osmTags ?? v.tags); Object.values(v).forEach(walk); };
for (const f of fs.readdirSync(at(COPIES)).filter((x) => x.endsWith('.json'))) walk(read(COPIES + f));
const estimated = (tags) => Object.entries(tags).some(([k, v]) => /estimat|approx/i.test(`${k} ${v}`));

/** What is wrong with what a route says of its line, given every tag known of its ways. */
function faults(r) {
  const m = r.routeLine.made, out = [];
  if (!m) return ['does not say how its line was drawn'];
  const ways = new Map(m.stretches.flatMap((s) => s.ways.map((w) => [w.osmId, { s, tags: w.tags }])));
  for (const id of r.routeLine.osmWayIds) {
    const known = ways.get(id), tags = { ...(copied.get(id) ?? {}), ...(known?.tags ?? {}) };
    if (!known) { out.push(`${id} is in no stretch`); continue; }
    if (copied.has(id)) for (const [k, v] of Object.entries(copied.get(id))) if (known.tags[k] !== v) out.push(`${id}: tag ${k} is not as in the copy`);
    if (estimated(tags)) for (const [what, t] of [['words', m.words], ['short', m.short], ['flying', known.s.flying]]) if (!/estimated/.test(t)) out.push(`${id} is tagged estimated and ${what} does not say so`);
    if (/heatmap|strava/i.test(JSON.stringify(tags)) && !/tracks/.test(m.words)) out.push(`${id} is drawn from recorded tracks and the words do not say so`);
  }
  // And the other way round: nothing is claimed that no tag holds.
  const all = [...ways.values()].map((w) => JSON.stringify(w.tags)).join(' ');
  if (/estimated/.test(m.words) && !/estimated/.test(all)) out.push('says estimated, and no tag does');
  if (/heatmap/.test(m.words) && !/heatmap|strava/i.test(all)) out.push('says heatmap, and no tag does');
  if (/2bulu/.test(m.words) && !/2bulu/.test(all)) out.push('says 2bulu, and no tag does');
  return out;
}

test('every mapped line says how it was drawn, as its tags have it; a way tagged estimated is said to be', () => {
  assert.ok(copied.size >= 6 && estimated(copied.get('way/896493445')));
  for (const r of mapped) { assert.deepEqual(faults(r), [], r.id); assert.deepEqual(validateRoute(r), [], r.id); }
  const k2 = structuredClone(mapped.find((r) => r.id === 'k2-abruzzi'));
  k2.routeLine.made.words = 'The line is on OpenStreetMap.';
  assert.match(faults(k2).join(), /way\/896493445 is tagged estimated and words does not say so/);
  delete k2.routeLine.made.stretches[1].ways[0].tags.location;
  assert.match(faults(k2).join(), /tag location is not as in the copy/);
  k2.routeLine.made.stretches[1].to = 12;
  assert.ok(validateRoute(k2).some((e) => /do not cover the line/.test(e)));
});

test('it is said in the lists, in GPX, in References, in every picture with the route, and on the flight where it applies', () => {
  const osm = read('data/references.json').credits.find((c) => c.id === 'osm');
  for (const r of mapped) {
    const peak = peaks.find((p) => p.id === r.peakId), pl = routePlacement(r, peak, null), m = r.routeLine.made;
    assert.ok(placementNotes(pl).includes(m.words), r.id);
    assert.equal(routeGpx({ peak, route: r, placement: pl }).split(m.words).length, 3, `${r.id}: in the file and on its track`);
    assert.ok(requiredNotes({ light: 'L', route: true }, pl).includes(m.short), r.id);
    assert.ok(osm.made.some((q) => q.words === m.words && q.route.startsWith(peak.name)), r.id);
    for (const p of followParts(pl)) { assert.equal(p.made[0].fromKm, 0); assert.ok(Math.abs(p.made.at(-1).toKm - p.lengthKm) < 1e-9, r.id); }
  }
  assert.equal(osm.made.length, mapped.length);
  const k2 = mapped.find((r) => r.id === 'k2-abruzzi'), [part] = followParts(routePlacement(k2, peaks.find((p) => p.id === 'k2'), null));
  assert.equal(madeAt(part, 1).kind, 'path');
  assert.match(madeAt(part, part.lengthKm - 0.3).flying, /marked as estimated by its mapper/);
});
