// Links to a view: what goes into one, and how one is read when it is opened. No DOM.
//
// A link carries the peak, the route, which view, the camera, which layers are on, the time of day and
// the weather scenario or cloud look. It is built from those named values alone and never from the store as a
// whole, so nothing about a team, a log, a tracker, a plan or a loaded file can get into it, nor the "Show names" setting.
// A link is written by anyone, so on opening every value is checked: an unknown name or a number
// out of bounds is left out, and nothing in it is ever put on the page as it came.
//
//   long:   #/view3d?p=k2&r=k2-abruzzi&cam=-3.21,4.5,9600,0,0,8000&l=route,camps&t=397&w=storm&c=sea,50,6200
//           or, standing at a waypoint, at=c2,118.2,-4.1,55 (waypoint, bearing, tilt, field of view)
//   short:  #view3d-k2-abruzzi   (all that is left where only a plain name survives in the address)

import { CLOUD_LOOKS } from './views/view3d-logic.js';

export const WEATHER_IDS = Object.freeze(['clear', 'valley-cloud', 'jet-wind', 'storm']);
export const LAYER_IDS = Object.freeze(['route', 'tracks', 'hazards', 'wind', 'camps']); // app/store.js DEFAULT_LAYERS
export const SHARE_LIMITS = Object.freeze({ length: 400, offKm: 60, minAltM: 0, maxAltM: 40000, minDistKm: 0.05, maxDistKm: 90 });

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NUM = /^-?\d{1,6}(\.\d{1,4})?$/;
const isNum = Number.isFinite;
const put = (v, digits) => String(Number(v.toFixed(digits)));
const inside = (v, lo, hi) => isNum(v) && v >= lo && v <= hi;

/**
 * The part of a link after the page's address.
 *   viewId, peakId, routeId; layers: { route: true, ... }; minutes: local time of day; weather; cloud: { look, amount, baseM? }
 *   view: a terrain view's getView(), and standId with it while standing at a waypoint
 */
export function shareHash({ viewId = 'view3d', peakId, routeId, view = null, standId = null, layers = null, minutes = null, weather = null, cloud = null }) {
  const q = [`p=${peakId}`, `r=${routeId}`];
  if (view?.mode === 'orbit') {
    const { position: a, target: b } = view;
    q.push(`cam=${[put(a.xKm, 3), put(a.yKm, 3), put(a.altM, 0), put(b.xKm, 3), put(b.yKm, 3), put(b.altM, 0)].join(',')}`);
  } else if (view?.mode === 'look' && standId) {
    q.push(`at=${[standId, put(((view.yawDeg % 360) + 360) % 360, 1), put(view.pitchDeg, 1), put(view.fovDeg, 1)].join(',')}`);
  }
  if (layers) q.push(`l=${LAYER_IDS.filter((k) => layers[k] === true).join(',') || 'none'}`);
  if (isNum(minutes)) q.push(`t=${Math.round(minutes)}`);
  if (WEATHER_IDS.includes(weather)) q.push(`w=${weather}`);
  if (cloud && CLOUD_LOOKS.some((c) => c.id === cloud.look)) q.push(`c=${[cloud.look, Math.round(cloud.amount * 100), ...(isNum(cloud.baseM) ? [Math.round(cloud.baseM)] : [])].join(',')}`);
  return `#/${viewId}?${q.join('&')}`;
}

/** The short form: view and route in one plain name. The peak follows from the route. */
export const shortHash = ({ viewId = 'view3d', routeId }) => `#${viewId}-${routeId}`;
export const SHORT_LOSES = 'It keeps the peak, the route and the 3D view. It does not keep the camera, the layers, the time of day or the weather.';

