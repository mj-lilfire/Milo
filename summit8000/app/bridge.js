// Bridge between the web tool and a 3D host (the Unreal viewer, another tab, or a linked window).
//
// One interface, three transports:
//   ue         window.ue.<binding>.<function>(jsonString) out, a global function in (Unreal calls
//              it through ExecuteJavascript). Names on window.ue are lower case.
//   broadcast  BroadcastChannel between pages of the same origin.
//   websocket  a relay socket for the linked two-window mode, with reconnect and backoff.
//
// Everything received is untrusted data: it is size-limited, parsed with JSON.parse only, copied
// field by field into fresh objects, and never evaluated. The protocol is in unreal/BRIDGE.md.
//
// This module has no imports and touches no globals at load, so it runs in browsers and in Node.

import { cleanFlight, cleanFlightAt } from './flight.js';

export const PROTOCOL_VERSION = 1;
export const DEFAULT_MAX_BYTES = 1024 * 1024; // measured in UTF-16 code units of the JSON text
// Characters kept free for the envelope around a payload. send() refuses a payload whose JSON is
// longer than the message limit minus this, so that what it accepts can always be transmitted.
export const ENVELOPE_RESERVE = 256;
// Highest seq a message may carry, and the furthest a received seq may be above the receiver's
// own clock. A message beyond the jump is ignored and its seq is not adopted, so one bad number
// cannot drag every clock to the ceiling. At 100 messages a second 2^32 is over a year of traffic.
export const MAX_SEQ = 2 ** 50;
export const MAX_SEQ_JUMP = 2 ** 32;
export const UE_BINDING_NAME = 'summit8000';
export const UE_SEND_FUNCTION = 'postmessage';
export const UE_RECEIVE_GLOBAL = 'summit8000Receive';
export const BROADCAST_CHANNEL_NAME = 'summit8000-bridge-v1';

export const MESSAGE_TYPES = Object.freeze([
  'hello', 'ready', 'state', 'route', 'markers', 'hazardCells', 'viewportRect', 'glassRects', 'cloudLook', 'weatherLook', 'flight', 'flightAt',
  'pick', 'cameraChanged', 'level', 'error', 'ping', 'pong',
]);
export const SHARED_KEYS = Object.freeze([
  'peakId', 'routeId', 'now', 'selectedMemberId', 'layers', 'camera', 'sun', 'weatherScenario',
]);
export const PANELS = Object.freeze(['left', 'right', 'bottom', 'top']);

// Types where only the newest message matters. The newest of each is kept and sent again to a
// peer that joins or rejoins.
const REPLACEABLE = new Set(['route', 'markers', 'hazardCells', 'viewportRect', 'glassRects', 'cloudLook', 'weatherLook']);

export const LIMITS = Object.freeze({
  polylinePoints: 10000, routeLines: 200, waypoints: 500, markers: 500, hazardCells: 24000, layers: 32,
  capabilities: 32, hazardSections: 100, peers: 16, recentSeqs: 256, glassRects: 32, pagePx: 32768,
});

export const WAYPOINT_POSITIONS = Object.freeze(['verified', 'derived', 'unverified']);
export const WAYPOINT_PLACEMENTS = Object.freeze(['sourced', 'derived', 'unverified']);
export const CLOUD_LOOK_NAMES = Object.freeze(['clear', 'wisps', 'collar', 'sea', 'closed-in']);
export const WEATHER_PHASES = Object.freeze(['clear', 'building', 'storm', 'clearing']);
export const HAZARD_CLASSES = Object.freeze(['avalanche', 'runout', 'fall', 'lee']);
export const HAZARD_STATUSES = Object.freeze(['working', 'ready', 'failed']);
export const ROUTE_LINE_KINDS = Object.freeze(['mapped', 'derived']);

const ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const TYPE_RE = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/;
const LAYER_RE = /^[a-z][A-Za-z0-9-]{0,31}$/;
const INVALID = Symbol('invalid');

const isNum = Number.isFinite;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const isId = (v) => typeof v === 'string' && ID_RE.test(v);
// A short display or identifier string: 1-64 characters, no control characters.
const isShort = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64 && !/[\u0000-\u001f\u007f]/.test(v);
const clip = (v, max) => (typeof v === 'string' ? v.slice(0, max) : undefined);
// ISO 8601 UTC in exactly the form Date.prototype.toISOString writes, with the fraction optional.
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const isIso = (v) => typeof v === 'string' && ISO_RE.test(v) && isNum(Date.parse(v));
const roundTo = (n, factor) => Math.round(n * factor) / factor;
const xy = (v) => (Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]) ? [v[0], v[1]] : INVALID);

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => own(b, k) && deepEqual(a[k], b[k]));
}

// ---------------------------------------------------------------------------------------------
// Payload sanitisers. Each returns a fresh plain object or INVALID.

function cameraOf(v) {
  if (!isObj(v)) return INVALID;
  const positionKm = xy(v.positionKm), targetKm = xy(v.targetKm);
  if (positionKm === INVALID || targetKm === INVALID || !isNum(v.altM) || !isNum(v.targetAltM)) return INVALID;
  return { positionKm, altM: v.altM, targetKm, targetAltM: v.targetAltM };
}

const nullable = (check) => (v) => (v === null ? null : check(v));
const shortOrInvalid = (v) => (isShort(v) ? v : INVALID);

const STATE_FIELDS = {
  peakId: nullable(shortOrInvalid),
  routeId: nullable(shortOrInvalid),
  now: nullable((v) => (isIso(v) ? v : INVALID)),
  selectedMemberId: nullable(shortOrInvalid),
  weatherScenario: nullable(shortOrInvalid),
  layers: (v) => {
    if (!isObj(v)) return INVALID;
    const keys = Object.keys(v);
    if (keys.length > LIMITS.layers) return INVALID;
    const out = {};
    for (const k of keys) {
      if (!LAYER_RE.test(k) || typeof v[k] !== 'boolean') return INVALID;
      out[k] = v[k];
    }
    return out;
  },
  camera: nullable(cameraOf),
  sun: nullable((v) => {
    if (!isObj(v) || !isNum(v.azimuthDeg) || !isNum(v.elevationDeg)) return INVALID;
    if (v.elevationDeg < -90 || v.elevationDeg > 90) return INVALID;
    return { azimuthDeg: v.azimuthDeg, elevationDeg: v.elevationDeg };
  }),
};

/**
 * Copies the known keys of a shared-state patch. Keys with an invalid value are listed in
 * `rejected`; keys that are not part of the protocol are listed in `unknown`. Never throws.
 */
export function sanitizeStatePatch(input) {
  const patch = {}, rejected = [], unknown = [];
  if (!isObj(input)) return { patch, rejected, unknown };
  for (const key of Object.keys(input)) {
    if (!own(STATE_FIELDS, key)) { unknown.push(key); continue; }
    if (input[key] === undefined) continue;
    const value = STATE_FIELDS[key](input[key]);
    if (value === INVALID) rejected.push(key); else patch[key] = value;
  }
  return { patch, rejected, unknown };
}

function stampsOf(v, maxSeq) {
  const out = {};
  if (!isObj(v)) return out;
  for (const key of SHARED_KEYS) {
    const s = own(v, key) ? v[key] : null;
    if (Array.isArray(s) && s.length === 2 && Number.isSafeInteger(s[0]) && s[0] >= 0 && s[0] <= maxSeq && isId(s[1])) {
      out[key] = [s[0], s[1]];
    }
  }
  return out;
}

function listOf(v, max, item) {
  if (!Array.isArray(v) || v.length > max) return INVALID;
  const out = [];
  for (const entry of v) {
    const clean = item(entry);
    if (clean === INVALID) return INVALID;
    out.push(clean);
  }
  return out;
}

