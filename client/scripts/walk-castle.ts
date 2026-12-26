// Walks through the castle with the game's real physics (Rapier, no
// rendering): every hall, stair, tower and passage has to be reachable on
// foot, and the moving stairs have to carry whoever stands on them.
//
//   node client/scripts/walk-castle.ts [only the walks whose name has this in it]

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { academy } from "../../shared/src/levels/academy.ts";
import { CIDER, CORRIDOR, KITCHEN, LIBRARY_DOOR, WILLOW } from "../../shared/src/levels/academyCellars.ts";
import { HALL_FLOOR } from "../../shared/src/levels/academyBadger.ts";
import { ANTE, BATHS, BRIDGE, CELLAR, HALL, L1, L2, L3, LIBRARY, LIBRARY_STAIR, PIPES, QUARTERS, RANGE, RAVEN, SCHOOL, SCHOOL_STAIR, SEER, SINKS, STAIRS } from "../../shared/src/levels/academyPlan.ts";
import { CLOISTER as CL, CLOISTER_STAIR, COVERED, HEAD } from "../../shared/src/levels/academyPlan.ts";
import { DOORS as CD } from "../../shared/src/levels/academyCloister.ts";
import { wingSpot } from "../../shared/src/levels/academyDorms.ts";
import { RAVEN_DORMS } from "../../shared/src/levels/academyRaven.ts";
import { COMMON, DEEP, DOOR_Z, DORMS, VIGIL_RING } from "../../shared/src/levels/academySnake.ts";
import { FLIGHT, stairMoving, stairYaw } from "../../shared/src/levels/movingStairs.ts";
import { atDoor, onPad } from "../../shared/src/levels/types.ts";
import { FLIGHT as SHACK_FLIGHT, HILL, SHACK, UNDERCROFT } from "../../shared/src/levels/academyShack.ts";
import { ROOM } from "../../shared/src/levels/vigil.ts";
import type { Input } from "../src/Input.ts";
import { Doors } from "../src/levels/Doors.ts";
import { MovingStairs } from "../src/levels/MovingStairs.ts";
import { PlayerController } from "../src/PlayerController.ts";
import { addBed } from "../src/levels/landforms.ts";

await RAPIER.init();
const only = process.argv[2] ?? "";
const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
for (const box of academy.boxes) {
  if (box.gate) continue;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  world.createCollider(RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2).setTranslation(...box.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
}
const stairs = academy.movingStairs!;
let clock = 0; // the server's, ms
const moving = new MovingStairs(world, stairs, clock);
const doors = new Doors(world, academy.doors!);
addBed(world, academy);
world.step();
const player = new PlayerController(world, academy.killY);
player.ladders = academy.ladders ?? [];
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: true, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeManeuver: () => false };
const DT = 1 / 60;
const FEET = 0.9;
let failures = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) failures++;
  if (!ok || process.env.ALL) console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};
function tick(): void {
  clock += DT * 1000;
  moving.step(clock, player);
  player.step(DT, input as unknown as Input);
  input.yaw += moving.frame(1);
  doors.update(DT, clock, player.position.toArray());
}
const feet = () => player.position.y - FEET;
// Puts you somewhere, with every door shut again.
function start(at: [number, number, number]): void {
  player.teleport(at[0], at[1] + FEET + 0.05, at[2]);
  input.forward = 0;
  const wait = academy.doors!.some((d) => doors.isOpen(d.id)) ? 110 : 20;
  for (const d of academy.doors!) doors.set(d.id, 0);
  for (let i = 0; i < wait; i++) tick();
}

// Somewhere to walk to (y: the floor you should be on there), or a door to
// open from where you stand.
type Spot = [x: number, z: number, y?: number] | string;
// Walks from spot to spot. Returns where it got stuck, or null.
function walk(route: Spot[], seconds = 25): string | null {
  for (const spot of route) {
    if (typeof spot === "string") {
      if (doors.isOpen(spot)) continue;
      const at = doors.near(player.position.toArray());
      const still = academy.doors!.find((d) => d.id === spot && d.how === "still");
      if (still && atDoor(player.position.toArray(), still, ROOM) === "front") {
        doors.set(spot, clock + still.seconds * 1000); // (say you've stood there for a while)
        for (let t = 0; t < 1.5; t += DT) tick();
        continue;
      }
      if (at?.door.id !== spot) return `not at the door "${spot}" (${at?.door.id ?? "no door in reach"})`;
      doors.set(spot, clock + at.door.seconds * 1000);
      for (let t = 0; t < 1.5; t += DT) tick();
      continue;
    }
    const [x, z, y] = spot;
    let stuck = 0;
    let last = Infinity;
    for (let t = 0; t < seconds; t += DT) {
      const p = player.position;
      const away = Math.hypot(x - p.x, z - p.z);
      if (away < 0.35) break;
      input.yaw = Math.atan2(-(x - p.x), -(z - p.z));
      input.forward = 1;
      tick();
      stuck = away > last - 0.005 ? stuck + DT : 0;
      last = away;
      if (stuck > 1) break;
    }
    input.forward = 0;
    const p = player.position;
    const where = `(${p.x.toFixed(1)}, ${feet().toFixed(2)}, ${p.z.toFixed(1)})`;
    if (Math.hypot(x - p.x, z - p.z) > 0.5) return `stuck at ${where} on the way to (${x}, ${z})`;
    if (y !== undefined && Math.abs(feet() - y) > 0.25) return `at ${where}, but the floor should be at ${y}`;
  }
  return null;
}
function go(name: string, from: [number, number, number], route: Spot[]): void {
  if (!name.includes(only)) return;
  start(from);
  const wrong = Math.abs(feet() - from[1]) > 0.3 ? `starts off at y ${feet().toFixed(2)}, not ${from[1]}` : walk(route);
  check(!wrong, `${name}${wrong ? `: ${wrong}` : ""}`);
  // And back again. (A door may have shut behind you.)
  if (!wrong) {
    const back = walk([...route.slice(0, -1).reverse(), [from[0], from[2], from[1]]]);
    check(!back, `${name}, back${back ? `: ${back}` : ""}`);
  }
}

