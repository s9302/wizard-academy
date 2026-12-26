// Swims in the battle royale arenas with water in them (arenas4.ts), with the
// game's real movement (Rapier, no rendering), and the server's speed check:
//  - to every pickup under water, from the nearest air, round whatever's in the
//    way, and back up, on one breath;
//  - up every ladder and ramp out of the water;
//  - from anywhere in the water there's a way out for the bots.
//
//   node client/scripts/swim-arenas.ts [arenaId]

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { NavGrid } from "../../server/src/bots/NavGrid.ts";
import { MoveCheck } from "../../server/src/MoveCheck.ts";
import { WATER_ARENAS } from "../../shared/src/levels/arenas4.ts";
import { AFLOAT, type Level } from "../../shared/src/levels/types.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import type { Input } from "../src/Input.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
const DT = 1 / 60;
let failures = 0;

for (const level of WATER_ARENAS) {
  if (process.argv[2] && level.id !== process.argv[2]) continue;
  let bad = 0;
  const fail = (what: string) => {
    console.log(`FAIL ${level.id}: ${what}`);
    bad++;
  };
  const mere = level.mere!;
  const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  for (const b of level.boxes) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(b.rot ?? [0, 0, 0])));
    world.createCollider(RAPIER.ColliderDesc.cuboid(b.size[0] / 2, b.size[1] / 2, b.size[2] / 2).setTranslation(...b.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  }
  world.step();

  // The water in cubes: which of them somebody fits in.
  const S = 0.5;
  const [x0, x1, z0, z1] = mere.area;
  const y0 = Math.min(...level.boxes.map((b) => b.pos[1] + b.size[1] / 2)) + 0.95; // (the bed)
  const [nx, nz] = [Math.floor((x1 - x0) / S), Math.floor((z1 - z0) / S)];
  const surface = mere.y - AFLOAT; // how high you are, afloat
  const ny = Math.floor((surface - y0) / S) + 1;
  const at = (i: number): Vec3 => [x0 + ((i % nx) + 0.5) * S, y0 + Math.floor(i / (nx * nz)) * S, z0 + (Math.floor((i % (nx * nz)) / nx) + 0.5) * S];
  const cell = (p: Vec3) => {
    const [i, k, j] = [Math.floor((p[0] - x0) / S), Math.floor((p[2] - z0) / S), Math.max(0, Math.round((p[1] - y0) / S))];
    return i < 0 || k < 0 || i >= nx || k >= nz || j >= ny ? -1 : j * nx * nz + k * nx + i;
  };
  const body = new RAPIER.Capsule(0.5, 0.42);
  const free = new Uint8Array(nx * ny * nz);
  for (let i = 0; i < free.length; i++) {
    const [x, y, z] = at(i);
    free[i] = world.intersectionWithShape({ x, y, z }, { x: 0, y: 0, z: 0, w: 1 }, body) ? 0 : 1;
  }
  const next = (i: number): number[] => {
    const [a, k, j] = [i % nx, Math.floor((i % (nx * nz)) / nx), Math.floor(i / (nx * nz))];
    return [a > 0 && i - 1, a < nx - 1 && i + 1, k > 0 && i - nx, k < nz - 1 && i + nx, j > 0 && i - nx * nz, j < ny - 1 && i + nx * nz].filter((n): n is number => n !== false && free[n] === 1);
  };
  // From every place with your head out, down.
  const from = new Int32Array(free.length).fill(-2);
  let edge: number[] = [];
  for (let i = nx * nz * (ny - 1); i < free.length; i++) if (free[i]) edge.push(i), (from[i] = -1);
  let pocket = free.reduce((n, f) => n + f, 0) - edge.length;
  while (edge.length) {
    const more: number[] = [];
    for (const i of edge) for (const n of next(i)) if (from[n] === -2) (from[n] = i), more.push(n), pocket--;
    edge = more;
  }
  if (pocket > 0) console.log(`     ${level.id}: ${pocket} cubes of water you can't swim to (shut in)`);

  // Somebody to swim.
  const player = new PlayerController(world, level.killY);
  player.ladders = level.ladders ?? [];
  player.mere = mere;
  const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: true, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeManeuver: () => false };
  const server = new MoveCheck(0);
  let [clock, frame, refused] = [0, 0, 0];
  let told: Vec3 = [0, 0, 0];
  const p = () => player.position;
  const where = () => p().toArray().map((n) => n.toFixed(1)).join(", ");
  const tick = () => {
    player.step(DT, input as unknown as Input);
    clock += DT * 1000;
    if (++frame % 3) return;
    const now = p().toArray() as Vec3;
    if (!server.allow(told, now, clock)) refused++;
    told = now;
  };
  const put = (v: Vec3) => {
    Object.assign(input, { forward: 0, pitch: 0 });
    // (Twice: the first time you still have the speed you came with.)
    for (const settle of [60, 20]) {
      player.teleport(...v);
      player.breath = 1;
      told = v;
      server.reset(clock);
      for (let i = 0; i < settle; i++) tick();
    }
  };
  const go = (v: Vec3, near: number): boolean => {
    input.forward = 1;
    for (let t = 0; t < 6; t += DT) {
      const [dx, dy, dz] = [v[0] - p().x, v[1] - p().y, v[2] - p().z];
      if (Math.hypot(dx, dy, dz) < near) return true;
      input.yaw = Math.atan2(-dx, -dz);
      input.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      tick();
    }
    return false;
  };

  const below = level.pickupSpots!.filter((pk) => pk[1] - 0.9 < mere.y - 1);
  const breaths: string[] = [];
  player.ladders = []; // (not up one on the way down)
  for (const pk of below) {
    // (Its cube, or one beside it that somebody fits in.)
    const around = [0, S, -S].flatMap((dx) => [0, S, -S].map((dz) => cell([pk[0] + dx, pk[1] + 0.1, pk[2] + dz]))).flatMap((i) => (i < 0 ? [] : [i, i + nx * nz]));
    const c = around.find((i) => i >= 0 && from[i] !== -2);
    if (c === undefined) {
      fail(`pickup ${pk}: no way to swim there`);
      continue;
    }
    const way: Vec3[] = [];
    for (let i = c; i >= 0; i = from[i]) way.push(at(i));
    put(way.at(-1)!);
    const began = clock;
    const down = [...way].reverse().every((v) => go(v, 0.4)) && go(pk, 0.9);
    if (!down) fail(`pickup ${pk}: stuck at ${where()} on the way down`);
    else if (!way.every((v) => go(v, 0.4))) fail(`pickup ${pk}: stuck at ${where()} on the way up`);
    else if (player.breath < 0.25) fail(`pickup ${pk}: only ${Math.round(player.breath * 100)}% of your breath left`);
    breaths.push(`${((clock - began) / 1000).toFixed(0)} s`);
  }

  // Out, by every ladder that starts in the water.
  let ladders = 0;
  player.ladders = level.ladders ?? [];
  for (const l of level.ladders ?? []) {
    if (l.pos[1] > mere.y) continue;
    ladders++;
    const [ox, oz] = [Math.sin(l.yaw), Math.cos(l.yaw)];
    put([l.pos[0] + ox * 2, surface, l.pos[2] + oz * 2]);
    Object.assign(input, { yaw: l.yaw, pitch: 0, forward: 1 });
    const top = l.pos[1] + l.height;
    let out = false;
    for (let t = 0; t < 12 && !out; t += DT) {
      if (!player.swimming && !player.ladder && p().y - 0.9 > top) input.forward = 0; // (you're up: don't run on over the far side)
      tick();
      out = player.isGrounded && !player.ladder && !player.swimming && p().y - 0.9 > top - 1.5;
    }
    if (!out) fail(`ladder at ${l.pos}: ended up at ${where()} (its top: ${top})`);
  }

  // The bots' own idea of it: from any water to the first spawn.
  const grid = new NavGrid(level);
  const home = level.spawnPoints![0];
  let [lost, wet] = [0, 0];
  for (let i = 0; i < nx * nz; i += 7) {
    const [x, , z] = at(i);
    if (!grid.isWater(x, z)) continue;
    wet++;
    const end = grid.findPath([x, z], [home[0], home[2]])?.at(-1);
    if (!end || Math.hypot(end[0] - home[0], end[1] - home[2]) > 1.5) {
      if (!lost++) fail(`no way out of the water for bots at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  if (refused) fail(`the server's speed check refused ${refused} steps`);
  console.log(`${bad ? "FAIL" : "ok  "} ${level.id}: ${below.length} pickups under water (there and back: ${breaths.join(", ")}), ${ladders} ladders, ${wet} places to get out from`);
  failures += bad;
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
