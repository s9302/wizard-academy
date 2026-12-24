// Where something was over the last half second or so. Everyone sees monsters
// and bosses a little in the past, so a shot counts against where its target
// was then, on the shooter's screen.

import type { Vec3 } from "../../shared/src/protocol.ts";

const KEEP_MS = 600;

export class Trail {
  private list: { time: number; p: Vec3 }[] = [];

  add(time: number, p: Vec3): void {
    this.list.push({ time, p });
    while (this.list.length > 2 && time - this.list[1].time > KEEP_MS) this.list.shift();
  }

  // Where it was then (null: nothing known yet).
  at(when: number): Vec3 | null {
    const t = this.list;
    for (let i = t.length - 1; i > 0; i--) {
      if (t[i - 1].time > when) continue;
      const k = Math.min(1, (when - t[i - 1].time) / (t[i].time - t[i - 1].time || 1));
      const [a, b] = [t[i - 1].p, t[i].p];
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
    return t[0]?.p ?? null;
  }
}