const PAYLOADS = {
  hello(p) {
    const capabilities = p.capabilities === undefined ? [] : listOf(p.capabilities, LIMITS.capabilities, (c) => (isId(c) ? c : INVALID));
    if (!isId(p.role) || capabilities === INVALID) return INVALID;
    const out = { role: p.role, capabilities, protocol: Number.isSafeInteger(p.protocol) ? p.protocol : PROTOCOL_VERSION, reply: p.reply === true };
    if (typeof p.app === 'string') out.app = clip(p.app, 64);
    return out;
  },
  ready: () => ({}),
  state(p, env) {
    const { patch, rejected, unknown } = sanitizeStatePatch(p.patch);
    return { patch, stamps: stampsOf(p.stamps, env.seq), snapshot: p.snapshot === true, rejected, unknown };
  },
  route(p) {
    const routeId = p.routeId === null ? null : shortOrInvalid(p.routeId);
    const polyline = listOf(p.polyline, LIMITS.polylinePoints, (pt) => (
      Array.isArray(pt) && pt.length === 3 && pt.every(isNum) ? [pt[0], pt[1], pt[2]] : INVALID));
    const waypoints = listOf(p.waypoints, LIMITS.waypoints, (w) => {
      if (!isObj(w) || !isShort(w.id) || !isNum(w.altM)) return INVALID;
      const positionKm = xy(w.positionKm);
      if (positionKm === INVALID) return INVALID;
      const out = { id: w.id, name: clip(w.name, 120) ?? w.id, kind: isId(w.kind) ? w.kind : 'feature', positionKm, altM: w.altM };
      // Added in 1.1 (additive): how the position stands. Absent from an older sender.
      if (WAYPOINT_POSITIONS.includes(w.position)) out.position = w.position;
      if (typeof w.placed === 'boolean') out.placed = w.placed;
      if (typeof w.positionVerified === 'boolean') out.positionVerified = w.positionVerified;
      if (WAYPOINT_PLACEMENTS.includes(w.placement)) out.placement = w.placement;
      return out;
    });
    if (routeId === INVALID || polyline === INVALID || waypoints === INVALID) return INVALID;
    const out = { routeId, polyline, waypoints };
    if (typeof p.name === 'string') out.name = clip(p.name, 120);
    if (isShort(p.peakId)) out.peakId = p.peakId;
    // Added fields, all optional: a receiver written against the first version of protocol 1
    // ignores them and still gets a valid route (polyline never runs across a gap).
    if (p.lines !== undefined) {
      let points = 0;
      const lines = listOf(p.lines, LIMITS.routeLines, (l) => {
        if (!isObj(l) || !ROUTE_LINE_KINDS.includes(l.kind)) return INVALID;
        const pts = listOf(l.points, LIMITS.polylinePoints, (pt) => (
          Array.isArray(pt) && pt.length === 3 && pt.every(isNum) ? [pt[0], pt[1], pt[2]] : INVALID));
        if (pts === INVALID || pts.length < 2) return INVALID;
        points += pts.length;
        return { kind: l.kind, points: pts };
      });
      if (lines === INVALID || points > LIMITS.polylinePoints) return INVALID;
      out.lines = lines;
    }
    if (typeof p.linePlaced === 'boolean') out.linePlaced = p.linePlaced;
    if (typeof p.basis === 'string') out.basis = clip(p.basis, 200);
    if (typeof p.lineSource === 'string') out.lineSource = clip(p.lineSource, 300);
    if (typeof p.attribution === 'string') out.attribution = clip(p.attribution, 200);
    if (typeof p.placementChecked === 'boolean') out.placementChecked = p.placementChecked;
    if (p.notPlaced !== undefined) {
      const notPlaced = listOf(p.notPlaced, LIMITS.waypoints, (w) => {
        if (!isObj(w) || !isShort(w.id) || !(isNum(w.altM) || w.altM === null)) return INVALID; // null: no height given
        // No position on purpose: the listed position of such a waypoint is not to be drawn.
        return { id: w.id, name: clip(w.name, 120) ?? w.id, kind: isId(w.kind) ? w.kind : 'feature', altM: w.altM, reason: clip(w.reason, 300) ?? '' };
      });
      if (notPlaced === INVALID) return INVALID;
      out.notPlaced = notPlaced;
    }
    return out;
  },
  markers(p) {
    const markers = listOf(p.markers, LIMITS.markers, (m) => {
      if (!isObj(m) || !isShort(m.id) || !isNum(m.altM)) return INVALID;
      const positionKm = xy(m.positionKm);
      if (positionKm === INVALID) return INVALID;
      // A position is shown as measured only when the sender says so explicitly.
      const out = { id: m.id, label: clip(m.label, 64) ?? m.id, positionKm, altM: m.altM, estimated: m.estimated !== false };
      if (isIso(m.fixTime)) out.fixTime = m.fixTime;
      if (typeof m.selected === 'boolean') out.selected = m.selected;
      if (typeof m.sample === 'boolean') out.sample = m.sample; // added: the scripted sample team
      return out;
    });
    if (markers === INVALID) return INVALID;
    const out = { markers };
    if (isIso(p.time)) out.time = p.time;
    // Added (optional): members with no marker and why. No position.
    if (p.notShown !== undefined) {
      const notShown = listOf(p.notShown, LIMITS.markers, (m) => (
        isObj(m) && isShort(m.id) ? { id: m.id, label: clip(m.label, 64) ?? m.id, reason: clip(m.reason, 300) ?? '' } : INVALID));
      if (notShown === INVALID) return INVALID;
      out.notShown = notShown;
    }
    return out;
  },
  hazardCells(p) {
    if (!isNum(p.cellSizeKm) || p.cellSizeKm <= 0) return INVALID;
    // Cells are rounded to 1 m horizontally, 1 m of altitude and 0.01 of level. That is finer
    // than the grid, and it bounds the text of a cell so that LIMITS.hazardCells cells always fit
    // in one message (at most 42 characters a cell for positions within 1,000 km of the summit).
    // A fifth entry, added later and optional, is the class of the area.
    const cells = listOf(p.cells, LIMITS.hazardCells, (c) => (
      Array.isArray(c) && (c.length === 4 || (c.length === 5 && HAZARD_CLASSES.includes(c[4]))) && c.slice(0, 4).every(isNum) && c[3] >= 0 && c[3] <= 1
        ? [roundTo(c[0], 1000), roundTo(c[1], 1000), Math.round(c[2]), roundTo(c[3], 100), ...c.slice(4)] : INVALID));
    if (cells === INVALID) return INVALID;
    const out = { cellSizeKm: p.cellSizeKm, cells };
    if (isId(p.kind)) out.kind = p.kind;
    if (typeof p.basis === 'string') out.basis = clip(p.basis, 300);
    // Added (optional): whether the set is the answer, still being worked out, or could not be made.
    if (HAZARD_STATUSES.includes(p.status)) out.status = p.status;
    if (typeof p.reason === 'string' && p.reason) out.reason = clip(p.reason, 200);
    // Added (optional): sections of the route by how far they were checked, one text each. An entry that is
    // not text still stands for a section, so it is kept and counted. A list that cannot be used is left out,
    // which a viewer reads as "not known", never as "none".
    let named = 0;
    for (const key of ['notChecked', 'estimated', 'straight']) {
      if (!Array.isArray(p[key]) || p[key].length > LIMITS.hazardSections) continue;
      out[key] = Array.from(p[key], (t) => (typeof t === 'string' && t ? clip(t, 120) : 'a section with no name'));
      named += out[key].length;
    }
    if (Number.isSafeInteger(p.sections) && p.sections >= named && p.sections <= 1000) out.sections = p.sections;
    return out;
  },
  viewportRect(p) {
    const fields = ['x', 'y', 'width', 'height', 'dpr', 'windowWidth', 'windowHeight'];
    if (!fields.every((f) => isNum(p[f])) || p.width < 0 || p.height < 0 || p.dpr <= 0) return INVALID;
    const out = {};
    for (const f of fields) out[f] = p[f];
    out.visible = p.visible !== false;
    if (PANELS.includes(p.panel)) out.panel = p.panel;
    return out;
  },
  // Added (additive): where the page's glass and other clickable areas are, in CSS pixels from its
  // top left (unreal/EMBED.md, section 9). A list over the limit or with a bad entry is refused whole:
  // a host acting on part of it would send clicks through a panel.
  glassRects(p) {
    const size = (v) => isNum(v) && v > 0 && v <= LIMITS.pagePx, at = (v) => isNum(v) && Math.abs(v) <= LIMITS.pagePx;
    if (!size(p.windowWidth) || !size(p.windowHeight)) return INVALID;
    const px = (v) => roundTo(v, 100);
    const rects = listOf(p.rects, LIMITS.glassRects, (r) => {
      if (!isObj(r) || !at(r.x) || !at(r.y) || !size(r.width) || !size(r.height)) return INVALID;
      const radius = isNum(r.radius) ? Math.min(Math.max(0, r.radius), Math.min(r.width, r.height) / 2) : 0;
      return { x: px(r.x), y: px(r.y), width: px(r.width), height: px(r.height), radius: px(radius), blur: r.blur === true };
    });
    if (rects === INVALID) return INVALID;
    const out = { windowWidth: px(p.windowWidth), windowHeight: px(p.windowHeight), rects };
    if (p.notes !== undefined) {
      if (!isObj(p.notes) || !at(p.notes.x) || !at(p.notes.y)) return INVALID;
      const inside = (v, max) => px(Math.min(Math.max(0, v), max));
      out.notes = { x: inside(p.notes.x, p.windowWidth), y: inside(p.notes.y, p.windowHeight) };
    }
    return out;
  },
  // Added (additive): the cloud the reader set (unreal/EMBED.md, section 8a). {} gives it back to
  // the weather scenario.
  cloudLook(p) {
    if (p.look === undefined && p.amount === undefined && p.baseM === undefined && p.depthM === undefined) return {};
    if (!CLOUD_LOOK_NAMES.includes(p.look) || !isNum(p.amount) || p.amount < 0 || p.amount > 1) return INVALID;
    const out = { look: p.look, amount: roundTo(p.amount, 100) };
    for (const [key, min, max] of [['baseM', 1000, 12000], ['depthM', 200, 6000]]) {
      if (p[key] === undefined) continue;
      if (!isNum(p[key]) || p[key] < min || p[key] > max) return INVALID;
      out[key] = Math.round(p[key]);
    }
    return out;
  },
  // Added (additive): weather that changes by itself (unreal/EMBED.md, section 8b): the whole set, or { hold: true } to stay
  // as it is, or {} to give the sky back. Refused whole when a value is wrong.
  weatherLook(p) {
    if (Object.keys(p).length === 0) return {};
    if (p.hold !== undefined) return p.hold === true && Object.keys(p).length === 1 ? { hold: true } : INVALID;
    const share = (v) => isNum(v) && v >= 0 && v <= 1, within = (v, max) => isNum(v) && v >= 0 && v <= max;
    if (!WEATHER_PHASES.includes(p.phase) || !CLOUD_LOOK_NAMES.includes(p.look) || ![p.amount, p.snow, p.wind, p.grey].every(share)) return INVALID;
    if (!within(p.windFromDeg, 360) || !within(p.overSeconds, 120)) return INVALID;
    if (p.baseM !== undefined && (!isNum(p.baseM) || p.baseM < 1000 || p.baseM > 12000)) return INVALID;
    const two = (v) => roundTo(v, 100);
    return {
      phase: p.phase, look: p.look, amount: two(p.amount), ...(p.baseM === undefined ? {} : { baseM: Math.round(p.baseM) }),
      snow: two(p.snow), wind: two(p.wind), windFromDeg: Math.round(p.windFromDeg), grey: two(p.grey), overSeconds: roundTo(p.overSeconds, 10),
    };
  },
  // Added (additive): a flyover the host flies by itself, and where it has got to (app/flight.js; unreal/EMBED.md, section 11).
  // Not kept for a host that joins later: a flight belongs to the moment it was asked for.
  flight: (p) => cleanFlight(p) ?? INVALID,
  flightAt: (p) => cleanFlightAt(p) ?? INVALID,
  pick(p) {
    const positionKm = xy(p.positionKm);
    if (positionKm === INVALID || !isNum(p.altM)) return INVALID;
    const out = { positionKm, altM: p.altM };
    if (Number.isInteger(p.button) && p.button >= 0 && p.button <= 4) out.button = p.button;
    return out;
  },
  cameraChanged(p) {
    const camera = cameraOf(p);
    if (camera === INVALID) return INVALID;
    return { ...camera, moving: p.moving === true };
  },
  // Added (additive), from a host that lists `level`: the peak whose level it has open, or is opening.
  level(p) {
    if (!isShort(p.peakId) || !['opening', 'ready', 'failed'].includes(p.status)) return INVALID;
    const out = { peakId: p.peakId, status: p.status };
    if (typeof p.reason === 'string' && p.reason) out.reason = clip(p.reason, 200);
    return out;
  },
  error(p) {
    return { code: isId(p.code) ? p.code : 'unknown', message: clip(p.message, 500) ?? '' };
  },
  ping: (p) => (Number.isSafeInteger(p.id) ? { id: p.id } : {}),
  pong: (p) => (Number.isSafeInteger(p.id) ? { id: p.id } : {}),
};