// ---- The Great Hall ----
const hz = HALL.z;
go("into the Hourglass Hall", [0, 0, -39], [[-26, -43.5], [-34, ANTE.door, 0.04]]);
go("on into the Great Hall, up to the high table", [-34, 0, -47], [[-38, hz], [-46, hz, 0.04], [HALL.dais + 3, hz, 0.04], [-84, hz, HALL.daisHigh]]);
go("up onto the bridge and the gallery", [-37, 0, -65], [[-31.7, -65.2], [-31.7, -53.5, L1], [-40, -52.8, L1], [-45, -52.8, L1], [-45, -42, L1]]);
go("from the Portrait Gallery onto the bridge", [-25, L1, -52.8], [[-33, -52.8, L1], [-45, -52.8, L1]]);
go("out onto the terrace", [-45, 0, -48], [[-45.1, -38, 0]]);

// ---- The cellars ----
go("down to the cellars", [-31.6, 0, -54], [[-31.6, -65.5, -6.6], [-43.9, -66, -6.6], [-44, -51.5, -6.6], "pear", [-52, -51.5, -6.6]]);
go("into the cider cellar and along the tunnel", [-43.4, -6.6, -52], [[-38, -52, -6.6], [-37.6, -44.5, -6.6], "barrel", [-37.6, -41.7, -6.6], [-37.6, -19, -6.6], [-70, -19, -6.6], [-70, 4.5, -6.6]]);

