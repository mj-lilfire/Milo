// How the app shell uses the bridge when the page runs inside a 3D host (unreal/BRIDGE.md,
// section 8). Pure mapping functions first, so they run in Node; the stand-in for the terrain
// view at the end needs a document.
//
// In an embedded page the host draws the mountain. The page never creates the three.js view;
// where a view would have put it there is a transparent "viewport hole" element instead, and
// what the view would have drawn (route, markers, hazard cells) is sent to the host.

import { routePlacement, OSM_CREDIT } from '../core/routes.js';
import { BASIS as HAZARD_BASIS, basisFor } from '../core/hazard.js';
import { hazardCoverage, coverageFields, nothingCheckedFields } from '../core/coverage.js';
import { solarPosition } from './solar.js';
import { openingCamera, standingCamera } from './camera.js';
import { HAZARD_CLASSES, LIMITS, PANELS } from './bridge.js';
import { classLevel } from './views/hazards-logic.js';

const DEG = Math.PI / 180;
const isNum = Number.isFinite;
const round = (v, digits) => { const f = 10 ** digits; return Math.round(v * f) / f; };

// Which part of the app each docked panel shows. All four are the Live operations screen cut
// along its own columns; the other views need the whole window and are reached in the overlay
// layout or the standalone page.
export const PANEL_PARTS = Object.freeze({
  top: { part: 'topbar', shows: 'top bar: peak and route, sample-data chip, scenario clock, 3D host status and readout' },
  left: { part: 'rail', shows: 'Live view team rail: members, positions, projections, oxygen, tracking source' },
  right: { part: 'side', shows: 'Live view side column: turnaround, forecast now, professional forecast, decision log' },
  bottom: { part: 'band', shows: 'Live view bottom band: map layer buttons, summit wind chart, wind limit, scenario clock' },
});

// Order in which panel pages take the job of sending scene data and deriving the sun from the
// clock. The left panel holds the team, whose positions are the markers, so it goes first.
export const DRIVER_ORDER = Object.freeze(['left', 'bottom', 'right', 'top']);

const PANEL_ID_RE = /^panel-(left|right|bottom|top)-/;

/** Source id prefix for a page: the panel name is part of it so sibling pages can tell who is who. */
export function sourceIdFor(embed, random = Math.random) {
  const tail = Math.floor(random() * 36 ** 8).toString(36).padStart(8, '0');
  return embed.mode === 'panel' ? `panel-${embed.panel}-${tail}` : `ui-${tail}`;
}

/**
 * True when this page is the one that sends scene data and derives the sun from the clock.
 * A page on its own (overlay, standalone) always is. Among docked panels it is the first in
 * DRIVER_ORDER that is alive, ties broken by source id; peers are bridge.peers().
 */
export function isSceneDriver(embed, selfId, peers = []) {
  if (embed.mode !== 'panel') return true;
  const rank = (id) => {
    const m = PANEL_ID_RE.exec(id);
    return m ? DRIVER_ORDER.indexOf(m[1]) : DRIVER_ORDER.length;
  };
  const mine = [rank(selfId), selfId];
  for (const p of peers) {
    if (p.role !== 'panel' || p.source === selfId) continue;
    const theirs = [rank(p.source), p.source];
    if (theirs[0] < mine[0] || (theirs[0] === mine[0] && theirs[1] < mine[1])) return false;
  }
  return true;
}

/** Store state to the protocol's shared keys. Ids stand for the peak and route objects. */
export function toShared(state) {
  const now = typeof state.now === 'string' && isNum(Date.parse(state.now)) ? new Date(Date.parse(state.now)).toISOString() : null;
  return {
    peakId: state.peak?.id ?? null,
    routeId: state.route?.id ?? null,
    now,
    selectedMemberId: state.selectedMemberId ?? null,
    layers: state.layers ?? {},
    camera: state.camera ?? null,
    sun: state.sun ?? null,
    weatherScenario: state.weatherScenario ?? null,
  };
}

/**
 * Applies a patch a peer sent. A route change goes through selectRoute (which loads data and
 * remounts the view) with the peer's clock, so this page does not answer with a clock of its
 * own; everything else is a plain store write. dataset is { peaks, routes }.
 */
