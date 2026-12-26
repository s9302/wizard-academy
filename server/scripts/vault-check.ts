// The Warden's Vault, played from one end to the other against a real server:
// closed doors hold, wrong birds peck, the chessmen come in waves, venom hurts,
// clues lead to the right vial, whoever falls comes back; and only once the
// Magister is beaten does the Chamber of Secrets let you in.
//
//   BOSS_HP_SCALE=0.1 ROUND_READY=off ROUND_TIME_SCALE=0.25 ... node server/src/index.ts
//   GAME_PIN=... node server/scripts/vault-check.ts http://localhost:3006
//   TEAM=3 GAME_PIN=... node server/scripts/vault-check.ts ...   # the first rooms with three people: harder?

import WebSocket from "ws";
import { teamUp } from "../../shared/src/bosses.ts";
import { EYE_HEIGHT } from "../../shared/src/constants.ts";
import { segmentHitsLevel } from "../../shared/src/levels/geometry.ts";
import { vault } from "../../shared/src/levels/vault.ts";
import { birdAt, VAULT_DOORS, VIALS } from "../../shared/src/levels/vaultRules.ts";
import { MONSTERS } from "../../shared/src/monsters.ts";
import type { ClientMsg, ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { NavGrid } from "../src/bots/NavGrid.ts";
import { XP } from "../src/xp.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3006").replace(/\/$/, "");
const pin = process.env.GAME_PIN!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const t0 = Date.now();
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s ${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  for (let t = Date.now(); Date.now() - t < ms; ) {
    if (cond()) return true;
    await sleep(40);
  }
  return cond();
}
const grid = new NavGrid(vault);
type Of<T extends ServerMsg["t"]> = Extract<ServerMsg, { t: T }>;

