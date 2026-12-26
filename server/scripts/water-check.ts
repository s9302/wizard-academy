// Fights under water in the battle royale (arenas4.ts): what works down there
// (daggers, a sword, a spell), what doesn't (a bow, a Smoke Bomb), and how far
// an arrow gets that's shot into it from the side.
//
//   ROYALE_ARENA=baths ROUND_TIME_SCALE=0.25 ... node server/src/index.ts
//   ADMIN_USER=... ADMIN_PASSWORD=... GAME_PIN=... node server/scripts/water-check.ts http://localhost:3000
//
// Creates test accounts, so run it against a test stack, never production.

import WebSocket from "ws";
import { drownsAt, projectileAt, SPELLS } from "../../shared/src/combat.ts";
import { EYE_HEIGHT } from "../../shared/src/constants.ts";
import { LEVELS } from "../../shared/src/levels/index.ts";
import { submerged } from "../../shared/src/levels/types.ts";
import type { RoundState, ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const pin = process.env.GAME_PIN!;
const mere = LEVELS.baths.mere!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  for (let t = 0; t < ms; t += 50) {
    if (cond()) return true;
    await sleep(50);
  }
  return cond();
}

class Fighter {
  ws: WebSocket;
  msgs: ServerMsg[] = [];
  id = 0;
  pos: Vec3 = [0, 0, 0];
  ry = 0;
  tp = 0;
  state: RoundState | null = null;
  hp = new Map<number, number>();
  private seq = 0;
  constructor(cookie: string) {
    this.ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
    this.ws.on("open", () => this.send({ t: "hello", room: "royale" }));
    this.ws.on("message", (data) => {
      const m = JSON.parse(data.toString()) as ServerMsg;
      this.msgs.push(m);
      if (m.t === "welcome") {
        this.id = m.id;
        this.pos = m.spawn;
      } else if (m.t === "teleport") {
        this.tp = m.tp;
        this.pos = m.p;
      } else if (m.t === "round") this.state = m.state;
      else if (m.t === "health") this.hp.set(m.id, m.hp + m.shield);
    });
  }
  send(msg: object): void {
    this.ws.send(JSON.stringify(msg));
  }
  get eye(): Vec3 {
    return [this.pos[0], this.pos[1] + EYE_HEIGHT, this.pos[2]];
  }
  since<T extends ServerMsg["t"]>(t: T, mark: number): Extract<ServerMsg, { t: T }>[] {
    return this.msgs.slice(mark).filter((m) => m.t === t) as Extract<ServerMsg, { t: T }>[];
  }
  face(p: Vec3): void {
    this.ry = Math.atan2(-(p[0] - this.pos[0]), -(p[2] - this.pos[2]));
    this.send({ t: "move", p: this.pos, ry: this.ry, tp: this.tp });
  }
  // (Up only as fast as the server lets you.)
  async to(...goal: Vec3): Promise<void> {
    for (let i = 0; i < 600; i++) {
      const d = goal.map((g, a) => g - this.pos[a]);
      const k = Math.min(1, 0.4 / (Math.hypot(d[0], d[2]) || 1e-9), (d[1] > 0 ? 0.25 : 0.6) / (Math.abs(d[1]) || 1e-9));
      this.pos = this.pos.map((v, a) => v + d[a] * k) as Vec3;
      this.send({ t: "move", p: this.pos, ry: this.ry, tp: this.tp });
      await sleep(50);
      if (k === 1) return;
    }
  }
  private dirTo(p: Vec3): Vec3 {
    const o = this.eye;
    const d: Vec3 = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
    const len = Math.hypot(...d);
    return [d[0] / len, d[1] / len, d[2] / len];
  }
  attack(p: Vec3): void {
    this.face(p);
    this.send({ t: "attack", o: this.eye, d: this.dirTo(p), seq: ++this.seq });
  }
  cast(spell: string, p: Vec3): void {
    this.face(p);
    this.send({ t: "cast", spell, o: this.eye, d: this.dirTo(p), seq: ++this.seq });
  }
  async hand(hand: "main" | "backup"): Promise<void> {
    this.send({ t: "hand", hand });
    await sleep(700);
  }
}

// ---- The rules themselves ----
const down: Vec3 = [0, -0.6, -0.8];
const above: Vec3 = [0, 1.5, 0];
const wet: Vec3 = [0, -3, 0];
const out = drownsAt("fireball", above, down, mere);
check("a fireball goes out where it meets the water", out !== null && Math.abs(projectileAt("fireball", above, down, out)[1] - mere.y) < 0.6, `after ${out?.toFixed(2)} s`);
check("...one shot over it flies on", drownsAt("fireball", above, [0, 0, -1], mere) === null);
check("...and under water there's no fire at all", drownsAt("fireball", wet, [0, 0, -1], mere) === 0);
check("a Magic Bolt doesn't mind water", drownsAt("bolt", wet, [0, 0, -1], mere) === null);
const arrow = drownsAt("arrow", above, down, mere);
check("an arrow stops some way in", arrow !== null && arrow > out! / (SPELLS.arrow.speed / SPELLS.fireball.speed) && submerged(mere, projectileAt("arrow", above, down, arrow)));

