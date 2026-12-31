// What a list of fixes says about movement: lying still, and going down faster than a person does on foot.
// Pure: no route, no terrain, no DOM. It states what the fixes show and never names a cause.
import { toMs } from './plan.js';

const MIN_MS = 60000, M_LON = 111320, M_LAT = 110950; // as core/tracking.js

// This project's own limits, none from a source. They were set by simulation (tests/movement.test.js).
export const MOVEMENT = Object.freeze({
  // Going down. What a person can do on foot or on a rope, in metres for a stretch of so many minutes.
  footMPerMin: 10, // 600 m an hour, kept up for as long as one likes, and
  burstMPerMin: 15, // 900 m an hour for a burst of up to six minutes, and again beyond ten, as a long stretch says less about any one moment
  burstMin: 6, burstAfterMin: 10,
  marginM: 60, // over that at least: a rope length
  marginSd: 4.9, // or this many times the scatter of a difference of two heights, whichever is more; more again for a short file
  denseMinutes: 3, // readings closer than this on both sides are smoothed over three
  joinMinutes: 6, // fixes this close together are also compared across the ones between
  maxGapMinutes: 180, // after a longer silence nothing is compared
  gapFromMinutes: 30, gapM: 200, gapMPerH: 250, // a silence this long with this much height lost is stated as a gap
  oddRun: 3, oddMinutes: 90, // so many readings in a row, within this time, can be odd ones that come back
  joinDropsMinutes: 12, // drops that follow each other within this are one
  afterMinutes: 240, // what came after a drop is judged over this long
  leftMapM: 50, leftHeightM: 60, leftSd: 5, // three fixes together this far from the place are elsewhere
  confirmMinutes: 20, // a low reading with nothing after it for this long is no longer waited for
  // Standing still.
  lookBackMinutes: 240, // the trend is judged over this long at most; the start is then looked for further back
  sameMinutes: 60, // hour by hour, by the middle of the fixes
  silenceMinutes: 30, // a longer time without fixes is told as such
  binMinutes: 2, // fixes closer together share their error, so they count as one
  minStillMinutes: 20,
  slowMPerH: 35, // the slowest climb that must never be called still
  usualMPerH: 100, // an ordinary slow climb: what has to be excluded before "little or no movement" is said
  movedSd: 5, // a trend this many times its own error is movement
  stillSd: 2.6, // "still" needs a trend under this, and
  slowSeenSd: 7, // a period in which the slowest climb would have shown by this much
  usualSeenSd: 5,
  radiusM: 20, radiusSd: 3.5, // fixes of one place lie this close together
  scatterMapM: 8, scatterHeightM: 12, // the scatter of a fix taken for granted until the fixes themselves show it
  scatterWeight: 6,
});

/** How it is judged, in words for the page and the guide. */
export const STILL_NOTE = '\u201cNo movement\u201d is said only over a time in which a climb of 35 m an hour would have shown through the scatter of the fixes. \u201cLittle or no movement\u201d means that so slow a climb cannot be excluded. The limits are this project\u2019s own.';
export const DROP_NOTE = 'A drop is a height lost faster than a person goes down on foot or on a rope: over 10 m a minute, plus 60 m or more where the heights scatter. The limits are this project\u2019s own. The cause is not known: skis or a paraglider go down as fast.';

const num = Number.isFinite;
const median = (a) => { const s = Float64Array.from(a).sort(), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : NaN; };
const iso = (ms) => new Date(ms).toISOString();

// ---------- the fixes as columns ----------

const times = new WeakMap(); // fix -> ms, or null when it cannot be used: a file is read once, however often it is drawn
function timeOf(f) {
  if (!f || typeof f !== 'object') return null;
  let ms = times.get(f);
  if (ms !== undefined) return ms;
  if (f.validGpsFix === false || f.time === null || f.time === undefined) ms = null;
  else if (num(f.ms)) return f.ms;
  else { try { ms = toMs(f.time); } catch { ms = null; } }
  times.set(f, ms);
  return ms;
}