// A 3D host: it says so in its hello, or it says `ready` without ever having said hello.
const isHost = (peer) => peer.role === 'viewer' || (peer.ready && peer.role !== 'ui' && peer.role !== 'panel');

/**
 * Whether hazard cells go out with their class (the fifth entry). A viewer from before the class
 * drops any cell that has one, so every host present has to list `hazardClass` in its hello. One
 * message reaches all hosts, so with an older one among them all get four entries.
 */
export function hostsReadHazardClass(peers) {
  return [...peers].every((p) => !isHost(p) || p.capabilities.includes('hazardClass'));
}
/**
 * Whether the hazard warning is on every 3D host's own screen (`hazardNotes` in its hello), so that the
 * page may leave out its copy. True only when there is a host and each one lists it and is ready. A
 * peer that has not said what it is counts against it: the warning may stand twice, never nowhere.
 */
export function hostsShowHazardNotes(peers) {
  const hosts = [...peers].filter((p) => p.role !== 'ui' && p.role !== 'panel');
  return hosts.length > 0 && hosts.every((p) => p.role === 'viewer' && p.ready && p.capabilities.includes('hazardNotes'));
}
/** Whether a flyover can go out as one `flight`: every 3D host present flies by itself. A host that does not would stand still. */
export function hostsFly(peers) {
  const hosts = [...peers].filter(isHost);
  return hosts.length > 0 && hosts.every((p) => p.capabilities.includes('flight'));
}
const withoutClass = (payload) => ({ ...payload, cells: payload.cells.map((c) => (c.length > 4 ? c.slice(0, 4) : c)) });

