// Overlay layout only: when the page may let the 3D host's picture through (unreal/EMBED.md,
// section 10). The page is opaque while the globe is open, and stays so after a peak is chosen
// until the host stands on that peak, so that one mountain is never seen under another's panels.
//
// createHostWatch says where each host is, from its messages alone; it has no DOM and no timers.
// createHostCover is the screen that waits.

import { el, fill } from './ui.js';

/** Peaks that share a level in the host (S8KEmbedMath.h HostPeakId): choosing one from the other loads nothing. */
export const HOST_LEVEL = Object.freeze({ lhotse: 'everest' });
const levelOf = (peakId) => (Object.hasOwn(HOST_LEVEL, peakId ?? '') ? HOST_LEVEL[peakId] : peakId ?? null);
export const WAIT_LIMIT_MS = 30000;

/**
 * Where every 3D host stands. Two ways to know:
 *   - a host that lists `level` in its hello says so: { peakId, status: 'opening' | 'ready' | 'failed' }
 *   - any other: it has read our choice once it answers a ping sent after it, and it sends no
 *     cameraChanged while a level loads, so the first one after that answer comes from the new level.
 *     For this the page keeps its own camera back until then (a camera from the page would silence it).
 */
export function createHostWatch() {
  const hosts = new Map(); // source -> { peakId, settled, read, level, reason, says }
  const at = (source) => { if (!hosts.has(source)) hosts.set(source, { peakId: null, settled: false, read: false, level: null, reason: '', says: false }); return hosts.get(source); };
  let ask = null; // { peakId, ping }
  return {
    /** The viewers there are now: [{ source, capabilities }]. */
    present(list) {
      for (const source of [...hosts.keys()]) if (!list.some((p) => p.source === source)) hosts.delete(source);
      for (const p of list) at(p.source).says = p.capabilities.includes('level');
    },
    /**
     * A `state` from a host. Returns the peak when its user has opened another level, else null.
     * A host's first word about its peak, and any snapshot, only say where it stands; so does the
     * same peak again, however late. accepted: the part of the patch that was newer than ours.
     */
    state(source, { patch, accepted, snapshot }) {
      if (typeof patch?.peakId !== 'string') return null;
      const h = at(source), before = h.peakId;
      if (snapshot) {
        // Repeats the shared value, which may be a peak this page has asked for and the host is still opening.
        if (before === null) { h.peakId = patch.peakId; h.settled = true; }
        return null;
      }
      if (before === null) { h.peakId = patch.peakId; h.settled = true; return null; }
      if (levelOf(before) === levelOf(patch.peakId) || !accepted || accepted.peakId !== patch.peakId) return null;
      h.peakId = patch.peakId;
      h.settled = false; // sent as the level opens, before anything is in place
      h.read = false;
      return patch.peakId;
    },
    level(source, { peakId, status, reason }) {
      const h = at(source);
      h.level = { peakId, status };
      h.reason = status === 'failed' ? reason ?? '' : '';
      if (status !== 'failed') h.peakId = peakId;
      h.settled = status === 'ready';
    },
    /** This page has asked for a peak; ping is the id of the ping sent after it. */
    asked(peakId, ping) { ask = { peakId, ping }; for (const h of hosts.values()) h.read = false; },
    pong(source, id) {
      if (!ask || id !== ask.ping || !hosts.has(source)) return;
      const h = at(source);
      h.read = true;
      if (h.settled && levelOf(h.peakId) === levelOf(ask.peakId)) h.peakId = ask.peakId; // the same level: nothing to load
    },
    camera(source) {
      const h = hosts.get(source);
      if (!h || h.says) return;
      if (h.read && ask) { h.peakId = ask.peakId; h.settled = true; } else if (h.peakId !== null) h.settled = true;
    },
    count: () => hosts.size,
    /** Every host there is stands on the peak, with its level in place. */
    on(peakId) {
      return hosts.size > 0 && [...hosts.values()].every((h) => (h.says && h.level
        ? h.level.status === 'ready' && levelOf(h.level.peakId) === levelOf(peakId)
        : h.settled && levelOf(h.peakId) === levelOf(peakId)));
    },
    /** What a host said went wrong with the peak, or null. */
    failed(peakId) { const h = [...hosts.values()].find((q) => q.level?.status === 'failed' && levelOf(q.level.peakId) === levelOf(peakId)); return h ? h.reason || 'no reason given' : null; },
    /** A host says it is still opening the peak: slow, but not missing. */
    opening(peakId) { return [...hosts.values()].some((q) => q.level?.status === 'opening' && levelOf(q.level.peakId) === levelOf(peakId)); },
    /** Another mountain a host was last known to stand on, or null. */
    other(peakId) { return [...hosts.values()].map((h) => h.peakId).find((id) => id && levelOf(id) !== levelOf(peakId)) ?? null; },
  };
}