/** Usable fixes up to now, oldest first: { t (minutes), x, y (metres), h }, NaN where the tracker gave nothing. */
function columns(fixes, now) {
  const end = now === undefined || now === null ? Infinity : toMs(now), list = [];
  let sorted = true, before = -Infinity;
  for (const f of fixes ?? []) {
    const ms = timeOf(f);
    if (ms === null || ms > end) continue;
    if (ms < before) sorted = false;
    before = ms;
    list.push(f);
  }
  if (!sorted) list.sort((a, b) => timeOf(a) - timeOf(b));
  const n = list.length, c = { n, ms: new Float64Array(n), t: new Float64Array(n), x: new Float64Array(n), y: new Float64Array(n), h: new Float64Array(n) };
  if (!n) return c;
  const ref = list.find((f) => num(f.lat) && num(f.lon)), lon = ref ? M_LON * Math.cos(ref.lat * Math.PI / 180) : 0;
  for (let i = 0; i < n; i++) {
    const f = list[i], xy = num(f.x) && num(f.y);
    c.ms[i] = timeOf(f);
    c.t[i] = (c.ms[i] - timeOf(list[0])) / MIN_MS;
    c.x[i] = xy ? f.x * 1000 : num(f.lat) && num(f.lon) ? (f.lon - ref.lon) * lon : NaN;
    c.y[i] = xy ? f.y * 1000 : num(f.lat) && num(f.lon) ? (f.lat - ref.lat) * M_LAT : NaN;
    c.h[i] = num(f.elevM) ? f.elevM : NaN;
  }
  return c;
}

/**
 * The scatter of one reading, from how far each lies off the line between its neighbours: steady movement does not
 * count as scatter, and a few wild readings do not either. cols: columns that share one error. usual: what is taken
 * for granted, which counts as MOVEMENT.scatterWeight readings. skip(i): the step to reading i is not to be counted.
 */
function scatter(t, cols, usual, from = 0, to = t.length, skip = null) {
  const off = [];
  for (const v of cols) {
    let a = -1, b = -1;
    for (let i = from; i < to; i++) {
      if (!num(v[i])) continue;
      if (a >= 0 && t[i] > t[a] && t[i] - t[a] <= 90 && !(skip && (skip(i) || skip(b)))) {
        const w = (t[b] - t[a]) / (t[i] - t[a]);
        off.push(Math.abs(v[b] - v[a] - w * (v[i] - v[a])) / Math.sqrt(1 + w * w + (1 - w) * (1 - w)));
      }
      a = b; b = i;
    }
  }
  const n = off.length / 1.5, sd = off.length ? 1.4826 * median(off) : 0, k = MOVEMENT.scatterWeight;
  return Math.sqrt((k * usual * usual + n * sd * sd) / (k + n));
}

// ---------- still or moving ----------

/**
 * What the time up to the last fix shows: { answer: 'still' | 'unsure' | 'moving' | 'unknown', sinceMs, minutes,
 * gapMinutes, atLeast } (the last two: see startOf).
 * 'still': no trend in place or height, over a time in which the slowest climb (35 m an hour) would have shown.
 * 'unsure': little or no movement. An ordinary climb would have shown, a very slow one might not. It is not 'moving'.
 * 'unknown': too few fixes, or too short a time, to say any of these.
 * A trend over the whole time decides, never a single step.
 */
