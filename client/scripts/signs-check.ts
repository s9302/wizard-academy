// Does every label have a place for its stone tablet? "all" lists where.
//   node client/scripts/signs-check.ts [all]

import { LEVELS } from "../../shared/src/levels/index.ts";
import { signSpot } from "../../shared/src/levels/signSpots.ts";

let bad = 0;
for (const level of Object.values(LEVELS)) {
  for (const l of level.labels ?? []) {
    // (A locked door's sign goes on its barrier.)
    const spot = signSpot(l, level.boxes.filter((b) => !b.gate || (l.onlyLocked && b.gate === l.unlock)));
    if (!spot) bad++;
    if (!spot || process.argv[2] === "all") console.log(spot ? `${spot.pos.map((v) => v.toFixed(2))} yaw ${spot.yaw.toFixed(2)} moved ${spot.pos.map((v, i) => (v - l.pos[i]).toFixed(1))}` : "FAIL no wall", `| ${l.title} (${l.subtitle ?? ""}) at ${l.pos.map((v) => v.toFixed(1))} | ${level.id}`);
  }
}
if (bad) process.exitCode = 1;
else console.log("ok: every sign has its place");
