// An estimate of the server's clock, so server timestamps (when someone was
// where, when your run started) can be compared with "now" on this machine.
//
// Every message stamped with server time is a sample of (server clock - our
// clock), off by however long the message took to arrive. The fastest
// messages give the best (highest) samples, so the highest one recently is
// the one to go by, forgotten slowly in case the network gets slower.
//
// Everyone else is drawn by this clock, so it mustn't stutter: a better
// sample never makes it jump, it runs a hair faster or slower until it's
// there.

const FORGET = 0.015; // ms per ms
const SLEW = 0.04; // it runs at most 4% fast or slow
const JUMP_MS = 300; // this far off (just joined, the laptop slept): jump after all

export class ServerClock {
  private best: number | null = null;
  private bestAt = 0;
  private offset = 0;
  private last = 0;

  get ready(): boolean {
    return this.best !== null;
  }

  note(serverTime: number): void {
    const now = performance.now();
    const sample = serverTime - now;
    if (this.best === null) {
      this.best = this.offset = sample;
      this.last = now;
    } else this.best = Math.max(sample, this.best - (now - this.bestAt) * FORGET);
    this.bestAt = now;
  }

  now(): number {
    const now = performance.now();
    if (this.best !== null) {
      const gap = this.best - this.offset;
      const most = (now - this.last) * SLEW;
      this.offset += Math.abs(gap) > JUMP_MS ? gap : Math.max(-most, Math.min(most, gap));
      this.last = now;
    }
    return now + this.offset;
  }
}