const cookies = new Map<string, string>();
async function enter(name: string, room: string, cls = "wizard") {
  const cookie = cookies.get(name) ?? (await signIn(base, pin, name));
  cookies.set(name, cookie);
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
  const me = { id: 0, p: [0, 0, 0] as Vec3, tp: 0, hp: 100, state: "", alive: new Set<number>(), vault: null as Of<"vault"> | null, monsters: [] as Of<"monsters">["list"], boss: null as Of<"boss"> | null, said: [] as string[], msgs: [] as ServerMsg[], closed: "", clock: 0, seq: 0 };
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    if (m.t !== "moved") me.msgs.push(m);
    if (m.t === "welcome") [me.id, me.p, me.clock] = [m.id, m.spawn, m.time - Date.now()];
    if (m.t === "teleport") [me.tp, me.p] = [m.tp, m.p];
    if (m.t === "round") me.state = m.state;
    if (m.t === "health" && m.id === me.id) me.hp = m.hp;
    if (m.t === "alive") me.alive = new Set(m.ids);
    if (m.t === "vault") me.vault = m;
    if (m.t === "monsters") me.monsters = m.list;
    if (m.t === "boss") me.boss = m;
    if (m.t === "announce") me.said.push(m.text);
    if ((m as { t: string }).t === "kicked") me.closed = JSON.stringify(m);
  });
  ws.on("close", (_c, why) => (me.closed ||= `closed ${why.toString()}`));
  await new Promise((r, no) => (ws.on("open", r), ws.on("error", no)));
  const send = (m: ClientMsg) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  send({ t: "hello", room } as ClientMsg);
  await waitFor(() => me.id > 0 || !!me.closed, 5000);
  if (!me.closed) send({ t: "class", cls } as ClientMsg);
  const hold = (p = me.p) => send({ t: "move", p, ry: 0, tp: me.tp } as ClientMsg);
  // Walk there round the furniture (or straight on: through whatever's there).
  const walk = async (x: number, z: number, straight = false): Promise<boolean> => {
    const path = straight ? [[x, z]] : (grid.findPath([me.p[0], me.p[2]], [x, z], false) ?? [[x, z]]);
    const tp = me.tp;
    for (const [tx, tz] of path) {
      for (;;) {
        if (me.tp !== tp || me.closed) return false;
        const [dx, dz] = [tx - me.p[0], tz - me.p[2]];
        const d = Math.hypot(dx, dz);
        if (d < 0.05) break;
        const step = Math.min(d, 0.27);
        me.p = [me.p[0] + (dx / d) * step, 0.96, me.p[2] + (dz / d) * step];
        hold();
        await sleep(40);
      }
    }
    return true;
  };
  const eye = (): Vec3 => [me.p[0], me.p[1] + EYE_HEIGHT, me.p[2]];
  const shoot = (at: Vec3) => {
    const e = eye();
    const d = at.map((v, i) => v - e[i]) as Vec3;
    const l = Math.hypot(...d);
    send({ t: "cast", spell: "bolt", o: e, d: d.map((v) => v / l) as Vec3, seq: ++me.seq } as ClientMsg);
  };
  // Fight whatever's in sight until `done`, keeping out of its reach.
  const fight = async (done: () => boolean, ms: number) => {
    const spots = [[0, 12], [9, 12], [9, 0], [9, -9], [-9, -9], [-9, 0], [-9, 12]];
    let at = 0;
    for (const t = Date.now(); Date.now() - t < ms && !done() && !me.closed; ) {
      const bodies = [...me.monsters.map((m) => m.p), ...(me.boss?.state === "fight" ? [me.boss.p] : [])];
      const near = bodies.sort((a, b) => Math.hypot(a[0] - me.p[0], a[2] - me.p[2]) - Math.hypot(b[0] - me.p[0], b[2] - me.p[2]));
      const target = near.find((b) => segmentHitsLevel(eye(), b, vault.boxes, 0.05) === null) ?? near[0];
      if (target) shoot(target);
      if (me.vault?.stage === 2 && me.alive.has(me.id)) {
        const to = spots[at % spots.length];
        if (Math.hypot(to[0] - me.p[0], to[1] - me.p[2]) < 1) at++;
        else {
          const next = grid.findPath([me.p[0], me.p[2]], to as [number, number], false)?.find(([x, z]) => Math.hypot(x - me.p[0], z - me.p[2]) > 0.3) ?? to;
          const [dx, dz] = [next[0] - me.p[0], next[1] - me.p[2]];
          const d = Math.hypot(dx, dz) || 1;
          const step = Math.min(d, 0.27);
          me.p = [me.p[0] + (dx / d) * step, 0.96, me.p[2] + (dz / d) * step];
        }
      }
      hold();
      await sleep(40);
    }
    return done();
  };
  return { ws, me, send, hold, walk, fight, act: (what: "catch" | "drink", i: number) => send({ t: "vaultDo", do: what, i }), close: async () => (ws.close(), await waitFor(() => !!me.closed, 3000), await sleep(150)) };
}

