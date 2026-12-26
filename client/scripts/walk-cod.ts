// Checks the Call of Duty maps (shared/src/levels/codMaps.ts), as walk-arenas.ts
// does the others: every spawn is open floor and stays put; a walker with the
// game's real movement can follow the bots' way from the first spawn to every
// other spawn and pickup; and spells, floors and people agree on what's solid.
//
//   node client/scripts/walk-cod.ts [mapId]

import RAPIER from "@dimforge/rapier3d-compat";
import "../../server/src/mapFiles.ts";
import { COD_ARENAS } from "../../shared/src/levels/codMaps.ts";
import { floorBelow, lineOfSight, segmentHitsLevel } from "../../shared/src/levels/geometry.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { NavGrid } from "../../server/src/bots/NavGrid.ts";
import { PlayerController } from "../src/PlayerController.ts";
import type { Input } from "../src/Input.ts";
import { addMap } from "../src/levels/mapSolid.ts";

await RAPIER.init();
const DT = 1 / 60;
let failures = 0;
for (const level of COD_ARENAS) {
  if (process.argv[2] && process.argv[2] !== level.id) continue;
  const t0 = performance.now();
  const map = level.boxes[0].solid!;
  const t1 = performance.now();
  const grid = new NavGrid(level);
  const blocks = (to: RAPIER.World): void => level.boxes.slice(1).forEach((b) => void to.createCollider(RAPIER.ColliderDesc.cuboid(b.size[0] / 2, b.size[1] / 2, b.size[2] / 2).setTranslation(...b.pos))); // (round the edge)
  const w = new RAPIER.World({ x: 0, y: -20, z: 0 });
  addMap(w, map);
  const seen = new RAPIER.World({ x: 0, y: 0, z: 0 }); // (what stops spells, some of which doesn't stop people, and the other way round)
  const flags = [map.flags, map.triFlags].map((f) => [f, f.slice()] as const);
  for (const [f] of flags) f.forEach((v, k) => (f[k] = (v & 2) >> 1 | (v & 2)));
  addMap(seen, map);
  blocks(seen);
  for (const [f, was] of flags) f.set(was);
  seen.step();
  blocks(w);
  w.step();
  const t2 = performance.now();
  const problems: string[] = [];
  const still = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: false, consumeJump: () => false, consumeManeuver: () => false, consumeRestart: () => false };
  let why = "";
  const p = new PlayerController(w, level.killY); // (one for everything: they'd bump into each other)
  const at = (): string => p.position.toArray().map((n) => n.toFixed(1)).join(",");
  for (const s of level.spawnPoints!) {
    const floor = grid.floorAt(s[0], s[2]);
    if (!(Math.abs(s[1] - 1 - floor) < 0.06)) problems.push(`spawn ${s}: floor ${floor}`);
    const spells = floorBelow(s[0], s[2], s[1], level.boxes);
    if (spells === null || Math.abs(spells - floor) > 0.12) problems.push(`spawn ${s}: spells land at ${spells}, floor ${floor}`);
    p.teleport(...s);
    for (let t = 0; t < 0.5; t += DT) p.step(DT, still as unknown as Input);
    if (Math.hypot(p.position.x - s[0], p.position.z - s[2]) > 0.3 || p.position.y < s[1] - 0.5) problems.push(`spawn ${s}: pushed to ${at()}`);
  }
