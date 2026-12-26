// Goes through Gryffindor's test of courage with the game's real physics (Rapier,
// no rendering), the right way and every wrong one: across the steps nobody
// sees, through the walls of flame, off the plank, up into the common room, on
// to the beds and the balcony. And: who fell, who dawdled, who came on a broom.
//
//   node client/scripts/walk-lion.ts

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { academy } from "../../shared/src/levels/academy.ts";
import { LION, LION_DORMS } from "../../shared/src/levels/academyLion.ts";
import { wingSpot } from "../../shared/src/levels/academyDorms.ts";
import { type From, inRoom, RIDE } from "../../shared/src/levels/courage.ts";
import { onPad } from "../../shared/src/levels/types.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { MoveCheck } from "../../server/src/MoveCheck.ts";
import { CourageKeeper } from "../../server/src/rooms/Courage.ts";
import type { Input } from "../src/Input.ts";
import { Courage } from "../src/levels/Courage.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
for (const box of academy.boxes) {
  if (box.gate) continue;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  world.createCollider(RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2).setTranslation(...box.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
}
const def = academy.courage!;
const FEET = 0.9;
const DT = 1 / 60;
const LEDGE = LION.ledge;
const FAR = LION.far;
const FLOOR = LION.floor;
let failures = 0;
const check = (what: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  if (!ok || process.env.ALL) console.log(`${ok ? "ok  " : "FAIL"} ${what}${!ok && detail ? `: ${detail}` : ""}`);
};

const log: string[] = [];
const test = new Courage(world, def, {
  caught: (how) => log.push(`caught ${how}`),
  landed: (how, first) => log.push(`landed ${how}${first ? " first" : ""}`),
  blown: () => log.push("blown"),
  grounded: () => log.push("no brooms"),
}, false);
world.step();
const player = new PlayerController(world, academy.killY);
let jump = false;
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: false, ascend: false, descend: false, crouch: false, consumeJump: () => jump && !(jump = false), consumeManeuver: () => false };

// The server, listening in: every third step it hears where you are.
const said: string[] = [];
const server = { conn: { id: 1, name: "Test" }, p: [0, 0, 0] as Vec3, air: false, broom: false, moveCheck: new MoveCheck(0) };
const keeper = new CourageKeeper(def, (m) => said.push(m.t));
let clock = 0;
let turn = 0;
let refused = 0;
function tick(): void {
  if (!test.step(DT, player)) player.step(DT, input as unknown as Input);
  clock += DT * 1000;
  if (turn++ % 3) return;
  const p = player.position.toArray() as Vec3;
  server.moveCheck.broom = player.broom;
  if (!server.moveCheck.allow(server.p, p, clock)) refused++;
  Object.assign(server, { p, air: player.airborne, broom: player.broom });
  keeper.moved(server as never, clock);
}
const run = (seconds: number) => {
  for (let t = 0; t < seconds; t += DT) tick();
};
const feet = () => player.position.y - FEET;
const where = () => `at (${(player.position.x - LION.x).toFixed(2)}, ${feet().toFixed(2)}, ${(player.position.z - LION.z).toFixed(2)}) from the tower's middle; ${log.join(", ")}; server: ${said.join(", ")}`;
function start([x, y, z]: Vec3): void {
  test.letGo();
  player.setBroom(false);
  player.teleport(x, y + FEET + 0.03, z);
  server.p = player.position.toArray() as Vec3;
  server.moveCheck.reset(clock);
  input.forward = 0;
  input.running = false;
  run(0.3);
  log.length = said.length = 0;
}
// Walks there. False: it didn't get there (or something else happened first).
function walk(x: number, z: number, seconds = 8): boolean {
  const seen = log.length;
  for (let t = 0; t < seconds; t += DT) {
    const p = player.position;
    if (Math.hypot(x - p.x, z - p.z) < 0.3) break;
    input.yaw = Math.atan2(-(x - p.x), -(z - p.z));
    input.forward = 1;
    tick();
    if (log.length > seen) break;
  }
  input.forward = 0;
  return Math.hypot(x - player.position.x, z - player.position.z) < 0.5;
}
const X = (u: number) => LION.x + u;
const Z = (w: number) => LION.z + w;
const bridge = def.gates[0].pos[0];
const far = [X(5), Z(4.8)] as const;
const plank = [X(3.2), Z(-3.2)] as const;
const tip = [X(1.3), Z(-1.3)] as const;
const pad = (i: (t: { pos: Vec3; to: Vec3 }) => boolean) => academy.teleporters!.find(i)!;