function movementOf(c) {
  const L = MOVEMENT, none = (answer) => ({ answer, sinceMs: null, minutes: null, gapMinutes: 0, atLeast: false });
  if (c.n < 2) return none('unknown');
  const end = c.t[c.n - 1];
  let i0 = c.n - 1;
  while (i0 > 0 && end - c.t[i0 - 1] <= L.lookBackMinutes) i0--;
  // Bins, newest first; each is the middle of its fixes.
  const t = [], ms = [], x = [], y = [], h = [], first = [];
  for (let i = c.n - 1; i >= i0;) {
    let j = i;
    while (j > i0 && c.t[i] - c.t[j - 1] < L.binMinutes) j--;
    const mid = (v) => { if (j === i) return v[i]; const a = []; for (let k = j; k <= i; k++) if (num(v[k])) a.push(v[k]); return median(a); };
    t.push(mid(c.t)); ms.push(c.ms[j]); first.push(j); x.push(mid(c.x)); y.push(mid(c.y)); h.push(mid(c.h));
    i = j - 1;
  }
  const n = t.length;
  if (n < 2) return none('unknown');
  // Scatter from the latest part, reaching further back only where that holds few fixes.
  let near = 0;
  while (near < n && (end - t[near] <= 90 || near < 18)) near++;
  const T = t.map((v) => -v), sMap = Math.min(60, scatter(T, [x, y], L.scatterMapM, 0, near)), sH = Math.min(80, scatter(T, [h], L.scatterHeightM, 0, near));
  // A single wild reading is left out: one that lies off both the readings beside it, which agree with each other.
  const wild = (v, s, k) => {
    const near2 = [k - 2, k - 1, k + 1, k + 2].filter((q) => q >= 0 && q < n && num(v[q]));
    if (near2.length < 2 || !num(v[k])) return false;
    const m = median(near2.map((q) => v[q])), gap = Math.max(...near2.map((q) => Math.abs(t[q] - t[k])));
    return Math.abs(v[k] - m) > 5 * s + L.footMPerMin * Math.min(gap, 20) / 2;
  };
  const use = t.map((_, k) => (num(x[k]) || num(h[k])) && !wild(x, sMap, k) && !wild(y, sMap, k) && !wild(h, sH, k));

  // Trend over [k .. end] for each k, from running sums. Each of x, y and h has its own, as readings can be missing.
  const axes = [[x, sMap], [y, sMap], [h, sH]].map(([v, s]) => ({ v, s, n: 0, t: 0, tt: 0, p: 0, tp: 0 }));
  const centre = (a) => a.p / a.n;
  let best = -1, away = 0;
  const seenAt = [];
  for (let k = 0; k < n; k++) {
    if (!use[k]) continue;
    // Is this fix at the place of the later ones? One or two of them are too few to tell where that is.
    const limit = (s, m) => Math.max(L.radiusM, L.radiusSd * s * Math.sqrt(1 + 1 / Math.max(1, m)));
    const [ax, ay, ah] = axes;
    const far = (ax.n > 2 && num(x[k]) && Math.hypot(x[k] - centre(ax), y[k] - centre(ay)) > limit(sMap, ax.n)) || (ah.n > 2 && num(h[k]) && Math.abs(h[k] - centre(ah)) > limit(sH, ah.n));
    if (far) { if (++away >= 2) break; continue; }
    away = 0;
    let z2 = 0, map = 0, up = 0;
    for (const a of axes) {
      const v = a.v[k];
      if (num(v)) { a.n++; a.t += t[k]; a.tt += t[k] * t[k]; a.p += v; a.tp += t[k] * v; }
      if (a.n < 2) continue;
      const sxx = a.tt - a.t * a.t / a.n;
      if (!(sxx > 0)) continue;
      const slope = (a.tp - a.t * a.p / a.n) / sxx;
      z2 += slope * slope * sxx / (a.s * a.s);
      if (a === ah) up = sxx / (a.s * a.s) / 3600; else map += sxx / (a.s * a.s) / 7200;
    }
    const z = Math.sqrt(z2);
    // By how much a climb would have shown: an ordinary one goes as far on the map as up, the slowest is taken on steep ground, half as far.
    seenAt[k] = { z, slow: L.slowMPerH * Math.sqrt(up + map / 4), usual: L.usualMPerH * Math.sqrt(up + map) };
    if (z <= L.movedSd) best = k;
    else if (z > 2 * L.movedSd) break;
  }
  // No movement as far back as was looked: the start lies further back.
  let oldest = n - 1;
  while (oldest > 0 && !use[oldest]) oldest--;
  const further = best >= 0 && best >= oldest - 1 && i0 > 0, reached = best;
  // The last steps before the stop can lie near enough to pass. The oldest fixes go while they stand off the later ones.
  const middle = (v, to) => { const a = []; for (let k = 0; k < to; k++) if (use[k] && num(v[k])) a.push(v[k]); return median(a); };
  for (let k = best; k > 1; k--) {
    const off = !use[k] || !seenAt[k] || Math.hypot(x[k] - middle(x, k), y[k] - middle(y, k)) > 2.2 * sMap || Math.abs(h[k] - middle(h, k)) > 2.2 * sH;
    if (!off && seenAt[k].z <= L.movedSd) { best = k; break; }
    if (end - t[k - 1] < 0.75 * (end - t[best])) break;
  }
  const minutes = best < 0 ? 0 : end - t[best];
  const span = end - t[n - 1];
  if (minutes < L.minStillMinutes) return none(span >= L.minStillMinutes ? 'moving' : 'unknown');
  if (goesOn(axes, t, use, best)) return none('moving');
  const out = (answer) => {
    // The scatter of all of it, not of the latest part alone.
    const m = reached + 1, place = { x: middle(x, m), y: middle(y, m), h: middle(h, m), n: m, sMap: Math.max(sMap, scatter(T, [x, y], L.scatterMapM, 0, m)), sH: Math.max(sH, scatter(T, [h], L.scatterHeightM, 0, m)) };
    return { answer, ...startOf(c, further ? first[reached] : first[best], further, place) };
  };
  const { z: bestZ, slow, usual } = seenAt[best];
  if (bestZ <= L.stillSd && slow >= L.slowSeenSd) return out('still');
  if (usual >= L.usualSeenSd) return out('unsure');
  return none('unknown');
}

