// The flyover of the 3D view and what can be taken away from it: a bar with "Circle the peak" and
// "Follow the route", and a panel to save a picture, save a video or copy a link. The paths are in
// ../flyover-path.js, the pictures in ../capture.js, the links in ../share.js.

import { el, fill, fmtRange } from '../ui.js';
import { icon, layout, onLayout, segments } from '../glass.js';
import { looksIllustrative } from '../weather-play.js';
import { freeFrame } from '../camera.js';
import { followParts, followPath, circlePath, easeAlong, timeAlong, aim, approach, passingAt, madeAt, FLY } from '../flyover-path.js';
import { createHostFlight, posesOf, flightProblem, wayAt, FLIGHT, HOST_WORDS } from '../flight.js';
import * as C from '../capture.js';
import * as G from '../gpx.js';
import { summitKm } from '../../core/routes.js';
import { shareHash, shortHash, SHORT_LOSES, placeOf, SAVE_BLOCKED, SAVE_UNSURE } from '../share.js';

const SPEEDS = [0.5, 1, 2];
const HOST_HZ = 20; // camera messages a second to a 3D host that does not fly by itself: it puts its camera at each one at once
let leftOpen = null; // the flyover that was open in a 3D host when the view was last closed, for a word about it
const BLEND_S = 2.4;
const DEG = Math.PI / 180;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const speedText = (v) => `${v}\u00d7`;
const clampShare = (v) => Math.min(1, Math.max(0, v));

const GLYPHS = {
  play: '<path d="M8 5.5v13l10.5-6.5Z" fill="currentColor"/>', pause: '<path d="M8 5.5v13M16 5.5v13" stroke-width="3.4"/>',
  share: '<path d="M12 15V4M8 7.5 12 3.8l4 3.7M6 11.5v8h12v-8"/>', prev: '<path d="m14.5 6-6 6 6 6"/>', next: '<path d="m9.5 6 6 6-6 6"/>',
};
function glyph(name, size = 18) { const n = icon('close', size); n.innerHTML = GLYPHS[name]; return n; }

/** The camera stands further back where the picture is narrow, and nearer where the lens is wide. tanHalfW: tangent of half the width. */
const closerFor = (tanHalfW) => Math.min(1.8, Math.max(0.7, Math.sqrt(0.5 / tanHalfW)));

/**
 * createFlyover({ root, view, store, peak, route, terrain, placement, embedded, loadTerrain, overRow, getMinutes, getStandId, getRouteLine, onOpen, reframe })
 *   overRow(): the row over the phone's sheet, where its two buttons stand.
 *   placementFor(terrain): core routePlacement for this route. onOpen(open): panels fold away or come back.
 * reframe(): what lies over the picture has changed. Returns { bar, chips, trackNote, stop() }.
 */
