// Walking for server-side bots: follow a path from the NavGrid the way a
// person would (see stride), climb its ladders, fly off its jump pads and
// step through its teleporters. The bot brains (ChaseBot, RoyaleBot) decide
// where to go; this gets them there.

import { GRAVITY } from "../../../shared/src/constants.ts";
import type { Ladder } from "../../../shared/src/levels/types.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import type { BotPeer } from "../Connection.ts";
import type { Player } from "../rooms/Room.ts";
import type { NavGrid, Waypoint } from "./NavGrid.ts";
import { type Body, newBody, stride, turnTo, type Vec2, yawOf } from "./stride.ts";

export type { Vec2 } from "./stride.ts";

const EYE = 0.9; // capsule center above the floor
const ACCEL = 32; // m/s per second (about half a player's: they don't have reflexes to show off)
const TURN = 9; // radians/s, facing where they're going
const LOOK_TURN = 11; // ...or someone
const CLIMB = 4.2; // m/s on a ladder
const STEP_OFF = 3; // m/s, from the ladder to the ledge
const ON_LADDER = 0.42; // m from the wall
const DIVE = 2.8; // m/s, down or up through the water
const CLEAR = 0.15; // m over the bottom

export const flatDist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const approach = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));

// On a ladder, or in the air off a jump pad: to is where it ends (center).
type Crossing =
  | { kind: "ladder"; wp: Waypoint; to: Vec3; spot: Vec2; yaw: number; stage: "on" | "climb" | "off" }
  | { kind: "pad"; wp: Waypoint; from: Vec3; to: Vec3; t: number; up: number; t0: number; end: number };

export class BotWalker {
  readonly peer: BotPeer;
  protected grid: NavGrid;
  protected path: Vec2[] = [];
  protected goal: Vec2 | null = null;
  protected replanAt = 0;
  protected body: Body = newBody();
  protected lastPos: Vec3 = [0, 0, 0]; // where we are (the server's copy)
  private crossing: Crossing | null = null;
  private lastTp = -1;
  // In the water: how far below the surface it is (0: its head's out), and how
  // high it wants to be (null: at the surface). The walking knows nothing of it.
  private deep = 0;
  protected diveTo: number | null = null;
  // How far up or down it's looking (radians), for others to see.
  look = 0;

  constructor(peer: BotPeer, grid: NavGrid) {
    this.peer = peer;
    this.grid = grid;
  }

  get ry(): number {
    return this.body.ry;
  }

  get air(): boolean {
    return this.body.air || this.crossing?.kind === "pad";
  }

  get climbing(): boolean {
    return this.crossing?.kind === "ladder" && this.crossing.stage !== "off";
  }

  // The arena changed: a new walking map, and forget the old plan.
  setGrid(grid: NavGrid): void {
    this.grid = grid;
    this.forget();
  }

  private forget(): void {
    this.path = [];
    this.goal = null;
    this.replanAt = 0;
    this.crossing = null;
  }

  // Call at the start of each think(): notices server teleports (round
  // start, respawn) and forgets the old plan, and shoves (it lands standing).
  protected sync(me: Player): void {
    const moved = Math.hypot(me.p[0] - this.lastPos[0], me.p[1] - this.lastPos[1], me.p[2] - this.lastPos[2]) > 0.05;
    this.lastPos = me.p;
    if (me.tp !== this.lastTp) {
      this.lastTp = me.tp;
      this.forget();
      this.deep = 0;
      this.body = newBody(me.ry);
    } else if (moved) {
      this.crossing = null;
      this.deep = this.grid.isWater(me.p[0], me.p[2]) ? Math.max(0, this.grid.surface + EYE - me.p[1]) : 0;
      this.body = newBody(this.body.ry);
    }
  }

  protected planTo(goal: Vec2, now: number, replanMs: number): void {
    if (this.crossing) return; // finish that first
    this.goal = goal;
    this.path = this.grid.findPath([this.lastPos[0], this.lastPos[2]], goal) ?? [];
    this.replanAt = now + replanMs * (0.8 + Math.random() * 0.4); // stagger bots
  }

  protected wander(now: number): void {
    if (!this.path.length || now >= this.replanAt) this.planTo(this.grid.randomSpot(), now, 6000);
  }

  // Walk along the path for one tick. facing: someone to keep facing
  // meanwhile (omit: the way it's going).
  protected step(at: Vec3, speed: number, dt: number, facing?: Vec3): Vec3 {
    const from: Vec3 = this.deep ? [at[0], at[1] + this.deep, at[2]] : at;
    const link = this.path.findIndex((w) => (w as Waypoint).link);
    if (this.crossing) this.lastPos = this.cross(from, dt);
    else if (link === 0) {
      this.lastPos = this.enter(this.path[0] as Waypoint, from);
    } else {
      // As far as the next ladder, pad or teleporter.
      const leg = link < 0 ? this.path : this.path.slice(0, link);
      const through = link > 0 && (this.path[link] as Waypoint).link !== "ladder";
      this.lastPos = stride(this.grid, from, leg, this.body, { speed, accel: ACCEL, stop: 0, height: EYE, through }, dt);
      if (link >= 0) this.path = [...leg, ...this.path.slice(link)];
      if (this.body.stuck > 12) {
        this.path = [];
        this.body.stuck = 0;
      }
    }
    if (facing) turnTo(this.body, yawOf(facing[0] - this.lastPos[0], facing[2] - this.lastPos[2]), LOOK_TURN, dt);
    else if (!this.climbing && Math.hypot(this.body.vx, this.body.vz) > 0.5) turnTo(this.body, yawOf(this.body.vx, this.body.vz), TURN, dt);
    this.sink(dt);
    return this.lastPos;
  }

