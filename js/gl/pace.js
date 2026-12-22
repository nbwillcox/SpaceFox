// Decides when the picture should give up pixels or detail for speed. Pure logic (no page, no renderer), driven by
// tests/pace.test.js. Some screens and browsers only draw 30 times a second (30 Hz TVs, battery savers): that is not
// a slow graphics card, and turning the graphics down would not make it any faster.
export class Pace {
  constructor() { this.ms = 16; this.own = 16.7; this.seen = []; this.slowT = this.fastT = this.okT = 0; this.from = 0; this.cut = false; }
  // nothing is being drawn (title screen): the time between frames is the display's own pace
  rest(dt) {
    if (dt > 0.25 || dt <= 0) return;
    this.seen.push(dt * 1000); if (this.seen.length > 31) this.seen.shift();
    if (this.seen.length >= 15) this.own = Math.min(45, [...this.seen].sort((a, b) => a - b)[this.seen.length >> 1]);
  }
  // one drawn frame. Returns null, { pr } (new pixel ratio), 'down' (one graphics level lower),
  // 'keep' (the lower level helped, remember it) or 'undo' (it did not help, go back up)
  tick(dt, pr, max, auto, lowest) {
    if (dt > 0.25 || dt <= 0) return null;
    this.ms += (dt * 1000 - this.ms) * 0.06;
    const slow = this.ms > Math.max(26, this.own * 1.3);
    if (slow) { this.slowT += dt; this.fastT = this.okT = 0; }
    else { this.slowT = 0; this.okT += dt; this.fastT = this.ms < 15.5 ? this.fastT + dt : 0; }
    if (this.okT > 3 && this.from) { const c = this.cut; this.from = 0; this.cut = false; if (c) return 'keep'; }
    if (this.slowT > 1.2 && !this.from) this.from = this.ms;
    if (auto && this.slowT > 3 && pr <= 0.8) {
      if (!lowest) { this.cut = true; this.again(); return 'down'; }
      if (this.cut && pr <= 0.55) {
        const helped = this.ms < this.from * 0.88; this.cut = false; this.from = 0;
        if (helped) return 'keep';
        this.own = Math.min(200, this.ms); this.again(); return 'undo';
      }
    }
    if (this.slowT > 1.2 && pr > 0.55) { this.again(); return { pr: Math.max(0.55, pr - 0.15) }; }
    if (this.fastT > 6 && pr < max) { this.fastT = 0; return { pr: Math.min(max, pr + 0.1) }; }
    return pr > max + 0.01 ? { pr: max } : null;
  }
  again() { this.slowT = 0; this.ms = 18; }
}
