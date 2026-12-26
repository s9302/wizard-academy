// Does a barrel roll (Q on a broom) get you out of the way? With the game's
// real physics, and the server's own hit test and movement check.
//
//   node client/scripts/roll-check.ts

import RAPIER from "@dimforge/rapier3d-compat";
import { projectileAt, SPELLS, type SpellId } from "../../shared/src/combat.ts";
import { BROOM_ROLL } from "../../shared/src/constants.ts";
import { segmentHitsPlayer } from "../../shared/src/levels/geometry.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { MoveCheck } from "../../server/src/MoveCheck.ts";
import type { Input } from "../src/Input.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 20, 20).setTranslation(2.5, 100, 200)); // a wall, for the last check
world.step();
const player = new PlayerController(world, -100);
let q = false;
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: false, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeManeuver: () => q && !(q = false) };
// (The controller times its poses by the clock: ours runs on physics steps.)
let clock = 1000;
performance.now = () => clock;
const DT = 1 / 60;
const step = () => {
  clock += DT * 1000;
  player.step(DT, input as unknown as Input);
};
const at = (): Vec3 => [player.position.x, player.position.y, player.position.z];
function start(z = 0): void {
  player.setBroom(false);
  player.teleport(0, 100, z);
  player.setBroom(true);
  Object.assign(input, { yaw: 0, forward: 0, strafe: 0, running: false });
  clock += 1000;
}
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

for (const [strafe, yaw, x, z] of [[0, 0, 1, 0], [-0.001, 0, -1, 0], [0, Math.PI / 2, 0, -1]]) {
  start();
  Object.assign(input, { strafe, yaw });
  q = true;
  for (let i = 0; i < 60; i++) step();
  const p = at();
  check(Math.hypot(p[0] - x * BROOM_ROLL, p[2] - z * BROOM_ROLL) < 0.05, `rolled ${p[0].toFixed(2)}, ${p[2].toFixed(2)} m (yaw ${yaw.toFixed(1)}, strafe ${strafe})`);
}

// Someone 20 m ahead shoots right at you; you roll `early` ms before it lands.
function hit(spell: SpellId, early: number | null): boolean {
  start();
  const o: Vec3 = [0, 100, -20];
  // (Aimed a little high, for what gravity takes.)
  const flight = 20 / SPELLS[spell].speed;
  const up = ((SPELLS[spell].gravity ?? 0) * flight * flight) / 2 / 20;
  const d: Vec3 = [0, up / Math.hypot(up, 1), 1 / Math.hypot(up, 1)];
  let last = o;
  for (let t = 0; t < flight + 0.1; t += DT) {
    if (early !== null && t >= flight - early / 1000 && t < flight - early / 1000 + DT) q = true;
    step();
    const to = projectileAt(spell, o, d, t);
    if (segmentHitsPlayer(last, to, at(), SPELLS[spell].radius) !== null) return true;
    last = to;
  }
  return false;
}
for (const spell of ["arrow", "bolt", "holy", "knife", "flame", "fireball"] as SpellId[]) {
  let latest = 0;
  while (latest < 400 && hit(spell, latest)) latest += 10;
  check(hit(spell, null) && latest <= 150, `${spell}: hits if you hover, misses if you roll ${latest} ms before`);
}

// Rolling again and again at full speed is nothing the server objects to.
start();
Object.assign(input, { forward: 1, strafe: 1, running: true });
const guard = new MoveCheck(clock);
guard.broom = true;
let last = at();
let refused = 0;
for (let i = 0; i < 1200; i++) {
  q = true;
  step();
  if (i % 3) continue;
  if (!guard.allow(last, at(), clock)) refused++;
  last = at();
}
check(refused === 0, `20 s of rolls at full speed: ${refused} moves refused`);

start(200);
q = true;
for (let i = 0; i < 60; i++) step();
check(at()[0] > 1 && at()[0] < 1.7, `a wall stops a roll (${at()[0].toFixed(2)} m)`);

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