/** Validates a payload for a known message type. Returns { ok, payload } and never throws. */
export function sanitizePayload(type, payload, envelope = { seq: MAX_SEQ }) {
  if (!own(PAYLOADS, type)) return { ok: false, code: 'unknown-type' };
  if (!isObj(payload)) return { ok: false, code: 'invalid-payload' };
  let clean;
  try { clean = PAYLOADS[type](payload, envelope); } catch { clean = INVALID; }
  return clean === INVALID ? { ok: false, code: 'invalid-payload' } : { ok: true, payload: clean };
}

// ---------------------------------------------------------------------------------------------
// Envelope

/** Builds the JSON text of one message. Throws on a bad envelope: that is a programming error. */
export function encodeMessage({ type, seq, source, time, payload = {} }) {
  if (typeof type !== 'string' || !TYPE_RE.test(type)) throw new TypeError(`bad message type "${type}"`);
  if (!Number.isSafeInteger(seq) || seq < 0) throw new TypeError('seq must be a non-negative integer');
  if (!isId(source)) throw new TypeError('source must be 1-64 characters of A-Z a-z 0-9 _ . : -');
  if (!isNum(time)) throw new TypeError('time must be a number (ms since the Unix epoch)');
  if (!isObj(payload)) throw new TypeError('payload must be an object');
  return JSON.stringify({ v: PROTOCOL_VERSION, type, seq, source, time, payload });
}

const fail = (code, extra) => ({ ok: false, code, ...extra });

/**
 * Parses and validates one inbound message (JSON text, or an object passed by ExecuteJavascript).
 * Returns { ok: true, message, known } or { ok: false, code } with code one of
 * too-large, malformed, version, invalid-envelope, invalid-payload. Never throws.
 */
export function decodeMessage(raw, { maxBytes = DEFAULT_MAX_BYTES } = {}) {
  let text = raw;
  if (typeof raw !== 'string') {
    if (raw === null || typeof raw !== 'object') return fail('malformed');
    // Round-trip through JSON so that getters, functions and prototypes cannot come along.
    try { text = JSON.stringify(raw); } catch { return fail('malformed'); }
    if (typeof text !== 'string') return fail('malformed');
  }
  if (text.length > maxBytes) return fail('too-large', { size: text.length });
  let obj;
  try { obj = JSON.parse(text); } catch { return fail('malformed'); }
  if (!isObj(obj)) return fail('malformed');
  const source = isId(obj.source) ? obj.source : null;
  if (obj.v !== PROTOCOL_VERSION) return fail('version', { v: isNum(obj.v) ? obj.v : null, source });
  if (typeof obj.type !== 'string' || !TYPE_RE.test(obj.type) || !source ||
      !Number.isSafeInteger(obj.seq) || obj.seq < 0 || obj.seq > MAX_SEQ || !isNum(obj.time)) {
    return fail('invalid-envelope', { source });
  }
  const envelope = { v: PROTOCOL_VERSION, type: obj.type, seq: obj.seq, source, time: obj.time };
  if (!own(PAYLOADS, obj.type)) return { ok: true, known: false, message: { ...envelope, payload: {} } };
  const clean = sanitizePayload(obj.type, obj.payload === undefined ? {} : obj.payload, envelope);
  if (!clean.ok) return fail('invalid-payload', { source, type: obj.type });
  return { ok: true, known: true, message: { ...envelope, payload: clean.payload } };
}

// ---------------------------------------------------------------------------------------------
// Transports. Interface: { name, start({ onMessage(raw), onStatus('open'|'closed'|'unavailable') }),
// send(text) -> boolean, stop() }.

const defaultTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (id) => globalThis.clearTimeout(id),
};

function ueFunction(win, bindingName, functionName) {
  try {
    const binding = win?.ue?.[String(bindingName).toLowerCase()];
    const fn = binding?.[String(functionName).toLowerCase()];
    return typeof fn === 'function' ? { binding, fn } : null;
  } catch { return null; }
}

/** True when Unreal has bound its object on this page (window.ue.<binding>.<function>). */
export function hasUeBinding(win = globalThis.window, bindingName = UE_BINDING_NAME, functionName = UE_SEND_FUNCTION) {
  return ueFunction(win, bindingName, functionName) !== null;
}

/**
 * Unreal embedded browser. Out: window.ue.<bindingName>.<functionName>(jsonText), both names
 * lower-cased because Unreal lower-cases them when binding. In: Unreal calls the global
 * window[receiveName] with the message as an object literal or a JSON string. The return value of
 * the bound function is ignored. If the binding is not there yet the transport polls for it.
 */
export function createUeTransport({
  window: win = globalThis.window, bindingName = UE_BINDING_NAME, functionName = UE_SEND_FUNCTION,
  receiveName = UE_RECEIVE_GLOBAL, timers = defaultTimers, pollMs = 250,
} = {}) {
  let handlers = null, timer = null, open = false, receiver = null;
  const check = () => {
    timer = null;
    if (!handlers) return;
    if (ueFunction(win, bindingName, functionName)) { open = true; handlers.onStatus('open'); return; }
    timer = timers.setTimeout(check, pollMs);
  };
  return {
    name: 'ue',
    start(h) {
      if (!win) { h.onStatus('unavailable'); return; }
      handlers = h;
      receiver = (message) => { if (handlers) handlers.onMessage(message); };
      win[receiveName] = receiver;
      check();
    },
    send(text) {
      if (!open) return false;
      const target = ueFunction(win, bindingName, functionName);
      if (!target) return false;
      try {
        const result = target.fn.call(target.binding, text);
        // What a bound function returns is not verified; if it is a promise, do not let a
        // rejection surface as an unhandled error.
        if (result && typeof result.then === 'function') result.then(undefined, () => {});
        return true;
      } catch { return false; }
    },
    stop() {
      if (timer !== null) timers.clearTimeout(timer);
      timer = null; handlers = null; open = false;
      if (win && win[receiveName] === receiver) { try { delete win[receiveName]; } catch { win[receiveName] = undefined; } }
    },
  };
}

/** BroadcastChannel between pages of one origin (several panels, several tabs, the mock host). */
export function createBroadcastTransport({ channelName = BROADCAST_CHANNEL_NAME, BroadcastChannel: BC = globalThis.BroadcastChannel } = {}) {
  let channel = null;
  return {
    name: 'broadcast',
    start(h) {
      if (typeof BC !== 'function') { h.onStatus('unavailable'); return; }
      try { channel = new BC(channelName); } catch { h.onStatus('unavailable'); return; }
      channel.onmessage = (event) => h.onMessage(event?.data);
      h.onStatus('open');
    },
    send(text) {
      if (!channel) return false;
      try { channel.postMessage(text); return true; } catch { return false; }
    },
    stop() {
      if (channel) { channel.onmessage = null; try { channel.close(); } catch { /* already closed */ } }
      channel = null;
    },
  };
}

/** Delay before reconnect attempt number `attempt` (0 for the first retry). */
export function backoffDelay(attempt, { baseMs = 500, maxMs = 15000, factor = 2, jitter = 0.2 } = {}, random = Math.random) {
  const raw = Math.min(maxMs, baseMs * factor ** Math.min(attempt, 30));
  return Math.round(raw * (1 + jitter * (2 * random() - 1)));
}

/**
 * WebSocket to a relay, for two linked windows. Reconnects with exponential backoff; the backoff
 * returns to its base after a connection has stayed open for stableMs.
 */