// ---- A team (TEAM=3, on a fresh server): tougher hearts, and more pawns. Only as far as the board ----
const team = Number(process.env.TEAM ?? 1);
if (team > 1) {
  const all = await Promise.all(Array.from({ length: team }, (_, i) => enter(`test_vault_t${i}`, "vault")));
  const { me } = all[0];
  const tough = teamUp(team, true);
  const hearts = Math.round(MONSTERS.briar.hp * tough.hp);
  check("a run starts for all of them", await waitFor(() => (all.forEach((p) => p.hold()), all.every((p) => p.me.state === "playing") && me.monsters.length === 3), 20000));
  check(`hearts for ${team}`, me.monsters.every((m) => m.max === hearts), `${me.monsters.map((m) => m.max)}, should be ${hearts}`);
  await Promise.all(all.map((p, i) => p.walk(i * 2 - 2, 57)));
  const hits = () => all.flatMap((p) => p.me.msgs).filter((m) => m.t === "health").length;
  await Promise.all(all.map((p) => p.fight(() => me.vault?.stage === 1, 60000)));
  check("together they cut them out", me.vault?.stage === 1, `stage ${me.vault?.stage}, ${hits()} health updates`);
  for (const until = Date.now() + 40000; me.vault?.stage === 1 && Date.now() < until; ) {
    const [bx, by, bz] = birdAt(0, (Date.now() + me.clock) / 1000 + 0.4);
    if (grid.isWalkable(bx, bz)) await all[0].walk(bx, bz);
    if (by < 3.3) all[0].act("catch", 0);
    await sleep(60);
  }
  check("they get the key", me.vault?.stage === 2);
  await all[0].walk(0, 13);
  const pawns = 4 + Math.min(4, team - 1);
  check(`${pawns} pawns in the first wave`, await waitFor(() => (all[0].hold(), me.vault?.wave === 1 && me.monsters.length === pawns), 5000), `${me.monsters.length}: ${me.monsters.map((m) => m.max)}`);
  check("...each tougher", me.monsters.every((m) => m.kind === "pawn" && m.max === Math.round(MONSTERS.pawn.hp * tough.hp)));
  await Promise.all(all.map((p) => p.close()));
  console.log(failures ? `${failures} FAILED` : "ALL PASSED");
  process.exit(failures ? 1 : 0);
}

// ---- Sealed ----
const early = await enter("test_vault_a", "chamber");
await sleep(300);
check("the Chamber turns you away before the Vault", early.me.id === 0 && /sealed/.test(early.me.closed), early.me.closed);
await early.close();

const a = await enter("test_vault_a", "vault");
const { me } = a;
const stage = () => me.vault?.stage ?? -1;
check("a run starts, in the first room", (await waitFor(() => me.state === "playing" && me.monsters.length === 3, 15000)) && stage() === 0, `${me.state}, ${me.monsters.map((m) => m.kind)}`);

// ---- The briars ----
await a.walk(0, VAULT_DOORS[0] + 1.6);
const tp = me.tp;
await a.walk(0, VAULT_DOORS[0] - 3, true);
await sleep(200);
check("walking through a closed door puts you back", me.tp > tp && me.p[2] > VAULT_DOORS[0], `z ${me.p[2].toFixed(1)}`);
check("the briars spit thorns", await waitFor(() => (a.hold(), me.msgs.some((m) => m.t === "spell" && m.spell === "thorn")), 8000));
await a.walk(0, 57);
check("three hearts gone: the door opens", await a.fight(() => stage() === 1, 45000), `stage ${stage()}, ${me.monsters.length} left`);

// ---- The birds ----
const clock = () => (Date.now() + me.clock) / 1000;
await a.walk(0, 41);
a.act("catch", 0);
await sleep(300);
check("the key can't be caught from the other end of the room", stage() === 1 || Math.hypot(...birdAt(0, clock()).map((v, i) => v - me.p[i])) < 3.6);
await a.walk(3, 31.5);
let hp = me.hp;
const pecked = await waitFor(() => {
  a.hold();
  for (let i = 1; i < 46; i++) if (Math.hypot(...birdAt(i, clock()).map((v, k) => v - me.p[k])) < 2.2) return a.act("catch", i), true;
  return false;
}, 20000);
await waitFor(() => me.hp < hp, 1500);
check("the wrong bird pecks", pecked && me.hp < hp && stage() === 1, `${hp} -> ${me.hp}`);
for (const until = Date.now() + 40000; stage() === 1 && Date.now() < until; ) {
  const [bx, by, bz] = birdAt(0, clock() + 0.4);
  const spot = Array.from({ length: 12 }, (_, i): [number, number] => [bx + Math.sin(i) * (i / 8), bz + Math.cos(i) * (i / 8)]).find(([x, z]) => grid.isWalkable(x, z));
  if (spot) await a.walk(...spot);
  if (by < 3.3) a.act("catch", 0);
  await sleep(60);
}
check("the one with the key opens the next door", stage() === 2);

