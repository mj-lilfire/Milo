// Opening camera for a route, computed from the route line and (when there is one) the terrain.
// Pure geometry in the local frame of core/terrain.js: x east and y north in kilometres,
// altitude in metres. No DOM and no three.js, so the same pose serves the browser 3D view,
// the embedded pages (which only tell the host where to look) and the tests.
//
// The pose is a framing choice, not data: every waypoint is inside the picture, and among the
// directions tried the one that leaves most of the route line unhidden by terrain wins.

const DEG = Math.PI / 180;
const isNum = Number.isFinite;

export const OPENING = Object.freeze({
  fovDeg: 38, // vertical field of view of the 3D view's orbit camera
  fill: 0.72, // share of the half-frame the route may occupy when the caller names no clear rectangle
  clearFill: 0.9, // share of a named clear rectangle (insets) the route may occupy
  minClearShare: 0.25, // a clear rectangle narrower or lower than this share of the picture is not used
  minDistKm: 3,
  azimuthStepDeg: 15,
  pitchesDeg: [12, 20, 30, 42, 58], // camera height above the target, as an angle
  clearanceM: 250, // the camera is kept this far above the ground under it
  samplesPerLeg: 4,
  raySteps: 48,
});

/** Route points with a height: the terrain's where it has one, otherwise the listed altitude. */
export function routePoints(poly, terrain = null, samplesPerLeg = OPENING.samplesPerLeg) {
  const ground = (x, y, listed) => {
    const g = terrain ? terrain.elevationAt(x, y) : NaN;
    return isNum(g) ? g : listed;
  };
  const pts = [];
  (poly ?? []).forEach((p, i) => {
    if (!p || !isNum(p.x) || !isNum(p.y)) return;
    pts.push({ x: p.x, y: p.y, altM: ground(p.x, p.y, p.altM), waypoint: true, id: p.id ?? null });
    const q = poly[i + 1];
    if (!q || !isNum(q.x) || !isNum(q.y)) return;
    for (let k = 1; k < samplesPerLeg; k++) {
      const t = k / samplesPerLeg;
      const x = p.x + (q.x - p.x) * t, y = p.y + (q.y - p.y) * t;
      pts.push({ x, y, altM: ground(x, y, p.altM + (q.altM - p.altM) * t), waypoint: false, id: null });
    }
  });
  return pts.filter((p) => isNum(p.altM));
}

/**
 * The largest rectangle of a picture that nothing lies over, as insets: the share of the
 * picture's width or height taken off each side. box and rects are { left, top, right, bottom }
 * in the same pixel frame (page furniture over the view: caption, controls, readouts).
 * A rectangle across the middle of the picture is taken before a larger one at its side, from half that size on:
 * otherwise a panel that grows by one line could send the whole view to the strip under another panel.
 * When no rectangle of at least OPENING.minClearShare of each dimension is clear, the whole
 * picture is returned with clear:false, since no honest fit exists.
 */
export function freeFrame(box, rects = [], { minShare = OPENING.minClearShare } = {}) {
  const w = box.right - box.left, h = box.bottom - box.top;
  const whole = { left: 0, right: 0, top: 0, bottom: 0, clear: true };
  if (!(w > 0 && h > 0)) return whole;
  const obs = [];
  for (const r of rects ?? []) {
    if (!r) continue;
    const o = { x0: Math.max(0, r.left - box.left), y0: Math.max(0, r.top - box.top), x1: Math.min(w, r.right - box.left), y1: Math.min(h, r.bottom - box.top) };
    if (o.x1 - o.x0 > 0.5 && o.y1 - o.y0 > 0.5) obs.push(o);
  }
  if (!obs.length) return whole;
  const cuts = (lo, hi, max) => [...new Set([0, max, ...obs.flatMap((o) => [o[lo], o[hi]])])].sort((a, b) => a - b);
  const xs = cuts('x0', 'x1', w), ys = cuts('y0', 'y1', h);
  const fits = (r) => Boolean(r) && r.x1 - r.x0 >= minShare * w && r.y1 - r.y0 >= minShare * h;
  let best = null, middle = null;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
    const across = xs[i] < w / 2 && xs[j] > w / 2;
    for (let k = 0; k < ys.length; k++) for (let l = k + 1; l < ys.length; l++) {
      const x0 = xs[i], x1 = xs[j], y0 = ys[k], y1 = ys[l];
      const area = (x1 - x0) * (y1 - y0);
      if (best && area <= best.area && !(across && !(middle && area <= middle.area))) continue;
      if (obs.some((o) => o.x0 < x1 && o.x1 > x0 && o.y0 < y1 && o.y1 > y0)) continue;
      const r = { area, x0, x1, y0, y1 };
      if (!best || area > best.area) best = r;
      if (across && (!middle || area > middle.area)) middle = r;
    }
  }
  if (fits(middle) && middle.area >= best.area / 2) best = middle;
  if (!fits(best)) return { ...whole, clear: false };
  return { left: best.x0 / w, right: 1 - best.x1 / w, top: best.y0 / h, bottom: 1 - best.y1 / h, clear: true };
}