// ---- Secret passages: shut unless you know how ----
const F = CELLAR;
const shut = (name: string, from: [number, number, number], to: [number, number]) => {
  if (!name.includes(only)) return;
  start(from);
  const got = walk([to], 4);
  check(got !== null, `${name} is shut until you open it`);
};
const lz = LIBRARY_DOOR.z;
{
  // The library's hall, its gallery and its vault.
  const [tx, tz, m, G] = [LIBRARY_STAIR.x, LIBRARY_STAIR.z, 2.2, LIBRARY.gallery];
  const corner = (i: number): Spot => [[tx - m, tz + m], [tx - m, tz - m], [tx + m, tz - m], [tx + m, tz + m]][((i % 4) + 4) % 4] as Spot;
  const door: Spot = [-10, tz + m];
  go("from the library into its hall", [-18.4, L1, -60], [[-18, -72], [-18.4, -77.6, L1], [-10, -77.6], door]);
  go("up the turret to the gallery, and round it", [-10, L1, tz + m], [...[0, 1, 2, 3, 4].map(corner), [...door, G], [-9.9, -86.1, G], [-18.4, -85.4, G], [-27, -85.8, G], [-27.2, -77, G]]);
  go("down from the gallery", [-10, G, tz + m], [...[4, 3, 2, 1, 0].map(corner), [...door, L1]]);
  go("down the turret to the Restricted Section, and round it", [-10, L1, tz + m], [...[4, 3, 2, 1, 0].map(corner), [...door, 0.04], [-12.2, tz + m], [-12.2, -78.2], [-15.8, -78.2, 0.04], [-15.9, -86.2, 0.04], [-21, -86.2], [-21, -78.2], [-26, -78, 0.04]]);
  go("back up from the Restricted Section", [-10, 0.04, tz + m], [...[0, 1, 2, 3, 4].map(corner), [...door, L1]]);
}
shut("the library's bookcase", [-26, L1, lz], [-31, lz]);
go("behind the bookcase, down to the cellars", [-26, L1, lz], [[-28, lz], "library", [-31, lz, L1], [-33.3, lz, L1]]);
{
  // Down the winding stair, corner by corner.
  const [cx, cz, m] = [-35, -71.5, 1.7];
  const corner = (i: number): Spot => [[cx - m, cz + m], [cx - m, cz - m], [cx + m, cz - m], [cx + m, cz + m]][((i % 4) + 4) % 4] as Spot;
  const down: Spot[] = [];
  for (let i = 10; i >= 0; i--) down.push(corner(i));
  go("down the library's winding stair", [cx + m, L1, lz], [...down, [-35.2, cz + m, F], [-35.2, -66.5, F]]);
}
shut("the fruit painting", [-43.4, F, -51.5], [-46.5, -51.5]);
go("past the pear into the kitchens", [-43.4, F, -51.5], [[CORRIDOR[0] + 1, -51.5], "pear", [KITCHEN[1] - 3, -51.5, F]]);
go("back out of the kitchens", [KITCHEN[1] - 3, F, -51.5], [[KITCHEN[1] - 0.6, -51.5], "pear", [-43.4, -51.5, F]]);
go("from the kitchens to the elves' beds, and to their fire", [-74.5, F, -46.5], [[-74.5, -42.5], [-74.5, -39], [-73.4, -37.4, F], [-71.6, -38.6, F]]);
go("out of the elves' room again", [-71.6, F, -38.6], [[-74.5, -39], [-74.5, -42.5], [-74.5, -46.5, F]]);
shut("the great barrel", [-37.6, F, CIDER[3] - 3], [-37.6, -40]);
go("through the barrel into the tunnel", [-37.6, F, -46], [[-37.6, CIDER[3] - 2.1], "barrel", [-37.6, -38, F]]);
go("out of the tunnel through the barrel", [-37.6, F, -38], [[-37.6, CIDER[3] + 0.3], "barrel", [-37.6, -46, F]]);
{
  const c = [-94.6, -60.5];
  const m = 1.7;
  const corner = (i: number): Spot => [[c[0] - m, c[1] + m], [c[0] - m, c[1] - m], [c[0] + m, c[1] - m], [c[0] + m, c[1] + m]][((i % 4) + 4) % 4] as Spot;
  const down: Spot[] = [];
  for (let i = 10; i >= 3; i--) down.push(corner(i));
  go("behind the tapestry, down to the kitchens", [-88.5, HALL.daisHigh, -60.5], [[-92, -60.5, HALL.daisHigh], [c[0] + m, -60.5, HALL.daisHigh], ...down, [c[0] + m, -60.5, F], [-86, -60.5, F], [-78, -58, F]]);
}
{
  // From the foot of the willow's ladder to the Shrieking Shack, and all over it.
  const { ground: G, upper: U } = SHACK;
  const [sx, tx] = [(UNDERCROFT.stair[0] + UNDERCROFT.stair[1]) / 2, SHACK.x];
  const fx = (SHACK_FLIGHT[0] + SHACK_FLIGHT[1]) / 2;
  const tunnel: Spot[] = [[-74, 1.8, F], [-78.4, 1.8], [-78.4, 20.7, F], [-72, 20.7, F], [-72, 57, F], [-72, 75, UNDERCROFT.floor], [-72, 78]];
  const up: Spot[] = [[-71.2, 79.4], [sx, 79.4, UNDERCROFT.floor], [sx, 86.1, G]];
  go("from the willow to the Shrieking Shack", [WILLOW.x, F, 1.8], [...tunnel, [tx, 80, UNDERCROFT.floor], ...up]);
  go("through the shack's rooms", [sx, G, 86.1], [[-71.5, 86.9], [-73, 86.9], [-75.6, 86.9, G], [-76, 79.4], [fx, 79.4], [fx, 85.8, U], [-76, 86.9], [-73, 86.9, U], [-71, 83], [-70.8, 78.4, U]]);
  go("round the shack's parlour", [sx, G, 86.1], [[-67.6, 85.2], [-68, 81.4, G], [-68.2, 80.7], [-71.4, 80.9], [-71.6, 86.5, G]]);
  go("out by the shack's back door, and round it", [-75.6, G, 86.9], [[-76.5, 88.8], [-76.5, 91.2, HILL], [-79.8, 89.9], [-80.4, 78], [-77, 75.4, HILL], [-67, 75.6], [-65.8, 76.2], [-62.2, 77.6], [-61.6, 82.4], [-63.4, 88], [-67.5, 91.2], [-72, 91.4, HILL]]);
  if ("out of the shack's yard".includes(only)) {
    // The fence holds, whichever way you run at it; and the boards hold too.
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const c = [tx + Math.cos(a) * 10.4, SHACK.z + Math.sin(a) * 10.4];
      start([c[0], HILL, c[1]]);
      walk([[tx + Math.cos(a) * 20, SHACK.z + Math.sin(a) * 20]], 3);
      const d = Math.hypot(player.position.x - tx, player.position.z - SHACK.z);
      check(d < 12.4 && feet() > HILL - 0.6, `out of the shack's yard at ${i * 15} degrees (${d.toFixed(1)} m out, y ${feet().toFixed(1)})`);
    }
    for (const [x, y, z, to] of [[-76.5, G, 78, [-76.5, 70]], [-70.5, U, 78.2, [-70.6, 70]], [-67, G, 78.6, [-67, 70]], [-78, G, 79.3, [-90, 79]], [-70, G, 88, [-70, 99]]] as [number, number, number, [number, number]][]) {
      start([x, y, z]);
      walk([to], 3);
      check(Math.abs(player.position.x - tx) < SHACK.a && Math.abs(player.position.z - SHACK.z) < SHACK.b, `out through the shack's boards at ${x}, ${z}`);
    }
  }
}
if ("up the willow".includes(only)) {
  // Up the ladder, into the hollow tree, and out onto the lawn.
  start([WILLOW.x, F, 3]);
  input.yaw = Math.PI;
  input.forward = 1;
  for (let t = 0; t < 8 && feet() < 0.05; t += DT) tick();
  for (let t = 0; t < 0.15; t += DT) tick();
  input.forward = 0;
  for (let t = 0; t < 0.5; t += DT) tick();
  const up = feet();
  const wrong = walk([[WILLOW.x, WILLOW.z + 0.6, 0], "willow", [WILLOW.x, WILLOW.z + 5, 0]]);
  check(up > -0.05 && !wrong, `up the ladder and out of the willow (y ${up.toFixed(2)})${wrong ? `: ${wrong}` : ""}`);
  shut("the willow", [WILLOW.x, 0, WILLOW.z + 5], [WILLOW.x, WILLOW.z]);
  const back = (start([WILLOW.x, 0, WILLOW.z + 5]), walk([[WILLOW.x, WILLOW.z + 3.7], "willow", [WILLOW.x, WILLOW.z + 0.5, 0]]));
  check(!back, `into the willow again${back ? `: ${back}` : ""}`);
  // Down the ladder: over the edge, then backwards.
  walk([[WILLOW.x, 5.1]], 3);
  input.forward = -1;
  input.yaw = Math.PI;
  for (let t = 0; t < 5 && feet() > F + 0.1; t += DT) tick();
  input.forward = 0;
  const down = walk([[WILLOW.x, 2, F]]);
  check(!down, `down the willow's shaft${down ? `: ${down}` : ""}`);
}
{
  const S = STAIRS;
  shut("the wall with nothing behind it", [S.x, L2, -54], [S.x, -58]);
  go("into the room that isn't there", [S.x, L2, -58], [[S.x, -56.9], "nowhere", [S.x, -53.5, L2]]);
}

