// Walks through the castle with the game's real physics (Rapier, no
// rendering): every hall, stair, tower and passage has to be reachable on
// foot, and the moving stairs have to carry whoever stands on them.
//
//   node client/scripts/walk-castle.ts [only the walks whose name has this in it]

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { academy } from "../../shared/src/levels/academy.ts";
import { ANTE, BRIDGE, HALL, L1, L2, L3, RANGE, RAVEN, STAIRS } from "../../shared/src/levels/academyPlan.ts";
import { FLIGHT, stairMoving, stairYaw } from "../../shared/src/levels/movingStairs.ts";
import type { Input } from "../src/Input.ts";
import { MovingStairs } from "../src/levels/MovingStairs.ts";
import { PlayerController } from "../src/PlayerController.ts";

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
world.step();
const player = new PlayerController(world, academy.killY);
player.ladders = academy.ladders ?? [];
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: true, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeDash: () => false };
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
}
const feet = () => player.position.y - FEET;

type Spot = [x: number, z: number, y?: number]; // y: the floor you should be on there
// Walks from spot to spot. Returns where it got stuck, or null.
function walk(route: Spot[], seconds = 25): string | null {
  for (const [x, z, y] of route) {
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
  player.teleport(from[0], from[1] + FEET + 0.05, from[2]);
  input.forward = 0;
  for (let i = 0; i < 20; i++) tick();
  const wrong = Math.abs(feet() - from[1]) > 0.3 ? `starts off at y ${feet().toFixed(2)}, not ${from[1]}` : walk(route);
  check(!wrong, `${name}${wrong ? `: ${wrong}` : ""}`);
  // And back again.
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
go("down to the cellars", [-31.6, 0, -54], [[-31.6, -65.5, -6.6], [-43, -66, -6.6], [-43.4, -51.5, -6.6], [-52, -51.5, -6.6]]);
go("into the cider cellar and along the tunnel", [-43.4, -6.6, -52], [[-38, -52, -6.6], [-37.6, -43, -6.6], [-37.6, -19, -6.6], [-70, -19, -6.6], [-70, 4.5, -6.6]]);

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
go("into the wing upstairs", [S.x, L1, S.z - ring], [[S.x, -53, L1], [S.x, -60, L1]]);
go("into the wing on the second floor", [S.x, L2, S.z - ring], [[S.x, -53, L2], [S.x, -60, L2]]);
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

// ---- Up to Ravenhand Tower ----
go("over the roof and the bridge", [BRIDGE.x, L3, S.z - ring], [[BRIDGE.x, -60, L3], [BRIDGE.x, RAVEN.z + 3, L3]]);
{
  // The winding stair: round and round.
  const T = RAVEN.turret;
  const route: Spot[] = [[T.x, RAVEN.z + 3, L3]];
  const end = 1.5 * Math.PI + 6 * Math.PI;
  for (let a = 0.45; a < end; a += 0.35) route.push([T.x + Math.sin(a) * 2, RAVEN.z + Math.cos(a) * 2]);
  route.push([T.x - 2, RAVEN.z, RAVEN.floor], [RAVEN.x + 6, RAVEN.z, RAVEN.floor], [RAVEN.x, RAVEN.z, RAVEN.floor]);
  go("up the winding stair into the common room", [T.x, L3, RAVEN.z + 4.5], route);
}

console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