// Limits of the clear rectangle in frame units (h and v from -1 to 1), shrunk about its centre.
function frameLimits(insets, fill = 1) {
  const i = insets ?? {};
  const n = (v) => (isNum(v) ? Math.min(0.9, Math.max(0, v)) : 0);
  let h0 = -1 + 2 * n(i.left), h1 = 1 - 2 * n(i.right), v0 = -1 + 2 * n(i.bottom), v1 = 1 - 2 * n(i.top);
  if (h1 - h0 < 0.2) { h0 = -1; h1 = 1; }
  if (v1 - v0 < 0.2) { v0 = -1; v1 = 1; }
  const hc = (h0 + h1) / 2, vc = (v0 + v1) / 2;
  return { h0: hc + (h0 - hc) * fill, h1: hc + (h1 - hc) * fill, v0: vc + (v0 - vc) * fill, v1: vc + (v1 - vc) * fill };
}

// Room a waypoint needs around its dot for its label, in frame units, kept under 60 % of the
// clear rectangle so that a fit always exists.
function waypointLimits(lim, pad) {
  const p = pad ?? {};
  const n = (v, room) => Math.min(isNum(v) && v > 0 ? v : 0, room);
  const w = lim.h1 - lim.h0, t = lim.v1 - lim.v0;
  const right = n(p.right, 0.6 * w), left = n(p.left, 0.6 * w - right), up = n(p.up, 0.3 * t), down = n(p.down, 0.3 * t);
  return { h0: lim.h0 + left, h1: lim.h1 - right, v0: lim.v0 + down, v1: lim.v1 - up };
}

// Camera basis for a pose, in km: forward f, right r, up u (east, north, up components).
function basis(position, target) {
  const f = [target.xKm - position.xKm, target.yKm - position.yKm, (target.altM - position.altM) / 1000];
  const fl = Math.hypot(...f) || 1;
  f[0] /= fl; f[1] /= fl; f[2] /= fl;
  // right = forward x world-up; degenerate only when looking straight down.
  let r = [f[1], -f[0], 0];
  const rl = Math.hypot(r[0], r[1]) || 1;
  r = [r[0] / rl, r[1] / rl, 0];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { f, r, u };
}

/**
 * Where a point falls in the picture of a pose: h and v run from -1 to 1 across the frame
 * (h right, v up); depthKm is the distance in front of the camera. inFrame is false behind it.
 */
