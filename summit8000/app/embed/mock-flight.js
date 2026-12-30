// The host's side of a flyover for the mock host: S8KEmbedFlight.h and the flight part of
// S8KEmbedSubsystem.cpp, written again in JavaScript, refusals and all. It uses nothing of the page's own
// flight.js, so that the page is tested against what Unreal does. tests/flight.test.js runs both and compares.

const num = (o, k) => typeof o?.[k] === 'number';
const text = (o, k) => (typeof o?.[k] === 'string' ? o[k].slice(0, 64) : '');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class MockFlight {
  id = ''; peakId = ''; state = ''; reason = ''; t = 0; speed = 1; fov = 38; closed = false; poses = []; news = false; since = 0;

  get playing() { return this.state === 'playing'; }
  get hasCamera() { return this.playing || this.state === 'paused'; }
  get length() { return this.poses.length ? this.poses.at(-1).t + this.join : 0; }

  receive(p) {
    const id = text(p, 'id'), action = text(p, 'action');
    if (!id || id !== this.id) {
      Object.assign(this, new MockFlight(), { id, peakId: text(p, 'peakId'), closed: p.closed === true });
      const problem = id ? this.read(p) : 'the flight has no id';
      if (problem) { this.poses = []; this.stop(problem); return; }
    } else if (!this.poses.length) { this.news = true; return; } // refused before; the page is told again
    if (num(p, 'speed') && p.speed > 0) this.speed = clamp(p.speed, 0.1, 10);
    if (num(p, 'fov') && p.fov >= 10 && p.fov <= 90) this.fov = p.fov;
    const seek = num(p, 'fromT');
    if (seek) this.t = clamp(p.fromT, 0, this.length);
    if (action === 'stop') this.stop('page');
    else if (action === 'pause') this.set('paused');
    else if (action === 'play') { if (!seek && this.state === 'ended') this.t = 0; this.set('playing'); }
    this.news = true;
  }

  read(p) {
    if (!Array.isArray(p.poses)) return 'this flight is not known and came without poses';
    if (p.poses.length < 2 || p.poses.length > 400) return 'a flight needs 2 to 400 poses';
    for (const q of p.poses) {
      const pair = (k) => Array.isArray(q?.[k]) && q[k].length === 2 && q[k].every((v) => typeof v === 'number');
      if (!q || typeof q !== 'object' || !num(q, 't') || !pair('positionKm') || !num(q, 'altM') || !pair('targetKm') || !num(q, 'targetAltM')) return 'a pose could not be read';
      if (this.poses.length ? q.t <= this.poses.at(-1).t : q.t !== 0) return 'the times do not rise from 0';
      this.poses.push({ t: q.t, v: [...q.positionKm, q.altM, ...q.targetKm, q.targetAltM] });
    }
    return this.poses.at(-1).t <= 3600 ? '' : 'the flight is longer than an hour';
  }

  set(state) { this.news = this.news || this.state !== state; this.state = state; this.reason = ''; }
  stop(why) { this.set('stopped'); this.reason = why; }

  advance(seconds) {
    if (!this.playing) return;
    this.since += seconds;
    this.t += seconds * this.speed;
    const whole = this.length;
    if (this.t < whole) return;
    if (this.closed && whole > 0) this.t %= whole; else { this.t = whole; this.set('ended'); }
  }

  takeNews() {
    const tell = this.news || (this.playing && this.since >= 0.25);
    if (tell) { this.news = false; this.since = 0; }
    return tell;
  }

  get sameEnds() { const a = this.poses[0].v, b = this.poses.at(-1).v; return a.every((v, k) => Math.abs(v - b[k]) <= 0.001); }
  get join() { return !this.closed || this.poses.length < 2 || this.sameEnds ? 0 : this.poses.at(-1).t / (this.poses.length - 1); }

  slope(i, k) {
    const p = this.poses, n = p.length;
    let a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), span = p[b].t - p[a].t;
    if (this.closed) {
      const ring = this.sameEnds ? n - 1 : n, here = i % ring;
      a = (here + ring - 1) % ring; b = (here + 1) % ring;
      span = (p[b].t - p[a].t + this.length) % this.length;
    }
    return span > 0 ? (p[b].v[k] - p[a].v[k]) / span : 0;
  }

  /** The pose at a time: eye x, y, altitude, target x, y, altitude. */
  at(time) {
    const n = this.poses.length, legs = this.join > 0 ? n : n - 1, when = (i) => (i < n ? this.poses[i].t : this.length);
    if (!n) return [0, 0, 0, 0, 0, 0];
    let i = 0;
    while (i < legs - 1 && time >= when(i + 1)) i += 1;
    const span = when(i + 1) - when(i), u = span > 0 ? clamp((time - when(i)) / span, 0, 1) : 0, u2 = u * u, u3 = u2 * u;
    return [0, 1, 2, 3, 4, 5].map((k) => (2 * u3 - 3 * u2 + 1) * this.poses[i].v[k] + (u3 - 2 * u2 + u) * span * this.slope(i, k) + (3 * u2 - 2 * u3) * this.poses[(i + 1) % n].v[k] + (u3 - u2) * span * this.slope(i + 1, k));
  }

  /** What `flightAt` says. */
  said() { return { id: this.id, t: Math.round(this.t * 100) / 100, state: this.state, ...(this.reason ? { reason: this.reason } : {}) }; }
}