// ---- For real ----
const [ck, cr, cw] = await Promise.all(["test_wet1", "test_wet2", "test_wet3"].map((n) => signIn(base, pin, n)));
const { ADMIN_USER, ADMIN_PASSWORD } = process.env;
const s = ADMIN_USER && ADMIN_PASSWORD ? new Fighter(await signIn(base, pin, ADMIN_USER, ADMIN_PASSWORD)) : null;
const [k, r, w] = [new Fighter(ck), new Fighter(cr), new Fighter(cw)];
await waitFor(() => k.id > 0 && r.id > 0 && w.id > 0 && (!s || s.id > 0), 5000);
s?.send({ t: "class", cls: "rogue" });
s?.send({ t: "abilities", cls: "rogue", e: "smoke", r: "blink" });
k.send({ t: "class", cls: "knight" });
r.send({ t: "class", cls: "rogue" });
w.send({ t: "class", cls: "wizard" });
check("the round starts", await waitFor(() => k.state === "playing", 20_000), `state=${k.state}`);
await sleep(300);
// Over the walk to the north side, then in. (Between the ladder and the ramp.)
const swim = async (f: Fighter, x: number, y: number, z: number) => {
  await f.to(f.pos[0], 6, f.pos[2]);
  await f.to(x, 6, z);
  await f.to(x, y, z);
};
await Promise.all([swim(k, 0, -3, -12), swim(r, 0, -3, -13.6), swim(w, 0, -3, -7.6)]);
await sleep(300);
check("they're all three down there", [k, r, w].every((f) => submerged(mere, f.eye)), [k, r, w].map((f) => f.pos.map((n) => n.toFixed(1))).join(" | "));
k.face([0, -3, -7]); // (its shield away from the Rogue)

let mark = r.msgs.length;
r.attack(k.pos);
await sleep(500);
check("no arrow from a bow under water", r.since("spell", mark).length === 0);
await r.hand("backup");
let had = k.hp.get(k.id)!;
r.attack(k.pos);
await sleep(500);
check("the daggers do hit under water", k.hp.get(k.id)! < had, `${had} -> ${k.hp.get(k.id)}`);

had = r.hp.get(r.id)!;
k.attack(r.pos);
await sleep(700);
check("so does the sword", r.hp.get(r.id)! < had, `${had} -> ${r.hp.get(r.id)}`);

k.face([0, -3, -20]); // (its shield away from the Wizard)
await sleep(200);
had = k.hp.get(k.id)!;
w.cast("bolt", k.pos);
await sleep(700);
check("and a Wizard's bolt", k.hp.get(k.id)! < had, `${had} -> ${k.hp.get(k.id)}`);

// (The admin has every ability.)
if (s) {
  await swim(s, 3, -3, -15.5);
  await sleep(300);
  mark = s.msgs.length;
  s.send({ t: "ability", slot: 0, o: s.eye, d: [0, -1, 0], at: [3, -6, -14] });
  await sleep(400);
  check("no Smoke Bomb under water, and it says so", s.since("abilityFailed", mark)[0]?.reason.includes("under water") ?? false, JSON.stringify(s.since("abilityFailed", mark)[0] ?? "nothing"));
}

// Down from the walk with the bow.
await r.hand("main");
await r.to(0, 0.9, -13.6);
await r.to(0, 0.9, -18.4);
await Promise.all([k.to(0, -1.4, -16), w.to(6, -3, -12)]);
k.face([0, 0, -10]);
await sleep(300);
had = k.hp.get(k.id)!;
r.attack(k.pos);
await sleep(700);
check("an arrow from the side hits a swimmer near the surface", k.hp.get(k.id)! < had, `${had} -> ${k.hp.get(k.id)}`);
await k.to(0, -4.9, -8.5);
await sleep(700);
had = k.hp.get(k.id)!;
mark = r.msgs.length;
r.attack(k.pos);
await waitFor(() => r.since("spellEnd", mark).length > 0, 2000);
const end = r.since("spellEnd", mark)[0];
check("...but not one who's deep down: the water stops it", !!end && end.hit === null && k.hp.get(k.id) === had && Math.hypot(end.p[1] - k.pos[1], end.p[2] - k.pos[2]) > 2, JSON.stringify(end));

for (const f of [k, r, w, s]) f?.ws.close();
console.log(failures ? `\n${failures} FAILED` : "\nALL PASSED");
process.exit(failures ? 1 : 0);
