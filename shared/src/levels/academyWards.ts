// The grounds outside the court's walls: the Thumping Willow, the
// groundskeeper's hut and his pumpkins (the maze next to them is academyMaze.ts), the greenhouse, the Hushed Wood with
// its ring of stones, the broom pitch behind the castle, and the lawn to the east.

import { HOUSES, type HouseId } from "../houses.ts";
import type { Vec3 } from "../protocol.ts";
import { WILLOW } from "./academyCellars.ts";
import { tree } from "./academyGrounds.ts";
import { COURT, COURT_GATE } from "./academyPlan.ts";
import { Furnisher } from "./furnish.ts";
import type { Box, Label, Ladder, PointLightDef, Prop } from "./types.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const PATH = "#9c9384";
const TIMBER = "#6b4a30";

export function wards(boxes: Box[], props: Prop[]): { labels: Label[]; ladders: Ladder[]; lights: PointLightDef[] } {
  const kit = new Furnisher(boxes, props);
  const labels: Label[] = [];
  const ladders: Ladder[] = [];
  const lights: PointLightDef[] = [];
  let seed = 20260;
  const rand = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // Stepping stones from point to point, laid by somebody in no hurry.
  const steps = (points: [number, number][]) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const [[x0, z0], [x1, z1]] = [points[i], points[i + 1]];
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.05));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const w = rand(0.65, 0.95);
        boxes.push({ pos: [x0 + (x1 - x0) * t + rand(-0.22, 0.22), 0.02, z0 + (z1 - z0) * t + rand(-0.22, 0.22)], size: [w, 0.1, w * rand(0.7, 1)], color: PATH, rot: [0, rand(0, 3), 0] });
      }
    }
  };
  // A low fence of posts and rails.
  const fence = (points: [number, number][]) => {
    for (let i = 0; i + 1 < points.length; i++) {
      const [[x0, z0], [x1, z1]] = [points[i], points[i + 1]];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const yaw = Math.atan2(-(z1 - z0), x1 - x0);
      const n = Math.max(1, Math.round(len / 1.9));
      for (let k = 0; k <= n; k++) boxes.push({ pos: [x0 + ((x1 - x0) * k) / n, 0.5, z0 + ((z1 - z0) * k) / n], size: [0.15, 1 + (k % 3) * 0.06, 0.15], color: TIMBER, rot: [0, yaw, 0] });
      for (const y of [0.42, 0.84]) boxes.push({ pos: [(x0 + x1) / 2, y, (z0 + z1) / 2], size: [len, 0.09, 0.06], color: TIMBER, rot: [0, yaw, 0] });
    }
  };
  const bush = (x: number, z: number, scale: number) => props.push({ kind: "bush", pos: [x, 0, z], scale });
  const bench = (x: number, z: number, yaw: number) => {
    kit.put("bench", x, 0, z, yaw);
    const across = Math.abs(Math.cos(yaw)) > 0.7;
    kit.solid([x, 0.25, z], across ? [2, 0.5, 0.7] : [0.7, 0.5, 2]);
  };

  // ---- West: the Thumping Willow ----
  const T = WILLOW;
  kit.put("willow", T.x, 0, T.z);
  // (Its sign's by the path, where the branches don't reach.)
  labels.push({ pos: [T.x + 1.5, 0, T.z - 12], yaw: Math.PI, stands: true, title: "The Thumping Willow", subtitle: "It doesn't like visitors", color: "#7fae5c", near: 22 });

  // The way from the court's west gate, past it (not too near), to the hut.
  const gate = -COURT;
  steps([[gate - 12, COURT_GATE], [-58, -15], [-70, -12.5], [-81, -7], [-86.5, 3], [-87, 14], [-85.6, 20]]);
  steps([[-70, -12.5], [-69, -6], [-70, 0.4]]);
  // And the way to the Triwizard Maze.
  steps([[-49.6, -14.6], [-50.6, -5], [-51.6, 4], [-52.35, 13.4]]);

  // ---- The groundskeeper's hut, and what he grows ----
  {
    const [x, z, yaw] = [-88, 24.4, 2.55];
    kit.put("hut", x, 0, z, yaw);
    for (let i = 0; i < 4; i++) kit.solid([x, 1.5, z], [2.8, 3, 6.75], yaw + (i * Math.PI) / 4);
    kit.solid([x, 3.9, z], [5.4, 2, 5.4], yaw);
    kit.solid([x, 5.7, z], [2.8, 2, 2.8], yaw);
    lights.push({ pos: [x + 2.6, 2.2, z - 4], color: "#ffb36a", intensity: 9, distance: 9 });
    labels.push({ pos: [x + 5.3, 0, z - 3.5], yaw, stands: true, title: "The Groundskeeper", subtitle: "Knock loudly. Mind the dog.", color: "#c98a4a", near: 15 });
    // The pumpkin patch, fenced.
    fence([[-82.4, 25.2], [-82.4, 34], [-68.6, 34], [-68.6, 23.6], [-78.4, 23.6]]);
    for (const [px, pz, k] of [[-80, 26.6, 1.1], [-76.6, 25.8, 0.8], [-73.4, 26.9, 1.25], [-70.6, 25.4, 0.7], [-79.6, 30.4, 0.75], [-76, 29.8, 1.4], [-72.3, 30.9, 0.95], [-70.4, 32.4, 0.6], [-78.6, 32.8, 0.55], [-74.2, 33, 0.7]] as [number, number, number][]) {
      kit.put("bigPumpkin", px, 0, pz, rand(0, 6), { scale: k });
      kit.solid([px, 0.55 * k, pz], [1.5 * k, 1.1 * k, 1.5 * k]);
    }
    for (const [cx, cz] of [[-83.9, 27.2], [-83.8, 28.4]]) {
      kit.put("larderCrate2", cx, 0, cz, rand(0, 3));
      kit.solid([cx, 0.25, cz], [0.9, 0.5, 0.9]);
    }
  }

  // ---- The greenhouse, below the Great Hall's windows ----
  {
    const [x, z] = [-61, -27];
    kit.put("greenhouse", x, 0, z);
    for (const s of [-1, 1]) {
      kit.solid([x, 1.3, z + s * 2.75], [11, 2.6, 0.2]);
      kit.solid([x, 0.41, z + s * 1.8], [10.2, 0.82, 1.1]);
      kit.solid([x, 3.4, z + s * 2.1], [11, 1.4, 0.9]);
      for (const e of [-1, 1]) kit.solid([x + e * 5.44, 1.4, z + s * 1.76], [0.16, 2.8, 1.95]);
    }
    kit.solid([x, 4.35, z], [11, 0.3, 3.4]);
    labels.push({ pos: [x + 6.7, 0, z - 2.5], yaw: 0.9, stands: true, title: "The Greenhouse", subtitle: "Some of it bites", color: "#7fae5c", near: 13 });
    steps([[-50, COURT_GATE - 0.6], [-53, -22], [x + 6.4, z]]);
    props.push({ kind: "flowers", pos: [x - 2.4, 0, z + 4.2], size: [5, 1.3] }, { kind: "flowers", pos: [x + 3.2, 0, z + 4.2], size: [4.4, 1.3] });
    for (const dx of [-5, -2.5, 0.4, 4.8]) kit.put("fern", x + dx, 0, z - 3.8, rand(0, 6), { scale: 1.5 });
    rand(); // (a turn of the dice somebody used to take: without it, every tree after this would move)
  }

  // ---- The Hushed Wood, in the north-west ----
  // Pines, close together, except on the path and in the clearing.
  {
    const clearing: [number, number] = [-77, -91];
    const path: [number, number][] = [[-47, -70], [-55, -76], [-60, -85], [-68, -89], clearing];
    steps(path);
    const nearPath = (x: number, z: number) => {
      let best = Math.hypot(x - clearing[0], z - clearing[1]) - 6.4;
      for (let i = 0; i + 1 < path.length; i++) {
        const [[x0, z0], [x1, z1]] = [path[i], path[i + 1]];
        const [dx, dz] = [x1 - x0, z1 - z0];
        const t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz)));
        best = Math.min(best, Math.hypot(x - x0 - dx * t, z - z0 - dz * t));
      }
      return best;
    };
    const planted: [number, number][] = [];
    for (let i = 0; i < 1200 && planted.length < 58; i++) {
      const [x, z] = [rand(-101, -45), rand(-109, -70)];
      if (planted.some(([a, b]) => Math.hypot(a - x, b - z) < 4.4)) continue;
      if (x < -88 && z > -72) continue; // (the turret behind the Great Hall)
      // Deep in it they're tall and bare below; at its edges, down to the ground.
      const edge = x < -98 || z < -106;
      if (nearPath(x, z) < (edge ? 4 : 1.7)) continue;
      planted.push([x, z]);
      const k = rand(0.85, 1.25);
      if (edge) tree(boxes, props, x, z, k * 1.4, "pine");
      else {
        boxes.push({ pos: [x, 3, z], size: [0.7 * k, 6, 0.7 * k], color: TIMBER, invisible: true });
        props.push({ kind: "pine", name: "tall", pos: [x, 0, z], scale: k });
      }
      if (planted.length % 3 === 0) kit.put("fern", x + rand(-1.6, 1.6), 0, z + rand(-1.6, 1.6), rand(0, 6), { scale: rand(1.2, 2) });
      if (planted.length % 7 === 0) bush(x + 1.6, z + 1.2, rand(0.8, 1.2));
    }
    // What grows under them glows a little.
    for (const [x, z, color] of [[-57.6, -79.4, "#6fd0ff"], [-62.6, -84.6, "#9adf7a"], [-70.6, -87.2, "#c58fff"], [-83.4, -86.2, "#6fd0ff"], [-81.4, -96.8, "#9adf7a"], [-71.6, -95.4, "#6fd0ff"]] as [number, number, string][]) {
      for (let k = 0; k < 2; k++) kit.put("toadstool", x + rand(-0.7, 0.7), 0, z + rand(-0.7, 0.7), rand(0, 6), { scale: rand(1.2, 2.2), color });
      kit.put("fern", x + rand(-1, 1), 0, z + rand(-1, 1), rand(0, 6), { scale: rand(1.3, 1.9) });
      lights.push({ pos: [x, 0.9, z], color, intensity: 5, distance: 6 });
    }
    // The ring of stones, and something in the middle of it.
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.2;
      const [x, z] = [clearing[0] + Math.sin(a) * 5.2, clearing[1] + Math.cos(a) * 5.2];
      if (nearPath(x, z) < 1.4 && x > clearing[0]) continue; // (the way in)
      const k = rand(0.8, 1.1);
      kit.put(`monolith${(i % 3) + 1}`, x, 0, z, a, { scale: k });
      kit.solid([x, 1.7 * k, z], [1.2 * k, 3.4 * k, 0.7 * k], a);
    }
    boxes.push({ pos: [clearing[0], 0.25, clearing[1]], size: [2.4, 0.5, 1.5], color: "#9c9384", rot: [0, 0.5, 0] });
    props.push({ kind: "crystal", pos: [clearing[0], 0.5, clearing[1]], scale: 0.9, color: "#9ad0ff" });
    lights.push({ pos: [clearing[0], 2, clearing[1]], color: "#9ad0ff", intensity: 16, distance: 12 });
    labels.push({ pos: [-50.2, 0, -69.4], yaw: E, stands: true, title: "The Hushed Wood", subtitle: "Students are asked not to. They are asked every year.", color: "#9ad0ff", near: 15 }, { pos: [clearing[0] + 4.4, 0, clearing[1] + 2.6], yaw: E, stands: true, title: "The Listening Stones", subtitle: "Nobody knows what for", color: "#9ad0ff", near: 11 });
  }

  // ---- The broom pitch, behind the castle ----
  {
    const [x0, x1, z0, z1] = [-30, 20, -107, -90];
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    // White lines.
    const line = (a: Vec3, w: number, d: number, yaw = 0) => boxes.push({ pos: a, size: [w, 0.03, d], color: "#e8e4dc", ...(yaw ? { rot: [0, yaw, 0] as Vec3 } : {}) });
    for (const z of [z0, z1]) line([cx, 0.012, z], x1 - x0, 0.14);
    for (const x of [x0, cx, x1]) line([x, 0.011, cz], 0.14, z1 - z0);
    for (let i = 0; i < 20; i++) line([cx + Math.sin((i * Math.PI) / 10) * 4, 0.013, cz + Math.cos((i * Math.PI) / 10) * 4], 1.28, 0.14, (i * Math.PI) / 10);
    // Three hoops at each end.
    for (const x of [x0 + 2, x1 - 2]) {
      for (const [dz, y] of [[-5, 7], [0, 10], [5, 7]]) {
        props.push({ kind: "hoop", pos: [x, y, cz + dz], size: [1.25, 0.09], color: "#ffd25a" });
        const high = y - 1.42;
        boxes.push({ pos: [x, high / 2, cz + dz], size: [0.16, high, 0.16], color: "#b8923a" }, { pos: [x, 0.2, cz + dz], size: [0.6, 0.4, 0.6], color: "#6c6889" });
      }
    }
    // Four stands, one for each house, along the far side.
    (Object.keys(HOUSES) as HouseId[]).forEach((id, i) => {
      const H = HOUSES[id];
      const [x, z] = [-22 + i * 11.4, -109.3];
      const post = (dx: number, dz: number) => boxes.push({ pos: [x + dx, 4.6, z + dz], size: [0.26, 9.2, 0.26], color: TIMBER });
      for (const dx of [-1.6, 1.6]) for (const dz of [-1.35, 1.35]) post(dx, dz);
      boxes.push({ pos: [x, 5.9, z], size: [3.6, 0.25, 3], color: "#7a5236" });
      // Cloth in the house's color, all the way round below, and as a railing above.
      for (const [y, h] of [[3.9, 3.6], [6.6, 1]]) {
        boxes.push({ pos: [x, y, z + 1.42], size: [3.3, h, 0.08], color: H.color });
        for (const s of [-1, 1]) boxes.push({ pos: [x + s * 1.66, y, z], size: [0.08, h, 2.7], color: H.color });
      }
      boxes.push({ pos: [x, 3.9, z - 1.42], size: [3.3, 3.6, 0.08], color: H.color }, { pos: [x, 7.15, z + 1.44], size: [3.5, 0.12, 0.2], color: H.trim });
      props.push({ kind: "cone", pos: [x, 9.1, z], size: [2.7, 3.6], color: H.color }, { kind: "banner", pos: [x, 5.5, z + 1.5], yaw: S, size: [1.9, 3.3], color: H.color, name: H.emblem });
      kit.solid([x, 9.9, z], [3.4, 1.6, 2.9]);
      ladders.push({ pos: [x, 0, z - 1.5], height: 6.05, yaw: N, width: 0.9 });
    });
    labels.push({ pos: [8.5, 0, z1 + 3.05], yaw: S, stands: true, width: 2, title: "The Broom Pitch", subtitle: "House practice, weather and tempers permitting", color: "#ffd25a", near: 26 });
    for (const x of [4, 13]) bench(x, z1 + 5, N);
    rand(); // (as above)
    rand(); // (as above)
  }

  // ---- East: the lawn before the Cloister, and a quiet place to look out ----
  {
    // (An orchard used to stand where the Cloister is now. Its turns of the dice
    // are still taken, or every tree after it would move.)
    for (let i = 0; i < 35; i++) rand();
    const out = COURT + 12;
    steps([[out, COURT_GATE], [58, -16.5], [65.5, -17]]);
    steps([[62.6, -14.8], [64.4, -9], [64.4, -3]]);
    steps([[50.4, -14.4], [51.6, -8], [53.4, -2.6]]);
    for (const [x, z, k] of [[41.6, -12.6, 0.95], [46.6, -21.6, 1.05]]) tree(boxes, props, x, z, k);
    bench(66, -14.6, E);
    bench(66, -19.4, E);
    kit.put("telescope", 67.4, 0, -17, 1.3);
    kit.solid([67.4, 0.8, -17], [0.5, 1.6, 0.5]);
    rand();
    rand();
    for (const [x, z, k] of [[43.4, -9.6, 0.9], [39, -21, 1.2], [60, -24.6, 1.3], [66.5, -24.4, 1.2], [68.4, -68, 1.1], [57.6, -103, 1.2]]) bush(x, z, k);
    for (const [x, z, k] of [[65.6, -98, 1.8], [56.8, -109, 1.5]]) tree(boxes, props, x, z, k, "pine");
    props.push({ kind: "flowers", pos: [63, 0, -25.6], size: [9, 1.2] });
    rand(); // (as above)
    rand(); // (as above)
  }

  // ---- Trees and bushes everywhere else ----
  for (const [x, z, k] of [[-46, 6, 1.2], [-99.4, 1.8, 1.3], [-98, -20, 1.4], [-91, -30, 1.1], [-46.6, -5.6, 1]]) tree(boxes, props, x, z, k);
  for (const [x, z, k] of [[-101, -33, 1.6], [-101.6, -7, 1.5], [-100, 32, 1.7], [-94, 35.6, 1.4], [27.6, -84.6, 1.3], [-39.4, -108, 1.6], [-37, -84.4, 1.2], [23.8, -110, 1.6]]) tree(boxes, props, x, z, k, "pine");
  for (const [x, z, k] of [[-40.6, -11.4, 1.1], [-40.6, -20.6, 1.2], [-54, -9, 1.1], [-66, -17.6, 1.2], [-93, 15, 1.3], [-95.6, 27, 1.1], [-60.6, 13.2, 1.2], [-44, 12.8, 1.1], [-48.6, -33.6, 1], [2.4, -79.4, 1.1], [14, -79.2, 1.2]]) bush(x, z, k);
  bench(-39.8, -4, W);
  rand(); // (as above)
  rand(); // (as above)
  // The Schoolroom Wing's two doors.
  steps([[55.6, -26], [54.6, -22.6], [52.6, -20], [52.4, -17.4]]);
  steps([[62, -67.3], [67.8, -71], [67.8, -94], [57, -97], [51.6, -92], [48.2, -84]]);
  // To the Professors' Quarters.
  steps([[50.7, -70.8], [48.2, -68]]);
  // From the East Range's back door round to Hufflepuff's.
  steps([[48.2, -68], [44.4, -72], [43.6, -80], [40, -84.4], [35, -84.4]]);
  return { labels, ladders, lights };
}