// ---- In ----
const throat = pad((t) => Math.abs(t.to[1] - 1 - LEDGE) < 0.1);
start([LION.x, 0, -17]);
check("you can walk into the lion's throat, onto its pad", walk(throat.pos[0], throat.pos[2]) && onPad(player.position.toArray() as Vec3, throat.pos, 0.9), where());
start([throat.to[0], LEDGE, throat.to[2]]);
check("it leads to the ledge over the pit", Math.abs(feet() - LEDGE) < 0.05 && !test.riding, where());
const out = pad((t) => Math.abs(t.pos[1] - LEDGE) < 0.1);
check("the sensible way out is in reach", walk(out.pos[0], out.pos[2]), where());

// ---- The right way ----
start(def.start);
let ok = true;
for (const [i, [x, y, z]] of def.stones.entries()) {
  ok &&= walk(x, z);
  check(`step ${i + 1} holds you`, ok && Math.abs(feet() - y) < 0.1, where());
  check(`step ${i + 1} shows itself, and so does the next, not the ones beyond`, test.steps[i] > 0.9 && (i > 4 || test.steps[i + 2] < 0.35), test.steps.map((s) => s.toFixed(2)).join(" "));
}
check("the far ledge", walk(...far) && Math.abs(feet() - FAR) < 0.05, where());
check("lined up for the bridge", walk(bridge, Z(3.6)), where());
check("through all three walls of flame at a walk", walk(bridge, Z(-4)) && !log.length, where());
check("onto the plank", walk(...plank) && walk(...tip) && Math.abs(feet() - FAR) < 0.1, where());
walk(X(-1), Z(1), 3);
for (let t = 0; t < 1.5 && !log.length; t += DT) tick();
check("a leap", log[0] === "caught leap", where());
let high = 0;
for (let t = 0; t < RIDE.leap + 0.6; t += DT) {
  tick();
  high = Math.max(high, feet());
}
check("the fire carries you up through the hearth and sets you down beside it", log[1] === "landed leap first" && Math.abs(feet() - FLOOR) < 0.06 && inRoom(player.position.toArray() as Vec3, def) && high > FLOOR + 1.5, where());
check("everyone hears the lion", said.join() === "leap,announce", said.join());
check("now you're brave", test.brave);

// ---- The common room ----
const room = player.position.toArray();
for (const [name, spot] of Object.entries({ balcony: [0, 7.6], stairs: [-6, 5.8], sofa: [1.9, -3.9], roll: [4.9, -3.7], table: [4.2, 1.1] } as Record<string, [number, number]>)) {
  start([room[0], FLOOR, room[2]]);
  // (Round the hearth, not through it.)
  const [u, w] = spot;
  const round: [number, number][] = w < 0 ? [[2.75, 2.2], [2.75, -1], ...(name === "roll" ? [[4.4, -2.5] as [number, number]] : [])] : name === "stairs" ? [[-1.4, 4.4], [-4.6, 5.8]] : [];
  if (name === "table") round.push([2.2, 4.1], [4.3, 3.6]);
  check(`from the hearth to the ${name}`, [...round, spot].every(([a, b]) => walk(X(a), Z(b))) && Math.abs(feet() - FLOOR) < 0.1 && !test.riding, where());
  if (name === "balcony") {
    check("out on the balcony", walk(X(0), Z(9.6)) && Math.abs(feet() - FLOOR) < 0.1, where());
    walk(X(0), Z(14), 1.5);
    check("its rail keeps you from walking off", feet() > FLOOR - 0.1, where());
  }
  if (name === "stairs") {
    check("up to the gallery", walk(X(-6), Z(-1.3)) && walk(X(-4.6), Z(-1.7)) && Math.abs(feet() - LION.gallery) < 0.1, where());
    check("all round the gallery", [[-4.1, -4], [4.2, -4.1], [4.1, 5.9]].every(([u, w]) => walk(X(u), Z(w))) && Math.abs(feet() - LION.gallery) < 0.1, where());
    // From there into the girls' dormitory, and round to the boys'.
    const around: Record<string, [number, number][]> = { girls: [[4.6, 0]], boys: [[4.2, -4.1], [-4.1, -4.1], [-4.6, LION_DORMS[0].z + LION_DORMS[0].door - LION.z]] };
    for (const d of [...LION_DORMS].reverse()) {
      const spots = [[d.door, -1], [d.door, 1.1], [0, 1.6], [0, 6.6], [1.6, 7.4], [0, 6.4], [0, 1.6], [d.door, 1.1], [d.door, -1.8]].map(([u, v]) => wingSpot(d, u, v));
      check(`into the ${d.dorm}' dormitory and out again`, around[d.dorm].every(([u, w]) => walk(X(u), Z(w))) && spots.every(([x, z]) => walk(x, z)) && Math.abs(feet() - LION.gallery) < 0.1, where());
    }
  }
}
const down = pad((t) => Math.abs(t.pos[1] - FLOOR - 0.05) < 0.02 && Math.abs(t.pos[0] - LION.x) < 7.5 && Math.abs(t.pos[2] - LION.z) < 7.5);
start([room[0], FLOOR, room[2]]);
check("the way down is in reach", walk(X(2.2), Z(4.1)) && walk(down.pos[0], down.pos[2]), where());

