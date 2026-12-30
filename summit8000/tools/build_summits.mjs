// Where each summit is drawn, and what is said about it. Reads data/summit-sources.json (what
// OpenStreetMap and Wikipedia give, and which of them the marker uses) and writes from it:
//   data/peaks.json    coordsVerified, coordsBasis and summit of each peak
//   data/routes/*.json the summit waypoint, and one flag that starts "summit-marker:"
// Every distance in the notes is worked out here, so a note cannot claim an agreement the figures
// do not have. To move a marker, change the peak's one line "marker" in summit-sources.json and run
//   node tools/build_summits.mjs && node tools/build_readiness.mjs && node tools/build_references.mjs
// tests/summits.test.js fails when a file is out of date.
//
// A peak's lat and lon are NOT touched: they are the centre of its terrain tile and the zero point
// of the local frame, here and in the 3D host. The summit's own position is peak.summit.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createTerrain } from '../core/terrain.js';
import { toLocalKm } from '../core/routes.js';

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const json = (p) => JSON.parse(fs.readFileSync(at(p), 'utf8'));
/** Figures further apart than this are said to differ. */
export const AGREE_M = 60;
/** Tool convention: the terrain speaks against a marker when its highest ground within 300 m is further from it than this. */
export const TERRAIN_AGAINST_M = 100;
const TOP_WITHIN_KM = 1, NEAR_KM = 0.3, OTHER_TOP_M = 150;

const n0 = (v) => Math.round(v).toLocaleString('en-GB');
const day = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const cap = (t) => t[0].toUpperCase() + t.slice(1);
const text = (o) => `${JSON.stringify(o, null, 2).replace(/\[\n\s+(-?[\d.e-]+),\n\s+(-?[\d.e-]+)\n\s+\]/g, '[$1, $2]').replace(/"breaksAfter": \[\n\s+(\d+)\n\s+\]/g, '"breaksAfter": [$1]')}\n`;

function liveTerrain(id) {
  const { file } = json('terrain/index.json').peaks[id], b = fs.readFileSync(at(`terrain/${file.replace(/\.json$/, '.bin')}`));
  return { file, t: createTerrain(json(`terrain/${file}`), b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) };
}

