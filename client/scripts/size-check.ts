// Small and big people take up as much room as they look like, with the game's
// real physics (Rapier, no rendering): what they fit under and through, growing
// where there's no room, and walking about the castle at either size.
//
//   node client/scripts/size-check.ts [room|small|big]     (all of it takes 90 s; the parts can run side by side)

import RAPIER from "@dimforge/rapier3d-compat";
import { MoveCheck } from "../../server/src/MoveCheck.ts";
import { CHARM_SIZE } from "../../shared/src/charms.ts";
import { academy } from "../../shared/src/levels/academy.ts";
import { WATER } from "../../shared/src/levels/academyMere.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import type { Input } from "../src/Input.ts";
import { PlayerController } from "../src/PlayerController.ts";
import { castleWorld } from "./npcWorld.ts";

const SMALL = CHARM_SIZE.dwindle!;
const BIG = CHARM_SIZE.loom!;
const DT = 1 / 60;
const only = process.argv[2];
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: false, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeManeuver: () => false };
const run = (p: PlayerController, seconds: number, forward = 0) => {
  input.forward = forward;
  for (let t = 0; t < seconds; t += DT) p.step(DT, input as unknown as Input);
};
const feet = (p: PlayerController) => p.position.y - 0.9;

// A room of our own: a floor, and blocks (middle, size). You walk toward -z.
function room(...blocks: [Vec3, Vec3][]): PlayerController {
  const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  for (const [at, size] of [[[0, -0.5, 0], [60, 1, 60]] as [Vec3, Vec3], ...blocks]) world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...at));
  world.step();
  const p = new PlayerController(world, -30);
  p.teleport(0, 0.92, 0);
  return p;
}
const lintel = (under: number): [Vec3, Vec3] => [[0, under + 2, -3], [10, 4, 1]];
const gap = (wide: number): [Vec3, Vec3][] => [-1, 1].map((s) => [[s * (wide / 2 + 3), 3, -3], [6, 6, 1]]);
const passes = (size: number, blocks: [Vec3, Vec3][], crouch = false): boolean => {
  const p = room(...blocks);
  p.wantedSize = size;
  input.crouch = crouch;
  run(p, 1.5);
  run(p, 4, 1);
  input.crouch = false;
  return p.position.z < -5;
};
if (!only || only === "room") rooms();
function rooms(): void {
for (const [size, name] of [[SMALL, "small"], [1, "usual"], [BIG, "big"]] as const) {
  const [tall, wide] = [1.8 * size, 0.7 * size];
  check(passes(size, [lintel(tall + 0.1)]) && !passes(size, [lintel(tall - 0.1)]), `${name}: ${tall.toFixed(2)} m tall`);
  check(passes(size, gap(wide + 0.12)) && !passes(size, gap(wide - 0.08)), `${name}: ${wide.toFixed(2)} m wide`);
  check(passes(size, [lintel(1.2 * size + 0.1)], true) && !passes(size, [lintel(1.2 * size - 0.1)], true), `${name}: ${(1.2 * size).toFixed(2)} m tall, crouching`);
  const p = room();
  p.wantedSize = size;
  run(p, 2);
  check(p.size === size && p.isGrounded && Math.abs(feet(p) - 0.02) < 0.03, `${name}: feet on the floor (${feet(p).toFixed(3)})`);
}

// Growing where there's no room.
{
  const p = room([[0, 2.95, 0], [4, 4, 4]]); // a table 0.95 m high
  p.teleport(0, 0.92, 6);
  p.wantedSize = SMALL;
  run(p, 1.5);
  run(p, 1.7, 1);
  const under = p.position.z;
  p.wantedSize = 1;
  run(p, 2);
  check(Math.abs(under) < 1.9 && p.size > SMALL && p.size * 1.8 < 0.95, `under a table when it wears off: stays ${(p.size * 1.8).toFixed(2)} m tall`);
  run(p, 2, 1);
  check(p.size === 1 && p.position.z < -2, "and your own size again once you're out");
}
{
  const p = room([[0.87, 2, 0], [1, 4, 8]], [[0, 2, 0.87], [8, 4, 1]]); // in a corner
  p.wantedSize = BIG;
  run(p, 1.5);
  check(p.size === BIG && p.position.x < -0.18 && p.position.z < -0.18, `growing in a corner moves you out of it (${p.position.x.toFixed(2)}, ${p.position.z.toFixed(2)})`);
}
{
  const p = room([[0.95, 2, 0], [1, 4, 20]], [[-0.95, 2, 0], [1, 4, 20]]); // 0.9 m wide
  p.wantedSize = BIG;
  run(p, 1.5);
  check(p.size > 1.1 && p.size * 0.7 < 0.92, `in a narrow passage you grow as wide as it is (${(p.size * 0.7).toFixed(2)} m)`);
  const z = p.position.z;
  run(p, 1, 1);
  check(p.position.z < z - 2, "and can still walk");
}
{
  const p = room([[20, 3.9, 0], [6, 4, 6]]); // 1.9 m high in there
  p.wantedSize = BIG;
  run(p, 1.5);
  p.teleport(20, 0.92, 0);
  run(p, 1);
  check(p.size < 1.07 && p.isGrounded, `put somewhere too low: ${(p.size * 1.8).toFixed(2)} m tall`);
}

}