export function createApplyShared({ dataset, selectRoute }) {
  return function applyShared(patch, store) {
    const st = store.get();
    const plain = {};
    for (const key of ['selectedMemberId', 'camera', 'sun', 'weatherScenario']) if (key in patch) plain[key] = patch[key];
    if (patch.layers) plain.layers = { ...(st.layers ?? {}), ...patch.layers };
    // null: a page has its globe open and shows no route. That is no choice of a route here.
    let routeId = patch.routeId ?? undefined;
    if (routeId === undefined && 'peakId' in patch && patch.peakId !== st.peak?.id) {
      routeId = dataset.peaks.find((p) => p.id === patch.peakId)?.routes[0] ?? null;
    }
    if (typeof routeId === 'string' && routeId !== st.route?.id) {
      if (!dataset.routes[routeId]) throw new RangeError(`a peer selected route "${routeId}", which this page's data does not have`);
      // Same store write as the route itself, so no state in between is seen or sent.
      selectRoute(routeId, { now: patch.now ?? st.now, extra: plain });
      return;
    }
    if (typeof patch.now === 'string') plain.now = patch.now;
    if (Object.keys(plain).length) store.set(plain);
  };
}

// A summit the sources disagree on says so in its name: the host's label shows nothing else.
const hostName = (w) => (w.disputeShort ? `${w.name.replace(/\s*\(.*\)\s*$/, '')} (${w.disputeShort})` : w.name);
const needsNoCheck = (w) => w.positionVerified || (w.kind === 'summit' && w.sourcing === 'sourced');

/**
 * `route` message for the selected route, in local kilometres. Only what is on the page's own
 * terrain is sent (core/routes.js routePlacement):
 *   waypoints: the sourced and derived ones that stand on the terrain here, each with
 *     placed: true. placement: 'sourced' | 'derived'. Sourced does not mean surveyed or verified.
 *     positionVerified, and position ('verified' | 'derived' | 'unverified'; a sourced position
 *     the independent check would not call verified is 'unverified').
 *   lines: { kind: 'mapped' | 'derived', points }: one 'mapped' line per unbroken piece of the
 *     mapped line, and any stretch worked out from a derived position (to be dashed). Two pieces
 *     are never joined, and straight links between camps are never sent.
 *   polyline: the longest unbroken piece, for a host that reads only this field; empty when none.
 *   linePlaced: true only when a mapped line is sent. basis: what the line is and its credit.
 *   notPlaced: every other waypoint, with its listed altitude and the reason and no position: those
 *     off the ground, and those whose position nobody could source ("position has no source"), even
 *     where the page itself draws them as a dashed ring.
 * terrain (optional) gives the mapped line its heights and decides what is placed. Without a
 * placement checked against terrain only verified waypoints, the cited summit (which is placed on
 * any terrain) and the mapped line are sent, and
 * placementChecked is false.
 */
