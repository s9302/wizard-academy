// Do the sweethearts (shared/src/romance.ts) add up? They're grown-ups who
// neither learn nor teach here, what they've lost lies where you can get at it,
// and each is awake and where they said they'd be for a good while after supper.
//
//   node client/scripts/romance-check.ts

import RAPIER from "@dimforge/rapier3d-compat";
import { UNIFORMS } from "../../shared/src/appearance.ts";
import { HALL_STUDENTS } from "../../shared/src/hallStudents.ts";
import { academy } from "../../shared/src/levels/academy.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import { SWEETHEARTS } from "../../shared/src/romance.ts";
import { castleSpots, TIMETABLES } from "../src/npcs/castleLife.ts";
import { castleWorld } from "./npcWorld.ts";

const world = castleWorld();
const spots = castleSpots(academy);
let failures = 0;
const check = (ok: unknown, what: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};
const pupils = new Set(HALL_STUDENTS.map((s) => s.id));
for (const s of SWEETHEARTS) {
  const npc = NPCS[s.id];
  const day = TIMETABLES[s.id];
  check(npc?.name.includes(s.name) && day, `${s.id} lives here`);
  check(s.age >= 25, `${s.id} is a grown-up (${s.age})`);
  check(!pupils.has(s.id) && !UNIFORMS.includes(npc.look.outfit) && !npc.look.house && day.every((d) => !spots[d.spot].home && !/^hall\./.test(d.spot)), `${s.id} isn't a student: no uniform, no house, no seat at their tables`);
  check(day.every((d) => d.doing !== "teach" && !/^(high|quarters)\./.test(d.spot)), `${s.id} isn't a teacher`);
  check(!npc.ghost && day.every((d) => spots[d.spot]), `${s.id}: every spot exists`);
  const i = day.findIndex((d) => d.spot === s.date.spot);
  const long = i < 0 ? 0 : (day[(i + 1) % day.length].hour - day[i].hour + 24) % 24;
  check(day[i]?.doing === "rest" && long >= 4, `${s.id}: ${long.toFixed(1)} hours at ${s.date.spot}`);
  // Nobody else has the same seat at the same time.
  const others = Object.entries(TIMETABLES).filter(([id]) => id !== s.id);
  const during = (d: { hour: number }[], k: number, h: number) => (h - d[k].hour + 24) % 24 < (d[(k + 1) % d.length].hour - d[k].hour + 24) % 24;
  const clash = day.flatMap((d, k) => others.flatMap(([id, t]) => t.filter((o, j) => o.spot === d.spot && (during(day, k, o.hour) || during(t, j, d.hour))).map(() => `${id} at ${d.spot}`)));
  check(clash.length === 0, `${s.id} has a place to themselves${clash.length ? ": " + clash.join(", ") : ""}`);
  const [x, y, z] = s.gift.at;
  const down = world.castRay(new RAPIER.Ray({ x, y: y + 1.5, z }, { x: 0, y: -1, z: 0 }), 5, true);
  const floor = down ? y + 1.5 - down.timeOfImpact : -Infinity;
  const room = !world.intersectionWithShape({ x, y: floor + 1, z }, { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(0.5, 0.35));
  check(Math.abs(floor - y) < 0.1 && room, `${s.id}: ${s.gift.one} at ${s.gift.at}, floor ${floor.toFixed(2)}${room ? "" : ", no room to stand"}`);
}
console.log(failures ? `${failures} failed` : "all good");
process.exit(failures ? 1 : 0);