export function projectToFrame(pose, point, { fovDeg = OPENING.fovDeg, aspect = 1.5 } = {}) {
  const { f, r, u } = basis(pose.position, pose.target);
  const d = [point.xKm - pose.position.xKm, point.yKm - pose.position.yKm, (point.altM - pose.position.altM) / 1000];
  const depthKm = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const tv = Math.tan(fovDeg * DEG / 2), th = tv * aspect;
  const h = depthKm > 0 ? (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / (depthKm * th) : NaN;
  const v = depthKm > 0 ? (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (depthKm * tv) : NaN;
  return { h, v, depthKm, inFrame: depthKm > 0 && Math.abs(h) <= 1 && Math.abs(v) <= 1 };
}

/** True when no terrain rises above the straight line from the camera to the point. */
export function unhidden(terrain, position, point, { steps = OPENING.raySteps, liftM = 25 } = {}) {
  if (!terrain) return true;
  // The last stretch before the point is skipped: the point sits on the surface itself.
  for (let k = 1; k < steps - 1; k++) {
    const t = k / steps;
    const g = terrain.elevationAt(position.xKm + (point.xKm - position.xKm) * t, position.yKm + (point.yKm - position.yKm) * t);
    if (!isNum(g)) continue; // outside the model: nothing known to be in the way
    if (g > position.altM + (point.altM + liftM - position.altM) * t) return false;
  }
  return true;
}

/**
 * How much of a route a pose shows: waypoints inside the frame, and route-line samples that
 * are inside the frame and not hidden by terrain. With opts.insets "the frame" is the clear
 * rectangle left by whatever lies over the picture, and with opts.waypointPad a waypoint
 * counts only when its label also fits inside that rectangle.
 */
export function routeInView(pose, poly, terrain = null, opts = {}) {
  const pts = routePoints(poly, terrain);
  const lim = frameLimits(opts.insets);
  const wpLim = waypointLimits(lim, opts.waypointPad);
  const inside = (at, l) => at.depthKm > 0 && at.h >= l.h0 - 1e-9 && at.h <= l.h1 + 1e-9 && at.v >= l.v0 - 1e-9 && at.v <= l.v1 + 1e-9;
  let waypoints = 0, waypointsInFrame = 0, unhiddenCount = 0;
  for (const p of pts) {
    const at = { xKm: p.x, yKm: p.y, altM: p.altM };
    const proj = projectToFrame(pose, at, opts);
    if (p.waypoint) { waypoints += 1; if (inside(proj, wpLim)) waypointsInFrame += 1; }
    if (inside(proj, lim) && unhidden(terrain, pose.position, at)) unhiddenCount += 1;
  }
  return { waypoints, waypointsInFrame, samples: pts.length, unhidden: unhiddenCount, unhiddenShare: pts.length ? unhiddenCount / pts.length : 0 };
}

/**
 * How much of the lower picture (0 to 1) shows where the terrain model stops: its cut side, or the empty ground
 * beyond it. Rays through the lower part of the picture are followed until they meet the ground;
 * one that points clearly downwards and meets none has run off the model. Far edges just under
 * the horizon are not counted: haze hides them. fromV: the lowest part that counts, -1 being the foot of
 * the picture; a phone's sheet covers what is under it.
 */
export function showsEdge(terrain, pose, { fovDeg = OPENING.fovDeg, aspect = 1.5, downDeg = 3, fromV = -1 } = {}) {
  if (!terrain) return 0;
  let off = 0, all = 0;
  const { f, r, u } = basis(pose.position, pose.target);
  const tv = Math.tan(fovDeg * DEG / 2), th = tv * aspect, o = pose.position;
  for (const v of [-1, -0.6, -0.25, 0.1].map((q) => fromV + (q + 1) * (0.1 - fromV) / 1.1)) for (const h of [-1, -0.5, 0, 0.5, 1]) {
    const d = [0, 1, 2].map((i) => f[i] + r[i] * h * th + u[i] * v * tv), l = Math.hypot(...d);
    all += 1;
    if (Math.asin(d[2] / l) > -downDeg * DEG) continue;
    let met = false, inside = false;
    for (let s = 0.2; s < 60; s += Math.max(0.15, s * 0.03)) {
      const k = s / l, g = terrain.elevationAt(o.xKm + d[0] * k, o.yKm + d[1] * k), z = o.altM + d[2] * k * 1000;
      if (!isNum(g)) { if (inside || z < 0) break; continue; }
      if (z <= g) { met = inside || s < 0.5 || z > g - 60; break; } // entering below the surface shows the cut side
      inside = true;
    }
    if (!met) off += 1;
  }
  return off / all;
}

// Smallest distance, with a sideways and an upward shift of the whole camera, at which every
// point falls inside its limits. One axis: a = offset along the axis, z = depth offset,
// lo/hi = limits in frame units, k = tan of the half field of view on that axis.
function shiftRange(items, k, dist) {
  let lo = -Infinity, hi = Infinity;
  for (const it of items) {
    const depth = dist + it.z;
    if (!(depth > 0)) return null;
    lo = Math.max(lo, it.a - it.hi * k * depth);
    hi = Math.min(hi, it.a - it.lo * k * depth);
  }
  return lo <= hi ? (lo + hi) / 2 : null;
}

function fitShifted(hItems, vItems, th, tv) {
  const at = (dist) => {
    const sx = shiftRange(hItems, th, dist);
    const sy = sx === null ? null : shiftRange(vItems, tv, dist);
    return sy === null ? null : { dist, sx, sy };
  };
  let lo = OPENING.minDistKm, hi = OPENING.minDistKm;
  let fit = at(lo);
  if (fit) return fit;
  for (let n = 0; n < 24 && !(fit = at(hi)); n++) hi *= 2;
  if (!fit) return null;
  for (let n = 0; n < 40 && hi - lo > 0.005; n++) {
    const mid = (lo + hi) / 2, f = at(mid);
    if (f) { hi = mid; fit = f; } else lo = mid;
  }
  return fit;
}

/**
 * Opening pose for a route: { position, target } as { xKm, yKm, altM }, with the share of the
 * route line it leaves unhidden. aspect is the picture's width over height.
 * insets ({ left, right, top, bottom } as shares of the picture, see freeFrame) name the part
 * of the picture nothing lies over: the route is then fitted to that rectangle, and with
 * waypointPad ({ left, right, up, down } in frame units) each waypoint keeps room for its label.
 * Without insets the route is centred and kept inside OPENING.fill of the picture.
 * sky prefers a level enough view that sky shows above the summit; keepInside prefers one that does
 * not show where the terrain model ends (showsEdge). legs: the waypoints alone, when poly holds the mapped line too.
 * Without waypoints it looks at the centre of the terrain tile, near the summit, from the south-west.
 */
export function openingCamera(poly, terrain = null, { aspect = 1.5, fovDeg = OPENING.fovDeg, insets = null, waypointPad = null, sky = false, keepInside = false, legs = null } = {}) {
  const pts = routePoints(poly, terrain);
  if (!pts.length) {
    const g = terrain ? terrain.elevationAt(0, 0) : NaN;
    const altM = isNum(g) ? g : 0;
    return { position: { xKm: -9, yKm: -3, altM: altM + 4000 }, target: { xKm: 0, yKm: 0, altM }, unhiddenShare: 0, basis: 'no route waypoints: looking at the origin' };
  }
  const span = (k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))];
  const [x0, x1] = span('x'), [y0, y1] = span('y'), [a0, a1] = span('altM');
  const target = { xKm: (x0 + x1) / 2, yKm: (y0 + y1) / 2, altM: (a0 + a1) / 2 };
  const fullTv = Math.tan(fovDeg * DEG / 2), fullTh = fullTv * Math.max(0.4, aspect);
  const tv = fullTv * OPENING.fill, th = tv * Math.max(0.4, aspect);
  const clear = Boolean(insets);
  const lim = frameLimits(insets, OPENING.clearFill);
  // Inside the filled part, and with the room routeInView asks for: that is a share of the whole clear part.
  const own = waypointLimits(lim, waypointPad), asked = waypointLimits(frameLimits(insets), waypointPad);
  const wpLim = { h0: Math.max(own.h0, asked.h0), h1: Math.min(own.h1, asked.h1), v0: Math.max(own.v0, asked.v0), v1: Math.min(own.v1, asked.v1) };
  // Bearing of the approach (first waypoint to last): a mild preference for standing behind it.
  const first = pts[0], last = pts[pts.length - 1];
  const approach = Math.hypot(last.x - first.x, last.y - first.y) > 0.05 ? Math.atan2(last.x - first.x, last.y - first.y) : null;

  let best = null;
  const tries = []; // with sky or keepInside: weighed against each other below
  for (const pitchDeg of sky || keepInside ? [8, ...OPENING.pitchesDeg.slice(0, 1), 16, ...OPENING.pitchesDeg.slice(1)] : OPENING.pitchesDeg) {
    for (let azDeg = 0; azDeg < 360; azDeg += OPENING.azimuthStepDeg) {
      const az = azDeg * DEG, pitch = pitchDeg * DEG;
      // Unit vector from the target toward the camera.
      const c = [Math.sin(az) * Math.cos(pitch), Math.cos(az) * Math.cos(pitch), Math.sin(pitch)];
      const unit = { position: { xKm: target.xKm + c[0], yKm: target.yKm + c[1], altM: target.altM + c[2] * 1000 }, target };
      const { f, r, u } = basis(unit.position, target);
      // Smallest distance at which every point is inside the filled part of the frame.
      let dist = OPENING.minDistKm;
      let aim = target;
      if (clear) {
        // Same direction of view, camera and aim point shifted together so the route sits in the clear rectangle.
        const hItems = [], vItems = [];
        for (const p of pts) {
          const d = [p.x - target.xKm, p.y - target.yKm, (p.altM - target.altM) / 1000];
          const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
          const l = p.waypoint ? wpLim : lim;
          hItems.push({ a: d[0] * r[0] + d[1] * r[1] + d[2] * r[2], z, lo: l.h0, hi: l.h1 });
          vItems.push({ a: d[0] * u[0] + d[1] * u[1] + d[2] * u[2], z, lo: l.v0, hi: l.v1 });
        }
        const fit = fitShifted(hItems, vItems, fullTh, fullTv);
        if (!fit) continue;
        dist = fit.dist;
        aim = {
          xKm: target.xKm + r[0] * fit.sx + u[0] * fit.sy,
          yKm: target.yKm + r[1] * fit.sx + u[1] * fit.sy,
          altM: target.altM + (r[2] * fit.sx + u[2] * fit.sy) * 1000,
        };
      } else {
        for (const p of pts) {
          const d = [p.x - target.xKm, p.y - target.yKm, (p.altM - target.altM) / 1000];
          const z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
          dist = Math.max(dist,
            Math.abs(d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / th - z,
            Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / tv - z);
        }
      }
      const position = { xKm: aim.xKm + c[0] * dist, yKm: aim.yKm + c[1] * dist, altM: aim.altM + c[2] * dist * 1000 };
      const g = terrain ? terrain.elevationAt(position.xKm, position.yKm) : NaN;
      if (isNum(g) && position.altM < g + OPENING.clearanceM) continue; // inside or skimming a ridge
      let seen = 0;
      for (const p of pts) if (unhidden(terrain, position, { xKm: p.x, yKm: p.y, altM: p.altM })) seen += 1;
      const share = seen / pts.length;
      const behind = approach === null ? 0 : Math.cos(az - (approach + Math.PI)); // 1 when looking along the approach
      // Mostly what can be seen; then a lower, closer view from the approach side.
      let score = share * 10 + behind * 0.6 - pitchDeg / 60 - dist / 40 - (terrain && !isNum(g) ? 0.5 : 0);
      if (sky || keepInside) { tries.push({ score, position, aim, share, azDeg, pitchDeg, dist }); continue; }
      if (!best || score > best.score) best = { score, position, aim, share, azDeg, pitchDeg, dist };
    }
  }
  if (tries.length) {
    const tall = aspect * (lim.h1 - lim.h0) < lim.v1 - lim.v0; // the part to be filled, not the whole picture
    const nearest = Math.min(...tries.map((c) => c.dist));
    for (const c of tries) {
      c.score -= 3 * Math.log2(c.dist / nearest); // no further out than it takes
      if (approach !== null) c.score += 1.2 * Math.cos(c.azDeg * DEG - (approach + Math.PI)); // from the side the route comes from
      if (sky) c.score += (tall ? 3.4 : 2.2) * Math.min(1, Math.max(0, (fovDeg / 2 - c.pitchDeg) / 4));
      {
        // The route should run up the picture to the summit, in a tall picture above all.
        const [low, high] = [first, last].map((p) => projectToFrame({ position: c.position, target: c.aim }, { xKm: p.x, yKm: p.y, altM: p.altM }, { fovDeg, aspect }).v);
        c.score += (tall ? 4 : 3) * Math.max(-1, Math.min(1, (high - low) / (lim.v1 - lim.v0)));
      }
    }
    tries.sort((a, b) => b.score - a.score);
    // The edge of the terrain and a hidden route cost most. Both are slow to work out, so only where they can change the choice.
    for (const c of tries) {
      if (best && c.score <= best.score) break;
      const edge = showsEdge(terrain, { position: c.position, target: c.aim }, { fovDeg, aspect, fromV: aspect < 1 ? Math.min(-0.2, -1 + 2 * (insets?.bottom ?? 0)) : -1 });
      const pose = { position: c.position, target: c.aim };
      const seen = Math.min(c.share, legs ? routeInView(pose, legs, terrain, { aspect, fovDeg, insets }).unhiddenShare : 1);
      c.score -= 40 * Math.max(0, 0.8 - seen);
      if (edge) c.score -= (keepInside ? 8 : 4) + 14 * edge;
      if (!best || c.score > best.score) best = c;
    }
  }
  if (!best) {
    // Every candidate sat inside the terrain (does not happen with the shipped tiles): look down from above.
    const dist = Math.max(OPENING.minDistKm, (Math.hypot(x1 - x0, y1 - y0) / 2) / Math.min(tv, th));
    best = { position: { xKm: target.xKm, yKm: target.yKm - 0.01, altM: target.altM + dist * 1000 }, aim: target, share: 1, azDeg: 180, pitchDeg: 90, dist };
  }
  return {
    position: best.position, target: best.aim,
    unhiddenShare: best.share,
    basis: `every waypoint in ${clear ? 'the clear part of the frame' : 'frame'}; ${Math.round(best.share * 100)} % of the route line unhidden by ${terrain ? 'the terrain model' : 'anything (no terrain model)'}; from bearing ${best.azDeg}\u00b0 of the route centre, ${Math.round(best.dist * 10) / 10} km away`,
  };
}

/**
 * Pose for standing at a waypoint and looking along the route: at the summit, or from the
 * summit back down. Used by embedded pages, which have no 3D view of their own to ask.
 */
export function standingCamera(poly, waypointId, terrain = null, { eyeHeightM = 1.7, bearingDeg = null } = {}) {
  const i = Math.max(0, (poly ?? []).findIndex((p) => p.id === waypointId));
  const w = poly?.[i];
  if (!w) return null;
  const height = (p) => { const g = terrain ? terrain.elevationAt(p.x, p.y) : NaN; return isNum(g) ? g : p.altM; };
  const top = poly[poly.length - 1];
  let look = top;
  if (Math.hypot(top.x - w.x, top.y - w.y) < 0.05 && poly.length > 1) look = poly[poly.length - 2];
  const altM = height(w) + eyeHeightM;
  if (isNum(bearingDeg)) {
    const b = bearingDeg * DEG;
    return { position: { xKm: w.x, yKm: w.y, altM }, target: { xKm: w.x + Math.sin(b), yKm: w.y + Math.cos(b), altM } };
  }
  return { position: { xKm: w.x, yKm: w.y, altM }, target: { xKm: look.x, yKm: look.y, altM: height(look) } };
}

/**
 * The same view with the camera and its aim point shifted sideways and up together, so that the
 * point it looks at falls in the middle of the clear part of the picture (insets, see freeFrame)
 * instead of the middle of the whole picture, which a panel may cover. The direction stays; the distance grows
 * where the clear part is small.
 */
export function shiftIntoClear(given, { insets = null, aspect = 1.5, fovDeg = OPENING.fovDeg } = {}) {
  if (!insets) return given;
  // A narrow clear part shows less of what the pose was made for, so the camera stands back in proportion.
  const nn = (v) => (isNum(v) ? v : 0);
  const room = Math.min((1 - nn(insets.left) - nn(insets.right)) * aspect, 1 - nn(insets.top) - nn(insets.bottom));
  const back = Math.min(2.4, Math.max(1, 0.8 / Math.max(0.1, room)));
  const from = (k) => given.target[k] + (given.position[k] - given.target[k]) * back;
  const pose = { ...given, position: { xKm: from('xKm'), yKm: from('yKm'), altM: from('altM') } };
  const { r, u } = basis(pose.position, pose.target);
  const h = nn(insets.left) - nn(insets.right), v = nn(insets.bottom) - nn(insets.top); // centre of the clear part, -1 to 1
  const dist = Math.hypot(pose.target.xKm - pose.position.xKm, pose.target.yKm - pose.position.yKm, (pose.target.altM - pose.position.altM) / 1000);
  const tv = Math.tan(fovDeg * DEG / 2), sx = -h * dist * tv * aspect, sy = -v * dist * tv;
  const move = (p) => ({ xKm: p.xKm + r[0] * sx + u[0] * sy, yKm: p.yKm + r[1] * sx + u[1] * sy, altM: p.altM + (r[2] * sx + u[2] * sy) * 1000 });
  return { ...pose, position: move(pose.position), target: move(pose.target) };
}
