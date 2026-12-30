// Smooth flyovers in a 3D host (unreal/EMBED.md, section 11): the page works the whole path out, checks
// it, sends it once, and from then on only says play, pause, stop, how fast and from where. The host moves
// its own camera and says where it has got to. No DOM; every field name of the two messages is in this file.
//
//   flight    page to host  { id, peakId, action, closed, speed, fov, poses }, then { id, action, speed?, fromT? }
//   flightAt  host to page  { id, t, state, reason? }

import { aim, easeAlong } from './flyover-path.js';

export const FLIGHT = Object.freeze({
  minPoses: 2, maxPoses: 400, maxSeconds: 3600, minSpeed: 0.1, maxSpeed: 10, minFov: 10, maxFov: 90, idLength: 64,
  fovDeg: 38, // the page's own lens, and what the host takes when none is given
  stepS: 1.5, // a pose this often: the host's curve through them stays within a few tens of metres of the path
  clearM: 100, // what the host keeps under its camera; the page's own path keeps more
  offLineKm: 0.6, // the point looked at is the line with its small turns evened out, and never further from it than this
  answerMs: 3000, // silence of the host after which it is said
});
const ACTIONS = ['play', 'pause', 'stop'], STATES = ['playing', 'paused', 'ended', 'stopped'];
const isNum = Number.isFinite;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = (v, n) => Number(v.toFixed(n));
const pair = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum);

// ---------- the two messages ----------

/** A `flight` payload as it may be sent, or null: a bad list is refused whole, as the host does. */
export function cleanFlight(p) {
  if (typeof p?.id !== 'string' || !p.id || p.id.length > FLIGHT.idLength || !ACTIONS.includes(p.action)) return null;
  const out = { id: p.id };
  if (p.peakId !== undefined) { if (typeof p.peakId !== 'string' || !p.peakId || p.peakId.length > 64) return null; out.peakId = p.peakId; }
  out.action = p.action;
  if (p.closed !== undefined) { if (typeof p.closed !== 'boolean') return null; out.closed = p.closed; }
  for (const [k, lo, hi] of [['speed', FLIGHT.minSpeed, FLIGHT.maxSpeed], ['fov', FLIGHT.minFov, FLIGHT.maxFov], ['fromT', 0, Infinity]]) {
    if (p[k] === undefined) continue;
    if (!isNum(p[k]) || p[k] < lo || p[k] > hi) return null;
    out[k] = p[k];
  }
  if (p.poses === undefined) return out;
  if (!out.peakId || posesProblem(p.poses)) return null;
  out.poses = p.poses.map((q) => ({ t: q.t, positionKm: [...q.positionKm], altM: q.altM, targetKm: [...q.targetKm], targetAltM: q.targetAltM }));
  return out;
}

/** A `flightAt` payload, or null. */
export function cleanFlightAt(p) {
  if (typeof p?.id !== 'string' || p.id.length > FLIGHT.idLength || !isNum(p.t) || p.t < 0 || !STATES.includes(p.state)) return null;
  return { id: p.id, t: p.t, state: p.state, ...(typeof p.reason === 'string' && p.reason ? { reason: p.reason.replace(/[\p{C}]/gu, ' ').slice(0, 120) } : {}) };
}

/** What is wrong with a list of poses, in the host's own terms; '' when nothing is. */
export function posesProblem(poses) {
  if (!Array.isArray(poses)) return 'there are no poses';
  if (poses.length < FLIGHT.minPoses || poses.length > FLIGHT.maxPoses) return 'a flight needs 2 to 400 poses';
  let last = null;
  for (const q of poses) {
    if (!q || !isNum(q.t) || !pair(q.positionKm) || !isNum(q.altM) || !pair(q.targetKm) || !isNum(q.targetAltM)) return 'a pose could not be read';
    if (last === null ? q.t !== 0 : q.t <= last) return 'the times do not rise from 0';
    last = q.t;
  }
  return last <= FLIGHT.maxSeconds ? '' : 'the flight is longer than an hour';
}

// ---------- the poses of a path ----------

/** Where a path is after a share of its time. A closed flight goes round evenly: it has no end to slow down for. */
export const wayAt = (path, share) => (path.closed ? share : easeAlong(share, path.seconds));