// ---- The dungeons, and Slytherin's rooms under the lake ----
{
  const D = DEEP;
  go("down the long stair to the dungeons", [-43.9, F, -64], [[-43.5, -67, F], [-43.5, -84, D], [-45, -85.2, D], [-60, -85.2, D], [-68, DOOR_Z, D], [VIGIL_RING, DOOR_Z, D]]);
  go("across into the Potions Classroom, up to the blackboard", [-43.5, D, -84], [[-43.5, -90, D], [-40.7, -91.4, D], [-40.7, -95.6, D], [-41, -100.6, D], [-37.9, -102.3, D]]);
  go("round the benches", [-43.5, D, -90], [[-32, -90.6, D], [-30.4, -95.8, D], [-30.4, -100.3, D], [-32.3, -100.4, D], [-40, -100.4, D]]);
  go("into the cell that isn't locked", [-60, D, -85.2], [[-56.8, -84.6, D], [-56.8, -81.8, D], [-55.2, -80.8, D]]);
  shut("the first cell", [-61.2, D, -84.6], [-61.2, -81]);
  shut("the last cell", [-50, D, -84.6], [-50, -81]);
  shut("the wall that waits", [VIGIL_RING, D, DOOR_Z], [-79, DOOR_Z]);
  go("past the serpent into the common room", [VIGIL_RING, D, DOOR_Z], ["serpent", [-78.6, DOOR_Z, D], [-81.6, -85.8, D]]);
  go("out of the common room", [-81, D, DOOR_Z], [[-78.4, DOOR_Z, D], "serpent", [VIGIL_RING, DOOR_Z, D], [-68, DOOR_Z, D]]);
  go("to Slytherin's house roll", [-79.5, D, DOOR_Z], [[-80.6, -88, D]]);
  go("round the common room", [-79.5, D, DOOR_Z], [[-81.9, -86.4, D], [-88, -85.6, D], [-91.6, -86.4, D], [-91.6, -93, D], [-86.8, -94.6, D], [-82, -93.4, D], [-81.9, -91, D]]);
  go("to the fire", [-79.5, D, DOOR_Z], [[-82.2, -83.4, D], [-85, -82.2, D]]);
  for (const { dorm, at, door } of DORMS) {
    const [z, mid] = [(door[0] + door[1]) / 2, (at[2] + at[3]) / 2];
    const into: Spot[] = [[-80.6, -80, D], [-80.6, -76.2, D], [-80.6, z, D], [-83.8, z, D], [-86.9, mid + 1.2, D], [-95, mid + 1, D]];
    go(`to the ${dorm}' dormitory and along the beds`, [-79.5, D, -83.6], into);
    go(`...and back out of the ${dorm}'`, [-95, D, mid + 1], [...[...into].reverse().slice(1), [-79.5, -83.6, D]]);
  }
  shut("the little stone snakes", [-78.5, D, -94.7], [-75, -94.7]);
  go("to the little stone snakes", [-79.5, D, DOOR_Z], [[-80, -90, D], [-79.6, -93, D], [-78.5, -94.7, D]]);
}

// ---- The Grand Staircase ----
const S = STAIRS;
const ring = S.half - S.wall - S.ring / 2; // the middle of the galleries
go("into the Grand Staircase", [24, 0, S.z], [[S.x, S.z, 0]]);
go("through it to the lawn, the east side and the wing", [S.x, 0, S.z], [[34, S.z + 9], [34, S.z + 14, 0]]);
go("east out of it", [S.x, 0, S.z], [[S.x + 14, S.z, 0]]);
go("north into the wing and out the back", [S.x, 0, S.z], [[BRIDGE.x, S.z - 9], [BRIDGE.x, RANGE.z0 - 3, 0]]);
for (const [name, y] of [["first", L1], ["second", L2], ["third", L3]] as const) {
  go(`round the ${name} gallery`, [S.x - ring, y, S.z], [[S.x - ring, S.z - ring, y], [S.x + ring, S.z - ring, y], [S.x + ring, S.z + ring, y], [S.x - ring, S.z + ring, y], [S.x - ring, S.z, y]]);
}
go("from the upper floor onto the first gallery", [26, L1, -30.2], [[33, -30.2, L1]]);
go("into the wing upstairs", [S.x, L1, S.z - ring], [[S.x, -53, L1], [S.x, -56.5, L1], [36.3, -56.6, L1], [36, -61, L1]]);
go("to the back row in Charms", [S.x, L1, -56.5], [[44.9, -58.2, L1 + 0.3], [44.9, -61, L1 + 0.3], [44.9, -61, L1 + 0.3]]);
go("into the wing on the second floor", [S.x, L2, S.z - ring], [[S.x, -53, L2], [35, -53, L2], [50, -53, L2]]);
go("from the Portrait Gallery into the wing", [26, L1, -52.8], [[36, -53.2, L1]]);

