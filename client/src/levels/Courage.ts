// Gryffindor's test of courage, as you go through it: steps that show themselves
// when you're nearly on them, flames that bow to whoever keeps walking, and a
// fire that carries you. (Its rules: shared courage.ts. What it looks like:
// courageLooks.ts.)
//
// There's nothing to draw in here, so the tests can walk through it.

import RAPIER from "@dimforge/rapier3d-compat";
import { caught, type Courage as Def, footing, type From, inRoom, inShaft, ride } from "../../../shared/src/levels/courage.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import type { PlayerController } from "../PlayerController.ts";

const FEET = 0.9;
const SHOWS = [1.15, 2.1]; // m: a step is all there when you're this close, and nowhere from here on
const GATE = {
  sees: 2.6, // m in front of it: it watches how you come on
  wide: 1.3, // m to either side
  brave: 1.6, // m/s toward it: brave enough
  patience: 0.55, // s: longer than that, right in front of it...
  close: 1.5, // m
  throws: [7, 3.2, 0.32], // ...and it throws you back: m/s, m/s up, for how many seconds
};

const KEY = "liondor-brave";
// Have you made the leap? Kept in this browser, like the castle's secrets.
export function isBrave(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false; // (no storage in this browser)
  }
}
function remember(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // (Then it's only until you leave.)
  }
}

export type CourageEvents = {
  caught(how: From): void; // the fire has you
  landed(how: From, first: boolean): void; // it has set you down. first: you've never leapt before
  blown(): void; // you stopped in front of a wall of flame
  grounded(): void; // your broom won't fly in here
};

type Ride = { how: From; from: Vec3; speed: number; t: number };

export class Courage {
  readonly def: Def;
  brave: boolean;
  // For the looks. steps: how much of each you see (0..1). gates: how far each
  // wall of flame has bowed (0..1). riding: the fire has you.
  steps: number[];
  gates: number[];
  riding: Ride | null = null;
  private stood: From = "fall"; // where you last had your feet on the ground
  private waited: number[];
  private bars: RAPIER.Collider[];
  private on: CourageEvents;

  constructor(world: RAPIER.World, def: Def, on: CourageEvents, brave = isBrave()) {
    this.def = def;
    this.on = on;
    this.brave = brave;
    this.steps = def.stones.map(() => 0);
    this.gates = def.gates.map(() => 0);
    this.waited = def.gates.map(() => 0);
    this.bars = def.barred.map(({ pos, yaw, size }) => {
      const turn = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
      const c = world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, 0.12).setTranslation(pos[0], pos[1] + size[1] / 2, pos[2]).setRotation(turn));
      c.setEnabled(!brave);
      return c;
    });
  }

  // One physics step. True: the fire moves you now, not your own feet.
  step(dt: number, player: PlayerController): boolean {
    if (player.flying) {
      this.riding = null;
      return false;
    }
    const p = player.position.toArray();
    if (this.riding) {
      const r = this.riding;
      r.t += dt;
      const to = ride(this.def, r.how, r.from, r.speed, r.t);
      if (to) {
        player.guide(to[0], to[1], to[2], dt);
        return true;
      }
      this.riding = null;
      const first = r.how === "leap" && !this.brave;
      if (first) {
        this.brave = true;
        remember();
        for (const c of this.bars) c.setEnabled(false);
      }
      this.stood = r.how;
      this.on.landed(r.how, first);
      return false;
    }
    if (player.isGrounded || (player.broom && inRoom(p, this.def))) this.stood = footing(p, this.def);
    if (player.broom && inShaft(p, this.def)) {
      player.setBroom(false);
      this.on.grounded();
    }
    if (caught(p, this.def)) {
      this.riding = { how: this.stood, from: p, speed: Math.max(0, -player.verticalSpeed), t: 0 };
      this.on.caught(this.stood);
      return true;
    }
    this.watch(dt, p, player);
    return false;
  }

  // The server moved you somewhere: whatever had you, it hasn't any more.
  letGo(): void {
    this.riding = null;
    this.stood = "fall";
  }

  private watch(dt: number, p: Vec3, player: PlayerController): void {
    if (!inShaft(p, this.def)) {
      this.steps.fill(0);
      return;
    }
    const ease = (from: number, to: number, speed: number) => from + (to - from) * Math.min(1, dt * speed);
    this.def.stones.forEach(([x, y, z], i) => {
      const near = Math.abs(p[1] - FEET - y) < 2.2 ? (SHOWS[1] - Math.hypot(p[0] - x, p[2] - z)) / (SHOWS[1] - SHOWS[0]) : 0;
      this.steps[i] = ease(this.steps[i], Math.max(0, Math.min(1, near)), 11);
    });
    this.def.gates.forEach(({ pos, yaw }, i) => {
      const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
      const [x, z] = [p[0] - pos[0], p[2] - pos[2]];
      const past = x * s + z * c; // (below 0: it's still ahead of you)
      const aside = Math.abs(x * c - z * s);
      const here = aside < GATE.wide && Math.abs(p[1] - FEET - pos[1]) < 2.5;
      const speed = player.velocity.x * s + player.velocity.z * c;
      const going = Math.abs(speed) > GATE.brave;
      const through = here && (past > -0.25 ? past < 0.9 : past > -GATE.sees && going);
      this.gates[i] = ease(this.gates[i], through ? 1 : 0, through ? 9 : 3.5);
      const dawdles = here && past > -GATE.close && past < 0.25 && !going;
      this.waited[i] = dawdles ? this.waited[i] + dt : 0;
      if (this.waited[i] < GATE.patience) return;
      this.waited[i] = 0;
      const [back, up, seconds] = GATE.throws;
      player.knock(-s * back, up, -c * back, seconds);
      this.on.blown();
    });
  }
}