/**
 * Where a stillness began: { sinceMs, minutes, gapMinutes, atLeast }. from: the first fix already known to belong to it.
 * It goes back as long as the fixes are at the same place and height, hour by hour, and across silences when both
 * sides are. gapMinutes: how much of the time had no fixes, in silences longer than silenceMinutes: what happened then
 * is not known. atLeast: the start was not seen, because the fixes begin there or a silence comes before it.
 */
function startOf(c, from, whole, place) {
  const L = MOVEMENT, { t, x, y, h } = c, near = (k, map, up) => !(num(x[k]) && Math.hypot(x[k] - place.x, y[k] - place.y) > map) && !(num(h[k]) && Math.abs(h[k] - place.h) > up);
  // The hour of fixes that ends at k, never across a silence: from which fix on, and how far its middle lies off the
  // place, as a share of what scatter explains.
  const hour = (k) => {
    let j = k;
    while (j > 0 && t[k] - t[j - 1] <= L.sameMinutes && t[j] - t[j - 1] <= L.silenceMinutes) j--;
    const step = Math.ceil((k - j + 1) / 12), m = Math.ceil((k - j + 1) / step); // a dozen fixes of an hour are enough
    const cut = (v) => { const a = []; for (let q = k; q >= j; q -= step) if (num(v[q])) a.push(v[q]); return median(a); };
    const of = 1.25 * L.radiusSd * Math.sqrt(1 / m + 1 / place.n), mx = cut(x), my = cut(y), mh = cut(h);
    return { j, off: Math.max(num(mx) ? Math.hypot(mx - place.x, my - place.y) / Math.max(L.radiusM, of * place.sMap) : 0, num(mh) ? Math.abs(mh - place.h) / Math.max(L.radiusM, of * place.sH) : 0) };
  };
  const ok = (k) => { if (k < 0) return false; const b = hour(k); return b.off <= 1; };
  let since = from, k = from - 1;
  // Where the trend was followed as far back as it is judged, one more hour at the place is enough to go on. Where it
  // was not, a slow climb could be mistaken for the place, and two hours have to agree.
  if (k >= 0 && (whole || (ok(k) && ok(hour(k).j - 1)))) {
    for (;;) {
      const b = hour(k);
      // An hour a little off the place is scatter when the hour before it is at the place again. Far off, it is not.
      if (b.off <= 1 || (b.off <= 1.7 && ok(b.j - 1))) { since = b.j; k = b.j - 1; if (k < 0) break; continue; }
      // It began in this hour: fix by fix, until two together are elsewhere. The last steps before it stand off a little.
      let away = 0;
      for (let q = k; q >= b.j; q--) { if (near(q, Math.max(L.radiusM, L.radiusSd * place.sMap), Math.max(L.radiusM, L.radiusSd * place.sH))) { since = q; away = 0; } else if (++away >= 2) break; }
      break;
    }
    while (since < from && !near(since, Math.max(15, 2.2 * place.sMap), Math.max(15, 2.2 * place.sH))) since++;
  }
  let gapMinutes = 0;
  for (let q = since + 1; q < c.n; q++) if (t[q] - t[q - 1] > L.silenceMinutes) gapMinutes += t[q] - t[q - 1];
  return { sinceMs: c.ms[since], minutes: t[c.n - 1] - t[since], gapMinutes, atLeast: since === 0 || t[since] - t[since - 1] > L.silenceMinutes };
}

