// Brooms in tag, infection and the battle royale, against a running server:
// only when someone has turned them on, no higher than the sky, thrown off
// by a grapple, bots that fly, and back down once they're off.
//   ROUND_TIME_SCALE=0.25 ROUND_READY=off ... node server/src/index.ts
//   GAME_PIN=... node server/scripts/brooms-check.ts http://localhost:3000 [tag|infection|royale|horde]

import WebSocket from "ws";
import { flightRoom, outOfSky } from "../../shared/src/flight.ts";
import { boxTouchesPlayer } from "../../shared/src/levels/geometry.ts";
import { LEVELS } from "../../shared/src/levels/index.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const room = process.argv[3] ?? "tag";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${room}: ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  for (let t = 0; t < ms && !cond(); t += 50) await sleep(50);
  return cond();
}

class Client {
  ws: WebSocket;
  id = 0;
  p: Vec3 = [0, 0, 0];
  tp = 0;
  back = 0; // times the server moved us
  state = "";
  level = "";
  brooms = false;
  results = 0;
  knocks = 0;
  moved = new Map<number, { p: Vec3; b?: boolean }>();
  bots = new Set<number>();
  flew = new Set<number>();
  through = 0;
  closed = false;
  constructor(cookie: string) {
    this.ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
    this.ws.on("open", () => this.send({ t: "hello", room }));
    this.ws.on("close", () => (this.closed = true));
    this.ws.on("message", (d) => {
      const m = JSON.parse(d.toString()) as ServerMsg;
      if (m.t === "welcome") [this.id, this.p] = [m.id, m.spawn];
      else if (m.t === "teleport") {
        [this.p, this.tp] = [m.p, m.tp];
        this.back++;
      } else if (m.t === "round") this.state = m.state;
      else if (m.t === "arena") this.level = m.levelId;
      else if (m.t === "brooms") this.brooms = m.on;
      else if (m.t === "knock") this.knocks++;
      else if (m.t === "roundResult") this.results++;
      else if (m.t === "join" && m.player.name.startsWith("Bot ")) this.bots.add(m.player.id);
      else if (m.t === "moved") {
        this.moved.set(m.id, m);
        if (m.b && this.bots.has(m.id)) {
          this.flew.add(m.id);
          if (LEVELS[this.level].boxes.some((b) => boxTouchesPlayer(b, m.p))) this.through++;
        }
      }
    });
  }
  send(m: object): void {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  // Fly by v (m/s) for that long; says how often the server put us back.
  async fly(v: Vec3, ms: number, broom = true): Promise<number> {
    const before = this.back;
    for (let t = 0; t < ms; t += 50) {
      this.p = [this.p[0] + v[0] * 0.05, this.p[1] + v[1] * 0.05, this.p[2] + v[2] * 0.05];
      this.send({ t: "move", p: this.p, ry: 0, tp: this.tp, ...(broom ? { b: true } : {}) });
      await sleep(50);
    }
    await sleep(100);
    return this.back - before;
  }
}

const cookies = await Promise.all(["a", "b"].map((n) => signIn(base, process.env.GAME_PIN!, `tb_${room}_${n}`)));
const [ann, ben] = cookies.map((c) => new Client(c));
await waitFor(() => ann.id > 0 && ben.id > 0, 5000);
await waitFor(() => ann.state === "playing", 15_000);
await sleep(300);
const sky = () => flightRoom(LEVELS[ann.level]);

check("no brooms until somebody turns them on", !ann.brooms && (await ann.fly([0, 12, 0], 400)) > 0);
ben.send({ t: "brooms", on: true });
if (room === "horde") {
  await sleep(500);
  check("they can't be turned on here", !ann.brooms);
  process.exit(failures ? 1 : 0);
}
check("everyone hears they're on", await waitFor(() => ann.brooms && ben.brooms, 1500));
await sleep(500);
check("up you go", (await ann.fly([0, 7, 0], 1000)) === 0, `at ${ann.p[1].toFixed(1)} m`);
check("others see the broom", ben.moved.get(ann.id)?.b === true);
const x = ann.p[0] > 0 ? -1 : 1;
check("at full speed", (await ann.fly([17 * x, 0, 0], 1000)) === 0);
check("not faster than a broom goes", (await ann.fly([60 * x * -1, 0, 0], 700)) > 0);
await ann.fly([0, 9, 0], ((sky().top - ann.p[1]) / 9) * 1000);
check("not out of the sky's top", (await ann.fly([0, 9, 0], 800)) > 0 && outOfSky(ann.p, sky()) < 1.6, `${ann.p[1].toFixed(1)} m, top ${sky().top}`);

if (room !== "royale") {
  ben.send({ t: "chaseSetting", grapple: true });
  await sleep(200);
  // From below, straight up at her.
  await ben.fly([0, 0, 0], 100);
  const above: Vec3 = [ben.p[0], ben.p[1] + 9, ben.p[2]];
  const d: Vec3 = [above[0] - ann.p[0], above[1] - ann.p[1], above[2] - ann.p[2]];
  const far = Math.hypot(...d);
  await ann.fly([(d[0] / far) * 14 + 3.5, (d[1] / far) * 14, (d[2] / far) * 14], (far / 14) * 1000);
  const a: Vec3 = [ann.p[0] - ben.p[0], ann.p[1] - ben.p[1] - 0.6, ann.p[2] - ben.p[2]];
  const l = Math.hypot(...a);
  ben.send({ t: "grapple", d: a.map((c) => c / l) });
  await waitFor(() => ann.knocks > 0, 1000);
  check("the grapple pulls a flier down", ann.knocks > 0 || Math.hypot(a[0], a[2]) < 2.2);
  if (ann.knocks) check("and she may go where it throws her", (await ann.fly([(-a[0] / l) * 12, -4, (-a[2] / l) * 12], 250, false)) === 0);
}

for (let i = 0; i < 4; i++) {
  ben.send({ t: "bots", action: "add" });
  await sleep(150);
}
// Ann hovers; the bots come up for her.
const hover = async (ms: number) => {
  for (let t = 0; t < ms && ann.flew.size < 4; t += 250) await ann.fly([0, ann.p[1] < 9 ? 5 : 0, 0], 250);
};
await hover(25_000);
check("bots fly", ann.flew.size >= (room === "royale" ? 2 : 1), `${ann.flew.size} of ${ann.bots.size}`);
await waitFor(() => ann.results > 0, 5000);
check("and through nothing", ann.through === 0, `${ann.through}`);

const third = new Client(cookies[1]); // (Ben again, from another window)
check("someone who joins later hears they're on", await waitFor(() => third.brooms, 3000));
ann.send({ t: "brooms", on: false });
check("everyone hears they're off", await waitFor(() => !ann.brooms, 1500));
await sleep(1200);
check("and nobody can fly", (await ann.fly([0, 12, 0], 400)) > 0);
check("the bots come down", await waitFor(() => [...ann.bots].every((id) => !ann.moved.get(id)?.b), 12_000));
check("nobody was kicked", !ann.closed);
process.exit(failures ? 1 : 0);
