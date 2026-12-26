// What happens under the trapdoor, as you go through it: the dog, the plant,
// the keys, the chessmen, the flasks and the mirror. (Its rules, and where it
// all is: shared ordeal.ts. What it looks like: stoneLooks.ts.)
//
// There's nothing to draw in here, so the tests can walk through it. It's your
// own game's business: somebody who cheats only cheats himself, of scenery.

import RAPIER from "@dimforge/rapier3d-compat";
import { BREWS, keyAt, MEN, type Ordeal, ORDERS, squareAt } from "../../../shared/src/levels/ordeal.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { inZone } from "../../../shared/src/levels/types.ts";
import type { PlayerController } from "../PlayerController.ts";

const FEET = 0.9;
const STILL = 0.5; // m/s
const MOVE = 1.7; // seconds a chessman takes over a move
const REST = 0.7; // ...and before the next

export type StoneEvents = {
  woke(): void; // the dog has seen you
  bitten(): void; // ...and thrown you out
  held(): void; // you struggled, and the plant pulls tighter
  released(): void; // it lets you through
  wrongKey(): void;
  caught(): void; // you have the old key
  locked(): void; // you tried the door without it
  unlocked(): void;
  moved(at: Vec3): void; // a chessman grinds across the board
  taken(at: Vec3): void; // ...and smashes another
  lost(): void; // that wasn't it: they go back to their squares
  mate(): void;
  drank(what: (typeof BREWS)[number]): void;
  burned(): void; // you walked into a fire
  found(first: boolean): void; // the mirror
};

export type Piece = { id: string; at: Vec3; gone: number }; // gone: 0 there .. 1 smashed
type Prompt = { label: string; act: () => void };

export class Stone {
  readonly def: Ordeal;
  // For the looks.
  time = 0; // s
  asleep = 1; // the dog: 0 awake .. 1 asleep
  snaps = 0; // seconds since he last snapped at you (counts down from 1)
  grip = 1; // the plant: 1 closed .. 0 it has let go
  hasKey = false;
  opened = 0; // the door the key's for: 0 .. 1
  pieces = new Map<string, Piece>();
  mated = false;
  gate = 0; // the way on behind the chessmen: 0 .. 1
  cool = { ahead: 0, behind: 0 }; // seconds the fires can't hurt you
  lit = false; // purple fire behind you
  gazing = 0; // 0..1, how nearly the mirror has decided
  found = false;
  drunk: boolean[] = BREWS.map(() => false);

  private on: StoneEvents;
  private calm = 0;
  private struggled = 0;
  private open = 0; // seconds it stays open
  private awakeFor = 0;
  private bars: Record<"snare" | "lock" | "gate" | "ahead" | "behind", RAPIER.Collider>;
  private men = new Map<string, RAPIER.Collider>();
  private play: { moves: [string, string][]; wins: boolean; t: number; from: Vec3; i: number; hit: boolean } | null = null;
  private burnt = 0;

