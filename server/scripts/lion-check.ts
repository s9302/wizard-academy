// Gryffindor's test of courage, on a real server: whoever leaps from the plank is
// carried up into the common room without being snapped back, and everyone
// hears the lion; whoever falls is thrown back to the start, and nobody hears
// a thing; and without the fire nobody gets up there that fast.
//
// Creates test accounts, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/lion-check.ts http://localhost:3000

import WebSocket from "ws";
import { academy } from "../../shared/src/levels/academy.ts";
import { LION } from "../../shared/src/levels/academyLion.ts";
import { type From, RIDE, ride } from "../../shared/src/levels/courage.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const pin = process.env.GAME_PIN!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const c = academy.courage!;
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

async function enter(name: string) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: await signIn(base, pin, name) } });
  const msgs: ServerMsg[] = [];
  const me = { id: 0, pos: [0, 0, 0] as Vec3, tp: 0, snaps: 0 };
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    msgs.push(m);
    if (m.t === "welcome") [me.id, me.pos] = [m.id, m.spawn];
    if (m.t === "teleport") [me.tp, me.pos, me.snaps] = [m.tp, m.p, me.snaps + 1];
  });
  await new Promise((r) => ws.on("open", r));
  ws.send(JSON.stringify({ t: "hello", room: "hub" }));
  for (let i = 0; i < 100 && !me.id; i++) await sleep(50);
  const at = async (p: Vec3, how: object = {}) => {
    me.pos = p;
    ws.send(JSON.stringify({ t: "move", p, ry: 0, tp: me.tp, ...how }));
    await sleep(50);
  };
  const go = async (to: Vec3, speed: number, how: object = {}) => {
    const from = me.pos;
    const n = Math.max(1, Math.ceil((Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / speed) * 20));
    const tp = me.tp;
    for (let i = 1; i <= n && me.tp === tp; i++) await at([0, 1, 2].map((k) => from[k] + ((to[k] - from[k]) * i) / n) as Vec3, how);
  };
  // Stand there, then go over the edge into the fire, and let it have you.
  const drop = async (from: Vec3, over: [number, number], how: From) => {
    await go(from, 15, { b: true });
    await go([from[0], from[1], from[2]], 5);
    await at(from);
    const down: Vec3 = [over[0], c.fire.catches + 0.8, over[1]];
    await go(down, 9, { a: true });
    const snaps = me.snaps;
    const t0 = Date.now();
    for (let p: Vec3 | null = down; p && me.snaps === snaps; p = ride(c, how, down, 12, (Date.now() - t0) / 1000)) await at(p, { a: true });
    const end = how === "leap" ? c.land : c.start;
    await at([end[0], end[1] + 0.9, end[2]]);
    await sleep(200);
    return me.snaps - snaps;
  };
  return { ws, me, msgs, go, drop };
}

const [a, b] = await Promise.all([enter("test_lion_a"), enter("test_lion_b")]);
const heard = (who: typeof a, id: number) => who.msgs.filter((m) => m.t === "leap" && m.id === id).length;
const told = (who: typeof a) => who.msgs.filter((m) => m.t === "announce" && m.text.includes("lion")).length;

const step = c.stones[3];
const plank: Vec3 = [LION.x + 1.3, LION.far + 0.9, LION.z - 1.3];
check("falling off a step: the fire throws you back, no snapping", (await a.drop([step[0], step[1] + 0.9, step[2]], [LION.x, LION.z - 1], "fall")) === 0);
check("...and the lion keeps quiet", heard(b, a.me.id) === 0);
check("leaping from the plank: it carries you up, no snapping", (await a.drop(plank, [LION.x, LION.z], "leap")) === 0, `at y ${a.me.pos[1].toFixed(1)}`);
check("...everyone hears the lion", heard(a, a.me.id) === 1 && heard(b, a.me.id) === 1);
check("...and is told who it was", told(b) === 1);
const seen = [...b.msgs].reverse().find((m) => m.t === "moved" && m.id === a.me.id);
check("...and sees them in the common room", seen?.t === "moved" && Math.abs(seen.p[1] - LION.floor - 0.9) < 0.2);
check("hopping back in from the common room: up again", (await a.drop([c.land[0], c.land[1] + 0.9, c.land[2]], [LION.x, LION.z], "leap")) === 0);
check("...without a roar", heard(b, a.me.id) === 1);
await sleep(RIDE.leap * 250);
check("leaping a second time: another roar, but no announcement", (await a.drop(plank, [LION.x, LION.z], "leap")) === 0 && heard(b, a.me.id) === 2 && told(b) === 1);

// Nobody flies up there without the fire.
await b.go([LION.x, 2, -14], 15, { b: true });
await b.go(b.me.pos, 5);
const snaps = b.me.snaps;
await sleep(1200);
await b.go([LION.x, 20, -14], 12, { a: true });
check("without the fire, going up that fast is refused", b.me.snaps > snaps);

for (const p of [a, b]) p.ws.close();
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
