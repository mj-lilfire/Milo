// GPX, both ways. Out: the mapped line of a route and its placed waypoints, with how far each can be
// trusted. In: a track to look at over the terrain. No DOM and no network: an imported file is read here,
// kept in this browser only (keepTrack), and goes into no link and no message.
//
// An imported file is written by anyone. It is read by a small scanner that knows elements and
// attributes and nothing else: no entity of the file's own is ever expanded, nothing outside it is fetched, and a name
// comes out as short plain text. Times in the file are not read.

import { toLocalKm, waypointStatusLine, OSM_CREDIT, NO_MAPPED_LINE } from '../core/routes.js';
import { withoutHeight } from '../core/height.js';
import { routeNotes } from './flyover-path.js';

export const GPX_LIMITS = Object.freeze({ bytes: 10e6, points: 200000, segments: 500, drawn: 4000, tag: 4000, name: 60 });
export const IMPORT_LABEL = 'Imported track: not checked';
export const ODBL_URL = 'https://opendatacommons.org/licenses/odbl/1-0/';

const shortName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');
const n0 = (v) => Math.round(v).toLocaleString('en-GB');

// ---------- out ----------

// Characters XML 1.0 does not allow are dropped; the rest are escaped.
const xml = (v) => String(v ?? '').replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const point = (tag, lat, lon, inner = '') => `<${tag} lat="${lat}" lon="${lon}"${inner ? `>${inner}</${tag}>` : '/>'}`;

/** Which waypoints an export holds, and which it leaves out: { put, noSource, notPlaced }. */
export function exportWaypoints(placement, { withUnsourced = false } = {}) {
  const noSource = placement.placed.filter((w) => w.mark === 'unverified');
  return { put: placement.placed.filter((w) => withUnsourced || w.mark !== 'unverified'), noSource, notPlaced: placement.notPlaced };
}

/** The unbroken pieces of the mapped line, lowest first, in the coordinates of the route file: [[[lat, lon]]]. */
export function mappedSegments(route, placement) {
  const m = placement?.mapped, pts = route?.routeLine?.points;
  if (!m || !pts) return [];
  const at = (i) => pts[m.reversed ? pts.length - 1 - i : i];
  return m.pieces.map((pc) => Array.from({ length: pc.to - pc.from + 1 }, (_, k) => at(pc.from + k)));
}

/**
 * The route as a GPX 1.1 file: every unbroken piece of the mapped line is a track segment of its own, and
 * nothing joins two of them. withUnsourced: placed waypoints with no source go in too, marked in their names.
 */
export function routeGpx({ peak, route, placement, withUnsourced = false }) {
  const { put, noSource, notPlaced } = exportWaypoints(placement, { withUnsourced });
  const segments = mappedSegments(route, placement), names = (list) => list.map((w) => shortName(w.name)).join(', ');
  const bare = notPlaced.filter(withoutHeight), off = notPlaced.filter((w) => !withoutHeight(w));
  const osm = segments.length > 0 || put.some((w) => w.usesOsm);
  const desc = [
    'NOT FOR NAVIGATION. Positions are approximate and not surveyed.',
    segments.length ? `The track is the line mapped in OpenStreetMap, in ${segments.length} unbroken ${segments.length === 1 ? 'piece' : 'pieces, each a segment of its own; nothing joins them'}. It carries no heights.` : '',
    routeNotes(placement).join(' '),
    [placement.mapped?.made?.words, ...(placement.mapped?.sharedWords ?? [])].filter(Boolean).join(' '),
    'Heights of waypoints are listed heights, not measured at these positions. Each waypoint says where its position comes from.',
    noSource.length ? (withUnsourced ? `Included although no source was found for the position: ${names(noSource)}.` : `Left out, because no source was found for the position: ${names(noSource)}.`) : '',
    off.length ? `Left out, because the position does not match the ground: ${names(off)}.` : '',
    bare.length ? `Left out, because no height is given: ${names(bare)}.` : '',
    osm ? `Contains data ${OSM_CREDIT}, available under the Open Database Licence (ODbL) 1.0: https://www.openstreetmap.org/copyright` : '',
  ].filter(Boolean).join(' ');
  const wpt = (w) => point('wpt', w.lat, w.lon, [
    `<ele>${w.altM}</ele>`, `<name>${xml(`${shortName(w.name)}${w.mark === 'unverified' ? ' (no source)' : w.mark === 'derived' ? ' (derived)' : ''}`)}</name>`,
    `<desc>${xml(`${waypointStatusLine(w)} Not for navigation.`)}</desc>`, `<type>${xml(w.kind)}</type>`].join(''));
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Summit 8000" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">
<metadata><name>${xml(`${peak.name}: ${route.name}. Not for navigation`)}</name><desc>${xml(desc)}</desc>${osm ? `<copyright author="OpenStreetMap contributors"><license>${ODBL_URL}</license></copyright>` : ''}<keywords>not for navigation, approximate</keywords></metadata>
${put.map(wpt).join('\n')}
${segments.length ? `<trk><name>${xml(`${route.name}, mapped line. Not for navigation`)}</name><desc>${xml(`${OSM_CREDIT} (ODbL). ${[placement.mapped?.made?.words, ...routeNotes(placement)].filter(Boolean).join(' ')}`.trim())}</desc>
${segments.map((s) => `<trkseg>\n${s.map(([lat, lon]) => point('trkpt', lat, lon)).join('\n')}\n</trkseg>`).join('\n')}
</trk>` : `<!-- ${NO_MAPPED_LINE} -->`}
</gpx>
`;
}

// ---------- in ----------

/** Text from a file as a short plain string: known entities read, everything that is not a printable character dropped. */
export function plainText(raw, max = GPX_LIMITS.name) {
  const known = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
  const s = String(raw ?? '').slice(0, 2000)
    .replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(lt|gt|amp|quot|apos));/gi, (_, d, h, k) => { const c = d ? Number(d) : h ? parseInt(h, 16) : 0; return k ? known[k.toLowerCase()] : c > 31 && c <= 0x10FFFF && !(c >= 0xD800 && c <= 0xDFFF) ? String.fromCodePoint(c) : ''; })
    .replace(/[\p{C}\u2028\u2029]/gu, ' ').replace(/\s+/g, ' ').trim(); // control and invisible characters, and those that turn text round
  const chars = [...s];
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}\u2026` : s;
}