// Up every flight, whichever way it lies: wait for it to rest, climb it.
for (const [i, s] of stairs.entries()) {
  for (const which of [0, 1]) {
    const name = `flight ${i + 1}, side ${which + 1}`;
    if (!name.includes(only)) continue;
    const lies = () => Math.abs(Math.sin((stairYaw(s, clock) - s.yaws[which]) / 2)) < 0.001 && !stairMoving(s, clock) && stairMoving(s, clock + (s.period - 1) * 1000) === false;
    for (let t = 0; t < 60 && !lies(); t += DT) clock += DT * 1000;
    while (stairMoving(s, clock - 500)) clock += 100; // just come to rest
    moving.step(clock, player);
    world.step();
    const [x, y, z] = s.pos;
    const [dx, dz] = [Math.sin(s.yaws[which]), Math.cos(s.yaws[which])];
    const out: [number, number] = [x - Math.sin(s.yaws[1 - which]) * 0.2 - dx * 0.4, z - Math.cos(s.yaws[1 - which]) * 0.2 - dz * 0.4];
    go(name, [out[0], y, out[1]], [[x + dx * 7, z + dz * 7], [x + dx * (s.reach + 1.2), z + dz * (s.reach + 1.2), y + s.rise]]);
  }
  // Riding: stand half way up when it starts to swing, and don't touch a key.
  for (const along of [2.5, 7, 13.2]) {
    const name = `riding flight ${i + 1}, ${along} m along`;
    if (!name.includes(only)) continue;
    while (!stairMoving(s, clock)) clock += 50;
    while (stairMoving(s, clock)) clock += 50;
    moving.step(clock, player);
    world.step();
    const run = s.reach - FLIGHT.end - FLIGHT.start;
    const top = Math.min(s.rise, (Math.floor(((along - FLIGHT.start) / run) * FLIGHT.steps) + 1) * (s.rise / FLIGHT.steps));
    const yaw = stairYaw(s, clock);
    input.forward = 0;
    player.teleport(s.pos[0] + Math.sin(yaw) * along, s.pos[1] + top + FEET + 0.35, s.pos[2] + Math.cos(yaw) * along);
    for (let i = 0; i < 40; i++) tick();
    const y0 = feet();
    const look = input.yaw;
    let fastest = 0;
    for (let t = 0; t < s.period; t += DT) {
      const before = player.position.clone();
      tick();
      fastest = Math.max(fastest, before.distanceTo(player.position) / DT);
      if (process.env.TRACE && Math.round(t / DT) % 20 === 0) console.log(t.toFixed(2), player.position.toArray().map((v) => v.toFixed(2)).join(" "), player.isGrounded, stairYaw(s, clock).toFixed(2), player.verticalSpeed.toFixed(2));
    }
    const now = stairYaw(s, clock);
    const [px, pz] = [player.position.x - s.pos[0], player.position.z - s.pos[2]];
    const off = Math.hypot(px - Math.sin(now) * along, pz - Math.cos(now) * along);
    check(off < 0.1 && Math.abs(feet() - y0) < 0.05, `${name}: ends up ${off.toFixed(2)} m from its spot, ${(feet() - y0).toFixed(2)} m higher`);
    check(fastest < 8, `${name}: at most ${fastest.toFixed(1)} m/s`);
    check(Math.abs(Math.abs(input.yaw - look) - Math.PI / 2) < 0.02, `${name}: you turn with it (${(input.yaw - look).toFixed(2)} rad)`);
  }
}
// Someone on the ground floor in the first flight's way gets pushed along, not run over.
if (!only || "pushed".includes(only)) {
  const s = stairs[0];
  while (!stairMoving(s, clock)) clock += 50;
  while (stairMoving(s, clock)) clock += 50;
  const [a, b] = [stairYaw(s, clock), s.yaws.find((y) => Math.abs(Math.sin((y - stairYaw(s, clock)) / 2)) > 0.1)!];
  const mid = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) / 2;
  moving.step(clock, player);
  world.step();
  input.forward = 0;
  player.teleport(s.pos[0] + Math.sin(mid) * 4, 0.95, s.pos[2] + Math.cos(mid) * 4);
  let highest = 0;
  for (let t = 0; t < s.period; t += DT) {
    tick();
    highest = Math.max(highest, feet());
  }
  check(highest < 0.4, `pushed along by a flight's foot, not thrown up (${highest.toFixed(2)} m)`);
}

