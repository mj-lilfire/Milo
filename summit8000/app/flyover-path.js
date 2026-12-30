// The camera's path for the two flyovers of the 3D view: a circle round the peak, and a flight
// along the mapped route line. Pure geometry in the local frame of core/terrain.js (x east and
// y north in km, altitude in metres): no DOM and no three.js, so the same path serves the
// browser's view, a 3D host and the tests.
//
// What is a fact here and what is a choice: the point the camera follows moves along the mapped
// line as stored, one unbroken piece at a time. A piece ends where the line ends or breaks and
// nothing carries the flight on across a gap. Where the camera stands is a framing choice.

const DEG = Math.PI / 180;
const isNum = Number.isFinite;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (t) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };

export const FLY = Object.freeze({
  circleSeconds: 60, // one turn at 1x: 6 degrees a second
  circleRadiusKm: 6.6, circlePitchDeg: 6, // height of the camera over the summit, as an angle
  secondsPerKm: 4.6, minSeconds: 30, maxSeconds: 75, // the flight along a line at 1x
  followDistKm: 3.5, followPitchDeg: 17,
  clearanceM: 150, // the camera is never nearer the ground than this, nor the ground within nearKm of it
  nearKm: 0.12,
  easeSeconds: 2.6, // speeding up at the start and slowing down at the end
  passKm: 0.5, // a camp further than this from the line is not named as passed
  sayOffKm: 0.15, // beyond this its distance from the line is said
});

// ---------- small numeric helpers ----------

// Weighted running mean with a bell-shaped window of standard deviation sigma samples. At the
// ends the window is cut off, so nothing beyond the data is made up. wrap: a closed ring.
function blur(values, sigma, wrap = false) {
  const n = values.length, r = Math.max(1, Math.ceil(sigma * 2.5));
  const w = Array.from({ length: r + 1 }, (_, k) => Math.exp(-(k * k) / (2 * sigma * sigma)));
  return values.map((_, i) => {
    let a = 0, b = 0;
    for (let k = -r; k <= r; k++) {
      let j = i + k;
      if (wrap) j = ((j % n) + n) % n; else if (j < 0 || j >= n) continue;
      const q = w[Math.abs(k)];
      a += values[j] * q; b += q;
    }
    return a / b;
  });
}

// The lowest smooth curve this simple recipe gives that is nowhere under the values: the largest
// value near each sample, then an average that reaches no further than "near" did.
function hull(values, reach, wrap = false) {
  const n = values.length, at = (i) => (wrap ? ((i % n) + n) % n : clamp(i, 0, n - 1));
  const box = (src, r, fn) => src.map((_, i) => { const w = []; for (let k = -r; k <= r; k++) w.push(src[at(i + k)]); return fn(w); });
  const half = Math.max(1, Math.floor(reach / 2)), mean = (w) => w.reduce((a, b) => a + b, 0) / w.length;
  return box(box(box(values, half * 2, (w) => Math.max(...w)), half, mean), half, mean);
}

// A smooth curve through evenly spaced samples (Catmull-Rom), at x in samples.
function curve(values, x, wrap = false) {
  const n = values.length, at = (i) => values[wrap ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  const i = Math.floor(x), t = x - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

// Highest ground at a point and close round it; NaN outside the model.
function groundNear(terrain, x, y, r = FLY.nearKm) {
  if (!terrain) return NaN;
  let top = NaN;
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r], [r * 0.7, r * 0.7], [-r * 0.7, r * 0.7], [r * 0.7, -r * 0.7], [-r * 0.7, -r * 0.7]]) {
    const g = terrain.elevationAt(x + dx, y + dy);
    if (isNum(g) && !(g <= top)) top = g;
  }
  return top;
}