// Back in from the room: up again, but no roar.
start([room[0], FLOOR, room[2]]);
input.running = true;
input.yaw = Math.atan2(-(LION.x - room[0]), -(LION.z - room[2]));
input.forward = 1;
run(0.12);
jump = true;
for (let t = 0; t < 2.5 && !log.length; t += DT) {
  tick();
  if (Math.hypot(player.position.x - LION.x, player.position.z - LION.z) < 0.8) input.forward = 0;
}
input.forward = 0;
run(RIDE.leap + 0.5);
check("jump into the hearth and it brings you back", log.join() === "caught leap,landed leap" && Math.abs(feet() - FLOOR) < 0.06, where());
check("the lion doesn't roar for that", said.length === 0, said.join());

// ---- The wrong ways ----
const falls = (name: string, from: Vec3, to: [number, number]) => {
  start(from);
  walk(...to, 3);
  run(RIDE.fall + 1.5);
  const [x, y, z] = def.start;
  check(`${name}: thrown back to where you began`, log.join() === "caught fall,landed fall" && Math.hypot(player.position.x - x, feet() - y, player.position.z - z) < 0.15 && said.length === 0, where());
};
falls("off the first ledge", def.start, [X(-4.4), Z(-1)]);
falls("off the fourth step", def.stones[3], [X(0.5), Z(-3)]);
falls("off the far ledge", [far[0], FAR, far[1]], [X(3.65), Z(1.5)]);
falls("off the bridge", [bridge, FAR, Z(3.2)], [X(2), Z(0.9)]);

// Stopping in front of a wall of flame.
for (const [i, gate] of def.gates.entries()) {
  start([bridge, FAR, gate.pos[2] + 1]);
  log.length = 0;
  run(1.2);
  check(`stop in front of wall ${i + 1} and it blows you back`, log[0] === "blown" && player.position.z > gate.pos[2] + 1.6 && Math.abs(feet() - FAR) < 0.1, where());
}
// (Coming the other way they let you by.)
start([bridge, FAR, Z(-3.6)]);
check("and back over the bridge", walk(bridge, Z(3.8)) && !log.length, where());

// A broom in the pit.
start([far[0], FAR, far[1]]);
player.setBroom(true);
run(0.1);
check("no brooms in the pit", !player.broom && log[0] === "no brooms", where());

// ---- Not brave yet: fire in the mouth and the niche ----
const shy = new RAPIER.World({ x: 0, y: -20, z: 0 });
for (const brave of [false, true]) {
  const t = new Courage(shy, def, { caught() {}, landed() {}, blown() {}, grounded() {} }, brave);
  shy.step();
  for (const { pos, yaw } of def.barred) {
    const ray = new RAPIER.Ray({ x: pos[0] - 2 * Math.sin(yaw), y: pos[1] + 1, z: pos[2] - 2 * Math.cos(yaw) }, { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) });
    const hit = shy.castRay(ray, 4, true);
    check(`${brave ? "no " : ""}fire across the way in at (${pos.map((v) => v.toFixed(1)).join(", ")})`, !!hit === !brave);
  }
  for (const c of (t as unknown as { bars: RAPIER.Collider[] }).bars) shy.removeCollider(c, false);
}
const niche = pad((t) => Math.abs(t.to[1] - 1 - FLOOR) < 0.1 && t.pos[1] < 1);
start([LION.x, 0, Z(5.4)]);
check("once you're brave, the little door is open", walk(LION.x, Z(3)) && walk(niche.pos[0], niche.pos[2]), where());
start([niche.to[0], FLOOR, niche.to[2]]);
check("and leads to the common room", Math.abs(feet() - FLOOR) < 0.06 && walk(X(1), Z(4.3)), where());

check("the server never had anything against how you moved", refused === 0, `${refused} moves refused`);
console.log(failures ? `${failures} failed` : "walk-lion: all good");
process.exit(failures ? 1 : 0);