// ---- The bathrooms, and what's under one of them ----
{
  const D = BATHS.door;
  go("into the washroom, and into the open cubicle", [D, 0, -30.4], [[D, -26, 0], [45.4, -23.6, 0], [42.95, -23.65, 0]]);
  go("along the basins", [D, 0, -25.6], [[50.6, -21.4, 0], [44.2, -20.4, 0]]);
  go("into the Prefects' bathroom, round the pool", [D, L1, -30.4], [[D, -25.8, L1], [51.4, -25.6, L1], [51.3, -20, L1]]);
  go("into the Prefects' pool", [D, L1, -25.8], [[D, -25.7, L1], [D, -22.6, L1 + 0.24]]);
  const { x, z } = SINKS;
  shut("the ring of sinks", [x - 2.6, L2, z], [x, z]);
  go("into Myrtle's bathroom", [55.6, L2, -59.1], [[59.4, -59.1, L2], [x - 2.1, z, L2]]);
  go("round Myrtle's bathroom", [59.4, L2, -59.1], [[59.8, -61.8, L2], [x, -61.8, L2], [66.6, -61.8, L2], [66.6, -55, L2], [61, -54.6, L2]]);
  go("to the tall old mirror", [59.4, L2, -59.1], [[59.8, -62.4, L2], [66.6, -62.4, L2]]);
  // Into the pipe, from every side: between the sinks, and over the edge.
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const name = `jump into the pipe, side ${i + 1}`;
    if (!name.includes(only)) continue;
    start([x + Math.sin(a) * 2.6, L2, z + Math.cos(a) * 2.6]);
    doors.set("sinks", clock + 20_000);
    for (let t = 0; t < 1.5; t += DT) tick();
    const pad = academy.teleporters!.find((t) => t.hidden && Math.hypot(t.pos[0] - x, t.pos[2] - z) < 0.1)!;
    check(!onPad(player.position.toArray(), pad.pos, 0.9), `${name}: not before you jump`);
    let fell = false;
    for (let t = 0; t < 3 && !fell; t += DT) {
      input.yaw = Math.atan2(player.position.x - x, player.position.z - z);
      input.forward = 1;
      tick();
      fell = onPad(player.position.toArray(), pad.pos, 0.9);
    }
    check(fell, `${name}: ${player.position.toArray().map((v) => v.toFixed(2))}`);
  }
  const P = PIPES.floor;
  go("out of the pipe, to the Chamber's door", [PIPES.x1 + 4.2, P, PIPES.pipe], [[PIPES.x1 - 1.5, PIPES.pipe, P], [PIPES.x1 - 4, PIPES.mid, P], [-61, PIPES.mid + 1.6, P], [PIPES.x0 + 3, PIPES.mid, P], [PIPES.x0 + 0.6, PIPES.mid, P + 0.3]]);
  go("to Fawkes", [PIPES.x1 - 4, P, PIPES.mid], [[-53, -94.6, P]]);
  go("off the pad in Myrtle's bathroom", [x - 3.6, L2, z + 2.6], [[59, -59.1, L2], [55.6, -59.1, L2]]);
}

// ---- The Schoolroom Wing ----
{
  const [d0, d1, d2] = SCHOOL.doors;
  const hall = 55.6; // the middle of its corridor
  const T = SCHOOL_STAIR;
  const far = T.half - T.wide / 2 - T.wall; // from the stair's middle to its corners'
  const foot: Spot = [T.x - far, T.z + far];
  // Round and round the steady stair: `sides` sides up from a height.
  const climb = (y: number, sides: number): Spot[] => {
    const rise = (L3 - 0.04) / 12;
    return Array.from({ length: sides }, (_, i): Spot => {
      const [cx, cz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4];
      return [T.x + cx * far, T.z + cz * far, y + rise * (i + 1)];
    });
  };
  go("from the Grand Staircase into the Schoolroom Wing", [S.x, 0, -39], [[50, SCHOOL.ways.stairs], [hall, SCHOOL.ways.stairs, 0.04]]);
  go("in from the lawn", [hall, 0, -23], [[hall, -30, 0.04]]);
  go("in at the stair tower's door", [65, 0, foot[1] as number], [[T.x + far, foot[1] as number, 0.04], foot, [hall, -64, 0.04]]);
  for (const [n, y] of [0, L1, L2].entries()) {
    const f = y || 0.04;
    go(`floor ${n}: the south room, round its desks`, [hall, y, d0], [[59.3, d0, f], [59.3, n ? -38.4 : -29.5], [63.3, n ? -38.4 : -29.5], [63.3, n ? -29.5 : -38.4, f]]);
    if (n !== 1) go(`floor ${n}: the middle room`, [hall, y, d1], [[59.3, d1, f], n ? [59.3, -43, f] : [60, -48.8, f]]);
    go(`floor ${n}: the north room`, [hall, y, d2], [[59.3, d2, f], [59.3, -55.5, f]]);
    go(`floor ${n}: up to the next`, [hall, y, -64], [foot, ...climb(f, 4), [hall, -64, [L1, L2, L3][n]]]);
    if (n) go(`floor ${n}: from the East Range`, [48, y, SCHOOL.ways.range], [[hall, SCHOOL.ways.range, y]]);
  }
  go("into the teachers' lounge, round the fire and to the tea", [hall, 0, d1], [[59.3, d1, 0.04], [60.5, -44.6], [62.9, -45.4], [66.7, -46.5], [66.9, -43.5], [66.9, -41.6, 0.04]]);
  go("into Music, up on the conductor's box", [hall, L1, d1], [[59.3, d1, L1], [62, -49.6, L1], [63.6, -48, L1 + 0.3]]);
  go("up the choir's steps", [63.4, L1, -46.6], [[63.4, -44.9, L1 + 0.3], [63.4, -43.4, L1 + 0.6], [63.4, -42, L1 + 0.9]]);
  go("over the roof into Divination", [hall, L3, -64], [[hall, -46, L3], [SEER.door, -42, L3], [SEER.door, SEER.z - SEER.half + 1.6, L3]]);
  go("onto the roof from the East Range", [48, L3, SCHOOL.ways.range], [[56, SCHOOL.ways.range, L3]]);
}