export function createWebSocketTransport({ url, WebSocket: WS = globalThis.WebSocket, timers = defaultTimers, backoff = {}, random = Math.random, stableMs = 10000 } = {}) {
  if (typeof url !== 'string' || !/^wss?:\/\//i.test(url)) throw new TypeError('the websocket transport needs a ws:// or wss:// URL');
  let handlers = null, socket = null, timer = null, attempt = 0, stableTimer = null;
  const clearStable = () => { if (stableTimer !== null) timers.clearTimeout(stableTimer); stableTimer = null; };
  const schedule = () => {
    if (!handlers || timer !== null) return;
    timer = timers.setTimeout(() => { timer = null; connect(); }, backoffDelay(attempt++, backoff, random));
  };
  function connect() {
    if (!handlers) return;
    let ws;
    try { ws = new WS(url); } catch { schedule(); return; }
    socket = ws;
    let wasOpen = false;
    ws.onopen = () => {
      if (socket !== ws || !handlers) return;
      wasOpen = true;
      // The backoff starts again from the base only once the connection has stayed open for
      // stableMs. A relay that accepts and then closes at once is backed off like one that refuses.
      clearStable();
      stableTimer = timers.setTimeout(() => { stableTimer = null; attempt = 0; }, stableMs);
      handlers.onStatus('open');
    };
    ws.onmessage = (event) => { if (socket === ws && handlers && typeof event?.data === 'string') handlers.onMessage(event.data); };
    ws.onerror = () => { try { ws.close(); } catch { /* close follows or already closed */ } };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      clearStable();
      if (!handlers) return;
      if (wasOpen) handlers.onStatus('closed');
      schedule();
    };
  }
  return {
    name: 'websocket',
    start(h) {
      if (typeof WS !== 'function') { h.onStatus('unavailable'); return; }
      handlers = h; attempt = 0;
      connect();
    },
    send(text) {
      if (!socket || socket.readyState !== 1) return false;
      try { socket.send(text); return true; } catch { return false; }
    },
    stop() {
      handlers = null;
      if (timer !== null) timers.clearTimeout(timer);
      timer = null;
      clearStable();
      const ws = socket; socket = null;
      if (ws) { try { ws.close(); } catch { /* already closed */ } }
    },
  };
}

/**
 * Several transports as one: sends on every open one, receives from all. Duplicates that arrive by
 * two paths are dropped by the bridge (same source and seq).
 */
export function createMultiTransport(transports) {
  const list = transports.filter(Boolean);
  const openSet = new Set();
  return {
    name: list.map((t) => t.name).join('+'),
    start(h) {
      for (const t of list) {
        t.start({
          onMessage: h.onMessage,
          onStatus: (status) => {
            if (status === 'open') { openSet.add(t); h.onStatus('open'); return; }
            const had = openSet.delete(t);
            if (had && openSet.size === 0) h.onStatus('closed');
          },
        });
      }
      if (openSet.size === 0 && list.length === 0) h.onStatus('unavailable');
    },
    send(text) {
      let sent = false;
      for (const t of list) if (openSet.has(t) && t.send(text)) sent = true;
      return sent;
    },
    stop() { for (const t of list) t.stop(); openSet.clear(); },
  };
}

// ---------------------------------------------------------------------------------------------
// Embedded layout and transport selection

/**
 * Reads the embedding options from a URL query string.
 *   embed=overlay                 one page over the whole Unreal window with a centre viewport hole
 *   embed=panel&panel=left|right|bottom|top   one page per docked browser widget
 *   bridge=auto|ue|broadcast|websocket|none   transport override (default auto)
 *   ws=ws://host:port/path        relay URL for bridge=websocket
 * Unknown values fall back to the standalone page and are reported in `warnings`.
 */
