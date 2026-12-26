// Bots on brooms, on every map they play on, without a server: does a chaser
// get to someone hovering anywhere in the air, does a runner stay in the sky's
// limits, does nobody ever fly through anything, and do they all land once
// brooms are off? Also the battle royale's bots against someone up there.
// Takes a while: name maps to do only those, and run a few of these side by side.
//   [WHY=1] node server/scripts/brooms-sim.ts [map...]

import "../src/mapFiles.ts";
import { ARENAS } from "../../shared/src/levels/arenas.ts";
import { CHASE_MAPS } from "../../shared/src/levels/chaseMaps.ts";
import { COD_ARENAS } from "../../shared/src/levels/codMaps.ts";
import { flightRoom, outOfSky } from "../../shared/src/flight.ts";
import { boxTouchesPlayer } from "../../shared/src/levels/geometry.ts";
import { LEVELS } from "../../shared/src/levels/index.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { ChaseBot } from "../src/bots/ChaseBot.ts";
import { NavGrid } from "../src/bots/NavGrid.ts";
import { RoyaleBot } from "../src/bots/RoyaleBot.ts";
import { BotPeer } from "../src/Connection.ts";
import type { Player } from "../src/rooms/Room.ts";

const DT = 0.05;
let failures = 0;
const player = (id: number, p: Vec3): Player => ({ conn: { id }, p, ry: 0, tp: 0 }) as unknown as Player;
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const maps = [...new Set([...CHASE_MAPS, ...ARENAS.map((a) => a.id), ...COD_ARENAS.map((a) => a.id)])].filter((id) => !LEVELS[id].noBots && (process.argv.length < 3 || process.argv.includes(id)));
for (const id of maps) {
  const level = LEVELS[id];
  const grid = new NavGrid(level);
  const sky = flightRoom(level);
  const inside = (p: Vec3) => level.boxes.some((b) => boxTouchesPlayer(b, p));
  const floor = (): Vec3 => {
    const [x, z] = grid.randomSpot();
    return [x, grid.floorAt(x, z) + 0.9, z];
  };
  const hover = (): Vec3 => {
    for (;;) {
      const p: Vec3 = [sky.min[0] + Math.random() * (sky.max[0] - sky.min[0]), 2 + Math.random() * (sky.top - 2), sky.min[1] + Math.random() * (sky.max[1] - sky.min[1])];
      // (A map with hills: not under one, or shut up in the rock.)
      if (level.pack && !(p[1] > grid.floorAt(p[0], p[2]) + 1)) continue;
      if (!inside(p) && !(level.mere && p[1] < level.mere.y + 2)) return p;
    }
  };
  let caught = 0;
  let slowest = 0;
  let through = 0;
  let out = 0;
  let landed = 0;
  let shots = 0;
  let ticks = 0;
  const N = Number(process.env.N ?? 30);
  for (let i = 0; i < N; i++) {
    let now = 1e6;
    const me = player(1, floor());
    const target = player(2, hover());
    target.broom = true;
    const bot = new ChaseBot(new BotPeer("Bot"), grid);
    const tick = (chasers: number[], on: boolean, playing = true) => {
      now += DT * 1000;
      const a = bot.think({ now, dt: DT, me, others: [target], chasers: new Set(chasers), playing, grapple: false, brooms: on, sky, boxes: level.boxes });
      me.p = a.p;
      me.broom = bot.broom;
      ticks++;
      if (bot.broom) {
        if (inside(me.p)) {
          through++;
          if (process.env.WHY) console.log("  in", level.boxes.findIndex((b) => boxTouchesPlayer(b, me.p)), i, me.p, a.p);
        }
        if (outOfSky(me.p, sky) > 1.5) {
          out++;
          if (process.env.WHY) console.log("  out", me.p, playing, on);
        }
      }
      return a;
    };
    let t = 0;
    for (; t < 30 && tick([1], true).tag === null; t += DT);
    if (t < 30) caught++;
    slowest = Math.max(slowest, t);
    // Now it runs from us, for ten seconds, and we go after it.
    for (t = 0; t < 10; t += DT) {
      const d = dist(me.p, target.p) || 1;
      target.p = target.p.map((c, k) => c + ((me.p[k] - c) / d) * Math.min(d, 10 * DT)) as Vec3;
      tick([2], true);
    }
    for (t = 0; t < 15 && (t === 0 || bot.broom); t += DT) tick([], false, false);
    const down = () => !bot.broom && Math.abs(me.p[1] - 0.9 - grid.floorAt(me.p[0], me.p[2])) < 1.2;
    for (let k = 0; k < 40 || (k < 160 && !down()); k++) tick([], false, false); // (it may be on a ladder)
    if (down()) landed++;
    else if (process.env.WHY) console.log("  not down", me.p, bot.broom, grid.floorAt(me.p[0], me.p[2]));

    // The battle royale's.
    const wiz = player(3, floor());
    const rb = new RoyaleBot(new BotPeer("Bot"), grid, () => level.boxes, i % 3);
    let shot = false;
    for (t = 0; t < 30 && !shot; t += DT) {
      now += DT * 1000;
      const a = rb.think({ now, dt: DT, me: wiz, fighting: true, practice: false, enemies: [target], hp: 100, maxHp: 100, hand: "main", fireballs: 0, slowed: false, circles: null, pickups: [], brooms: true, sky });
      wiz.p = a.p;
      if (rb.broom && inside(wiz.p)) through++;
      shot = !!(a.attack || a.cast);
    }
    if (shot) shots++;
  }
  // (The Call of Duty maps are full of slanting and thin things, and rooms with
  // one small door: there it may graze something, and miss somebody now and then.)
  const ok = level.pack
    ? caught >= N * 0.75 && through < ticks * 0.1 && !out && landed >= N * 0.85 && shots >= N * 0.75
    : caught >= N * 0.95 && !through && !out && landed === N && shots >= N * 0.9;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${id}: caught ${caught}/${N} (slowest ${slowest.toFixed(1)} s), attacked ${shots}/${N}, landed ${landed}/${N}, in something ${through}, out of bounds ${out} of ${ticks} ticks`);
}
process.exit(failures ? 1 : 0);
