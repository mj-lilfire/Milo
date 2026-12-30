// Lengthens the mapped line of a route with a stretch of another route's mapped line, where the two
// routes share it. data/shared-stretches.json holds one entry per stretch, with its reason:
//   route, from   the route that gets the stretch, and the route whose routeLine holds it
//   start, end    [lat, lon] on that line: a mapped vertex, or a cut between two (at most 1 m off the line)
//   words         said to the reader; reason: why the routes share it, and what speaks against it
// The vertices are copied as they are. A stretch joins the line only where it starts at the line's own
// last point; anywhere else it is a piece of its own (breaksAfter) and nothing joins the two.
// The other route is not changed. Running it again changes nothing. After it:
//   node tools/build_readiness.mjs && node tools/build_references.mjs
// tests/shared-lines.test.js fails when a file is out of date.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { toLocalKm } from '../core/routes.js';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const json = (p) => JSON.parse(fs.readFileSync(at(p), 'utf8'));
const text = (o) => `${JSON.stringify(o, null, 2).replace(/\[\n\s+(-?[\d.e-]+),\n\s+(-?[\d.e-]+)\n\s+\]/g, '[$1, $2]').replace(/"breaksAfter": \[\n\s+(\d+)\n\s+\]/g, '"breaksAfter": [$1]')}\n`;
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const OFF_LINE_M = 1;

/** Where a point is on a line: { seg, t }; t is 0 at a vertex. Throws when it is not on it. */
function place(points, p, what) {
  const v = points.findIndex((q) => same(q, p));
  if (v >= 0) return { seg: v, t: 0 };
  const xy = (q) => { const k = toLocalKm(q[0], q[1], p[0], p[1]); return [k.x * 1000, k.y * 1000]; };
  let best = null;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = xy(points[i]), [bx, by] = xy(points[i + 1]), dx = bx - ax, dy = by - ay;
    const t = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(ax + dx * t, ay + dy * t);
    if (!best || d < best.d) best = { seg: i, t, d };
  }
  if (!(best.d <= OFF_LINE_M)) throw new Error(`${what} is ${best.d.toFixed(1)} m from the line it is said to be on`);
  return best;
}

/** The points of a stretch: the mapped vertices between its ends, and a cut end where an end is not a vertex. */
export function stretchPoints(line, e) {
  const a = place(line.points, e.start, `${e.route}: start`), b = place(line.points, e.end, `${e.route}: end`);
  if (!(b.seg + b.t > a.seg + a.t)) throw new Error(`${e.route}: the stretch runs downhill; give its lower end first`);
  if ((line.breaksAfter ?? []).some((i) => i >= a.seg && i < b.seg + b.t)) throw new Error(`${e.route}: the stretch crosses a break in the mapped line`);
  return [...(a.t ? [e.start] : []), ...line.points.slice(a.t ? a.seg + 1 : a.seg, b.seg + 1), ...(b.t ? [e.end] : [])];
}

/**
 * How the points were drawn (routeLine.made), for points a..b of a line, counted from a new first index.
 * A stretch that says the same as the one before it, on the same piece, is made one with it.
 */
function carry(into, stretches, a, b, first) {
  for (const s of stretches) {
    const from = Math.max(s.from, a), to = Math.min(s.to, b);
    if (to < from || (to === from && b > a)) continue;
    const q = { ...s, from: from - a + first, to: to - a + first }, last = into.at(-1);
    if (last && last.to === q.from && last.flying === q.flying && last.kind === q.kind) {
      last.to = q.to;
      last.ways = [...last.ways, ...q.ways.filter((w) => !last.ways.some((v) => v.osmId === w.osmId))];
    } else into.push(q);
  }
  return into;
}

/** { 'data/routes/…': text } of every route with an entry. */
export function buildSharedLines(entries = json('data/shared-stretches.json')) {
  const out = {};
  for (const id of [...new Set(entries.map((e) => e.route))]) {
    const r = json(`data/routes/${id}.json`), { shared: had = [], ...line } = r.routeLine;
    // The route's own line, without what an earlier run added.
    let points = line.points.slice(0, had.length ? had[0].afterPoint + 1 : undefined), breaks = (line.breaksAfter ?? []).filter((i) => i < points.length - 1);
    const shared = [], made = carry([], line.made.stretches.map((s) => ({ ...s, ways: [...s.ways] })), 0, points.length - 1, 0);
    for (const e of entries.filter((x) => x.route === id)) {
      if (e.from === id) throw new Error(`${id}: a stretch of its own line`);
      const other = json(`data/routes/${e.from}.json`), add = stretchPoints(other.routeLine, e), joined = same(points.at(-1), add[0]);
      shared.push({ afterPoint: points.length - 1, joined, from: e.from, osmId: other.routeLine.osmRelationId ?? other.routeLine.osmWayIds[0], source: other.routeLine.source, words: e.words, reason: e.reason, checkedOn: e.checkedOn });
      if (!joined) breaks.push(points.length - 1);
      // The stretch says how it was drawn in the words of the line it comes from. A cut end belongs to the segment it is on.
      const a = place(other.routeLine.points, e.start, 'start').seg, first = joined ? points.length - 1 : points.length;
      const own = carry([], other.routeLine.made.stretches.map((s) => ({ ...s, ways: [...s.ways] })), a, a + add.length - 1, first);
      carry(made, own, first, first + add.length - 1, first);
      points = [...points, ...(joined ? add.slice(1) : add)];
      line.osmWayIds = [...new Set([...line.osmWayIds, ...other.routeLine.osmWayIds])];
    }
    const { points: _, breaksAfter: __, ...head } = line;
    r.routeLine = { ...head, made: { ...line.made, stretches: made }, shared, ...(breaks.length ? { breaksAfter: breaks } : {}), points };
    out[`data/routes/${id}.json`] = text(r);
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [f, t] of Object.entries(buildSharedLines())) if (fs.readFileSync(at(f), 'utf8') !== t) { fs.writeFileSync(at(f), t); console.log(`${f} written`); }
}