export function createFlyover({ root, view, store, peak, route, terrain, placement, embedded, light, hostFlight = null, loadTerrain, placementFor, overRow, getMinutes, getStandId, getRouteLine, onOpen = () => {}, reframe = () => {} }) {
  const off = [];
  const quietMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  const still = () => quietMedia?.matches === true;
  const s = {
    open: false, mode: 'circle', part: 0, speed: 1, path: null, key: '', t: 0, v: 0, playing: false, away: true, blend: null, ended: false,
    ground: terrain, placement, parts: followParts(placement), raf: 0, last: 0, names: '', said: '', sent: 0, sending: false, step: -1, busy: false, stopped: false,
  };
  const mapped = s.parts.length > 0;
  if (mapped) s.mode = 'follow';

  // ---------- the bar ----------
  const modeButtons = () => [['circle', 'Circle the peak'], ['follow', 'Follow the route']].map(([id, label]) => el('button', { type: 'button', class: 'glass-tab', 'data-fly': id, disabled: id === 'follow' && !mapped, 'aria-describedby': id === 'follow' && !mapped ? 'fly-why' : null, onClick: () => setMode(id) }, label));
  const speedButtons = () => SPEEDS.map((v) => el('button', { type: 'button', class: 'glass-tab', 'data-speed': String(v), 'aria-label': `Speed ${v} times`, onClick: () => setSpeed(v) }, speedText(v)));
  const modeSeg = el('div', { class: 'seg seg--line fly__mode', role: 'group', 'aria-label': 'Flyover' }, modeButtons());
  const speedSeg = el('div', { class: 'seg seg--line fly__speed', role: 'group', 'aria-label': 'Speed' }, speedButtons());
  const play = el('button', { type: 'button', class: 'glass-button-primary fly__play', onClick: () => toggle() });
  const prev = el('button', { type: 'button', class: 'glass-button fly__step', 'aria-label': 'Previous view', onClick: () => stepTo(s.step - 1) }, glyph('prev'));
  const next = el('button', { type: 'button', class: 'glass-button fly__step', 'aria-label': 'Next view', onClick: () => stepTo(s.step + 1) }, glyph('next'));
  const scrub = el('input', { type: 'range', class: 'range fly__scrub', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Place in the flyover' });
  const time = el('span', { class: 'fly__time num' });
  const piece = el('button', { type: 'button', class: 'glass-button fly__piece', hidden: true, onClick: () => { setPart(s.part ? 0 : 1); if (!still()) start(); else stepTo(0); } });
  const share = el('button', { type: 'button', class: 'glass-button fly__share', 'aria-expanded': 'false', 'aria-label': 'Save or share', 'aria-controls': 'fly-share', onClick: () => (panel.hidden ? openShare() : closeShare(true)) }, glyph('share'), el('span', { class: 'fly__sharelong' }, 'Save or share'), el('span', { class: 'fly__shareshort', 'aria-hidden': 'true' }, 'Share'));
  const done = el('button', { type: 'button', class: 'glass-button fly__done', onClick: () => close(true) }, 'Done');
  const say = el('p', { class: 'fly__say', role: 'status' });
  const ended = el('p', { class: 'fine fly__ended', role: 'status', hidden: true });
  const why = el('p', { class: 'fine fly__why', id: 'fly-why', hidden: mapped }, 'No mapped line for this route');
  // Always in view while the panels are away, on a phone too, where the strip goes with the sheet.
  const notes = el('p', { class: 'fine fly__notes' }, [C.NOT_A_PHOTO, C.SNOW_NOTE, C.NOT_FOR_NAVIGATION, mapped && '\u00a9\u00a0OpenStreetMap\u00a0contributors', ...(view.drawn?.().warnings ?? [])].filter(Boolean).join(' \u00b7 '));
  const well = el('div', { class: 'fly__well' },
    el('div', { class: 'fly__row fly__row--top' }, modeSeg, speedSeg, piece, share, done),
    el('div', { class: 'fly__row fly__row--play' }, play, prev, next, scrub, time),
    ended, why, say, notes);
  const bar = el('section', { class: 'fly', 'aria-label': 'Flyover' }, well);
  // A track of the user's own over the terrain says what it is for as long as it is there.
  const trackNote = el('div', { class: 'glass-plate fly-track', hidden: true }, el('span', { class: 'glass-label-safety' }, G.IMPORT_LABEL),
    el('button', { type: 'button', class: 'glass-button', 'aria-label': 'Remove the imported track', onClick: () => gpx.remove() }, 'Remove'));
  const dock = el('div', { class: 'fly-dock' }, bar);
  const flyChip = el('button', { type: 'button', class: 'glass-chip fly-chip', onClick: () => { open(); play.hidden ? next.focus() : play.focus(); } }, glyph('play', 16), 'Fly');
  const shareChip = el('button', { type: 'button', class: 'glass-chip fly-chip', 'aria-controls': 'fly-share', onClick: () => openShare() }, glyph('share', 16), 'Share');
  const chips = el('div', { class: 'fly-chips' }, flyChip, shareChip);
  root.append(dock);

  // ---------- the path ----------
  const secondsOf = () => (s.mode === 'circle' ? FLY.circleSeconds : Math.min(FLY.maxSeconds, Math.max(FLY.minSeconds, Math.round(s.parts[s.part].lengthKm * FLY.secondsPerKm))));
  const fovDeg = () => { const b = root.getBoundingClientRect(); return embedded && !flies() ? 2 * Math.atan(b.height / b.width) / DEG : FLIGHT.fovDeg; }; // a host's own lens is 90 degrees wide; for a flight it takes the page's
  // In a 3D host that flies by itself: the path goes out once, and the host says where it is on it.
  const flies = () => embedded && hostFlight !== null && store.get().hostFlies === true && !still();
  const hosted = createHostFlight({ send: (p) => hostFlight?.send(p) ?? false, hosts: (id) => hostFlight?.hosts(id) ?? [], holds: (on) => hostFlight?.holds(on), onChange: () => fromHost() });
  const seen = (e) => e && e.isConnected && !e.hidden;
  let frameNow = null;
  function measure() {
    const b = root.getBoundingClientRect();
    const over = [...document.querySelectorAll('.topbar > .glass'), root.querySelector('.strip'), root.querySelector('.wplay'), bar, panel].filter(seen).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    frameNow = { insets: freeFrame(b, over, { minShare: 0.2 }), aspect: b.width / b.height, fovDeg: fovDeg() };
  }
  const summitPoint = () => { const w = s.placement.waypoints.at(-1); return w?.placed ? { x: w.x, y: w.y, altM: w.altM } : { ...summitKm(peak), altM: peak.elevationM }; };
  function pathFor(mode, part, closer, fromDeg) {
    return mode === 'follow' ? followPath(s.parts[part], s.ground, { closer }) : circlePath(summitPoint(), s.ground, { closer, fromDeg });
  }
  const bearingNow = () => { const c = view.getCamera?.(), p = summitPoint(); return c && c.mode === 'orbit' ? Math.atan2(c.xKm - p.x, c.yKm - p.y) / DEG : 200; };
  function ensurePath() {
    measure();
    const closer = closerFor(Math.tan(frameNow.fovDeg * DEG / 2) * frameNow.aspect), key = `${s.mode}|${s.part}|${closer.toFixed(1)}|${s.ground ? 1 : 0}`;
    if (s.key === key && s.path) return;
    s.path = pathFor(s.mode, s.part, closer, s.path?.kind === 'circle' && s.t > 0 && s.mode === 'circle' ? s.path.at(0).fromDeg : bearingNow());
    s.key = key;
  }
  const spot = () => s.path.at(hosted.active ? wayAt(s.path, s.t) : easeAlong(s.t, s.path.seconds));
  const poseNow = () => aim(spot(), frameNow);
  function put(pose, force = false) {
    if (!embedded) { view.setPose(pose); return; }
    const now = performance.now();
    if (!force && now - s.sent < 1000 / HOST_HZ) return;
    s.sent = now; s.sending = true;
    try { view.setCamera({ position: pose.position, target: pose.target }); } finally { s.sending = false; }
  }

  // ---------- playing ----------
  function open() {
    if (s.open) return;
    s.open = true;
    ended.hidden = true;
    root.classList.add('is-flying');
    onOpen(true);
    placeNote();
    show();
  }
  function close(refocus = false) {
    if (!s.open) return;
    endHosted(); pause(true);
    s.open = false; s.t = 0; s.ended = false; s.path = null; s.key = ''; s.step = -1; s.away = true;
    root.classList.remove('is-flying');
    view.setFlight?.(null); s.names = '';
    onOpen(false);
    placeNote();
    show();
    if (refocus) (layout() === 'desk' ? play : flyChip).focus();
  }
  function setMode(id) {
    if (s.mode === id || (id === 'follow' && !mapped)) return;
    const was = s.playing;
    endHosted(); pause(true);
    Object.assign(s, { mode: id, part: 0, t: 0, ended: false, path: null, key: '', away: true, step: -1 });
    show();
    if (was) start(); else if (s.open && still()) stepTo(0);
  }
  function setPart(i) { endHosted(); pause(true); Object.assign(s, { part: i, t: 0, ended: false, path: null, key: '', away: true, step: -1 }); show(); }
  function setSpeed(v) { s.speed = v; hosted.speed(v); show(); }
  async function readyGround() {
    // A page inside a 3D host loads no terrain of its own until something needs it. This does: the camera must not go through the ground.
    if (s.ground || !embedded) return true;
    s.busy = true; tell('Loading the terrain, so that the camera stays above it\u2026');
    const t = await loadTerrain().catch(() => null);
    s.busy = false;
    if (s.stopped || !s.open) return false;
    if (!t) { tell('The flyover needs the elevation model, which could not be loaded.'); return false; }
    s.ground = t; s.placement = placementFor(t); s.parts = followParts(s.placement);
    return true;
  }
  async function start() {
    if (still()) { open(); if (await readyGround()) stepTo(Math.max(0, s.step)); return; }
    if (s.busy) return;
    closeShare();
    open();
    if (!await readyGround()) return;
    if (flies()) { flyHosted('play'); return; }
    if (hosted.active) { endHosted(); s.path = null; s.key = ''; s.away = true; } // a host has come that has to be led pose by pose
    if (s.ended || s.t >= 1) { s.t = 0; s.ended = false; s.away = true; if (s.mode === 'circle') { s.path = null; s.key = ''; } }
    ensurePath();
    if (s.away) { s.blend = { way: approach(view.getPose?.() ?? hostPose() ?? poseNow(), poseNow(), s.ground), k: 0 }; s.away = false; s.v = 0; }
    s.playing = true; s.last = 0;
    if (!s.raf) s.raf = requestAnimationFrame(tick);
    show();
  }
  const hostPose = () => { const c = store.get().camera; return c ? { position: { xKm: c.positionKm[0], yKm: c.positionKm[1], altM: c.altM }, target: { xKm: c.targetKm[0], yKm: c.targetKm[1], altM: c.targetAltM } } : null; };
  /** Sends the path to the host, or tells the one it has to go on. action: 'play', or 'pause' to wait at fromT (seconds). */
  function flyHosted(action, fromT = null) {
    if (hosted.active) { if (fromT !== null) hosted.seek(fromT); else hosted.play(); return; }
    s.path = null; s.key = ''; ensurePath();
    const poses = posesOf(s.path, frameNow), problem = flightProblem(s.path, frameNow, poses, s.ground);
    if (problem) { console.warn(`Flyover not sent to the 3D host: ${problem}.`); tell(HOST_WORDS.unchecked); return; }
    hosted.start({ name: `${s.mode}-${route.id}${s.part ? `-${s.part + 1}` : ''}`, peakId: peak.id, peakName: peak.name, closed: s.path.closed, poses, speed: s.speed, action, fromT: fromT ?? 0 });
  }
  function endHosted() { if (!hosted.active) return; hosted.stop(); s.playing = false; s.ended = false; cancelAnimationFrame(s.raf); s.raf = 0; }
  /** The host's word, or this page's own guess between two of them, on the screen. */
  function fromHost() {
    if (s.stopped || !hosted.active || !s.path) return;
    Object.assign(s, { t: hosted.time / hosted.seconds, playing: hosted.state === 'playing', ended: hosted.ended, away: false, blend: null, v: 0 });
    words(); show();
    if (s.playing && !s.raf) s.raf = requestAnimationFrame(hostTick);
  }
  function hostTick() {
    s.raf = 0;
    if (s.stopped || !hosted.active || hosted.state !== 'playing') return;
    if (!hosted.watch()) s.t = hosted.time / hosted.seconds;
    words();
    s.raf = requestAnimationFrame(hostTick);
  }
  /** now: stop where it is. Otherwise it slows to a stop over about half a second. */
  function pause(now = false) {
    if (hosted.active) { hosted.pause(); return; }
    if (!s.playing && !s.blend && !s.raf) return;
    s.playing = false;
    if (now || s.blend) { if (s.blend) s.away = true; s.blend = null; s.v = 0; cancelAnimationFrame(s.raf); s.raf = 0; }
    show();
  }
  const toggle = () => (s.playing ? pause() : start());
  function tick(now) {
    s.raf = 0;
    if (s.stopped || !s.open) return;
    // A long gap between frames (a slow machine, a covered page) slows the flight; it never makes it leap.
    const dt = s.last ? Math.min(0.12, (now - s.last) / 1000) : 1 / 60;
    s.last = now;
    if (s.blend) {
      s.blend.k += dt / BLEND_S;
      put(s.blend.way(clampShare(s.blend.k)), s.blend.k >= 1);
      if (s.blend.k >= 1) s.blend = null;
    } else {
      s.v += ((s.playing ? s.speed : 0) - s.v) * (1 - Math.exp(-dt / 0.28));
      if (!s.playing && s.v < 0.02) s.v = 0;
      s.t = Math.min(1, s.t + s.v * dt / s.path.seconds);
      if (s.t >= 1) { s.ended = true; s.playing = false; s.v = 0; }
      put(poseNow(), s.ended);
    }
    words();
    if (s.playing || s.blend || s.v > 0) s.raf = requestAnimationFrame(tick); else show();
  }
  let seekAt = 0, seekLater = 0;
  scrub.addEventListener('input', async () => {
    const t = Number(scrub.value) / 1000;
    if (flies()) {
      if (!await readyGround()) return;
      // Ten places a second are enough while the handle is dragged; the last one always goes.
      const go = () => { seekAt = performance.now(); const now = Number(scrub.value) / 1000; if (!s.stopped && s.open) flyHosted('pause', now * (hosted.active ? hosted.seconds : secondsOf())); };
      clearTimeout(seekLater);
      if (performance.now() - seekAt > 100) go(); else seekLater = setTimeout(go, 100);
      return;
    }
    pause(true); s.playing = false;
    if (!await readyGround()) return;
    ensurePath();
    Object.assign(s, { t, ended: t >= 1, away: false, v: 0 });
    put(poseNow());
    words(); show();
  });

  // Reduced motion: the same path as a few still views, moved between by hand.
  async function stepTo(i) {
    open();
    endHosted();
    if (!await readyGround()) return;
    ensurePath();
    const stops = s.path.stops, n = stops.length;
    s.step = Math.min(n - 1, Math.max(0, i));
    s.t = timeAlong(stops[s.step].u, s.path.seconds);
    if (stops[s.step].u >= 1) s.t = 1;
    s.ended = s.t >= 1; s.away = false;
    put(poseNow(), true);
    show(); words();
    const st = stops[s.step], pass = s.path.passes.find((p) => p.id === st.passId);
    tell(`View ${s.step + 1} of ${n}. ${pass ? `${passText(pass)}${madeText(s.path, pass.sKm, true)}` : /[.!?]$/.test(st.text) ? st.text : `${st.text}.`}`);
  }

  // ---------- what is said ----------
  const passText = (p) => `${p.name} \u00b7 ${fmtRange(p.altMinM, p.altMaxM)} m \u00b7 ${p.status}${p.offKm > FLY.sayOffKm ? ` \u00b7 ${Math.round(p.offKm * 100) * 10} m from the line` : ''}`;
  // How the stretch under the camera was drawn. Beside a camp only an estimated one says so: that line is long already.
  const madeText = (p, km, beside = false) => { const q = p.kind === 'follow' ? madeAt(p, km) : null; return q && (!beside || q.kind === 'estimated') ? `${beside ? '.' : ''} ${q.flying}` : ''; };
  function tell(text) { if (s.said !== text) { s.said = text; say.textContent = text; } }
  function words() {
    if (!s.path) return;
    const p = s.path, at = spot(), km = at.sKm;
    scrub.value = String(Math.round(s.t * 1000));
    time.textContent = `${clock(s.t * p.seconds)} / ${clock(p.seconds)}`;
    scrub.setAttribute('aria-valuetext', p.kind === 'follow' ? `${km.toFixed(1)} of ${p.lengthKm.toFixed(1)} km along the mapped line` : `${Math.round(s.t * 100)} percent of the way round`);
    const pass = p.kind === 'follow' ? passingAt(p.passes, km) : null;
    const names = [summitId, ...(p.kind === 'follow' ? p.passes.filter((q) => Math.abs(q.sKm - km) < 0.7).map((q) => q.id) : [])].filter(Boolean);
    if (names.join() !== s.names) { s.names = names.join(); view.setFlight?.(names); }
    if (hosted.words) { tell(hosted.words); return; }
    if (still()) return;
    const part = p.kind === 'follow' && s.parts.length > 1 ? `Piece ${s.part + 1} of ${s.parts.length}. ` : '';
    tell(s.ended ? p.endText : p.kind === 'circle' ? (hosted.active ? 'Round the summit, clockwise, until you stop it.' : 'One turn round the summit, clockwise.') : s.t < 0.07 ? `${part}${p.startText}` : pass ? `${passText(pass)}${madeText(p, km, true)}` : `${part}Following the mapped line, ${p.lengthKm.toFixed(1)} km.${madeText(p, km)}`);
  }
  const summitId = placement.waypoints.at(-1)?.id ?? null;

  function show() {
    const quiet = still(), hostGone = embedded && store.get().viewerPresent !== true;
    dock.hidden = (hostGone && !s.open) || view.webgl === false || (!embedded && !terrain);
    chips.hidden = dock.hidden;
    // At rest it is a small control on the terrain, so a plate; while flying it is the one panel, so glass.
    bar.classList.toggle('glass', s.open); bar.classList.toggle('glass-plate', !s.open);
    well.classList.toggle('glass-well-thick', s.open);
    for (const b of root.querySelectorAll('[data-fly]')) b.setAttribute('aria-pressed', String(b.dataset.fly === s.mode));
    for (const b of root.querySelectorAll('[data-speed]')) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === s.speed));
    const label = quiet ? 'Step through' : s.playing ? 'Pause' : s.open && s.t > 0 && !s.ended ? 'Play' : s.ended ? 'Play again' : 'Play';
    if (play.dataset.label !== label) { play.dataset.label = label; fill(play, glyph(s.playing ? 'pause' : 'play'), el('span', {}, label)); }
    // Without motion the same button opens the steps, and then gives way to them.
    play.hidden = quiet && s.open;
    play.disabled = scrub.disabled = hostGone;
    prev.hidden = next.hidden = !(quiet && s.open);
    prev.disabled = s.step <= 0; next.disabled = s.path ? s.step >= s.path.stops.length - 1 : false;
    for (const n of [scrub, time, speedSeg]) n.hidden = !s.open || quiet;
    for (const n of [say, notes, done]) n.hidden = !s.open;
    piece.hidden = !(s.open && s.mode === 'follow' && s.parts.length > 1);
    piece.textContent = s.part ? 'Fly piece 1' : 'Fly piece 2';
    piece.classList.toggle('is-next', s.ended && s.part === 0);
    why.hidden = mapped;
    if (s.open && !s.path && !s.busy) { scrub.value = '0'; time.textContent = ''; tell(s.mode === 'follow' ? s.parts[s.part].startText : 'One turn round the summit, clockwise.'); }
    video.show();
  }

  // ---------- save or share ----------
  const place = placeOf(window);
  const save = { shape: '16x9', withRoute: true, win: null, job: null, url: { picture: null, video: null } };
  const shapeSeg = () => el('div', { class: 'seg seg--line', role: 'group', 'aria-label': 'Shape' }, C.SHAPES.map((q) => el('button', { type: 'button', class: 'glass-tab', 'data-shape': q.id, 'aria-label': `${q.label}, ${q.ratio}`, onClick: () => { save.shape = q.id; showShape(); } }, `${q.label} ${q.ratio}`)));
  function showShape() { for (const b of panel.querySelectorAll('[data-shape]')) b.setAttribute('aria-pressed', String(b.dataset.shape === save.shape)); if (embedded || !terrain) return; picture.show(); video.show(); }
  const blockedNote = (id) => el('p', { class: 'fly-share__blocked', id, hidden: place.save !== 'no' }, SAVE_BLOCKED);
  const fileName = (kind, ext) => `summit8000-${peak.id}${kind ? `-${kind}` : ''}-${save.shape}.${ext}`;
  function keep(kind, blob) { if (save.url[kind]) URL.revokeObjectURL(save.url[kind]); save.url[kind] = URL.createObjectURL(blob); return save.url[kind]; }
  function hand(blob, name, facts) {
    if (place.save === 'no') return `${facts} ${SAVE_BLOCKED}`;
    C.handToBrowser(blob, name);
    return place.save === 'unsure' ? `${facts} ${SAVE_UNSURE}` : `Saved to your downloads. ${facts}`;
  }
  // A look or a play of weather is said on whatever is saved while it is in force.
  const drawnNow = () => ({ ...view.drawn(), look: view.drawn().look || looksIllustrative(store.get()) });
  const wordsFor = (withRoute) => C.captionWords({ peak, route, terrain, placement, withRoute, drawn: drawnNow() });

  // How the light is now, where a picture is about to be taken; it changes only when a light is pressed.
  const lightNotes = [];
  const lightPart = () => [el('h3', { class: 'fl-h' }, 'Light'), light.row()];
  /** The button that takes the picture, with what is to be said of the light right over it. */
  const goPart = (...buttons) => { const note = el('p', { class: 'fly-share__blocked fly-share__light', role: 'status' }); lightNotes.push(note); return el('div', { class: 'fly-share__go' }, note, buttons); };
  function lightChanged() {
    const text = light.warning();
    for (const n of lightNotes) { n.hidden = !text; if (n.textContent !== (text ?? '')) n.textContent = text ?? ''; }
  }

  const picture = (() => {
    const status = el('p', { class: 'fine', role: 'status' }), size = el('p', { class: 'fine' });
    const out = el('figure', { class: 'fly-share__out', hidden: true });
    const go = el('button', { type: 'button', class: 'glass-button-primary', 'data-save': 'picture', 'aria-describedby': 'fly-block-pic' }, place.save === 'no' ? 'Show the picture here' : 'Save picture');
    const routeBtn = el('button', { type: 'button', class: 'glass-chip fly-share__route', 'aria-pressed': 'true', onClick: () => { save.withRoute = !save.withRoute; me.show(); } }, 'Route and camps');
    go.addEventListener('click', async () => {
      go.disabled = true; status.textContent = 'Drawing the picture\u2026';
      await new Promise((r) => setTimeout(r, 30)); // the words are on screen before the work starts
      try {
        const shape = C.shapeOf(save.shape);
        const r = await C.takePicture(view, { shape, words: wordsFor(save.withRoute), placement, withRoute: save.withRoute, win: save.win });
        if (s.stopped) return;
        const img = el('img', { src: keep('picture', r.blob), alt: `${peak.name} as saved, ${shape.ratio}`, class: 'fly-share__img' });
        // A page that may not show such an address may still show the picture written out.
        img.addEventListener('error', () => { const f = new FileReader(); f.onload = () => { img.src = f.result; }; f.readAsDataURL(r.blob); }, { once: true });
        fill(out, img, el('figcaption', { class: 'fine' }, 'You can also press and hold the picture, or right-click it, to keep it.'));
        out.hidden = false;
        status.textContent = hand(r.blob, fileName('', 'jpg'), `${r.width} \u00d7 ${r.height}, JPEG, ${C.sizeText(r.blob.size)}.`);
        out.scrollIntoView({ block: 'nearest' });
      } catch (err) { status.textContent = `The picture could not be made: ${err?.message ?? err}. Try another shape.`; } finally { go.disabled = false; }
    });
    const me = {
      pane: el('div', { class: 'fly-share__pane' }, shapeSeg(), el('div', { class: 'fly__row' }, routeBtn), lightPart(), size, blockedNote('fly-block-pic'), goPart(go), status, out),
      show() {
        routeBtn.setAttribute('aria-pressed', String(save.withRoute));
        const [a] = C.sizesFor(C.measurer(), C.shapeOf(save.shape), 'picture', wordsFor(save.withRoute));
        go.disabled = !a;
        size.textContent = a ? `Up to ${a[0]} \u00d7 ${a[1]}. Name, height, light, credits and notes are written on it.` : 'The words this picture has to carry cannot be read in this shape.';
      },
    };
    return me;
  })();

  const video = (() => {
    const types = embedded ? [] : C.recordTypes();
    const facts = el('p', { class: 'fine', 'data-video': 'facts' }), status = el('p', { class: 'fine', role: 'status' });
    const out = el('figure', { class: 'fly-share__out', hidden: true });
    const bar1 = el('progress', { class: 'fly-share__bar', max: 100, value: 0, hidden: true, 'aria-label': 'Recording' });
    const left = el('p', { class: 'fine', hidden: true });
    const cancel = el('button', { type: 'button', class: 'glass-button', hidden: true, onClick: () => save.job?.abort('cancelled') }, 'Cancel');
    const go = el('button', { type: 'button', class: 'glass-button-primary', 'data-save': 'video', 'aria-describedby': 'fly-block-vid', onClick: () => record() }, place.save === 'no' ? 'Record and show it here' : 'Record video');
    const choices = el('div', { class: 'fly-share__choices' });
    const seconds = () => secondsOf() / s.speed;
    async function record() {
      closeResult();
      pause(true);
      const shape = C.shapeOf(save.shape), words = wordsFor(true), job = new AbortController(), secs = seconds(), quiet = still();
      save.job = job;
      const screen = el('div', { class: 'fly-rec', role: 'img', 'aria-label': 'The video being recorded' });
      root.append(screen); root.classList.add('is-recording');
      const onHide = () => { if (document.hidden) job.abort('the page was hidden, which stops the picture'); };
      document.addEventListener('visibilitychange', onHide);
      for (const b of me.pane.querySelectorAll('[data-light]')) { b.dataset.was = String(b.disabled); b.disabled = true; } // the light stays as it is said
      go.hidden = true; cancel.hidden = bar1.hidden = left.hidden = false; bar1.value = 0; left.textContent = 'Getting ready\u2026'; status.textContent = 'Recording. Keep this page in front.';
      cancel.focus();
      let lastShown = 0;
      try {
        const sizes = C.sizesFor(C.measurer(), shape, 'video', words);
        const r = await C.recordVideo({
          sizes, seconds: secs, signal: job.signal, types,
          make: (w, h) => sceneFor(w, h, words, secs),
          // With reduced motion asked for, the moving picture is not shown while it is made.
          onCanvas: (canvas) => fill(screen, quiet ? el('p', { class: 'fly-rec__quiet' }, 'Recording. The moving picture is not shown, because this system asks for less motion.') : canvas),
          onProgress: ({ share: k, slow, leftS }) => {
            const now = performance.now();
            if (now - lastShown < 250 && k < 1) return;
            lastShown = now; bar1.value = Math.round(k * 100);
            left.textContent = `${Math.round(k * 100)} % \u00b7 about ${leftS > 90 ? `${Math.ceil(leftS / 60)} minutes` : `${Math.max(1, Math.round(leftS))} seconds`} left${slow ? '. This machine draws slowly, so it is recorded one frame at a time.' : ''}`;
          },
        });
        if (s.stopped) return;
        const v = el('video', { src: keep('video', r.blob), controls: true, playsinline: true, class: 'fly-share__img', 'aria-label': `The ${secs} second video` });
        fill(out, v, el('figcaption', { class: 'fine' }, 'This is the video as recorded.'));
        v.addEventListener('error', () => fill(out, el('p', { class: 'fine' }, 'The video was recorded, but this view does not allow it to be played here.')), { once: true });
        out.hidden = false;
        status.textContent = hand(r.blob, fileName(s.mode === 'circle' ? 'circle' : 'route', C.extensionOf(r.mime)), `${C.formatName(r.mime)}, ${r.width} \u00d7 ${r.height}, ${Math.round(r.seconds)} seconds, ${C.sizeText(r.blob.size)}.`);
        me.last = r;
      } catch (err) {
        status.textContent = err instanceof C.Stopped ? (err.message === 'cancelled' ? 'Cancelled. Nothing was saved.' : `Stopped: ${err.message}. Nothing was saved.`) : `The video could not be made: ${err?.message ?? err}`;
      } finally {
        document.removeEventListener('visibilitychange', onHide);
        save.job = null;
        screen.remove(); root.classList.remove('is-recording');
        for (const b of me.pane.querySelectorAll('[data-was]')) { b.disabled = b.dataset.was === 'true'; delete b.dataset.was; }
        go.hidden = false; cancel.hidden = bar1.hidden = left.hidden = true;
        if (!s.stopped && !panel.hidden) go.focus({ preventScroll: true });
      }
    }
    // One scene to record: the same path as on screen, framed for this shape and with its words.
    function sceneFor(w, h, words, secs) {
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const c = canvas.getContext('2d', { willReadFrequently: false }), cap = C.layoutCaption(c, w, h, words);
      const fov = w / h < 0.8 ? 52 : w / h < 1.3 ? 44 : 38, tan = Math.tan(fov * DEG / 2) * w / h;
      const path = pathFor(s.mode, s.part, closerFor(tan), bearingNow());
      const frame = { insets: { left: 0, right: 0, top: 0, bottom: cap.share }, aspect: w / h, fovDeg: fov };
      const shot = view.openShot({ width: w, height: h });
      const sides = new Map(), level = new Map();
      let before = 0;
      return {
        canvas,
        close: () => shot.close(),
        draw(t) {
          const at = path.at(easeAlong(t / secs, secs)), dt = Math.max(0, t - before);
          before = t;
          const near = (p) => { const q = path.passes.find((x) => x.id === p.id); return p.kind === 'summit' || (q && Math.abs(q.sKm - at.sKm) < 0.75 * Math.max(1, path.lengthKm / 9)); };
          // Names come and go over half a second instead of blinking.
          const showName = (p) => { const want = near(p) ? 1 : 0, had = level.get(p.id) ?? (t === 0 ? want : 0), v = had + Math.max(-dt / 0.5, Math.min(dt / 0.5, want - had)); level.set(p.id, v); return v; };
          const startA = clampShare((5.5 - t) / 0.6), endA = clampShare((t - (secs - 4.5)) / 0.6);
          const saying = path.kind !== 'follow' ? null : t < secs / 2 ? { text: path.startText, alpha: startA } : { text: path.endText, alpha: endA };
          C.drawFrame(c, { shot, cap, words, drawn: view.drawn(), placement, w, h, scene: { pose: aim(at, frame), fovDeg: fov }, saying,
            names: { show: showName, sides, status: (p) => (path.kind === 'follow' && p.kind !== 'summit' ? { sourced: 'position sourced', derived: 'position derived, an estimate', unverified: 'position has no source' }[p.mark] : p.mark === 'sourced' ? null : p.mark) } });
        },
      };
    }
    function closeResult() { out.hidden = true; out.replaceChildren(); status.textContent = ''; }
    const me = {
      last: null, sceneFor, wordsFor,
      pane: el('div', { class: 'fly-share__pane' }, types.length ? [shapeSeg(), choices, lightPart(), facts, blockedNote('fly-block-vid'), goPart(go, cancel), bar1, left, status, out] : el('p', { class: 'fly-share__blocked', role: 'status' }, C.CANNOT_RECORD)),
      show() {
        if (!types.length || embedded || !terrain || view.webgl === false) return;
        if (!choices.childElementCount) choices.append(el('div', { class: 'seg seg--line', role: 'group', 'aria-label': 'Flight to record' }, modeButtons()), el('div', { class: 'seg seg--line', role: 'group', 'aria-label': 'Speed of the video' }, speedButtons()));
        for (const b of choices.querySelectorAll('[data-fly]')) b.setAttribute('aria-pressed', String(b.dataset.fly === s.mode));
        for (const b of choices.querySelectorAll('[data-speed]')) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === s.speed));
        const [a] = C.sizesFor(C.measurer(), C.shapeOf(save.shape), 'video', wordsFor(true));
        go.disabled = !a;
        const what = s.mode === 'circle' ? 'One turn round the peak' : `${s.parts.length > 1 ? `Piece ${s.part + 1} of ${s.parts.length} of the` : 'The'} mapped line, ${s.parts[s.part].lengthKm.toFixed(1)} km`;
        facts.textContent = a ? `${what}: ${Math.round(seconds())} seconds, up to ${a[0]} \u00d7 ${a[1]}, ${C.formatName(types[0])}.` : 'The words this video has to carry cannot be read in this shape.';
      },
    };
    return me;
  })();

  const link = (() => {
    const field = el('input', { type: 'text', readonly: true, class: 'fly-share__link', id: 'fly-link', spellcheck: 'false' });
    const status = el('p', { class: 'fine', role: 'status' });
    field.addEventListener('focus', () => field.select());
    const go = el('button', { type: 'button', class: 'glass-button-primary', 'data-save': 'link', onClick: async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(field.value); ok = true; } catch { field.focus(); field.select(); try { ok = document.execCommand('copy'); } catch { /* said below */ } }
      status.textContent = ok ? 'Copied.' : 'Copying is blocked in this view. The link is selected: press Ctrl+C, or Cmd+C, or press and hold it.';
      if (!ok) { field.focus(); field.select(); }
    } }, place.framed ? 'Copy the ending' : 'Copy link');
    const text = place.framed
      ? `This view does not see its own full address. Add this to the end of the address you opened it with. ${SHORT_LOSES}`
      : 'It opens the tool on this peak, route, camera, layers, time of day and weather look. Nothing else goes with it: no team, log, tracker, plan or file.';
    return {
      pane: el('div', { class: 'fly-share__pane' }, el('label', { class: 'fine', for: 'fly-link' }, place.framed ? 'Ending for the address' : 'Link to this view'), field, el('p', { class: 'fine' }, text), place.local && !place.framed && el('p', { class: 'fine' }, 'This address is on your own computer, so the link works only there.'), go, status),
      show() {
        const st = store.get(), base = `${location.origin === 'null' || location.protocol === 'file:' ? location.href.split(/[?#]/)[0] : `${location.origin}${location.pathname}`}`;
        const v = view.getView?.() ?? (() => { const p = hostPose(); return p && { mode: 'orbit', ...p }; })();
        field.value = place.framed ? shortHash({ routeId: route.id })
          : base + shareHash({ peakId: peak.id, routeId: route.id, view: v, standId: getStandId(), layers: { ...st.layers, route: getRouteLine() }, minutes: getMinutes(), weather: st.weatherScenario ?? null, cloud: st.cloudLook ?? null });
        status.textContent = '';
      },
    };
  })();

  // ---------- a file of the route, and a track of the user's own ----------
  const gpx = (() => {
    let unsourced = false, shown = null;
    let box = null; // this browser's own storage; it may be closed to the page
    try { box = window.localStorage; } catch { /* the track then lasts until the page closes */ }
    const marked = G.exportWaypoints(placement, {}).noSource;
    const facts = el('p', { class: 'fine' }), status = el('p', { class: 'fine', role: 'status' }), said = el('p', { class: 'fine', role: 'status' });
    const text = el('textarea', { class: 'fly-share__gpx', readonly: true, hidden: true, rows: 5, 'aria-label': 'The GPX file as text', spellcheck: 'false' });
    text.addEventListener('focus', () => text.select());
    const choice = el('button', { type: 'button', class: 'glass-chip fly-share__route', 'aria-pressed': 'false', hidden: !marked.length, onClick: () => { unsourced = !unsourced; showFacts(); } }, 'Include waypoints with no source');
    const go = el('button', { type: 'button', class: 'glass-button-primary', 'data-save': 'gpx', 'aria-describedby': 'fly-block-gpx', onClick: () => {
      const file = G.routeGpx({ peak, route, placement, withUnsourced: unsourced });
      if (place.save === 'no') { text.value = file; text.hidden = false; text.focus(); status.textContent = 'This is the whole file. Copy it into a file whose name ends in .gpx.'; return; }
      status.textContent = hand(new Blob([file], { type: 'application/gpx+xml' }), `summit8000-${route.id}.gpx`, `GPX, ${C.sizeText(file.length)}.`);
    } }, place.save === 'no' ? 'Show the GPX here' : 'Save GPX');
    const pick = el('input', { type: 'file', accept: '.gpx,application/gpx+xml', hidden: true, tabindex: '-1' });
    const openBtn = el('button', { type: 'button', class: 'glass-button', 'data-import': 'gpx', onClick: () => pick.click() }, 'Open a GPX track');
    const removeBtn = el('button', { type: 'button', class: 'glass-button', hidden: true, onClick: () => { remove(); openBtn.focus(); } }, 'Remove the track');
    pick.addEventListener('change', async () => {
      const file = pick.files?.[0];
      pick.value = '';
      if (!file) return;
      said.textContent = 'Reading\u2026';
      try {
        if (file.size > G.GPX_LIMITS.bytes) throw new Error(`The file is larger than ${G.GPX_LIMITS.bytes / 1e6} MB, which is the most that is read.`);
        const track = G.parseGpx(await file.text());
        if (s.stopped) return;
        const put1 = G.placeTrack(track, { peak, terrain, peaks: store.get().peaks });
        if (!put1.shown) { say2(put1.said, shown ? ['The track shown before is still there.'] : []); return; }
        const kept = box !== null && G.keepTrack(box, peak.id, { name: track.name, kept: put1.kept, said: put1.said });
        draw({ name: track.name, segments: put1.segments, said: put1.said, kept });
        lookAt([...put1.segments.flat(), ...placement.placed]);
      } catch (err) { say2([err?.message ?? String(err)], shown ? ['The track shown before is still there.'] : []); }
    });
    // Turns to a newly opened track together with the route, from the side the camera is on, inside what the panels leave clear when they are back.
    function lookAt(pts) {
      const b = root.getBoundingClientRect(), desk = layout() === 'desk', side = layout() === 'side';
      const insets = { left: desk ? 376 / b.width : 0, right: desk ? 408 / b.width : side ? 396 / b.width : 0, top: 100 / b.height, bottom: Math.min(0.55, (desk ? 190 : side ? 70 : 400) / b.height) };
      const mid = (k) => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2, x = mid('x'), y = mid('y');
      const R = Math.max(1, ...pts.map((p) => Math.hypot(p.x - x, p.y - y))), tv = Math.tan(19 * DEG), pitch = 32 * DEG;
      const halfW = tv * b.width / b.height * (1 - insets.left - insets.right), halfH = tv * (1 - insets.top - insets.bottom);
      const dist = Math.min(45, Math.max(4, 1.15 * R / halfW, 1.15 * R * Math.sin(pitch) / halfH + 0.8 * R * Math.cos(pitch)));
      const from = ((view.getCamera().bearingDeg ?? 0) + 180) * DEG, g = terrain.elevationAt(x, y), altM = Number.isFinite(g) ? g : peak.elevationM - 2000;
      const p = aim({ eye: { xKm: x + Math.sin(from) * Math.cos(pitch) * dist, yKm: y + Math.cos(from) * Math.cos(pitch) * dist, altM: altM + Math.sin(pitch) * dist * 1000 }, focus: { xKm: x, yKm: y, altM } }, { insets, aspect: b.width / b.height, fovDeg: 38 });
      view.setCamera(p);
      s.away = true;
      const tw = tv * b.width / b.height;
      save.win = { left: tw * (2 * insets.left - 1), right: tw * (1 - 2 * insets.right), bottom: tv * (2 * insets.bottom - 1), top: tv * (1 - 2 * insets.top) };
    }
    const say2 = (...lines) => { said.textContent = lines.flat().filter(Boolean).join(' '); };
    function draw(t) {
      shown = t;
      view.setImportedTrack(t.segments, G.IMPORT_LABEL);
      trackNote.hidden = removeBtn.hidden = false;
      say2(`${G.IMPORT_LABEL}. ${t.name ? `\u201c${t.name}\u201d. ` : ''}Drawn in white dashes.`, t.said, t.kept ? 'Kept in this browser until you remove it.' : 'This browser does not allow it to be kept, so it lasts until the page closes.');
      placeNote();
      reframe();
    }
    function remove() {
      shown = null;
      if (box) G.dropTrack(box, peak.id);
      view.setImportedTrack(null);
      trackNote.hidden = removeBtn.hidden = true;
      say2('Removed. Nothing of it is kept.');
      reframe();
    }
    function showFacts() {
      choice.setAttribute('aria-pressed', String(unsourced));
      const w = G.exportWaypoints(placement, { withUnsourced: unsourced }), parts = placement.mapped?.pieces.length ?? 0, names = (l) => l.map((q) => String(q.name).replace(/\s*\(.*\)\s*$/, '')).join(', ');
      facts.textContent = [parts ? `The mapped line in ${parts} ${parts === 1 ? 'piece' : 'separate pieces'}, and ${w.put.length} placed waypoints, each with where its position comes from.` : `No mapped line for this route: only its ${w.put.length} placed waypoints, each with where its position comes from.`,
        marked.length ? (unsourced ? `Marked \u201cno source\u201d: ${names(marked)}.` : `Left out, no source: ${names(marked)}.`) : '', w.notPlaced.length ? `Left out, not placed: ${names(w.notPlaced)}.` : '', 'Approximate. Not for navigation.'].filter(Boolean).join(' ');
    }
    showFacts();
    return {
      remove,
      restore() { const t = box && terrain ? G.keptTrack(box, peak.id) : null; if (!t) return; const p = G.placeTrack(t, { peak, terrain }); if (p.shown) draw({ name: t.name, segments: p.segments, said: t.said, kept: true }); },
      pane: el('div', { class: 'fly-share__pane' }, el('h3', { class: 'fl-h' }, 'This route as a file'), facts, choice, blockedNote('fly-block-gpx'), go, status, text,
        el('h3', { class: 'fl-h fl-rule' }, 'A track of your own'), el('p', { class: 'fine' }, 'To look at over the terrain. It is read in this browser, never sent anywhere, and not part of a link.'), openBtn, pick, said, removeBtn),
    };
  })();
  /** The plate stands over the bar, or on a phone at rest in the row over the sheet. */
  function placeNote() {
    const home = layout() === 'desk' || s.open ? dock : overRow();
    if (trackNote.parentElement !== home) home.prepend(trackNote);
  }

  const panes = segments(embedded ? [{ id: 'link', label: 'Link', pane: link.pane }] : [{ id: 'picture', label: 'Picture', pane: picture.pane }, { id: 'video', label: 'Video', pane: video.pane }, { id: 'link', label: 'Link', pane: link.pane }, { id: 'gpx', label: 'GPX', pane: gpx.pane }],
    { label: 'What to save or share', onChange: (id) => { if (id === 'link') link.show(); } });
  for (const b of panes.bar.children) { b.dataset.share = b.dataset.seg; delete b.dataset.seg; } // a set of its own, not one of the view's tabs
  panes.bar.classList.remove('glass-well-thin'); panes.bar.classList.add('seg--line');
  const shut = el('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Close', onClick: () => closeShare(true) }, icon('close'));
  const panel = el('section', { class: 'glass-plate fly-share scroll', id: 'fly-share', role: 'dialog', 'aria-labelledby': 'fly-share-h', hidden: true },
    el('div', { class: 'fly-share__head' }, el('h2', { class: 'fl-h', id: 'fly-share-h' }, 'Save or share'), shut),
    panes.bar, embedded ? [link.pane, el('p', { class: 'fine' }, 'The 3D host draws this picture, so it cannot be saved from here.')] : [picture.pane, video.pane, link.pane, gpx.pane]);
  root.append(panel);

  function openShare() {
    if (!panel.hidden) return;
    pause(true);
    save.win = view.clearWindow?.([bar]) ?? null; // what was in view before the panel came over it
    save.withRoute = getRouteLine() || !mapped;
    panel.hidden = false;
    root.classList.add('is-sharing');
    share.setAttribute('aria-expanded', 'true');
    if (!panes.current) panes.show(embedded ? 'link' : 'picture');
    showShape(); link.show(); lightChanged();
    panel.querySelector('.glass-tab')?.focus({ preventScroll: true });
  }
  function closeShare(refocus = false) {
    if (panel.hidden) return;
    save.job?.abort('cancelled');
    panel.hidden = true;
    root.classList.remove('is-sharing');
    share.setAttribute('aria-expanded', 'false');
    reframe();
    if (refocus) (share.getClientRects().length ? share : shareChip).focus();
  }
  // A camera moved with the panel open: the window kept from before would no longer be what is seen.
  off.push(view.onUserMove?.(() => {
    if (s.playing || s.blend || s.raf) pause(true);
    s.away = true;
  }) ?? (() => {}));
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!panel.hidden) { closeShare(true); e.stopPropagation(); } else if (s.open) close(true);
  });

  // ---------- wiring ----------
  const arrange = () => { if (layout() === 'desk') chips.remove(); else overRow().append(chips); placeNote(); if (s.open && s.path && !hosted.active) { ensurePath(); if (!s.playing && !s.away) put(poseNow()); } show(); };
  off.push(onLayout(() => arrange()));
  const onSize = () => { if (s.open && s.path) { measure(); if (!s.playing && !s.away && !embedded) put(poseNow()); } };
  window.addEventListener('resize', onSize);
  off.push(() => window.removeEventListener('resize', onSize));
  const onQuiet = () => { if (still()) { if (hosted.active) { endHosted(); s.path = null; s.key = ''; } pause(true); } show(); };
  quietMedia?.addEventListener?.('change', onQuiet);
  off.push(() => quietMedia?.removeEventListener?.('change', onQuiet));
  off.push(store.subscribe((a, b) => {
    // In a 3D host: the camera was moved there, by the person at it.
    if (embedded && !hosted.active && a.camera !== b.camera && !s.sending && (s.playing || s.blend)) { pause(true); s.away = true; }
    if (embedded && a.viewerPresent !== b.viewerPresent) {
      if (!a.viewerPresent && s.open) { if (hosted.active) hosted.end(HOST_WORDS.gone, { tellHost: false }); else pause(true); }
      show();
      if (s.open) tell(a.viewerPresent ? 'The 3D host is there again. Press Play to go on.' : HOST_WORDS.gone);
    }
    if (a.hostFlies !== b.hostFlies && a.hostFlies !== true && a.viewerPresent) hosted.end(HOST_WORDS.mixed);
  }));
  if (hostFlight && embedded) {
    off.push(hostFlight.on((e) => {
      if (e.at) hosted.receive(e.at, e.source);
      if (e.present) hosted.left(e.present);
      if (e.joined) hosted.joined(e.joined, { again: e.again });
      if (e.level && flies()) hosted.level(e.level);
    }));
  }
  if (embedded && leftOpen) {
    ended.textContent = `The flyover of ${leftOpen.name} ended when another ${leftOpen.peakId !== peak.id ? 'mountain' : leftOpen.routeId !== route.id ? 'route' : 'view'} was opened.`;
    ended.hidden = false;
  }
  leftOpen = null;
  arrange();
  if (!embedded && view.webgl !== false) gpx.restore();
  measure();

  return {
    bar, chips, trackNote, lightChanged,
    stop() {
      if (embedded && s.open) leftOpen = { name: peak.name, peakId: peak.id, routeId: route.id };
      clearTimeout(seekLater);
      endHosted(); // said before anything of the next peak or view goes out
      s.stopped = true;
      save.job?.abort('the view was closed');
      cancelAnimationFrame(s.raf);
      for (const fn of off) fn();
      for (const u of Object.values(save.url)) if (u) URL.revokeObjectURL(u);
    },
    /** For the browser checks. */
    state: s, video, start, stepTo, hosted,
  };
}