/** Lowest height of the straight line from the eye to a point above the ground, in metres. The last stretch is left out. */
export function sightClearanceM(terrain, eye, p, steps = 26, upTo = 0.93) {
  let low = Infinity;
  for (let k = 1; k <= steps; k++) {
    const t = (k / steps) * upTo;
    const g = terrain.elevationAt(eye.x + (p.x - eye.x) * t, eye.y + (p.y - eye.y) * t);
    if (isNum(g)) low = Math.min(low, eye.altM + (p.altM - eye.altM) * t - g);
  }
  return low;
}

const pose = (eye, focus, lift, extra = {}) => ({
  eye: { xKm: eye.x, yKm: eye.y, altM: eye.altM }, focus: { xKm: focus.x, yKm: focus.y, altM: focus.altM }, lift, ...extra,
});

// ---------- the pieces of the mapped line ----------

const shortName = (name) => String(name ?? '').replace(/\s*\(.*\)\s*$/, '');
const metres = (km) => (km >= 2 ? `${km.toFixed(1)} km` : `${(Math.round(km * 100) * 10).toLocaleString('en-GB')} m`);

/** How a placed waypoint's position stands, in the three words the app uses. */
export const STATUS_WORDS = Object.freeze({ sourced: 'position sourced', derived: 'position derived, an estimate', unverified: 'position has no source' });

/**
 * The parts Follow can fly, lowest first: one per unbroken piece of the mapped line, each with
 * the placed waypoints it passes and what is said where it starts and stops. [] when the route has no mapped line.
 *   points: the stored vertices; cum: km along them; lengthKm
 *   passes: [{ id, name, kind, mark, status, altMinM, altMaxM, sKm, offKm }]
 *   made: [{ fromKm, toKm, kind, flying }]: how each stretch was drawn
 *   startText, endText: in words, for the screen and the video
 */
