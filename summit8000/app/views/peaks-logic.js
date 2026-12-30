// The list behind the opening globe: rows, search, and what is ready for each mountain.
// No DOM. Nothing here is typed in by hand for one mountain: a row comes from
// data/mountains.json (and, for a peak the tool already covers, data/peaks.json), and its state
// is worked out from the files that exist.

/**
 * Rows for the list, highest first. index: parsed data/mountains.json; peaks: data/peaks.json.
 * A row whose id is in peaks.json takes its name, height, position, countries and range from
 * there: that file is the only copy. Rows that lack what the globe needs are left out and named
 * in problems.
 */
export function mountainRows(index, peaks = []) {
  const byId = new Map(peaks.map((p) => [p.id, p]));
  const rows = [], problems = [], seen = new Set();
  for (const r of index?.mountains ?? []) {
    const p = byId.get(r.id);
    const row = {
      id: r.id, name: p?.name ?? r.name, heightM: p?.elevationM ?? r.heightM, heightSource: r.heightSource ?? null,
      lat: p?.summit?.lat ?? p?.lat ?? r.lat, lon: p?.summit?.lon ?? p?.lon ?? r.lon, countries: [...(p?.countries ?? r.countries ?? [])], range: p?.range ?? r.range ?? null,
      collection: r.collection ?? null, routes: p?.routes ?? [], built: Boolean(p),
    };
    const lacks = ['name', 'heightM', 'lat', 'lon'].filter((k) => (k === 'name' ? !row.name : !Number.isFinite(row[k])));
    if (!row.id || lacks.length || seen.has(row.id)) { problems.push(`${r.id ?? 'row without an id'}: ${seen.has(row.id) ? 'listed twice' : `no ${lacks.join(', ')}`}`); continue; }
    seen.add(row.id);
    rows.push(row);
  }
  rows.sort((a, b) => b.heightM - a.heightM || a.name.localeCompare(b.name));
  rows.forEach((r, i) => { r.rank = i; r.key = fold([r.name, r.range, ...r.countries].filter(Boolean).join(' ')); });
  return { rows, problems };
}

// Search ignores case and accents: "gasherbrum ii", "aconcagua", "cho oyu".
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Rows whose name, range or countries hold every word typed, within one range if one is chosen. */
export function findRows(rows, query = '', range = '') {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return rows.filter((r) => (!range || r.range === range) && words.every((w) => r.key.includes(w)));
}

/** [{ range, count }] by name, for the filter. */
export function rangesOf(rows) {
  const n = new Map();
  for (const r of rows) if (r.range) n.set(r.range, (n.get(r.range) ?? 0) + 1);
  return [...n].map(([range, count]) => ({ range, count })).sort((a, b) => a.range.localeCompare(b.range));
}

export const heightText = (m) => `${Math.round(m).toLocaleString('en-GB')} m`;
export const plain = (range) => String(range ?? '').replace(/\s*\(.*\)\s*$/, '');

/**
 * What a route file says of its own line, for data/readiness.json (tools/build_readiness.mjs).
 * mapped: 'whole' (runs to the summit), 'part' (stops short) or 'none'. placement is
 * core/routes.js routePlacement without terrain.
 */
export function routeReadiness(route, placement) {
  const line = placement?.mapped;
  if (!line) return { id: route.id, name: route.name, mapped: 'none' };
  // From the summit's own position, not from the zero point of the local frame.
  const last = line.points[line.points.length - 1], top = placement.waypoints.at(-1);
  return { id: route.id, name: route.name, mapped: line.reachesTop ? 'whole' : 'part', endsKmFromSummit: Math.round(Math.hypot(last.x - top.x, last.y - top.y) * 10) / 10 };
}

/** Peaks with fixes the user imported in this browser. The scripted sample team never counts. */
export function peaksWithRealTeam(state) {
  const out = new Set();
  const all = [state?.scenario, ...Object.values(state?.routeSessions ?? {}).map((s) => s?.scenario)];
  for (const sc of all) {
    const real = Object.entries(sc?.fixSources ?? {}).some(([id, from]) => from === 'user' && (sc.fixes?.[id] ?? []).some((f) => f && f.sample !== true));
    if (real && sc.peakId) out.add(sc.peakId);
  }
  return out;
}

/**
 * What is ready for a mountain: [{ id, text, title }], or a single "Planned".
 * terrainIndex: terrain/index.json; readiness: data/readiness.json.
 */
export function readyParts(row, { terrainIndex = null, readiness = null, team = new Set() } = {}) {
  const parts = [];
  const t = terrainIndex?.peaks?.[row.id];
  if (t) parts.push(t.fallback
    ? { id: 'terrain', text: '3D terrain, finer', title: 'Built from finer terrain data than the 30 m grid' }
    : { id: 'terrain', text: '3D terrain', title: 'Built from a 30 m grid' });
  const lines = (readiness?.peaks?.[row.id] ?? []).map((r) => r.mapped);
  if (lines.includes('whole')) parts.push({ id: 'route', text: 'Route mapped', title: 'A mapped line runs to the summit' });
  else if (lines.includes('part')) parts.push({ id: 'route', text: 'Route partly mapped', title: 'The mapped line stops short of the summit' });
  if (team.has(row.id)) parts.push({ id: 'team', text: 'Live team', title: 'A tracker file is loaded in this browser' });
  return parts.length ? parts : [{ id: 'planned', text: 'Planned', title: 'No terrain or route files are built for this mountain yet' }];
}

/** The line about one route on the card. */
export function routeText(r) {
  if (r.mapped === 'whole') return 'mapped to the summit';
  if (r.mapped === 'part') return `partly mapped, ends ${r.endsKmFromSummit.toFixed(1)} km from the summit`;
  return 'no mapped line';
}
