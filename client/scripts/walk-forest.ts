// Walks the Forbidden Forest with the game's real physics (Rapier, no
// rendering): through the gate, along every path both ways, into every clearing,
// and against everything that should keep you in.
//
//   node client/scripts/walk-forest.ts      (ALL=1: say what went right, too)

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { academy } from "../../shared/src/levels/academy.ts";
import { FOREST, GATE_Z, PATHS, PLACES } from "../../shared/src/levels/academyForest.ts";
import { GROUNDS } from "../../shared/src/levels/academyPlan.ts";
import type { Input } from "../src/Input.ts";
import { addBed, bedAt, floorOf } from "../src/levels/landforms.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
for (const box of academy.boxes) {
  if (box.gate || box.pos[0] - box.size[0] / 2 > -60) continue; // (the castle's far side doesn't matter here)
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  world.createCollider(RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2).setTranslation(...box.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
}
addBed(world, academy);
world.step();
const floor = floorOf(academy);
const player = new PlayerController(world, academy.killY);
let jump = false;
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: true, ascend: false, descend: false, crouch: false, consumeJump: () => { const j = jump; jump = false; return j; }, consumeManeuver: () => false };
const DT = 1 / 60;
let failures = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) failures++;
  if (!ok || process.env.ALL) console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};
const p = () => player.position;
const where = () => `(${p().x.toFixed(1)}, ${p().y.toFixed(1)}, ${p().z.toFixed(1)})`;
const feet = () => p().y - 0.9 - (bedAt(floor, p().x, p().z) ?? 0);
let [deepest, highest] = [0, 0];
const start = (x: number, z: number, y = FOREST.height(x, z) + 1) => {
  input.forward = 0;
  player.teleport(x, y, z);
  for (let i = 0; i < 20; i++) player.step(DT, input as unknown as Input);
};
function go(x: number, z: number, seconds: number): boolean {
  input.forward = 1;
  for (let t = 0; t < seconds; t += DT) {
    const [dx, dz] = [x - p().x, z - p().z];
    if (Math.hypot(dx, dz) < 0.9) return true;
    input.yaw = Math.atan2(-dx, -dz);
    player.step(DT, input as unknown as Input);
    if (p().x < FOREST.area[1]) [deepest, highest] = [Math.min(deepest, feet()), Math.max(highest, feet())];
  }
  return false;
}
// The middle of a path near here: it wanders off the straight line.
const onPath = (x: number, z: number, nx: number, nz: number): [number, number] => {
  let best: [number, number] = [x, z];
  for (let o = -3; o <= 3; o += 0.25) if (FOREST.path(x + nx * o, z + nz * o) < FOREST.path(...best) - 0.05) best = [x + nx * o, z + nz * o];
  return best;
};

// In through the gate, and out again.
start(-96, GATE_Z, 1);
check(go(-112, GATE_Z - 1.4, 5), `in through the gate ${where()}`);
check(go(-97, GATE_Z, 5), `and out again ${where()}`);

for (const [i, way] of PATHS.entries()) {
  const stops: [number, number][] = [];
  for (let k = 0; k + 1 < way.length; k++) {
    const [[ax, az], [bx, bz]] = [way[k], way[k + 1]];
    const long = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < long; d += 3) stops.push(onPath(ax + ((bx - ax) * d) / long, az + ((bz - az) * d) / long, (bz - az) / long, -(bx - ax) / long));
  }
  stops.push(way.at(-1)!);
  for (const back of [false, true]) {
    const list = back ? [...stops].reverse() : stops;
    start(...list[0]);
    const missed = list.slice(1).find(([x, z]) => !go(x, z, 2.5));
    check(!missed, `path ${i}${back ? ", back" : ""}: ${missed ? `stuck at ${where()} on the way to ${missed.map((v) => v.toFixed(1))}` : `${list.length} stops`}`);
  }
}
// Every clearing, from side to side.
for (const [name, c] of Object.entries(PLACES)) {
  let through = 0;
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.2;
    const r = c.r * 0.5;
    start(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r);
    if (go(c.x - Math.cos(a) * r, c.z - Math.sin(a) * r, 5)) through++;
  }
  check(through >= 5, `${name}: across it ${through} times of 6`);
}
check(deepest > -0.35 && highest < 3.2, `feet on the ground all the way (${deepest.toFixed(2)} to ${highest.toFixed(2)} m)`);

// Out over the hills? From everywhere along them, running and jumping.
const [x0, x1, z0, z1] = FOREST.area;
let out = 0;
const push = (x: number, z: number, yaw: number) => {
  start(x, z);
  input.yaw = yaw;
  input.forward = 1;
  for (let t = 0; t < 5; t += DT) {
    if (Math.floor(t * 60) % 40 === 0) jump = true;
    input.yaw = yaw + 0.5 * Math.sin(t * 2);
    player.step(DT, input as unknown as Input);
  }
  const { x: px, y, z: pz } = p();
  if (px < x0 + 1 || pz < z0 + 1 || pz > z1 - 1 || y < -9) {
    out++;
    console.log(`     out at ${where()}, from ${x}, ${z}`);
  }
};
for (let x = x0 + 14; x < x1 - 2; x += 7) {
  push(x, z0 + 13, 0);
  push(x, z1 - 13, Math.PI);
}
for (let z = z0 + 14; z < z1 - 10; z += 7) push(x0 + 14, z, Math.PI / 2);
check(out === 0, `nobody gets out over the hills (${out})`);
// Over the lawn's wall there's no way but the gate.
let over = 0;
for (let z = z0 + 6; z < 37; z += 5) {
  if (Math.abs(z - GATE_Z) < 5) continue;
  start(x1 - 3, z);
  input.yaw = -Math.PI / 2;
  input.forward = 1;
  for (let t = 0; t < 2; t += DT) {
    if (Math.floor(t * 60) % 40 === 0) jump = true;
    player.step(DT, input as unknown as Input);
  }
  if (p().x > GROUNDS.x0 + 0.5) over++;
}
check(over === 0, `nobody climbs over the wall (${over})`);
console.log(failures ? `${failures} FAILED` : "The forest: every path can be walked, and nobody gets lost.");
process.exit(failures ? 1 : 0);
