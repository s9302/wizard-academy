// Checks the map made for flying (The Broken Skies) on a running server, and that
// the gun arena's vote has the original arenas on it, next to the Call of Duty maps:
//   ROUND_READY=off ROUND_TIME_SCALE=0.25 GAME_PIN=... SESSION_SECRET=... node server/src/index.ts
//   GAME_PIN=... node server/scripts/sky-rounds.ts http://localhost:3000 guns|royale|tag|infection
// Each room takes about 40 s; all four can run at once. Creates test accounts.

import WebSocket from "ws";
import { ARENAS } from "../../shared/src/levels/arenas.ts";
import { COD_ARENAS } from "../../shared/src/levels/codMaps.ts";
import { LEVELS } from "../../shared/src/levels/index.ts";
import type { ArenaVoteMsg, ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const room = process.argv[3] ?? "guns";
const arena = room === "guns" || room === "royale";
let failures = 0;
function check(label: string, ok: boolean, detail: unknown = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${room}: ${label}${detail !== "" ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  for (let t = 0; t < ms && !cond(); t += 25) await sleep(25);
  return cond();
}

const cookie = await signIn(base, process.env.GAME_PIN!, `test_sky_${room}`.slice(0, 16));
const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
const me = { id: 0, p: [0, 0, 0] as Vec3, tp: 0, state: "", level: "", hp: 0, vote: null as ArenaVoteMsg | null, maps: [] as string[], said: [] as string[], closed: false };
const others = new Map<number, { p: Vec3; b: boolean; n: number; flying: number; low: number; high: number }>();
let [shots, tags] = [0, 0];
const send = (m: object) => ws.send(JSON.stringify(m));
ws.on("open", () => send({ t: "hello", room }));
ws.on("close", () => (me.closed = true));
ws.on("message", (d) => {
  const m = JSON.parse(d.toString()) as ServerMsg;
  if (m.t === "welcome") [me.id, me.p] = [m.id, m.spawn];
  else if (m.t === "teleport") [me.tp, me.p] = [m.tp, m.p];
  else if (m.t === "round") me.state = m.state;
  else if (m.t === "arena") me.level = m.levelId;
  else if (m.t === "health" && m.id === me.id) me.hp = m.hp + m.shield;
  else if (m.t === "arenaVote") me.vote = m;
  else if (m.t === "chaseMaps") me.maps = m.maps;
  else if (m.t === "announce") me.said.push(m.text);
  else if (m.t === "shot" || m.t === "spell") shots++;
  else if (m.t === "tagged") tags++;
  else if (m.t === "moved" && m.id !== me.id) {
    const o = others.get(m.id) ?? { p: m.p, b: false, n: 0, flying: 0, low: Infinity, high: -Infinity };
    Object.assign(o, { p: m.p, b: !!m.b, n: o.n + 1, flying: o.flying + (m.b ? 1 : 0), low: Math.min(o.low, m.p[1]), high: Math.max(o.high, m.p[1]) });
    others.set(m.id, o);
  }
});
await waitFor(() => me.id > 0 && (arena ? !!me.vote : me.maps.length > 0), 5000);
const bots = (n: number) => { for (let i = 0; i < Math.abs(n); i++) send({ t: "bots", action: n > 0 ? "add" : "remove" }); };
const go = async (map: string): Promise<boolean> => {
  await waitFor(() => !arena || !!me.vote?.options.length, 15_000);
  send(arena ? { t: "vote", arena: map } : { t: "chaseMap", map });
  await sleep(200);
  others.clear();
  bots(4);
  return await waitFor(() => me.level === map && me.state === "playing", 20_000);
};

if (room === "guns") {
  const names = me.vote!.options;
  check("the vote has every Call of Duty map and every original arena", [...COD_ARENAS, ...ARENAS].every((a) => names.includes(a.id)) && names.length === COD_ARENAS.length + ARENAS.length, `${names.length} maps`);
  check("and no switch between them", me.vote!.set === undefined);
  // An original arena: played like any other.
  check("The Pit gets played", await go("pit"), me.level);
  check("everyone starts on one of its spots", LEVELS.pit.spawnPoints!.some((s) => s.join() === me.p.join()), me.p.join());
  const n = shots;
  check("the bots shoot there", await waitFor(() => shots > n + 20, 25_000), shots - n);
  send({ t: "move", p: [me.p[0], me.p[1] + 0.3, me.p[2]], ry: 0, tp: me.tp, b: true });
  await sleep(200);
  check("they're on foot there", [...others.values()].every((o) => !o.flying));
  bots(-4);
  await waitFor(() => me.state === "ended" || me.state === "waiting", 15_000);
}

check("The Broken Skies gets played", await go("brokenskies"), me.level);
const tp = me.tp;
const L = LEVELS.brokenskies;
// Up on the broom, with brooms switched off in the room.
for (let i = 0; i < 20; i++) {
  me.p = [me.p[0], me.p[1] + 0.3, me.p[2]];
  send({ t: "move", p: me.p, ry: 0, tp: me.tp, b: true });
  await sleep(50);
}
check("you can ride a broom without turning them on", me.tp === tp || me.tp > tp && me.said.some((s) => /fell/.test(s)) || me.hp === 0, `${me.tp - tp} times sent back`);
// Off it, and down.
if (room !== "infection") {
  const before = me.hp;
  const at = me.tp;
  for (let i = 0; i < 120 && me.tp === at; i++) {
    me.p = [me.p[0], me.p[1] - 1.1, me.p[2]];
    send({ t: "move", p: me.p, ry: 0, tp: me.tp, a: true });
    await sleep(50);
  }
  check("falling into the clouds puts you back on an isle", me.tp > at && L.spawnPoints!.some((s) => Math.hypot(s[0] - me.p[0], s[1] - me.p[1], s[2] - me.p[2]) < 1), me.p.join());
  if (arena) check("and it costs health, not the round", me.hp < before && (me.hp > 0 || before <= 40), `${before} -> ${me.hp}`);
}
await sleep(12_000);
const them = [...others.values()];
check("the bots fly", them.length === 4 && them.every((o) => o.flying > o.n * 0.6), them.map((o) => `${Math.round((o.flying / o.n) * 100)}% ${o.low.toFixed(0)}..${o.high.toFixed(0)}`).join(", "));
if (arena) check("and fight", shots > 10, shots);
else check("and tag", tags > 0 || me.said.some((s) => /tag|curse|infect/i.test(s)), tags);
check("nobody was thrown out", !me.closed);
ws.close();
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
