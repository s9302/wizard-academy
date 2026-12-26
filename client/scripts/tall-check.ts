// How much room there is over Hagrid's head, everywhere his day takes him:
//   node client/scripts/tall-check.ts [who]
// Fails where they'd have their head in a doorway's arch or a ceiling.

import RAPIER from "@dimforge/rapier3d-compat";
import { academy } from "../../shared/src/levels/academy.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import { CASTLE_WAYS } from "../src/npcs/castleWays.ts";
import { HOUR, makeRoutines, whereIs } from "../src/npcs/routines.ts";
import { castleWorld } from "./npcWorld.ts";

const who = process.argv[2] ?? "hagrid";
const tall = 1.86 * (NPCS[who].size ?? 1);
const world = castleWorld();
const routine = makeRoutines(academy, CASTLE_WAYS).get(who)!;
const low = new Map<string, number>();
for (let ms = 0; ms < 24 * HOUR; ms += 100) {
  const is = whereIs(routine, ms);
  if (is.sit || is.lie) continue;
  const hit = world.castRay(new RAPIER.Ray({ x: is.at[0], y: is.at[1] + 1, z: is.at[2] }, { x: 0, y: 1, z: 0 }), 12, true);
  const room = hit ? hit.timeOfImpact + 1 : Infinity;
  if (room > tall + 1) continue;
  const key = `${is.at[0].toFixed(0)}, ${is.at[1].toFixed(0)}, ${is.at[2].toFixed(0)}`;
  low.set(key, Math.min(low.get(key) ?? Infinity, room));
}
let bad = 0;
for (const [at, room] of low) {
  if (room < tall) bad++;
  console.log(`${room < tall ? "FAIL" : "  ok"} ${room.toFixed(2)} m at ${at}`);
}
console.log(`${who} is ${tall.toFixed(2)} m tall; ${bad ? `too low in ${bad} places` : "fits everywhere"}`);
process.exit(bad ? 1 : 0);