export function routeScene(route, peak, { placement = null, terrain = null } = {}) {
  if (!route || !peak) return { routeId: null, polyline: [], waypoints: [] };
  const pl = placement ?? routePlacement(route, peak, terrain);
  const checked = pl.checked === true;
  const lowest = Math.min(...pl.waypoints.map((w) => w.altMinM).filter(isNum));
  const ground = (p) => { const g = terrain ? terrain.elevationAt(p.x, p.y) : NaN; return isNum(g) ? g : (isNum(p.altM) ? p.altM : lowest); };
  const sent = pl.waypoints.filter((w) => (checked ? w.placed && w.sourcing !== 'unverified' : needsNoCheck(w)));
  const lines = pl.lines.filter((l) => checked || l.kind === 'mapped')
    .map((l) => ({ kind: l.kind, points: l.points.map((p) => [round(p.x, 4), round(p.y, 4), Math.round(ground(p))]) }));
  // Longest by distance, not by point count.
  const km = (l) => l.points.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - l.points[i - 1][0], p[1] - l.points[i - 1][1]) : 0), 0);
  const mapped = lines.filter((l) => l.kind === 'mapped').sort((a, b) => km(b) - km(a))[0] ?? null;
  const notSent = pl.waypoints.filter((w) => !sent.includes(w));
  return {
    routeId: route.id, peakId: peak.id, name: route.name,
    polyline: mapped ? mapped.points : [],
    waypoints: sent.map((p) => ({
      id: p.id, name: hostName(p), kind: p.kind, positionKm: [round(p.x, 4), round(p.y, 4)], altM: Math.round(p.altM),
      position: p.positionVerified ? 'verified' : p.sourcing === 'derived' ? 'derived' : 'unverified',
      placed: true, positionVerified: p.positionVerified, placement: p.sourcing,
    })),
    lines,
    linePlaced: mapped !== null,
    basis: pl.basis,
    ...(pl.mapped ? { lineSource: String(pl.mapped.source).slice(0, 300) } : {}),
    ...(pl.usesOsm ? { attribution: `${OSM_CREDIT} (ODbL)` } : {}),
    placementChecked: checked,
    notPlaced: notSent.map((w) => ({
      id: w.id, name: hostName(w), kind: w.kind, altM: isNum(w.altM) ? Math.round(w.altM) : null, // null: no height given
      reason: [w.sourcing === 'unverified' && 'position has no source',
        !w.placed ? w.reason : w.sourcing !== 'unverified' && 'not sent: this page could not check its position against the terrain'].filter(Boolean).join('; ').slice(0, 300),
    })),
  };
}

/**
 * `markers` message from the Live view's member rows (live-logic teamView). A marker is sent
 * as measured only when it is drawn at a reported fix; dead-reckoned ones are estimated, and so
 * is a sample one that rests on a waypoint whose position nobody could source.
 * sample is true for the scripted sample team and false for imported fixes.
 */
export function markersScene(team, { now, selectedMemberId = null } = {}) {
  const markers = [];
  for (const m of team ?? []) {
    if (!m.position || !isNum(m.position.xKm) || !isNum(m.position.yKm) || !isNum(m.position.altM)) continue;
    markers.push({
      id: m.id, label: String(m.label ?? m.name ?? m.id).slice(0, 64),
      positionKm: [round(m.position.xKm, 4), round(m.position.yKm, 4)], altM: Math.round(m.position.altM),
      estimated: m.position.estimated === true || m.position.restsOnUnverified === true,
      sample: m.sample === true, // the scripted sample team; false for imported fixes
      ...(m.progress?.lastFixTime ? { fixTime: m.progress.lastFixTime } : {}),
      selected: m.id === selectedMemberId,
    });
    if (markers.length >= LIMITS.markers) break;
  }
  // Members with no marker because their sample position rested on a waypoint that is not
  // placed on the terrain, or because the fix lies on a stretch with no placed line.
  const notShown = (team ?? []).filter((m) => (m.sampleWithheld && !m.position) || (m.position && !isNum(m.position.altM))).map((m) => ({
    id: m.id, label: String(m.name ?? m.id).slice(0, 64), // A marker needs a height, and none is made up for it.
    reason: m.sampleWithheld && !m.position ? String(m.sampleWithheld.text).slice(0, 300) : 'No height from tracker, so the position is not shown here.',
  })).slice(0, LIMITS.markers);
  return { time: typeof now === 'string' ? now : new Date(now).toISOString(), markers, ...(notShown.length ? { notShown } : {}) };
}

/**
 * `hazardCells` message from overlay cells (hazards-logic overlayCells). More cells than one
 * message may carry are thinned evenly and the basis text says so.
 */