const COORD = /^\s*[+-]?(\d{1,3}(\.\d{0,20})?|\.\d{1,20})\s*$/;
const coord = (v, limit) => { const n = COORD.test(v ?? '') ? Number(v) : NaN; return Math.abs(n) <= limit ? n : NaN; };

/**
 * The tracks and routes in a GPX file: { name, segments: [[[lat, lon]]], points, bad, waypoints, dropped }.
 * bad: points whose coordinates cannot be; the line is cut there and not carried across. Throws, in plain words,
 * what cannot or should not be read.
 */
export function parseGpx(text) {
  const L = GPX_LIMITS, s = String(text ?? '');
  if (s.length > L.bytes) throw new Error(`The file is larger than ${L.bytes / 1e6} MB, which is the most that is read.`);
  const out = { name: '', segments: [], points: 0, bad: 0, waypoints: 0, dropped: 0 };
  let i = 0, root = false, line = null, inTrack = false, nameFrom = -1;
  const cut = () => new Error('The file is cut short or damaged, so nothing was read from it.');
  const close = () => { if (line && line.length > 1) { if (out.segments.length < L.segments) out.segments.push(line); else out.dropped += 1; } line = null; };
  while ((i = s.indexOf('<', i)) >= 0) {
    if (s.startsWith('<!--', i)) { i = s.indexOf('-->', i + 4); if (i < 0) throw cut(); i += 3; continue; }
    if (s.startsWith('<![CDATA[', i)) { i = s.indexOf(']]>', i + 9); if (i < 0) throw cut(); i += 3; continue; }
    if (s.startsWith('<?', i)) { i = s.indexOf('?>', i + 2); if (i < 0) throw cut(); i += 2; continue; }
    // A GPX file needs no document type. One that brings it can define entities that grow without end or point outside the file.
    if (s[i + 1] === '!') throw new Error('The file declares a document type, which a GPX file does not need. It was not read.');
    let end = i + 1, quote = '';
    for (; ; end++) {
      if (end >= s.length || end - i > L.tag) throw cut();
      const c = s[end];
      if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '>') break;
    }
    const tag = s.slice(i + 1, end), closing = tag[0] === '/', alone = tag.endsWith('/');
    const name = (/^\/?(?:[\w.-]{1,60}:)?([\w.-]{1,60})/.exec(tag)?.[1] ?? '').toLowerCase();
    if (!root) { if (name !== 'gpx' || closing) throw new Error('This is not a GPX file.'); root = true; }
    if (name === 'trk' || name === 'rte') { inTrack = !closing && !alone; close(); } else if (name === 'trkseg') close();
    else if ((name === 'trkpt' || name === 'rtept') && !closing) {
      if (++out.points > L.points) throw new Error(`The file has more than ${n0(L.points)} points, which is the most that is read.`);
      const at = {};
      for (const a of tag.matchAll(/\s(lat|lon)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) at[a[1]] ??= a[2] ?? a[3];
      const lat = coord(at.lat, 90), lon = coord(at.lon, 180);
      if (Number.isFinite(lat) && Number.isFinite(lon)) (line ??= []).push([lat, lon]); else { out.bad += 1; close(); }
    } else if (name === 'wpt' && !closing) out.waypoints += 1;
    else if (name === 'name' && inTrack && !out.name) {
      if (!closing) nameFrom = line === null ? end + 1 : -1; // a point's own name is not the track's
      else if (nameFrom >= 0) { out.name = plainText(s.slice(nameFrom, Math.min(i, nameFrom + 2000)).replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]{0,200}>/g, ' ')); nameFrom = -1; }
    }
    i = end + 1;
  }
  close();
  if (!root) throw new Error('This is not a GPX file.');
  if (!out.segments.length) throw new Error(out.bad ? `None of the ${n0(out.points)} points in the file can be used: their coordinates are missing or impossible.` : out.waypoints ? 'The file has waypoints but no track, so there is nothing to draw.' : 'There is no track in the file.');
  return out;
}

