// Goes down to the lake and swims in it, with the game's real physics (Rapier,
// no rendering): the stair, the quay, the boathouse and the pier on foot; in
// and out of the water every way there is; diving, breath, the isle, the circle
// on the bed, and the current at the lake's ends.
//
//   node client/scripts/swim-lake.ts      (ALL=1: say what went right, too)

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { MoveCheck } from "../../server/src/MoveCheck.ts";
import { academy } from "../../shared/src/levels/academy.ts";
import { BOATHOUSE, DROWNED, DROWNED_ZONE, FLIGHTS, ISLE, PIER, QUAY, TURNS, WATER } from "../../shared/src/levels/academyMere.ts";
import { AFLOAT, inZone } from "../../shared/src/levels/types.ts";
import type { Input } from "../src/Input.ts";
import { addBed, bedAt, bedOf } from "../src/levels/landforms.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
for (const box of academy.boxes) {
  if (box.gate) continue;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  world.createCollider(RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2).setTranslation(...box.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
}
addBed(world, academy);
world.step();
const bed = bedOf(academy);
const player = new PlayerController(world, academy.killY);
player.ladders = academy.ladders ?? [];
player.mere = academy.mere;
let jump = false;
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: false, ascend: false, descend: false, crouch: false, consumeJump: () => { const j = jump; jump = false; return j; }, consumeManeuver: () => false };
const DT = 1 / 60;
let failures = 0;
let refused = 0;
const server = new MoveCheck(0);
let clock = 0;
let told: [number, number, number] = [0, 0, 0];
const check = (ok: boolean, what: string) => {
  if (!ok) failures++;
  if (!ok || process.env.ALL) console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
};
const p = () => player.position;
const where = () => `(${p().x.toFixed(1)}, ${p().y.toFixed(1)}, ${p().z.toFixed(1)})${player.swimming ? " swimming" : ""}`;
let strokes = 0;
let frame = 0;
function tick(): void {
  input.crouch = input.descend;
  player.step(DT, input as unknown as Input);
  clock += DT * 1000;
  if (player.events.stroke) strokes++;
  player.events.stroke = false;
  if (++frame % 3) return;
  const now = p().toArray() as [number, number, number];
  if (!server.allow(told, now, clock)) refused++;
  told = now;
}
function run(seconds: number, until?: () => boolean): boolean {
  for (let t = 0; t < seconds; t += DT) {
    if (until?.()) return true;
    tick();
  }
  return until?.() ?? true;
}
function start(x: number, y: number, z: number): void {
  Object.assign(input, { forward: 0, strafe: 0, ascend: false, descend: false, running: false, pitch: 0 });
  player.teleport(x, y, z);
  player.breath = 1;
  told = [x, y, z];
  server.reset(clock);
  run(0.3);
}
// Straight there: over the ground, or (deep) to that height too.
function go(x: number, z: number, y?: number, seconds = 30): boolean {
  input.forward = 1;
  let [best, stuck] = [Infinity, 0];
  const there = run(seconds, () => {
    const [dx, dz] = [x - p().x, z - p().z];
    const flat = Math.hypot(dx, dz);
    input.yaw = Math.atan2(-dx, -dz);
    input.pitch = y === undefined ? 0 : Math.atan2(y - p().y, flat);
    const far = Math.hypot(flat, y === undefined ? 0 : y - p().y);
    if (far < best - 0.02) [best, stuck] = [far, 0];
    else stuck++;
    return far < 0.4 || stuck > 150;
  });
  input.forward = 0;
  return there && Math.hypot(x - p().x, z - p().z) < 0.5;
}
const walk = (route: [number, number][]) => route.every(([x, z]) => go(x, z));
const onFoot = (y: number) => !player.swimming && Math.abs(p().y - 0.9 - y) < 0.12;

