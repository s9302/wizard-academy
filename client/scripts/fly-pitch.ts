// Checks the Ditchquid stadium with the game's real physics: everybody spawns
// on clear ground, a rider can cross the pitch and go through every hoop, the
// stands, towers, invisible walls and ceiling stop them, and there's a way
// round behind the stands. And that the crowd stands on something.
//
//   node client/scripts/fly-pitch.ts

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { outside } from "../../shared/src/ditchquid.ts";
import { ditchfield } from "../../shared/src/levels/ditchfield.ts";
import { floorBelow } from "../../shared/src/levels/geometry.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import type { Input } from "../src/Input.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
for (const box of ditchfield.boxes) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  world.createCollider(RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2).setTranslation(...box.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
}
world.step();
const player = new PlayerController(world, ditchfield.killY);
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: true, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeManeuver: () => false };
const DT = 1 / 60;
let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const far = (to: Vec3) => Math.hypot(player.position.x - to[0], player.position.y - to[1], player.position.z - to[2]);
// Look at a spot and fly there. How close it got (m).
function fly(to: Vec3, seconds = 14): number {
  let best = Infinity;
  for (let t = 0; t < seconds && best > 0.5; t += DT) {
    const p = player.position;
    const flat = Math.hypot(to[0] - p.x, to[2] - p.z);
    input.yaw = Math.atan2(-(to[0] - p.x), -(to[2] - p.z));
    input.pitch = Math.atan2(to[1] - p.y, flat);
    input.forward = 1;
    player.step(DT, input as unknown as Input);
    best = Math.min(best, far(to));
  }
  input.forward = 0;
  return best;
}
function from(p: Vec3): void {
  player.setBroom(false);
  player.teleport(...p);
  player.setBroom(true);
}

const { hoops, spawns, bounds, ball } = ditchfield.ditchquid!;
for (const [team, spots] of spawns.entries()) {
  const clear = spots.filter((p) => {
    from(p);
    return fly([p[0], 6, p[2]], 4) < 0.6 && fly([ball[0], ball[1], p[2] / 2]) < 0.6;
  });
  check(clear.length === spots.length, `team ${team}: ${clear.length} of ${spots.length} spawns have a clear way up and to the ball`);
}
for (const h of hoops) {
  const s = Math.sign(h.pos[0]);
  from([h.pos[0] - s * 12, h.pos[1], h.pos[2]]);
  check(fly([h.pos[0] + s * 5, h.pos[1], h.pos[2]], 5) < 0.6, `through the hoop at ${h.pos}`);
}
from([-60, 12, 20]);
const t0 = performance.now();
check(fly([60, 12, -20]) < 0.6, `across the whole pitch (${Math.round(performance.now() - t0)} ms to work out)`);

// Straight at the stands, all the way round: low down nobody gets through.
let through = 0;
for (let i = 0; i < 48; i++) {
  const a = (i / 48) * Math.PI * 2;
  const [x, z] = [Math.cos(a) * 30 + Math.sign(Math.cos(a)) * bounds.half * 0.9, Math.sin(a) * 30];
  from([x, 2.5, z]);
  fly([x + Math.cos(a) * 60, 2.5, z + Math.sin(a) * 60], 4);
  if (outside(bounds, player.position.x, player.position.z).by > 1.2) through++;
}
check(through === 0, `the stands stop you all the way round (${through} gaps)`);
// Over them and between two towers, and round behind; not past the wall.
from([5, 12, 30]);
const tower = ditchfield.props!.filter((p) => p.name?.startsWith("pitchTower") && p.pos[2] > 0 && Math.abs(p.pos[0]) < 40).sort((a, b) => a.pos[0] - b.pos[0]);
const gap = (tower[1].pos[0] + tower[2].pos[0]) / 2;
check(fly([gap, 12, tower[1].pos[2]]) < 0.6 && fly([gap, 4, 63]) < 0.6, "over the stands, between two towers, and down behind them");
check(fly([-60, 4, 61]) < 0.6, "along behind the stands");
fly([-60, 4, 120], 5);
check(player.position.z < 67, `the invisible wall holds (${player.position.z.toFixed(1)})`);
from([0, 30, 0]);
fly([0, 120, 0.1], 8);
check(player.position.y < 58.5, `so does the ceiling (${player.position.y.toFixed(1)})`);
from([tower[1].pos[0], 14, 30]);
fly([tower[1].pos[0], 14, 90], 4);
check(player.position.z < tower[1].pos[2] - 2.5, "a tower stops you");

const solid = ditchfield.boxes;
const off = ditchfield.crowd!.filter((p) => Math.abs((floorBelow(p.pos[0], p.pos[2], p.pos[1] + 0.3, solid) ?? -99) - p.pos[1]) > 0.06);
const adrift = off.filter((p) => p.pos[1] < 19); // (the steps in the towers are only drawn)
check(adrift.length === 0, `${ditchfield.crowd!.length} people watching, ${adrift.length} of them not on a bench${adrift.length ? `: ${JSON.stringify(adrift.slice(0, 3))}` : ""}`);
console.log(failures ? `${failures} failed` : "all good");
process.exit(failures ? 1 : 0);