// ---- The board ----
await sleep(1500);
check("the chessmen wait until you're there", me.vault?.wave === 0 && me.monsters.length === 0);
await a.walk(0, 13);
const kinds = new Set<string>();
const waves = new Set<number>();
let downs = 0;
let was = true;
const watch = setInterval(() => {
  for (const m of me.monsters) kinds.add(m.kind);
  if (me.vault?.wave) waves.add(me.vault.wave);
  const up = me.alive.has(me.id);
  if (was && !up) downs++;
  was = up;
}, 50);
const beaten = await a.fight(() => stage() === 3, 170000);
check("four waves, down to the king", beaten && waves.size === 4 && ["pawn", "knight", "bishop", "rook", "queen", "king"].every((k) => kinds.has(k)), `stage ${stage()}, waves ${[...waves]}, ${[...kinds]}, down ${downs} times`);

// ---- The vials ----
await waitFor(() => me.alive.has(me.id), 6000);
check("there are clues", (me.vault?.clues.length ?? 0) >= 2, me.vault?.clues.join(" "));
let venoms = 0;
for (let tries = 0; tries < 40 && stage() === 3; tries++) {
  if (!me.alive.has(me.id)) {
    await waitFor(() => me.alive.has(me.id), 7000);
    downs++;
  }
  const now = JSON.stringify(me.vault!.vials);
  const i = tries % 5;
  await a.walk(VIALS.at[i][0], VIALS.at[i][2] + 1.35);
  hp = me.hp;
  a.act("drink", i);
  await sleep(850);
  if (me.said.at(-1)?.startsWith("Venom")) {
    venoms++;
    if (venoms === 1) check("venom hurts, and they change places", me.hp <= hp - 25 && JSON.stringify(me.vault!.vials) !== now, `${hp} -> ${me.hp}`);
  }
}
check("the right one puts out the fire", stage() === 4, `after ${venoms} venoms`);

// ---- The Magister ----
check("he sleeps until you walk in", me.boss?.state === "sleep", me.boss?.state);
await waitFor(() => me.alive.has(me.id), 6000);
await a.walk(0, -31);
check("...and then he wakes", await waitFor(() => (a.hold(), me.boss?.state === "fight"), 3000), `${me.boss?.max} health`);
const mark = me.msgs.length;
// (Standing about gets you beaten: then he starts over, and so do you.)
let over = await a.fight(() => me.boss?.state === "dead" || !me.alive.has(me.id), 60000);
if (me.boss?.state !== "dead") {
  check("you fall, and are back at his door", await waitFor(() => me.alive.has(me.id) && me.p[2] > VAULT_DOORS[3], 8000), `z ${me.p[2].toFixed(1)}`);
  check("...and he's asleep, healed", me.boss?.state === "sleep" && me.boss.hp === me.boss.max);
  for (let i = 0; i < 6 && (me.boss as Of<"boss"> | null)?.state !== "dead"; i++) {
    await waitFor(() => me.alive.has(me.id), 8000);
    await a.walk(0, -31);
    over = await a.fight(() => me.boss?.state === "dead" || !me.alive.has(me.id), 60000);
  }
}
clearInterval(watch);
check("he can be beaten", over && me.boss?.state === "dead");
await waitFor(() => me.msgs.slice(mark).some((m) => m.t === "xp" && m.reason.startsWith("First clear")), 5000);
const finish = me.msgs.slice(mark).find((m) => m.t === "finish") as Of<"finish"> | undefined;
const xp = me.msgs.slice(mark).find((m) => m.t === "xp" && m.reason.startsWith("First clear")) as Of<"xp"> | undefined;
check("a first clear, with its XP", !!finish?.firstClear && xp?.amount === XP.parkourFirstClear.vault, `${xp?.amount}`);
await a.close();

const late = await enter("test_vault_a", "chamber");
check("and now the Chamber lets you in", late.me.id > 0 && !late.me.closed, late.me.closed);
await late.close();
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
