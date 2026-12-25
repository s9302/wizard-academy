// The Thumping Willow's temper: it leaves you alone from afar, goes for you up
// close, aims where you're heading, never uses a branch that's still busy,
// everyone hears of the same blows, and it holds still once you've pressed its
// knot, or while you're inside it.
//
// Creates test accounts, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/willow-check.ts http://localhost:3000

import WebSocket from "ws";
import { academy } from "../../shared/src/levels/academy.ts";
import { BLOW, FARTHEST, NEAREST, turnTo, WARNING } from "../../shared/src/levels/willow.ts";
import type { ServerMsg, Vec3, WhipMsg } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const pin = process.env.GAME_PIN!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

const tree = academy.willow!;
const [cx, , cz] = tree.pos;
type Blow = WhipMsg & { got: number };

async function enter(name: string) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: await signIn(base, pin, name) } });
  const me = { id: 0, pos: [0, 0, 0] as Vec3, tp: 0, blows: [] as Blow[], doors: 0 };
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    if (m.t === "welcome") [me.id, me.pos] = [m.id, m.spawn];
    if (m.t === "teleport") [me.tp, me.pos] = [m.tp, m.p];
    if (m.t === "whip") me.blows.push({ ...m, got: Date.now() });
    if (m.t === "door" && m.until > Date.now()) me.doors = m.until;
  });
  await new Promise((r) => ws.on("open", r));
  ws.send(JSON.stringify({ t: "hello", room: "hub" }));
  for (let i = 0; i < 100 && !me.id; i++) await sleep(50);
  const send = (m: object) => ws.send(JSON.stringify(m));
  // Straight there, 20 moves a second.
  const go = async (to: Vec3, speed = 15, broom = true) => {
    const from = me.pos;
    const n = Math.max(1, Math.ceil((Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / speed) * 20));
    const tp = me.tp;
    for (let i = 1; i <= n && me.tp === tp; i++) {
      me.pos = [0, 1, 2].map((k) => from[k] + ((to[k] - from[k]) * i) / n) as Vec3;
      send({ t: "move", p: me.pos, ry: 0, tp: me.tp, ...(broom ? { b: true } : {}) });
      await sleep(50);
    }
  };
  return { ws, me, send, go };
}
const off = (b: WhipMsg, p: Vec3) => Math.hypot(b.to[0] - p[0], b.to[2] - p[2]);

const [a, b] = await Promise.all([enter("test_willow_a"), enter("test_willow_b")]);

// One stands well away, one watches from across the lawn.
await Promise.all([a.go([cx + 60, 30, cz - 20]), b.go([cx + 3, 0.9, cz + 32])]);
await b.go([cx + 3, 0.9, cz + 31.9], 4, false);
{
  const from = b.me.blows.length;
  const since = Date.now();
  while (b.me.blows.length < from + 1 && Date.now() - since < 11_500) await sleep(50);
  const first = b.me.blows.at(-1)?.got ?? 0;
  while (b.me.blows.length < from + 2 && Date.now() - since < 21_500) await sleep(50);
  const seen = b.me.blows.slice(from);
  check("with someone watching, it thumps about by itself now and then", seen.length === 2 && seen[1].got - first > 4900, `${((seen.at(-1)!.got - since) / 1000).toFixed(1)} s for two`);
  check("...near its trunk", seen.every((s) => off(s, tree.pos) >= NEAREST - 0.01 && off(s, tree.pos) <= FARTHEST + 0.01));
}