/** The view a link names, whichever of the two forms it has; null when it names none. */
export function viewIdOf(hash, viewIds) {
  const s = String(hash ?? '').replace(/^#\/?/, '').slice(0, SHARE_LIMITS.length);
  const id = s.split(/[/?]/)[0];
  if (viewIds.includes(id)) return id;
  return viewIds.find((v) => id.startsWith(`${v}-`) && ID.test(id)) ?? null;
}

/**
 * What a link asks for, checked against the data: { viewId, peakId, routeId, camera, stand, layers, minutes,
 * weather, cloud }, each null where the link does not say or says something that cannot be. null
 * when it names no peak or route that exists.
 *   peaks: [{ id, routes: [id] }], viewIds: [id]
 */
export function readShare(hash, { peaks, viewIds }) {
  const text = String(hash ?? '');
  if (text.length > SHARE_LIMITS.length) return null;
  const viewId = viewIdOf(text, viewIds);
  if (!viewId) return null;
  const s = text.replace(/^#\/?/, '');
  const out = { viewId, peakId: null, routeId: null, camera: null, stand: null, layers: null, minutes: null, weather: null, cloud: null };
  const open = (routeId, peakId = null) => {
    const peak = peaks.find((p) => (routeId ? p.routes.includes(routeId) : p.id === peakId));
    if (!peak) return false;
    out.peakId = peak.id; out.routeId = routeId ?? peak.routes[0];
    return true;
  };
  const mark = s.indexOf('?');
  if (mark < 0) {
    const rest = s.slice(viewId.length + 1);
    return ID.test(rest) && (open(rest) || open(null, rest)) ? out : null;
  }
  const q = new Map();
  for (const part of s.slice(mark + 1).split('&')) {
    const i = part.indexOf('=');
    if (i > 0 && !q.has(part.slice(0, i))) q.set(part.slice(0, i), part.slice(i + 1));
  }
  const id = (k) => { const v = q.get(k) ?? ''; return v.length <= 60 && ID.test(v) ? v : null; };
  const list = (k, n) => { const v = (q.get(k) ?? '').split(','); return n.includes(v.length) ? v : null; };
  const nums = (v) => { const a = v.map((t) => (NUM.test(t) ? Number(t) : NaN)); return a.every(isNum) ? a : null; };
  // A route that does not exist, or is not this peak's, gives way to the peak's first.
  const p = id('p'), r = id('r');
  const own = r && peaks.some((k) => k.routes.includes(r) && (!p || k.id === p || !peaks.some((x) => x.id === p)));
  if (!(own ? open(r) : open(null, p))) return null;

  const L = SHARE_LIMITS;
  const c = list('cam', [6]), cam = c && nums(c);
  if (cam) {
    const [x, y, a, tx, ty, ta] = cam, d = Math.hypot(x - tx, y - ty, (a - ta) / 1000);
    if ([x, y, tx, ty].every((v) => inside(v, -L.offKm, L.offKm)) && inside(a, L.minAltM, L.maxAltM) && inside(ta, -20000, L.maxAltM) && inside(d, L.minDistKm, L.maxDistKm)) {
      out.camera = { position: { xKm: x, yKm: y, altM: a }, target: { xKm: tx, yKm: ty, altM: ta } };
    }
  }
  const at = own ? list('at', [4]) : null, look = at && nums(at.slice(1));
  if (!out.camera && look && ID.test(at[0]) && at[0].length <= 60 && inside(look[0], 0, 360) && inside(look[1], -84, 84) && inside(look[2], 15, 75)) {
    out.stand = { waypointId: at[0], bearingDeg: look[0], pitchDeg: look[1], fovDeg: look[2] };
  }
  const on = q.has('l') ? q.get('l').split(',') : null;
  if (on && (on.join() === 'none' || on.every((k) => LAYER_IDS.includes(k)))) out.layers = Object.fromEntries(LAYER_IDS.map((k) => [k, on.includes(k)]));
  if (/^\d{1,4}$/.test(q.get('t') ?? '') && Number(q.get('t')) < 1440) out.minutes = Number(q.get('t'));
  if (WEATHER_IDS.includes(q.get('w'))) out.weather = q.get('w');
  const cl = list('c', [2, 3]), cn = cl && nums(cl.slice(1));
  if (cn && CLOUD_LOOKS.some((k) => k.id === cl[0]) && inside(cn[0], 0, 100) && (cn.length === 1 || inside(cn[1], 0, 9000))) {
    out.cloud = { look: cl[0], amount: cn[0] / 100, ...(cn.length === 2 ? { baseM: cn[1] } : {}) };
  }
  return out;
}

/** The store values a link sets when it is opened; the 3D view takes sharedView once. */
export const sharePatch = (s) => ({
  sharedView: { routeId: s.routeId, camera: s.camera, stand: s.stand, layers: s.layers, minutes: s.minutes },
  ...(s.layers ? { layers: s.layers } : {}),
  ...(s.weather ? { weatherScenario: s.weather } : {}), ...(s.cloud ? { cloudLook: s.cloud } : {}),
});

// ---------- what a page can do where it is shown ----------

const CLAUDE = /(^|\.)(claude\.ai|claude\.com|claudeusercontent\.com|anthropic\.com)$/;
/**
 * Whether a file can be saved from here: 'yes', 'no' or 'unsure'. A frame that may not download
 * drops the save without telling the page, so it has to be worked out from where the page stands:
 *   top: not in a frame.  frameSandbox: the frame's sandbox attribute where it can be read, null for none,
 *   undefined where it cannot.  origin: the page's own ("null" in a sandbox).  hosts: names of this page and those round it
 */
export function canSave({ top, frameSandbox, origin, hosts = [] }) {
  if (hosts.some((h) => CLAUDE.test(String(h ?? '').toLowerCase()))) return 'no';
  if (top) return origin === 'null' ? 'unsure' : 'yes';
  if (typeof frameSandbox === 'string') return /(^|\s)allow-downloads(\s|$)/.test(frameSandbox) ? 'yes' : 'no';
  if (frameSandbox === null) return 'yes';
  return origin === 'null' ? 'no' : 'unsure';
}
export const SAVE_BLOCKED = 'Saving is blocked in this view. Open the tool on your own computer to save.';
export const SAVE_UNSURE = 'If no file arrived, saving is blocked in this view. Open the tool on your own computer to save.';

/** The same, read from a window. framed: shown inside another page, where the address bar is not this page's own. */
export function placeOf(win) {
  let top = true, frameSandbox, hosts = [];
  try { top = win.top === win.self; } catch { top = false; }
  const file = win.location.protocol === 'file:';
  if (!top) { try { const f = win.frameElement; if (f) frameSandbox = f.getAttribute('sandbox'); } catch { /* another site's frame */ } }
  try {
    const urls = [win.location.href, ...(win.location.ancestorOrigins ?? []), ...(!top && win.document.referrer ? [win.document.referrer] : [])];
    hosts = urls.flatMap((u) => { try { return [new URL(u).hostname]; } catch { return []; } });
  } catch { /* nothing to add */ }
  const save = canSave({ top, frameSandbox, origin: file ? 'file' : win.origin, hosts });
  return { save, framed: !top, local: file || /^(localhost|127\.|\[::1\])/.test(win.location.hostname) };
}