export function hazardScene(cells, { cellKm, terrain = null } = {}) {
  const list = Array.isArray(cells) ? cells : [];
  const stride = Math.max(1, Math.ceil(list.length / LIMITS.hazardCells));
  const out = [];
  for (let i = 0; i < list.length; i += stride) {
    const c = list[i];
    const elev = terrain ? terrain.elevationAt(c.x, c.y) : NaN;
    if (!isNum(c.x) || !isNum(c.y) || !isNum(elev)) continue;
    // The level decides the outline at the host; the class, the fifth entry, decides the colour.
    const level = isNum(c.level) ? Math.min(1, Math.max(0, c.level)) : classLevel(c.kind);
    out.push(HAZARD_CLASSES.includes(c.kind) ? [c.x, c.y, elev, level, c.kind] : [c.x, c.y, elev, level]);
  }
  // Cells that all lost their altitude are not "none found".
  const lost = list.length > 0 && out.length === 0;
  return {
    status: lost ? 'failed' : 'ready', ...(lost ? { reason: 'no ground height could be read for the cells' } : {}),
    kind: 'terrain-geometry', cellSizeKm: isNum(cellKm) && cellKm > 0 ? cellKm : 0.0625,
    // The basis names the grid the cells were computed on (30 m, or a finer grid averaged to 30 m cells).
    basis: `${terrain ? basisFor(terrain) : HAZARD_BASIS}${stride > 1 ? `; every ${stride}th cell sent` : ''}`.slice(0, 300),
    cells: out,
  };
}

/**
 * `hazardCells` message without cells: 'working' while there is no answer (being computed, or the
 * layer is off), 'failed' when there cannot be one. Never 'ready': an empty 'ready' set says that
 * the ground was checked and none of it meets the limits.
 */
export const hazardStatusScene = (status, reason = '', route = null) => ({ ...hazardScene([], {}), status, ...(reason ? { reason: String(reason).slice(0, 200) } : {}), ...nothingCheckedFields(route) });
export const HAZARD_OFF_REASON = 'the Hazards layer is switched off';

/** What a page keeps of a hazardCells message (its own, or the scene page's) to say what is shown. */
export function hazardInfo(p) {
  const { sections, notChecked, estimated, straight } = p;
  return { sections, notChecked, estimated, straight, status: p.status ?? (p.cells.length ? 'ready' : 'working'), reason: p.reason ?? '', sent: p.cells.length, cellKm: p.cellSizeKm, basis: p.basis ?? '' };
}

/**
 * Refusals of the hazard cells by a 3D host. The protocol has no confirmation, so an `error`
 * message that names hazardCells is the only word a host can send back.
 *   onChange(text|null): the refusal in force.
 */
export function createHazardRefusals(onChange) {
  const held = new Map(); // host source -> what it said
  const tell = () => onChange([...held.values()][0] ?? null);
  const drop = (keep) => { const n = held.size; for (const k of [...held.keys()]) if (!keep(k)) held.delete(k); if (held.size !== n) tell(); };
  return {
    /** An `error` message. Sibling pages do not draw, so theirs do not count. */
    error(payload, source, role = null) {
      if (role === 'ui' || role === 'panel' || !/hazard[\s_-]?cells?/i.test(`${payload.code} ${payload.message}`)) return false;
      held.set(source, (payload.message || payload.code).slice(0, 200));
      tell();
      return true;
    },
    /** Call before cells are sent again: the answer to the last set says nothing about this one. */
    sending() { drop(() => false); },
    /** The hosts still present; one that has gone refuses nothing. */
    present(sources) { drop((k) => sources.includes(k)); },
  };
}

/** Sun for the scenario clock at the peak, as the protocol's `sun` value. */
export function sunForClock(now, peak) {
  const ms = Date.parse(now);
  if (!isNum(ms) || !peak) return null;
  const s = solarPosition(ms, peak.lat, peak.lon);
  return { azimuthDeg: round(s.azimuthDeg, 2), elevationDeg: round(s.elevationDeg, 2) };
}

const toCamera = (pose) => ({
  positionKm: [round(pose.position.xKm, 4), round(pose.position.yKm, 4)], altM: Math.round(pose.position.altM),
  targetKm: [round(pose.target.xKm, 4), round(pose.target.yKm, 4)], targetAltM: Math.round(pose.target.altM),
});

/** The protocol's `camera` value for the opening pose of a route (app/camera.js). */
export function openingCameraShared(route, peak, terrain = null, aspect = 1.6) {
  // Framed on what is placed. Without terrain nothing can be checked, so every waypoint counts.
  return toCamera(openingCamera(routePlacement(route, peak, terrain).placed, terrain, { aspect }));
}

