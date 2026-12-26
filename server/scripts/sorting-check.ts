// The Sorting Hat: it only hears you from close by, the house it picks is
// saved and shown to everyone, and made-up answers are ignored.
//
// Creates test accounts, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/sorting-check.ts http://localhost:3000

import WebSocket from "ws";
import { academy } from "../../shared/src/levels/academy.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { ASKED, isSorting, QUESTIONS, type SortAnswer, sortInto, WHISPERED } from "../../shared/src/sorting.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const pin = process.env.GAME_PIN!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

async function enter(name: string) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: await signIn(base, pin, name) } });
  const msgs: ServerMsg[] = [];
  const me = { id: 0, pos: [0, 0, 0] as Vec3, tp: 0 };
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    msgs.push(m);
    if (m.t === "welcome") [me.id, me.pos] = [m.id, m.spawn];
    if (m.t === "teleport") [me.tp, me.pos] = [m.tp, m.p];
  });
  await new Promise((r) => ws.on("open", r));
  const send = (m: object) => ws.send(JSON.stringify(m));
  send({ t: "hello", room: "hub" });
  const next = async <T extends ServerMsg["t"]>(t: T, from: number, ms = 1500) => {
    for (let i = 0; i < ms / 25; i++) {
      const m = msgs.slice(from).find((x) => x.t === t);
      if (m) return m as Extract<ServerMsg, { t: T }>;
      await sleep(25);
    }
    return null;
  };
  await next("welcome", 0, 5000);
  // On a broom, straight there. (The server doesn't know where the walls are.)
  const fly = async (to: Vec3) => {
    const from = me.pos;
    const n = Math.max(1, Math.ceil((Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 15) * 20));
    for (let i = 1; i <= n; i++) {
      me.pos = [0, 1, 2].map((k) => from[k] + ((to[k] - from[k]) * i) / n) as Vec3;
      send({ t: "move", p: me.pos, ry: 0, tp: me.tp, b: true });
      await sleep(50);
    }
  };
  return { ws, me, msgs, send, next, fly };
}

// Always the same kind of answer: the first is the lion's, the last the badger's.
const all = (a: number, whisper = 5): SortAnswer[] => [...Array.from({ length: ASKED }, (_, q) => ({ q, a })), { q: WHISPERED, a: whisper }];
const [a, b] = await Promise.all([enter("test_sort_a"), enter("test_sort_b")]);
const hat = academy.sorting!.pos;

let from = a.msgs.length;
a.send({ t: "sort", answers: all(2) });
check("from the front door, the hat can't hear you", (await a.next("sorted", from, 700)) === null);
await a.fly([hat[0] + 1.6, hat[1] + 0.9, hat[2]]);

// Things the page never sends. (Whoever does is shown the door.)
for (const [what, bad] of [["nothing", undefined], ["too few answers", all(1).slice(1)], ["the same question over and over", all(1).map((x, i) => (i < ASKED ? { ...x, q: 0 } : x))], ["an answer that isn't there", all(9)], ["no last question", QUESTIONS.slice(0, ASKED + 1).map((_, q) => ({ q, a: 0 }))]] as const) check(`not an answer: ${what}`, !isSorting(bad));
check("...and these are", isSorting(all(0)) && isSorting(all(3, 0)));
const c = await enter("test_sort_c");
c.send({ t: "sort", answers: all(9) });
await sleep(500);
check("made-up answers get you thrown out", c.ws.readyState >= WebSocket.CLOSING);

from = a.msgs.length;
let there = b.msgs.length;
a.send({ t: "sort", answers: all(2) });
const told = await a.next("sorted", from);
check("the hat puts a thinker in Ravenclaw", told?.house === "ravenhand" && told.id === a.me.id, told?.house);
check("...it's saved", ((await a.next("loadoutSaved", from)) as { house?: string } | null)?.house === "ravenhand");
check("...everyone hears it", (await b.next("sorted", there))?.id === a.me.id);
check("...and sees the crest", ((await b.next("look", there))?.look as { house?: string } | undefined)?.house === "ravenhand");
from = a.msgs.length;
a.send({ t: "sort", answers: all(3) });
check("it won't be hurried", (await a.next("sorted", from, 500)) === null);
await sleep(1700);
a.send({ t: "sort", answers: all(3) });
check("you may ask again later, and be moved", (await a.next("sorted", from))?.house === "simpletonpuff");

// Begging helps.
check("a schemer who says nothing goes to Slytherin", sortInto(all(1), 0.5) === "snakerins");
check("...but not one who begs", [0, 0.5, 0.99].every((r) => sortInto(all(1, 0), r) !== "snakerins"));

a.ws.close();
b.ws.close();
console.log(failures ? `${failures} check(s) failed` : "all checks passed");
process.exit(failures ? 1 : 0);
