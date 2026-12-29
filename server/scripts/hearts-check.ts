// Checks sweethearts: every step in its order, the gift only from nearby, one
// partner at a time, parting and making up, and that it's there tomorrow.
//
// Creates a test account, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/hearts-check.ts http://localhost:3000

import WebSocket from "ws";
import type { ServerMsg, SweetheartsMsg, Vec3 } from "../../shared/src/protocol.ts";
import { DATE_XP, findSweetheart, type HeartDeed } from "../../shared/src/romance.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const cookie = await signIn(base, process.env.GAME_PIN!, `heart${Date.now() % 1e8}`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

async function join() {
  const socket = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie, origin: base } });
  const got: ServerMsg[] = [];
  socket.on("message", (d) => got.push(JSON.parse(d.toString()) as ServerMsg));
  await new Promise((r) => socket.on("open", r));
  const send = (m: unknown) => socket.send(JSON.stringify(m));
  send({ t: "hello", room: "hub" });
  await wait(500);
  let at = (got.find((m) => m.t === "welcome") as { spawn: Vec3 }).spawn;
  const news = () => got.filter((m): m is SweetheartsMsg => m.t === "sweethearts");
  const act = async (deed: HeartDeed, who: string) => {
    send({ t: "heartDo", do: deed, who });
    await wait(330);
    return news().at(-1)!;
  };
  const fly = async (to: Vec3) => {
    for (;;) {
      const d = to.map((v, i) => v - at[i]);
      const far = Math.hypot(...d);
      if (far < 0.01) break;
      const k = Math.min(1, 0.6 / far);
      at = at.map((v, i) => v + d[i] * k) as Vec3;
      const tp = (got.filter((m) => m.t === "teleport").at(-1) as { tp: number } | undefined)?.tp ?? 0;
      send({ t: "move", p: at, ry: 0, tp, b: true });
      await wait(50);
    }
  };
  // Over the roofs, down to where somebody's gift lies.
  const fetch = async (who: string) => {
    const [x, y, z] = findSweetheart(who)!.gift.at;
    await fly([at[0], 45, at[2]]);
    await fly([x, 45, z]);
    await fly([x, y + 1, z]);
    return act("take", who);
  };
  return { socket, got, news, act, fetch };
}

let a = await join();
check(a.news().length === 1 && Object.keys(a.news()[0].log).length === 0, "nobody yet");
for (const deed of ["take", "give", "date", "together", "part", "again"] as const) check(!(await a.act(deed, "rosmerta")).news, `no "${deed}" with somebody you haven't met`);
let r = await a.act("meet", "rosmerta");
check(r.log.rosmerta === 1 && r.news?.did === "meet", "you meet");
check(!(await a.act("meet", "rosmerta")).news, "only once");
await a.act("take", "rosmerta");
check(a.news().at(-1)!.log.rosmerta === 1, "the gift isn't within reach from here");
check(!(await a.act("give", "rosmerta")).news, "nothing to give yet");
r = await a.fetch("rosmerta");
check(r.log.rosmerta === 2 && r.news?.did === "take", "the moonflower");
check(!(await a.act("date", "rosmerta")).news, "no date before the gift");
r = await a.act("give", "rosmerta");
check(r.log.rosmerta === 3, "given");
check(!(await a.act("together", "rosmerta")).news, "not together before the date");
a.socket.close();
await wait(300);
a = await join();
check(a.news()[0].log.rosmerta === 3, "it's still so when you come back");
r = await a.act("date", "rosmerta");
await wait(200);
const paid = () => (a.got.filter((m) => m.t === "xp") as { amount: number }[]).map((m) => m.amount);
check(r.log.rosmerta === 4 && paid().join() === String(DATE_XP), `an evening out: ${paid()} XP`);
await a.act("date", "rosmerta");
await wait(200);
check(paid().length === 1, "it pays once");
r = await a.act("together", "rosmerta");
check(r.log.rosmerta === 5 && r.news?.did === "together", "going out together");
// Somebody else, meanwhile.
await a.act("meet", "hestia");
await a.fetch("hestia");
await a.act("give", "hestia");
r = await a.act("date", "hestia");
check(r.log.hestia === 4, "good friends with another");
r = await a.act("together", "hestia");
check(!r.news && r.log.hestia === 4 && r.log.rosmerta === 5, "but only one sweetheart at a time");
r = await a.act("part", "rosmerta");
check(r.log.rosmerta === 6, "parted");
r = await a.act("together", "hestia");
check(r.log.hestia === 5, "now the other");
check(!(await a.act("again", "rosmerta")).news, "no making up behind their back");
await a.act("part", "hestia");
r = await a.act("again", "rosmerta");
check(r.log.rosmerta === 5 && r.log.hestia === 6, "making up");
a.socket.close();
await Promise.all(
  [{ do: "meet", who: "hermione" }, { do: "meet", who: "constructor" }, { do: "constructor", who: "charlie" }, { do: 1, who: "charlie" }].map(async (junk, i) => {
    await wait(i * 700); // (one connection per account)
    const j = await join();
    j.socket.send(JSON.stringify({ t: "heartDo", ...junk }));
    await wait(150);
    check(j.socket.readyState !== WebSocket.OPEN, `${JSON.stringify(junk)} is junk`);
    j.socket.close();
  }),
);
console.log(failures ? `${failures} failed` : "all good");
process.exit(failures ? 1 : 0);