const RAD = Math.PI / 180;
/** Distance over the ground between two places, in km. */
export function groundKm(lat1, lon1, lat2, lon2) {
  const a = Math.sin((lat2 - lat1) * RAD / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin((lon2 - lon1) * RAD / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}
const kmText = (km) => (km < 1 ? `${n0(km * 1000 / 10) * 10} m` : km < 20 ? `${km.toFixed(1)} km` : `${n0(km)} km`);

/**
 * A track laid over a peak's terrain: { shown, segments: [[{ x, y }]], kept: [[[lat, lon]]], said: [sentence] }.
 * Only the stretches over the terrain model are drawn. A track that is somewhere else is not drawn, and that is said.
 */
export function placeTrack(track, { peak, terrain, peaks = [] }) {
  const all = track.segments.flat(), said = [], top = peak.summit ?? peak;
  let nearKm = Infinity;
  for (const [lat, lon] of all) nearKm = Math.min(nearKm, groundKm(lat, lon, top.lat, top.lon));
  // Thinned evenly, with both ends of every segment kept: what is drawn does not need every second of a day.
  const step = Math.max(1, Math.ceil(all.length / GPX_LIMITS.drawn)), kept = [], segments = [];
  let off = 0, used = 0;
  for (const seg of track.segments) {
    let run = [], loc = [];
    const close = () => { if (run.length > 1) { kept.push(run); segments.push(loc); } run = []; loc = []; };
    seg.forEach(([lat, lon], i) => {
      if (i % step && i !== seg.length - 1) return;
      used += 1;
      const { x, y } = toLocalKm(lat, lon, peak.lat, peak.lon);
      if (!terrain?.inBounds(x, y)) { off += 1; close(); return; }
      run.push([Number(lat.toFixed(6)), Number(lon.toFixed(6))]); loc.push({ x, y });
    });
    close();
  }
  if (!segments.length) {
    const other = peaks.filter((p) => p.id !== peak.id).map((p) => ({ p, km: Math.min(...all.filter((_, i) => i % step === 0).map(([a, b]) => groundKm(a, b, p.lat, p.lon))) })).sort((a, b) => a.km - b.km)[0];
    said.push(`This track is not at ${peak.name}: its nearest point is ${kmText(nearKm)} from the summit, so it is not drawn.`);
    if (other && other.km < 15) said.push(`It comes within ${kmText(other.km)} of ${other.p.name}. Open that peak and import it there.`);
    return { shown: false, segments: [], kept: [], said, nearKm };
  }
  said.push(`Its nearest point is ${kmText(nearKm)} from the summit.`);
  if (off) said.push(`${n0(off / used * 100) === '0' ? 'Less than 1' : n0(off / used * 100)} % of it lies outside the terrain shown and is not drawn.`);
  if (track.bad) said.push(`${n0(track.bad)} ${track.bad === 1 ? 'point' : 'points'} with missing or impossible coordinates left out; the line is cut there.`);
  if (track.dropped) said.push(`Only the first ${GPX_LIMITS.segments} segments are drawn.`);
  if (step > 1) said.push(`Drawn from one point in ${step} of ${n0(track.points)}.`);
  if (track.waypoints) said.push('Waypoints in the file are not shown.');
  return { shown: true, segments, kept, said, nearKm };
}

// ---------- kept in this browser ----------

const key = (peakId) => `summit8000.importedTrack.${peakId}`;
/** Keeps a placed track until it is removed. false where the browser does not allow it: it then lasts until the page closes. */
export function keepTrack(storage, peakId, { name, kept, said }) {
  try { storage.setItem(key(peakId), JSON.stringify({ v: 1, name, kept, said })); return true; } catch { return false; }
}
export function dropTrack(storage, peakId) { try { storage.removeItem(key(peakId)); } catch { /* nothing was kept */ } }
/** The kept track, checked again as if it were new, or null. */
export function keptTrack(storage, peakId) {
  try {
    const raw = storage.getItem(key(peakId));
    if (!raw || raw.length > 1e6) return null;
    const { v, name, kept, said } = JSON.parse(raw);
    if (v !== 1 || !Array.isArray(kept)) return null;
    const segments = kept.slice(0, GPX_LIMITS.segments).filter((s) => Array.isArray(s) && s.length > 1 && s.length <= GPX_LIMITS.drawn * 2 && s.every((p) => Array.isArray(p) && Number.isFinite(p[0]) && Math.abs(p[0]) <= 90 && Number.isFinite(p[1]) && Math.abs(p[1]) <= 180));
    return segments.length ? { name: plainText(name), segments, said: Array.isArray(said) ? said.slice(0, 8).map((t) => plainText(t, 200)) : [], points: segments.flat().length, bad: 0, waypoints: 0, dropped: 0 } : null;
  } catch { return null; }
}