export function followParts(placement) {
  const m = placement?.mapped;
  if (!m) return [];
  const top = placement.waypoints.at(-1);
  return m.pieces.map((pc, index) => {
    const points = m.points.slice(pc.from, pc.to + 1).map((p) => ({ x: p.x, y: p.y }));
    const cum = [0];
    for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
    const lengthKm = cum.at(-1);
    const nearest = (w) => {
      let best = null;
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? clamp(((w.x - a.x) * dx + (w.y - a.y) * dy) / l2, 0, 1) : 0;
        const d = Math.hypot(a.x + dx * t - w.x, a.y + dy * t - w.y);
        if (!best || d < best.offKm) best = { offKm: d, sKm: cum[i] + Math.sqrt(l2) * t };
      }
      return best;
    };
    const near = placement.placed.map((w) => ({ w, ...nearest(w) }));
    const passes = near.filter(({ w, offKm, sKm }) => {
      // Nearest to the very end of the line means the line stops before it: it is not passed. Nor is the
      // end of a line said to be at a place whose position nobody could source.
      const atEnd = sKm < 1e-6 || sKm > lengthKm - 1e-6;
      if (atEnd && w.mark === 'unverified') return false;
      return offKm <= (atEnd ? FLY.sayOffKm : FLY.passKm);
    }).map(({ w, offKm, sKm }) => ({
      id: w.id, name: shortName(w.name), kind: w.kind, mark: w.mark, status: STATUS_WORDS[w.mark] ?? STATUS_WORDS.unverified,
      altMinM: w.altMinM, altMaxM: w.altMaxM, sKm, offKm,
    })).sort((a, b) => a.sKm - b.sKm);

    // Where this piece starts and stops, against the nearest placed waypoint that has a source.
    const tip = (p, s) => {
      let best = null;
      for (const q of near) { if (q.w.mark === 'unverified') continue; const d = Math.hypot(q.w.x - p.x, q.w.y - p.y); if (!best || d < best.d) best = { d, w: q.w, s: q.sKm, off: q.offKm }; }
      if (!best) return { at: 'away from any placed camp', name: null };
      const name = best.w === top ? 'the summit' : shortName(best.w.name);
      if (best.d < 0.05) return { at: `at ${name}`, name };
      const passed = best.off <= FLY.passKm && s === lengthKm && best.s < lengthKm - 0.05;
      return { at: s === 0 ? `${metres(best.d)} from ${name}` : passed ? `${metres(best.d)} beyond ${name}` : `${metres(best.d)} short of ${name}`, name };
    };
    const last = index === m.pieces.length - 1;
    const lo = tip(points[0], 0), hi = tip(points.at(-1), lengthKm);
    const summit = top?.placed && Math.hypot(points.at(-1).x - top.x, points.at(-1).y - top.y) <= FLY.sayOffKm;
    const startText = index === 0 ? `The mapped line starts ${lo.at}.` : `The next piece of the mapped line starts ${lo.at}.`;
    const next = last ? null : m.points[m.pieces[index + 1].from];
    const endText = summit ? 'The mapped line ends at the summit.'
      : last ? `The mapped line ends ${hi.at}. Nothing is mapped above that.`
      : `The mapped line breaks here, ${hi.at}. The next piece starts ${metres(Math.hypot(next.x - points.at(-1).x, next.y - points.at(-1).y))} away, and nothing is drawn or flown between them.`;
    // Between two camps where the ends of the gap are at different ones; else near the one both are at.
    const over = next ? tip(next, 0).name : null, apart = next ? metres(Math.hypot(next.x - points.at(-1).x, next.y - points.at(-1).y)) : null;
    const gap = !next ? null : hi.name && over && hi.name !== over ? `Route line has a gap: nothing is mapped between ${hi.name} and ${over}.`
      : `Route line has a gap${hi.name ? ` near ${hi.name}` : ''}: two mapped pieces, ${apart} apart, are not joined.`;
    // How each stretch of this piece was drawn, in km along it.
    const made = (m.made?.stretches ?? []).filter((q) => q.to > pc.from && q.from < pc.to)
      .map((q) => ({ fromKm: cum[Math.max(q.from, pc.from) - pc.from], toKm: cum[Math.min(q.to, pc.to) - pc.from], kind: q.kind, flying: q.flying }));
    return { made, index, count: m.pieces.length, startAt: lo.at, endAt: hi.at, gap, points, cum, lengthKm, passes, startText, endText, reachesSummit: Boolean(summit), last };
  });
}

/**
 * What a picture with the route has to say about its line, from the data: short notes on how far the mapped
 * line goes, where it has a gap, or that there is none. [] where it covers the whole route.
 * dashed: a line that is not the mapped one is drawn too.
 */
export function routeNotes(placement, { dashed = false } = {}) {
  const parts = followParts(placement), out = [];
  if (!parts.length) out.push('No mapped route. Camps only.');
  else {
    const first = placement.waypoints[0], start = parts[0], end = parts.at(-1);
    // Said only of a base camp that is on the terrain and that the line does not pass further on.
    if (first?.placed && !start.passes.some((p) => p.id === first.id && p.offKm <= FLY.sayOffKm)) out.push(`Route line starts ${start.startAt}.`);
    for (const p of parts) if (p.gap) out.push(p.gap);
    if (!end.reachesSummit) out.push(`${end.endAt.startsWith('at ') ? `Mapped route to ${end.endAt.slice(3)} only.` : `Mapped route ends ${end.endAt}.`} Upper route not shown.`);
  }
  if (placement?.dispute) out.push(placement.dispute);
  if (dashed) out.push('Dashed: approximate, not mapped.');
  return out;
}

/** What is said of how the line was drawn at s km along it: { kind, flying }, or null. */
export const madeAt = (path, sKm) => (path?.made ?? []).find((q) => sKm <= q.toKm) ?? path?.made?.at(-1) ?? null;