// ---- On foot ----
start(66, 1, -10);
const H = BOATHOUSE;
check(walk([[FLIGHTS[0], -9.8], [FLIGHTS[0], 3.6], [FLIGHTS[1], 3.6], [FLIGHTS[1], -9.8], [FLIGHTS[2], -9.8], [FLIGHTS[2], 2.4]]) && onFoot(QUAY), `down the stair to the quay ${where()}`);
input.running = true;
check(walk([[84.5, 2], [88.8, 2]]) && onFoot(QUAY), `into the boathouse ${where()}`);
check(walk([[88.8, -5 + 1.6], [89.6, -4.6], [100, -4.7], [106, -4.7]]) && onFoot(QUAY), `along its north quay ${where()}`);
check(walk([[89.6, -4.6], [88.8, 0], [88.8, 8.6], [100, 8.7]]) && onFoot(QUAY), `along its south quay ${where()}`);
start(84, QUAY + 1, 12);
check(walk([[85, 14.3], [104, 14], [106, 14.3]]) && onFoot(QUAY), `out on the pier ${where()}`);
start(FLIGHTS[2], QUAY + 1, 2.4);
check(walk([[FLIGHTS[2], TURNS.north - 1.4], [FLIGHTS[1], -9.8], [FLIGHTS[1], 3.6], [FLIGHTS[0], 3.6], [FLIGHTS[0], -9.8], [66, -10]]) && onFoot(0), `and back up to the lawn ${where()}`);

// ---- In and out ----
start(83.6, QUAY + 1, -7.5);
input.running = true;
check(walk([[83.6, -10.8], [96, -11.5]]) && player.swimming, `down the steps into the water ${where()}`);
input.forward = 0;
run(2.5);
check(Math.abs(player.depth - AFLOAT) < 0.08, `it holds you up, head out (${player.depth.toFixed(2)} m)`);
check(walk([[87.5, -14.3], [83.6, -14.3], [83.6, -7.2]]) && onFoot(QUAY), `and up them again ${where()}`);
start(98, WATER - 0.4, -17);
check(go(88.5, -19) && !player.swimming, `ashore on the strand ${where()}`);
check(go(98, -14) && player.swimming, `and off it ${where()}`);

start(110, QUAY + 1.2, 14.3);
player.events.splash = 0;
start(106, QUAY + 1, 14.3);
player.events.splash = 0;
input.running = true;
input.forward = 1;
input.yaw = -Math.PI / 2;
run(0.12);
jump = true;
run(1.6);
check(player.swimming && player.events.splash > 3, `off the end of the pier, with a splash (${player.events.splash.toFixed(1)} m/s) ${where()}`);
input.forward = 0;
run(2);
check(go(PIER.x1 + 0.55, PIER.z1 - 0.9), `to the pier's ladder ${where()}`);
input.yaw = Math.PI / 2;
input.forward = 1;
input.pitch = 0;
check(run(4, () => onFoot(QUAY) && p().x < PIER.x1), `up the ladder ${where()}`);
start(96, WATER - 0.4, 2);
check(player.swimming && go(91.2, 3.6), `through the boathouse's channel ${where()}`);
input.yaw = Math.PI / 2;
input.forward = 1;
check(run(4, () => onFoot(QUAY)), `up the boathouse's ladder ${where()}`);
start(93, WATER - 0.4, 5);
go(92.5, 6.6);
input.yaw = Math.PI; // facing the south quay
input.forward = 1;
run(0.5);
jump = true;
check(run(1.6, () => onFoot(QUAY)), `Space: pulled up onto the quay ${where()}`);
start(98, WATER - 0.4, 2);
check(go(112, 2) && player.swimming, `out by the arch ${where()}`);