/** Camera readout from the protocol's `camera` value: where it is and which way it looks. */
export function cameraReadout(camera) {
  if (!camera || !Array.isArray(camera.positionKm) || !Array.isArray(camera.targetKm)) return null;
  const dx = camera.targetKm[0] - camera.positionKm[0], dy = camera.targetKm[1] - camera.positionKm[1];
  const flat = Math.hypot(dx, dy);
  const bearingDeg = flat < 1e-6 ? 0 : ((Math.atan2(dx, dy) / DEG) % 360 + 360) % 360;
  return { xKm: camera.positionKm[0], yKm: camera.positionKm[1], altM: camera.altM, bearingDeg };
}

/**
 * Sends the scene a 3D host draws: the route when it changes, the team markers when the clock,
 * the fixes or the selection change, and the hazard cells when the Hazards layer or the route
 * changes. Nothing is sent unless isDriver() says this page has that job.
 *   send(type, payload): bridge.send.  teamView / hazardCellsFor: the Live view's own logic.
 *   loadTerrain(peakId) -> Promise<terrain|null>: asked for once per route, to decide which
 *     waypoints are placed on the terrain, and again while the Hazards layer is on.
 *   defer(fn): schedules a run (setTimeout in the browser; tests call it straight away).
 */
export function createScenePublisher({ store, send, isDriver, teamView, hazardCellsFor, loadTerrain, defer = (fn) => setTimeout(fn, 40) }) {
  const last = { route: null, markers: null, hazards: null };
  let markers = [];
  let covered = false; // the globe is open: no route, no team and no cells on the host's picture
  let teamHidden = false; // Replay and History are open: the sample team must not be taken for the people of a case
  let pending = false, stopped = false, hazardToken = 0;
  let announced = null, busy = null; // hazard keys said to be in work, and being worked out
  let viewScene = null; // the message of an open view that draws its own cells; it stands in for the layer's

  // The terrain decides which waypoints are placed, so it is loaded before the route and the
  // markers are sent. If it cannot be loaded only verified waypoints go out (routeScene).
  let placed = { routeId: null, placement: null, terrain: null };
  let placeToken = 0;
  async function placementFor(st) {
    if (placed.routeId === st.route.id) return placed;
    const token = ++placeToken;
    let terrain = st.terrain ?? null;
    if (!terrain) { try { terrain = await loadTerrain(st.peak.id); } catch (err) { console.warn('Scene: terrain for placing waypoints could not be loaded.', err); } }
    if (stopped || token !== placeToken) return null;
    placed = { routeId: st.route.id, placement: routePlacement(st.route, st.peak, terrain ?? null), terrain: terrain ?? null };
    // For this page's own views, which do not load the terrain inside a 3D host.
    if (!st.terrain) store.set({ scenePlacement: placed.placement });
    return placed;
  }

  function publishRoute(st, pl) {
    const payload = covered ? { routeId: null, polyline: [], waypoints: [] } : routeScene(st.route, st.peak, { placement: pl.placement, terrain: pl.terrain });
    const key = JSON.stringify(payload);
    if (key !== last.route && send('route', payload)) last.route = key;
  }

  function publishMarkers(st, pl) {
    let team = [];
    if (!teamHidden && !covered) try { team = teamView({ scenario: st.scenario, route: st.route, peak: st.peak, now: st.now, placement: pl.placement }); } catch (err) { console.warn('Scene: team positions could not be computed.', err); }
    const payload = markersScene(team, { now: st.now, selectedMemberId: st.selectedMemberId });
    markers = payload.markers;
    const key = JSON.stringify(payload);
    if (key !== last.markers && send('markers', payload)) last.markers = key;
  }

  const hazardKey = (st) => `${st.route.id}:${hazardsOn(st)}`;
  const hazardsOn = (st) => Boolean(st.layers?.hazards) && !covered;
  function sendHazards(payload, key) {
    if (send('hazardCells', payload)) { last.hazards = key; return payload; }
    // Refused by our own side of the bridge (too large, or not valid): the host is told that much.
    const failed = hazardStatusScene('failed', 'the hazard cells could not be sent', store.get().route);
    send('hazardCells', failed);
    last.hazards = key;
    return failed;
  }

  // Said before anything is loaded, so that an old set, or an empty one, is not taken for the answer.
  function announceHazards(st) {
    const key = hazardKey(st);
    if (viewScene || key === last.hazards || key === announced) return;
    announced = key;
    if (!hazardsOn(st)) return;
    send('hazardCells', hazardStatusScene('working', '', st.route));
    store.set({ hazardScene: { status: 'working' } });
  }

  async function publishHazards() {
    const st = store.get();
    if (!st.route || !st.peak) return;
    if (viewScene) { if (last.hazards !== 'view') sendHazards(viewScene, 'view'); return; }
    const key = hazardKey(st);
    if (key === last.hazards || key === busy) return;
    const token = ++hazardToken;
    busy = key;
    // The route is asked for again: a view that closes on a route change starts this for the old one.
    const current = () => {
      if (!stopped && token === hazardToken && !viewScene && isDriver() && hazardKey(store.get()) === key) return true;
      if (token === hazardToken) busy = null;
      return false;
    };
    // The layer is off: an empty set clears the host. Nothing has been checked and nothing has
    // failed, so it goes out as 'working', which no host can read as "no hazard".
    let payload = hazardStatusScene('working', HAZARD_OFF_REASON, st.route), counts = null;
    if (hazardsOn(st)) {
      try {
        const terrain = await loadTerrain(st.peak.id);
        await new Promise((done) => { defer(done); }); // a paint: the page says it is working
        if (!current()) return;
        if (!terrain) payload = hazardStatusScene('failed', `no terrain model could be loaded for ${st.peak.name}`, st.route);
        else {
          const out = hazardCellsFor(terrain, st.route, st.peak);
          counts = out.counts;
          const coverage = hazardCoverage(routePlacement(st.route, st.peak, terrain), { peakName: st.peak.name });
          payload = out.sampled === 0
            ? hazardStatusScene('failed', coverage.reason ?? 'no part of the line lies on the terrain, so no ground was checked', st.route)
            : { ...hazardScene(out.cells, { cellKm: out.cellKm, terrain }), ...coverageFields(coverage) };
        }
      } catch (err) {
        console.warn('Scene: hazard cells could not be computed.', err);
        payload = hazardStatusScene('failed', `the cells could not be computed (${err?.message ?? err})`, st.route);
      }
    }
    if (!current()) return;
    const sent = sendHazards(payload, key);
    busy = null;
    store.set({ hazardScene: hazardsOn(st) ? { ...hazardInfo(sent), counts } : null });
  }

  function run(force) {
    pending = false;
    if (stopped || !isDriver()) return;
    const st = store.get();
    if (!st.route || !st.peak || !st.scenario || !st.now) return;
    if (force) { last.route = last.markers = last.hazards = announced = busy = null; }
    announceHazards(st);
    // Nothing is worked out under the cover, so no terrain is loaded for it.
    const ready = covered ? { placement: null, terrain: null } : placed.routeId === st.route.id ? placed : null;
    const sendScene = (pl) => {
      if (!pl || stopped || !isDriver()) return;
      const now = store.get();
      if (now.route !== st.route) return; // another route was chosen while the terrain loaded
      publishRoute(now, pl);
      publishMarkers(now, pl);
    };
    const hazards = () => publishHazards().catch((err) => console.warn('Scene: hazard cells were not sent.', err));
    if (ready) { sendScene(ready); hazards(); return; }
    // First time on this route: the terrain is loaded to decide what is placed, then the route
    // and markers go out, then the hazard cells, in the order a host expects them.
    placementFor(st).then(sendScene).catch((err) => console.warn('Scene: the route was not sent.', err)).then(hazards);
  }

  const off = store.subscribe((st, prev) => {
    if (st.route === prev.route && st.now === prev.now && st.scenario === prev.scenario
      && st.selectedMemberId === prev.selectedMemberId && st.layers === prev.layers) return;
    if (!pending) { pending = true; defer(() => run(false)); }
  });

  return {
    /** Send everything again (this page has just become the one that sends scene data). */
    refresh() { run(true); },
    /**
     * Cells a view drew itself (overlayCells shape), sent in place of the Hazards layer's until
     * the view closes (null). terrain gives each cell its altitude. info: { status, reason } when
     * the view has no answer to give; without it the cells are the answer, even when there are none.
     */
    setViewCells(cells, terrain = null, info = null) {
      const { route, peak } = store.get();
      viewScene = cells === null ? null
        : info?.status && info.status !== 'ready' ? hazardStatusScene(info.status, info.reason, route)
          : { ...hazardScene(cells, { cellKm: cells[0]?.sizeKm, terrain }), ...coverageFields(hazardCoverage(routePlacement(route, peak, terrain), { peakName: peak.name })) };
      last.hazards = announced = busy = null;
      hazardToken += 1;
      if (cells === null) { run(false); return; }
      if (isDriver()) sendHazards(viewScene, 'view');
    },
    /** Takes the sample team off the host's picture (an empty set replaces the last one), or puts it back. */
    hideTeam(hidden) {
      if (teamHidden === Boolean(hidden)) return;
      teamHidden = Boolean(hidden);
      run(false);
    },
    /**
     * The globe covers the host's picture: an empty route, no markers and no cells (the answer of a
     * layer that is off) replace what was sent. Uncovered, everything goes out again.
     */
    cover(on) {
      if (covered === Boolean(on)) return;
      covered = Boolean(on);
      placeToken += 1; // a placement on its way must not send the route under the cover
      hazardToken += 1;
      last.route = last.markers = last.hazards = announced = busy = null;
      run(false);
    },
    /** The markers last computed, for matching a host pick to a member. */
    markers: () => markers,
    stop() { stopped = true; off(); },
  };
}

