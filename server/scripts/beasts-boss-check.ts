// On a real server: a Druid stands still in a boss fight, and only calls
// beasts. Does the boss lose health?
//
//   ADMIN_USER=... ADMIN_PASSWORD=... GAME_PIN=... node server/scripts/beasts-boss-check.ts http://localhost:3000

import WebSocket from "ws";
import { EYE_HEIGHT } from "../../shared/src/constants.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cookie = await signIn(base, process.env.GAME_PIN!, process.env.ADMIN_USER!, process.env.ADMIN_PASSWORD!);
let failures = 0;
for (const [beast, other] of [["wolf", "golem"], ["swarm", "wolf"]] as const) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
  const me = { id: 0, p: [0, 0, 0] as Vec3, tp: 0, state: "" };
  let boss: { hp: number; max: number; state: string } | null = null;
  let beasts = 0;
  const hitBy = new Set<string>();
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    if (m.t === "welcome") [me.id, me.p] = [m.id, m.spawn];
    if (m.t === "teleport") [me.tp, me.p] = [m.tp, m.p];
    if (m.t === "round") me.state = m.state;
    if (m.t === "boss") boss = m;
    if (m.t === "monsters") beasts = Math.max(beasts, m.list.filter((x) => x.owner === me.id).length);
    if (m.t === "error") hitBy.add(JSON.stringify(m));
  });
  await new Promise((r) => ws.on("open", r));
  const send = (m: object) => ws.send(JSON.stringify(m));
  send({ t: "hello", room: "trial7" });
  await sleep(500);
  send({ t: "class", cls: "druid" });
  send({ t: "abilities", cls: "druid", e: beast, r: other });
  for (let i = 0; i < 300 && me.state !== "playing"; i++) await sleep(50);
  await sleep(300);
  const now = () => boss as { hp: number; max: number; state: string } | null;
  for (let i = 0; i < 200; i++) {
    send({ t: "move", p: me.p, ry: 0, tp: me.tp });
    if (i % 20 === 0) for (const slot of [0, 1]) send({ t: "ability", slot, o: [me.p[0], me.p[1] + EYE_HEIGHT, me.p[2]], d: [0, 0, -1] });
    await sleep(100);
    if (now() && now()!.hp < now()!.max * 0.9) break;
  }
  const b = now();
  const ok = !!b && b.hp < b.max && beasts > 0;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${beast} + ${other}: the Tyrant is hurt by beasts alone  (${beasts} beasts, ${b?.hp} of ${b?.max}, ${b?.state}) ${[...hitBy].join()}`);
  ws.close();
  await sleep(1500);
}
process.exit(failures ? 1 : 0);
