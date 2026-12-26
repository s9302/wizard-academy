// The animals of the Forbidden Forest (shared/src/levels/forestLife.ts). The
// server moves them, ten steps a second while somebody's near enough to see
// them, and otherwise not at all; those who are near are told where they went.
//
// - Deer and unicorns graze, and bolt if you come at them at a run. Walk, and
//   they let you come quite close.
// - The hippogriff wants a bow first. Come close without, and he rears up and
//   knocks you over.
// - The centaurs pace their glade, and turn to whoever comes to talk.
// - Spiders hunt whoever comes into their hollow. A few bites and you wake up at
//   the edge of the forest, wrapped in silk. They keep away from light (the
//   Glimmer charm), and any charm that hits one makes it run.

import { CHARM_INFO, CHARM_RANGE, type CharmId, ROAR, SHOO } from "../../../shared/src/charms.ts";
import { GRAVITY } from "../../../shared/src/constants.ts";
import { FOREST, GATE_Z, PLACES } from "../../../shared/src/levels/academyForest.ts";
import { BITES, type Doing, DOES, FEARS, KINDS, type Wild, WILDS } from "../../../shared/src/levels/forestLife.ts";
import type { ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import type { Player } from "./Room.ts";

const STEP_MS = 100;
const SEEN = 60; // m outside the forest: nobody further off is told anything
const HUNT = { from: 34, notices: 15, gives: 27, reach: 2.1, rears: 480, rest: 1300 }; // m from the hollow's middle; m; m; m; ms; ms
const LIGHT = 6.5; // m: how far spiders keep from a Glimmer
const FORGET_MS = 25_000; // a bite wears off
const BOW_MS = 5 * 60_000; // how long the hippogriff remembers that you bowed
const TURN = 3.4; // radians/s

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const between = (a: number, b: number) => a + Math.random() * (b - a);
const far = (a: { x: number; z: number }, x: number, z: number) => Math.hypot(a.x - x, a.z - z);

type Beast = {
  def: Wild;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  goal: { x: number; z: number; run: boolean } | null;
  face: { x: number; z: number } | null; // stands, and looks there
  does: Doing;
  until: number; // busy with that until then
  held: number; // frozen until then
  scared: number; // runs until then
  prey: number | null;
  next: number; // the earliest next bite
  stuck: number;
};
export type Around = {
  players: ReadonlyMap<number, Player>;
  under: (id: number, c: CharmId) => boolean; // is this charm on them?
  teleport: (player: Player, p: Vec3, yaw: number) => void;
};

export class WildKeeper {
  readonly beasts: Beast[];
  private room: Around;
  private at = 0;
  private walks = new Map<number, { x: number; z: number; speed: number; at: number }>();
  private bites = new Map<number, { n: number; at: number }>();
  private spared = new Map<number, number>(); // the spiders leave them alone until then
  private bowed = new Map<number, number>();
  private trees = new Map<string, { x: number; z: number; r: number }[]>();

  constructor(room: Around) {
    this.room = room;
    this.beasts = WILDS.map((def, i) => {
      const { x, z } = PLACES[def.place];
      const [a, r] = [i * 2.4, def.roam * 0.7];
      return { def, x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, yaw: i, speed: 0, goal: null, face: null, does: DOES.nothing, until: 0, held: 0, scared: 0, prey: null, next: 0, stuck: 0 };
    });
    const solid = [...FOREST.trees, ...FOREST.solids.filter((s) => s.size[0] < 12 && s.size[2] < 12).map((s) => ({ x: s.pos[0], z: s.pos[2], r: Math.max(s.size[0], s.size[2]) * 0.42 }))];
    for (const t of solid) {
      const key = this.key(t.x, t.z);
      this.trees.set(key, [...(this.trees.get(key) ?? []), t]);
    }
  }
  private key = (x: number, z: number) => `${Math.floor(x / 6)},${Math.floor(z / 6)}`;

  private near(p: Vec3): boolean {
    const [x0, x1, z0, z1] = FOREST.area;
    return p[0] > x0 - SEEN && p[0] < x1 + SEEN && p[2] > z0 - SEEN && p[2] < z1 + SEEN;
  }

  tick(now: number): void {
    if (now - this.at < STEP_MS - 5) return;
    const close = [...this.room.players.values()].filter((p) => this.near(p.p));
    if (!close.length) return;
    const dt = Math.min(0.2, (now - this.at) / 1000);
    this.at = now;
    for (const p of close) this.pace(p, now);
    // (On the ground, and in the forest. Nobody on a broom overhead.)
    const walkers = close.filter(({ p: [x, y, z] }) => x < FOREST.area[1] && y - FOREST.height(x, z) < 3.5 && y - FOREST.height(x, z) > -1);
    for (const b of this.beasts) this.live(b, walkers, now, dt);
    const msg: ServerMsg = { t: "wilds", time: now, at: this.beasts.map((b) => [Math.round(b.x * 100) / 100, Math.round(b.z * 100) / 100, Math.round(b.yaw * 100) / 100, b.does]) };
    const text = JSON.stringify(msg);
    for (const p of close) p.conn.sendRaw(text);
  }

  // How fast someone's going, over the last moments.
  private pace(p: Player, now: number): void {
    const { id } = p.conn;
    const w = this.walks.get(id);
    const [x, z] = [p.p[0], p.p[2]];
    const s = w ? (now - w.at) / 1000 : 1;
    const v = w && s < 1 ? Math.hypot(x - w.x, z - w.z) / Math.max(0.05, s) : 0;
    this.walks.set(id, { x, z, speed: (w?.speed ?? 0) * 0.6 + Math.min(20, v) * 0.4, at: now });
  }

  private live(b: Beast, players: Player[], now: number, dt: number): void {
    const kind = KINDS[b.def.kind];
    if (now < b.held) {
      b.speed = 0;
      return;
    }
    const nearest = this.nearest(b, players);
    if (now < b.scared) {
      if (!b.goal?.run) b.goal = this.away(b, nearest?.p ?? null);
      b.does = DOES.nothing;
      b.prey = null;
    } else if (b.def.kind === "spider") this.hunt(b, players, now);
    else if (now >= b.until || b.does === DOES.graze || b.does === DOES.nothing) this.wait(b, nearest, now);
    this.walk(b, kind.walk, kind.run, dt);
  }

  private nearest(b: Beast, players: Player[]): { p: Player; away: number } | null {
    let best: { p: Player; away: number } | null = null;
    for (const p of players) {
      const away = far(b, p.p[0], p.p[2]);
      if (!best || away < best.away) best = { p, away };
    }
    return best;
  }

  private busy(b: Beast, does: Doing, ms: number, now: number): void {
    b.goal = null;
    b.does = does;
    b.until = now + ms;
  }

  // Somewhere on the other side of its clearing, or off into the trees.
  private away(b: Beast, from: Player | null): Beast["goal"] {
    const home = PLACES[b.def.place];
    let best = { x: home.x, z: home.z, run: true };
    let most = -Infinity;
    for (let i = 0; i < 10; i++) {
      const [a, r] = [between(0, Math.PI * 2), (b.def.roam + 6) * Math.sqrt(Math.random())];
      const at = { x: home.x + Math.cos(a) * r, z: home.z + Math.sin(a) * r, run: true };
      const score = (from ? Math.min(26, far(at, from.p[0], from.p[2])) : 0) + 0.3 * far(b, at.x, at.z);
      if (score > most) [best, most] = [at, score];
    }
    return best;
  }

  private stroll(b: Beast): void {
    const home = PLACES[b.def.place];
    const [a, r] = [between(0, Math.PI * 2), b.def.roam * Math.sqrt(Math.random())];
    b.goal = { x: home.x + Math.cos(a) * r, z: home.z + Math.sin(a) * r, run: false };
  }

  // Everyone but the spiders.
  private wait(b: Beast, nearest: { p: Player; away: number } | null, now: number): void {
    const { kind } = b.def;
    const you = nearest?.p;
    const away = nearest?.away ?? Infinity;
    b.face = null;
    if ((kind === "deer" || kind === "unicorn") && you) {
      const speed = this.walks.get(you.conn.id)?.speed ?? 0;
      const least = you.crouch ? 1.6 : speed < 1.2 ? 2.2 : speed < 5.2 ? 4.5 : FEARS + 4;
      if (away < least) {
        b.scared = now + between(2200, 3600);
        b.goal = this.away(b, you);
        return;
      }
      if (away < FEARS && speed > 1.2) {
        // Head up: it's heard you.
        b.face = { x: you.p[0], z: you.p[2] };
        b.does = DOES.nothing;
        b.goal = null;
        b.until = now + 900;
        return;
      }
    }
    if (kind === "hippogriff" && you && away < 9) {
      b.goal = null;
      b.face = { x: you.p[0], z: you.p[2] };
      const friends = (this.bowed.get(you.conn.id) ?? 0) > now;
      if (!friends && away < 3.1 && !this.warded(you)) {
        this.busy(b, DOES.rear, 1300, now);
        this.throw(you, b, 9, 5);
        you.conn.send({ t: "stung", by: b.def.id, n: 0 });
        return;
      }
      b.does = DOES.nothing;
      return;
    }
    if ((kind === "centaur" || kind === "grawp") && you && away < (kind === "grawp" ? 9 : 5)) {
      b.goal = null;
      b.face = { x: you.p[0], z: you.p[2] };
      if (kind === "grawp" && away < 7 && now > b.next) {
        this.busy(b, DOES.wave, 1500, now);
        b.next = now + between(9000, 16_000);
      } else b.does = DOES.nothing;
      return;
    }
    if (now < b.until || b.goal) return;
    // Nothing going on: a few steps, then graze (or look at the stars).
    if (b.does !== DOES.nothing || Math.random() < 0.6) {
      b.does = DOES.nothing;
      this.stroll(b);
    } else if (kind === "deer" || kind === "unicorn" || kind === "thestral") this.busy(b, DOES.graze, between(5000, 12_000), now);
    else this.busy(b, DOES.nothing, between(3000, 9000), now);
  }

  private warded(p: Player): boolean {
    return this.room.under(p.conn.id, "hearthward");
  }

  // ---- Spiders ----

  private hunt(b: Beast, players: Player[], now: number): void {
    const S = PLACES.spiders;
    if (b.def.roam === 0) {
      // Aragog: too old to go anywhere. He listens to where you are.
      const you = this.nearest(b, players);
      b.face = you && you.away < 16 ? { x: you.p.p[0], z: you.p.p[2] } : null;
      return;
    }
    const fair = (p: Player) => (this.spared.get(p.conn.id) ?? 0) < now && far(S, p.p[0], p.p[2]) < HUNT.from && !p.broom;
    let prey = b.prey === null ? undefined : players.find((p) => p.conn.id === b.prey);
    if (prey && (!fair(prey) || far(b, prey.p[0], prey.p[2]) > HUNT.gives)) prey = undefined;
    if (!prey) {
      const you = this.nearest(b, players.filter(fair));
      // (No more than three after one of you: the rest wait their turn.)
      if (you && you.away < HUNT.notices && this.beasts.filter((o) => o.prey === you.p.conn.id).length < 3) prey = you.p;
    }
    b.prey = prey?.conn.id ?? null;
    b.face = null;
    if (b.does === DOES.rear) {
      // Up on its hind legs; and down.
      if (prey) b.face = { x: prey.p[0], z: prey.p[2] };
      if (now < b.until) return;
      this.busy(b, DOES.bite, 350, now);
      b.next = now + HUNT.rest + between(0, 700);
      if (prey) b.face = { x: prey.p[0], z: prey.p[2] };
      if (prey && far(b, prey.p[0], prey.p[2]) < HUNT.reach + b.def.size * 0.5) this.bite(b, prey, now);
      return;
    }
    if (now < b.until) return;
    b.does = DOES.nothing;
    if (prey) {
      const [x, , z] = prey.p;
      const away = far(b, x, z);
      b.face = { x, z };
      const lit = this.room.under(prey.conn.id, "glimmer");
      if (lit && away < LIGHT) {
        const k = (LIGHT + 1.5) / Math.max(0.1, away);
        b.goal = { x: x + (b.x - x) * k, z: z + (b.z - z) * k, run: true };
      } else if (lit || (now < b.next && away < 4)) b.goal = null;
      else if (away < 1.1 + b.def.size * 0.55) {
        if (now >= b.next) this.busy(b, DOES.rear, HUNT.rears, now);
      } else b.goal = { x, z, run: true };
      return;
    }
    if (b.goal) return;
    if (Math.random() < 0.02) this.stroll(b);
  }

  private bite(b: Beast, prey: Player, now: number): void {
    const { id } = prey.conn;
    if (this.warded(prey)) return;
    const had = this.bites.get(id);
    const n = had && now - had.at < FORGET_MS ? had.n + 1 : 1;
    this.bites.set(id, { n, at: now });
    prey.conn.send({ t: "stung", by: b.def.id, n });
    if (n < BITES) {
      this.throw(prey, b, 5, 3);
      return;
    }
    // They have you. Somebody finds you, at the gate.
    this.bites.delete(id);
    this.spared.set(id, now + 12_000);
    this.room.teleport(prey, [FOREST.area[1] + 5.5, 1, GATE_Z], -Math.PI / 2);
  }

  // Off your feet, away from it. (Your own game moves you; the speed check has to let it.)
  private throw(p: Player, b: Beast, speed: number, lift: number): void {
    let [x, z] = [p.p[0] - b.x, p.p[2] - b.z];
    const d = Math.hypot(x, z);
    [x, z] = d < 0.01 ? [-Math.sin(b.yaw), -Math.cos(b.yaw)] : [x / d, z / d];
    p.moveCheck.grant(speed * SHOO.seconds + 2);
    p.moveCheck.grantUp((lift * lift) / (2 * GRAVITY) + 1);
    p.conn.send({ t: "knock", v: [x * speed, lift, z * speed], s: SHOO.seconds });
  }

  // ---- Walking ----

  private walk(b: Beast, slow: number, quick: number, dt: number): void {
    const { size, kind } = b.def;
    const pace = 0.5 + 0.5 * size; // (a foal's legs are short)
    let want = 0;
    if (b.goal) {
      const [dx, dz] = [b.goal.x - b.x, b.goal.z - b.z];
      const left = Math.hypot(dx, dz);
      if (left < 0.6 || b.stuck > 1.2) {
        b.goal = null;
        b.stuck = 0;
      } else {
        const off = wrap(Math.atan2(-dx, -dz) - b.yaw);
        const most = (b.goal.run ? TURN * 1.7 : TURN * 0.6) * dt;
        b.yaw = wrap(b.yaw + Math.max(-most, Math.min(most, off)));
        // (It goes the way it faces: first it turns, then it sets off.)
        want = (b.goal.run ? quick : slow) * pace * Math.max(0, Math.cos(off)) * Math.min(1, 0.25 + left / 2);
        // A spider needn't turn round to back off.
        if (kind === "spider" && b.face) want = Math.max(want, 1.5);
      }
    } else if (b.face) {
      const off = wrap(Math.atan2(-(b.face.x - b.x), -(b.face.z - b.z)) - b.yaw);
      if (Math.abs(off) > 0.25) b.yaw = wrap(b.yaw + Math.max(-TURN * 0.7 * dt, Math.min(TURN * 0.7 * dt, off * 0.5)));
    }
    const gain = (want > b.speed ? 7 : 12) * dt;
    b.speed += Math.max(-gain, Math.min(gain, want - b.speed));
    if (b.speed < 0.03) return;
    const [ox, oz] = [b.x, b.z];
    b.x -= Math.sin(b.yaw) * b.speed * dt;
    b.z -= Math.cos(b.yaw) * b.speed * dt;
    this.clear(b);
    // (Pushed aside, but never thrown.)
    const [moved, most] = [Math.hypot(b.x - ox, b.z - oz), Math.max(1, b.speed * 1.1) * dt];
    if (moved > most) [b.x, b.z] = [ox + ((b.x - ox) * most) / moved, oz + ((b.z - oz) * most) / moved];
    b.stuck = Math.hypot(b.x - ox, b.z - oz) < b.speed * dt * 0.35 ? b.stuck + dt : 0;
  }

  // Not into trees, each other, or the hill at the end of the forest.
  private clear(b: Beast): void {
    const r = Math.min(1.1, KINDS[b.def.kind].wide * b.def.size);
    const push = (x: number, z: number, room: number) => {
      const [dx, dz] = [b.x - x, b.z - z];
      const d = Math.hypot(dx, dz);
      if (d >= room || d < 1e-4) return;
      // (A little to the side as well, so it goes round and not to and fro.)
      const k = (room - d) / d;
      b.x += dx * k - dz * k * 0.6;
      b.z += dz * k + dx * k * 0.6;
    };
    for (let i = -6; i <= 6; i += 6) for (let k = -6; k <= 6; k += 6) for (const t of this.trees.get(this.key(b.x + i, b.z + k)) ?? []) push(t.x, t.z, t.r + r);
    for (const o of this.beasts) if (o !== b) push(o.x, o.z, r + Math.min(1.6, KINDS[o.def.kind].wide * o.def.size));
    const [x0, x1, z0, z1] = FOREST.area;
    b.x = Math.max(x0 + 14, Math.min(x1 - 5, b.x));
    b.z = Math.max(z0 + 13, Math.min(z1 - 13, b.z));
  }

  // ---- What players do to them ----

  // Is it near enough for this player's charm?
  reaches(p: Player, id: string): boolean {
    const b = this.beasts.find((x) => x.def.id === id);
    return !!b && far(b, p.p[0], p.p[2]) < CHARM_RANGE + 3;
  }

  charmed(id: string, c: CharmId, by: Player, now = Date.now()): void {
    const b = this.beasts.find((x) => x.def.id === id);
    if (!b) return;
    const { kind, roam } = b.def;
    if (c === "holdfast") {
      b.held = now + CHARM_INFO.holdfast.ms;
      return;
    }
    if (c === "unravel") b.held = 0;
    // (Nothing impresses Aragog, or Grawp.)
    if (roam === 0 || kind === "grawp" || kind === "centaur") return;
    if (c === "shoo") {
      const [dx, dz] = [b.x - by.p[0], b.z - by.p[2]];
      const d = Math.hypot(dx, dz) || 1;
      b.x += (dx / d) * 2.5;
      b.z += (dz / d) * 2.5;
      this.clear(b);
    }
    b.scared = now + (kind === "spider" ? 7000 : 3000);
    b.goal = this.away(b, by);
  }

  // A Gryffindor roars: everything close by that a charm can scare runs.
  roared(by: Player, now = Date.now()): void {
    for (const b of this.beasts) if (far(b, by.p[0], by.p[2]) < ROAR.reach + 2) this.charmed(b.def.id, "shoo", by, now);
  }

  // Someone bows. The hippogriff, if he sees it, bows back.
  bow(p: Player, now = Date.now()): void {
    for (const b of this.beasts) {
      if (b.def.kind !== "hippogriff" || far(b, p.p[0], p.p[2]) > 12) continue;
      this.bowed.set(p.conn.id, now + BOW_MS);
      this.busy(b, DOES.bow, 2600, now);
      b.face = { x: p.p[0], z: p.p[2] };
      p.conn.send({ t: "stung", by: b.def.id, n: -1 });
    }
  }

  left(id: number): void {
    for (const m of [this.walks, this.bites, this.spared, this.bowed]) m.delete(id);
  }
}