/** A path (flyover-path.js) as poses. frame: { insets, aspect, fovDeg } as for aim(). */
export function posesOf(path, frame, { stepS = FLIGHT.stepS } = {}) {
  const n = clamp(Math.ceil(path.seconds / stepS), 1, FLIGHT.maxPoses - 1);
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = aim(path.at(wayAt(path, i / n)), frame);
    return { t: round(path.seconds * i / n, 3), positionKm: [round(p.position.xKm, 4), round(p.position.yKm, 4)], altM: round(p.position.altM, 1), targetKm: [round(p.target.xKm, 4), round(p.target.yKm, 4)], targetAltM: round(p.target.altM, 1) };
  });
}

const six = (q) => [q.positionKm[0], q.positionKm[1], q.altM, q.targetKm[0], q.targetKm[1], q.targetAltM];
/**
 * The host's curve through the poses, for checking a path between them (S8KEmbedFlight.h, At). For open
 * flights and for closed ones whose last pose is the first. Returns the six figures of a pose.
 */
export function curveAt(poses, t, closed = false) {
  const n = poses.length, ring = n - 1;
  let i = 0;
  while (i < n - 2 && t >= poses[i + 1].t) i++;
  const span = poses[i + 1].t - poses[i].t, u = clamp((t - poses[i].t) / span, 0, 1), u2 = u * u, u3 = u2 * u;
  const slope = (j) => {
    const a = closed ? (j % ring + ring - 1) % ring : Math.max(0, j - 1), b = closed ? (j % ring + 1) % ring : Math.min(n - 1, j + 1);
    const whole = poses[n - 1].t, dt = closed ? ((poses[b].t - poses[a].t) % whole + whole) % whole : poses[b].t - poses[a].t;
    const A = six(poses[a]), B = six(poses[b]);
    return A.map((v, k) => (B[k] - v) / dt);
  };
  const A = six(poses[i]), B = six(poses[i + 1]), sa = slope(i), sb = slope(i + 1);
  return A.map((v, k) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * span * sa[k] + (3 * u2 - 2 * u3) * B[k] + (u3 - u2) * span * sb[k]);
}

/**
 * Checks a whole flight before it is sent, a quarter of a second at a time along the host's own curve. Returns what is
 * wrong, or '': the list itself; the camera under or too near the ground of the page's terrain; a curve that
 * leaves the path; and, along a route, a point looked at that is not at the one unbroken piece being flown.
 */
