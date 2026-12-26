// Looks for walls you can see through on the Call of Duty maps: solid, but not
// drawn, or drawn only on the side facing away from you (walls have one side).
//
//   node client/scripts/through-cod.ts [mapId]     (PACKS=folder: other packs than the game's; WHERE=1: some places)

import { existsSync, readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { COD_ARENAS } from "../../shared/src/levels/codMaps.ts";
import { NOWHERE, SolidMap } from "../../shared/src/levels/solidMap.ts";

const MOST = 1.5; // %
let failures = 0;
for (const level of COD_ARENAS) {
  if (process.argv[2] && process.argv[2] !== level.id) continue;
  const mine = `${process.env.PACKS}/${level.pack}.pack`;
  const file = gunzipSync(readFileSync(existsSync(mine) ? mine : new URL(`../../shared/src/levels/packs/${level.pack}.pack`, import.meta.url)));
  const map = new SolidMap(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer, true);
  const { pos, index } = map.drawn!;
  // What's drawn, by columns of 2 m, and the first of it along a line: facing you, and facing away.
  const CELL = 2;
  const columns = new Map<number, number[]>();
  const key = (i: number, k: number): number => (i + 500) * 1000 + k + 500;
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    const side = (k: number): [number, number] => {
      const n = v.map((a) => pos[a + k] / 200);
      return [Math.floor((Math.min(...n) - 0.01) / CELL), Math.floor((Math.max(...n) + 0.01) / CELL)];
    };
    const [i0, i1] = side(0);
    const [k0, k1] = side(2);
    for (let i = i0; i <= i1; i++) for (let k = k0; k <= k1; k++) {
      const list = columns.get(key(i, k));
      if (list) list.push(t);
      else columns.set(key(i, k), [t]);
    }
  }
  const look = (o: number[], d: number[], reach: number): [front: number, back: number] => {
    let [front, back] = [Infinity, Infinity];
    let [i, k] = [Math.floor(o[0] / CELL), Math.floor(o[2] / CELL)];
    const next = (p: number, q: number, c: number): number => (q > 0 ? ((c + 1) * CELL - p) / q : q < 0 ? (c * CELL - p) / q : Infinity);
    for (let at = 0; at < Math.min(reach, front); ) {
      for (const t of columns.get(key(i, k)) ?? []) {
        const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
        const e = [0, 1, 2].map((n) => (pos[b + n] - pos[a + n]) / 200);
        const f = [0, 1, 2].map((n) => (pos[c + n] - pos[a + n]) / 200);
        const p = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]];
        const det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2]; // (> 0: it faces you)
        if (Math.abs(det) < 1e-9) continue;
        const s = [0, 1, 2].map((n) => o[n] - pos[a + n] / 200);
        const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det;
        if (u < -1e-3 || u > 1.001) continue;
        const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]];
        const v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det;
        if (v < -1e-3 || u + v > 1.001) continue;
        const far = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / det;
        if (far < 0) continue;
        if (det > 0) front = Math.min(front, far);
        else back = Math.min(back, far);
      }
      const [tx, tz] = [next(o[0], d[0], i), next(o[2], d[2], k)];
      at = Math.min(tx, tz);
      if (tx < tz) i += Math.sign(d[0]);
      else k += Math.sign(d[2]);
    }
    return [front, back];
  };
  const { cols, rows, x: x0, z: z0 } = map.head.nav;
  const spots: [number, number, number][] = [];
  for (let i = 0; i < cols * rows; i++) if (map.navFloor[i] !== NOWHERE) spots.push([x0 + ((i % cols) + 0.5) * 0.5, map.navFloor[i] / 200, z0 + (Math.floor(i / cols) + 0.5) * 0.5]);
  const REACH = 25;
  const tally = { inside: [0, 0, 0], outside: [0, 0, 0] }; // walls, seen from behind, not drawn
  const step = Math.max(1, Math.floor(spots.length / 6000));
  for (let s = 0; s < spots.length; s += step) {
    const [x, y, z] = spots[s];
    const eye = { x, y: y + 1.6, z };
    const roof = map.hit([x, eye.y, z], [x, eye.y + 12, z]) !== null;
    const n = tally[roof ? "inside" : "outside"];
    for (let k = 0; k < 14; k++) {
      const a = k * 2.39996 + s;
      const up = ((k % 5) - 1.5) * 0.18;
      const l = Math.hypot(1, up);
      const d = { x: Math.cos(a) / l, y: up / l, z: Math.sin(a) / l };
      const t = map.hit([eye.x, eye.y, eye.z], [eye.x + d.x * REACH, eye.y + d.y * REACH, eye.z + d.z * REACH]);
      if (t === null || t * REACH < 0.05) continue;
      const solid = t * REACH;
      const [wx, wz] = [eye.x + d.x * solid, eye.z + d.z * solid];
      if (Math.abs(wx) > level.boxes[0].size[0] / 2 - 0.3 || Math.abs(wz) > level.boxes[0].size[2] / 2 - 0.3) continue; // (past the edge)
      if (map.head.plants.some((p) => p[0] !== "bush" && Math.hypot(p[1] - wx, p[3] - wz) < 0.45 * p[4] + 0.05)) continue; // (a tree: drawn by the game itself)
      n[0]++;
      // The first thing drawn that faces you: it has to come no later than the wall.
      const [front, back] = look([eye.x, eye.y, eye.z], [d.x, d.y, d.z], solid + 1);
      if (front < solid + 0.5) continue;
      n[back < solid + 0.5 ? 1 : 2]++;
      if (process.env.WHERE && roof && Math.random() < 0.01) console.log("  ", back < solid + 0.5 ? "behind" : "undrawn", [x, y, z].map((v) => v.toFixed(1)).join(), "->", [eye.x + d.x * solid, eye.y + d.y * solid, eye.z + d.z * solid].map((v) => v.toFixed(1)).join());
    }
  }
  const say = ([all, behind, none]: number[]): string => `${((100 * behind) / all).toFixed(1)}% only drawn on the other side, ${((100 * none) / all).toFixed(1)}% not drawn`;
  for (const [all, behind, none] of Object.values(tally)) if ((100 * (behind + none)) / all > MOST) failures++;
  console.log(`${level.id}: indoors ${say(tally.inside)}; outdoors ${say(tally.outside)}`);
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