/** Point on a part's line at s km along it, straight between stored vertices, as it is drawn. */
export function pointAlong(part, sKm) {
  const s = clamp(sKm, 0, part.lengthKm);
  let lo = 0, hi = part.cum.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (part.cum[mid] <= s) lo = mid; else hi = mid; }
  const a = part.points[lo], b = part.points[hi], d = part.cum[hi] - part.cum[lo], t = d > 0 ? (s - part.cum[lo]) / d : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

// ---------- follow the route ----------

const AZ_STEP = 15, N_AZ = 360 / AZ_STEP;
const PITCHES = [11, 17, 24, 33, 45, 60];

/**
 * The flight along one part. closer: < 1 brings the camera nearer (a wide lens). Returns
 * { kind, seconds, lengthKm, at(u), stops, passes, startText, endText } with u from 0 to 1 along the line.
 */
export function followPath(part, terrain, { closer = 1 } = {}) {
  const L = part.lengthKm;
  const n = clamp(Math.ceil(L / 0.1) + 1, 24, 220), ds = L / (n - 1);
  const ground = (x, y) => { const g = terrain ? terrain.elevationAt(x, y) : NaN; return isNum(g) ? g : 0; };
  const line = Array.from({ length: n }, (_, i) => { const p = pointAlong(part, i * ds); return { ...p, altM: ground(p.x, p.y) }; });
  // What the camera looks at: the line with its small turns evened out, so the picture does not shake.
  const even = (key, km) => blur(line.map((p) => p[key]), Math.max(0.8, km / ds));
  const fx = even('x', 0.22), fy = even('y', 0.22), fz = even('altM', 0.3);
  const wx = even('x', 0.55), wy = even('y', 0.55);
  const ahead = Math.max(1, Math.round(0.7 / ds));
  const heading = wx.map((_, i) => {
    const a = Math.max(0, Math.min(n - 1 - ahead, i - Math.round(ahead / 2))), b = Math.min(n - 1, a + 2 * ahead);
    return Math.atan2(wx[b] - wx[a], wy[b] - wy[a]);
  });
  // Further back at both ends: an opening and a closing view.
  const dist = Array.from({ length: n }, (_, i) => closer * FLY.followDistKm * (1 + 0.55 * (1 - smooth(i * ds / Math.min(1.8, L * 0.3))) + 0.5 * (1 - smooth((L - i * ds) / Math.min(1.8, L * 0.3)))));
  const eyeAt = (i, az, pitch) => ({
    x: fx[i] + Math.sin(az) * Math.cos(pitch) * dist[i], y: fy[i] + Math.cos(az) * Math.cos(pitch) * dist[i], altM: fz[i] + Math.sin(pitch) * dist[i] * 1000,
  });

  // From which side: at every step each bearing and height is weighed (behind the direction of
  // travel, low, clear of the ground, nothing in the way), and the smoothest cheap run of them is taken.
  const K = N_AZ * PITCHES.length;
  const node = (i, a, p) => {
    const az = a * AZ_STEP * DEG, pitch = PITCHES[p] * DEG;
    let c = 1.7 * (1 - Math.cos(az - heading[i] - Math.PI)) + Math.max(0, PITCHES[p] - FLY.followPitchDeg) / 16 + (PITCHES[p] < FLY.followPitchDeg ? 0.25 : 0);
    if (!terrain) return c;
    const eye = eyeAt(i, az, pitch), g = groundNear(terrain, eye.x, eye.y, 0.25);
    if (!isNum(g)) return c + 3;
    const low = eye.altM - g - FLY.clearanceM;
    if (low < 0) c += 1.5 + Math.min(6, -low / 120);
    // The point itself, and the line on ahead of it.
    for (const [j, w] of [[i, 9], [Math.min(n - 1, i + ahead), 1.2], [Math.max(0, i - Math.round(ahead / 2)), 0.6]]) {
      const cl = sightClearanceM(terrain, eye, { x: line[j].x, y: line[j].y, altM: line[j].altM + 40 }, 18);
      if (cl < 0) c += w; else if (cl < 60) c += w * 0.25;
    }
    return c;
  };
  let cost = new Float64Array(K);
  const from = [];
  for (let i = 0; i < n; i++) {
    const next = new Float64Array(K), back = new Int16Array(K);
    for (let a = 0; a < N_AZ; a++) for (let p = 0; p < PITCHES.length; p++) {
      let best = Infinity, who = 0;
      if (i === 0) best = 0;
      else for (let da = -1; da <= 1; da++) for (let dp = -1; dp <= 1; dp++) {
        const q = p + dp;
        if (q < 0 || q >= PITCHES.length) continue;
        const k = ((a + da + N_AZ) % N_AZ) * PITCHES.length + q, v = cost[k] + (Math.abs(da) * 2.2 + Math.abs(dp) * 1.6) * Math.min(1, 0.1 / ds);
        if (v < best) { best = v; who = k; }
      }
      const k = a * PITCHES.length + p;
      next[k] = best + node(i, a, p); back[k] = who;
    }
    cost = next; from.push(back);
  }
  let k = cost.indexOf(Math.min(...cost));
  const az = new Array(n), pitch = new Array(n);
  for (let i = n - 1; i >= 0; i--) { az[i] = Math.floor(k / PITCHES.length) * AZ_STEP; pitch[i] = PITCHES[k % PITCHES.length]; k = from[i][k]; }
  for (let i = 1; i < n; i++) while (Math.abs(az[i] - az[i - 1]) > 180) az[i] += az[i] < az[i - 1] ? 360 : -360;
  const sAz = blur(blur(az, 0.75 / ds), 0.4 / ds), sPitch = blur(blur(pitch, 0.7 / ds), 0.35 / ds);
  const eyes = sAz.map((a, i) => eyeAt(i, a * DEG, sPitch[i] * DEG));
  const track = finish(eyes, line.map((_, i) => ({ x: fx[i], y: fy[i], altM: fz[i] })), terrain, Math.max(2, Math.round(0.8 / ds)), false);

  const stops = [{ u: 0, text: part.startText }, ...part.passes.filter((p) => p.sKm > 0.05 && p.sKm < L - 0.05).map((p) => ({ u: p.sKm / L, passId: p.id, text: p.name })), { u: 1, text: part.endText }];
  return {
    kind: 'follow', closed: false, seconds: Math.round(clamp(L * FLY.secondsPerKm, FLY.minSeconds, FLY.maxSeconds)), lengthKm: L, part,
    made: part.made, passes: part.passes, startText: part.startText, endText: part.endText, stops, lift: -0.22, samples: n,
    at: (u) => ({ ...track(clamp(u, 0, 1) * (n - 1)), sKm: clamp(u, 0, 1) * L }),
  };
}

