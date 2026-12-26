// Checks emotes: everyone else in the room is told, and junk and floods are
// ignored.
//
// Creates test accounts, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/emotes-check.ts http://localhost:3000

import WebSocket from "ws";
import { EMOTES } from "../../shared/src/emotes.ts";
import type { ServerMsg } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
// (One connection to an account.)
const cookies: string[] = [];
for (const n of [1, 2, 3]) cookies.push(await signIn(base, process.env.GAME_PIN!, `emotecheck${n}`));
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
  const id = got.find((m) => m.t === "welcome")!.id;
  return { socket, send, id, emotes: () => got.filter((m) => m.t === "emoted") };
}

const [a, b, elsewhere] = [await join(0, "hub"), await join(1, "hub"), await join(2, "trial1")];
for (const e of EMOTES) {
  a.send({ t: "emote", e });
  await wait(560);
}
check(b.emotes().map((m) => m.e).join() === EMOTES.join() && b.emotes().every((m) => m.id === a.id), `the others see all ${EMOTES.length}`);
check(!a.emotes().length && !elsewhere.emotes().length, "not yourself, and not another room");
const before = b.emotes().length;
for (let i = 0; i < 20; i++) a.send({ t: "emote", e: "wave" });
await wait(300);
check(b.emotes().length === before + 1, "20 at once count as one");
for (const s of [a, b, elsewhere]) s.socket.close();
// Junk: like any malformed message.
for (const e of ["fly", 3, null, { a: 1 }, "__proto__"]) {
  const [x, y] = [await join(0, "hub"), await join(1, "hub")];
  x.send({ t: "emote", e });
  await wait(200);
  check(!y.emotes().length, `${JSON.stringify(e)} isn't an emote`);
  x.socket.close();
  y.socket.close();
  await wait(150);
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
