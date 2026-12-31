// Mock host: a browser stand-in for the Unreal side of the bridge. Developer and test aid only.
//
// createMockHost is a deliberately small, hand-written implementation of the host half of the
// protocol in unreal/BRIDGE.md. It does not use the web bridge code, so that it shows (and tests)
// what a host written in another language has to do. The DOM part at the bottom runs only in a
// browser.

import { UE_BINDING_NAME, UE_SEND_FUNCTION, UE_RECEIVE_GLOBAL, BROADCAST_CHANNEL_NAME, PANELS } from '../bridge.js';
import { MockFlight } from './mock-flight.js';
import { MockWeather } from './mock-weather.js';

const MAX_CHARS = 1024 * 1024;
const MAX_SEQ = 2 ** 50;      // highest seq a message may carry
const MAX_SEQ_JUMP = 2 ** 32; // furthest a received seq may be above our own
const SOURCE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const STATE_KEYS = ['peakId', 'routeId', 'now', 'selectedMemberId', 'layers', 'camera', 'sun', 'weatherScenario'];

/**
 * The host half of the protocol.
 *   send(text)                deliver JSON text to every page
 *   relay(text, fromWidget)   hub duty: pass a page's message on, unchanged, to the other pages
 *   onEvent({ dir: 'in'|'out'|'note', text, message })  for the log
 *   onChange(model)           something the placeholder draws has changed
 *   capabilities              what the host says it can do. Without 'hazardClass' it acts as a viewer
 *                             from before the class: a cell with a fifth entry is dropped
 *   level                     the peak whose level it has open at the start, as Unreal always has one; null
 *                             for a bare protocol peer that never says where it stands
 *   loadMs, missing           how long a level takes to open, during which nothing is read or sent; peaks with no level
 *   saysLevel                 list `level` and send it, as Unreal does; without it, as an older host
 *   liftM                     how far this host's finer ground lifts a flight, in metres
 *   refuseHazards             answer every hazardCells message with an `error`, and keep none
 */
