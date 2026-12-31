// The host half of `weatherLook` (unreal/EMBED.md, section 8b), as the mock host and the tests use it: it goes evenly
// from what it shows to the new values, holds, and hands the sky back. Written by hand, without the page's code.

const LOOKS = ['clear', 'wisps', 'collar', 'sea', 'closed-in'], PHASES = ['clear', 'building', 'storm', 'clearing'];
const SHARES = ['amount', 'snow', 'wind', 'grey'];
const num = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;

export class MockWeather {
  constructor() { this.set = null; this.held = false; this.left = 0; this.over = 0; this.shown = { amount: 0, snow: 0, wind: 0, grey: 0 }; this.from = { ...this.shown }; this.got = []; this.refused = 0; }
  /** Takes a payload, or refuses it whole: returns false. A value that is missing keeps its last. */
  receive(p) {
    const bad = () => { this.refused += 1; return false; };
    if (!p || typeof p !== 'object') return bad();
    if (Object.keys(p).length === 0) { this.got.push(p); Object.assign(this, { set: null, held: false, left: 0, over: 0 }); return true; }
    if (p.hold !== undefined) { if (p.hold !== true) return bad(); this.got.push(p); this.held = true; return true; }
    if ((p.phase !== undefined && !PHASES.includes(p.phase)) || (p.look !== undefined && !LOOKS.includes(p.look))) return bad();
    if (SHARES.some((k) => p[k] !== undefined && !num(p[k], 1)) || (p.windFromDeg !== undefined && !num(p.windFromDeg, 360)) || (p.overSeconds !== undefined && !num(p.overSeconds, 120))) return bad();
    this.got.push(p);
    this.set = { ...this.set, ...p }; delete this.set.hold;
    this.held = false; this.from = { ...this.shown }; this.over = this.left = p.overSeconds ?? 0;
    this.advance(0);
    return true;
  }
  advance(seconds) {
    if (!this.set || this.held) return;
    this.left = Math.max(0, this.left - seconds);
    const k = this.over > 0 ? 1 - this.left / this.over : 1;
    for (const q of SHARES) this.shown[q] = this.from[q] + ((this.set[q] ?? this.from[q]) - this.from[q]) * k;
  }
  said() { return this.set && { ...this.set, held: this.held }; }
}