// Camera and focus samples made into a smooth function, with the camera lifted wherever it would come too near the ground.
function finish(eyes, focus, terrain, reach, wrap) {
  if (terrain) {
    const need = eyes.map((e, i) => {
      const g = groundNear(terrain, e.x, e.y);
      let up = isNum(g) ? Math.max(0, g + FLY.clearanceM * 1.15 - e.altM) : 0;
      // On a line, also high enough to see the point it follows over a ridge in between.
      if (!wrap) while (up < 1500 && sightClearanceM(terrain, { ...e, altM: e.altM + up }, { ...focus[i], altM: focus[i].altM + 40 }) < 30) up += 60;
      return up;
    });
    if (need.some((v) => v > 0)) { const up = hull(need, reach, wrap); eyes = eyes.map((e, i) => ({ ...e, altM: e.altM + up[i] })); }
  }
  const col = (list, key) => list.map((p) => p[key]);
  const c = { ex: col(eyes, 'x'), ey: col(eyes, 'y'), ez: col(eyes, 'altM'), fx: col(focus, 'x'), fy: col(focus, 'y'), fz: col(focus, 'altM') };
  return (x) => pose(
    { x: curve(c.ex, x, wrap), y: curve(c.ey, x, wrap), altM: curve(c.ez, x, wrap) },
    { x: curve(c.fx, x, wrap), y: curve(c.fy, x, wrap), altM: curve(c.fz, x, wrap) }, wrap ? 0.02 : -0.22);
}

