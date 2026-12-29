// A boss. ParkourRoom owns one per boss trial (the golem, the wraith) and
// BossRoom owns Trial VII's Storm Tyrant; each calls step() every tick. The
// boss wakes when someone it may fight is in its arena, picks its attacks on
// a rhythm (faster as it's hurt), and goes back to sleep (healed) if
// everyone leaves or falls.
//
// Everything a player can be hit by is dodgeable: rocks and orbs fly in
// straight lines, shockwaves can be jumped, and lightning, meteors and the
// Tyrant's leaps are marked on the floor before they land.
//
// The Tyrant walks after the nearest fighter on the bots' walking map and
// has three phases (TYRANT.phase2 / phase3): it adds lightning, orb rings
// and wolves in phase 2, and meteor rain and more speed in phase 3.

import {
  BASILISK,
  BOSS_HEARTS,
  BOSS_BODY_ID,
  type BossAct,
  type BossKind,
  type BossShot,
  bossShotAt,
  BOSSES,
  LEAP_HIGH,
  MAGISTER,
  leapPoint,
  PLAYER_BOLT_COOLDOWN_MS,
  PLAYER_BOLT_DAMAGE,
  SHOT_RANGE,
  STRIKE_DELAY_MS,
  STRIKE_RADIUS,
  type StrikeKind,
  type TeamUp,
  teamUp,
  TYRANT,
  WAVE_HEIGHT,
  WAVE_RANGE,
  WAVE_SPEED,
  WAVE_WIDTH,
  YEAR_BOSSES,
} from "../../../shared/src/bosses.ts";
import { SPELLS } from "../../../shared/src/combat.ts";
import { segmentHitsLevel, segmentHitsPlayer } from "../../../shared/src/levels/geometry.ts";
import { inZone, type Box, type Pipe, type Zone } from "../../../shared/src/levels/types.ts";
import type { ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import type { MonsterKind } from "../../../shared/src/monsters.ts";
import type { NavGrid } from "../bots/NavGrid.ts";
import { angleBetween, newBody, stride, turnTo, type Vec2, yawOf } from "../bots/stride.ts";
import { Trail } from "../Trail.ts";

export type BossFighter = { id: number; p: Vec3 };

export type BossHost = {
  fighters(): BossFighter[]; // who it may fight (runners in the arena, or fighters still in the round)
  // A hit: a trial takes a heart (amount unused); BossRoom deals the damage.
  hurt(id: number, by: string, amount: number): void;
  // Which way they're facing (nothing for bots, who know better than to look).
  facing?(id: number): number | null;
  shielded?(p: Vec3): boolean; // inside a Knight's Null Zone: nothing it throws or calls down gets there
  crowd?(): number | undefined; // how many it's up against (left out: those there as it wakes)
  pipes?: Pipe[]; // the Basilisk's ways in and out
  defeated(ids: number[]): void; // these were there when it fell
  broadcast(msg: ServerMsg): void;
  boxes(): Box[];
  // The Tyrant only: its walking map, and calling in monsters.
  grid?(): NavGrid;
  summon?(kind: MonsterKind, near: Vec3, n: number): void;
  summoned?(): number; // how many of its monsters are still alive
};

// The Lich's raised dead shield it: while any are alive it takes only this
// share of the damage dealt to it.
const LICH_WARD = { damageTaken: 0.35, maxDead: 6, summonMs: 14_000 };

// Testing only: BOSS_HP_SCALE=0.05 makes bosses quick to beat.
const HP_SCALE = Math.min(1, Math.max(0.01, Number(process.env.BOSS_HP_SCALE || 1)));
// A temporary easier Hollow Magister: until this time (UTC), he has less
// health and his hits do less. After it passes, nothing changes; remove it then.
const MAGISTER_EASY_UNTIL = Date.parse("2026-12-29T04:05:00Z");
const MAGISTER_EASY = 0.6;
const RESPAWN_MS = 12_000;
const STATE_MS = 100;
// How fast each can turn to face you (radians/s).
const TURN: Record<BossKind, number> = { golem: 2, wraith: 3, tyrant: 2.4, wyrm: 2.2, lich: 4, basilisk: 2.6, magister: 4 };

type Bolt = { id: number; caster: number; o: Vec3; d: Vec3; t: number; p: Vec3 };
type Wave = { o: Vec3; start: number; hit: Set<number> };
type Strike = { p: Vec3; at: number; r: number; kind: StrikeKind };
// The Tyrant in the air: from -> to between start and end (server times).
type Leap = { from: Vec3; to: Vec3; start: number; end: number };

const cm = (n: number) => Math.round(n * 100) / 100;
let nextShotId = 1;
let nextBoltId = 5_000_000; // apart from the battle royale's spell ids

export class Boss {
  readonly kind: BossKind;
  private host: BossHost;
  private arena: Zone;
  private home: Vec3; // where it stands (its center)
  private p: Vec3;
  // Its speed and which way it faces (asleep: the arena's entrance, +z in both trials).
  private body = newBody(Math.PI);
  private pace = 0; // 0..1: a circling one slows down while it winds up
  private hover = 0; // the height the Lich floats at
  private trail = new Trail();
  private hp: number;
  private max: number;
  private state: "sleep" | "fight" | "dead" = "sleep";
  private respawnAt = 0;
  private nextAttack = 0;
  private windupUntil = 0;
  private windupAttack: (() => void) | null = null;
  private windupAct: BossAct = "slam";
  private shots = new Map<number, BossShot>();
  private bolts = new Map<number, Bolt>();
  private waves: Wave[] = [];
  private strikes: Strike[] = [];
  private nextCast = new Map<number, number>();
  private lastState = 0;
  private orbit = 0;
  // The Tyrant.
  private path: Vec2[] = [];
  private replanAt = 0;
  private leap: Leap | null = null;
  private phase = 1;
  private nextSummon = 0;
  // How many it woke up against, and what that does to it.
  private crowd = 1;
  private team: TeamUp = teamUp(1, false);
  // Easier for a while (see MAGISTER_EASY_UNTIL): set when a fight wakes.
  private easy = 1;

  constructor(kind: BossKind, arena: Zone, home: Vec3, host: BossHost) {
    this.kind = kind;
    this.arena = arena;
    this.home = home;
    this.p = [...home];
    this.host = host;
    this.max = this.hp = Math.round(BOSSES[kind].hp * HP_SCALE);
  }

  inArena(p: Vec3): boolean {
    return inZone(p, this.arena);
  }

  get alive(): boolean {
    return this.state !== "dead";
  }

  get fighting(): boolean {
    return this.state === "fight";
  }

  get health(): { hp: number; max: number } {
    return { hp: this.hp, max: this.max };
  }

  // Its body, for the battle royale's hit tests (BossRoom): only while it fights.
  // ago: where it was that many ms back.
  target(id: number, ago = 0): { id: number; p: Vec3; radius: number; height: number } | null {
    if (this.state !== "fight") return null;
    return { id, p: (ago && this.trail.at(Date.now() - ago)) || this.p, radius: BOSSES[this.kind].radius, height: BOSSES[this.kind].height };
  }

  // The current state, for someone who just arrived.
  stateMsg(): ServerMsg {
    const now = Date.now();
    const windup = this.windupUntil > 0;
    return {
      t: "boss",
      kind: this.kind,
      p: [cm(this.p[0]), cm(this.p[1]), cm(this.p[2])],
      ry: cm(this.body.ry),
      hp: this.hp,
      max: this.max,
      state: this.state,
      windup,
      ...(windup && { act: this.windupAct, ms: Math.max(0, this.windupUntil - now) }),
      time: now,
    };
  }

  // A wizard in the arena casts at it (left click).
  cast(id: number, from: Vec3, o: Vec3, d: Vec3, seq: number, now: number): void {
    if (this.state !== "fight" || now < (this.nextCast.get(id) ?? 0)) return;
    this.nextCast.set(id, now + PLAYER_BOLT_COOLDOWN_MS * 0.85);
    // Cast from the wizard's eyes (the client's guess is trusted only if close).
    const eye: Vec3 = [from[0], from[1] + 0.7, from[2]];
    const start = Math.hypot(o[0] - eye[0], o[1] - eye[1], o[2] - eye[2]) < 1.5 ? o : eye;
    const bolt: Bolt = { id: nextBoltId++, caster: id, o: start, d, t: 0, p: start };
    this.bolts.set(bolt.id, bolt);
    this.host.broadcast({ t: "spell", id: bolt.id, caster: id, seq, k: 0, spell: "bolt", o: start, d, time: now });
  }

  step(now: number, dt: number): void {
    const fighters = this.host.fighters();
    if (this.state === "dead") {
      if (now >= this.respawnAt && fighters.length === 0) this.reset();
    } else if (this.state === "sleep") {
      if (fighters.length) this.wake(fighters.length, now);
    } else if (!fighters.length) {
      this.reset(); // everyone left or fell: it heals and waits
    } else {
      this.think(fighters, now, dt);
    }
    this.trail.add(now, this.p);
    if (this.kind === "basilisk") this.drag();
    this.stepBolts(dt, now);
    this.stepShots(fighters, now);
    this.stepWaves(fighters, now);
    this.stepStrikes(fighters, now);
    if (now - this.lastState >= STATE_MS && (this.state === "fight" || now - this.lastState >= 1000)) {
      this.lastState = now;
      this.host.broadcast(this.stateMsg());
    }
  }

  reset(): void {
    this.state = "sleep";
    this.hp = this.max;
    this.p = [...this.home];
    this.body = newBody(this.kind === "tyrant" ? 0 : Math.PI);
    this.pace = this.hover = 0;
    this.flight = [0, 0, 0];
    this.windupUntil = 0;
    this.windupAttack = null;
    this.leap = null;
    this.path = [];
    this.phase = 1;
    this.shots.clear();
    this.waves = [];
    this.strikes = [];
    this.crawl = null;
    this.gaze = null;
    this.been = [];
    this.host.broadcast(this.stateMsg());
  }

  private wake(count: number, now: number): void {
    this.nextGaze = 0;
    // (Out of the founder's mouth.)
    const [mouth] = this.host.pipes ?? [];
    if (this.kind === "basilisk" && mouth) this.crawl = { stage: "out", from: mouth, into: mouth, until: now + 7000 };
    this.crowd = this.host.crowd?.() ?? count;
    const year = YEAR_BOSSES.includes(this.kind);
    this.team = teamUp(this.crowd, year);
    this.easy = this.kind === "magister" && Date.now() < MAGISTER_EASY_UNTIL ? MAGISTER_EASY : 1;
    this.max = this.hp = Math.round(BOSSES[this.kind].hp * HP_SCALE * this.team.hp * this.easy);
    this.state = "fight";
    this.phase = 1;
    this.nextAttack = now + 1800;
    this.nextSummon = now + 8000;
    this.host.broadcast({ t: "announce", text: `${BOSSES[this.kind].name} awakens!${year && this.crowd > 1 ? ` Against ${this.crowd} of you, it's fiercer.` : ""}` });
  }

  private hurt(id: number, by: string, amount: number): void {
    this.host.hurt(id, by, Math.round(amount * this.team.damage * this.easy));
  }

  // Whom it aims at in one go: this one, and (against a team) others too.
  private marks(first: BossFighter, fighters: BossFighter[]): BossFighter[] {
    const others = fighters.filter((f) => f.id !== first.id).sort(() => Math.random() - 0.5);
    return [first, ...others].slice(0, this.team.marks);
  }

  private think(fighters: { id: number; p: Vec3 }[], now: number, dt: number): void {
    if (this.kind === "tyrant") return this.thinkTyrant(fighters, now, dt);
    if (this.kind === "wyrm") return this.thinkWyrm(fighters, now, dt);
    if (this.kind === "lich") return this.thinkLich(fighters, now, dt);
    if (this.kind === "magister") return this.thinkMagister(fighters, now, dt);
    if (this.kind === "basilisk") return this.thinkBasilisk(fighters, now, dt);
    const def = BOSSES[this.kind];
    // Face (and, for the golem, lumber toward) the nearest wizard.
    let near = fighters[0];
    for (const f of fighters) if (dist(f.p, this.p) < dist(near.p, this.p)) near = f;
    this.face(near.p, dt);
    const floor = this.arena.min[1];
    const busy = this.windupUntil > 0;
    this.pace += ((busy ? 0 : 1) - this.pace) * (1 - Math.exp(-dt * 3));
    if (this.kind === "golem") {
      // It gathers speed, and turns before it goes.
      const d = dist(near.p, this.p);
      const toward = yawOf(near.p[0] - this.p[0], near.p[2] - this.p[2]);
      const speed = busy || d < 4 ? 0 : def.speed * Math.max(0.1, Math.cos(angleBetween(this.body.ry, toward)));
      const b = this.body;
      const k = 1 - Math.exp(-dt * 3);
      b.vx += (-Math.sin(b.ry) * speed - b.vx) * k;
      b.vz += (-Math.cos(b.ry) * speed - b.vz) * k;
      this.p = this.clamp([this.p[0] + b.vx * dt, floor + def.height, this.p[2] + b.vz * dt]);
    } else {
      // The wraith circles the middle of its arena, bobbing.
      this.orbit += dt * 0.35 * this.pace;
      const cx = (this.arena.min[0] + this.arena.max[0]) / 2;
      const cz = (this.arena.min[2] + this.arena.max[2]) / 2;
      const r = Math.min(this.arena.max[0] - this.arena.min[0], this.arena.max[2] - this.arena.min[2]) * 0.3;
      this.glide([cx + Math.cos(this.orbit) * r, floor + def.height + Math.sin(now / 600) * 0.4, cz + Math.sin(this.orbit) * r], 2.5, dt);
    }
    if (this.windingUp(now)) return;
    if (now < this.nextAttack) return;
    const angry = this.hp < this.max / 2;
    this.nextAttack = now + (angry ? 1700 : 2500);
    const roll = Math.random();
    if (this.kind === "golem") {
      if (roll < 0.55) this.throwRocks(fighters, now, angry ? 4 : 3);
      else this.windup(900, "slam", () => this.slam(now + 900));
    } else {
      if (roll < 0.4) this.orbs(near, now, angry ? 7 : 5);
      else if (roll < 0.75) this.lightning(fighters, now, angry ? 2 : 1);
      else this.windup(800, "slam", () => this.slam(now + 800));
    }
  }

  private face(p: Vec3, dt: number): void {
    turnTo(this.body, yawOf(p[0] - this.p[0], p[2] - this.p[2]), TURN[this.kind], dt);
  }

  // Fly toward a spot on a soft spring: it takes off gently, and swings into
  // place. pull: how eagerly.
  private flight: Vec3 = [0, 0, 0]; // m/s
  private glide(to: Vec3, pull: number, dt: number): void {
    const v = this.flight;
    const push = [0, 1, 2].map((i) => (to[i] - this.p[i]) * pull * pull - 2 * pull * v[i]);
    const hard = Math.min(1, 12 / (Math.hypot(...push) || 1));
    for (const i of [0, 1, 2] as const) v[i] += push[i] * hard * dt;
    const fast = Math.min(1, 12 / (Math.hypot(...v) || 1));
    this.flight = [v[0] * fast, v[1] * fast, v[2] * fast];
    this.p = [this.p[0] + this.flight[0] * dt, this.p[1] + this.flight[1] * dt, this.p[2] + this.flight[2] * dt];
  }

  // Raising its arms for an attack (true), or time to let it go?
  private windingUp(now: number): boolean {
    if (!this.windupUntil) return false;
    if (now >= this.windupUntil) {
      this.windupUntil = 0;
      this.windupAttack?.();
      this.windupAttack = null;
      this.lastState = 0; // (tell everyone right away)
    }
    return true;
  }

  private clamp(p: Vec3): Vec3 {
    const m = 2;
    return [
      Math.min(this.arena.max[0] - m, Math.max(this.arena.min[0] + m, p[0])),
      p[1],
      Math.min(this.arena.max[2] - m, Math.max(this.arena.min[2] + m, p[2])),
    ];
  }

  private windup(ms: number, act: BossAct, then: () => void): void {
    this.windupUntil = Date.now() + ms;
    this.windupAct = act;
    this.windupAttack = then;
    this.host.broadcast(this.stateMsg());
  }

  // ---- The Storm Tyrant ----

  private thinkTyrant(fighters: BossFighter[], now: number, dt: number): void {
    const def = BOSSES.tyrant;
    // Phases: announced once each, and phase 2 starts with a summons.
    const frac = this.hp / this.max;
    const phase = frac < TYRANT.phase3 ? 3 : frac < TYRANT.phase2 ? 2 : 1;
    if (phase > this.phase) {
      this.phase = phase;
      this.host.broadcast({ t: "announce", text: phase === 2 ? "The Tyrant roars, and the storm answers!" : "The Tyrant is enraged!" });
      this.nextAttack = Math.min(this.nextAttack, now + 600);
      if (phase === 2) this.nextSummon = now;
    }

    // In the air: follow the arc; the landing is a marked strike (see leapAt).
    if (this.leap) {
      const k = Math.min(1, (now - this.leap.start) / (this.leap.end - this.leap.start));
      const { from, to } = this.leap;
      this.p = leapPoint(from, to, k, LEAP_HIGH.tyrant!);
      if (k >= 1) {
        this.leap = null;
        this.body = newBody(this.body.ry);
        this.slam(now);
        this.nextAttack = now + 900;
      }
      return;
    }

    let near = fighters[0];
    for (const f of fighters) if (dist(f.p, this.p) < dist(near.p, this.p)) near = f;
    this.face(near.p, dt);

    // Walk toward the nearest fighter, stopping at arm's length (or on the
    // spot, to wind up an attack).
    const grid = this.host.grid?.();
    if (grid) {
      const walk = !this.windupUntil && dist(near.p, this.p) > 4;
      if (walk && (now >= this.replanAt || !this.path.length)) {
        this.path = grid.findPath([this.p[0], this.p[2]], [near.p[0], near.p[2]], false) ?? [];
        this.replanAt = now + 600;
      }
      const speed = def.speed * (phase === 3 ? 1.3 : 1);
      this.p = stride(grid, this.p, walk ? this.path : [], this.body, { speed, accel: 6, stop: 3.5, height: def.height }, dt);
    }
    if (this.windingUp(now)) return;

    if (now < this.nextAttack) return;
    this.nextAttack = now + [0, 2600, 2100, 1600][phase];
    const far = fighters.reduce((a, b) => (dist(b.p, this.p) > dist(a.p, this.p) ? b : a));
    const close = dist(near.p, this.p) < 7;

    // Summons first when it's time (phase 2+, at most 4 wolves at once).
    if (phase >= 2 && now >= this.nextSummon && (this.host.summoned?.() ?? 0) < 4) {
      this.nextSummon = now + 20_000;
      this.windup(700, "call", () => {
        this.host.summon?.("wolf", this.p, TYRANT.wolves);
        this.host.broadcast({ t: "announce", text: "The Tyrant calls the storm wolves!" });
      });
      return;
    }
    const options: [number, () => void][] = [
      [close ? 4 : 0.5, () => this.windup(900, "slam", () => this.slam(now + 900))],
      [3, () => this.throwRocks(fighters, now, phase === 1 ? 3 : 5)],
      [dist(far.p, this.p) > 10 ? 2.5 : 0.5, () => this.windup(500, "leap", () => this.leapAt(far.p, now + 500))],
    ];
    if (phase >= 2) {
      options.push([2, () => this.lightning(fighters, now, phase === 3 ? 2 : 1)]);
      options.push([2, () => this.windup(700, "cast", () => this.orbRing(now + 700, phase === 3 ? 2 : 1))]);
    }
    if (phase === 3) options.push([2.5, () => this.windup(800, "call", () => this.meteors(fighters, now + 800))]);
    let roll = Math.random() * options.reduce((s, [w]) => s + w, 0);
    for (const [w, attack] of options) {
      roll -= w;
      if (roll <= 0) {
        attack();
        break;
      }
    }
  }

  // The floor under a point (the walking map's), or the arena's floor.
  private groundBelow(p: Vec3): number {
    const floor = this.host.grid?.().floorAt(p[0], p[2]);
    return floor === undefined || Number.isNaN(floor) ? this.arena.min[1] : floor;
  }

  // Phases from health: 1, then 2 below TYRANT.phase2, 3 below phase3
  // (announced once each, with the boss's own lines).
  private phaseCheck(now: number, lines: [string, string]): number {
    const frac = this.hp / this.max;
    const phase = frac < TYRANT.phase3 ? 3 : frac < TYRANT.phase2 ? 2 : 1;
    if (phase > this.phase) {
      this.phase = phase;
      this.host.broadcast({ t: "announce", text: lines[phase - 2] });
      this.nextAttack = Math.min(this.nextAttack, now + 600);
      if (phase === 2) this.nextSummon = now;
    }
    return phase;
  }

  private pick(options: [number, () => void][]): void {
    let roll = Math.random() * options.reduce((sum, [w]) => sum + w, 0);
    for (const [w, attack] of options) {
      roll -= w;
      if (roll <= 0) return attack();
    }
  }

  // ---- The Frost Wyrm (Trial VIII) ----
  // Circles high over the middle of its arena (out of a sword's reach),
  // breathing frost and dropping ice; now and then it swoops down at the
  // furthest fighter (a marked landing), stays down a few seconds (now it
  // can be hit up close), and takes off again.
  private grounded = 0;
  private thinkWyrm(fighters: BossFighter[], now: number, dt: number): void {
    const phase = this.phaseCheck(now, ["The Wyrm shrieks: the air turns to ice!", "The Wyrm is furious!"]);
    let near = fighters[0];
    for (const f of fighters) if (dist(f.p, this.p) < dist(near.p, this.p)) near = f;
    if (this.leap) {
      const k = Math.min(1, (now - this.leap.start) / (this.leap.end - this.leap.start));
      const { from, to } = this.leap;
      this.p = leapPoint(from, to, k, LEAP_HIGH.wyrm!);
      if (k >= 1) {
        this.leap = null;
        this.flight = [0, 0, 0];
        this.slam(now);
        this.grounded = now + 3500;
      }
      return;
    }
    this.face(near.p, dt);
    // Flying: circle the home point, high up (after a landing, rise back;
    // hanging in the air to wind up an attack).
    if (now >= this.grounded) {
      this.pace += ((this.windupUntil ? 0.15 : 1) - this.pace) * (1 - Math.exp(-dt * 3));
      this.orbit += dt * (phase === 3 ? 0.5 : 0.35) * this.pace;
      const r = 13;
      this.glide([this.home[0] + Math.cos(this.orbit) * r, this.home[1] + 6 + Math.sin(now / 700) * 0.6, this.home[2] + Math.sin(this.orbit) * r], 2, dt);
    }
    if (this.windingUp(now)) return;
    if (now < this.nextAttack) return;
    this.nextAttack = now + [0, 2400, 1900, 1500][phase];
    const far = fighters.reduce((a, b) => (dist(b.p, this.p) > dist(a.p, this.p) ? b : a));
    const options: [number, () => void][] = [
      [3, () => this.windup(600, "breath", () => this.breath(near.p, now + 600, phase === 1 ? 7 : 11))],
      [2, () => this.iceSpikes(near.p, now)],
      [now >= this.grounded ? 2 : 0, () => this.windup(700, "leap", () => this.leapAt(far.p, now + 700))],
    ];
    if (phase >= 2) options.push([1.5, () => this.lightning(fighters, now, phase === 3 ? 2 : 1)]);
    if (phase === 3) options.push([2, () => this.windup(800, "call", () => this.meteors(fighters, now + 800))]);
    this.pick(options);
  }

  // Frost breath: a fan of shards at someone.
  private breath(at: Vec3, now: number, n: number): void {
    for (let i = 0; i < n; i++) this.shoot([this.p[0], this.p[1] - 0.6, this.p[2]], at, 15, 0.4, "frost", now, (i - (n - 1) / 2) * 0.09);
  }

  // Ice spikes: a line of marked circles from under the wyrm toward someone.
  private iceSpikes(at: Vec3, now: number): void {
    const from: Vec3 = [this.p[0], 0, this.p[2]];
    const dx = at[0] - from[0];
    const dz = at[2] - from[2];
    const len = Math.hypot(dx, dz) || 1;
    for (let i = 1; i <= 7; i++) {
      const t = (i / 7) * Math.min(28, len + 6);
      const p: Vec3 = [from[0] + (dx / len) * t, 0, from[2] + (dz / len) * t];
      p[1] = this.groundBelow(p);
      this.strike(p, now + 900 + i * 140, 2.2, "ice");
    }
  }

  // ---- The Lich Sovereign (Trial IX) ----
  // Floats in place, then blinks somewhere else every few seconds and fires
  // as it reappears; soul bolts, death rings and meteors; raises the dead
  // from phase 2, and while they live it takes far less damage (LICH_WARD);
  // a soul storm when it's nearly beaten.
  private nextBlink = 0;
  private thinkLich(fighters: BossFighter[], now: number, dt: number): void {
    const phase = this.phaseCheck(now, ["The Lich calls the dead from their graves!", "The Lich unleashes the soul storm!"]);
    let near = fighters[0];
    for (const f of fighters) if (dist(f.p, this.p) < dist(near.p, this.p)) near = f;
    this.face(near.p, dt);
    this.hover ||= this.p[1];
    this.p = [this.p[0], this.hover + Math.sin(now / 650) * 0.22, this.p[2]];
    if (this.windingUp(now)) return;
    // Blink to a new spot (a few meters from the fighters, never on them).
    const grid = this.host.grid?.();
    if (grid && now >= this.nextBlink) {
      this.nextBlink = now + [0, 5500, 4500, 3500][phase] + Math.random() * 1500;
      for (let i = 0; i < 12; i++) {
        const [x, z] = grid.randomSpot();
        const d = Math.min(...fighters.map((f) => Math.hypot(f.p[0] - x, f.p[2] - z)));
        if (d < 7 || d > 24) continue;
        this.hover = grid.floorAt(x, z) + BOSSES.lich.height;
        this.p = [x, this.hover, z];
        this.body.ry = yawOf(near.p[0] - x, near.p[2] - z);
        // It attacks right as it reappears.
        this.nextAttack = Math.min(this.nextAttack, now + 350);
        break;
      }
    }
    if (now < this.nextAttack) return;
    this.nextAttack = now + [0, 1900, 1500, 1150][phase];
    if (phase >= 2 && now >= this.nextSummon && (this.host.summoned?.() ?? 0) < LICH_WARD.maxDead) {
      this.nextSummon = now + LICH_WARD.summonMs;
      this.windup(700, "call", () => {
        this.host.summon?.("wolf", this.p, phase === 3 ? 4 : 3);
        this.host.broadcast({ t: "announce", text: "The dead rise and shield the Lich! Kill them!" });
      });
      return;
    }
    const options: [number, () => void][] = [
      [3, () => this.orbs(near, now, phase === 1 ? 4 : 6)],
      [2, () => this.windup(650, "cast", () => this.orbRing(now + 650, phase))],
      [2, () => this.lightning(fighters, now, phase === 1 ? 2 : 3)],
    ];
    if (phase >= 2) options.push([phase === 3 ? 3 : 1, () => this.windup(800, "call", () => this.meteors(fighters, now + 800))]);
    this.pick(options);
  }

  // ---- The Hollow Magister (the Warden's Vault) ----
  // Drifts about his throne room, never quite within reach, and slips away in
  // a puff of green fire when you corner him. His lance is fast, and you can see
  // it coming: get a pillar between you. From phase 2 he calls ivory knights,
  // in phase 3 the ceiling comes down as well.
  private thinkMagister(fighters: BossFighter[], now: number, dt: number): void {
    const def = BOSSES.magister;
    const phase = this.phaseCheck(now, ["The mask is breaking. There's green fire behind it, and nobody in the fire!", "The last of the mask falls: only the fire is left!"]);
    let near = fighters[0];
    for (const f of fighters) if (dist(f.p, this.p) < dist(near.p, this.p)) near = f;
    const away = dist(near.p, this.p);
    const grid = this.host.grid?.();
    this.face(near.p, dt);
    if (grid) {
      if (now >= this.roamUntil) {
        this.roamUntil = now + 2400 + Math.random() * 1200;
        const to = this.spotNear(fighters, MAGISTER.keep * 0.7, MAGISTER.keep * 1.7);
        this.path = (to && grid.findPath([this.p[0], this.p[2]], to, false)) || [];
      }
      this.p = stride(grid, this.p, this.windupUntil ? [] : this.path, this.body, { speed: def.speed * (phase === 3 ? 1.4 : 1), accel: 7, stop: 0.5, height: def.height, fly: true }, dt);
    }
    if (this.windingUp(now)) return;
    // Cornered, or just because: gone, and somewhere else.
    if (now >= this.nextBlink || (away < 3.2 && now >= this.nextBlink - 3000)) {
      this.nextBlink = now + [0, 8000, 6500, 5000][phase] + Math.random() * 1500;
      const to = this.spotNear(fighters, 8, 24);
      if (to && grid) {
        this.p = [to[0], grid.floorAt(to[0], to[1]) + def.height, to[1]];
        this.body = newBody(yawOf(near.p[0] - to[0], near.p[2] - to[1]));
        this.path = [];
        this.roamUntil = now + 1500;
        this.nextAttack = Math.max(this.nextAttack, now + 500); // (time to find him again)
      }
    }
    if (now < this.nextAttack) return;
    this.nextAttack = now + [0, 2500, 2000, 1600][phase] / this.team.pace;
    if (phase >= 2 && now >= this.nextSummon && (this.host.summoned?.() ?? 0) < MAGISTER.knights) {
      this.nextSummon = now + MAGISTER.summonMs;
      this.windup(800, "call", () => {
        this.host.summon?.("knight", this.p, Math.min(5, MAGISTER.knights + this.crowd - 1));
        this.host.broadcast({ t: "announce", text: "The Magister calls his ivory knights!" });
      });
      return;
    }
    const lance = MAGISTER.lanceMs - (phase - 1) * 150;
    const mark = fighters[Math.floor(Math.random() * fighters.length)];
    this.pick([
      [3, () => this.windup(lance, "lance", () => this.marks(mark, fighters).forEach((f) => this.lance(f.id)))],
      [2.5, () => this.marks(near, fighters).forEach((f) => this.orbs(f, now, phase === 1 ? 3 : 5))],
      [phase === 1 ? 1 : 2, () => this.windup(700, "cast", () => this.orbRing(now + 700, phase === 1 ? 1 : 2))],
      [away < 7 ? 3 : 0.5, () => this.windup(900, "slam", () => this.slam(now + 900))],
      [phase === 1 ? 0 : 2, () => this.lightning(fighters, now, phase)],
      [phase === 3 ? 2 : 0, () => this.windup(800, "call", () => this.meteors(fighters, now + 800))],
    ]);
  }

  // At where they are as it leaves his hand.
  private lance(id: number): void {
    const f = this.host.fighters().find((x) => x.id === id) ?? this.host.fighters()[0];
    if (f) this.shoot([this.p[0], this.p[1] + 0.4, this.p[2]], f.p, MAGISTER.lanceSpeed, 0.35, "lance", Date.now());
  }

  // Somewhere on the floor of its arena.
  private somewhere(): Vec2 | null {
    const grid = this.host.grid?.();
    for (let i = 0; grid && i < 40; i++) {
      const [x, z] = grid.randomSpot();
      if (inZone([x, grid.floorAt(x, z) + 1, z], this.arena)) return [x, z];
    }
    return null;
  }

  // ...this far from whoever is nearest to it.
  private spotNear(fighters: BossFighter[], from: number, to: number): Vec2 | null {
    for (let i = 0; i < 14; i++) {
      const at = this.somewhere();
      if (!at) return null;
      const d = Math.min(...fighters.map((f) => Math.hypot(f.p[0] - at[0], f.p[2] - at[1])));
      if (d >= from && d <= to) return at;
    }
    return null;
  }

  // ---- The Basilisk (the Chamber of Secrets) ----
  // It slithers up to someone, then past them and round again, rather than
  // standing there. Its gaze, its bite (a marked lunge), venom, its tail; and
  // the pipes.
  private been: Vec3[] = []; // where its head has been, newest first: its body lies along it
  private gaze: { until: number; hit: Set<number> } | null = null;
  // Through the pipes: into one (straight on, into the wall), out of another.
  private crawl: { stage: "to" | "in" | "out"; from: Pipe; into: Pipe; until: number } | null = null;
  private nextCrawl = 0;
  private nextGaze = 0;
  private roamTo: Vec2 | null = null;
  private roamUntil = 0;

  private thinkBasilisk(fighters: BossFighter[], now: number, dt: number): void {
    const def = BOSSES.basilisk;
    if (this.phase === 1 && !this.nextGaze) [this.nextGaze, this.nextCrawl] = [now + 7000, now + 4000];
    const phase = this.phaseCheck(now, ["The Basilisk hisses, and the pipes hiss back!", "Fawkes claws at its eyes! It's blind, and furious!"]);
    this.stare(fighters, now, phase);
    if (this.leap) {
      const k = Math.min(1, (now - this.leap.start) / (this.leap.end - this.leap.start));
      const { from, to } = this.leap;
      this.p = leapPoint(from, to, k * k * (3 - 2 * k), LEAP_HIGH.basilisk!);
      if (k >= 1) {
        this.leap = null;
        this.body = newBody(this.body.ry);
        this.nextAttack = now + 1100; // (its fangs are in the floor)
      }
      return;
    }
    if (this.crawl) return this.throughPipes(now, dt);
    let near = fighters[0];
    for (const f of fighters) if (dist(f.p, this.p) < dist(near.p, this.p)) near = f;
    const away = dist(near.p, this.p);
    const grid = this.host.grid?.();
    const busy = this.windupUntil > 0 || !!this.gaze;
    if (grid) {
      if (now >= this.roamUntil) {
        this.roamUntil = now + 2600;
        this.roamTo = null;
        // Close by: on past them, and round.
        for (let i = 0; i < 12 && away < 9; i++) {
          const spot = grid.randomSpot();
          const d = Math.hypot(spot[0] - this.p[0], spot[1] - this.p[2]);
          if (d < 8 || d > 18) continue;
          this.roamTo = spot;
          break;
        }
        this.replanAt = 0;
      }
      if (!busy && (now >= this.replanAt || !this.path.length)) {
        this.path = grid.findPath([this.p[0], this.p[2]], this.roamTo ?? [near.p[0], near.p[2]], false) ?? [];
        this.replanAt = now + 700;
      }
      // It goes the way it faces; to attack, it stops and turns to them.
      const next = this.path[0];
      if (busy || !next || (away < 6 && !this.roamTo)) this.face(near.p, dt);
      else this.face([next[0], 0, next[1]], dt);
      this.p = stride(grid, this.p, busy ? [] : this.path, this.body, { speed: def.speed * (phase === 3 ? 1.35 : 1), accel: 9, stop: this.roamTo ? 0.5 : 4, height: def.height, heading: this.body.ry }, dt);
    }
    if (this.windingUp(now) || this.gaze || now < this.nextAttack) return;
    this.nextAttack = now + [0, 2500, 2100, 1500][phase] / this.team.pace;
    if (phase < 3 && now >= this.nextGaze) {
      this.nextGaze = now + (phase === 1 ? 13_000 : 10_000);
      this.windup(BASILISK.gazeWarnMs, "gaze", () => (this.gaze = { until: Date.now() + BASILISK.gazeMs, hit: new Set() }));
      return;
    }
    const pipes = this.host.pipes ?? [];
    if (phase >= 2 && now >= this.nextCrawl && pipes.length > 1) {
      this.nextCrawl = now + (phase === 2 ? 15_000 : 11_000);
      const from = pipes.reduce((a, b) => (dist(b.pos, this.p) < dist(a.pos, this.p) ? b : a));
      const others = pipes.filter((p) => p !== from);
      this.crawl = { stage: "to", from, into: others[Math.floor(Math.random() * others.length)], until: now + 7000 };
      this.path = [];
      this.replanAt = 0;
      return;
    }
    const far = fighters.reduce((a, b) => (dist(b.p, this.p) > dist(a.p, this.p) ? b : a));
    // (Not through a pillar.)
    const prey = [near, far].find((f) => dist(f.p, this.p) > 5 && dist(f.p, this.p) < 22 && grid?.walkLine([this.p[0], this.p[2]], [f.p[0], f.p[2]]));
    const options: [number, () => void][] = [
      [prey ? 4 : 0, () => this.windup(550, "leap", () => this.leapAt(prey!.p, now + 550))],
      [away < 7 ? 3 : 0.4, () => this.windup(900, "slam", () => this.slam(now + 900))],
      [3, () => this.windup(700, "breath", () => this.marks(near, fighters).forEach((f) => this.spit(f.p, now + 700, phase === 1 ? 5 : 7)))],
    ];
    if (phase >= 2) options.push([2, () => this.windup(700, "call", () => this.geysers(fighters, now + 700, phase === 3 ? 3 : 2))]);
    this.pick(options);
  }

  // Its eyes are open: anyone facing them, with nothing in between, is hurt (once).
  private stare(fighters: BossFighter[], now: number, phase: number): void {
    if (!this.gaze) return;
    if (now >= this.gaze.until || phase === 3) {
      this.gaze = null;
      this.nextAttack = Math.max(this.nextAttack, now + 700);
      return;
    }
    const eyes: Vec3 = [this.p[0], this.p[1] + BASILISK.eyes, this.p[2]];
    for (const f of fighters) {
      const yaw = this.host.facing?.(f.id) ?? null;
      if (yaw === null || this.gaze.hit.has(f.id)) continue;
      const d = dist(f.p, this.p);
      if (d > BASILISK.gazeRange || d < 0.1) continue;
      if ((-Math.sin(yaw) * (this.p[0] - f.p[0]) - Math.cos(yaw) * (this.p[2] - f.p[2])) / d < BASILISK.gazeCos) continue;
      if (segmentHitsLevel([f.p[0], f.p[1] + 0.7, f.p[2]], eyes, this.host.boxes(), 0.05) !== null) continue;
      this.gaze.hit.add(f.id);
      this.hurt(f.id, "the Basilisk's gaze", BASILISK.gazeDamage);
    }
  }

  // A fan of venom.
  private spit(at: Vec3, now: number, n: number): void {
    const o: Vec3 = [this.p[0] - Math.sin(this.body.ry) * 1.6, this.p[1] + 1, this.p[2] - Math.cos(this.body.ry) * 1.6];
    for (let i = 0; i < n; i++) this.shoot(o, at, 15, 0.42, "venom", now, (i - (n - 1) / 2) * 0.13);
  }

  // Venom, up through the floor: under everyone, and around them.
  private geysers(fighters: BossFighter[], now: number, each: number): void {
    const grid = this.host.grid?.();
    for (const f of fighters) {
      for (let i = 0; i < each; i++) {
        const [x, z] = i ? [f.p[0] + (Math.random() - 0.5) * 9, f.p[2] + (Math.random() - 0.5) * 9] : [f.p[0], f.p[2]];
        if (grid && !grid.isWalkable(x, z)) continue;
        this.strike([x, this.groundBelow([x, 0, z]), z], now + STRIKE_DELAY_MS + i * 180, 2.6, "venom");
      }
    }
  }

  private throughPipes(now: number, dt: number): void {
    const c = this.crawl!;
    const { height, speed } = BOSSES.basilisk;
    const front = (p: Pipe, out: number): Vec3 => [p.pos[0] + Math.sin(p.yaw) * out, p.pos[1] + height, p.pos[2] + Math.cos(p.yaw) * out];
    const DEEP = BASILISK.long + 2;
    const grid = this.host.grid?.();
    if (c.stage === "to") {
      const to = front(c.from, 4);
      if (dist(this.p, to) > 1.6 && now < c.until && grid) {
        if (now >= this.replanAt || !this.path.length) {
          this.path = grid.findPath([this.p[0], this.p[2]], [to[0], to[2]], false) ?? [];
          this.replanAt = now + 700;
        }
        const next = this.path[0] ?? [to[0], to[2]];
        this.face([next[0], 0, next[1]], dt);
        this.p = stride(grid, this.p, this.path, this.body, { speed: speed * 1.6, accel: 12, stop: 0.6, height, heading: this.body.ry }, dt);
        return;
      }
      if (dist(this.p, to) > 3) {
        this.crawl = null; // (it couldn't get there)
        return;
      }
      c.stage = "in";
    }
    const end = c.stage === "in" ? front(c.from, -DEEP) : front(c.into, 3.5);
    const left = dist(this.p, end);
    const go = Math.min(left, 15 * dt);
    this.body.ry = c.stage === "in" ? this.body.ry : yawOf(Math.sin(c.into.yaw), Math.cos(c.into.yaw));
    if (c.stage === "in") turnTo(this.body, yawOf(-Math.sin(c.from.yaw), -Math.cos(c.from.yaw)), 6, dt);
    if (left > 0.05) this.p = [this.p[0] + ((end[0] - this.p[0]) / left) * go, end[1], this.p[2] + ((end[2] - this.p[2]) / left) * go];
    if (left > 0.3) return;
    if (c.stage === "in") {
      c.stage = "out";
      this.p = front(c.into, -DEEP);
      this.been = [];
      this.body = newBody(yawOf(Math.sin(c.into.yaw), Math.cos(c.into.yaw)));
      this.lastState = 0;
    } else {
      this.crawl = null;
      this.body = newBody(this.body.ry);
      this.nextAttack = now + 400;
      this.roamUntil = 0;
    }
  }

  // Its body is where its head has been.
  private drag(): void {
    const last = this.been[0];
    if (last && dist(last, this.p) < 0.25) return;
    if (last && dist(last, this.p) > 4) this.been = [];
    this.been.unshift([...this.p]);
    if (this.been.length > 90) this.been.pop();
  }

  // The rest of it, for the hit tests: spots along its body.
  coils(): { id: number; p: Vec3; radius: number; height: number }[] {
    if (this.kind !== "basilisk" || this.state !== "fight") return [];
    const { segments, every, thick } = BASILISK;
    const out: { id: number; p: Vec3; radius: number; height: number }[] = [];
    let at = this.p;
    let gone = 0; // along its body, so far
    const y = this.groundBelow(this.p);
    const add = (x: number, z: number) => out.push({ id: BOSS_BODY_ID + 1 + out.length, p: [x, (Number.isFinite(y) ? y : 0) + thick, z], radius: thick, height: thick });
    for (const next of this.been) {
      const d = dist(at, next);
      while (d > 0 && out.length < segments && gone + d >= (out.length + 1) * every) {
        const k = ((out.length + 1) * every - gone) / d;
        add(at[0] + (next[0] - at[0]) * k, at[2] + (next[2] - at[2]) * k);
      }
      gone += d;
      at = next;
    }
    // (It hasn't gone that far yet: straight back from there.)
    const prev = this.been.at(-2);
    const back = this.been.length > 6 && prev ? yawOf(prev[0] - at[0], prev[2] - at[2]) : this.body.ry;
    while (out.length < segments) {
      const d = (out.length + 1) * every - gone;
      add(at[0] + Math.sin(back) * d, at[2] + Math.cos(back) * d);
    }
    return out;
  }

  // Jump to a spot: the landing circle is marked first, then it comes down there.
  private leapAt(target: Vec3, now: number): void {
    const grid = this.host.grid?.();
    // Land 3 m short of them (the circle still covers them), not on top of them.
    const away = Math.hypot(target[0] - this.p[0], target[2] - this.p[2]) || 1;
    const short = Math.min(3, away);
    let to: Vec3 = [target[0] - ((target[0] - this.p[0]) / away) * short, target[1], target[2] - ((target[2] - this.p[2]) / away) * short];
    if (grid && !grid.isWalkable(to[0], to[2])) to = [target[0], target[1], target[2]];
    if (grid) {
      const floor = grid.floorAt(to[0], to[2]);
      // Land on the floor, not on a platform (it walks back down otherwise).
      if (!grid.isWalkable(to[0], to[2]) || Number.isNaN(floor)) return this.slam(now);
      to = [to[0], floor + BOSSES[this.kind].height, to[2]];
    }
    const end = now + TYRANT.leapDelayMs;
    this.leap = { from: [...this.p], to, start: now, end };
    this.path = [];
    this.strike([to[0], to[1] - BOSSES[this.kind].height, to[2]], end, TYRANT.leapRadius, "leap");
  }

  // Storm orbs in every direction (two staggered rings when enraged).
  private orbRing(now: number, rings: number): void {
    for (let r = 0; r < rings; r++) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = ((i + r * 0.5) / n) * Math.PI * 2;
        const o: Vec3 = [this.p[0], this.p[1] - 1.2, this.p[2]];
        const shot: BossShot = { id: nextShotId++, o, d: [Math.sin(a), 0, Math.cos(a)], speed: 8 - r * 2, radius: 0.5, kind: "orb", time: now };
        this.shots.set(shot.id, shot);
        this.host.broadcast({ t: "bossShot", shot });
      }
    }
  }

  // Meteors: one on each fighter, and more scattered around the arena.
  private meteors(fighters: BossFighter[], now: number): void {
    const grid = this.host.grid?.();
    const spots: Vec3[] = fighters.map((f) => [f.p[0], f.p[1] - 0.9, f.p[2]]);
    for (let i = 0; i < 8 && grid; i++) {
      const at = this.somewhere();
      if (at) spots.push([at[0], grid.floorAt(...at), at[1]]);
    }
    spots.forEach((p, i) => this.strike(p, now + TYRANT.meteorDelayMs + i * 120, TYRANT.meteorRadius, "meteor"));
    this.host.broadcast({ t: "announce", text: "Meteors! Get out of the circles!" });
  }

  private strike(p: Vec3, at: number, r: number, kind: StrikeKind): void {
    this.strikes.push({ p, at, r, kind });
    this.host.broadcast(kind === "lightning" ? { t: "bossStrike", p, at } : { t: "bossStrike", p, at, r, kind });
  }

  // ---- Attacks ----

  private shoot(o: Vec3, target: Vec3, speed: number, radius: number, kind: BossShot["kind"], now: number, spread = 0): void {
    let d = norm([target[0] - o[0], target[1] - o[1], target[2] - o[2]]);
    if (spread) {
      const a = Math.atan2(d[0], d[2]) + spread;
      const flat = Math.hypot(d[0], d[2]);
      d = [Math.sin(a) * flat, d[1], Math.cos(a) * flat];
    }
    const shot: BossShot = { id: nextShotId++, o, d, speed, radius, kind, time: now };
    this.shots.set(shot.id, shot);
    this.host.broadcast({ t: "bossShot", shot });
  }

  private throwRocks(fighters: { p: Vec3 }[], now: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const f = fighters[i % fighters.length];
      const o: Vec3 = [this.p[0], this.p[1] + 1.2, this.p[2]];
      this.shoot(o, [f.p[0], f.p[1], f.p[2]], 13, 0.55, "rock", now, (i - (n - 1) / 2) * 0.12);
    }
  }

  private orbs(target: { p: Vec3 }, now: number, n: number): void {
    for (let i = 0; i < n; i++) this.shoot([...this.p], target.p, 10, 0.45, "orb", now, (i - (n - 1) / 2) * 0.2);
  }

  private slam(now: number): void {
    const big = this.kind === "tyrant" || this.kind === "wyrm" || this.kind === "lich" || this.kind === "basilisk" || this.kind === "magister";
    const o: Vec3 = [this.p[0], big ? this.groundBelow(this.p) : this.arena.min[1], this.p[2]];
    this.waves.push({ o, start: now, hit: new Set() });
    this.host.broadcast({ t: "bossWave", o, time: now });
  }

  private lightning(fighters: { p: Vec3 }[], now: number, perFighter: number): void {
    for (const f of fighters) {
      for (let i = 0; i < perFighter; i++) {
        const jitter = i === 0 ? 0 : 3;
        const y = this.kind === "golem" || this.kind === "wraith" ? this.arena.min[1] : f.p[1] - 0.9;
        const p: Vec3 = [f.p[0] + (Math.random() - 0.5) * jitter, y, f.p[2] + (Math.random() - 0.5) * jitter];
        this.strike(p, now + STRIKE_DELAY_MS, STRIKE_RADIUS, "lightning");
      }
    }
  }

  // ---- Flying things ----

  private stepShots(fighters: BossFighter[], now: number): void {
    for (const s of [...this.shots.values()]) {
      const t = (now - s.time) / 1000;
      const prev = bossShotAt(s, Math.max(0, t - 0.06));
      const p = bossShotAt(s, t);
      if (this.host.shielded?.(p)) {
        this.shots.delete(s.id);
        this.host.broadcast({ t: "bossShotEnd", id: s.id, p });
        continue;
      }
      const wall = segmentHitsLevel(prev, p, this.host.boxes(), 0.05);
      let hit: BossFighter | null = null;
      for (const f of fighters) if (segmentHitsPlayer(prev, p, f.p, s.radius) !== null) hit = f;
      if (hit) this.hurt(hit.id, { rock: "a boulder", orb: "a storm orb", frost: "the Wyrm's frost breath", venom: "the Basilisk's venom", lance: "the Magister's green lance" }[s.kind], TYRANT.damage[s.kind]);
      if (hit || wall !== null || t * s.speed > SHOT_RANGE) {
        this.shots.delete(s.id);
        this.host.broadcast({ t: "bossShotEnd", id: s.id, p });
      }
    }
  }

  private stepWaves(fighters: BossFighter[], now: number): void {
    this.waves = this.waves.filter((w) => {
      const r = ((now - w.start) / 1000) * WAVE_SPEED;
      if (r > WAVE_RANGE) return false;
      for (const f of fighters) {
        if (w.hit.has(f.id)) continue;
        const flat = Math.hypot(f.p[0] - w.o[0], f.p[2] - w.o[2]);
        const feet = f.p[1] - 0.9 - w.o[1];
        if (Math.abs(flat - r) < WAVE_WIDTH && feet < WAVE_HEIGHT) {
          w.hit.add(f.id);
          this.hurt(f.id, "the shockwave", TYRANT.damage.slam);
        }
      }
      return true;
    });
  }

  private stepStrikes(fighters: BossFighter[], now: number): void {
    this.strikes = this.strikes.filter((s) => {
      if (now < s.at) return true;
      const by = s.kind === "leap" ? `the ${BOSSES[this.kind].name.replace(/^The /, "")}'s ${this.kind === "basilisk" ? "fangs" : "landing"}` : { lightning: "lightning", meteor: "a meteor", ice: "ice spikes", venom: "a burst of venom" }[s.kind];
      for (const f of fighters) {
        // A fighter on something high (a platform) is safe from the Tyrant's landing.
        if (s.kind === "leap" && f.p[1] - s.p[1] > 2.5) continue;
        // A Null Zone keeps out what it calls down, but not the boss itself, landing on you.
        if (s.kind !== "leap" && this.host.shielded?.(f.p)) continue;
        if (Math.hypot(f.p[0] - s.p[0], f.p[2] - s.p[2]) < s.r) this.hurt(f.id, by, TYRANT.damage[s.kind]);
      }
      return false;
    });
  }

  // Wizards' bolts: walls stop them; the boss's body takes the damage.
  private stepBolts(dt: number, now: number): void {
    const def = SPELLS.bolt;
    const boss = BOSSES[this.kind];
    for (const b of [...this.bolts.values()]) {
      const t = Math.min(b.t + dt, def.range / def.speed);
      const to: Vec3 = [b.o[0] + b.d[0] * def.speed * t, b.o[1] + b.d[1] * def.speed * t, b.o[2] + b.d[2] * def.speed * t];
      const wall = segmentHitsLevel(b.p, to, this.host.boxes(), 0.05);
      const body = this.state === "fight" ? hitSphere(b.p, to, this.p, boss.radius + def.radius) : null;
      if (body !== null && (wall === null || body <= wall)) {
        const at = lerp(b.p, to, body);
        this.bolts.delete(b.id);
        this.host.broadcast({ t: "spellEnd", id: b.id, p: at, hit: -1 });
        this.hit(PLAYER_BOLT_DAMAGE, now);
        continue;
      }
      if (wall !== null || t >= def.range / def.speed - 1e-6) {
        this.bolts.delete(b.id);
        this.host.broadcast({ t: "spellEnd", id: b.id, p: wall !== null ? lerp(b.p, to, wall) : to, hit: null });
        continue;
      }
      b.p = to;
      b.t = t;
    }
  }

  // Damage it (a trial's bolts, or anything in BossRoom). Returns true if that finished it.
  hit(amount: number, now = Date.now()): boolean {
    if (this.state !== "fight") return false;
    if (this.kind === "lich" && (this.host.summoned?.() ?? 0) > 0) amount *= LICH_WARD.damageTaken;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp > 0) return false;
    this.state = "dead";
    this.respawnAt = now + RESPAWN_MS;
    this.shots.clear();
    this.waves = [];
    this.strikes = [];
    this.windupUntil = 0;
    this.gaze = this.crawl = null;
    this.host.broadcast(this.stateMsg());
    this.leap = null;
    this.host.broadcast({ t: "announce", text: `${BOSSES[this.kind].name} has fallen!` });
    this.host.defeated(this.host.fighters().map((f) => f.id));
    return true;
  }
}

export { BOSS_HEARTS };

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Where along a -> b (0..1) the segment first comes within r of c, or null.
function hitSphere(a: Vec3, b: Vec3, c: Vec3, r: number): number | null {
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const f: Vec3 = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const A = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const B = 2 * (f[0] * d[0] + f[1] * d[1] + f[2] * d[2]);
  const C = f[0] * f[0] + f[1] * f[1] + f[2] * f[2] - r * r;
  if (C <= 0) return 0;
  if (A < 1e-9) return null;
  const disc = B * B - 4 * A * C;
  if (disc < 0) return null;
  const t = (-B - Math.sqrt(disc)) / (2 * A);
  return t >= 0 && t <= 1 ? t : null;
}