export function flightProblem(path, frame, poses, terrain) {
  const list = posesProblem(poses);
  if (list) return list;
  if (!terrain) return 'there is no terrain to check it against';
  const line = path.part?.points ?? null;
  for (let t = 0; t <= path.seconds; t += 0.25) {
    const [x, y, alt] = curveAt(poses, t, path.closed), at = path.at(wayAt(path, t / path.seconds)), want = aim(at, frame).position, g = terrain.elevationAt(x, y);
    if (isNum(g) && alt - g < FLIGHT.clearM) return `the camera would come within ${Math.round(alt - g)} m of the ground`;
    if (Math.hypot(x - want.xKm, y - want.yKm, (alt - want.altM) / 1000) > 0.1) return 'the camera would leave its path';
    if (line) {
      let near = Infinity;
      for (let i = 1; i < line.length && near > 0.05; i++) {
        const a = line[i - 1], b = line[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, k = l2 ? clamp(((at.focus.xKm - a.x) * dx + (at.focus.yKm - a.y) * dy) / l2, 0, 1) : 0;
        near = Math.min(near, Math.hypot(a.x + dx * k - at.focus.xKm, a.y + dy * k - at.focus.yKm));
      }
      if (near > FLIGHT.offLineKm) return 'the flight would leave the mapped line';
    }
  }
  return '';
}

// ---------- what a stop is called ----------

/** Why the host stopped, for the person at the page. peakName: the mountain flown. */
export function stopWords(reason, peakName) {
  switch (reason) {
    case 'user': return 'The camera was moved in the 3D host, so the flyover stopped here. Play goes on from this place.';
    case 'page': return 'The flyover was stopped from another page. Play goes on from this place.';
    case 'another view was chosen': return 'Another view was chosen, so the flyover stopped here. Play goes on from this place.';
    case 'its mountain is not open': return `The 3D host does not have ${peakName} open yet, so it did not fly. Press Play again once the mountain is there.`;
    case 'another mountain was chosen': return `Another mountain was opened in the 3D host, so the flyover of ${peakName} ended.`;
    default: return `The 3D host did not fly this${reason ? `: ${reason}` : ''}. Press Play to try again.`;
  }
}
export const HOST_WORDS = Object.freeze({
  silent: 'The 3D host is not answering. The flyover goes on here once it does.',
  gone: 'The 3D host has gone, so the flyover ended.',
  mixed: 'Another 3D host has joined that cannot fly a whole path by itself, so the flyover stopped here. Press Play to go on.',
  unsaid: 'A 3D host has joined that does not say which mountain it has open, so the flyover stopped here. Press Play to go on.',
  unchecked: 'The path did not pass its check, so nothing was sent to the 3D host.',
});

// ---------- one flight at a time ----------

/**
 * The page's side of a flight.
 *   send(payload) -> boolean; now(): ms; holds(on): a host has the camera, or no longer
 *   hosts(peakId): [{ source, level }], level 'ready' once it has said that this peak is open in it, 'no' until then, 'unsaid'
 *   where it never says. A host that is not ready is sent nothing it could refuse: its refusal would stop the others too. token: a few letters of this page's own, so that a page that is loaded
 *   again never uses the name of a flight the host still holds
 *   onChange(): state, t or words have changed
 * With two hosts both fly. The first to answer gives the time; a stop at either stops both.
 */
export function createHostFlight({ send, hosts = () => [], holds = () => {}, now = () => performance.now(), token = Math.random().toString(36).slice(2, 7).padEnd(5, '0'), onChange = () => {} }) {
  let n = 0, f = null; // f: { id, base, seconds, state, t, at, speed, lead, words, asked, askedAt, seekAt, heardAt, peakName }
  const HOLD_MS = 700; // a report already on its way when something was asked for does not undo it
  const tell = (words) => { if (f) f.words = words; };
  const ask = (action, extra = {}) => { f.asked = action; f.askedAt = now(); f.seekAt = extra.fromT !== undefined ? f.askedAt : null; send({ id: f.id, action, ...extra }); };
  const live = () => f !== null && (f.state === 'playing' || f.state === 'paused');
  const timeNow = () => {
    if (!f) return 0;
    const t = f.state === 'playing' ? f.t + Math.min(1, (now() - f.at) / 1000) * f.speed : f.t;
    return f.base.closed ? t % f.seconds : Math.min(f.seconds, t);
  };
  const atTheEnd = () => !f.base.closed && f.t >= f.seconds - 0.05;
  const set = (state, t) => { f.state = state; f.t = t; f.at = now(); holds(live()); };
  const there = () => hosts(f.base.peakId);
  /** A host that has not been sent this flight, and could fly it now. */
  const stranger = () => there().some((h) => !f.in.has(h.source) && h.level !== 'no');
  function launch(action, fromT) {
    n += 1;
    // Only 64 characters of an id count, and the letters at its end are the ones that tell two flights apart.
    const tail = `-${token}-${n}`;
    f.id = f.name.slice(0, FLIGHT.idLength - tail.length) + tail;
    // Where one host is ready, those that are not are left out until they are. Where none is, a refusal is the answer to give.
    const all = there(), some = all.some((h) => h.level !== 'no');
    f.in = new Set(all.filter((h) => !some || h.level !== 'no').map((h) => h.source));
    f.lead = null; f.words = ''; f.asked = action; f.askedAt = f.heardAt = now(); f.fresh = true;
    f.seekAt = fromT > 0 ? f.askedAt : null;
    holds(true);
    const ok = send({ id: f.id, peakId: f.base.peakId, action, closed: f.base.closed, speed: f.speed, fov: f.base.fov, ...(fromT > 0 ? { fromT } : {}), poses: f.base.poses });
    set(action === 'play' ? 'playing' : 'paused', fromT);
    if (ok === false) { set('stopped', fromT); tell(stopWords('', f.peakName)); }
    onChange();
  }
  return {
    /** A new flight, whole. name: 'follow-everest-south-col'; poses must have passed flightProblem. */
    start({ name, peakId, peakName, closed, poses, speed = 1, fov = FLIGHT.fovDeg, action = 'play', fromT = 0 }) {
      if (live()) send({ id: f.id, action: 'stop' });
      f = { name, peakName, base: { peakId, closed, poses, fov }, seconds: poses.at(-1).t, speed };
      launch(action, fromT);
    },
    play() {
      if (!f || f.state === 'playing') return;
      if ((f.fresh && f.state === 'stopped') || stranger()) { launch('play', f.state === 'ended' || atTheEnd() ? 0 : f.t); return; } // it never flew: refused, so it is sent anew under a new name
      // Put at the very end by hand it is only paused there, and would end again at once: the beginning is asked for.
      const atEnd = f.state !== 'ended' && atTheEnd(), again = atEnd || f.state === 'ended';
      ask('play', { speed: f.speed, ...(atEnd ? { fromT: 0 } : {}) });
      f.words = '';
      set('playing', again ? 0 : f.t); f.heardAt = now();
      onChange();
    },
    pause() { if (f?.state !== 'playing') return; const t = timeNow(); ask('pause'); set('paused', t); onChange(); },
    /** Goes to a time and waits there. */
    seek(t) {
      if (!f) return;
      const to = clamp(t, 0, f.seconds);
      if ((f.fresh && f.state === 'stopped') || stranger()) { launch('pause', to); return; }
      ask('pause', { fromT: round(to, 2) });
      f.words = ''; f.heardAt = now();
      set('paused', to); onChange();
    },
    speed(v) { if (!f) return; const t = timeNow(); f.speed = v; if (live()) { set(f.state, t); send({ id: f.id, action: f.state === 'playing' ? 'play' : 'pause', speed: v }); } },
    /** Ends it for good. Whoever leaves the view calls this. */
    stop() { if (live()) send({ id: f.id, action: 'stop' }); f = null; holds(false); },
    /** A flightAt from a host. */
    receive(p, source) {
      if (!f || p.id !== f.id || !f.in.has(source)) return; // of a flight that is over, or from a host that has not been sent it
      const at = now(), first = f.lead === null || f.lead === source;
      if (p.state === 'stopped') {
        if (f.state === 'stopped' || (p.reason === 'page' && f.asked === 'stop')) return;
        const t = first ? Math.min(p.t, f.seconds) : timeNow();
        set('stopped', t); tell(stopWords(p.reason ?? '', f.peakName));
        // The other host, where there are two, is not left flying alone.
        if (there().length > 1) { f.asked = 'stop'; send({ id: f.id, action: 'stop' }); }
        onChange();
        return;
      }
      if (!first || f.state === 'stopped') return;
      f.lead = source; f.fresh = false; f.heardAt = at;
      const held = at - f.askedAt < HOLD_MS;
      if (f.words === HOST_WORDS.silent) f.words = '';
      if (p.state === 'ended') { set('ended', f.seconds); onChange(); return; }
      if (held && ((p.state === 'playing') !== (f.asked === 'play'))) return;
      const t = held && f.seekAt === f.askedAt && Math.abs(p.t - f.t) > 1 ? f.t : p.t;
      set(p.state, Math.min(t, f.seconds));
      onChange();
    },
    /**
     * A host has said hello: it has started, perhaps anew, and knows of no flight. again: it only answered ours.
     * It is left out until it says that this peak is open in it (level); one that never says so cannot be waited for,
     * and is not tried in mid-flight: the flight stops, and the next press sends it to all.
     */
    joined(source, { again = false } = {}) {
      if (!f || (again && f.in.has(source))) return;
      f.in.delete(source);
      if (f.lead === source) f.lead = null;
      if (live() && there().find((h) => h.source === source)?.level === 'unsaid') this.end(HOST_WORDS.unsaid);
    },
    /** A host has said where it stands. Once it is ready a flight that is on goes out anew to all, from where it is. */
    level(source) {
      if (!live() || f.in.has(source) || there().find((h) => h.source === source)?.level !== 'ready') return;
      const t = timeNow(), action = f.state === 'playing' ? 'play' : 'pause';
      send({ id: f.id, action: 'stop' });
      launch(action, round(t, 2));
    },
    /** A host has gone, and with it perhaps the one that gave the time. */
    left(sources) { if (f?.lead && !sources.includes(f.lead)) f.lead = null; },
    /** The flight is over for a reason of the page's own knowing: words is one of HOST_WORDS. tellHost: false when no host is there to hear it. */
    end(words, { tellHost = true } = {}) { if (!f || !live()) return; const t = timeNow(); if (tellHost) send({ id: f.id, action: 'stop' }); f.asked = 'stop'; set('stopped', t); f.fresh = true; tell(words); onChange(); },
    /** Called every frame or so: notices a host that says nothing. */
    watch() { if (f?.state === 'playing' && now() - f.heardAt > FLIGHT.answerMs && f.words !== HOST_WORDS.silent) { tell(HOST_WORDS.silent); onChange(); } return f?.words === HOST_WORDS.silent; },
    get active() { return f !== null; },
    get state() { return f?.state ?? 'idle'; },
    /** At the end of its path, flown there or put there. */
    get live() { return live(); },
    get ended() { return f !== null && (f.state === 'ended' || (f.state === 'paused' && atTheEnd())); },
    get words() { return f?.words ?? ''; },
    get id() { return f?.id ?? null; },
    get seconds() { return f?.seconds ?? 0; },
    get time() { return timeNow(); },
  };
}
