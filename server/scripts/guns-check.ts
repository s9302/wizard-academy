// Plays the gun arena (Gunfight) with fake soldiers and checks the server's
// rules: shots land where they're aimed and only there, headshots, how fast a
// gun may fire, magazines and reloading, both guns, grenades, taking guns off
// the ground, classes and specials, the kill feed and the score, coming back,
// lives, health that comes back, and the storm switch. With "bots" after the
// address: bots play for a while instead (another server can run it meanwhile).
//
// Pin the arena to The Ruins, with shortened rounds:
//   ROYALE_ARENA=arena ROUND_READY=off ROUND_TIME_SCALE=0.25 GAME_PIN=... SESSION_SECRET=... node server/src/index.ts
//   GAME_PIN=... node server/scripts/guns-check.ts http://localhost:3000
//
// Creates test accounts, so run it against a test stack, never production.

import WebSocket from "ws";
import { EYE_HEIGHT } from "../../shared/src/constants.ts";
import { GUNS, type GunItem, type GunRules, type GunId, isGun } from "../../shared/src/guns.ts";
import { arena } from "../../shared/src/levels/arena.ts";
import { floorBelow, lineOfSight } from "../../shared/src/levels/geometry.ts";
import type { GunScoreMsg, KitMsg, RoundState, ServerMsg, ShotMsg, Vec3, ZoneState } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const pin = process.env.GAME_PIN;
if (!pin) {
  console.error("Set GAME_PIN in the environment.");
  process.exit(1);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(label: string, ok: boolean, detail: unknown = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail !== "" ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  for (let t = 0; t < ms; t += 25) {
    if (cond()) return true;
    await sleep(25);
  }
  return cond();
}

class Soldier {
  ws: WebSocket;
  id = 0;
  p: Vec3 = [0, 0, 0];
  tp = 0;
  state: RoundState | null = null;
  msgs: ServerMsg[] = [];
  alive: number[] = [];
  hp = new Map<number, number>();
  items: GunItem[] = [];
  kit: KitMsg | null = null;
  score: GunScoreMsg | null = null;
  rules: GunRules | null = null;
  zone: ZoneState | null = null;
  closed = false;
  private seq = 0;

  constructor(cookie: string) {
    this.ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
    this.ws.on("open", () => this.send({ t: "hello", room: "guns" }));
    this.ws.on("close", () => (this.closed = true));
    this.ws.on("message", (data) => {
      const m = JSON.parse(data.toString()) as ServerMsg;
      this.msgs.push(m);
      if (m.t === "welcome") [this.id, this.p] = [m.id, m.spawn];
      else if (m.t === "teleport") [this.tp, this.p] = [m.tp, m.p];
      else if (m.t === "round") this.state = m.state;
      else if (m.t === "alive") this.alive = m.ids;
      else if (m.t === "health") this.hp.set(m.id, m.hp + m.shield);
      else if (m.t === "gunItems") this.items = m.items;
      else if (m.t === "kit") this.kit = m;
      else if (m.t === "gunScore") this.score = m;
      else if (m.t === "rules") this.rules = m.rules;
      else if (m.t === "zone") this.zone = m.zone;
    });
  }
  send(m: object): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  async walkTo(x: number, z: number, y = 0.95): Promise<void> {
    for (let i = 0; i < 900; i++) {
      const [dx, dz] = [x - this.p[0], z - this.p[2]];
      const dist = Math.hypot(dx, dz);
      const step = Math.min(0.34, dist);
      this.p = dist < 1e-6 ? [x, y, z] : [this.p[0] + (dx / dist) * step, y, this.p[2] + (dz / dist) * step];
      this.send({ t: "move", p: this.p, ry: 0, tp: this.tp });
      await sleep(50);
      if (dist <= 0.34) return;
    }
  }
  aim(at: Vec3): { o: Vec3; d: Vec3 } {
    const o: Vec3 = [this.p[0], this.p[1] + EYE_HEIGHT, this.p[2]];
    const d: Vec3 = [at[0] - o[0], at[1] - o[1], at[2] - o[2]];
    const l = Math.hypot(...d);
    return { o, d: [d[0] / l, d[1] / l, d[2] / l] };
  }
  fire(at: Vec3): void {
    this.send({ t: "fire", ...this.aim(at), seq: ++this.seq, aim: true });
  }
  shots(from: number): ShotMsg[] {
    return this.msgs.slice(from).filter((m): m is ShotMsg => m.t === "shot" && m.id === this.id);
  }
}

const [ca, cb] = await Promise.all(["test_guns1", "test_guns2"].map((u) => signIn(base, pin, u)));

for (const bad of [
  { t: "fire", o: [0, 1, 0], d: [3, 0, 0], seq: 1 },
  { t: "soldier", cls: "wizard" },
  { t: "setRules", rules: { lives: 7 } },
  { t: "setRules", rules: { storm: "yes" } },
  { t: "cast", spell: "rocket", o: [0, 1, 0], d: [1, 0, 0], seq: 1 },
]) {
  const w = new Soldier(ca);
  await waitFor(() => w.id > 0, 3000);
  w.send(bad);
  check(`rejected: ${JSON.stringify(bad).slice(0, 60)}`, await waitFor(() => w.closed, 2000));
}

const a = new Soldier(ca);
const b = new Soldier(cb);
await waitFor(() => a.id > 0 && b.id > 0, 5000);
if (process.argv[3] === "bots") {
  // ---- Bots ----
  for (let i = 0; i < 10; i++) a.send({ t: "bots", action: "add" });
  await sleep(800);
  await waitFor(() => a.state === "playing", 60_000);
  const n = a.msgs.length;
  const kinds = new Set<GunId>();
  const how = new Map<string, number>();
  for (let i = 0; i < 40 && a.state === "playing"; i++) await sleep(1000);
  for (const m of a.msgs.slice(n)) {
    if (m.t === "shot") kinds.add(m.gun);
    if (m.t === "gunKill") how.set(m.how, (how.get(m.how) ?? 0) + 1);
  }
  const lineup = a.msgs.findLast((m) => m.t === "lineup");
  check("ten bots, every class among them", lineup?.t === "lineup" && new Set(lineup.players.filter((p) => p.bot).map((p) => p.soldier)).size === 8);
  const kills = [...how.values()].reduce((x, y) => x + y, 0);
  check("the bots shoot, and knock each other out", kinds.size >= 6 && kills > 5, `${kills} in 40 s: ${[...how].map(([k, v]) => `${k} ${v}`).join(", ")}`);
  console.log(`      guns fired: ${[...kinds].join(", ")}; messages a second: ${Math.round((a.msgs.length - n) / 40)}`);
  check("nobody was thrown out", !a.closed);
  process.exit(failures ? 1 : 0);
}
check("the rules arrive: no storm, regeneration, respawning, no limit", JSON.stringify(a.rules) === '{"storm":false,"regen":true,"respawn":true,"lives":0}', JSON.stringify(a.rules));
a.send({ t: "soldier", cls: "assault" });
b.send({ t: "soldier", cls: "heavy" });
await waitFor(() => a.state === "playing" && b.state === "playing", 40_000);
await sleep(300);
check("everyone's kit is what their class carries", a.kit?.guns[0].id === "m4" && b.kit?.guns[0].id === "m249", `${a.kit?.guns[0].id} ${b.kit?.guns[0].id}`);
check("no storm", a.zone === null);
check("guns and supplies lie about", a.items.filter((i) => isGun(i.what)).length >= 3 && a.items.some((i) => !isGun(i.what)), a.items.length);

// Two open spots 10 m apart, in sight of each other.
function open(): [Vec3, Vec3] {
  for (let r = 0; r < 40; r += 2)
    for (let q = 0; q < 12; q++) {
      const [x, z] = [Math.cos(q) * r, Math.sin(q) * r];
      const spots: Vec3[] = [[x, 0.95, z], [x + 10, 0.95, z]];
      const free = spots.every((p) => Math.abs(floorBelow(p[0], p[2], 30, arena.boxes) ?? 9) < 0.05 && a.items.every((i) => Math.hypot(i.p[0] - p[0], i.p[2] - p[2]) > 3));
      const sight = [-0.8, 0, 0.7].every((y) => lineOfSight([x, 0.95 + y, z], [x + 10, 0.95 + y, z], arena.boxes));
      if (free && sight) return [spots[0], spots[1]];
    }
  throw new Error("no open spots");
}
const [pa, pb] = open();
const toSpots = () => Promise.all([a.walkTo(pa[0], pa[2]), b.walkTo(pb[0], pb[2])]);
await toSpots();
await sleep(600);

// ---- Shots ----
const full = 160;
let n = a.msgs.length;
a.fire([pb[0], pb[1], pb[2]]);
await sleep(200);
let shot = a.shots(n)[0];
check("a shot at the middle hits for its damage", shot?.hits[0] === b.id && a.hp.get(b.id) === full - GUNS.m4.damage, a.hp.get(b.id));
check("the one hurt hears where from", b.msgs.some((m) => m.t === "hurtFrom"));
n = a.msgs.length;
a.fire([pb[0], pb[1] + 0.68, pb[2]]);
await sleep(200);
shot = a.shots(n)[0];
check("a headshot does more", !!shot?.head && a.hp.get(b.id) === full - GUNS.m4.damage - Math.round(GUNS.m4.damage * 1.6), a.hp.get(b.id));
n = a.msgs.length;
let hp = a.hp.get(b.id);
a.fire([pb[0], pb[1], pb[2] + 1.2]);
await sleep(200);
check("a shot past them misses", a.shots(n).length === 1 && !a.shots(n)[0].hits.length && a.hp.get(b.id) === hp);
n = a.msgs.length;
a.fire([pa[0], -20, pa[2] + 0.5]);
await sleep(200);
check("a shot at the ground stops there", Math.abs(a.shots(n)[0]?.to[0][1] ?? 9) < 0.1, a.shots(n)[0]?.to[0]);

// ---- How fast ----
await sleep(300);
n = a.msgs.length;
const t0 = Date.now();
while (Date.now() - t0 < 1000) {
  a.fire([pa[0], 60, pa[2] + 1]);
  await sleep(40);
}
await sleep(150);
let count = a.shots(n).length;
check("a gun fires no faster than it can", count <= Math.ceil(1000 / GUNS.m4.ms) + 3 && count >= 9, `${count} in a second, at most ${Math.round(1000 / GUNS.m4.ms)}`);
await sleep(200);
while ((a.kit?.reloadMs ?? 0) === 0 && Date.now() - t0 < 8000) {
  a.fire([pa[0], 60, pa[2] + 1]);
  await sleep(90);
}
check("empty: it reloads by itself", (a.kit?.reloadMs ?? 0) > 1000 && a.kit?.guns[0].mag === 0, a.kit?.reloadMs);
n = a.msgs.length;
a.fire([pb[0], pb[1], pb[2]]);
await sleep(200);
check("no shooting while reloading", a.shots(n).length === 0);
await waitFor(() => a.kit?.guns[0].mag === 30, 4000);
check("loaded again, from the spare rounds", a.kit?.guns[0].mag === 30 && a.kit.guns[0].reserve === GUNS.m4.reserve - 30, JSON.stringify(a.kit?.guns[0]));

// ---- Health comes back ----
hp = a.hp.get(b.id)!;
await waitFor(() => a.hp.get(b.id) === full, 9000);
check("health comes back after a while", a.hp.get(b.id) === full, `${hp} -> ${a.hp.get(b.id)}`);

// ---- The other gun, specials ----
a.send({ t: "hand", hand: "backup" });
await sleep(500);
n = a.msgs.length;
a.fire([pb[0], pb[1], pb[2]]);
await sleep(200);
check("the second gun shoots too", a.shots(n)[0]?.gun === "m1911" && a.kit?.slot === 1);

// ---- On a broom ----
a.send({ t: "brooms", on: true });
await sleep(200);
const ride = async (y: number) => {
  while (Math.abs(y - a.p[1]) > 0.01) {
    a.p = [a.p[0], a.p[1] + Math.max(-0.3, Math.min(0.3, y - a.p[1])), a.p[2]];
    a.send({ t: "move", p: a.p, ry: 0, tp: a.tp, b: true });
    await sleep(50);
  }
};
await ride(4);
await sleep(500);
n = a.msgs.length;
hp = a.hp.get(b.id)!;
a.fire([pb[0], pb[1], pb[2]]);
await sleep(200);
check("shooting from a broom hits", a.shots(n)[0]?.hits[0] === b.id && a.hp.get(b.id)! < hp, `${hp} -> ${a.hp.get(b.id)}, from ${a.shots(n)[0]?.o[1]} m up`);
n = a.msgs.length;
a.send({ t: "nade", ...a.aim([a.p[0] - 12, 0, a.p[2]]) });
check("...and grenades fly from there", await waitFor(() => a.msgs.slice(n).some((m) => m.t === "spell" && m.caster === a.id), 1000));
await ride(0.95);
a.send({ t: "move", p: a.p, ry: 0, tp: a.tp });
a.send({ t: "brooms", on: false });
await waitFor(() => a.hp.get(b.id) === full, 9000);

b.send({ t: "ability", slot: 0, o: [0, 1, 0], d: [1, 0, 0] });
await sleep(200);
check("Heavy's special: armor plates", (a.hp.get(b.id) ?? 0) >= full - 26 + 50, a.hp.get(b.id));
check("the special takes a while to come back", (b.kit?.specialMs ?? 0) > 1000);
a.send({ t: "ability", slot: 0, o: [0, 1, 0], d: [1, 0, 0] });
await sleep(150);
check("Assault's special: a burst of speed", a.msgs.some((m) => m.t === "effect" && m.kind === "haste" && m.id === a.id));

// ---- Knocked out, the score, coming back ----
a.send({ t: "hand", hand: "main" });
await sleep(500);
n = a.msgs.length;
for (let i = 0; i < 40 && a.alive.includes(b.id); i++) {
  a.fire([pb[0], pb[1] + 0.68, pb[2]]);
  await sleep(90);
}
await sleep(150);
const kill = a.msgs.slice(n).find((m) => m.t === "gunKill");
check("the kill feed says who, whom, with what", kill?.t === "gunKill" && kill.by === a.id && kill.id === b.id && kill.how === GUNS.m4.name && kill.head, JSON.stringify(kill));
check("the score counts it", a.score?.score[a.id][0] === 1 && a.score.score[b.id][1] === 1 && a.score.score[b.id][2] === -1);
check("their gun lies there", a.items.some((i) => i.what === "m249" && Math.hypot(i.p[0] - pb[0], i.p[2] - pb[2]) < 1));
check("back in a few seconds", b.msgs.some((m) => m.t === "respawnIn") && (await waitFor(() => b.alive.includes(b.id), 6000)));
check("...with full health", a.hp.get(b.id) === full, a.hp.get(b.id));

// ---- Taking a gun ----
await a.walkTo(pb[0] - 0.5, pb[2]);
a.send({ t: "takeGun" });
await sleep(200);
check("taking the gun on the ground", a.kit?.guns[0].id === "m249", JSON.stringify(a.kit?.guns));
check("...leaves the old one there", a.items.some((i) => i.what === "m4" && Math.hypot(i.p[0] - pb[0], i.p[2] - pb[2]) < 1.5) && !a.items.some((i) => i.what === "m249" && Math.hypot(i.p[0] - pb[0], i.p[2] - pb[2]) < 1));

// ---- Grenades ----
await toSpots();
await sleep(1700);
b.send({ t: "ability", slot: 0, o: [0, 1, 0], d: [1, 0, 0] });
hp = a.hp.get(b.id)!;
n = a.msgs.length;
const nades = a.kit!.nades;
{
  // So that it comes down at their feet: 21 m/s, falling at 16.
  const g = 16;
  const v = 21;
  const x = 10;
  const y = -1.6;
  const pitch = Math.atan((v * v - Math.sqrt(v ** 4 - g * (g * x * x + 2 * y * v * v))) / (g * x));
  a.send({ t: "nade", o: [a.p[0], a.p[1] + EYE_HEIGHT, a.p[2]], d: [Math.cos(pitch), Math.sin(pitch) , 0] });
}
await sleep(300);
check("a grenade thrown is one less", a.kit?.nades === nades - 1, a.kit?.nades);
const bang = await waitFor(() => a.msgs.slice(n).some((m) => m.t === "boom" && m.kind === "frag"), 4000);
await sleep(100);
const bomb = a.msgs.slice(n).find((m) => m.t === "bomb");
check("it lands, waits, and goes off", bang && bomb?.t === "bomb" && bomb.kind === "frag", JSON.stringify(bomb));
const boomAt = a.msgs.slice(n).find((m) => m.t === "boom");
const off = boomAt?.t === "boom" ? Math.hypot(boomAt.p[0] - pb[0], boomAt.p[2] - pb[2]) : 99;
check("whoever is near is hurt", off > 6 || a.hp.get(b.id)! < hp, `${off.toFixed(1)} m off, ${hp} -> ${a.hp.get(b.id)}`);

// ---- Another class: from the next life ----
b.send({ t: "soldier", cls: "bombardier" });
await sleep(200);
check("a new class waits for the next life", b.kit?.cls === "heavy" && b.kit.next === "bombardier");

// ---- Lives ----
b.send({ t: "setRules", rules: { lives: 2, regen: false } });
await sleep(200);
check("the rules change for everyone", a.rules?.lives === 2 && a.rules.regen === false && a.rules.respawn === true);
check("one life left", a.score?.score[b.id][2] === 1, JSON.stringify(a.score?.score));
const knockOut = async () => {
  await waitFor(() => (a.kit?.guns[a.kit.slot].mag ?? 0) > 20 && !a.kit?.reloadMs, 6000);
  for (let i = 0; i < 60 && a.alive.includes(b.id); i++) {
    a.fire([b.p[0], b.p[1] + 0.1, b.p[2]]);
    await sleep(90);
  }
  await sleep(200);
};
await knockOut();
check("out of lives: out for good, and the match is over", !a.alive.includes(b.id) && (await waitFor(() => a.state === "ended", 2000)));
const result = a.msgs.findLast((m) => m.t === "roundResult");
check("the results name the winner", result?.t === "roundResult" && result.title === "test_guns1 wins!", JSON.stringify(result));

// ---- The next match: the storm, switched on and off ----
await waitFor(() => a.state === "playing", 60_000);
await sleep(200);
check("the new class now", b.kit?.cls === "bombardier" && b.kit.guns[0].id === "rpg");
check("lives start over", a.score?.score[b.id][2] === 2);
a.send({ t: "setRules", rules: { storm: true } });
await sleep(200);
check("the storm comes when it's switched on", a.zone !== null);
a.send({ t: "setRules", rules: { storm: false } });
await sleep(200);
check("...and goes when it's switched off", a.zone === null);

// ---- A rocket ----
await toSpots();
await sleep(1600);
hp = b.hp.get(a.id)!;
n = b.msgs.length;
b.fire([a.p[0], a.p[1], a.p[2]]);
await sleep(700);
check("a rocket flies and blows up on them", b.msgs.slice(n).some((m) => m.t === "boom" && m.kind === "rocket") && b.hp.get(a.id)! < hp - 60, `${hp} -> ${b.hp.get(a.id)}`);
n = b.msgs.length;
b.send({ t: "ability", slot: 0, o: [0, 1, 0], d: b.aim([a.p[0] + 3, 0, a.p[2]]).d });
await sleep(300);
check("an airstrike: six bombs on their way", b.msgs.slice(n).filter((m) => m.t === "bomb" && m.kind === "strike").length === 6);
await sleep(3000);
check("...and down", b.msgs.slice(n).filter((m) => m.t === "boom" && m.kind === "strike").length === 6);

// ---- Respawning off ----
await waitFor(() => a.alive.includes(a.id) && b.alive.includes(b.id), 8000);
a.send({ t: "setRules", rules: { respawn: false, lives: 0, regen: true } });
await sleep(200);
if (a.state === "playing") {
  await Promise.all([a.walkTo(pa[0], pa[2]), b.walkTo(pb[0], pb[2])]);
  await sleep(1600);
  a.send({ t: "hand", hand: "main" });
  await knockOut();
  check("no respawning: last one standing ends it", await waitFor(() => a.state === "ended", 2500), a.state);
}

check("nobody was thrown out", !a.closed && !b.closed);
console.log(failures ? `${failures} FAILED` : "All good.");
process.exit(failures ? 1 : 0);