// ---------- circle the peak ----------

const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const windWord = (deg) => WINDS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];

/** One turn round the summit, clockwise as seen from above, starting on the bearing the camera is now on. summit: { x, y, altM }. */
export function circlePath(summit, terrain, { fromDeg = 200, closer = 1 } = {}) {
  const n = 144, R = FLY.circleRadiusKm * closer;
  const g = terrain ? terrain.elevationAt(summit.x, summit.y) : NaN;
  const topM = isNum(g) ? Math.max(g, summit.altM - 200) : summit.altM;
  const focus = { x: summit.x, y: summit.y, altM: topM - 620 * Math.sqrt(closer) };
  const eyes = Array.from({ length: n }, (_, i) => {
    const az = (fromDeg + i * 360 / n) * DEG;
    const eye = { x: summit.x + Math.sin(az) * R, y: summit.y + Math.cos(az) * R, altM: topM + Math.tan(FLY.circlePitchDeg * DEG) * R * 1000 };
    // A neighbour between the camera and the top: go up until the upper part of the mountain is in sight.
    if (terrain) for (let k = 0; k < 14 && sightClearanceM(terrain, eye, { x: summit.x, y: summit.y, altM: topM - 250 }, 40, 0.9) < 60; k++) eye.altM += 150;
    return eye;
  });
  const need = hull(eyes.map((e) => e.altM), 16, true);
  const track = finish(eyes.map((e, i) => ({ ...e, altM: need[i] })), eyes.map(() => focus), terrain, 12, true);
  const steps = Array.from({ length: 8 }, (_, i) => ({ u: i / 8, text: `From the ${windWord(fromDeg + i * 45)}` }));
  return {
    kind: 'circle', closed: true, seconds: FLY.circleSeconds, lengthKm: 2 * Math.PI * R, part: null, passes: [],
    startText: 'One turn round the summit.', endText: 'One full turn, back where it started.', stops: steps, lift: 0.02, samples: n,
    at: (u) => ({ ...track(clamp(u, 0, 1) * n), sKm: 0, fromDeg: fromDeg + clamp(u, 0, 1) * 360 }),
  };
}

// ---------- time along a path ----------

/** Share of the way (0 to 1) after a share of the time: slow at both ends, even between them. */
export function easeAlong(t, seconds, easeS = FLY.easeSeconds) {
  const k = clamp(t, 0, 1), r = Math.min(0.45, easeS / seconds), v = 1 / (1 - r);
  if (k < r) return easeIn(k / r) * r * v;
  if (k > 1 - r) return 1 - easeIn((1 - k) / r) * r * v;
  return (k - r / 2) * v;
}
// Rises from rest to full speed with no kink: its slope goes smoothly from 0 to 1, and it covers half the way.
const easeIn = (x) => x * x * x - x * x * x * x / 2;

