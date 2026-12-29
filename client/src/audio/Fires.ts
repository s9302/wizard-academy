// Fires crackle: the torch or hearth nearest you, once you're close to one.
// (One at a time: a hall full of torches would be a hiss.)

import { type Playing, sound, type Vec3 } from "./Sound.ts";

export type Fire = { at: Vec3; big: number }; // big: how wide its flames are (m)

const EARSHOT = 11; // m

export class Fires {
  private fires: Fire[];
  private near: Fire | null = null;
  private playing: Playing | null = null;
  private next = 0;

  constructor(fires: Fire[]) {
    this.fires = fires;
  }

  // ear: where you are. now: s.
  update(ear: { x: number; y: number; z: number }, now: number): void {
    if (now < this.next) return;
    this.next = now + 0.3;
    const far = (f: Fire) => Math.hypot(f.at[0] - ear.x, (f.at[1] - ear.y) * 1.6, f.at[2] - ear.z);
    let best: Fire | null = null;
    let least = EARSHOT;
    for (const f of this.fires) {
      const d = far(f);
      if (d < least) [best, least] = [f, d];
    }
    // (Halfway between two, it doesn't jump back and forth.)
    if (this.near && best && best !== this.near && far(this.near) < least + 1.5) return;
    if (best === this.near && (this.playing || !best)) return;
    this.playing?.stop(0.6);
    this.near = best;
    this.playing = best && sound.loop("fire", { at: best.at, volume: best.big > 0.5 ? 0.9 : 0.45, reach: EARSHOT + 2, fade: 0.6 });
  }

  dispose(): void {
    this.playing?.stop(0.2);
    this.playing = null;
    this.fires = [];
    this.near = null;
  }
}