export function readEmbedMode(locationSearch = '') {
  const warnings = [];
  let params;
  try { params = new URLSearchParams(typeof locationSearch === 'string' ? locationSearch : ''); } catch { params = new URLSearchParams(''); }
  const get = (name) => (params.get(name) ?? '').trim().toLowerCase();
  let mode = 'standalone', panel = null;
  const embed = get('embed');
  if (embed === 'overlay') mode = 'overlay';
  else if (embed === 'panel') {
    mode = 'panel';
    panel = get('panel');
    if (!PANELS.includes(panel)) { warnings.push(`embed=panel needs panel=${PANELS.join('|')}; using left`); panel = 'left'; }
  } else if (embed) warnings.push(`unknown embed value "${embed.slice(0, 32)}"; running standalone`);

  let bridge = get('bridge') || 'auto';
  if (!['auto', 'ue', 'broadcast', 'websocket', 'none'].includes(bridge)) {
    warnings.push(`unknown bridge value "${bridge.slice(0, 32)}"; using auto`);
    bridge = 'auto';
  }
  let wsUrl = (params.get('ws') ?? '').trim() || null;
  if (wsUrl && (wsUrl.length > 512 || !/^wss?:\/\//i.test(wsUrl))) { warnings.push('ws must be a ws:// or wss:// URL; ignored'); wsUrl = null; }
  if (bridge === 'websocket' && !wsUrl) { warnings.push('bridge=websocket needs ws=<url>; no bridge'); bridge = 'none'; }
  const embedded = mode !== 'standalone';
  return { mode, embedded, panel, bridge, wsUrl, createTerrainView: !embedded, warnings };
}

/**
 * Picks the transport for this page, or null when the page should run on its own.
 * auto: embedded pages, and pages where Unreal's binding already exists, use ue plus broadcast;
 * a page with ws=<url> uses the websocket; a plain standalone page gets no bridge.
 */
export function createAutoTransport({
  window: win = globalThis.window, search, BroadcastChannel: BC = globalThis.BroadcastChannel,
  WebSocket: WS = globalThis.WebSocket, timers = defaultTimers, embed = null,
} = {}) {
  let query = search;
  if (query === undefined) { try { query = win?.location?.search ?? ''; } catch { query = ''; } }
  const mode = embed ?? readEmbedMode(query);
  const ue = () => createUeTransport({ window: win, timers });
  const broadcast = () => (typeof BC === 'function' ? createBroadcastTransport({ BroadcastChannel: BC }) : null);
  const websocket = () => (mode.wsUrl && typeof WS === 'function' ? createWebSocketTransport({ url: mode.wsUrl, WebSocket: WS, timers }) : null);
  switch (mode.bridge) {
    case 'none': return null;
    case 'ue': return ue();
    case 'broadcast': return broadcast();
    case 'websocket': return websocket();
    default:
      if (hasUeBinding(win) || mode.embedded) return createMultiTransport([ue(), broadcast()]);
      return websocket();
  }
}

/**
 * Reports the rectangle of the "viewport hole" element whenever it changes.
 * send receives { x, y, width, height, dpr, windowWidth, windowHeight, visible } in CSS pixels
 * measured from the top-left of the page viewport. Returns a function that stops observing.
 */
export function observeViewportRect(element, send, {
  window: win = globalThis.window, ResizeObserver: RO = globalThis.ResizeObserver,
  timers = defaultTimers, pollMs = 500, extra = null,
} = {}) {
  if (!element || typeof element.getBoundingClientRect !== 'function') throw new TypeError('observeViewportRect needs an element');
  if (typeof send !== 'function') throw new TypeError('observeViewportRect needs a send function');
  const round = (n) => Math.round(n * 100) / 100;
  let last = null, stopped = false, timer = null, observer = null;
  const measure = () => {
    if (stopped) return;
    let rect;
    try {
      const r = element.getBoundingClientRect();
      const dpr = isNum(win?.devicePixelRatio) && win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
      rect = {
        x: round(r.left), y: round(r.top), width: round(r.width), height: round(r.height), dpr,
        windowWidth: round(win?.innerWidth ?? 0), windowHeight: round(win?.innerHeight ?? 0),
        visible: r.width > 0 && r.height > 0,
        ...(extra ?? {}),
      };
    } catch { return; }
    if (deepEqual(rect, last)) return;
    last = rect;
    try { send({ ...rect }); } catch { /* a failing consumer must not stop the observer */ }
  };
  const tick = () => { timer = null; measure(); if (!stopped && pollMs > 0) timer = timers.setTimeout(tick, pollMs); };
  if (typeof RO === 'function') {
    try { observer = new RO(measure); observer.observe(element); } catch { observer = null; }
  }
  const canListen = typeof win?.addEventListener === 'function';
  if (canListen) { win.addEventListener('resize', measure); win.addEventListener('scroll', measure, true); }
  // The poll catches what the observers miss: a move without a resize, or a change of zoom.
  tick();
  return () => {
    stopped = true;
    if (timer !== null) timers.clearTimeout(timer);
    timer = null;
    try { observer?.disconnect(); } catch { /* nothing to do */ }
    if (canListen) { win.removeEventListener('resize', measure); win.removeEventListener('scroll', measure, true); }
  };
}

// ---------------------------------------------------------------------------------------------
// Bridge

function randomId(role, random) {
  return `${role}-${Math.floor(random() * 36 ** 8).toString(36).padStart(8, '0')}`;
}

/**
 * Binds a store to a transport.
 *
 * store      { get(), set(patch), subscribe(fn) -> unsubscribe }
 * transport  one of the transports above, or null to run standalone
 * role       'ui' (web tool), 'panel' (one docked panel) or 'viewer' (a 3D host)
 * toShared   (state) -> object with any of SHARED_KEYS; default reads those keys from the state
 * applyShared (patch, store) -> void; default store.set(patch)
 * withhold   () -> [key]: shared keys not to be sent just now, neither as a change nor in a snapshot
 *
 * Returns { sourceId, start(), stop(), send(type, payload), on(event, fn), status(), hasViewer(),
 * peers(), stats() }.
 * Events: every message type (payload, envelope), plus 'status' (status), 'viewer' (boolean: a peer
 * with role 'viewer' is or is no longer present; status stays 'connected' while sibling pages are
 * alive, so use this for a "3D viewer not connected" notice), 'ignored' ({ reason, ... }: an
 * inbound message, or part of one, was not used), 'problem' ({ code, message }) and 'sent'
 * (envelope).
 */
export function createBridge({
  store, transport = null, role = 'ui', sourceId, now = Date.now, timers = defaultTimers,
  capabilities = [], toShared = null, applyShared = null, withhold = () => [], random = Math.random,
  maxBytes = DEFAULT_MAX_BYTES, maxQueue = 256,
  handshakeTimeoutMs = 3000, helloIntervalMs = 1000, pingIntervalMs = 5000, peerTimeoutMs = 16000,
} = {}) {
  if (!store || typeof store.get !== 'function' || typeof store.set !== 'function' || typeof store.subscribe !== 'function') {
    throw new TypeError('createBridge needs a store with get, set and subscribe');
  }
  if (!isId(role)) throw new TypeError('role must be a short identifier');
  const id = sourceId ?? randomId(role, random);
  if (!isId(id)) throw new TypeError('sourceId must be 1-64 characters of A-Z a-z 0-9 _ . : -');

  let status = 'idle';
  let seq = 0;                 // Lamport clock: raised to every seq accepted, incremented to send
  let peerReady = false;
  let viewerPresent = false;
  let seqExhausted = false;
  let transportOpen = false;
  let unsubscribe = null;
  let handshakeTimer = null, helloTimer = null, pingTimer = null;
  let pingId = 0;
  let classLeftOut = false;    // the last hazardCells went out with four-entry cells
  const peers = new Map();     // source -> { role, capabilities, ready, lastSeen, recent: string[] }
  const register = new Map();  // shared key -> { value, seq, source }: last writer wins
  let previous = {};           // the shared view of the store at the last notification
  const latest = new Map();    // replaceable type -> payload
  const queue = [];            // other outbound messages waiting for a ready peer
  const listeners = new Map();
  const versionWarned = new Set();
  const invalidLocal = new Set(); // shared keys whose local value failed validation (reported once)
  const retry = new Map();     // shared key -> { value, seq, source }: remote writes that failed to apply
  const counts = { sent: 0, received: 0, ignored: 0, dropped: 0, stale: 0, evicted: 0 };

  function emit(event, ...args) {
    const set = listeners.get(event);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(...args); } catch (err) { console.error(`bridge listener for "${event}" failed`, err); }
    }
  }
  function problem(code, message) { emit('problem', { code, message }); }
  function ignore(reason, detail = {}) { counts.ignored += 1; emit('ignored', { reason, ...detail }); }
  function setStatus(next) {
    if (status === next) return;
    status = next;
    emit('status', status);
  }
  function clearTimer(which) {
    if (which === 'handshake' && handshakeTimer !== null) { timers.clearTimeout(handshakeTimer); handshakeTimer = null; }
    if (which === 'hello' && helloTimer !== null) { timers.clearTimeout(helloTimer); helloTimer = null; }
    if (which === 'ping' && pingTimer !== null) { timers.clearTimeout(pingTimer); pingTimer = null; }
  }

  // The next number of the clock. It never passes MAX_SEQ, the highest value a receiver accepts.
  // The jump limit on received numbers keeps the clock far from it; if it is reached all the same,
  // messages still go out (with the last number) and the page says so once.
  function nextSeq() {
    if (seq < MAX_SEQ) { seq += 1; return seq; }
    if (!seqExhausted) { seqExhausted = true; problem('seq-exhausted', 'the message counter reached its ceiling; reload every page and the host'); }
    return seq;
  }

  // Recomputes what is derived from the peer table. Call after any change to it.
  function refreshPeers() {
    let ready = false, viewer = false;
    for (const p of peers.values()) { if (p.ready) ready = true; if (p.role === 'viewer') viewer = true; }
    peerReady = ready;
    if (viewer !== viewerPresent) { viewerPresent = viewer; emit('viewer', viewer); }
    // The older host has gone: those that remain get the classes they went without.
    if (classLeftOut && ready && viewer && latest.has('hazardCells') && hostsReadHazardClass(peers.values())) transmit('hazardCells', latest.get('hazardCells'));
  }

  function transmit(type, payload, useSeq) {
    if (!transport || !transportOpen) return false;
    if (type === 'hazardCells') {
      classLeftOut = !hostsReadHazardClass(peers.values());
      if (classLeftOut) payload = withoutClass(payload); // the kept copy keeps its classes
    }
    const envelope = { type, seq: useSeq ?? nextSeq(), source: id, time: now(), payload };
    let text;
    try { text = encodeMessage(envelope); } catch (err) { problem('encode-failed', String(err?.message ?? err)); return false; }
    if (text.length > maxBytes) { counts.dropped += 1; problem('too-large', `${type} message of ${text.length} characters exceeds the ${maxBytes} limit`); return false; }
    let sent = false;
    try { sent = transport.send(text) === true; } catch { sent = false; }
    if (sent) { counts.sent += 1; emit('sent', { v: PROTOCOL_VERSION, ...envelope }); }
    return sent;
  }

  function readShared() {
    let raw;
    try { raw = toShared ? toShared(store.get()) : store.get(); } catch (err) { problem('to-shared-failed', String(err?.message ?? err)); return null; }
    if (!isObj(raw)) return {};
    const picked = {};
    const held = withhold();
    for (const key of SHARED_KEYS) if (raw[key] !== undefined && !held.includes(key)) picked[key] = raw[key];
    const { patch, rejected } = sanitizeStatePatch(picked);
    // A local value the protocol does not allow is not shared. Say so, once per key, so that a key
    // that stops syncing leaves a trace; the key is reported again if it turns valid and then bad.
    for (const key of [...invalidLocal]) if (!rejected.includes(key)) invalidLocal.delete(key);
    const fresh = rejected.filter((key) => !invalidLocal.has(key));
    for (const key of fresh) invalidLocal.add(key);
    if (fresh.length) problem('invalid-local-state', `not shared, the local value is not valid for the protocol: ${fresh.join(', ')}`);
    return patch;
  }

  function onStoreChange() {
    const current = readShared();
    if (!current) return;
    const patch = {};
    for (const key of SHARED_KEYS) {
      if (!own(current, key) || deepEqual(current[key], previous[key])) continue;
      previous[key] = current[key];
      // A value that equals the one a peer last wrote is that peer's patch arriving in the
      // store. It is never sent back out: this is what prevents echo loops.
      const held = register.get(key);
      if (held && deepEqual(held.value, current[key])) continue;
      patch[key] = current[key];
    }
    const keys = Object.keys(patch);
    if (keys.length === 0) return;
    const stamp = nextSeq();
    for (const key of keys) { register.set(key, { value: patch[key], seq: stamp, source: id }); retry.delete(key); }
    // Before a peer is ready nothing is sent: the snapshot sent on its `ready` carries the result.
    if (peerReady) transmit('state', { patch }, stamp);
  }

  function snapshotPayload() {
    const patch = {}, stamps = {}, back = withhold();
    for (const [key, held] of register) { if (back.includes(key)) continue; patch[key] = held.value; stamps[key] = [held.seq, held.source]; }
    return { patch, stamps, snapshot: true };
  }

  // Sent when a peer becomes ready. Every peer gets the state snapshot. The scene data (route,
  // markers, hazardCells, viewportRect, glassRects, cloudLook, weatherLook) is for a 3D host only: sibling pages build their own from
  // the state, so re-sending it to each of them would only multiply large messages.
  function flush(withScene) {
    if (register.size) transmit('state', snapshotPayload());
    if (withScene) for (const [type, payload] of latest) transmit(type, payload);
    while (queue.length) { const item = queue.shift(); transmit(item.type, item.payload); }
  }

  const isNewer = (held, stampSeq, stampSource) => !held || stampSeq > held.seq || (stampSeq === held.seq && stampSource > held.source);

  function applyRemote(patch, stampFor, { source = null, snapshot = false } = {}) {
    const accepted = {}, undo = new Map();
    const staleKeys = [], heldStamps = {}, offeredStamps = {};
    for (const key of Object.keys(patch)) {
      const [stampSeq, stampSource] = stampFor(key);
      const held = register.get(key);
      if (!isNewer(held, stampSeq, stampSource)) {
        if (held.seq === stampSeq && held.source === stampSource) continue; // the write we already hold
        counts.stale += 1;
        // A snapshot that repeats, under an older stamp, the value we hold has lost nothing.
        if (snapshot && deepEqual(held.value, patch[key])) continue;
        staleKeys.push(key);
        heldStamps[key] = [held.seq, held.source];
        offeredStamps[key] = [stampSeq, stampSource];
        continue;
      }
      undo.set(key, held);
      // The register is written before the store so that the store notification this causes is
      // recognised as the peer's value and not sent back. It is put back if the apply fails.
      register.set(key, { value: patch[key], seq: stampSeq, source: stampSource });
      accepted[key] = patch[key];
    }
    if (staleKeys.length) ignore('stale', { source, keys: staleKeys, held: heldStamps, offered: offeredStamps });
    const keys = Object.keys(accepted);
    if (keys.length === 0) return accepted;
    try {
      if (applyShared) applyShared(accepted, store); else store.set(accepted);
    } catch (err) {
      for (const key of keys) {
        const entry = register.get(key);
        const before = undo.get(key);
        if (before) register.set(key, before); else register.delete(key);
        retry.set(key, entry);
      }
      problem('apply-failed', `${keys.join(', ')}: ${String(err?.message ?? err)}; will try again`);
      return {};
    }
    for (const key of keys) retry.delete(key);
    return accepted;
  }

  // Remote writes whose apply threw are tried again here (from the keepalive timer) for as long as
  // nothing newer has replaced them.
  function retryFailed() {
    if (retry.size === 0) return;
    const patch = {}, stamps = {};
    for (const [key, entry] of retry) {
      if (!isNewer(register.get(key), entry.seq, entry.source)) continue;
      patch[key] = entry.value; stamps[key] = [entry.seq, entry.source];
    }
    retry.clear();
    if (Object.keys(patch).length) applyRemote(patch, (key) => stamps[key]);
  }

  function sendHello(reply) {
    transmit('hello', { role, capabilities: [...capabilities], protocol: PROTOCOL_VERSION, reply, app: 'summit8000' });
  }

  function scheduleHello() {
    clearTimer('hello');
    if (helloIntervalMs <= 0) return;
    helloTimer = timers.setTimeout(() => {
      helloTimer = null;
      if (status !== 'connecting' || !transportOpen) return;
      sendHello(false); transmit('ready', {});
      scheduleHello();
    }, helloIntervalMs);
  }

  function startHandshake() {
    clearTimer('handshake');
    handshakeTimer = timers.setTimeout(() => {
      handshakeTimer = null;
      clearTimer('hello');
      if (status === 'connecting') setStatus('standalone');
    }, handshakeTimeoutMs);
    if (transportOpen) { sendHello(false); transmit('ready', {}); scheduleHello(); }
  }

  function dropPeers() {
    peers.clear();
    refreshPeers();
  }

  function schedulePing() {
    clearTimer('ping');
    if (pingIntervalMs <= 0) return;
    pingTimer = timers.setTimeout(() => {
      pingTimer = null;
      if (status === 'closed' || status === 'idle') return;
      retryFailed();
      const cutoff = now() - peerTimeoutMs;
      for (const [source, peer] of peers) if (peer.lastSeen < cutoff) peers.delete(source);
      refreshPeers();
      if (peers.size === 0) {
        if (status === 'connected') setStatus('standalone');
        // Keep announcing at the slow rate so that a host that starts late is still found.
        if (transportOpen && status === 'standalone') { sendHello(false); transmit('ready', {}); }
      } else if (transportOpen) {
        pingId += 1;
        transmit('ping', { id: pingId });
      }
      schedulePing();
    }, pingIntervalMs);
  }

  function onTransportStatus(next) {
    if (status === 'closed' || status === 'idle') return;
    if (next === 'open') {
      transportOpen = true;
      if (status === 'standalone' && peers.size === 0) setStatus('connecting');
      if (status === 'connecting') startHandshake();
      else { sendHello(false); transmit('ready', {}); }
    } else if (next === 'closed') {
      transportOpen = false;
      dropPeers();
      setStatus('connecting');
      startHandshake(); // falls back to standalone if the transport does not come back in time
    } else if (next === 'unavailable') {
      transportOpen = false;
      if (peers.size === 0) { clearTimer('handshake'); clearTimer('hello'); setStatus('standalone'); }
    }
  }

  function peerFor(source) {
    let peer = peers.get(source);
    if (peer) return peer;
    if (peers.size >= LIMITS.peers) {
      // The table is full: the newcomer takes the place of the peer heard from longest ago,
      // choosing among peers that are not a 3D host while there are any. A newcomer is never
      // refused, so a crowd of other sources cannot keep the host out.
      let victim = null, victimPeer = null;
      for (const [source, p] of peers) {
        const pViewer = p.role === 'viewer', vViewer = victimPeer?.role === 'viewer';
        if (!victimPeer || (vViewer && !pViewer) || (vViewer === pViewer && p.lastSeen < victimPeer.lastSeen)) { victim = source; victimPeer = p; }
      }
      peers.delete(victim);
      counts.evicted += 1;
      refreshPeers();
      problem('peer-evicted', `more than ${LIMITS.peers} peers: forgot ${victim} to make room for ${source}`);
    }
    peer = { role: null, capabilities: [], ready: false, lastSeen: now(), recent: [], isNew: true };
    peers.set(source, peer);
    return peer;
  }

  function onMessage(raw) {
    if (status === 'closed' || status === 'idle') return;
    counts.received += 1;
    let decoded;
    try { decoded = decodeMessage(raw, { maxBytes }); } catch { decoded = fail('malformed'); }
    if (!decoded.ok) {
      ignore(decoded.code, { source: decoded.source ?? null });
      if (decoded.code === 'version' && decoded.source && decoded.source !== id && !versionWarned.has(decoded.source) && versionWarned.size < 64) {
        versionWarned.add(decoded.source);
        transmit('error', { code: 'unsupported-version', message: `this peer speaks protocol version ${PROTOCOL_VERSION} only` });
      }
      return;
    }
    const msg = decoded.message;
    if (msg.source === id) { ignore('own'); return; } // a hub relayed our own message back
    // A number far above our clock is not believed and not adopted (see MAX_SEQ_JUMP).
    if (msg.seq - seq > MAX_SEQ_JUMP) { ignore('seq-jump', { source: msg.source, seq: msg.seq }); return; }
    const peer = peerFor(msg.source);
    // The same message can arrive twice (two transports, or a hub that relays). The time is part
    // of the key so that a peer that restarts and counts from 1 again is not taken for a duplicate.
    const mark = `${msg.seq}:${msg.time}`;
    if (peer.recent.includes(mark)) { ignore('duplicate', { source: msg.source, seq: msg.seq }); return; }
    peer.recent.push(mark);
    if (peer.recent.length > LIMITS.recentSeqs) peer.recent.shift();
    peer.lastSeen = now();
    if (msg.seq > seq) seq = msg.seq;
    const firstContact = peer.isNew === true;
    peer.isNew = false;

    if (status === 'connecting' || status === 'standalone') {
      clearTimer('handshake'); clearTimer('hello');
      setStatus('connected');
    }
    if (!decoded.known) { ignore('unknown-type', { source: msg.source, type: msg.type }); return; }

    switch (msg.type) {
      case 'hello':
        peer.role = msg.payload.role;
        peer.capabilities = msg.payload.capabilities;
        if (!msg.payload.reply) {
          // The peer (re)started: it knows nothing, so answer and let its `ready` trigger a flush.
          peer.ready = false;
          peer.recent = [mark];
        }
        refreshPeers();
        if (!msg.payload.reply) {
          sendHello(true);
          transmit('ready', {});
        }
        break;
      case 'ready':
        if (!peer.ready) {
          peer.ready = true;
          peerReady = true;
          // A peer that never said hello has no known role and is treated as a host.
          flush(peer.role !== 'ui' && peer.role !== 'panel');
        }
        break;
      case 'state': {
        const { patch, stamps, rejected } = msg.payload;
        if (rejected.length) ignore('invalid-state-keys', { source: msg.source, keys: rejected });
        msg.payload.accepted = applyRemote(patch, (key) => stamps[key] ?? [msg.seq, msg.source], { source: msg.source, snapshot: msg.payload.snapshot });
        break;
      }
      case 'cameraChanged': {
        const { moving, ...camera } = msg.payload;
        applyRemote({ camera }, () => [msg.seq, msg.source], { source: msg.source });
        break;
      }
      case 'ping':
        transmit('pong', msg.payload);
        break;
      default:
        break; // route, markers, hazardCells, viewportRect, pick, error, pong: listeners only
    }
    // A peer we first hear from in mid-conversation missed our hello (or we restarted): greet it.
    if (firstContact && msg.type !== 'hello') sendHello(false);
    emit(msg.type, msg.payload, msg);
  }

  return {
    sourceId: id,
    role,
    start() {
      if (status !== 'idle') return this;
      const initial = readShared() ?? {};
      previous = { ...initial };
      // Start values carry seq 0, so any real change anywhere beats every start value.
      for (const key of Object.keys(initial)) register.set(key, { value: initial[key], seq: 0, source: id });
      unsubscribe = store.subscribe(onStoreChange);
      if (!transport) { setStatus('standalone'); return this; }
      setStatus('connecting');
      startHandshake();
      schedulePing();
      try {
        transport.start({ onMessage, onStatus: onTransportStatus });
      } catch (err) {
        problem('transport-failed', String(err?.message ?? err));
        onTransportStatus('unavailable');
      }
      return this;
    },
    stop() {
      if (status === 'closed') return;
      clearTimer('handshake'); clearTimer('hello'); clearTimer('ping');
      try { unsubscribe?.(); } catch { /* nothing to do */ }
      unsubscribe = null;
      const wasIdle = status === 'idle';
      setStatus('closed');
      transportOpen = false;
      dropPeers();
      queue.length = 0;
      retry.clear();
      if (transport && !wasIdle) { try { transport.stop(); } catch { /* nothing to do */ } }
    },
    /**
     * Sends a message other than `state` (state follows the store). Returns true when it was
     * sent or queued, false when it was rejected: a reserved or bad type, an invalid payload, or
     * a payload whose JSON is longer than the message limit minus ENVELOPE_RESERVE (each with a
     * 'problem' event). A rejected message replaces nothing. Before a peer is ready, the newest
     * route, markers, hazardCells and viewportRect are kept and other types are queued; the kept
     * scene data is sent to each 3D host (role not 'ui' or 'panel') when it becomes ready.
     */
    send(type, payload = {}) {
      if (status === 'closed') return false;
      if (type === 'state' || type === 'hello' || type === 'ready') { problem('reserved-type', `${type} is sent by the bridge itself`); return false; }
      if (typeof type !== 'string' || !TYPE_RE.test(type)) { problem('bad-type', 'message type is not valid'); return false; }
      let clean = payload;
      if (own(PAYLOADS, type)) {
        const result = sanitizePayload(type, payload);
        if (!result.ok) { problem('invalid-payload', `${type} payload is not valid`); return false; }
        clean = result.payload;
      } else if (!isObj(payload)) { problem('invalid-payload', 'payload must be an object'); return false; }
      // The size is checked here, before anything is kept or queued, so that an oversized message
      // is refused to the caller's face and never takes the place of the last good one.
      let size;
      try { size = JSON.stringify(clean).length; } catch { size = NaN; }
      if (!isNum(size)) { problem('invalid-payload', `${type} payload cannot be written as JSON`); return false; }
      if (size > maxBytes - ENVELOPE_RESERVE) {
        counts.dropped += 1;
        problem('too-large', `${type} payload of ${size} characters exceeds the ${Math.max(0, maxBytes - ENVELOPE_RESERVE)} limit`);
        return false;
      }
      if (REPLACEABLE.has(type)) {
        latest.set(type, clean);
        return peerReady ? transmit(type, clean) : true;
      }
      if (peerReady) return transmit(type, clean);
      if (!transport) return false;
      if (queue.length >= maxQueue) { queue.shift(); counts.dropped += 1; }
      queue.push({ type, payload: clean });
      return true;
    },
    on(event, fn) {
      if (typeof fn !== 'function') throw new TypeError('on needs a function');
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => { listeners.get(event)?.delete(fn); };
    },
    status: () => status,
    isConnected: () => status === 'connected',
    /** True while a peer with role 'viewer' (a 3D host) has been heard from within the peer timeout. */
    hasViewer: () => viewerPresent,
    peers: () => [...peers.entries()].map(([source, p]) => ({ source, role: p.role, capabilities: [...p.capabilities], ready: p.ready, lastSeen: p.lastSeen })),
    stats: () => ({ ...counts, seq, queued: queue.length, status, viewer: viewerPresent }),
  };
}