/** The time share at which a share of the way is reached (for the scrubber's stops). */
export function timeAlong(u, seconds, easeS = FLY.easeSeconds) {
  let lo = 0, hi = 1;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (easeAlong(mid, seconds, easeS) < u) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// ---------- aiming ----------

/**
 * The { position, target } that puts a path's focus in the middle of the clear part of the
 * picture, moved up or down by lift (share of the clear half-height, up positive). Only the
 * direction of view is turned; the camera stays on its path and the horizon stays level.
 */
export function aim({ eye, focus, lift = 0 }, { insets = null, aspect = 1.6, fovDeg = 38 } = {}) {
  const i = insets ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const h = i.left - i.right, half = 1 - i.top - i.bottom, v = i.bottom - i.top + lift * half;
  const tv = Math.tan(fovDeg * DEG / 2), th = tv * aspect;
  const dx = focus.xKm - eye.xKm, dy = focus.yKm - eye.yKm, dz = (focus.altM - eye.altM) / 1000;
  const flat = Math.hypot(dx, dy), d = Math.hypot(flat, dz);
  // Camera axis pitched so that the focus lands at height v, then turned so that it lands at h.
  // A point at height v and side h lies along f + r h th + u v tv; its angle over the axis is worked out on that.
  const y = v * tv, x = h * th, len = Math.hypot(1, x, y);
  const el = Math.asin(clamp(dz / d, -1, 1));
  // sin(el) len = sin(p) + y cos(p): solved for the pitch p of the axis.
  const R = Math.hypot(1, y), p = Math.asin(clamp(Math.sin(el) * len / R, -1, 1)) - Math.atan(y);
  const fwd = Math.cos(p) - y * Math.sin(p); // horizontal part along the axis
  const yaw = Math.atan2(dx, dy) - Math.atan2(x, fwd);
  return {
    position: { ...eye },
    target: { xKm: eye.xKm + Math.sin(yaw) * Math.cos(p) * d, yKm: eye.yKm + Math.cos(yaw) * Math.cos(p) * d, altM: eye.altM + Math.sin(p) * d * 1000 },
  };
}

/**
 * The way from where the camera is to a pose on the path, as a function of k from 0 to 1: eased,
 * and lifted over anything in between. from and to: { position, target }.
 */
export function approach(from, to, terrain) {
  const dir = (p) => {
    const d = [p.target.xKm - p.position.xKm, p.target.yKm - p.position.yKm, (p.target.altM - p.position.altM) / 1000];
    return { yaw: Math.atan2(d[0], d[1]), pitch: Math.atan2(d[2], Math.hypot(d[0], d[1])), d: Math.hypot(...d) };
  };
  const a = dir(from), b = dir(to);
  let turn = (b.yaw - a.yaw) % (2 * Math.PI);
  if (turn > Math.PI) turn -= 2 * Math.PI; else if (turn < -Math.PI) turn += 2 * Math.PI;
  const mix = (p, q, e) => p + (q - p) * e;
  const at = (e) => ({ xKm: mix(from.position.xKm, to.position.xKm, e), yKm: mix(from.position.yKm, to.position.yKm, e), altM: mix(from.position.altM, to.position.altM, e) });
  let rise = 0;
  if (terrain) for (let i = 1; i < 40; i++) {
    const e = i / 40, p = at(e), g = groundNear(terrain, p.xKm, p.yKm);
    // Under-the-ground stretches close to an end cannot be cured by a hump; the view's own floor holds there.
    if (isNum(g)) rise = Math.max(rise, Math.min(4000, (g + FLY.clearanceM - p.altM) / Math.max(0.15, 4 * e * (1 - e))));
  }
  return (k) => {
    const e = smooth(k) * 0.5 + smooth(smooth(k)) * 0.5, p = at(e);
    p.altM += rise * 4 * e * (1 - e);
    const yaw = a.yaw + turn * e, pitch = mix(a.pitch, b.pitch, e), d = mix(a.d, b.d, e);
    return { position: p, target: { xKm: p.xKm + Math.sin(yaw) * Math.cos(pitch) * d, yKm: p.yKm + Math.cos(yaw) * Math.cos(pitch) * d, altM: p.altM + Math.sin(pitch) * d * 1000 } };
  };
}

/** The waypoint being passed at s km along the line, or null: the nearest within reach km of it. */
export function passingAt(passes, sKm, reach = 0.4) {
  let best = null;
  for (const p of passes) { const d = Math.abs(p.sKm - sKm); if (d <= reach && (!best || d < best.d)) best = { p, d }; }
  return best?.p ?? null;
}