/** Whether the movement before this period simply goes on in it: a slow steady climb looks flat over a short time. */
function goesOn(axes, t, use, best) {
  const line = (v, from, to) => {
    let n = 0, a = 0, b = 0, aa = 0, ab = 0;
    for (let k = from; k <= to; k++) if (use[k] && num(v[k])) { n++; a += t[k]; b += v[k]; aa += t[k] * t[k]; ab += t[k] * v[k]; }
    const sxx = aa - a * a / n;
    return n >= 3 && sxx > 0 ? { slope: (ab - a * b / n) / sxx, sxx } : null;
  };
  const span = t[0] - t[best];
  let last = best;
  while (last + 1 < t.length && t[best] - t[last + 1] <= Math.max(60, span)) last++;
  let shown = 0, closer = 0;
  for (const { v, s } of axes) {
    const now = line(v, 0, best), was = line(v, best, last);
    if (!now || !was) continue;
    shown += was.slope * was.slope * was.sxx / (s * s);
    closer += (now.slope * now.slope - (now.slope - was.slope) ** 2) * now.sxx / (s * s);
  }
  return shown > MOVEMENT.movedSd ** 2 && closer > 0;
}

const kept = new WeakMap(); // fixes -> the last answers, so that a redraw without news costs nothing
function once(kind, fixes, now, work) {
  if (!fixes || typeof fixes !== 'object') return work();
  const key = now === undefined || now === null ? null : toMs(now);
  let e = kept.get(fixes);
  if (!e || e.n !== fixes.length || e.last !== fixes[fixes.length - 1]) kept.set(fixes, e = { n: fixes.length, last: fixes[fixes.length - 1] });
  if (!e[kind] || e[kind].key !== key) e[kind] = { key, value: work() };
  return e[kind].value;
}

/** 'still' | 'unsure' | 'moving' | 'unknown' at the last fix up to now, with { since, minutes } or nulls, gapMinutes and atLeast. See movementOf. */
export function movement(fixes, { now } = {}) {
  return once('movement', fixes, now, () => {
    const r = movementOf(columns(fixes, now));
    return Object.freeze({ answer: r.answer, since: r.sinceMs === null ? null : iso(r.sinceMs), minutes: r.minutes, gapMinutes: r.gapMinutes, atLeast: r.atLeast });
  });
}

/**
 * { since, minutes, answer, gapMinutes, atLeast } while no movement shows, else null. since is the first fix of that time and minutes run
 * from it to the last fix: what came after the last fix is not known. answer is 'still' ("no movement since") or
 * 'unsure' ("little or no movement since": a very slow climb cannot be excluded). Null is not proof of movement.
 * gapMinutes: so much of it was without fixes, in long silences (0: none). atLeast: it began then or earlier, the start was not seen.
 */
export function noMovement(fixes, { now } = {}) {
  const r = movement(fixes, { now });
  return r.since === null ? null : { since: r.since, minutes: r.minutes, answer: r.answer, gapMinutes: r.gapMinutes, atLeast: r.atLeast };
}

// ---------- going down faster than on foot ----------

/** The most a person goes down on foot in so many minutes, in metres: 30 in 2, 90 in 6 and in 9, 100 in 10, 250 in 20, 400 in 30, 850 in 60. */
export const onFoot = (min) => Math.max(MOVEMENT.burstMPerMin * Math.min(min, MOVEMENT.burstMin),
  MOVEMENT.footMPerMin * Math.min(min, MOVEMENT.burstAfterMin) + MOVEMENT.burstMPerMin * Math.max(0, min - MOVEMENT.burstAfterMin));

/**
 * Where the height falls faster than a person goes down on foot or on a rope, oldest first. Each item has
 * { kind, fromTime, toTime, fromM, toM, dropM, minutes }, and by kind:
 *   'drop'         after: 'still' | 'moving' | 'unknown' (no fix after it, or less than
 *                  minStillMinutes of them at the same place), confirmed: whether a later
 *                  reading is as low. movedAt: when 'moving', the first fix that shows it, or null where a slow trend does.
 *                  parts: where drops followed each other within minutes, each of them; the rest is then the whole.
 *   'one-reading'  the last reading is that low and nothing has come after it yet. Not an alarm: the next reading, or
 *                  MOVEMENT.confirmMinutes without one, makes it a drop or an odd reading.
 *   'odd-reading'  readings: how many; the height was off by dropM (negative: too high) and came back faster than a person
 *                  can. Not an alarm. toTime and toM are those of the odd reading.
 *   'gap'          much lower after a long silence. A person may have walked it. Not an alarm.
 * No cause is known or named: skis, a paraglider and a helicopter go down as fast.
 */