export const MOCK_CAPABILITIES = ['pick', 'cameraChanged', 'viewportRect', 'glassRects', 'glassBlur', 'hazardClass', 'hazardNotes', 'cloudLook', 'weatherLook', 'flight'];
export function createMockHost({ capabilities = MOCK_CAPABILITIES, refuseHazards = false, liftM = 0, level = null, loadMs = 0, missing = [], saysLevel = false, send, relay = () => {}, now = Date.now, sourceId = 'mock-unreal', onEvent = () => {}, onChange = () => {} }) {
  let seq = 0;
  // Names that arrive in messages (sources, state keys) are data. They are only ever used as Map
  // keys or checked against a fixed list, never as property names on an ordinary object: a source
  // called "__proto__" must not be able to reach Object.prototype.
  const stamps = new Map(); // state key -> [seq, source]: last writer wins
  const caps = saysLevel ? [...capabilities, 'level'] : [...capabilities];
  const LEVEL_OF = (id) => (id === 'lhotse' ? 'everest' : id);
  let standing = level, loading = null, inbox = [], cameraGiven = false; // the level open; the one being opened
  const model = { state: Object.create(null), route: null, markers: null, hazardCells: null, viewportRect: null, glassRects: null, cloudLook: null, weather: null, flights: [], peers: new Map() };
  const flight = new MockFlight(), flies = capabilities.includes('flight');
  const weather = new MockWeather();
  let deaf = false, sinceCamera = 0, settled = true; // settled: its level is ready, as LevelWatch says; not so just after a start

  function post(type, payload = {}) {
    seq += 1; // every message we send gets the next number, above everything seen so far
    const message = { v: 1, type, seq, source: sourceId, time: now(), payload };
    const text = JSON.stringify(message);
    onEvent({ dir: 'out', text, message });
    send(text);
  }

  function newer(key, stamp) {
    const held = stamps.get(key);
    return !held || stamp[0] > held[0] || (stamp[0] === held[0] && stamp[1] > held[1]);
  }

  function writeState(key, value, stamp) {
    if (!newer(key, stamp)) return false;
    stamps.set(key, stamp);
    model.state[key] = value;
    return true;
  }

  const cameraHere = () => ({ positionKm: [-6, -2], altM: 9600, targetKm: [0, 0], targetAltM: 8000 });
  const sayLevel = (peakId, status, reason) => { if (saysLevel && level) post('level', { peakId, status, ...(reason ? { reason } : {}) }); };
  /** The peak in the state has changed: open its level, as US8KEmbedSubsystem::OnPeakChosen does. */
  function follow(peakId) {
    if (!level || typeof peakId !== 'string' || loading === peakId) return;
    if (missing.includes(peakId)) { sayLevel(peakId, 'failed', 'no 3D level has been built for it on this computer'); return; }
    if (LEVEL_OF(peakId) === LEVEL_OF(standing)) { standing = peakId; sayLevel(peakId, 'ready'); onChange(model); return; }
    loading = peakId;
    cameraGiven = false;
    sayLevel(peakId, 'opening');
    onChange(model);
    setTimeout(() => {
      standing = peakId; loading = null;
      const held = inbox; inbox = [];
      for (const [t, w] of held) receive(t, w);
      if (loading) return;
      // A page's camera that came meanwhile is taken without a word; otherwise the host tells its own.
      if (!cameraGiven) post('cameraChanged', { ...cameraHere(), moving: false });
      sayLevel(peakId, 'ready');
      onChange(model);
    }, loadMs);
  }

  // US8KEmbedSubsystem::ReadFlight, UpdateFlight and UpdateCamera. Without a level of its own (a bare peer) every peak counts as open.
  const open = (id) => settled && (!level || (loading === null && standing === id));
  function readFlight(payload) {
    model.flights.push(payload);
    flight.receive(payload);
    if (flight.hasCamera && (flight.peakId !== (model.state.peakId ?? flight.peakId) || !open(flight.peakId))) flight.stop('its mountain is not open');
  }
  /** One frame of the host. Nothing is said while a level opens, as nothing is drawn then. */
  function advance(seconds) {
    if (!deaf && loading === null) weather.advance(seconds);
    if (!flies || deaf || loading !== null) return;
    if (flight.hasCamera) {
      if (flight.peakId !== (model.state.peakId ?? flight.peakId) || !open(flight.peakId)) flight.stop('another mountain was chosen');
      else flight.advance(seconds);
    }
    if (flight.takeNews()) post('flightAt', flight.said());
    sinceCamera += seconds;
    if (flight.playing && sinceCamera >= 0.1) {
      sinceCamera = 0;
      const [x, y, z, tx, ty, tz] = flight.at(flight.t);
      cameraSaid({ positionKm: [x, y], altM: z + liftM, targetKm: [tx, ty], targetAltM: tz }, true);
    }
  }
  function cameraSaid(camera, moving) {
    post('cameraChanged', { ...camera, moving });
    writeState('camera', camera, [seq, sourceId]);
  }

  /** Call with every JSON string a page sends. `widget` names the page it came from (or null). */
  function receive(text, widget = null) {
    if (deaf) return;
    if (loading !== null && level) { inbox.push([text, widget]); return; }
    if (typeof text !== 'string' || text.length > MAX_CHARS) { onEvent({ dir: 'note', text: 'dropped: not a string or too large' }); return; }
    let m;
    try { m = JSON.parse(text); } catch { onEvent({ dir: 'note', text: 'dropped: not JSON' }); return; }
    if (!m || typeof m !== 'object' || m.v !== 1 || typeof m.type !== 'string' || typeof m.source !== 'string' ||
        !SOURCE_RE.test(m.source) || !Number.isSafeInteger(m.seq) || m.seq < 0 || m.seq > MAX_SEQ || m.source === sourceId) {
      onEvent({ dir: 'note', text: 'dropped: not a version 1 message from a peer' });
      return;
    }
    // A seq far above our own is not believed: the message is dropped and the number not adopted.
    if (m.seq - seq > MAX_SEQ_JUMP) { onEvent({ dir: 'note', text: 'dropped: seq is too far above ours' }); return; }
    onEvent({ dir: 'in', text, message: m });
    relay(text, widget);
    if (m.seq > seq) seq = m.seq;
    const payload = m.payload && typeof m.payload === 'object' ? m.payload : {};
    if (!model.peers.has(m.source)) model.peers.set(m.source, { role: null, ready: false });
    const peer = model.peers.get(m.source);
    switch (m.type) {
      case 'hello':
        peer.role = typeof payload.role === 'string' ? payload.role : null;
        if (payload.reply !== true) {
          peer.ready = false;
          post('hello', { role: 'viewer', capabilities: caps, protocol: 1, reply: true, app: 'mock-host' });
          post('ready', {}); if (!loading) sayLevel(standing, settled ? 'ready' : 'opening');
          if (stamps.size) post('state', { patch: { ...model.state }, stamps: Object.fromEntries(stamps), snapshot: true });
          if (standing) sayLevel(loading ?? standing, loading || !settled ? 'opening' : 'ready');
        }
        break;
      case 'ready':
        peer.ready = true;
        break;
      case 'ping':
        post('pong', payload);
        break;
      case 'state': {
        const patch = payload.patch && typeof payload.patch === 'object' ? payload.patch : {};
        for (const key of STATE_KEYS) { // keys outside the protocol are ignored
          if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
          const given = payload.stamps && typeof payload.stamps === 'object' ? payload.stamps[key] : null;
          const valid = Array.isArray(given) && given.length === 2 && Number.isSafeInteger(given[0]) && given[0] >= 0 &&
            given[0] <= m.seq && typeof given[1] === 'string' && SOURCE_RE.test(given[1]);
          if (writeState(key, patch[key], valid ? [given[0], given[1]] : [m.seq, m.source])) {
            if (key === 'peakId') follow(patch.peakId);
            if (key === 'camera' && patch.camera) cameraGiven = true;
            if (key === 'camera' && flight.hasCamera) flight.stop('another view was chosen');
          }
        }
        break;
      }
      case 'hazardCells': {
        if (refuseHazards) {
          model.hazardCells = null;
          post('error', { code: 'invalid-payload', message: 'hazardCells refused by the mock host' });
          break;
        }
        const cells = Array.isArray(payload.cells) ? payload.cells : [];
        model.hazardCells = { ...payload, cells: capabilities.includes('hazardClass') ? cells : cells.filter((c) => Array.isArray(c) && c.length === 4), received: cells.length };
        break;
      }
      case 'route': case 'markers': case 'viewportRect': case 'glassRects': case 'cloudLook':
        model[m.type] = payload;
        break;
      case 'weatherLook':
        if (!capabilities.includes('weatherLook')) break;
        if (!weather.receive(payload)) post('error', { code: 'invalid-payload', message: 'weatherLook refused whole' });
        model.weather = weather.said();
        break;
      case 'flight':
        if (flies) readFlight(payload);
        break;
      default:
        break; // unknown types are ignored
    }
    onChange(model);
  }

  if (level) { seq = 1; writeState('peakId', level, [seq, sourceId]); } // said before any page is there to hear it

  return {
    sourceId,
    model,
    /** The peak on this host's screen, or null while a level opens. */
    get standing() { return loading === null ? standing : null; },
    /** The user opens another level in the host itself. */
    openLevel(peakId) {
      standing = peakId; loading = null;
      post('state', { patch: { peakId } });
      writeState('peakId', peakId, [seq, sourceId]);
      cameraGiven = false;
      setTimeout(() => { if (!cameraGiven) post('cameraChanged', { ...cameraHere(), moving: false }); sayLevel(peakId, 'ready'); }, loadMs);
      onChange(model);
    },
    /** Says its peak again, as a late or repeated copy of its first word. */
    repeat({ snapshot = false } = {}) { post('state', { patch: { peakId: standing }, stamps: { peakId: [1, sourceId] }, ...(snapshot ? { snapshot: true } : {}) }); },
    receive,
    post,
    flight,
    weather,
    advance,
    /** The user clicks the mountain or presses a flying key. */
    touch() { if (flight.hasCamera) flight.stop('user'); },
    /** The host is closed, or has started again and knows nothing any more. */
    leave() { deaf = true; },
    /** readyMs: how long its level takes to be in place; a flight that comes before that is refused, as Unreal does. */
    comeBack({ readyMs = 600 } = {}) {
      deaf = false; settled = readyMs <= 0; Object.assign(flight, new MockFlight()); Object.assign(weather, new MockWeather()); model.weather = null;
      this.start({ status: settled ? 'ready' : 'opening' });
      if (!settled) setTimeout(() => { settled = true; if (!loading) sayLevel(standing, 'ready'); }, readyMs);
    },
    /** Announce the host. Pages answer with hello and ready. */
    start({ status = 'ready' } = {}) { post('hello', { role: 'viewer', capabilities: caps, protocol: 1, reply: false, app: 'mock-host' }); post('ready', {}); if (!loading) sayLevel(standing, status); },
    sendPick(xKm, yKm, altM) { post('pick', { positionKm: [xKm, yKm], altM, button: 0 }); },
    sendCameraChanged(camera, moving = false) {
      post('cameraChanged', { ...camera, moving });
      writeState('camera', camera, [seq, sourceId]);
      onChange(model);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Browser part

function boot(doc, win) {
  const $ = (id) => doc.getElementById(id);
  const params = new URLSearchParams(win.location.search);
  const layout = params.get('layout') === 'panels' ? 'panels' : 'overlay';
  const transport = params.get('transport') === 'broadcast' ? 'broadcast' : 'ue';
  const stage = $('stage'), placeholder = $('placeholder'), logEl = $('log'), statusEl = $('status');

  // The app must come from this origin: the fake binding is only ever given to our own pages.
  let appUrl;
  try {
    appUrl = new URL(params.get('app') || '../../index.html', win.location.href);
    if (appUrl.origin !== win.location.origin) throw new Error('the app parameter must point at this origin');
  } catch (err) {
    statusEl.textContent = `Cannot load the app: ${err.message}`;
    return;
  }

  const widgets = new Map(); // name -> iframe
  const ownHazardNotes = params.get('hazardNotes') !== '0';
  let channel = null;
  let lines = 0;
  let drawnGlass = null;

  function log(dir, text) {
    const row = doc.createElement('div');
    row.className = `log__row log__row--${dir}`;
    const arrow = dir === 'in' ? 'page -> host' : dir === 'out' ? 'host -> page' : 'note';
    row.textContent = `${new Date().toISOString().slice(11, 23)}  ${arrow}  ${text.length > 600 ? `${text.slice(0, 600)} ... (${text.length} characters)` : text}`;
    logEl.append(row);
    lines += 1;
    if (lines > 500) { logEl.firstChild.remove(); lines -= 1; }
    logEl.scrollTop = logEl.scrollHeight;
  }

  // In broadcast mode the channel already reaches every page, so there is nothing to relay.
  function deliver(text, exceptWidget = null) {
    if (transport === 'broadcast') { channel.postMessage(text); return; }
    for (const [name, frame] of widgets) {
      if (name === exceptWidget) continue;
      // Unreal does this with ExecuteJavascript("window.summit8000Receive(<json>)").
      try {
        const receive = frame.contentWindow?.[UE_RECEIVE_GLOBAL];
        if (typeof receive === 'function') receive(text);
      } catch (err) { log('note', `could not deliver to ${name}: ${err.message}`); }
    }
  }

  // ?blur=0: a host that knows where the glass is but cannot blur behind it. ?cloud=0: no cloud control. ?weather=0: no changing weather.
  // ?hazardNotes=0: a host that does not write the hazard warning on its own screen.
  // ?hazardClass=0: a host from before the class of a hazard cell. ?refuse=hazardCells: one that refuses them.
  const without = [params.get('blur') === '0' && 'glassBlur', params.get('hazardClass') === '0' && 'hazardClass', params.get('hazardNotes') === '0' && 'hazardNotes', params.get('cloud') === '0' && 'cloudLook', params.get('weather') === '0' && 'weatherLook', params.get('flight') === '0' && 'flight'];
  // ?flight=0: a host that does not fly by itself (?flight2=0: the second one). ?lift=<m>: its ground lifts a flight by so much.
  // ?peak=<id>: the level open at the start (Everest, as in Unreal). ?load=<ms>: how long a level takes. ?missing=<id>: no level
  // of it. ?says=level: the host says when a level is in place. ?late=<ms>: the host starts that long after the page. ?hosts=2: two of them.
  const lateMs = Number(params.get('late')) || 0, hosts = [];
  const levels = (n) => ({ level: n ? params.get('peak2') || 'everest' : params.get('peak') || 'everest', loadMs: Number(params.get(n ? 'load2' : 'load') ?? 300) || 0, missing: (params.get('missing') ?? '').split(','), saysLevel: params.get('says') === 'level' });
  const host = createMockHost({
    ...levels(0),
    capabilities: MOCK_CAPABILITIES.filter((c) => !without.includes(c)),
    refuseHazards: params.get('refuse') === 'hazardCells',
    liftM: Number(params.get('lift')) || 0,
    send: (text) => deliver(text),
    relay: (text, from) => { if (transport === 'ue') deliver(text, from); },
    onEvent: (e) => log(e.dir, e.text),
    onChange: draw,
  });
  hosts.push(host);
  if (params.get('hosts') === '2') {
    const second = createMockHost({ ...levels(1), sourceId: 'mock-unreal-2', capabilities: MOCK_CAPABILITIES.filter((c) => !(params.get('flight2') === '0' && c === 'flight')), send: (text) => { deliver(text); host.receive(text); } });
    hosts.push(second);
    if (params.get('late2')) second.leave(); // ?late2=1: the second is not there until comeBack() is called
  }
  const toHosts = (text, from) => { for (const h of hosts) h.receive(text, from); };

  // The sky as this host would draw it, in words: "Storm: closed-in 70 %, snow 80 %, wind 70 % from 270, grey 90 %, 4.0 s to go".
  function weatherLine(w) {
    if (!w.set) return 'changing weather: not in force';
    const v = w.shown, pc = (x) => `${Math.round(x * 100)} %`;
    return `changing weather: ${w.set.phase}, ${w.set.look} ${pc(v.amount)}, snow ${pc(v.snow)}, wind ${pc(v.wind)} from ${w.set.windFromDeg}, grey ${pc(v.grey)}, ${w.held ? 'HELD' : w.left > 0 ? `${w.left.toFixed(1)} s to go` : 'there'}`;
  }

  // What a host has to say about the layer: ground without colour must not read as "no hazard".
  function hazardLine(model) {
    const h = model.hazardCells;
    if (!model.state.layers?.hazards) return 'off';
    if (!h || h.status === 'failed' || (!h.status && !h.cells.length) || (h.received > 0 && !h.cells.length)) return `Hazard areas could not be shown. This does not mean there is no hazard.${h?.reason ? ` (${h.reason})` : ''}`;
    if (h.status === 'working') return 'Hazard areas are not shown yet.';
    return h.cells.length ? `${h.cells.length} cells${h.cells.every((c) => c.length > 4) ? ' with their class' : ', no class'}` : 'No ground here meets the slope limits. This does not mean there is no hazard.';
  }

  function draw(model) {
    const peers = [...model.peers].map(([id, p]) => `${id} (${p.role ?? '?'}${p.ready ? ', ready' : ''})`);
    statusEl.textContent = `Layout: ${layout}. Transport: ${transport}. Peers: ${peers.length ? peers.join(', ') : 'none yet'}.`;
    const r = model.viewportRect;
    if (layout === 'overlay') {
      if (r && r.visible !== false) {
        Object.assign(placeholder.style, { display: 'flex', left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px` });
      } else placeholder.style.display = 'none';
    }
    if (layout === 'overlay') drawGlass(model.glassRects);
    const own = doc.querySelector('.host-notes'), warn = ownHazardNotes && (model.state.layers?.hazards === true || model.hazardCells?.cells.length > 0);
    if (own) own.dataset.hazardNotes = String(warn);
    if (own) own.textContent = `Host notes stand here (placeholder)\nabout 140 px high${warn ? '\nHazard areas from slope shape only. Not an avalanche forecast.\nColour: type of ground. Outline: how serious, not how likely.' : ''}`;
    const s = model.state;
    const info = [
      'UNREAL VIEWPORT (placeholder)',
      r ? `rect ${r.x}, ${r.y}  ${r.width} x ${r.height} CSS px  dpr ${r.dpr}` : (layout === 'overlay' ? 'no viewportRect received' : 'docked panels: no viewportRect needed'),
      `glass rects ${model.glassRects?.rects.length ?? '-'}  notes ${model.glassRects?.notes ? `${model.glassRects.notes.x}, ${model.glassRects.notes.y}` : '-'}`,
      `on screen: ${host.standing ?? 'opening a level'}`,
      `peak ${s.peakId ?? '-'}  route ${s.routeId ?? '-'}  now ${s.now ?? '-'}`,
      `selected ${s.selectedMemberId ?? '-'}  weather ${s.weatherScenario ?? '-'}`,
      weatherLine(host.weather),
      `cloud ${model.cloudLook ? JSON.stringify(model.cloudLook) : '-'}`,
      `layers ${s.layers ? Object.keys(s.layers).filter((k) => s.layers[k]).join(' ') || 'none' : '-'}`,
      `camera ${s.camera ? JSON.stringify(s.camera) : '-'}`,
      `sun ${s.sun ? `${s.sun.azimuthDeg} / ${s.sun.elevationDeg}` : '-'}`,
      `route points ${model.route?.polyline?.length ?? '-'}  markers ${model.markers?.markers?.length ?? '-'}`,
      `hazards: ${hazardLine(model)}`,
      layout === 'overlay'
        ? 'The page lies over this box; use "Send pick" to send a pick.'
        : 'Click here to send a pick (the box is treated as a 32 km map, north up).',
    ];
    $('placeholder-text').textContent = info.join('\n');
  }

  // What the host does with glassRects: blur behind each shell, and its notes in the corner given.
  // Plates and other clickable areas are outlined. All of it lies under the page.
  function drawGlass(message) {
    const layer = $('glass');
    if (!layer || message === drawnGlass) return;
    drawnGlass = message;
    layer.replaceChildren(...(message?.rects ?? []).map((r) => {
      const box = doc.createElement('div');
      box.className = `rect${r.blur ? ' rect--blur' : ''}`;
      Object.assign(box.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: `${r.radius}px` });
      return box;
    }));
    if (!message?.notes) return;
    const notes = doc.createElement('p');
    notes.className = 'host-notes';
    notes.textContent = 'Host notes stand here (placeholder)\nabout 140 px high';
    Object.assign(notes.style, { left: `${message.notes.x}px`, bottom: `${message.windowHeight - message.notes.y}px` });
    layer.append(notes);
  }

  function addWidget(name, url) {
    const frame = doc.createElement('iframe');
    frame.title = `App page: ${name}`;
    frame.className = `widget widget--${name}`;
    if (transport === 'ue') {
      frame.addEventListener('load', () => setTimeout(() => {
        // Stand-in for SWebBrowser::BindUObject("summit8000", Object): window.ue.summit8000,
        // names in lower case. Installed after load, so the page has to cope with a late binding.
        try {
          frame.contentWindow.ue = { [UE_BINDING_NAME]: { [UE_SEND_FUNCTION]: (text) => toHosts(text, name) } };
          log('note', `fake window.ue.${UE_BINDING_NAME}.${UE_SEND_FUNCTION} given to ${name}`);
        } catch (err) { log('note', `could not bind ${name}: ${err.message}`); }
      }, lateMs));
    }
    frame.src = url.href;
    widgets.set(name, frame);
    stage.append(frame);
  }

  function urlFor(extra) {
    const url = new URL(appUrl.href);
    for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
    url.searchParams.set('bridge', transport);
    return url;
  }

  stage.dataset.layout = layout;
  // ?start=live, ?globe=flat, ?route= and ?view=<id> are passed on to the page.
  const passed = Object.fromEntries(['start', 'globe', 'route'].filter((k) => params.get(k)).map((k) => [k, params.get(k)]));
  const overlayUrl = urlFor({ embed: 'overlay', ...passed });
  if (params.get('view')) overlayUrl.hash = `#/${params.get('view')}`;
  if (layout === 'overlay') addWidget('overlay', overlayUrl);
  else for (const panel of PANELS) addWidget(panel, urlFor({ embed: 'panel', panel }));

  if (transport === 'broadcast') {
    channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    channel.onmessage = (event) => toHosts(event.data, null);
    setTimeout(() => { for (const h of hosts) h.start(); }, lateMs); // the pages may already be running
  }

  const num = (id) => Number($(id).value);
  $('send-pick').addEventListener('click', () => host.sendPick(num('pick-x'), num('pick-y'), num('pick-alt')));
  $('send-camera').addEventListener('click', () => host.sendCameraChanged({
    positionKm: [num('cam-x'), num('cam-y')], altM: num('cam-alt'),
    targetKm: [num('tgt-x'), num('tgt-y')], targetAltM: num('tgt-alt'),
  }));
  $('send-unknown').addEventListener('click', () => host.post('somethingNew', { note: 'a type this version does not know' }));
  $('send-malformed').addEventListener('click', () => { log('out', '{not json'); deliver('{not json'); });
  $('clear-log').addEventListener('click', () => { logEl.replaceChildren(); lines = 0; });
  placeholder.addEventListener('click', (event) => {
    const box = placeholder.getBoundingClientRect();
    const xKm = ((event.clientX - box.left) / box.width - 0.5) * 32;
    const yKm = (0.5 - (event.clientY - box.top) / box.height) * 32;
    host.sendPick(Math.round(xKm * 1000) / 1000, Math.round(yKm * 1000) / 1000, num('pick-alt'));
  });
  // The hosts' frames. A slow browser gives long ones; the time that has passed counts, as in Unreal.
  let before = performance.now();
  setInterval(() => { const now = performance.now(), s = (now - before) / 1000; before = now; for (const h of hosts) h.advance(s); if (host.weather.left > 0 && !host.weather.held) draw(host.model); }, 40);
  draw(host.model);
  win.__mockHost = host;
  win.__mockHosts = hosts;
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') boot(document, window);
