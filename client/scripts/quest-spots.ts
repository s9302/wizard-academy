// Can every errand be done? Each thing lies on a floor with room to stand, near
// a place the castle's people walk (or in the forest, on the isle, on the roof),
// and everybody who asks, waits or answers exists.
//
//   node client/scripts/quest-spots.ts

import RAPIER from "@dimforge/rapier3d-compat";
import { WILDS } from "../../shared/src/levels/forestLife.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import { QUESTS } from "../../shared/src/quests.ts";
import { TOPICS } from "../../shared/src/talk.ts";
import { UNLOCKS } from "../../shared/src/unlocks.ts";
import { TIMETABLES } from "../src/npcs/castleLife.ts";
import { castleWorld } from "./npcWorld.ts";

const world = castleWorld();
let failures = 0;
const check = (ok: unknown, what: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};
for (const q of QUESTS) {
  check(TIMETABLES[q.from], `${q.id}: ${q.from} lives here`);
  check(TIMETABLES[q.to] ? NPCS[q.to].name.includes(q.toName.split(" ").at(-1)!) : WILDS.find((w) => w.id === q.to)?.name === q.toName, `${q.id}: ${q.toName} is waiting`);
  check(UNLOCKS.some((u) => "quest" in u.requires && u.requires.quest === q.id), `${q.id}: there's something to wear for it`);
  for (const [x, y, z] of q.spots) {
    const down = world.castRay(new RAPIER.Ray({ x, y: y + 1.5, z }, { x: 0, y: -1, z: 0 }), 5, true);
    const floor = down ? y + 1.5 - down.timeOfImpact : -Infinity;
    const room = !world.intersectionWithShape({ x, y: floor + 1, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(0.5, 0.35));
    check(Math.abs(floor - y) < 0.1 && room, `${q.id}: at ${[x, y, z]}, floor ${floor.toFixed(2)}${room ? "" : ", no room to stand"}`);
  }
}
for (const id of Object.keys(TOPICS)) check(TIMETABLES[id], `you can ask ${id} things`);
console.log(failures ? `${failures} failed` : "all good");
process.exit(failures ? 1 : 0);
