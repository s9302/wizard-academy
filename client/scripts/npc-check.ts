// Checks the castle's people: that everyone has a name and a day that fits in
// 24 hours, that nobody shares a chair, and that every way they walk can be
// walked, with the game's real physics.
//
//   node client/scripts/npc-check.ts [part/parts]     (2/4: only the second quarter of the ways)

import { academy } from "../../shared/src/levels/academy.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import type { Input } from "../src/Input.ts";
import { castleSpots, TIMETABLES } from "../src/npcs/castleLife.ts";
import { CASTLE_WAYS } from "../src/npcs/castleWays.ts";
import { endOf, HOUR, makeRoutines, type Where, whereIs } from "../src/npcs/routines.ts";
import { PlayerController } from "../src/PlayerController.ts";
import { castleWorld } from "./npcWorld.ts";

const [part, parts] = (process.argv[2] ?? "1/1").split("/").map(Number);
let failures = 0;
const fail = (what: string) => {
  failures++;
  console.log(`FAIL ${what}`);
};

const spots = castleSpots(academy);
const routines = makeRoutines(academy, CASTLE_WAYS);
if (part === 1) {
  // ---- Everybody's day ----
  for (const [id, r] of routines) {
    if (!NPCS[id]) fail(`${id} has no name`);
    for (const [i, t] of r.trips.entries()) {
      const next = r.trips[(i + 1) % r.trips.length];
      const has = (((next.start - t.start) / HOUR + 24) % 24) || 24;
      if (t.takes / HOUR > has - 0.3) fail(`${id}: ${(t.takes / HOUR).toFixed(2)} h to get to ${t.stop.spot}, and only ${has.toFixed(2)} h until the next thing`);
    }
  }
  // Follow them all for a day, five times a second.
  const last = new Map<string, Where>();
  const shared = new Set<string>();
  let hops = 0;
  let fastest = 0;
  for (let ms = 0; ms <= 24 * HOUR; ms += 200) {
    const taken = new Map<string, string>();
    for (const [id, r] of routines) {
      const is = whereIs(r, ms);
      if (is.at.some((v) => !Number.isFinite(v)) || !Number.isFinite(is.yaw)) fail(`${id} is nowhere at ${(ms / HOUR).toFixed(2)}`);
      const was = last.get(id);
      last.set(id, is);
      if (!is.going && is.doing !== "walk") {
        const other = taken.get(is.spot);
        if (other && !r.ghost && !shared.has(is.spot)) {
          shared.add(is.spot);
          fail(`${id} and ${other} are both at ${is.spot} at ${(ms / HOUR).toFixed(2)}`);
        }
        taken.set(is.spot, id);
      }
      if (!was) continue;
      const moved = Math.hypot(is.at[0] - was.at[0], is.at[2] - was.at[2]);
      const door = Math.hypot(moved, is.at[1] - was.at[1]) > 8 && !is.flying && !was.flying; // in at a house's door
      if (door) hops++;
      else {
        fastest = Math.max(fastest, is.flying || was.flying ? 0 : moved / 0.2);
        if (moved / 0.2 > (is.flying || was.flying ? 12 : 3.4)) fail(`${id} goes ${(moved / 0.2).toFixed(1)} m/s at ${(ms / HOUR).toFixed(2)} (to ${is.spot})`);
        if (!r.ghost && !is.flying && !was.flying && Math.abs(is.at[1] - was.at[1]) > 0.6) fail(`${id} jumps ${(is.at[1] - was.at[1]).toFixed(1)} m up at ${(ms / HOUR).toFixed(2)}`);
      }
    }
  }
  console.log(`${routines.size} people, ${Object.keys(spots).length} spots, ${hops} times through a house's door, at most ${fastest.toFixed(1)} m/s on foot`);
}

// ---- Every way, on foot ----
const world = castleWorld();
const player = new PlayerController(world, academy.killY);
const input = { yaw: 0, pitch: 0, forward: 1, strafe: 0, running: true, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeManeuver: () => false };
const DT = 1 / 60;
let walked = 0;
for (const [n, [key, flat]] of Object.entries(CASTLE_WAYS).entries()) {
  if (n % parts !== part - 1) continue;
  const [a, b] = key.split("|");
  const points: number[][] = [];
  for (let i = 0; i < flat.length; i += 3) points.push(flat.slice(i, i + 3).map((v) => v / 100));
  for (const [id, p] of [[a, points[0]], [b, points[points.length - 1]]] as const) {
    const e = endOf(spots, id);
    if (Math.hypot(e[0] - p[0], e[2] - p[2]) > 2 || Math.abs(e[1] - p[1]) > 0.5) fail(`${key} doesn't end at ${id} any more: run npc-ways.ts`);
  }
  // (Once in fifty times a player's foot catches on a stair's first step, so a
  // way is only blocked if it is from 2 cm to the side as well.)
  let stuck = "";
  for (const aside of [0, 0.02]) {
    stuck = "";
    player.teleport(points[0][0] + aside, points[0][1] + 0.95, points[0][2]);
    for (const [x, y, z] of points.slice(1)) {
      let slow = 0;
      let last = Infinity;
      for (let t = 0; t < 40; t += DT) {
        const p = player.position;
        const away = Math.hypot(x - p.x, z - p.z);
        if (away < 0.16) break;
        input.yaw = Math.atan2(-(x - p.x), -(z - p.z));
        const step = Math.abs(p.y - 0.9 - y) > 0.12; // (you need some speed to get up one)
        input.running = away > 1.2 || step;
        input.forward = away > 0.5 || step ? 1 : 0.5;
        player.step(DT, input as unknown as Input);
        slow = away > last - 0.004 ? slow + DT : 0;
        last = away;
        if (slow > 0.8) break;
      }
      const p = player.position;
      if (Math.hypot(x - p.x, z - p.z) > 0.45 || Math.abs(p.y - 0.9 - y) > 0.65) {
        stuck = `stuck at ${p.x.toFixed(1)}, ${(p.y - 0.9).toFixed(1)}, ${p.z.toFixed(1)} on the way to ${x}, ${y}, ${z}`;
        break;
      }
    }
    if (!stuck) break;
  }
  if (stuck) fail(`${key}: ${stuck}`);
  walked++;
}
console.log(`${walked} ways walked; ${failures ? `${failures} failed` : "all passed"}`);
process.exit(failures ? 1 : 0);