  constructor(world: RAPIER.World, def: Ordeal, on: StoneEvents) {
    this.def = def;
    this.on = on;
    const bar = (x: number, y: number, z: number, w: number, h: number, d: number) => world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z));
    const [x0, x1, z0, z1] = def.snare.area;
    const { keys, chess, flasks } = def;
    this.bars = {
      snare: bar((x0 + x1) / 2, def.snare.y - 0.15, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0),
      lock: bar(keys.door[0], keys.door[1] + keys.high / 2, keys.door[2], 0.3, keys.high, keys.wide),
      gate: bar(chess.door[0], chess.door[1] + chess.high / 2, chess.door[2] + 0.15, chess.wide, chess.high, 0.16),
      ahead: bar(flasks.ahead.pos[0], flasks.ahead.pos[1] + 1.6, flasks.ahead.pos[2], 0.24, 3.2, flasks.ahead.wide),
      behind: bar(flasks.behind.pos[0], flasks.behind.pos[1] + 1.6, flasks.behind.pos[2] - 0.15, flasks.behind.wide, 3.2, 0.16),
    };
    this.bars.behind.setEnabled(false);
    for (const m of MEN) {
      const at = squareAt(m.at);
      this.pieces.set(m.id, { id: m.id, at, gone: 0 });
      this.men.set(m.id, world.createCollider(RAPIER.ColliderDesc.cuboid(0.48, 1.2, 0.48).setTranslation(at[0], at[1] + 1.2, at[2])));
    }
  }

  // Are you anywhere it matters? (Nothing down there moves otherwise.)
  near(p: Vec3): boolean {
    return (p[1] < -8 && p[0] > 38 && p[2] > -16) || inZone(p, this.def.fluffy.room);
  }

  // One physics step, before you move. asleep: somebody has played the harp.
  // light: you've a light with you (the plant hates it).
  step(dt: number, player: PlayerController, asleep: boolean, light = false): void {
    this.time += dt;
    const p = player.position.toArray();
    this.dog(dt, p, player, asleep);
    this.board(dt);
    const up = (v: number, to: boolean, s: number) => Math.max(0, Math.min(1, v + (to ? dt : -dt) / s));
    this.gate = up(this.gate, this.mated, 2.2);
    this.opened = up(this.opened, this.opened > 0, 1.6);
    if (!this.near(p) || player.flying) {
      this.gazing = 0;
      return;
    }
    this.plant(dt, p, player, light);
    this.fires(dt, p, player);
    this.mirror(dt, p, player);
  }

  // ---- The dog ----
  private dog(dt: number, p: Vec3, player: PlayerController, asleep: boolean): void {
    const f = this.def.fluffy;
    const was = this.asleep;
    this.asleep = Math.max(0, Math.min(1, this.asleep + (asleep ? dt / 2.2 : -dt / 0.9)));
    this.snaps = Math.max(0, this.snaps - dt * 1.6);
    if (!inZone(p, f.room) || player.flying) {
      this.awakeFor = 0;
      return;
    }
    if (this.awakeFor === 0 && !asleep) this.on.woke();
    else if (was > 0.6 && this.asleep <= 0.6 && !asleep) this.on.woke();
    this.awakeFor += dt;
    if (this.asleep > 0.5 || this.snaps > 0) return;
    const close = Math.hypot(p[0] - f.chest[0], p[2] - f.chest[1]) < f.reach || Math.hypot(p[0] - f.trap[0], p[2] - f.trap[1]) < f.near;
    if (!close) return;
    this.snaps = 1;
    const [x, z] = [f.out[0] - p[0], f.out[1] - p[2]];
    const d = Math.hypot(x, z) || 1;
    if (player.broom) player.setBroom(false);
    player.knock((x / d) * 9, 4.2, (z / d) * 9, 0.45);
    this.on.bitten();
  }

  // ---- The plant ----
  private plant(dt: number, p: Vec3, player: PlayerController, light: boolean): void {
    const s = this.def.snare;
    const [x0, x1, z0, z1] = s.area;
    const feet = p[1] - FEET;
    const inside = p[0] > x0 && p[0] < x1 && p[2] > z0 && p[2] < z1;
    this.open = Math.max(0, this.open - dt);
    if (inside && feet > s.y - 0.4 && feet < s.y + 0.6 && this.open === 0) {
      const v = player.velocity;
      const moves = Math.hypot(v.x, v.z) > STILL || Math.abs(v.y) > 1.5;
      if (moves) {
        this.calm = 0;
        this.struggled += dt;
        if (this.struggled > 0.7) {
          this.struggled = -2.2;
          player.slow(1.6, 0.3);
          this.on.held();
        }
      } else this.calm += dt;
      if (light || this.calm > s.calm) {
        this.open = 3;
        this.calm = this.struggled = 0;
        this.on.released();
      }
    } else if (!inside || feet < s.y - 0.4) this.calm = this.struggled = 0;
    // (It doesn't close with you in the middle of it.)
    const between = inside && feet < s.y + 0.2 && p[1] + FEET > s.y - 0.5;
    if (between && this.open > 0) this.open = Math.max(this.open, 0.3);
    this.grip = Math.max(0, Math.min(1, this.grip + (this.open > 0 ? -dt / 0.5 : dt / 1.4)));
    this.bars.snare.setEnabled(this.open === 0);
  }

  // ---- The chessmen ----
  private board(dt: number): void {
    const g = this.play;
    if (!g) return;
    g.t += dt;
    const move = g.moves[g.i];
    if (!move) {
      if (g.t < (g.wins ? 0.4 : 1.8)) return;
      this.play = null;
      if (g.wins) {
        this.mated = true;
        this.on.mate();
        this.bars.gate.setEnabled(false);
      } else {
        for (const m of MEN) this.place(m.id, squareAt(m.at), 0);
        this.on.lost();
      }
      return;
    }
    const piece = this.pieces.get(move[0])!;
    if (g.t === dt) {
      g.from = piece.at;
      this.on.moved(piece.at);
    }
    const to = squareAt(move[1]);
    const k = Math.min(1, g.t / MOVE);
    const e = k * k * (3 - 2 * k);
    // Whoever stands there gets out of it the hard way.
    const victim = [...this.pieces.values()].find((o) => o !== piece && o.gone === 0 && Math.hypot(o.at[0] - to[0], o.at[2] - to[2]) < 0.1);
    if (victim && k > 0.72 && !g.hit) {
      g.hit = true;
      this.place(victim.id, victim.at, 0.01);
      this.on.taken(victim.at);
    }
    for (const o of this.pieces.values()) if (o.gone > 0) o.gone = Math.min(1, o.gone + dt / 0.5);
    this.place(piece.id, [g.from[0] + (to[0] - g.from[0]) * e, to[1], g.from[2] + (to[2] - g.from[2]) * e], 0);
    if (g.t < MOVE + REST) return;
    g.i++;
    g.t = 0;
    g.hit = false;
  }
  private place(id: string, at: Vec3, gone: number): void {
    const piece = this.pieces.get(id)!;
    piece.at = at;
    piece.gone = gone;
    const c = this.men.get(id)!;
    c.setTranslation({ x: at[0], y: at[1] + 1.2, z: at[2] });
    c.setEnabled(gone === 0);
  }
  get playing(): boolean {
    return this.play !== null;
  }

  // ---- The fires ----
  private fires(dt: number, p: Vec3, player: PlayerController): void {
    const f = this.def.flasks;
    const [x0, x1, z0, z1] = f.area;
    this.cool.ahead = Math.max(0, this.cool.ahead - dt);
    this.cool.behind = Math.max(0, this.cool.behind - dt);
    const inside = p[0] > x0 && p[0] < x1 && p[2] > z0 && p[2] < z1;
    this.lit = inside && (this.lit || p[2] < z1 - 0.7);
    this.bars.behind.setEnabled(this.lit && this.cool.behind === 0);
    this.bars.ahead.setEnabled(this.cool.ahead === 0);
    this.burnt = Math.max(0, this.burnt - dt);
    if (!inside || this.burnt > 0) return;
    const touches = (pos: Vec3, wide: number, along: "x" | "z") => {
      const [a, b] = along === "x" ? [p[0] - pos[0], p[2] - pos[2]] : [p[2] - pos[2], p[0] - pos[0]];
      return Math.abs(a) < wide / 2 && Math.abs(b) < 0.75;
    };
    if (this.cool.ahead === 0 && touches(f.ahead.pos, f.ahead.wide, "z")) player.knock(-6, 2.6, 0, 0.3);
    else if (this.lit && this.cool.behind === 0 && touches(f.behind.pos, f.behind.wide, "x")) player.knock(0, 2.6, -6, 0.3);
    else return;
    this.burnt = 1;
    this.on.burned();
  }

  // ---- The mirror ----
  private mirror(dt: number, p: Vec3, player: PlayerController): void {
    const m = this.def.mirror;
    const there = Math.hypot(p[0] - m.stand[0], p[2] - m.stand[2]) < m.near && Math.abs(p[1] - FEET - m.stand[1]) < 0.8;
    const still = Math.hypot(player.velocity.x, player.velocity.z) < STILL;
    if (!there) {
      this.gazing = 0;
      return;
    }
    if (this.gazing >= 1) return;
    this.gazing = still ? this.gazing + dt / m.seconds : 0;
    if (this.gazing < 1) return;
    this.gazing = 1;
    const first = !this.found;
    this.found = true;
    this.on.found(first);
  }

  // What E would do from here.
  prompt(p: Vec3): Prompt | null {
    if (!this.near(p) || p[1] > 0) return null;
    const { keys, chess, flasks } = this.def;
    const away = (x: number, z: number) => Math.hypot(p[0] - x, p[2] - z);
    // The door with the lock.
    if (this.opened === 0 && away(keys.door[0], keys.door[2]) < 2.1 && p[0] > keys.door[0]) {
      return this.hasKey
        ? { label: "Try the old key", act: () => ((this.opened = 0.001), this.bars.lock.setEnabled(false), this.on.unlocked()) }
        : { label: "Try the door", act: () => this.on.locked() };
    }
    const [kx0, kx1, kz0, kz1] = keys.area;
    if (!this.hasKey && p[0] > kx0 && p[0] < kx1 && p[2] > kz0 && p[2] < kz1) {
      let [best, which] = [keys.reach, -1];
      for (let i = 0; i < keys.count; i++) {
        const k = keyAt(i, this.time);
        // (You reach further for the one you're after.)
        const d = Math.hypot(k[0] - p[0], k[1] - p[1] - 0.4, k[2] - p[2]) * (i ? 1.7 : 1);
        if (d < best) [best, which] = [d, i];
      }
      if (which >= 0) return { label: "Catch the key", act: () => (which ? this.on.wrongKey() : ((this.hasKey = true), this.on.caught())) };
    }
    const [cx0, cx1, cz0, cz1] = chess.area;
    if (!this.mated && !this.play && p[0] > cx0 && p[0] < cx1 && p[2] > cz0 && p[2] < cz1) {
      for (const [id, order] of Object.entries(ORDERS)) {
        const at = this.pieces.get(id)!.at;
        if (away(at[0], at[2]) < chess.reach) return { label: order.say, act: () => (this.play = { moves: order.moves, wins: !!order.wins, t: 0, from: at, i: 0, hit: false }) };
      }
    }
    if (Math.abs(p[2] - flasks.front) < flasks.reach && p[2] > flasks.at[0][2]) {
      const i = flasks.at.findIndex(([x]) => Math.abs(p[0] - x) <= 0.375);
      if (i >= 0) return { label: `Drink from the ${["first", "second", "third", "fourth", "fifth", "sixth", "seventh"][i]} flask`, act: () => this.drink(i, flasks.lasts) };
    }
    return null;
  }
  private drink(i: number, lasts: number): void {
    const what = BREWS[i];
    this.drunk[i] = true;
    if (what === "on") this.cool.ahead = lasts;
    if (what === "back") this.cool.behind = lasts;
    this.on.drank(what);
  }
}