export function fastDrops(fixes, { now } = {}) {
  return once('drops', fixes, now, () => dropsOf(columns(fixes, now), now === undefined || now === null ? null : toMs(now)));
}

function dropsOf(c, nowMs) {
  const L = MOVEMENT, at = [], out = [];
  for (let i = 0; i < c.n; i++) if (num(c.h[i])) at.push(i);
  if (at.length < 2) return out;
  const h = Float64Array.from(at, (i) => c.h[i]), t = Float64Array.from(at, (i) => c.t[i]), n = at.length;
  // In a short file one great step would pass for scatter and hide itself, so the two greatest are not measured by.
  const great = [];
  for (let i = 1; i < n; i++) { const over = Math.abs(h[i] - h[i - 1]) - onFoot(t[i] - t[i - 1]) - 2 * L.marginM; if (over > 0) great.push([over, i]); }
  const two = new Set(great.sort((a, b) => b[0] - a[0]).slice(0, 2).map((g) => g[1]));
  const sd = L.marginSd * (1 + 0.4 / Math.sqrt(n)) * Math.min(100, scatter(t, [h], L.scatterHeightM, 0, n, two.size ? (i) => two.has(i) : null));
  const margin = Math.max(L.marginM, Math.SQRT2 * sd), limit = (min) => onFoot(min) + margin;
  const steps = []; for (let i = 1; i < n; i++) steps.push(t[i] - t[i - 1]);
  const wait = Math.max(L.confirmMinutes, 2 * median(steps.slice(-20)));
  const item = (kind, i, j, more) => ({ kind, fromTime: iso(c.ms[at[i]]), toTime: iso(c.ms[at[j]]), fromM: h[i], toM: h[j], dropM: h[i] - h[j], minutes: t[j] - t[i], ...more });

  // Readings that leave the height and come back to it faster than anyone could.
  const good = [0];
  for (let j = 1; j < n; j++) {
    const i = good[good.length - 1], off = h[j] - h[i];
    if (Math.abs(off) > limit(t[j] - t[i])) {
      let back = -1;
      for (let k = j + 1; k < n && k <= j + L.oddRun && t[k] - t[j] <= L.oddMinutes; k++) {
        const ret = h[k] - h[k - 1];
        if (Math.sign(ret) === -Math.sign(off) && Math.abs(ret) > limit(t[k] - t[k - 1]) && Math.abs(h[k] - h[i]) <= limit(t[k] - t[i])) { back = k; break; }
      }
      if (back > 0) { out.push(item('odd-reading', i, j, { readings: back - j })); j = back - 1; continue; }
    }
    good.push(j);
  }

  // Drops between the readings that are left, also across the ones between when they are close together.
  // One scatter of three close readings is a third smaller, and a step stays a step.
  const g = good.length, level = Float64Array.from(good, (i) => h[i]), part = new Float64Array(g).fill(1);
  for (let q = 1; q < g - 1; q++) {
    const [a, b, e] = [good[q - 1], good[q], good[q + 1]];
    if (t[b] - t[a] <= L.denseMinutes && t[e] - t[b] <= L.denseMinutes) { level[q] = Math.max(Math.min(h[a], h[b]), Math.min(Math.max(h[a], h[b]), h[e])); part[q] = 0.67; }
  }
  const drops = [];
  for (let q = 1; q < good.length; q++) {
    const j = good[q];
    let best = null;
    for (let p = q - 1; p >= 0; p--) {
      const i = good[p], min = t[j] - t[i];
      if (p < q - 1 && min > L.joinMinutes) break;
      if (min > L.maxGapMinutes) break;
      const over = level[p] - level[q] - onFoot(min) - Math.max(L.marginM, sd * Math.hypot(part[p], part[q]));
      if (over > 0 && (!best || over > best.over)) best = { p, q, over };
    }
    const prev = drops[drops.length - 1];
    if (best) {
      // The same one, seen by the next reading too, is told once: at the lowest reading that is still too fast.
      if (prev && best.p < prev.q) { if (best.over > prev.over) Object.assign(prev, { q: best.q, p: Math.min(prev.p, best.p), over: best.over }); } else drops.push(best);
      continue;
    }
    const i = good[q - 1], min = t[j] - t[i], d = h[i] - h[j];
    if (min >= L.gapFromMinutes && min <= L.maxGapMinutes && d >= Math.max(L.gapM, margin) && d / min * 60 >= L.gapMPerH) out.push(item('gap', i, j));
  }
  const told = [];
  for (const { p, q } of drops) {
    const i = good[p], j = good[q], later = good.length - 1 - q;
    // A first reading after switching on is often poor: it needs two later ones that agree against it.
    const confirmed = later >= (p === 0 ? 2 : 1), waited = nowMs !== null && (nowMs - c.ms[at[good[good.length - 1]]]) / MIN_MS >= wait;
    if (!confirmed && !waited) { out.push(item('one-reading', i, j)); continue; }
    const prev = told[told.length - 1], one = { i, j, confirmed };
    if (prev && t[i] - t[prev.j] <= L.joinDropsMinutes) { prev.parts.push(one); prev.j = j; prev.confirmed &&= confirmed; } else told.push({ i, j, confirmed, parts: [one] });
  }
  for (const { i, j, confirmed, parts } of told) {
    const each = ({ i: a, j: b }) => { const { kind, ...rest } = item('drop', a, b); return rest; };
    out.push(item('drop', i, j, { ...afterwards(c, at[j]), confirmed, ...(parts.length > 1 ? { parts: parts.map(each) } : {}) }));
  }
  return out.sort((a, b) => (a.toTime < b.toTime ? -1 : a.toTime > b.toTime ? 1 : 0));
}