  // Down toward `diveTo`, or back up. It stays clear of the bottom, and starts up
  // before it gets to something that sticks up out of it.
  private sink(dt: number): void {
    const [x, y, z] = this.lastPos;
    const room = this.crossing ? NaN : this.grid.surface - this.grid.bedAt(x, z) - CLEAR;
    if (Number.isNaN(room)) this.deep = 0;
    else {
      const ahead = this.grid.surface - this.grid.bedAt(x, z, 1.5) - CLEAR;
      const want = this.diveTo === null ? 0 : Math.max(0, Math.min(ahead, this.grid.surface + EYE - this.diveTo));
      this.deep = Math.max(0, Math.min(room, approach(this.deep, want, (this.deep > ahead ? 3 : 1) * DIVE * dt)));
    }
    if (this.deep) this.lastPos = [x, Math.round((y - this.deep) * 1000) / 1000, z];
  }

  // At the start of a link: set off.
  private enter(wp: Waypoint, from: Vec3): Vec3 {
    const to: Vec3 = [wp[0], (wp.y ?? from[1] - EYE) + EYE, wp[1]];
    if (wp.link === "teleport") {
      this.path.shift();
      this.body.air = false;
      return to;
    }
    const l: Ladder | undefined = wp.ladder;
    if (wp.link === "ladder" && l) {
      const spot: Vec2 = [l.pos[0] + Math.sin(l.yaw) * ON_LADDER, l.pos[2] + Math.cos(l.yaw) * ON_LADDER];
      this.crossing = { kind: "ladder", wp, to, spot, yaw: l.yaw, stage: "on" };
    } else {
      // Up just past the ledge and down onto it. It drifts sideways once it's
      // nearly up there, not before (it would run into the ledge's side).
      const rise = Math.max(0, to[1] - from[1]);
      const up = Math.sqrt(2 * GRAVITY * (rise + 1));
      const t1 = (up - Math.sqrt(up * up - 2 * GRAVITY * rise)) / GRAVITY;
      const end = (up + Math.sqrt(up * up - 2 * GRAVITY * (to[1] - from[1]))) / GRAVITY;
      this.crossing = { kind: "pad", wp, from, to, t: 0, up, t0: t1 * 0.85, end };
    }
    return from;
  }

  // One tick of a ladder or a flight.
  private cross(from: Vec3, dt: number): Vec3 {
    const c = this.crossing!;
    let [x, y, z] = from;
    let done = false;
    if (c.kind === "pad") {
      c.t = Math.min(c.end, c.t + dt);
      const k = Math.max(0, (c.t - c.t0) / (c.end - c.t0));
      const e = k * k * (3 - 2 * k);
      const [px, pz] = [x, z];
      x = c.from[0] + (c.to[0] - c.from[0]) * e;
      z = c.from[2] + (c.to[2] - c.from[2]) * e;
      y = c.from[1] + c.up * c.t - (GRAVITY * c.t * c.t) / 2;
      this.body.vx = (x - px) / dt;
      this.body.vz = (z - pz) / dt;
      done = c.t >= c.end;
      if (done) y = c.to[1];
    } else {
      const [tx, tz] = c.stage === "off" ? [c.to[0], c.to[2]] : c.spot;
      const d = Math.hypot(tx - x, tz - z);
      const pace = c.stage === "climb" ? 1.5 : STEP_OFF;
      const step = Math.min(d, pace * dt);
      if (d > 1e-6) {
        x += ((tx - x) / d) * step;
        z += ((tz - z) / d) * step;
      }
      this.body.vx = this.body.vz = 0;
      if (c.stage !== "off") turnTo(this.body, c.yaw, TURN, dt);
      if (c.stage === "on" && d - step < 0.15) c.stage = "climb";
      else if (c.stage === "climb") {
        y = approach(y, c.to[1], CLIMB * dt);
        if (Math.abs(y - c.to[1]) < 1e-3) c.stage = "off";
      } else if (c.stage === "off") {
        this.body.vx = ((tx - x) / (d || 1)) * STEP_OFF;
        this.body.vz = ((tz - z) / (d || 1)) * STEP_OFF;
        done = d - step < 0.05;
      }
    }
    if (done) {
      if (this.path[0] === c.wp) this.path.shift();
      this.crossing = null;
      this.body.air = false;
      this.body.vy = 0;
    }
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return [round(x), round(y), round(z)];
  }

  // Look up or down at someone (or straight ahead again).
  protected lookAt(target: Vec3 | null, dt: number): void {
    const want = target ? Math.atan2(target[1] - this.lastPos[1], Math.max(0.5, flatDist(target, this.lastPos))) : 0;
    this.look += (Math.max(-1.2, Math.min(1.2, want)) - this.look) * (1 - Math.exp(-dt * 8));
  }
}