/** Everything that is said of one summit, from its sources and the terrain file the page loads. */
export function describeSummit(peak, src, { file, t }) {
  const xy = (p) => toLocalKm(p.lat, p.lon, peak.lat, peak.lon);
  const apart = (a, b) => { const p = xy(a), q = xy(b); return Math.round(Math.hypot(p.x - q.x, p.y - q.y) * 1000); };
  const { osm, wikipedia: wiki, list, also = [], kept = null, otherTops = [] } = src;
  const LIST = 'Wikipedia\u2019s list of highest mountains', same = wiki && list && wiki.lat === list.lat && wiki.lon === list.lon;
  const all = [
    { ...osm, words: 'OpenStreetMap' },
    wiki && { ...wiki, words: same ? 'Wikipedia\u2019s article and its list of highest mountains' : 'Wikipedia\u2019s article' },
    list && !same && { ...list, words: LIST }, ...also,
  ].filter(Boolean);
  const marker = [...all, kept].find((s) => s?.kind === src.marker);
  if (!marker) throw new Error(`${peak.id}: no source of kind "${src.marker}"`);
  const apartM = wiki ? apart(osm, wiki) : null, listM = list ? apart(osm, list) : null;
  const near = (p) => { const q = xy(p); return t.highestNear(NEAR_KM, q.x, q.y); };
  // Verified: the marker is OpenStreetMap's, the list agrees with it, and the terrain does not speak against it.
  const agree = listM !== null && listM <= AGREE_M, verified = agree && marker.kind === 'osm-node' && near(marker).offsetM <= TERRAIN_AGAINST_M;

  const ground = (p) => { const q = xy(p); return Math.round(t.elevationAt(q.x, q.y)); };
  const o = xy(osm), high = t.highestNear(TOP_WITHIN_KM, o.x, o.y);
  const toHigh = (p) => { const q = xy(p); return Math.round(Math.hypot(q.x - high.xKm, q.y - high.yKm) * 1000); };
  const other = otherTops.map((p) => ({ name: p.name, m: toHigh(p) })).sort((a, b) => a.m - b.m)[0];
  const beside = other && other.m < OTHER_TOP_M && other.m < toHigh(marker) ? other : null;

  const fill = (s) => s.replace('{article}', () => n0(ground(wiki))).replace('{list}', () => n0(ground(list)));
  // For the reader: how far the other figures are from the marker, then the terrain.
  const far = all.filter((s) => s !== marker).map((s) => ({ words: s.words, m: apart(marker, s) })).filter((s) => s.m > AGREE_M).sort((a, b) => b.m - a.m);
  const each = (l) => l.map((s) => `${s.words} ${n0(s.m)} m away`).join(', ');
  const said = [], not = 'so this position is not marked verified';
  let dispute = null, disputeShort = null;
  if (src.disagree === 'top') {
    const m = n0(apart(marker, osm)), of = (p) => n0(Math.floor(near(p).elevM));
    dispute = `Sources disagree on which top is the main summit: two points ${m} m apart.`;
    disputeShort = `one of two points, ${m} m apart`;
    said.push(`The marker is ${n0(apart(marker, list))} m from the point in ${LIST}, \u201c${list.quote}\u201d.`,
      `The other candidate is OpenStreetMap ${osm.osmId} and Wikipedia\u2019s article, \u201c${wiki.quote}\u201d, ${m} m to the north-west.`,
      `Our terrain does not settle it: its highest ground within ${NEAR_KM * 1000} m reads ${of(marker)} m at the marker, ${of(osm)} m at the other point, and ${n0(Math.floor(high.elevM))} m further north.`,
      'OpenStreetMap\u2019s point may mark the lower Rocky Summit: possible, not proved. The marker is not marked verified.');
  } else if (agree && marker.kind === 'osm-node') {
    said.push(`OpenStreetMap and ${LIST} agree within ${n0(listM)} m${verified ? '' : `, but the terrain does not, ${not}`}.`);
    if (far.length === 1) said.push(`Only ${far[0].words} differs: its figure is ${n0(far[0].m)} m away.`);
    else if (far.length) said.push(`Other figures differ: ${each(far)}.`);
  } else if (far.length === 1) said.push(`Another source, ${far[0].words}, puts the summit ${n0(far[0].m)} m away, ${not}.`);
  else if (far.length) said.push(`Other sources put the summit elsewhere: ${each(far)}. ${cap(not)}.`);
  else said.push(`OpenStreetMap and Wikipedia\u2019s article agree within ${n0(apartM)} m. ${LIST} writes no figure of its own here, ${not}.`);
  if (src.disagree === 'place') {
    const p = [osm, wiki, list], most = Math.max(...p.flatMap((a) => p.map((b) => apart(a, b))));
    dispute = `Sources disagree on where the main summit is: three points up to ${n0(most)} m apart.`;
    disputeShort = `one of three points, up to ${n0(most)} m apart`;
  }
  if (src.disagree === 'top') { /* the terrain is in the note already */ } else
  if (toHigh(marker) > AGREE_M) said.push(`The highest ground in our terrain model within ${TOP_WITHIN_KM} km is ${n0(toHigh(marker))} m from the marker${beside ? `, ${n0(beside.m)} m from ${beside.name}, a different top` : ''}. A terrain model is evidence, not proof.`);

  if (src.reader) said.push(fill(src.reader));

  const from = (p) => [`${n0(apart(osm, p))} m from OpenStreetMap\u2019s point`, wiki && p !== wiki && `${n0(apart(wiki, p))} m from the article\u2019s`].filter(Boolean).join(' and ');
  const basis = [
    `The marker stands at ${marker === kept ? `a point this project already had (${kept.lat}, ${kept.lon}), ${n0(apart(kept, list))} m from the figure in ${LIST}` : marker.kind === 'osm-node' ? `the summit mapped in OpenStreetMap (${osm.osmId})` : `the point in the infobox of Wikipedia\u2019s article (${marker.quote})`}. Everything was read on ${day(marker.checkedOn)}`,
    ...(dispute ? [dispute.replace(/\.$/, '')] : []),
    `OpenStreetMap: ${osm.osmId}, ${osm.lat}, ${osm.lon}`,
    wiki ? `Wikipedia\u2019s article: ${wiki.quote}, ${from(wiki)}` : 'Wikipedia\u2019s article gives no figure',
    list ? `${LIST}: ${list.quote}, ${from(list)}. The list says that its coordinates were set by comparing topographical maps with satellite images and SRTM terrain maps` : `${LIST} takes its figure from Wikidata and does not write it on the page`,
    ...also.map((s) => `${cap(s.words)}: ${s.quote}, ${from(s)}`),
    verified ? `OpenStreetMap and the list are within ${AGREE_M} m and the terrain does not speak against them, so the position is marked verified; they may not be independent, and neither is a survey`
      : `The position is not marked verified: that needs OpenStreetMap and the list no more than ${AGREE_M} m apart, the marker there, and terrain that does not speak against it`,
    `In the terrain file the page loads (${file}) the ground reads ${n0(ground(osm))} m at OpenStreetMap’s point${wiki ? ` and ${n0(ground(wiki))} m at Wikipedia’s` : ''}; the highest ground within ${TOP_WITHIN_KM} km reads ${n0(Math.floor(high.elevM))} m, ${n0(toHigh(osm))} m from the first${wiki ? ` and ${n0(toHigh(wiki))} m from the second` : ''}${beside ? `, and ${n0(beside.m)} m from ${beside.name}, a different top` : ''}. A terrain model’s highest point is evidence, not proof`,
    ...(src.otherGround ? [fill(src.otherGround)] : []),
    ...(src.whichTop ? [src.whichTop.replace(/\.$/, '')] : []),
    `The lat and lon of this peak are the centre of its terrain tile, ${n0(apart(peak, marker))} m from the marker, and say nothing about the summit`,
  ];
  return {
    marker, verified, note: said.join(' '), basis: `${basis.join('. ')}.`,
    summit: {
      lat: marker.lat, lon: marker.lon, kind: marker.kind, osmToArticleM: apartM, osmToListM: listM, fromTileCentreM: apart(peak, marker),
      ...(dispute ? { dispute, disputeShort } : {}), note: said.join(' '),
      ground: { file, atOsmM: ground(osm), atWikipediaM: wiki ? ground(wiki) : null, topM: Math.floor(high.elevM), topFromMarkerM: toHigh(marker), topFromOsmM: toHigh(osm), topFromWikipediaM: wiki ? toHigh(wiki) : null },
    },
  };
}

