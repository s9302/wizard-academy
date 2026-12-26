// The Warden's Vault without a server: can you walk it from end to end, are the
// doors where the walls are, is there room for everybody (you, the chessmen,
// the vials, the birds), and is there always exactly one answer to the riddle?
//
//   node client/scripts/walk-vault.ts

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { NavGrid } from "../../server/src/bots/NavGrid.ts";
import { riddle, WAYS } from "../../server/src/rooms/vials.ts";
import { vault } from "../../shared/src/levels/vault.ts";
import { birdAt, BIRDS, BRIARS, DOOR_HIGH, DOOR_WIDE, EXTRA_PAWNS, squareOf, VAULT_DOORS, VAULT_ENTRY, VAULT_ROOMS, VIALS, WAVES } from "../../shared/src/levels/vaultRules.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import type { Input } from "../src/Input.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const DT = 1 / 60;
const input = { yaw: 0, pitch: 0, forward: 1, strafe: 0, running: true, jump: false, consumeJump: () => input.jump, consumeRestart: () => false, consumeManeuver: () => false };

// shut: the first of the doors that are closed.
function start(shut: number): PlayerController {
  const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  const add = (pos: Vec3, size: Vec3, rot: Vec3 = [0, 0, 0]) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
    world.createCollider(RAPIER.ColliderDesc.cuboid(size[0] / 2, size[1] / 2, size[2] / 2).setTranslation(...pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  };
  for (const b of vault.boxes) add(b.pos, b.size, b.rot);
  VAULT_DOORS.forEach((z, i) => i >= shut && add([0, DOOR_HIGH / 2, z], [DOOR_WIDE, DOOR_HIGH, 0.5]));
  world.step();
  return new PlayerController(world, vault.killY);
}
function go(player: PlayerController, x: number, z: number, seconds = 12): boolean {
  for (let t = 0; t < seconds; t += DT) {
    const p = player.position;
    if (Math.hypot(x - p.x, z - p.z) < 0.4) return true;
    input.yaw = Math.atan2(-(x - p.x), -(z - p.z));
    player.step(DT, input as unknown as Input);
  }
  return false;
}
const way: [number, number][] = [[3, 53], [0, 53], [0, 41], [3, 31.5], [3, 24], [0, 21], [0, 17], [0, -12], [0, -15.5], [-4.4, -18.5], [-4.4, -23], [0, -25], [0, -29], [0, -45], [0, -57]];
{
  const p = start(9);
  p.teleport(0, 1, 60);
  const stuck = way.find(([x, z]) => !go(p, x, z));
  check(!stuck, `from the first room to the throne${stuck ? `: stuck before ${stuck}` : ""}`);
}
VAULT_DOORS.forEach((z, i) => {
  const p = start(i);
  p.teleport(...VAULT_ENTRY[i]);
  input.jump = true;
  // (Straight at the door, and at the wall beside it, jumping.)
  const past = [0, 1.5, -2.5].some((x) => {
    go(p, x, z + 2.4, 6);
    return go(p, x, z - 2, 3) || p.position.z < z - 0.3;
  });
  input.jump = false;
  check(!past, `door ${i + 1} holds when it's shut (you stop at z ${p.position.z.toFixed(2)}, the door's at ${z})`);
});
const grid = new NavGrid(vault);
const spawns = [...vault.spawnPoints!, ...VAULT_ENTRY];
check(spawns.every(([x, , z]) => grid.isWalkable(x, z)), "everybody arrives on clear floor");
check(BRIARS.every(([x, , z]) => grid.isWalkable(x, z)), "room for the briars");
const board = [...WAVES.flat(), ...EXTRA_PAWNS.map(([f, r]) => ["pawn", f, r] as const)].map(([kind, f, r]) => ({ kind, at: squareOf(f, r) }));
const bad = board.filter(({ at: [x, , z] }) => !grid.isWalkable(x, z) || !grid.findPath([x, z], [0, 17], false)?.length);
check(!bad.length, `every chessman can get off its square ${bad.map((b) => b.kind).join(" ")}`);
check(vault.pickupSpots!.every(([x, , z]) => grid.isWalkable(x, z)), `pickups lie where you can get at them ${vault.pickupSpots!.filter(([x, , z]) => !grid.isWalkable(x, z)).join(" | ")}`);
check(!!grid.findPath([0, 60], [0, -57], false)?.length, "bots find the way");
{
  // Each vial: can you stand in front of it?
  const p = start(9);
  const ok = VIALS.at.every(([x, , z]) => {
    p.teleport(0, 1, -15.6);
    return go(p, x, z + 1.35, 6);
  });
  check(ok, "you can stand at every vial");
}
{
  const [x0, x1, z0, z1] = VAULT_ROOMS[1].area;
  let [out, low, fast] = [0, 0, 0];
  for (let t = 1000; t < 1600; t += 0.25) for (let i = 0; i < BIRDS.count; i++) {
    const [x, y, z] = birdAt(i, t);
    if (x < x0 + 0.4 || x > x1 - 0.4 || z < z0 + 0.6 || z > z1 - 0.6 || y < 1 || y > 12.6) out++;
    if (i) continue;
    if (y < 1 + BIRDS.reach) low++;
    const n = birdAt(0, t + 0.1);
    fast = Math.max(fast, Math.hypot(n[0] - x, n[1] - y, n[2] - z) * 10);
  }
  check(out === 0, `the birds keep to their room (${out})`);
  check(low / 2400 > 0.25 && fast < 6, `the one with the key can be caught: in reach from the floor ${((low / 2400) * 100).toFixed(0)}% of the time, ${fast.toFixed(1)} m/s at most`);
}
{
  let [bad, most, least, sum] = [0, 0, 99, 0];
  const where = [0, 0, 0, 0, 0];
  for (let i = 0; i < 3000; i++) {
    const r = riddle();
    if (r.brews.filter((b) => b === "pass").length !== 1 || new Set(r.vials).size !== 5) bad++;
    where[r.brews.indexOf("pass")]++;
    [most, least, sum] = [Math.max(most, r.clues.length), Math.min(least, r.clues.length), sum + r.clues.length];
    if (WAYS.length !== 60) bad++;
  }
  console.log(`     ${least}..${most} clues, ${(sum / 3000).toFixed(1)} on average; the way through is at ${where.join("/")}`);
  const r = riddle();
  console.log(`     e.g. ${r.vials.join(", ")}: ${r.clues.join(" ")} -> ${r.vials[r.brews.indexOf("pass")]}`);
  check(bad === 0 && least >= 2 && most <= 6, "the riddle is always complete, and never a wall of text");
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
