// The minimap (tag, infection and the battle royale, when somebody has turned it
// on for the room): the map around you from above, the way you look at the top,
// and everyone else as dots. Someone further off than it reaches is on its edge,
// in their direction; a small mark says they're well above or below you. Anyone
// you can't see because they're invisible isn't on it either.

import type { SolidMap } from "../../shared/src/levels/solidMap.ts";
import { NOWHERE } from "../../shared/src/levels/solidMap.ts";
import type { Box, Level } from "../../shared/src/levels/types.ts";

export type Dot = { x: number; y: number; z: number; color: string };

const SIZE = 180; // CSS px (style.css)
const SHARP = 2; // canvas pixels for each
const REACH = [25, 45]; // m from you to its edge: more on a bigger map
const EVERY_MS = 33;
const LEVEL_WITH = 2.5; // m up or down before it's marked

type Picture = { canvas: HTMLCanvasElement; x: number; z: number; perMeter: number };

const shade = (hex: string, by: number): string => {
  const n = parseInt(hex.slice(1), 16);
  const c = (k: number) => Math.min(255, Math.round(((n >> k) & 255) * by));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

// A map of blocks, from above: lowest first, higher is lighter.
function drawBlocks(level: Level): Picture {
  const seen = level.boxes.filter((b) => !b.invisible && !b.clear && !b.solid);
  const top = (b: Box) => b.pos[1] + b.size[1] / 2;
  let [x0, z0, x1, z1, high] = [Infinity, Infinity, -Infinity, -Infinity, 1];
  for (const b of seen) {
    x0 = Math.min(x0, b.pos[0] - b.size[0] / 2);
    x1 = Math.max(x1, b.pos[0] + b.size[0] / 2);
    z0 = Math.min(z0, b.pos[2] - b.size[2] / 2);
    z1 = Math.max(z1, b.pos[2] + b.size[2] / 2);
    high = Math.max(high, top(b));
  }
  high = Math.min(high, 14);
  const perMeter = Math.min(5, 1600 / Math.max(x1 - x0, z1 - z0, 1));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil((x1 - x0) * perMeter));
  canvas.height = Math.max(1, Math.ceil((z1 - z0) * perMeter));
  const g = canvas.getContext("2d")!;
  g.scale(perMeter, perMeter);
  g.translate(-x0, -z0);
  g.lineWidth = 0.2;
  g.strokeStyle = "rgba(0, 0, 0, 0.45)";
  const block = (b: Box): void => {
    const [w, h, d] = b.size.map((s) => s / 2);
    const [rx, ry, rz] = b.rot ?? [0, 0, 0];
    // Its upper face's corners, turned like the block (x, then y, then z: three.js's XYZ).
    const face = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([px, pz]) => {
      let [x, y, z] = [px, h, pz];
      [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
      [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
      [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
      return [b.pos[0] + x, b.pos[2] + z];
    });
    g.globalAlpha = b.overhead ? 0.4 : 1; // (you can be under it)
    g.fillStyle = shade(b.color, 0.55 + 0.75 * Math.max(0, Math.min(1, top(b) / high)));
    g.beginPath();
    face.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
    g.closePath();
    g.fill();
    if (top(b) > 0.6) g.stroke();
  };
  const order = seen.sort((a, b) => top(a) - top(b));
  const { mere } = level;
  const under = (b: Box) => !!mere && top(b) < mere.y;
  order.filter(under).forEach(block);
  if (mere) {
    g.globalAlpha = 0.65;
    g.fillStyle = "#2f7fc4";
    g.fillRect(mere.area[0], mere.area[2], mere.area[1] - mere.area[0], mere.area[3] - mere.area[2]);
  }
  order.filter((b) => !under(b)).forEach(block);
  g.globalAlpha = 1;
  for (const p of level.pits ?? []) {
    g.fillStyle = p.kind === "lava" ? "#ff6a1f" : "#0b0714";
    g.fillRect(p.pos[0] - p.size[0] / 2, p.pos[2] - p.size[1] / 2, p.size[0], p.size[1]);
  }
  return { canvas, x: x0, z: z0, perMeter };
}

// A Call of Duty map: wherever you can stand, lighter the higher it is.
function drawFloors(map: SolidMap): Picture {
  const { cols, rows, x, z } = map.head.nav;
  const floor = map.navFloor;
  const heights = floor.filter((h) => h !== NOWHERE).sort();
  const [lo, hi] = [heights[Math.floor(heights.length * 0.02)] ?? 0, heights[Math.floor(heights.length * 0.98)] ?? 1];
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [cols, rows];
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(cols, rows);
  for (let i = 0; i < floor.length; i++) {
    if (floor[i] === NOWHERE) continue; // (walls: see-through, over the dark)
    const t = Math.max(0, Math.min(1, (floor[i] - lo) / Math.max(1, hi - lo)));
    image.data.set([78 + 130 * t, 98 + 106 * t, 84 + 88 * t, 255], i * 4);
  }
  g.putImageData(image, 0, 0);
  return { canvas, x, z, perMeter: 2 }; // (its cells are half a meter)
}

export class Minimap {
  private canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  private picture: Picture | null = null;
  private drawn: Level | null = null;
  private last = 0;

  constructor(hud: HTMLElement) {
    this.canvas.id = "minimap";
    this.canvas.width = this.canvas.height = SIZE * SHARP;
    this.canvas.hidden = true;
    hud.appendChild(this.canvas);
  }

  get on(): boolean {
    return !this.canvas.hidden;
  }

  show(on: boolean): void {
    this.canvas.hidden = !on;
  }

  // yaw: which way you look. dots: everyone else. storm: the safe circle (x, z, radius);
  // next: the one it's closing into, in white, with a line to it while you're outside.
  update(level: Level, me: { x: number; y: number; z: number }, yaw: number, dots: () => Dot[], storm: [number, number, number] | null, next: [number, number, number] | null): void {
    const now = performance.now();
    if (!this.on || now - this.last < EVERY_MS) return;
    this.last = now;
    if (this.drawn !== level) {
      this.drawn = level;
      const solid = level.boxes.find((b) => b.solid)?.solid;
      this.picture = solid ? drawFloors(solid) : drawBlocks(level);
    }
    const { g } = this;
    const pic = this.picture!;
    const half = (SIZE * SHARP) / 2;
    const scale = half / Math.max(REACH[0], Math.min(REACH[1], (0.35 * Math.max(pic.canvas.width, pic.canvas.height)) / pic.perMeter)); // px per m
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, half * 2, half * 2);
    g.save();
    g.beginPath();
    g.arc(half, half, half - 2, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "rgba(14, 9, 28, 0.82)";
    g.fillRect(0, 0, half * 2, half * 2);
    g.translate(half, half);
    g.rotate(yaw);
    g.scale(scale, scale);
    g.translate(-me.x, -me.z);
    g.globalAlpha = 0.9;
    g.drawImage(pic.canvas, pic.x, pic.z, pic.canvas.width / pic.perMeter, pic.canvas.height / pic.perMeter);
    g.globalAlpha = 1;
    if (storm) {
      // All but the circle.
      g.beginPath();
      g.rect(me.x - 1000, me.z - 1000, 2000, 2000);
      g.arc(storm[0], storm[1], Math.max(0.01, storm[2]), 0, Math.PI * 2, true);
      g.fillStyle = "rgba(138, 75, 255, 0.4)";
      g.fill();
      g.beginPath();
      g.arc(storm[0], storm[1], Math.max(0.01, storm[2]), 0, Math.PI * 2);
      g.lineWidth = 3 / scale;
      g.strokeStyle = "#c9a2ff";
      g.stroke();
    }
    if (next) {
      const [x, z, r] = next;
      const ring = Math.max(r, 5 / scale); // (the last one is a point)
      const far = Math.hypot(x - me.x, z - me.z);
      const path = new Path2D();
      path.arc(x, z, ring, 0, Math.PI * 2);
      const way = new Path2D();
      const [from, to] = [20 / scale, far - ring]; // (from the tip of your arrow to its rim)
      if (to > from) {
        way.moveTo(me.x + ((x - me.x) / far) * from, me.z + ((z - me.z) / far) * from);
        way.lineTo(me.x + ((x - me.x) / far) * to, me.z + ((z - me.z) / far) * to);
      }
      // Dark underneath, or white is lost on a light floor.
      for (const [width, color] of [[7, "rgba(0, 0, 0, 0.55)"], [3.5, "#ffffff"]] as const) {
        g.lineWidth = width / scale;
        g.strokeStyle = color;
        g.setLineDash([]);
        g.stroke(path);
        g.setLineDash([10 / scale, 8 / scale]);
        g.stroke(way);
      }
      g.setLineDash([]);
    }
    g.restore();

    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const edge = half - 12;
    for (const d of dots()) {
      let x = ((d.x - me.x) * c - (d.z - me.z) * s) * scale;
      let y = ((d.x - me.x) * s + (d.z - me.z) * c) * scale;
      const far = Math.hypot(x, y);
      const off = far > edge;
      if (off) [x, y] = [(x / far) * edge, (y / far) * edge];
      [x, y] = [x + half, y + half];
      g.beginPath();
      g.arc(x, y, off ? 6 : 9, 0, Math.PI * 2);
      g.fillStyle = d.color;
      g.fill();
      g.lineWidth = 3;
      g.strokeStyle = "rgba(0, 0, 0, 0.85)";
      g.stroke();
      const up = d.y - me.y;
      if (off || Math.abs(up) < LEVEL_WITH) continue;
      const dir = up > 0 ? -1 : 1;
      g.beginPath();
      g.moveTo(x - 7, y + dir * 13);
      g.lineTo(x + 7, y + dir * 13);
      g.lineTo(x, y + dir * 22);
      g.closePath();
      g.fill();
      g.lineWidth = 2;
      g.stroke();
    }
    // You: an arrow, always up.
    g.beginPath();
    g.moveTo(half, half - 14);
    g.lineTo(half + 10, half + 11);
    g.lineTo(half, half + 5);
    g.lineTo(half - 10, half + 11);
    g.closePath();
    g.fillStyle = "#ffe14a";
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "rgba(0, 0, 0, 0.85)";
    g.stroke();
    g.beginPath();
    g.arc(half, half, half - 3, 0, Math.PI * 2);
    g.lineWidth = 4;
    g.strokeStyle = "#5b4a8f";
    g.stroke();
  }
}
