// Checks errands: saying yes, picking things up (only from nearby, only once),
// handing them over (only with everything, only once), what you get, and that
// it's all still there when you come back.
//
// Creates test accounts, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/quests-check.ts http://localhost:3000

import WebSocket from "ws";
import type { QuestsMsg, ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { findQuest, QUESTS } from "../../shared/src/quests.ts";
import { unlocksFor } from "../../shared/src/unlocks.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const cookie = await signIn(base, process.env.GAME_PIN!, `quest${Date.now() % 1e8}`);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const me = async () => (await (await fetch(`${base}/api/me`, { headers: { cookie } })).json()) as Parameters<typeof unlocksFor>[0];

async function join(room = "hub") {
  const socket = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie, origin: base } });
  const got: ServerMsg[] = [];
  socket.on("message", (d) => got.push(JSON.parse(d.toString()) as ServerMsg));
  await new Promise((r) => socket.on("open", r));
  const send = (m: unknown) => socket.send(JSON.stringify(m));
  send({ t: "hello", room });
  await wait(400);
  let at = (got.find((m) => m.t === "welcome") as { spawn: Vec3 }).spawn;
  const news = () => got.filter((m): m is QuestsMsg => m.t === "quests");
  const act = async (m: object) => {
    send({ t: "questDo", ...m });
    await wait(330);
    return news().at(-1)!;
  };
  // On a broom, as fast as the server believes.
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
  return { socket, got, news, act, fly };
}

let a = await join();
check(a.news().length === 1 && Object.keys(a.news()[0].log).length === 0, "nothing to do yet");
let r = await a.act({ do: "take", id: "whistle", i: 0 });
check(!r.log.whistle, "you can't pick up what nobody asked for");
r = await a.act({ do: "accept", id: "whistle" });
check(r.log.whistle?.got === 0 && r.news?.did === "accept", "say yes to one");
r = await a.act({ do: "accept", id: "whistle" });
check(!r.news, "saying yes twice changes nothing");
await a.act({ do: "take", id: "whistle", i: 0 });
check(a.news().at(-1)!.log.whistle!.got === 0, "not from the ground");
r = await a.act({ do: "finish", id: "whistle" });
check(!r.log.whistle!.done, "nor hand over what you haven't got");
const [x, y, z] = findQuest("whistle")!.spots[0];
await a.fly([0, 45, 14]);
await a.fly([x, y + 1, z]);
check(!a.got.some((m) => m.t === "teleport"), "fly up to the roof");
r = await a.act({ do: "take", id: "whistle", i: 0 });
check(r.log.whistle?.got === 1 && r.news?.did === "take", "there it is");
a.socket.close();
await wait(300);
a = await join();
check(a.news()[0].log.whistle?.got === 1, "still in your pocket when you come back");
r = await a.act({ do: "finish", id: "whistle" });
await wait(200);
const paid = () => a.got.filter((m) => m.t === "xp") as { amount: number; total: number }[];
check(!!r.log.whistle?.done && paid().length === 1 && paid()[0].amount === findQuest("whistle")!.xp, `handed over: ${paid()[0]?.amount} XP`);
await a.act({ do: "finish", id: "whistle" });
await wait(200);
check(paid().length === 1, "it pays once");
const p = await me();
check(unlocksFor(p).has("robe:swift") && !unlocksFor(p).has("robe:moss") && !unlocksFor(p).has("robe:hearth"), "one new robe in the wardrobe, not the others");
const wear = async (robe: string) => {
  a.socket.send(JSON.stringify({ t: "loadout", primary: "bolt", hat: "classic", robe }));
  await wait(600);
  return (a.got.filter((m) => m.t === "loadoutSaved").at(-1) as { robe: string } | undefined)?.robe;
};
check((await wear("swift")) === "swift", "you can wear it");
check((await wear("moss")) !== "moss", "but not one you haven't earned");
// One where you only carry something.
await a.act({ do: "accept", id: "chime" });
r = await a.act({ do: "finish", id: "chime" });
await wait(200);
check(!!r.log.chime?.done && paid().length === 2, "a parcel, delivered");
a.socket.close();
const all = Object.fromEntries(QUESTS.map((q) => [q.id, { got: 255, done: true }]));
check(unlocksFor({ xp: 0, bestTimes: {}, quests: all }).has("robe:hearth"), "all of them: the last robe");
for (const junk of [{ do: "accept", id: "constructor" }, { do: "take", id: "whistle", i: 9 }, { do: "take", id: "chime", i: 0 }, { do: "steal", id: "whistle" }]) {
  await wait(200);
  const j = await join();
  j.socket.send(JSON.stringify({ t: "questDo", ...junk }));
  await wait(300);
  check(j.socket.readyState !== WebSocket.OPEN, `${JSON.stringify(junk)} is junk`);
  j.socket.close();
}
console.log(failures ? `${failures} failed` : "all good");
process.exit(failures ? 1 : 0);
