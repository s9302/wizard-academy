// Checks the maps made for flying (Level.air), without a server: everyone starts
// on an isle with open air over them, everything to pick up can be flown to,
// you can fly through every gap and ring the bots' way finds, and bots go about
// it on their brooms and shoot at each other.
//   node server/scripts/sky-check.ts [map|bots]     (each takes a while: run both at once)

import { flightRoom, outOfSky } from "../../shared/src/flight.ts";
import { boxTouchesPlayer } from "../../shared/src/levels/geometry.ts";
import { LEVELS } from "../../shared/src/levels/index.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { clearFor } from "../src/bots/flying.ts";
import { GunBot } from "../src/bots/GunBot.ts";
import { NavGrid } from "../src/bots/NavGrid.ts";
import { BotPeer } from "../src/Connection.ts";
import type { Player } from "../src/rooms/Room.ts";

const part = process.argv[2];
let failures = 0;
function check(label: string, ok: boolean, detail: unknown = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail !== "" ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

for (const level of Object.values(LEVELS).filter((l) => l.air)) {
  console.log(`${level.name}: ${level.boxes.length} boxes, ${level.spawnPoints!.length} spawns, ${level.pickupSpots!.length} pickups`);
  const grid = new NavGrid(level);
  const sky = flightRoom(level);
  const inside = (p: Vec3) => level.boxes.some((b) => boxTouchesPlayer(b, p));
  const spots = level.spawnPoints!;
  if (part !== "bots") {
  const bad = spots.filter((p) => inside(p) || Math.abs(grid.floorAt(p[0], p[2]) + 1 - p[1]) > 0.05 || clearFor([p[0], p[1] + 0.1, p[2]], [p[0], p[1] + 5, p[2]], level.boxes) < 1);
  check("every spawn stands on an isle, open above", !bad.length, bad.map((p) => p.join()).join(" | "));
  check("and is inside the sky", spots.concat(level.pickupSpots!).every((p) => outOfSky(p, sky) === 0 && p[1] > sky.bottom + 1));

  // Flood the air in 1 m steps from the first spawn.
  // (Which boxes come near each 8 m square: there's half a million steps to look at.)
  const squares = new Map<string, typeof level.boxes>();
  const square = (x: number, z: number) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  for (const b of level.boxes) {
    const [hx, hz] = b.rot ? [0, 0].fill(Math.hypot(...b.size) / 2 + 1) : [b.size[0] / 2 + 1, b.size[2] / 2 + 1];
    for (let x = Math.floor((b.pos[0] - hx) / 8); x <= Math.floor((b.pos[0] + hx) / 8); x++) {
      for (let z = Math.floor((b.pos[2] - hz) / 8); z <= Math.floor((b.pos[2] + hz) / 8); z++) squares.set(`${x},${z}`, [...(squares.get(`${x},${z}`) ?? []), b]);
    }
  }
  const inHere = (p: Vec3) => (squares.get(square(p[0], p[2])) ?? []).some((b) => boxTouchesPlayer(b, p));
  const seen = new Set<string>();
  const start = spots[0].map((c, i) => Math.round(c) + (i === 1 ? 2 : 0)) as Vec3;
  const queue: Vec3[] = [start];
  seen.add(start.join());
  while (queue.length) {
    const at = queue.pop()!;
    for (const [i, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
      const to: Vec3 = [...at];
      to[i] += s;
      const key = to.join();
      if (seen.has(key) || outOfSky(to, sky) > 0 || to[1] < sky.bottom || inHere(to)) continue;
      seen.add(key);
      queue.push(to);
    }
  }
  const near = (p: Vec3) => [-1, 0, 1].some((x) => [-1, 0, 1].some((y) => [-1, 0, 1].some((z) => seen.has([Math.round(p[0]) + x, Math.round(p[1]) + y, Math.round(p[2]) + z].join()))));
  const lost = level.pickupSpots!.filter((p) => inside([p[0], p[1] + 0.1, p[2]]) || !near(p));
  check("everything to pick up can be flown to", !lost.length, lost.map((p) => p.join()).join(" | "));
  check("so can every spawn", spots.every(near));

  }
  if (part === "map") continue;

  // Eight bots, a minute and a half.
  const bots = Array.from({ length: 8 }, (_, i) => new GunBot(new BotPeer("Bot"), grid, () => level.boxes, i));
  const people = bots.map((_, i) => ({ conn: { id: i + 1 }, p: spots[i % spots.length], ry: 0, tp: 0 }) as unknown as Player);
  let [now, up, ticks, through, out, shots, still] = [1e6, 0, 0, 0, 0, 0, 0];
  const low = people.map(() => [Infinity, -Infinity]);
  const last = people.map((p) => ({ p: p.p, at: 0 }));
  for (let t = 0; t < 90; t += 0.05) {
    now += 50;
    bots.forEach((bot, i) => {
      const me = people[i];
      const fighting = t > 30;
      const a = bot.think({ now, dt: 0.05, me, fighting, practice: !fighting, enemies: fighting ? people.filter((p) => p !== me) : [], hp: 100, maxHp: 100, hand: "main", fireballs: 0, slowed: false, circles: null, pickups: [], brooms: true, sky });
      me.p = a.p;
      me.broom = bot.broom;
      ticks++;
      if (bot.broom) up++;
      if (bot.broom && inside(me.p)) through++;
      if (outOfSky(me.p, sky) > 1 || me.p[1] < sky.bottom - 1) out++;
      if (a.attack) shots++;
      low[i] = [Math.min(low[i][0], me.p[1]), Math.max(low[i][1], me.p[1])];
      if (Math.hypot(...me.p.map((c, k) => c - last[i].p[k])) > 3) last[i] = { p: me.p, at: t };
      else if (t - last[i].at > 15) {
        still++;
        last[i].at = t;
      }
    });
  }
  check("bots spend their time in the air", up > ticks * 0.85, `${Math.round((up / ticks) * 100)}%`);
  check("never inside anything, or out of the sky", !through && !out, `${through}, ${out}`);
  const high = low.filter(([, b]) => b > sky.top - 2).length;
  check("they don't all climb to the ceiling", high <= 5, `${high} of 8 got there`);
  check("they shoot at each other", shots > 150, shots);
  check("they don't hang about", still <= 4, `${still} times 15 s on one spot`);
  console.log(`      heights: ${low.map(([a, b]) => `${a.toFixed(0)}..${b.toFixed(0)}`).join(" ")}`);
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