// The castle, from every place its people walk to and all over the grounds.
const world = castleWorld();
for (const [size, name] of [[SMALL, "small"], [BIG, "big"]] as const) {
  if (only && only !== name) continue;
  const p = new PlayerController(world, academy.killY);
  p.ladders = academy.ladders ?? [];
  p.mere = academy.mere;
  let [out, refused, stuck, slow, starts] = [0, 0, 0, 0, 0];
  const server = new MoveCheck(0);
  let clock = 0;
  let turn = 1;
  const spots: Vec3[] = [academy.spawn, ...(academy.secrets ?? []).flatMap((s) => s.zones.map((z) => [(z.min[0] + z.max[0]) / 2, z.min[1] + 1.2, (z.min[2] + z.max[2]) / 2] as Vec3)), ...(academy.portals ?? []).map((q) => [q.pos[0] - Math.sin(q.yaw) * 3.5, q.pos[1] + 1, q.pos[2] - Math.cos(q.yaw) * 3.5] as Vec3)];
  for (const at of spots) {
    starts++;
    p.wantedSize = 1;
    p.size = 1;
    p.teleport(...at);
    run(p, 0.3);
    p.wantedSize = size;
    server.reset(clock);
    let told = p.position.toArray() as Vec3;
    let far = 0;
    for (let i = 0; i < 60 * 25; i++) {
      if (i % 90 === 0) input.yaw = (turn = (turn * 16807) % 2147483647) / 341782637;
      input.forward = 1;
      input.running = i % 400 > 200;
      p.step(DT, input as unknown as Input);
      clock += DT * 1000;
      far = Math.max(far, Math.hypot(p.position.x - at[0], p.position.z - at[2]));
      if (i % 3 === 0) {
        const now = p.position.toArray() as Vec3;
        if (!server.allow(told, now, clock)) refused++;
        told = now;
      }
    }
    if (p.fellOut || p.position.y < WATER - 30) out++;
    if (far < 0.5) stuck++, console.log("     stuck at", at.map((v) => v.toFixed(1)).join(", "), "size", p.size.toFixed(2));
    if (p.size !== size) slow++;
    p.wantedSize = 1;
    run(p, 1);
  }
  check(!out && !refused, `${name}, wandering from ${starts} places: ${out} fell out of the world, ${refused} moves refused by the server`);
  console.log(`     ${stuck} stuck, ${slow} not that size at the end (no room)`);
}
// The lake: afloat with your head out, at any size.
for (const size of only && only !== "room" ? [] : [SMALL, 1, BIG]) {
  const p = new PlayerController(world, academy.killY);
  p.mere = academy.mere;
  p.teleport(105 + 4 * size, WATER + 1, 40); // (deep enough for all of them)
  p.wantedSize = size;
  run(p, 6);
  const eyes = feet(p) + 1.6 * size - WATER;
  check(p.swimming && p.size === size && eyes > 0.05 && eyes < 0.5 && Math.abs(p.velocity.y) < 0.02, `size ${size}: floats, eyes ${eyes.toFixed(2)} m above the water`);
}
console.log(failures ? `${failures} failed` : "all good");
process.exit(failures ? 1 : 0);