/**
 * Keeps the store's cloudLook ({ look, amount, baseM? } or null) and the host's cloud together
 * (unreal/EMBED.md, section 8a). The cloud goes back to the weather scenario ({}) when a scenario
 * is chosen here or by a peer. A height belongs to one peak, so it is dropped with the peak.
 * Nothing is sent before the reader has set a look. Returns a function that stops.
 */
export function syncCloudLook({ store, send }) {
  return store.subscribe((st, prev) => {
    const own = st.cloudLook ?? null, before = prev.cloudLook ?? null;
    if (own && own === before) {
      if (st.weatherScenario !== prev.weatherScenario) { store.set({ cloudLook: null }); return; }
      if (st.peak !== prev.peak && own.baseM !== undefined) { store.set({ cloudLook: { look: own.look, amount: own.amount } }); return; }
    }
    if (own !== before) send('cloudLook', own ?? {});
  });
}

/** The marker nearest a picked point, when one lies within maxKm of it. */
export function markerNear(markers, xKm, yKm, maxKm = 0.2) {
  let best = null, bestD = maxKm;
  for (const m of markers ?? []) {
    const d = Math.hypot(m.positionKm[0] - xKm, m.positionKm[1] - yKm);
    if (d <= bestD) { best = m; bestD = d; }
  }
  return best;
}

