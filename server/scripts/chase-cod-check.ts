// Plays a bots' round of tag or infection on each Call of Duty map, against a
// running server, with someone standing still: the map picked is the one you
// get, everyone starts near each other, bots move, tag, and stay out of walls.
//   ROUND_TIME_SCALE=0.25 GAME_PIN=... SESSION_SECRET=... node server/src/index.ts
//   GAME_PIN=... node server/scripts/chase-cod-check.ts http://localhost:3000 tag|infection [map...]

import "../src/mapFiles.ts";
import WebSocket from "ws";
import { COD_ARENAS } from "../../shared/src/levels/codMaps.ts";
import { segmentHitsBox } from "../../shared/src/levels/geometry.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const room = process.argv[3] ?? "tag";
const maps = COD_ARENAS.filter((a) => process.argv.length < 5 || process.argv.includes(a.id));
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${room}: ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  for (let t = 0; t < ms && !cond(); t += 50) await sleep(50);
  return cond();
}
const cookie = await signIn(base, process.env.GAME_PIN!, `cod_${room}`);
const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
const send = (m: object) => ws.send(JSON.stringify(m));
let [level, state, next, tags, pickups] = ["", "", "", 0, 0];
let offered: string[] = [];
let mine: Vec3 = [0, 0, 0];
const tracks = new Map<number, Vec3[]>();
ws.on("message", (d) => {
  const m = JSON.parse(d.toString()) as ServerMsg;
  if (m.t === "arena") level = m.levelId;
  else if (m.t === "round") {
    state = m.state;
    if (state === "countdown") {
      tracks.clear();
      tags = 0;
    }
  } else if (m.t === "chaseMaps") [offered, next] = [m.maps, m.next];
  else if (m.t === "tagged") tags++;
  else if (m.t === "pickups") pickups = Math.max(pickups, m.items.length);
  else if (m.t === "teleport") mine = m.p;
  else if (m.t === "moved") tracks.set(m.id, [...(tracks.get(m.id) ?? []), m.p]);
});
await new Promise((r) => ws.on("open", r));
send({ t: "hello", room });
await waitFor(() => offered.length > 0, 5000);
check("all nine are offered, with the old ones", COD_ARENAS.every((a) => offered.includes(a.id)) && offered.includes("clocktower"), offered.join(", "));
send({ t: "chaseMap", map: maps[0].id });
await waitFor(() => next === maps[0].id, 2000);
for (let i = 0; i < 6; i++) {
  send({ t: "bots", action: "add" });
  await sleep(100);
}
for (const [i, map] of maps.entries()) {
  pickups = 0;
  const there = await waitFor(() => level === map.id && state === "playing", 90_000);
  if (!there) {
    check(`${map.id} is played`, false, `on ${level}, ${state}`);
    break;
  }
  await sleep(300);
  const starts = [...tracks.values()].map((t) => t[0]);
  const apart = Math.max(...starts.map((p) => Math.hypot(p[0] - mine[0], p[2] - mine[2])));
  send({ t: "chaseMap", map: (maps[i + 1] ?? { id: "clocktower" }).id });
  await waitFor(() => state !== "playing", 60_000);
  let [moved, inside, samples] = [0, 0, 0];
  for (const track of tracks.values()) {
    const xs = track.map((p) => p[0]);
    const zs = track.map((p) => p[2]);
    if (Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) > 5) moved++;
    for (const p of track) {
      samples++;
      if (map.boxes.some((b) => segmentHitsBox([p[0], p[1] + 0.2, p[2]], [p[0], p[1] + 0.6, p[2]], b, 0) !== null)) inside++;
    }
  }
  check(`${map.id}`, moved >= 5 && tags > 0 && inside < samples * 0.02 && pickups >= 8, `${moved} of ${tracks.size} moved, ${tags} tags, furthest ${apart.toFixed(0)} m off, ${pickups} powerups, in something ${inside} of ${samples}`);
}
check("and back to an old map", await waitFor(() => level === "clocktower", 30_000), level);
ws.close();
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