// ---- Under water ----
start(118, WATER - 0.4, 0);
input.pitch = -1.2;
input.forward = 1;
run(2.2);
check(player.depth > 3, `look down and swim: a dive (${player.depth.toFixed(1)} m)`);
input.forward = 0;
input.pitch = 0;
input.ascend = true;
run(3);
input.ascend = false;
run(1);
check(Math.abs(player.depth - AFLOAT) < 0.1, `Space: up again (${player.depth.toFixed(2)} m)`);
input.descend = true;
run(2);
check(player.depth > 3, `C: down (${player.depth.toFixed(1)} m)`);
check(run(40, () => player.breath < 0.02), "thirty seconds of breath");
check(run(8, () => player.depth < 0.7), `out of breath, you come up by yourself, C or not ${where()}`);
input.descend = false;
run(4);
check(player.breath === 1, `and catch it (${player.breath.toFixed(2)})`);
start(DROWNED.x + 12, WATER - 0.4, DROWNED.z);
check(go(DROWNED.x + 2.5, DROWNED.z, DROWNED.floor + 1.4) && inZone(p().toArray(), DROWNED_ZONE), `down to the circle on the bed ${where()}`);

// ---- Across ----
start(110, WATER - 0.4, 14);
input.running = false;
strokes = 0;
let t0 = clock;
check(go(ISLE.x - 3.5, ISLE.z - 1, undefined, 40) || p().distanceTo(new THREE.Vector3(ISLE.x, p().y, ISLE.z)) < 5, `to the isle ${where()}`);
check(!player.swimming && p().y - 0.9 > WATER, `and ashore ${where()}`);
if (process.env.ALL) console.log(`     (${((clock - t0) / 1000).toFixed(0)} s, ${strokes} strokes)`);
for (const [name, x, z] of [["east", 172, 0], ["north", 120, -66], ["south", 125, 57]] as const) {
  const ground = bedAt(bed, x, z)!;
  start(x, Math.max(ground + 1, WATER - 0.4), z);
  input.running = true;
  input.yaw = name === "east" ? -Math.PI / 2 : name === "north" ? 0 : Math.PI;
  input.forward = 1;
  player.speedMul = 1.3;
  run(8);
  player.speedMul = 1;
  const [x0, x1, z0, z1] = academy.mere!.area;
  check(p().x > x0 && p().x < x1 && p().z > z0 && p().z < z1 && p().y > -25, `the ${name} end keeps you in ${where()}`);
}

// ---- From high up, and by broom ----
start(100, 6, -30);
run(4);
check(player.swimming && p().y > -25, `off the cliff, into the lake ${where()}`);
start(110, WATER + 6, -10);
player.setBroom(true);
input.pitch = -1.2;
input.forward = 1;
run(4);
check(p().y - 0.9 > WATER - 0.2, `a broom stays over the water ${where()}`);
input.pitch = 0;
input.forward = 0;
player.setBroom(false);
run(2);
check(player.swimming, `getting off it, you don't ${where()}`);
player.setBroom(true);
run(2);
check(!player.swimming && p().y - 0.9 > WATER - 0.2, `back on: up out of the lake ${where()}`);
player.setBroom(false);

// Everywhere, all over: nobody falls through the bed or gets stuck in the air.
let lost = 0;
for (let x = 88; x < 172; x += 7) {
  for (let z = -64; z < 56; z += 9) {
    const ground = bedAt(bed, x, z)!;
    if (ground > WATER + 8 || (x < H.x1 + 1 && z > H.z0 - 2 && z < PIER.z1 + 1)) continue;
    start(x, Math.max(ground + 2, WATER - 0.4), z);
    input.descend = true;
    run(2.5);
    input.descend = false;
    if (p().y < (bedAt(bed, p().x, p().z) ?? -99) + 0.6) {
      lost++;
      console.log(`     fell through at ${x}, ${z}: ${where()}`);
    }
  }
}
check(lost === 0, `the bed is solid everywhere (${lost} holes)`);
check(refused === 0, `the server believes all of it (${refused} moves refused)`);
console.log(failures ? `${failures} failed` : "The lake: all fine.");
process.exit(failures ? 1 : 0);