const setAfter = (o, key, k, v) => Object.fromEntries(Object.entries(o).filter(([q]) => q !== k).flatMap(([q, w]) => (q === key ? [[q, w], [k, v]] : [[q, w]])));

/** { 'data/…': text } of every file this tool writes. sources: for a trial of another marker. */
export function buildSummits(sources = json('data/summit-sources.json')) {
  const out = {}, peaks = json('data/peaks.json').map((p) => {
    const src = sources[p.id], d = describeSummit(p, src, liveTerrain(p.id));
    for (const id of p.routes) {
      const path = `data/routes/${id}.json`, r = json(path), w = r.waypoints.at(-1);
      if (w.kind !== 'summit') throw new Error(`${id}: the last waypoint is not the summit`);
      const { lat, lon, words, ...source } = d.marker, { lat: oLat, lon: oLon, ...osm } = src.osm;
      const { positionSource, positionCrossCheck, positionConflict, positionCaveat, positionStatus, ...rest } = w;
      r.waypoints[r.waypoints.length - 1] = {
        ...rest, lat, lon, positionVerified: d.verified,
        positionSource: source,
        ...(source.kind === 'osm-node' ? {} : { positionCrossCheck: { ...osm, lat: oLat, lon: oLon, distanceM: Math.round(Math.hypot(...Object.values(toLocalKm(oLat, oLon, lat, lon))) * 1000) } }),
        positionCaveat: d.note,
      };
      r.flags = [...r.flags.filter((f) => !f.startsWith('summit-marker:')), `summit-marker: ${d.basis}`];
      out[path] = text(r);
    }
    return setAfter({ ...p, coordsVerified: d.verified, coordsBasis: d.basis }, 'coordsBasis', 'summit', d.summit);
  });
  out['data/peaks.json'] = text(peaks);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [f, t] of Object.entries(buildSummits())) if (fs.readFileSync(at(f), 'utf8') !== t) { fs.writeFileSync(at(f), t); console.log(`${f} written`); }
}