/**
 * What came after the fix the drop ended at: { after, movedAt }. The hours right after it decide. Where those show no
 * movement, 'still' holds only as long as the later fixes stay at that place: who leaves it days later has moved.
 */
function afterwards(c, from) {
  const L = MOVEMENT;
  if (from >= c.n - 1) return { after: 'unknown', movedAt: null };
  let to = from + 1;
  while (to < c.n && c.t[to] - c.t[from] <= L.afterMinutes) to++;
  const cut = (v) => v.subarray(from, to), part = { n: to - from, ms: cut(c.ms), t: cut(c.t), x: cut(c.x), y: cut(c.y), h: cut(c.h) };
  const T = part.t, sMap = Math.min(60, scatter(T, [part.x, part.y], L.scatterMapM)), sH = Math.min(80, scatter(T, [part.h], L.scatterHeightM));
  const r = movementOf(part), slow = r.answer === 'moving' || (r.sinceMs !== null && r.sinceMs - c.ms[from] > Math.max(10, 0.2 * (T[part.n - 1] - T[0])) * MIN_MS);
  const mid = (v, a, b) => { const q = []; for (let k = a; k < b; k++) if (num(v[k])) q.push(v[k]); return q.length ? median(q) : NaN; };
  // The place: the first hour after it, when that was quiet, and the one fix otherwise.
  let hour = from + 1;
  if (!slow) while (hour < to && c.t[hour] - c.t[from] <= 60) hour++;
  const px = mid(c.x, from, hour), py = mid(c.y, from, hour), ph = mid(c.h, from, hour), far = Math.max(L.leftMapM, L.leftSd * sMap), deep = Math.max(L.leftHeightM, L.leftSd * sH);
  for (let k = from + 1; k < c.n; k++) {
    if (!(Math.hypot(c.x[k] - px, c.y[k] - py) > 0.7 * far) && !(Math.abs(c.h[k] - ph) > 0.7 * deep)) continue; // a fix at the place starts nothing
    const b = Math.min(c.n, k + 3), a = Math.max(from + 1, b - 3);
    if (Math.hypot(mid(c.x, a, b) - px, mid(c.y, a, b) - py) > far || Math.abs(mid(c.h, a, b) - ph) > deep) return { after: 'moving', movedAt: iso(c.ms[a]) };
  }
  // Too short for "no movement": as for any stillness.
  return { after: slow ? 'moving' : c.t[c.n - 1] - c.t[from] < L.minStillMinutes ? 'unknown' : 'still', movedAt: null };
}