const walk = (path: [number, number][], goal: Vec3): boolean => {
  let jump = false;
  const input = { yaw: 0, pitch: 0, forward: 1, strafe: 0, running: true, consumeManeuver: () => false, consumeRestart: () => false, consumeJump: () => (jump ? !(jump = false) : false) };
  const points = [...path, [goal[0], goal[2]] as [number, number]];
  let [i, best, progress, stuck, sideUntil, tries] = [0, Infinity, 0, 0, 0, 0];
  for (let t = 0; t < 90 && i < points.length; t += DT) {
    const g = p.position;
    const [x, z] = points[i];
    const d = Math.hypot(x - g.x, z - g.z);
    if (Math.hypot(g.x - goal[0], g.z - goal[2]) < 1.3 && Math.abs(g.y - goal[1]) < 0.7) return true;
    if (d < 0.45 && i === points.length - 1 && g.y > goal[1] + 0.7 && t < 80) {
      p.step(DT, still as unknown as Input); // (there, but still coming down from a jump)
      continue;
    }
    if (d < 0.45) {
      i++;
      best = Infinity;
      progress = t;
      tries = 0;
      continue;
    }
    input.running = d > 1.5;
    input.yaw = Math.atan2(-(x - g.x), -(z - g.z));
    input.strafe = t < sideUntil ? (stuck % 4 < 2 ? 1 : -1) : 0;
    if (d < best - 0.05) [best, progress] = [d, t];
    else if (t - progress > 0.6) {
      if (++tries > 9) {
        const f = (q: [number, number]) => grid.floorAt(q[0], q[1]);
        const [dx, dz] = [(x - g.x) / d, (z - g.z) / d];
        const hit = w.castShape(g, { x: 0, y: 0, z: 0, w: 1 }, { x: dx, y: 0, z: dz }, new RAPIER.Capsule(0.45, 0.4), 0, 2, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC);
        why = `at ${at()} (floor ${f([g.x, g.z])?.toFixed(2)}) to ${x},${z} (floor ${f([x, z])?.toFixed(2)}): ${hit ? `${["ball", "block", "capsule", "", "", "", "land", "", "", "hull"][hit.collider.shape.type] || hit.collider.shape.type} ${hit.time_of_impact.toFixed(2)} m off, touched ${(hit.witness1.y - g.y + 0.9).toFixed(2)} m up, facing ${hit.normal1.y.toFixed(2)}` : "nothing in the way"}`;
        return false;
      }
      if (++stuck % 2) jump = true;
      else sideUntil = t + 0.4;
      progress = t;
    }
    p.step(DT, input as unknown as Input);
    if (p.fellOut) return false;
  }
  return false;
};
  // Do sight lines and the physics engine see the same walls?
  let [same, odd] = [0, 0];
  for (let i = 0; i < 3000; i++) {
    const [x, z] = grid.randomSpot();
    const eye: Vec3 = [x, grid.floorAt(x, z) + 1.6, z];
    const a = Math.random() * Math.PI * 2;
    const dir = { x: Math.cos(a), y: (Math.random() - 0.4) * 0.5, z: Math.sin(a) };
    const len = Math.hypot(dir.x, dir.y, dir.z);
    const mine = segmentHitsLevel(eye, [eye[0] + (dir.x / len) * 60, eye[1] + (dir.y / len) * 60, eye[2] + (dir.z / len) * 60], level.boxes);
    const theirs = seen.castRay(new RAPIER.Ray({ x: eye[0], y: eye[1], z: eye[2] }, { x: dir.x / len, y: dir.y / len, z: dir.z / len }), 60, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC);
    if (Math.abs((mine ?? 1) * 60 - (theirs?.timeOfImpact ?? 60)) < 0.3) same++;
    else {
      odd++;
      if (process.env.ODD && odd < 14) {
        const q = theirs ? theirs.timeOfImpact : 60;
        const h = theirs?.collider.shape;
        console.log("odd", eye.map((n) => n.toFixed(2)).join(","), "mine", ((mine ?? 1) * 60).toFixed(2), "theirs", q.toFixed(2), h?.type, h && "vertices" in h && h.type === 9 ? (h as RAPIER.ConvexPolyhedron).vertices.length / 3 : "");
      }
    }
  }
  const t3 = performance.now();
  const start = level.spawnPoints![0];
  let ways = 0;
  for (const [what, goal, up] of [...level.spawnPoints!.slice(1).map((s) => ["spawn", s, 1] as const), ...level.pickupSpots!.map((s) => ["pickup", s, 0.9] as const)]) {
    if (!(Math.abs(goal[1] - up - grid.floorAt(goal[0], goal[2])) < 0.06)) problems.push(`${what} ${goal} floats`);
    // From somewhere near rather than right across the map each time.
    const from = [...level.spawnPoints!].filter((s) => s !== goal).sort((a, b) => Math.hypot(a[0] - goal[0], a[2] - goal[2]) - Math.hypot(b[0] - goal[0], b[2] - goal[2]))[0];
    if (!grid.findPath([start[0], start[2]], [goal[0], goal[2]], false)) problems.push(`${what} ${goal}: no way for bots`);
    // (Stuck, they look for another way from where they are, as bots do.)
    let path = grid.findPath([from[0], from[2]], [goal[0], goal[2]], false);
    p.teleport(...from);
    let there = false;
    for (let go = 0; go < 3 && path && !(there = walk(path, goal)); go++) path = grid.findPath([p.position.x, p.position.z], [goal[0], goal[2]], false) ?? path;
    if (there) ways++;
    else problems.push(`${what} ${goal}: ${path ? why : "no way from the nearest"}`);
  }
  // What a bot's look around costs.
  const t4 = performance.now();
  for (let i = 0; i < 2000; i++) {
    const [a, b] = [grid.randomSpot(), grid.randomSpot()];
    lineOfSight([a[0], grid.floorAt(...a) + 1.6, a[1]], [b[0], grid.floorAt(...b) + 1.6, b[1]], level.boxes);
  }
  const t5 = performance.now();
  console.log(`${problems.length ? "FAIL" : "ok  "} ${level.id}: ${map.hulls} solids, ${map.triFlags.length} triangles, ${grid.walkableCount} cells; ${ways} ways walked; sight = physics in ${((same / (same + odd)) * 100).toFixed(1)}%; reading ${(t1 - t0).toFixed(0)} ms, building ${(t2 - t1).toFixed(0)} ms, walking ${(t4 - t3).toFixed(0)} ms, a sight line ${(((t5 - t4) / 2000) * 1000).toFixed(0)} us`);
  for (const x of problems) console.log("     ", x);
  failures += problems.length;
  w.free();
  seen.free();
}

console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