// ---- The Professors' Quarters ----
{
  const Q = QUARTERS;
  const T = SCHOOL_STAIR;
  const far = T.half - T.wide / 2 - T.wall;
  const a = Q.floors[0];
  const mid = (Q.hall[0] + Q.hall[1]) / 2;
  const stair = Q.z1 - Q.wall - Q.stair.wide / 2;
  go("off the Steady Stair into the Professors' Quarters", [55.6, 0, -64], [[T.x - far, T.z + far], [T.x - far, T.z - far, a], [T.x - far, -75.4, a]]);
  go("in at their front door", [50.7, 0, -70.4], [[50.7, -75, a], [54, -75, a]]);
  go("round their house by the cliff", [63, 0, -69.5], [[67.8, -71.5], [67.8, -95], [54, -96, 0]]);
  for (const [n, y] of Q.floors.entries()) {
    if (n) go(`the Quarters: up to floor ${n}`, [57.4, Q.floors[n - 1], -76.1], [[56.3, stair], [Q.stair.x1 + 0.6, stair, y], [Q.stair.x1 + 0.6, -75.9], [mid, -76.2, y]]);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {
      const z = -79.4 - i * 5.0667;
      go(`the Quarters, floor ${n}: into room ${i + (s < 0 ? 0 : 3)} and out`, [mid, y, z], [[mid + s * 2.8, z, y], [mid + s * 4.2, z - 1.5, y], [mid + s * 2.8, z, y], [mid, z, y]]);
    }
  }
}

// ---- Hufflepuff's tower, in at the front door ----
{
  const F = HALL_FLOOR;
  const [x, z, top] = [30, -77.5, 15];
  const [y1, y2] = [F + 4.7, F + 8.76];
  const up: Spot[] = [[x + 0.9, z + 10, F], [x + 0.9, z + 0.9, y1], [x + 9.1, z + 0.9, y2], [x + 9.1, z + 9.6, top]];
  go("from the East Range's back door to Hufflepuff's", [BRIDGE.x, 0, RANGE.z0 - 2], [[44.4, -72], [43.6, -80], [40, -84.4], [35, -84.4, 0], [35, z + 1, F]]);
  go("up Hufflepuff's stair to the common room", [35, F, z + 1], [[35, z + 9.6, F], ...up, [x + 7.5, z + 9.9, top], [x + 7.5, z + 6.4, top]]);
  const landing: Spot[] = [[x + 8.4, z + 0.45, top], [x + 9.1, z + 0.45], [x + 9.1, z + 9.8, 20]];
  go("up again, to the boys' dormitory", [x + 7, top, z + 1], [...landing, [x + 7.6, z + 9.8, 20], [x + 7.4, z + 7.7, 20], [x + 4.1, z + 7.2, 20], [x + 4.1, z + 2.2, 20]]);
  const higher: Spot[] = [[x + 7.6, z + 9.9, 20], [x + 0.85, z + 9.9, 24.6], [x + 0.87, z + 7.8, 24.6], [x + 3.4, z + 6.6, 24.6]];
  go("up once more, to the girls'", [x + 9.1, 20, z + 9.8], [...higher, [x + 5, z + 2.2, 24.6], [x + 6, z + 8, 24.6], [x + 7.6, z + 9.6, 24.6]]);
  go("back down from the girls'", [x + 3.4, 24.6, z + 6.6], [...[...higher].reverse().slice(1), ...[...landing].reverse()]);
  go("back down and out", [x + 7, top, z + 10], [...[...up].reverse(), [35, z + 9.4, F], [35, z + 1, F], [35, -84.4, 0]]);
}

// ---- The Cloister ----
{
  const C = CLOISTER_STAIR;
  const far = C.half - C.wall - C.wide / 2; // from the stair's middle to its steps'
  const [wx, ex, nz, sz] = [51.6, 66.4, 0.6, 21.4]; // the middles of its walks
  const south = C.z + far;
  go("the Cloister: in from the court", [36, 0, -16], [[44, -16], [58, -13], [CD.lawn, -8], [CD.lawn, nz, 0.04]]);
  go("the Cloister: all the way round its walks", [CD.lawn, 0.04, nz], [[ex, nz], [ex, sz, 0.04], [wx, sz], [wx, 3.4], [54, nz], [CD.lawn, nz, 0.04]]);
  const [gx, gz] = [59, 11];
  go("the Cloister: across the garden", [wx, 0.04, 9.5], [[54.6, 9.5], [56.6, 9.5, 0.05], [57.5, 5], [57.5, 3.4], [57.5, nz, 0.04], [57.5, 6.6], [gx - 2.3, gz + 2.3], [gx + 1.4, gz + 3], [60.5, 18], [60.5, sz, 0.04]]);
  go("the Cloister: and out on its lake side", [60.4, 0.05, 13.4], [[63.4, 12.5], [ex, 12.5, 0.04]]);
  go("into Mr. Filch's office", [wx, 0.04, CD.filch], [[47.4, CD.filch], [46.2, 7.6, 0.04]]);
  go("round the Trophy Room", [wx, 0.04, CD.trophies], [[47.4, 17.3], [47.3, 13.7], [43.4, 13.9], [43.4, 20.6], [47.3, 20.7, 0.04]]);
  go("round the Duelling Club", [59, 0.04, sz], [[59, 25.4], [65.8, 26.4], [65.8, 32], [44.6, 32.2], [44.6, 26.6], [55, 26.8, 0.04]]);
  go("along the duelling stage", [66, 0.04, 29.6], [[62, 29.6, 1.02], [47.6, 29.6, 1.02], [44.4, 29.6, 0.04]]);
  const turns: Spot[] = [[C.x - far, C.z - far], [C.x + far, C.z - far], [C.x + far, south], [C.x - far, south, L1]];
  go("up the Cloister's stair, from the north walk", [C.x - far, 0.04, nz], [[C.x - far, south, 0.04], ...turns]);
  go("the Cloister's stair, from the lawn", [52.4, 0, south], [[C.x - far, south, 0.04]]);
  go("over the covered bridge to the Schoolroom Wing", [C.x - far, L1, south], [[COVERED.x, C.z - far, L1], [COVERED.x, COVERED.z1 - 1], [COVERED.x, COVERED.z0 + 1, L1], [COVERED.x, SCHOOL.z1 - 3, L1]]);
  go("round the terrace", [C.x - far, L1, nz], [[ex, nz, L1], [ex, 18.4, L1], [ex, sz, L1]]);
  go("along the upper corridor", [C.x - far, L1, nz], [[wx, nz, L1], [wx, 6.6], [51, 9], [wx, 12.4], [wx, sz, L1], [55, 21], [ex, 21, L1]]);
  go("into Professor Umbridge's office", [51, L1, CD.umbridge], [[47.6, 10.6, L1], [46.7, 8]]);
  go("into Professor Lockhart's office", [wx, L1, CD.lockhart], [[47.4, 18.6, L1], [46.4, 21]]);
  go("round Professor Slughorn's rooms", [CD.slughorn, L1, sz], [[CD.slughorn, 25, L1], [52.2, 30], [48, 33.2], [44, 33], [43.6, 26.6, L1]]);
  shut("the forbidden door", [CD.forbidden, L1, CL.south - 1.2], [CD.forbidden, 26]);
  go("through the forbidden door", [CD.forbidden, L1, CL.south - 1.2], ["forbidden", [CD.forbidden, 25, L1]]);
  // The Headmaster's stair: three times round.
  const steps: Spot[] = [];
  for (let a = Math.PI / 2 + 0.3; a < 6 * Math.PI + 1.3; a += 0.35) steps.push([HEAD.x + Math.sin(a) * 2.4, HEAD.z + Math.cos(a) * 2.4]);
  shut("the gargoyle", [52.5, 0.04, HEAD.z], [48, HEAD.z]);
  go("past the gargoyle and up to the Headmaster's office", [52.5, 0.04, HEAD.z], ["gargoyle", [49, HEAD.z], ...steps, [HEAD.x + 2.9, HEAD.z - 1, HEAD.floor]]);
  go("round the Headmaster's office", [HEAD.x + 2.9, HEAD.floor, HEAD.z - 1], [[HEAD.x, -1.4, 22], [42.4, -3.6], [42.6, -5.4], [42.4, -7.6, 22.3], [44.2, -8.8, 22.3], [46.6, -8.6], [47.1, -4.4], [48, -2, 22]]);
}

