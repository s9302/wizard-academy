// Looks for invisible walls on the Call of Duty maps: from thousands of spots
// (standing, and as high as a broom goes), is there anything to see where you'd be
// stopped? Also the other way round: ground that's drawn, but that you'd fall through.
//
//   node client/scripts/seen-cod.ts [mapId]     (NAMES=folder: which solids, by the converter's lists)

import { readFileSync } from "node:fs";
import RAPIER from "@dimforge/rapier3d-compat";
import { gunzipSync } from "node:zlib";
import { COD_ARENAS } from "../../shared/src/levels/codMaps.ts";
import { NOWHERE, SolidMap } from "../../shared/src/levels/solidMap.ts";
import { addMap } from "../src/levels/mapSolid.ts";

const NEAR = 0.4; // m: something drawn this close to where you're stopped explains it
const MOST = 2.5; // %: more than this is a failure
await RAPIER.init();
let failures = 0;
for (const level of COD_ARENAS) {
  if (process.argv[2] && process.argv[2] !== level.id) continue;
  const file = gunzipSync(readFileSync(new URL(`../../shared/src/levels/packs/${level.pack}.pack`, import.meta.url)));
  const map = new SolidMap(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, true);
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  addMap(world, map);
  world.step();
  const drawn = new RAPIER.World({ x: 0, y: 0, z: 0 });
  for (const part of [map.drawn!, map.soft!]) if (part.index.length) drawn.createCollider(RAPIER.ColliderDesc.trimesh(Float32Array.from(part.pos, (v) => v / 200), part.index));
  for (const [kind, x, y, z, s] of map.head.plants) drawn.createCollider((kind === "bush" ? RAPIER.ColliderDesc.ball(0.8 * s) : RAPIER.ColliderDesc.cylinder(4 * s, 0.4 * s)).setTranslation(x, y + (kind === "bush" ? 0.5 : 4) * s, z));
  for (const l of level.ladders ?? []) drawn.createCollider(RAPIER.ColliderDesc.ball(0.5).setTranslation(...l.pos)), drawn.createCollider(RAPIER.ColliderDesc.cylinder(l.height / 2, 0.6).setTranslation(l.pos[0], l.pos[1] + l.height / 2, l.pos[2]));
  drawn.step();
  const seen = (p: { x: number; y: number; z: number }): boolean => {
    const q = drawn.projectPoint(p, false);
    return !!q && Math.hypot(q.point.x - p.x, q.point.y - p.y, q.point.z - p.z) < NEAR;
  };
  const { cols, rows, x: x0, z: z0 } = map.head.nav;
  const spots: [number, number, number][] = [];
  for (let i = 0; i < cols * rows; i++) if (map.navFloor[i] !== NOWHERE) spots.push([x0 + ((i % cols) + 0.5) * 0.5, map.navFloor[i] / 200, z0 + (Math.floor(i / cols) + 0.5) * 0.5]);
  const names: string[] | null = process.env.NAMES ? JSON.parse(readFileSync(`${process.env.NAMES}/${level.id}.names.json`, "utf8")) : null;
  const by = new Map<string, number>();
  const count = (heights: number[], reach: number): string => {
    let [stops, unseen] = [0, 0];
    const bad = new Set<number>();
    const step = Math.max(1, Math.floor(spots.length / 5000));
    let looked = 0;
    for (let s = 0; s < spots.length; s += step, looked++) {
      const [x, y, z] = spots[s];
      for (const h of heights) for (let d = 0; d < 8; d++) {
        const a = (d + 0.5) * (Math.PI / 4);
        const hit = world.castRay(new RAPIER.Ray({ x, y: y + h, z }, { x: Math.cos(a), y: 0, z: Math.sin(a) }), reach, true);
        if (!hit || hit.timeOfImpact < 0.01) continue; // (in the middle of a roof, say)
        stops++;
        const at = { x: x + Math.cos(a) * hit.timeOfImpact, y: y + h, z: z + Math.sin(a) * hit.timeOfImpact };
        if (Math.abs(at.x) > level.boxes[0].size[0] / 2 - 0.6 || Math.abs(at.z) > level.boxes[0].size[2] / 2 - 0.6 || seen(at)) continue;
        unseen++;
        bad.add(s);
        if (names) {
          const c = Math.max(-1, map.hullAt(at.x, at.y, at.z));
          const n = c < 0 ? "(a triangle)" : names[c];
          by.set(n, (by.get(n) ?? 0) + 1);
        }
        if (process.env.WHERE && Math.random() < 0.002) console.log("  ", [x, y + h, z].map((v) => +v.toFixed(1)).join(","), "->", Object.values(at).map((v) => +v.toFixed(1)).join(","));
      }
    }
    const share = (100 * unseen) / Math.max(1, stops);
    if (share > MOST) failures++;
    return `${share.toFixed(1)}% of what stops you can't be seen (one within ${reach} m of ${((100 * bad.size) / looked).toFixed(0)}% of spots)`;
  };
  const feet = count([0.6, 1.1, 1.6], 6);
  const air = count([4, 7, 10], 10);
  // Ground that's drawn, but isn't there.
  let [ground, holes] = [0, 0];
  const [hx, hz] = [level.boxes[0].size[0] / 2 - 1, level.boxes[0].size[2] / 2 - 1];
  for (let x = -hx; x < hx; x += 0.9) for (let z = -hz; z < hz; z += 0.9) {
    const down = (w: RAPIER.World): number => w.castRay(new RAPIER.Ray({ x, y: 60, z }, { x: 0, y: -1, z: 0 }), 200, true)?.timeOfImpact ?? 999;
    if (down(drawn) > 998) continue;
    ground++;
    if (down(world) > 998) {
      holes++;
      if (process.env.WHERE && Math.random() < 0.01) console.log("   hole", x.toFixed(1), z.toFixed(1));
    }
  }
  const hole = (100 * holes) / ground;
  if (hole > 0.2) failures++;
  console.log(`${level.id}: on foot ${feet}; in the air ${air}; ${hole.toFixed(1)}% of the ground has nothing under it`);
  if (names) console.log("   ", [...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map((x) => x.join(" ")).join(", "));
  world.free();
  drawn.free();
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