// Standing still close by: it knows exactly where you are.
await a.go([cx - 6, 9, cz + 16]);
await a.go([cx - 5, 0.9, cz + 5], 12);
{
  await sleep(500);
  const from = a.me.blows.length;
  const since = Date.now();
  await sleep(6000);
  const got = a.me.blows.slice(from);
  check("up close, it goes for you", got.length >= 3 && got.length <= 8, `${got.length} in 6 s`);
  check("...right where you stand", got.every((g) => off(g, a.me.pos) < 0.6), `off by ${Math.max(...got.map((g) => off(g, a.me.pos))).toFixed(2)} m at most`);
  check("...with a fair warning", got.every((g) => g.at - g.got > WARNING - 150 && g.at - g.got <= WARNING + 5), `${Math.min(...got.map((g) => g.at - g.got))} ms at least`);
  const busy = (WARNING + (BLOW.rest + BLOW.back) * 1000) * 0.98;
  check("...never with a branch that's still busy", a.me.blows.every((x, i) => a.me.blows.slice(0, i).every((y) => y.limb !== x.limb || x.at - y.at >= busy)));
  check("...always with one that can reach", got.every((g) => turnTo(tree, g.limb, g.to) <= 1.5));
  check("everyone hears of the same blows", b.me.blows.filter((x) => x.got >= since).length >= got.length && got.every((g) => b.me.blows.some((x) => x.at === g.at && x.limb === g.limb)));
}

// Walking round it: it aims ahead.
{
  const from = a.me.blows.length;
  const spots: { t: number; p: Vec3; v: Vec3 }[] = [];
  const r = 7;
  let w = Math.atan2(a.me.pos[0] - cx, a.me.pos[2] - cz);
  for (let i = 0; i < 130; i++) {
    w += (4.5 / r) * 0.05;
    const p: Vec3 = [cx + Math.sin(w) * r, 0.9, cz + Math.cos(w) * r];
    a.me.pos = p;
    a.send({ t: "move", p, ry: 0, tp: a.me.tp });
    spots.push({ t: Date.now(), p, v: [Math.cos(w) * 4.5, 0, -Math.sin(w) * 4.5] });
    await sleep(50);
  }
  const ahead = a.me.blows.slice(from).map((g) => {
    const s = spots.reduce((x, y) => (Math.abs(y.t - g.got) < Math.abs(x.t - g.got) ? y : x));
    return ((g.to[0] - s.p[0]) * s.v[0] + (g.to[2] - s.p[2]) * s.v[2]) / 4.5;
  }).slice(1);
  check("walking, it aims ahead of you", ahead.length >= 2 && ahead.every((m) => m > 1 && m < 7.5), ahead.map((m) => m.toFixed(1)).join(", ") + " m");
}

// On a broom, it swats at you up there; over its crown you're out of reach.
await a.go([cx + 5, 7, cz + 5], 10);
{
  await sleep(500);
  const from = a.me.blows.length;
  await sleep(3200);
  const got = a.me.blows.slice(from);
  check("on a broom, it swats at you in the air", got.length >= 1 && got.every((g) => Math.abs(g.to[1] - 7) < 0.6), got.map((g) => g.to[1]).join(", "));
}
await a.go([cx + 5, 20, cz + 5], 10);
{
  await sleep(300);
  const from = a.me.blows.length;
  await sleep(2600);
  check("high over its crown, you're safe", a.me.blows.length - from <= 1);
}

// The knot.
const door = academy.doors!.find((d) => d.id === tree.door)!;
await a.go([door.front[0], 6, door.front[2] + 1], 14);
await a.go([door.front[0], 0.9, door.front[2]], 12);
await sleep(100);
a.send({ t: "useDoor", id: tree.door });
await sleep(300);
{
  check("its knot opens it", a.me.doors > Date.now());
  const from = a.me.blows.length;
  const left = a.me.doors - Date.now();
  await sleep(left - 300);
  check("...and it holds still for as long", a.me.blows.length === from, `${(left / 1000).toFixed(1)} s`);
  await sleep(2600);
  check("...then it's awake again", a.me.blows.length > from);
}

// Inside it, and in the tunnel below.
await a.go([cx, 0.9, cz + 0.3], 5, false);
await b.go([cx, 0.9 + 0.1, cz + 60]);
{
  await sleep(300);
  const from = a.me.blows.length;
  await sleep(3000);
  const close = a.me.blows.slice(from).filter((g) => off(g, a.me.pos) < 4.2);
  check("inside it, it doesn't know you're there", a.me.blows.length - from <= 1, `${a.me.blows.length - from} blows, ${close.length} close`);
}

check("nobody got thrown out for how they moved", [a, b].every((p) => p.ws.readyState === WebSocket.OPEN));

for (const p of [a, b]) p.ws.close();
console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
