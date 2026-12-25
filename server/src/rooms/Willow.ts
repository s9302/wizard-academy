// The Thumping Willow's temper. It notices whoever comes near, picks a branch,
// and aims at where they'll be if they carry on like that: so stand still or
// walk straight on, and it gets you; change your mind, and it hits the grass.
// While its door is open it holds still. When nobody's close it thumps about by
// itself now and then, as long as there's someone to see it.
//
// (Being thrown is up to each player's own game, like all movement; the only
// thing at stake is your dignity.)

import type { ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { BLOW, inReach, NOTICES, turnTo, WARNING, type Willow } from "../../../shared/src/levels/willow.ts";
import type { Player } from "./Room.ts";

const FEET = 0.9; // from the middle of a player to their feet
const HIGHEST = 13; // m: over the crown, on a broom, you're safe
const HOLLOW = 2.6; // m from its middle: inside the tree, or in its doorway
const WATCHED = 45; // m: it only bothers to thump about by itself with someone this close
const BUSY = WARNING + (BLOW.rest + BLOW.back) * 1000; // ms a blow keeps a branch
const STALE = 400; // ms: someone who hasn't moved for this long stands still

const between = (a: number, b: number) => a + Math.random() * (b - a);

type Walk = { p: Vec3; v: Vec3; at: number };

export class WillowTemper {
  private tree: Willow;
  private broadcast: (msg: ServerMsg) => void;
  private busy: number[]; // until when, by branch
  private walks = new Map<number, Walk>();
  private next = 0; // the earliest next blow at someone
  private idle = 0; // the next one at nobody
  private alone = true;

  constructor(tree: Willow, broadcast: (msg: ServerMsg) => void) {
    this.tree = tree;
    this.broadcast = broadcast;
    this.busy = tree.limbs.map(() => 0);
  }

  // Someone moved: how fast, and which way?
  moved(id: number, from: Vec3, to: Vec3, now: number): void {
    if (Math.hypot(to[0] - this.tree.pos[0], to[2] - this.tree.pos[2]) > WATCHED) {
      this.walks.delete(id);
      return;
    }
    const w = this.walks.get(id);
    const s = w ? Math.max(0.03, (now - w.at) / 1000) : 1;
    const v = from.map((_, i) => {
      const fast = w ? (to[i] - from[i]) / s : 0;
      return (w?.v[i] ?? 0) * 0.5 + Math.max(-18, Math.min(18, fast)) * 0.5;
    }) as Vec3;
    this.walks.set(id, { p: to, v, at: now });
  }

  left(id: number): void {
    this.walks.delete(id);
  }

  // calm: someone pressed the knot.
  tick(players: Iterable<Player>, calm: boolean, now: number): void {
    if (calm) {
      this.next = Math.max(this.next, now + 350);
      this.idle = Math.max(this.idle, now + 3000);
      return;
    }
    const { pos } = this.tree;
    const close: Player[] = [];
    let watched = false;
    for (const p of players) {
      const far = Math.hypot(p.p[0] - pos[0], p.p[2] - pos[2]);
      if (far < WATCHED) watched = true;
      const feet = p.p[1] - FEET - pos[1];
      if (far < NOTICES && far > HOLLOW && feet > -0.6 && feet < HIGHEST) close.push(p);
    }
    if (close.length) {
      if (this.alone) this.next = Math.max(this.next, now + 250); // (it has to notice you first)
      this.alone = false;
      if (now < this.next) return;
      const who = close[Math.floor(Math.random() * close.length)];
      const w = this.walks.get(who.conn.id);
      const ahead = w && now - w.at < STALE ? (WARNING / 1000) * between(0.45, 1.05) : 0;
      const at = who.p.map((c, i) => c + (w?.v[i] ?? 0) * ahead) as Vec3;
      // On foot it aims for the ground you stand on; on a broom, for you.
      const high = who.p[1] - FEET - pos[1] > 2.4;
      this.strike([at[0], high ? Math.max(pos[1] + 1.5, at[1]) : pos[1], at[2]], now);
      this.next = now + between(850, 1600);
      this.idle = now + between(5000, 9000);
      return;
    }
    this.alone = true;
    if (!watched || now < this.idle) return;
    this.idle = now + between(5000, 10_000);
    const [a, r] = [between(0, Math.PI * 2), between(4.5, 9)];
    this.strike([pos[0] + Math.sin(a) * r, pos[1], pos[2] + Math.cos(a) * r], now);
  }

  // With the nearest branch that isn't busy.
  private strike(want: Vec3, now: number): void {
    const to = inReach(this.tree, want).map((c) => Math.round(c * 100) / 100) as Vec3;
    let limb = -1;
    for (let i = 0; i < this.busy.length; i++) {
      if (this.busy[i] > now || turnTo(this.tree, i, to) > 1.5) continue;
      if (limb < 0 || turnTo(this.tree, i, to) < turnTo(this.tree, limb, to)) limb = i;
    }
    if (limb < 0) return;
    this.busy[limb] = now + BUSY;
    this.broadcast({ t: "whip", limb, to, at: now + WARNING });
  }
}
