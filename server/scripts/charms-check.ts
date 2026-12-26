// Checks charms: who hears of them, range, the ward, freezing twice, undoing,
// what newcomers are told, and that they work nowhere but the academy.
//
// Creates test accounts, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/charms-check.ts http://localhost:3000

import WebSocket from "ws";
import { CHARM_GAP_MS, CHARM_INFO } from "../../shared/src/charms.ts";
import type { CharmedMsg, ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const cookies: string[] = [];
for (const n of [1, 2, 3]) cookies.push(await signIn(base, process.env.GAME_PIN!, `charmcheck${n}`));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

async function join(who: number, room: string) {
  const socket = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: cookies[who], origin: base } });
  const got: ServerMsg[] = [];
  socket.on("message", (d) => got.push(JSON.parse(d.toString()) as ServerMsg));
  await new Promise((r) => socket.on("open", r));
  const send = (m: unknown) => socket.send(JSON.stringify(m));
  send({ t: "hello", room });
  await wait(400);
  const hi = got.find((m) => m.t === "welcome")!;
  const charmed = () => got.filter((m): m is CharmedMsg => m.t === "charmed");
  // Cast, and what came of it (undefined: nothing).
  const cast = async (m: object) => {
    const before = charmed().length;
    send({ t: "charm", ...m });
    await wait(CHARM_GAP_MS + 60);
    return charmed()[before] as CharmedMsg | undefined;
  };
  return { socket, send, id: hi.id, spawn: hi.spawn as Vec3, got, charmed, cast };
}

const person = Object.keys(NPCS)[0];
const [a, b] = [await join(0, "hub"), await join(1, "hub")];
let r = await a.cast({ c: "dwindle", on: b.id });
check(r?.on === b.id && r.by === a.id && r.ms === CHARM_INFO.dwindle.ms, "you can shrink someone");
check(b.charmed().length === 1, "and they hear of it");
r = await a.cast({ c: "loom" });
check(r?.on === a.id, "with nobody named, it's on yourself");
check(!(await a.cast({ c: "holdfast" })), "you can't freeze yourself");
check(!(await a.cast({ c: "hearthward", on: b.id })), "a ward is only for yourself");
check(!(await a.cast({ c: "loom", on: 999_999 })), "nor someone who isn't there");
r = await a.cast({ c: "toadstool", npc: person });
check(r?.on === person && b.charmed().at(-1)?.on === person, "castle people can be charmed, and everyone sees it");

r = await a.cast({ c: "holdfast", on: b.id });
check(!!r && !r.failed, "freeze someone");
check(!(await b.cast({ c: "unravel" })), "frozen, they can't cast");
await wait(CHARM_INFO.holdfast.ms - CHARM_GAP_MS);
check((await a.cast({ c: "holdfast", on: b.id }))?.failed === "thawed", "not twice in a row");

const late = await join(2, "hub");
const told = late.charmed();
check(told.length >= 3 && told.every((m) => m.by === 0 && m.ms > 0) && told.some((m) => m.on === a.id && m.c === "loom") && !told.some((m) => m.c === "holdfast"), `a newcomer is told what's still going on (${told.map((m) => m.c).join(", ")})`);

await b.cast({ c: "hearthward" });
check((await a.cast({ c: "shoo", on: b.id }))?.failed === "ward" && !b.got.some((m) => m.t === "knock"), "a ward stops charms");
await b.cast({ c: "unravel" });
const shoved = await a.cast({ c: "shoo", on: b.id });
check(!shoved?.failed && b.got.some((m) => m.t === "knock") && !a.got.some((m) => m.t === "knock"), "undone, they can be pushed");

const before = a.charmed().length;
for (let i = 0; i < 15; i++) a.send({ t: "charm", c: "loom" });
await wait(300);
check(a.charmed().length === before + 1, "a flood counts once");
// How big someone is goes round with where they are.
const moves = () => a.got.filter((m) => m.t === "moved" && m.id === b.id) as { s?: number }[];
const move = { t: "move", p: b.spawn, ry: 0, tp: 0 };
const tp = (b.got.filter((m) => m.t === "teleport").at(-1) as { tp: number } | undefined)?.tp ?? 0;
b.send({ ...move, tp, s: 0.4 });
await wait(200);
check(moves().at(-1)?.s === 0.4, "everyone hears how small you are");
b.send({ ...move, tp });
await wait(200);
check(moves().length > 1 && moves().at(-1)?.s === undefined, "and when you're not anymore");
b.socket.close();
await wait(300);
check(!(await a.cast({ c: "loom", on: b.id })), "nobody there anymore");
late.socket.close();
await wait(300);
const trial = await join(2, "trial1");
check(!(await trial.cast({ c: "loom" })), "no charms outside the academy");
const watcher = await join(1, "trial1");
trial.send({ t: "move", p: trial.spawn, ry: 0, tp: 0, s: 0.4 });
await wait(200);
const seen = watcher.got.filter((m) => m.t === "moved" && m.id === trial.id) as { s?: number }[];
check(seen.length > 0 && seen.every((m) => m.s === undefined), "nor being small");
watcher.socket.close();
trial.socket.close();
// Junk: like any malformed message, it ends the connection.
a.socket.close();
for (const m of [{ c: "avocado" }, { c: "loom", on: "1" }, { c: "loom", npc: "constructor" }, { c: "loom", npc: 3 }]) {
  await wait(150);
  const x = await join(0, "hub");
  check(!(await x.cast(m)) && x.socket.readyState !== WebSocket.OPEN, `${JSON.stringify(m)} is junk`);
  x.socket.close();
}
for (const s of [0.1, 3, "1"]) {
  await wait(150);
  const x = await join(0, "hub");
  x.send({ t: "move", p: x.spawn, ry: 0, tp: 0, s });
  await wait(200);
  check(x.socket.readyState !== WebSocket.OPEN, `being ${JSON.stringify(s)} times as big is junk`);
  x.socket.close();
}
console.log(failures ? `${failures} failed` : "all good");
process.exit(failures ? 1 : 0);