// ---- Up to Ravenclaw Tower ----
go("over the roof and the bridge", [BRIDGE.x, L3, S.z - ring], [[BRIDGE.x, -60, L3], [BRIDGE.x, RAVEN.z + 3, L3]]);
{
  // The winding stair: round and round.
  const T = RAVEN.turret;
  const route: Spot[] = [[T.x, RAVEN.z + 3, L3]];
  const end = 1.5 * Math.PI + 6 * Math.PI;
  for (let a = 0.45; a < end; a += 0.35) route.push([T.x + Math.sin(a) * 2, RAVEN.z + Math.cos(a) * 2]);
  route.push([T.x - 1.6, RAVEN.z, RAVEN.floor]);
  shut("the eagle's door", [T.x - 1.6, RAVEN.floor, RAVEN.z], [RAVEN.x + 5, RAVEN.z]);
  go("past the eagle into the common room", [T.x - 1.6, RAVEN.floor, RAVEN.z], ["raven", [RAVEN.x + 6, RAVEN.z, RAVEN.floor], [RAVEN.x + 2.6, RAVEN.z, RAVEN.floor], [RAVEN.x + 7, RAVEN.z]]);
  // Round the common room, up the stair along its wall, and round the beds.
  const round = (degrees: number, r: number, y?: number): Spot => [RAVEN.x + Math.sin((degrees * Math.PI) / 180) * r, RAVEN.z + Math.cos((degrees * Math.PI) / 180) * r, y];
  go("to the house roll", [RAVEN.x + 6, RAVEN.floor, RAVEN.z], [round(30, 3.5, RAVEN.floor), round(-30, 3.5), [RAVEN.x - 4, RAVEN.z, RAVEN.floor]]);
  const up: Spot[] = [round(82, 7.2, RAVEN.floor)];
  for (let a = 74; a > 14; a -= 6) up.push(round(a, 7.25));
  go("up to the gallery", [RAVEN.x + 6, RAVEN.floor, RAVEN.z], [...up, round(5, 7, RAVEN.gallery)]);
  const ring: Spot[] = [];
  for (let a = -20; a >= -300; a -= 20) ring.push(round(a, 5.85, RAVEN.gallery));
  go("round the gallery", [RAVEN.x, RAVEN.gallery, RAVEN.z + 6], ring);
  for (const d of RAVEN_DORMS) {
    const at = (u: number, v: number): Spot => [...wingSpot(d, u, v), d.y];
    const [x, z] = wingSpot(d, 0, -2.6);
    go(`into the ${d.dorm}' dormitory and out again`, [x, d.y, z], [at(0, 1.2), at(0, 6.6), at(1.6, 7.3), at(0, 6.4), at(0, -2.4)]);
  }
  go("out onto the balcony", [RAVEN.x - 3.5, RAVEN.floor, RAVEN.z + 3.5], [[RAVEN.x - 4.7, RAVEN.z + 4.7], "raven-balcony", [RAVEN.x - 7, RAVEN.z + 7, RAVEN.floor]]);
  go("up the winding stair to the eagle's door", [T.x, L3, RAVEN.z + 4.5], route);
}

console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