/**
 * bridge: createBridge(), before start. nameOf(peakId): its name.
 * onCover(on): the page is opaque, or see-through again. sendCamera(): the page's own opening camera, now wanted.
 * onHostLevel(peakId): the user opened another level in the host while the globe was up.
 * askAgain(): choose the current route again, because an older value of a host that joined late replaced it.
 * onGlobe(): back to the globe.
 */
export function createHostCover({ bridge, nameOf, onCover, sendCamera, onHostLevel, askAgain, onGlobe, limitMs = WAIT_LIMIT_MS }) {
  const watch = createHostWatch();
  let mode = 'off'; // off | globe | wait (over everything) | behind (an opaque ground under the panels)
  let chosen = false; // the peak was picked on the globe, not only the one the page happened to hold
  let peakId = null, pings = 700000, timer = 0, screen = null, done = null, placing = null, limit = limitMs, late = false;
  const root = document.documentElement;

  const covering = () => mode !== 'off';
  function set(next) {
    if (next === mode) return;
    const was = covering();
    mode = next;
    if (next === 'off') delete root.dataset.cover; else root.dataset.cover = next;
    if (was !== covering()) onCover(covering());
  }
  function drop() { clearTimeout(timer); screen?.remove(); screen = null; placing = null; late = false; }
  function settle(how) { const d = done; done = null; d?.(how); }

  // ---------- the screen ----------
  function show() {
    screen?.remove();
    const behind = mode === 'behind';
    const said = el('p', { class: 'hostwait__said', role: 'status' }), choices = el('div', { class: 'hostwait__choices' });
    screen = el('div', { class: ['hostwait', behind && 'hostwait--behind'] }, el('div', { class: 'hostwait__plate glass-plate' }, said, choices));
    if (behind) document.getElementById('view').before(screen); else document.body.append(screen);
    say();
  }
  function say() {
    if (!screen) return;
    const name = nameOf(peakId), said = screen.querySelector('.hostwait__said'), choices = screen.querySelector('.hostwait__choices');
    const why = watch.failed(peakId), other = watch.other(peakId);
    if (!late && why === null) { said.textContent = `Opening ${name}\u2026`; fill(choices); return; }
    const kept = other ? ` The picture of ${nameOf(other)} stays covered.` : ' Its picture stays covered.';
    said.textContent = why !== null ? `The 3D view could not open ${name}: ${why}.${kept}`
      : !watch.count() ? `The 3D view is not answering, so ${name} is not open in it yet.`
        : watch.opening(peakId) ? `${name} is still opening in the 3D view after ${Math.round(limit / 1000)} seconds. It will show here by itself when it is ready.${kept}`
          : `${name} has not opened in the 3D view after ${Math.round(limit / 1000)} seconds. It may still be loading, or its 3D level may not be built on this computer.${kept}`;
    if (mode === 'behind') { fill(choices); return; }
    if (choices.childElementCount) return;
    fill(choices,
      el('button', { type: 'button', class: 'glass-button', onClick: () => { const d = done; done = null; set('behind'); show(); d?.('live'); } }, 'Use Live without it'),
      el('button', { type: 'button', class: 'glass-button', onClick: () => { drop(); set('globe'); settle('globe'); onGlobe(); } }, 'Back to all peaks'));
    choices.querySelector('button').focus({ preventScroll: true });
  }

  // ---------- waiting ----------
  function ping() { pings += 1; bridge.send('ping', { id: pings }); return pings; }
  function askHosts() { watch.asked(peakId, pings + 1); ping(); } // noted first, sent second
  function begin(id, next) {
    drop();
    peakId = id;
    set(next);
    timer = setTimeout(() => { late = true; say(); }, limit);
  }
  function look() {
    if (mode !== 'wait' && mode !== 'behind') return;
    if (!watch.on(peakId)) { placing = null; say(); return; }
    if (placing) return;
    // The mountain is there. The page's camera goes out now; the cover lifts once the host has read it.
    const mine = { ping: pings + 1 }; // set first: a host may answer before ping() returns
    placing = mine;
    sendCamera();
    ping();
    setTimeout(() => { if (placing === mine) lift(); }, 1500);
  }
  function lift() { if (!watch.on(peakId)) return; drop(); set('off'); settle('ready'); }

  const fromHost = (msg) => (bridge.peers().find((p) => p.source === msg.source)?.role ?? 'viewer') === 'viewer';
  const refresh = () => { watch.present(bridge.peers().filter((p) => p.role === 'viewer')); look(); };
  for (const type of ['hello', 'viewer']) bridge.on(type, refresh);
  // A host that joins during the wait has just been sent the choice: ask it whether it has read it.
  bridge.on('ready', (p, msg) => { if (!fromHost(msg)) return; refresh(); if (mode === 'wait' || mode === 'behind') { askHosts(); look(); } });
  bridge.on('state', (p, msg) => {
    if (!fromHost(msg)) return;
    const opened = watch.state(msg.source, p);
    const waiting = mode === 'wait' || mode === 'behind';
    if (opened) {
      if (mode === 'globe') onHostLevel(opened);
      else if (waiting && opened !== peakId) { begin(opened, 'behind'); show(); settle('live'); }
    } else if (waiting && p.accepted?.peakId && p.accepted.peakId !== peakId) {
      // A host that joined late says where it stands, and its word is the newer one. What was picked
      // here is asked for again; where nothing was picked the page goes along with the host.
      if (chosen) askAgain(); else { begin(p.accepted.peakId, 'behind'); show(); }
      askHosts();
    }
    look();
  });
  bridge.on('level', (p, msg) => {
    if (!fromHost(msg)) return;
    watch.level(msg.source, p);
    look();
  });
  bridge.on('cameraChanged', (p, msg) => { if (fromHost(msg)) { watch.camera(msg.source); look(); } });
  bridge.on('pong', (p, msg) => {
    if (!fromHost(msg)) return;
    watch.pong(msg.source, p.id);
    if (placing && p.id === placing.ping) { lift(); return; }
    look();
  });

  return {
    covering,
    /** True while the host is not on the peak yet: the page then keeps its camera to itself. */
    waiting: () => (mode === 'wait' || mode === 'behind') && !placing,
    onGlobe: () => mode === 'globe',
    watch,
    setLimit(ms) { limit = ms; },
    globe() { drop(); done = null; set('globe'); },
    /** Before a chosen peak is written to the store. */
    choose(id) { chosen = true; begin(id, 'wait'); show(); },
    /** After it: resolves 'ready', 'live' (the user goes on without the picture) or 'globe'. */
    asked() {
      if (!this.waiting()) return Promise.resolve('ready');
      const p = new Promise((r) => { done = r; }); // before the ping: a host may answer at once
      askHosts();
      look();
      return p;
    },
    /** The globe is left by a tab or by the host: panels at once, the picture when it is right. asked() follows once the store is written. */
    leave(id) {
      if (mode !== 'globe') return;
      chosen = false;
      if (watch.on(id)) { drop(); set('off'); return; }
      begin(id, 'behind');
      show();
    },
  };
}