const sameCamera = (a, b) => Boolean(a && b) && JSON.stringify(a) === JSON.stringify(b);

/**
 * Stand-in for createTerrainView in an embedded page. Same interface, no canvas: the element it
 * adds is the transparent viewport hole the host's 3D view shows through. Camera and sun set by
 * a view go to the store (and from there to the host); the camera read back is the store's,
 * which the host's cameraChanged also writes; a host pick reaches onPick listeners.
 *   store: the app store.  onHole(element|null): the hole appeared or went away.
 *   onHazardCells(cells|null, info): the view drew its own hazard cells, or (null) has closed.
 *   onPickSource(fn) -> unsubscribe: registers fn for host picks { xKm, yKm, altM }.
 */
export function createEmbeddedView(container, { terrain = null, route = null, peak = null } = {}, { store, embed, onHole = () => {}, onPickSource = () => () => {}, onHazardCells = () => {} }) {
  if (!container) throw new TypeError('createEmbeddedView: container element is required');
  const doc = container.ownerDocument;
  const root = doc.createElement('div');
  root.className = 'tv tv--hole';
  root.dataset.viewportHole = embed.mode;
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', `The 3D host shows ${peak?.name ?? 'the mountain'} here. This page sends it the route, team markers and hazard cells.`);
  const note = doc.createElement('p');
  note.className = 'tv__hole-note';
  note.textContent = 'Terrain is drawn by the 3D host in this area.';
  root.append(note);
  container.append(root);
  onHole(root);

  // Waypoints this page may point the host's camera at: those placed on the terrain. The page
  // that sends the scene checks them against the terrain and leaves the result in the store
  // (scenePlacement); until then, and on a page with no terrain, only what needs no check counts.
  const placedNow = () => {
    if (!route || !peak) return [];
    const sp = store.get().scenePlacement;
    const pl = sp && sp.routeId === route.id ? sp : routePlacement(route, peak, terrain);
    return pl.checked ? pl.placed : pl.waypoints.filter(needsNoCheck);
  };
  const pickListeners = new Set();
  let standing = null; // the camera value last set by "stand here", while the store still holds it
  const aspect = () => {
    const r = root.getBoundingClientRect?.();
    return r && r.width > 0 && r.height > 0 ? r.width / r.height : 1.6;
  };
  const offPick = onPickSource((p) => {
    for (const fn of [...pickListeners]) {
      try { fn({ type: 'terrain', xKm: p.xKm, yKm: p.yKm, elevM: p.altM, elevRangeM: null, fromHost: true }); } catch (err) { console.warn('pick listener failed', err); }
    }
  });
  const noop = () => {};
  return {
    webgl: true, embedded: true, hasTerrain: false,
    setLayers: noop, setMarkers: noop, setWind: noop, resize: noop,
    // Cells a view draws itself (the Hazards tab's own selection) go to the host in its place.
    // info: { status: 'working' | 'failed', reason } when the view has no cells to give.
    setHazardCells(cells, info = null) { onHazardCells(Array.isArray(cells) ? cells : (cells?.cells ?? []), info); },
    setCamera(opts = {}) {
      let pose;
      const poly = placedNow();
      if (opts.preset === 'standHere' && !poly.some((p) => p.id === (opts.waypointId ?? poly[0]?.id))) return;
      if (opts.preset === 'standHere') pose = standingCamera(poly, opts.waypointId ?? poly[0]?.id, terrain, { bearingDeg: opts.bearingDeg ?? null });
      else if (opts.position && opts.target) pose = { position: opts.position, target: opts.target };
      else pose = openingCamera(poly, terrain, { aspect: aspect() });
      if (!pose) return;
      const camera = toCamera(pose);
      standing = opts.preset === 'standHere' ? camera : null;
      store.set({ camera });
    },
    setSun({ azimuthDeg, elevationDeg } = {}) {
      if (!isNum(azimuthDeg) || !isNum(elevationDeg)) return;
      const cur = store.get().sun;
      const sun = { azimuthDeg: round(azimuthDeg, 2), elevationDeg: round(elevationDeg, 2) };
      if (!cur || cur.azimuthDeg !== sun.azimuthDeg || cur.elevationDeg !== sun.elevationDeg) store.set({ sun });
    },
    flyTo(id) {
      const w = placedNow().find((p) => p.id === id);
      if (!w) return false;
      // Look at the point from 2.4 km back along the present viewing direction.
      const cur = cameraReadout(store.get().camera);
      const b = (cur?.bearingDeg ?? 0) * DEG;
      store.set({ camera: toCamera({
        position: { xKm: w.x - Math.sin(b) * 2.2, yKm: w.y - Math.cos(b) * 2.2, altM: w.altM + 1000 },
        target: { xKm: w.x, yKm: w.y, altM: w.altM },
      }) });
      standing = null;
      return true;
    },
    onPick(fn) {
      if (typeof fn !== 'function') throw new TypeError('onPick needs a function');
      pickListeners.add(fn);
      return () => pickListeners.delete(fn);
    },
    pickAt: () => null,
    getCamera() {
      const st = store.get();
      const cam = cameraReadout(st.camera);
      if (!cam) return null;
      return { mode: sameCamera(st.camera, standing) ? 'look' : 'orbit', ...cam, sun: st.sun ? { ...st.sun } : null, fromHost: true };
    },
    routeInView: () => null,
    setFurniture() {}, // the host draws the picture and knows its own layout
    dispose() {
      onHazardCells(null);
      offPick();
      pickListeners.clear();
      onHole(null);
      root.remove();
    },
  };
}

export { PANELS };
