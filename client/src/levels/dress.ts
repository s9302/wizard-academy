// Dresses up the arenas' plain blocks. A level is still a list of boxes, and
// those are what you bump into, hide behind and stand on. This only changes
// what you see in their place: a wall gets a footing, a coping and
// battlements, a wooden block becomes a stack of crates, a ramp is made of
// planks, a red block is weathered rock.
//
// It goes by each block's material (its color) and proportions, so every map
// gets it, the ones we haven't thought of yet included. Nothing here may stand
// out more than a hand's width from the block it belongs to, or it would look
// like cover that isn't there.

import * as THREE from "three";
import type { Box, Level, Prop } from "../../../shared/src/levels/types.ts";
import { BoxGrid } from "../graphics/boxGrid.ts";
import { chance, type P2, type P3, type Profile, Solid } from "../graphics/solid.ts";
import { type Family, family, Pattern, type PatternId } from "../graphics/surface.ts";
import { quality } from "../quality.ts";
import type { LevelParts } from "./parts.ts";

const COURSE = 0.5; // one course of stone (surface.ts), so corners line up with the joints
const IRON = "#3a3742";
// Magma Islands' black rock: the color of its boxes, and what it's drawn in.
export const BASALT = { box: "#3d3640", rock: "#5b5259", top: "#4c444b" };

// One side of an upright block, as you walk round it with the block on your
// left: from corner a to corner b, facing out. (Relative to its middle.)
type Side = { a: P2; b: P2; dir: P2; out: P2; long: number };
type Run = [from: number, to: number]; // a stretch of a side, meters from its a

type Paint = { color: string; pattern: PatternId; grain?: 0 | 1 | 2; only?: "near" | "far" };

// What some colors stand for, where their looks alone wouldn't tell.
const MADE_OF: Record<string, Family | "ice" | "iron" | "bone" | "water"> = {
  "#9fd4ef": "ice", "#dfe8f0": "stone", // the frozen summit
  "#2e2a36": "iron", "#cfc7b0": "bone", "#3a3548": "stone", // graves
  [BASALT.box]: "rock",
  "#e8ecf5": "stone", "#e8e4dc": "stone",
  "#7b68b5": "stone", "#4fa3a5": "stone", "#5b3f8f": "stone", "#3d2f5c": "stone", "#7d3fbf": "stone", // the trials' enchanted stone
  "#b8505a": "stone", "#4f6fb8": "stone", // the two teams' gates
  "#a8483b": "roof", "#a87a3b": "roof", "#7a8fa8": "roof", "#6f8a6f": "roof",
  "#5b8f5a": "grass",
  "#3d5a32": "hedge",
  "#4f8fbf": "water",
};

const mix = (a: string, b: string, k: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString()}`;
const lighter = (c: string, k = 0.22): string => mix(c, "#f3eee6", k);
const darker = (c: string, k = 0.3): string => mix(c, "#1a1622", k);

const tilted = (b: Box): boolean => !!b.rot && (b.rot[0] !== 0 || b.rot[2] !== 0);

// drawn: the blocks to be drawn. all: everything there is to bump into.
// Returns the blocks still to be drawn as they are, and the ones that hide
// what's behind them.
export function dress(level: Level, drawn: Box[], all: Box[], parts: LevelParts): { plain: Box[]; solid: Box[] } {
  const d = new Dresser(level, all, parts);
  const plain = drawn.filter((b) => !d.dress(b));
  const solid = all.filter((b) => !d.loose.has(b));
  // A floor of dark basalt would swallow all light at night: it's the paler kind.
  const { floor } = d;
  if (floor?.color !== BASALT.box) return { plain, solid };
  const paler = { ...floor, color: BASALT.rock };
  const lay = (boxes: Box[]) => boxes.map((b) => (b === floor ? paler : b));
  return { plain: lay(plain), solid: lay(solid) };
}

export class Dresser {
  readonly loose = new Set<Box>(); // replaced by something you can see past
  private props: Prop[];
  private grid: BoxGrid;
  private taken: { pos: readonly number[]; r: number; h: number; whole?: boolean }[]; // ladders and things on walls: keep clear
  private still: LevelParts["still"];
  private low = quality() === "low";
  private lo = [Infinity, Infinity];
  private hi = [-Infinity, -Infinity];
  floor: Box | null = null;
  private wet: number; // the arena's water comes up to here: nobody's lamps are lit below it
  private snakes: boolean; // the Chamber of Secrets: its banners are all one house's
  private woods: boolean; // a village in the trees: its tall posts are trunks

  private buried: boolean;

  constructor(level: Level, all: Box[], parts: LevelParts) {
    this.buried = !!level.vault;
    this.still = parts.still;
    this.props = parts.props;
    this.wet = level.mere?.built ? level.mere.y : -Infinity;
    this.snakes = level.bossFight?.boss === "basilisk";
    this.woods = level.id === "treetops" || level.id === "canopy";
    const here = all.filter((b) => !b.gate && !b.part && !b.invisible);
    this.grid = new BoxGrid(here);
    for (const b of here) {
      for (const [i, a] of [[0, 0], [1, 2]]) {
        this.lo[i] = Math.min(this.lo[i], b.pos[a]);
        this.hi[i] = Math.max(this.hi[i], b.pos[a]);
      }
      if (!b.rot && (!this.floor || b.size[0] * b.size[2] > this.floor.size[0] * this.floor.size[2])) this.floor = b;
    }
    this.taken = [
      ...(level.ladders ?? []).map((l) => ({ pos: [l.pos[0], l.pos[1] + l.height / 2, l.pos[2]], r: 0.95, h: l.height / 2 + 1 })),
      ...(level.props ?? []).filter((p) => ["sconce", "banner", "window", "painting", "board", "model"].includes(p.kind)).map((p) => ({ pos: p.pos, r: 1.3, h: 2.5 })),
      ...(level.portals ?? []).map((p) => ({ pos: p.pos, r: 2.2, h: 3 })),
      ...(level.bossFight?.pipes ?? []).map((p) => ({ pos: p.pos, r: 2.6, h: 4, whole: true })),
      ...(level.props ?? []).filter((p) => p.name === "founderFace").map((p) => ({ pos: p.pos, r: 6.5, h: 99, whole: true })),
    ];
  }

  private clearOf(x: number, y: number, z: number): boolean {
    return !this.taken.some((t) => Math.abs(y - t.pos[1]) < t.h && Math.hypot(x - t.pos[0], z - t.pos[2]) < t.r);
  }

  // Is there no pipe or great stone face on the wall here? (The rest of what's
  // `taken` may have a pier behind it.)
  private open(x: number, y: number, z: number): boolean {
    return !this.taken.some((t) => t.whole && Math.abs(y - t.pos[1]) < t.h && Math.hypot(x - t.pos[0], z - t.pos[2]) < t.r);
  }

  // True: the block has been replaced, don't draw it.
  dress(b: Box): boolean {
    if ((b === this.floor && Math.min(b.size[0], b.size[2]) > 30) || b.glow || b.part || Math.max(...b.size) < 0.35) return false;
    const gone = this.pick(this.showing(b));
    if (gone) this.loose.add(b);
    return gone;
  }

  // The part of a block that sticks out of whatever it's sunk into (a crate
  // on a roof reaches down to the ground, inside the house).
  private whole = new Map<Box, Box>();
  private showing(b: Box): Box {
    if (b.rot) return b;
    const [bottom, top] = [b.pos[1] - b.size[1] / 2, b.pos[1] + b.size[1] / 2];
    let from = bottom;
    for (const o of this.grid.at(b.pos[0], b.pos[2])) {
      if (o === b || o.rot) continue;
      const lid = o.pos[1] + o.size[1] / 2;
      const inside = [0, 2].every((a) => Math.abs(o.pos[a] - b.pos[a]) + b.size[a] / 2 <= o.size[a] / 2 + 0.01);
      if (inside && lid > from && lid < top - 0.05 && o.pos[1] - o.size[1] / 2 <= from + 0.3) from = lid;
    }
    if (from === bottom) return b;
    const part: Box = { ...b, pos: [b.pos[0], (from + top) / 2, b.pos[2]], size: [b.size[0], top - from, b.size[2]] };
    this.whole.set(part, b);
    return part;
  }

  // Is a point inside some other block?
  private covered(b: Box, ...p: P3): boolean {
    return this.grid.covered(this.whole.get(b) ?? b, ...p);
  }

  private pick(b: Box): boolean {
    const [w, h, d] = b.size;
    const kind = MADE_OF[b.color.toLowerCase()] ?? family(b.color);
    if (tilted(b) && !(kind === "metal" && Math.max(w, h, d) < 1.6)) return this.ramp(b, kind);
    switch (kind) {
      case "wood":
        return this.isRim(b) ? this.stockade(b) : this.wood(b);
      case "rock":
        if (this.isRim(b)) this.crags(b);
        if (b.color.toLowerCase() === BASALT.box) return this.rock(b, BASALT.rock, BASALT.top, Pattern.Basalt);
        return this.rock(b, b.color, b.color);
      case "hedge":
        return this.isRim(b) ? this.thicket(b) : this.hedge(b);
      case "grass":
        // A mound, or an island in the sky: earth, with the lawn on top.
        if (h < 0.5) return false;
        if (Math.min(w, d) < 1.5) return h >= 0.9 && this.hedge(b);
        this.hangs(b, "#6b5a50");
        return this.rock(b, "#7d6248", b.color);
      case "roof":
        return this.eaves(b);
      case "metal":
        return this.gilt(b);
      case "ice":
        return this.ice(b);
      case "iron":
        return this.railing(b);
      case "water":
        return this.pool(b);
      case "bone":
        return h <= 2.2 && Math.min(w, d) <= 0.6 && Math.max(w, d) <= 1.8 ? this.headstone(b) : this.stone(b);
      case "stone":
        if (h > 0.7 && h <= 2.2 && Math.min(w, d) <= 0.5 && Math.max(w, d) <= 1.6 && Math.max(w, d) >= 0.7) return this.headstone(b);
        return this.stone(b);
      default:
        return false;
    }
  }

  // ---- Placing things ----

  // Where a block sits and how it's turned.
  private frames = new Map<Box, THREE.Matrix4>();
  private frame(b: Box): THREE.Matrix4 {
    let m = this.frames.get(b);
    if (!m) {
      m = new THREE.Matrix4();
      if (b.rot) m.makeRotationFromEuler(new THREE.Euler(...b.rot));
      this.frames.set(b, m.setPosition(...b.pos));
    }
    return m;
  }

  // A point on a block (meters from its middle), in the world.
  private at(b: Box, x: number, y: number, z: number): P3 {
    if (!b.rot) return [b.pos[0] + x, b.pos[1] + y, b.pos[2] + z];
    const v = new THREE.Vector3(x, y, z).applyMatrix4(this.frame(b));
    return [v.x, v.y, v.z];
  }

  // Adds a shape, in meters from the block's middle.
  private put(b: Box, s: Solid, paint: Paint): void {
    if (!s.empty) this.still.add(s.geometry(), this.frame(b), paint);
  }

  // A model: at a point and facing a way on the block.
  private model(b: Box, name: string, at: P3, yaw = 0, stretch: P3 = [1, 1, 1], color?: string): void {
    this.props.push({ kind: "model", name, pos: [...this.at(b, ...at)], yaw: yaw + (b.rot?.[1] ?? 0), stretch: [...stretch], ...(color ? { color } : {}) });
  }

  private sides(b: Box): Side[] {
    const [x, z] = [b.size[0] / 2, b.size[2] / 2];
    const c: P2[] = [[-x, z], [x, z], [x, -z], [-x, -z]];
    return c.map((a, i) => {
      const e = c[(i + 1) % 4];
      const long = Math.hypot(e[0] - a[0], e[1] - a[1]);
      const dir: P2 = [(e[0] - a[0]) / long, (e[1] - a[1]) / long];
      return { a, b: e, dir, out: [-dir[1], dir[0]], long };
    });
  }

  // Where along a side, at height y (from the block's middle), there's
  // nothing in front of it. below: and something to stand on.
  private free(b: Box, s: Side, y: number, below = false): Run[] {
    const n = Math.max(1, Math.round(s.long / 0.25));
    const runs: Run[] = [];
    let from = -1;
    for (let i = 0; i <= n; i++) {
      const t = ((i + 0.5) / n) * s.long;
      const [px, py, pz] = this.at(b, s.a[0] + s.dir[0] * t + s.out[0] * 0.05, y, s.a[1] + s.dir[1] * t + s.out[1] * 0.05);
      const ok = i < n && !this.covered(b, px, py, pz) && (!below || this.covered(b, px, py - 0.12, pz));
      if (ok && from < 0) from = i;
      if (!ok && from >= 0) {
        runs.push([(from / n) * s.long, (i / n) * s.long]);
        from = -1;
      }
    }
    return runs;
  }

  // A molding round a block, wherever nothing is in the way.
  private ring(b: Box, into: Solid, y: number, profile: Profile, o: { at?: number; below?: boolean } = {}): void {
    const sides = this.sides(b);
    const runs = sides.map((s) => this.free(b, s, o.at ?? y, o.below));
    sides.forEach((s, i) => {
      const before = runs[(i + 3) % 4].at(-1)?.[1] === sides[(i + 3) % 4].long;
      const after = runs[(i + 1) % 4][0]?.[0] === 0;
      for (const [t0, t1] of runs[i]) {
        const p = (t: number): P2 => [s.a[0] + s.dir[0] * t, s.a[1] + s.dir[1] * t];
        into.molding(p(t0), p(t1), y, profile, t0 === 0 && before, t1 === s.long && after);
      }
    });
  }

  // How high the ground is under a point (from the top of the nearest block below).
  private ground(b: Box | null, x: number, y: number, z: number): number | null {
    let best: number | null = null;
    for (const o of this.grid.at(x, z)) {
      if (o === b || (b && o === this.whole.get(b)) || o.rot || Math.abs(x - o.pos[0]) > o.size[0] / 2 || Math.abs(z - o.pos[2]) > o.size[2] / 2) continue;
      const top = o.pos[1] + o.size[1] / 2;
      if (top <= y + 0.01 && (best === null || top > best)) best = top;
    }
    return best;
  }

  // ---- Stone ----

  private stone(b: Box): boolean {
    const [w, h, d] = b.size;
    const thin = Math.min(w, d);
    const long = Math.max(w, d);
    if (this.isRim(b)) return this.rampart(b);
    if (h <= 0.65) return this.slab(b);
    if (long <= 3.2 && h >= 1.4 * long && thin >= 0.35) return this.pillar(b, Pattern.Brick);
    if (h <= 1.5 && thin >= 1.2 && this.hangs(b)) return this.slab(b);
    const trim: Paint = { color: lighter(b.color), pattern: Pattern.Rock };
    const s = new Solid();
    const top = h / 2;
    const big = h >= 2;
    // A coping along the top, its edge worn round.
    const lip = big ? 0.09 : 0.06;
    const deep = Math.min(0.34, thin / 2);
    this.ring(b, s, top, [[0, big ? -0.3 : -0.17], [lip, big ? -0.2 : -0.12], [lip, -0.03], [lip - 0.035, 0.012], [-deep, 0.012]], { at: -0.06 });
    // A footing where it meets the ground.
    const foot = big ? 0.42 : 0.2;
    this.ring(b, s, -top, [[big ? 0.1 : 0.06, 0], [big ? 0.1 : 0.06, foot * 0.72], [0, foot]], { at: 0.05 - top, below: true });
    this.put(b, s, trim);
    if (this.low) return false;
    if (thin >= 2.2 && h >= 1.8) this.quoins(b, trim);
    else if (thin <= 1.6 && long >= 5 && h >= 1.8) this.piers(b, trim);
    if (h >= 5.6) {
      const band = new Solid();
      for (let y = 4 - top; y < top - 1.6; y += 4) this.ring(b, band, y, [[0, 0], [0.07, 0.05], [0.07, 0.15], [0, 0.22]]);
      this.put(b, band, trim);
    }
    this.windows(b);
    this.overgrow(b);
    return false;
  }

  // Bigger stones, long and short in turn, up the corners of a tower.
  private quoins(b: Box, trim: Paint): void {
    const s = new Solid();
    const [x, y, z] = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2];
    const out = 0.03;
    const rand = chance(...b.pos);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const first = Math.ceil((b.pos[1] - y + 0.4) / COURSE);
        for (let c = first; (c + 1) * COURSE <= b.pos[1] + y - 0.28; c++) {
          const y0 = c * COURSE - b.pos[1];
          const mid = y0 + COURSE / 2;
          const at = (dx: number, dz: number) => this.covered(b, ...this.at(b, sx * (x + dx), mid, sz * (z + dz)));
          if (at(0.05, -0.2) || at(-0.2, 0.05)) continue;
          const flip = c % 2 === 0;
          const a = (flip ? 0.62 : 0.36) + rand() * 0.06;
          const e = (flip ? 0.36 : 0.62) + rand() * 0.06;
          const px = sx * (x + out);
          const pz = sz * (z + out);
          s.block([Math.min(px, sx * (x - a)), y0 + 0.012, Math.min(pz, sz * (z - e))], [Math.max(px, sx * (x - a)), y0 + COURSE - 0.012, Math.max(pz, sz * (z - e))], 0.018, `${sx > 0 ? "-" : "+"}x ${sz > 0 ? "-" : "+"}z`);
        }
      }
    }
    this.put(b, s, { ...trim, only: "near" });
  }

  // Shallow piers that break up a long wall.
  private piers(b: Box, trim: Paint): void {
    const s = new Solid();
    const h = b.size[1];
    for (const side of this.sides(b)) {
      if (side.long < 5) continue;
      const n = Math.max(1, Math.round(side.long / 4.2));
      for (let i = 0; i <= n; i++) {
        const t = Math.min(side.long - 0.42, Math.max(0.42, (i / n) * side.long));
        const at = this.free(b, side, 0).find(([p, q]) => p <= t - 0.4 && q >= t + 0.4);
        const foot = this.free(b, side, 0.1 - h / 2).find(([p, q]) => p <= t - 0.4 && q >= t + 0.4);
        if (at && foot) this.pier(s, side, t, 0.72, 0.1, -h / 2, h / 2 - 0.2);
      }
    }
    this.put(b, s, { ...trim, only: "near" });
  }

  // A pier on a side: t along it, w wide, out from it, from y0 to y1.
  private pier(s: Solid, side: Side, t: number, w: number, out: number, y0: number, y1: number): void {
    const p = (k: number, o: number): P2 => [side.a[0] + side.dir[0] * (t + k) + side.out[0] * o, side.a[1] + side.dir[1] * (t + k) + side.out[1] * o];
    const outline: P2[] = [p(-w / 2, -0.05), p(-w / 2, out), p(w / 2, out), p(w / 2, -0.05)];
    const foot = Math.min(0.5, (y1 - y0) * 0.2);
    s.column(outline, 0, [[0.06, y0], [0.06, y0 + foot], [0, y0 + foot + 0.09], [0, y1 - 0.24], [-out, y1]], false);
  }

  // A freestanding column: a chamfered shaft between a base and a capital.
  private pillar(b: Box, shaft: PatternId): boolean {
    const [w, h, d] = b.size;
    const c = 0.2 * Math.min(w, d);
    const [x, z] = [w / 2, d / 2];
    const outline: P2[] = [[-x, z - c], [-x + c, z], [x - c, z], [x, z - c], [x, -z + c], [x - c, -z], [-x + c, -z], [-x, -z + c]];
    const k = Math.min(1, Math.min(w, d) / 1.2);
    const y = h / 2;
    const inset = 0.13 * k;
    const s = new Solid();
    s.column(outline, 0, [[0, -y], [0, -y + 0.3 * k], [-0.05 * k, -y + 0.38 * k], [-0.05 * k, -y + 0.46 * k], [-inset, -y + 0.56 * k]], false);
    s.column(outline, 0, [[-inset, y - 0.62 * k], [-0.05 * k, y - 0.5 * k], [-0.05 * k, y - 0.42 * k], [0, y - 0.3 * k], [0, y - 0.03], [-0.03, y]]);
    this.put(b, s, { color: lighter(b.color), pattern: Pattern.Rock });
    this.put(b, new Solid().column(outline, 0, [[-inset, -y + 0.5 * k], [-inset, y - 0.55 * k]], false), { color: b.color, pattern: shaft });
    return true;
  }

  // Rock under a slab with nothing below it: a piece of ground that floats.
  // False: it doesn't, something carries it.
  private hangs(b: Box, color = darker(mix(b.color, "#7d7486", 0.45), 0.12)): boolean {
    const [w, h, d] = b.size;
    if (b.overhead || b.rot) return false;
    let room = Infinity;
    for (const [i, k] of [[0, 0], [-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) {
      const [x, z] = [b.pos[0] + (i * w) / 2, b.pos[2] + (k * d) / 2];
      const under = this.ground(b, x, b.pos[1] - h / 2, z);
      if (under !== null) room = Math.min(room, b.pos[1] - h / 2 - under);
    }
    if (room < 3) return false;
    for (const s of this.sides(b)) if (this.free(b, s, 0).reduce((n, [p, q]) => n + q - p, 0) < s.long * 0.6) return false; // held at its sides
    const deep = Math.min(room - 2.2, 4.5, 0.32 * Math.min(w, d) + 0.12 * Math.max(w, d));
    const rand = chance(...b.pos, w);
    const phase = [rand() * 9, rand() * 9, rand() * 9];
    const around = this.low ? 16 : 30;
    const rings = this.low ? 4 : 7;
    const [x, z] = [w / 2 - 0.05, d / 2 - 0.05];
    const s = new Solid().sheet(around, rings, (i, k) => {
      // (Round the other way, or you'd see it from the inside: people fly under these.)
      const a = -(i % around / around) * Math.PI * 2;
      const [c, n] = [Math.cos(a), Math.sin(a)];
      const t = k / rings; // 0: the tip, 1: under the slab's edge
      const edge = 1 / Math.max(Math.abs(c) / x, Math.abs(n) / z);
      const lumps = 1 + 0.16 * Math.sin(a * 3 + phase[0]) + 0.12 * Math.sin(a * 7 + phase[1] + t * 4) + 0.1 * Math.sin(t * 9 + a * 2 + phase[2]);
      const r = edge * Math.min(1, t ** 0.75 * (t > 0.95 ? 1 : lumps * 0.94));
      const drop = deep * (1 - t ** 1.7) * (0.8 + 0.25 * Math.sin(a * 2 + phase[1]));
      return [c * r, -h / 2 - (t > 0.99 ? -0.02 : drop), n * r];
    });
    this.put(b, s, { color, pattern: Pattern.Rock });
    return true;
  }

  // A floor slab, a step or a stone bridge: a rounded nosing along its edges.
  private slab(b: Box): boolean {
    const h = b.size[1];
    const s = new Solid();
    const y = h / 2;
    const out = 0.05;
    this.ring(b, s, 0, [[0, Math.max(-y, y - 0.34)], [out, Math.max(-y, y - 0.34) + 0.07], [out, y - 0.05], [out - 0.03, y + 0.01], [-Math.min(0.3, Math.min(b.size[0], b.size[2]) / 2), y + 0.01]], { at: y - 0.05 });
    this.put(b, s, { color: lighter(b.color), pattern: Pattern.Rock });
    return false;
  }

  private eaves(b: Box): boolean {
    const s = new Solid();
    const y = b.size[1] / 2;
    this.ring(b, s, y, [[0, -0.3], [0.1, -0.16], [0.1, -0.02], [0.06, 0.012], [-0.2, 0.012]], { at: -0.06 });
    this.put(b, s, { color: "#6a4a34", pattern: Pattern.Grain, grain: 0 });
    return false;
  }

  // A gravestone: a rounded top, a border carved along its edge.
  private headstone(b: Box): boolean {
    const [w, h, d] = b.size;
    const wide = w >= d;
    const [x, y, z] = [(wide ? w : d) / 2, h / 2, (wide ? d : w) / 2];
    const rand = chance(...b.pos);
    const round = Math.min(x, h * 0.4) * (0.5 + 0.5 * rand());
    const outline = (inset: number): P2[] => {
      const pts: P2[] = [[-x + inset, -y], [x - inset, -y]];
      for (let i = 0; i <= 8; i++) {
        const a = (i / 8) * Math.PI;
        pts.push([Math.cos(a) * (x - inset), y - round + Math.sin(a) * (round - inset)]);
      }
      return pts;
    };
    const turn = (px: number, py: number, pz: number): P3 => (wide ? [px, py, pz] : [pz, py, -px]);
    const [o, i, deep] = [outline(0), outline(0.02), outline(0.09)];
    const s = new Solid();
    for (const f of [1, -1]) {
      const ring = (pts: P2[], out: number): P3[] => (f > 0 ? pts : [...pts].reverse()).map(([a, c]) => turn(a, c, f * out));
      const [ro, ri, rd, rb] = [ring(o, z - 0.02), ring(i, z), ring(deep, z), ring(deep, z - 0.025)];
      s.face(...rb);
      for (const [p, q] of [[ro, ri], [ri, rd], [rd, rb]]) for (let k = 0; k < p.length; k++) s.face(p[k], p[(k + 1) % p.length], q[(k + 1) % p.length], q[k]);
    }
    for (let k = 0; k < o.length; k++) {
      const [p, q] = [o[k], o[(k + 1) % o.length]];
      s.face(turn(p[0], p[1], z - 0.02), turn(p[0], p[1], -z + 0.02), turn(q[0], q[1], -z + 0.02), turn(q[0], q[1], z - 0.02));
    }
    const foot = Math.min(0.16, h * 0.12);
    s.block([-w / 2 - 0.05, -y, -d / 2 - 0.05], [w / 2 + 0.05, -y + foot, d / 2 + 0.05], 0.02, "-y");
    this.put(b, s, { color: b.color, pattern: Pattern.Rock });
    return true;
  }

  // Gold: posts turn into columns, tall ones into obelisks, cubes into jewels,
  // what lies on top of a tower into its spire. Beams get worn edges.
  private gilt(b: Box): boolean {
    const [w, h, d] = b.size;
    const [x, y, z] = [w / 2, h / 2, d / 2];
    const long = Math.max(w, d);
    const metal: Paint = { color: b.color, pattern: Pattern.Metal };
    if (long >= 1 && h >= 4 * long) {
      const o: P2[] = [[-x, z], [x, z], [x, -z], [-x, -z]];
      const k = Math.min(x, z);
      this.put(b, new Solid().column(o, -y, [[0, 0], [0, 0.35], [-0.06, 0.42], [-0.06, 0.5], [-0.1, 0.55], [-0.34 * k, h - k * 1.3], [-k * 0.98, h]]), metal);
      return true;
    }
    if (long <= 1.4 && h >= 1.8 * long) return this.pillar(b, Pattern.Metal);
    const s = new Solid();
    const r = Math.min(x, z);
    if (Math.max(long, h) < 1.3 * Math.min(w, h, d) && long < 1.6) {
      const under = this.ground(b, b.pos[0], b.pos[1] - y + 0.05, b.pos[2]);
      const n = tilted(b) || under === null || under < b.pos[1] - y - 0.1 ? 8 : 16;
      const o = Array.from({ length: n }, (_, i): P2 => [Math.cos((i / n) * -2 * Math.PI) * r, Math.sin((i / n) * -2 * Math.PI) * r]);
      // In the air: a cut stone. Standing on something: a ball on a foot.
      if (n === 8) s.column(o, -y, [[-0.97 * r, -0.12 * h], [-0.05 * r, 0.42 * h], [0, 0.47 * h], [0, 0.53 * h], [-0.05 * r, 0.58 * h], [-0.97 * r, 1.12 * h]]);
      else {
        const big = 0.418 * h;
        const ball = Array.from({ length: 11 }, (_, i): P2 => [Math.cos(-0.87 + (i / 10) * 2.42) * big - r, 0.58 * h + Math.sin(-0.87 + (i / 10) * 2.42) * big]);
        s.column(o, -y, [[-0.04 * r, 0], [0, 0.03 * h], [0, 0.09 * h], [-0.12 * r, 0.13 * h], [-0.42 * r, 0.19 * h], [-0.5 * r, 0.24 * h], ...ball]);
      }
      this.put(b, s, metal);
      return true;
    }
    // A low one on top of something: a cap with a knob.
    if (h < 0.75 * Math.min(w, d) && long < 1.6) {
      const o = Array.from({ length: 16 }, (_, i): P2 => [Math.cos((i / 16) * -2 * Math.PI) * r, Math.sin((i / 16) * -2 * Math.PI) * r]);
      const dome = Array.from({ length: 7 }, (_, i): P2 => [-0.15 * r - 0.72 * r * (1 - Math.cos((i / 6) * 1.57)), h * (0.34 + 0.5 * Math.sin((i / 6) * 1.57))]);
      const knob = Array.from({ length: 7 }, (_, i): P2 => [Math.cos(-1.1 + (i / 6) * 2.66) * 0.2 * r - r, h + Math.sin(-1.1 + (i / 6) * 2.66) * 0.2 * r]);
      s.column(o, -y, [[-0.04 * r, 0], [0, 0.04 * h], [0, 0.16 * h], [-0.1 * r, 0.24 * h], [-0.1 * r, 0.32 * h], ...dome, ...knob]);
      this.put(b, s, metal);
      return true;
    }
    if (h < 0.3 * Math.min(w, d) && Math.min(w, d) > 2 && Math.max(w, d) < 6) {
      const o: P2[] = [[-x, z], [x, z], [x, -z], [-x, -z]];
      s.column(o, -y, [[-0.25, 0], [0, 0.12], [0, 0.3], [-0.12, 0.42], [-0.12, 0.5], [-0.3, 0.6], [-0.34 * r, 0.6 + 0.16 * r], [-0.62 * r, 0.6 + 0.55 * r], [-0.86 * r, 0.6 + 1.25 * r], [-0.99 * r, 0.6 + 2.2 * r]]);
      this.put(b, s, metal);
      return true;
    }
    this.put(b, new Solid().block([-x, -y, -z], [x, y, z], Math.min(0.05, Math.min(x, y, z) * 0.35)), metal);
    return true;
  }

  // Water in a basin: it ripples (Props.ts), inside a curb of stone. With a
  // pillar standing in it, it's a fountain: water arcs out of all four sides.
  private pool(b: Box): boolean {
    const [w, h, d] = b.size;
    const [x, y, z] = [b.pos[0], b.pos[1] + h / 2, b.pos[2]];
    const middle = [...this.grid.at(x, z)].filter((o) => o !== b && !o.rot && Math.abs(o.pos[0] - x) < 0.1 && Math.abs(o.pos[2] - z) < 0.1 && family(o.color) === "stone");
    const basin = middle.find((o) => o.size[0] > w && o.size[2] > d);
    const curb = new Solid();
    this.ring(b, curb, h / 2, [[0.17, -h / 2 - 0.02], [0.17, 0.035], [0.13, 0.07], [0.02, 0.07], [-0.03, 0.035], [-0.03, -0.1]], { at: h / 2 - 0.005 });
    this.put(b, curb, { color: lighter(basin?.color ?? "#8d8aa6"), pattern: Pattern.Rock });
    this.props.push({ kind: "water", pos: [x, y, z], size: [w, d], color: "#2a6fa0" });
    const pillar = middle.find((o) => o.size[0] < w / 2 && o.pos[1] + o.size[1] / 2 > y + 2);
    if (pillar) {
      const high = pillar.pos[1] + pillar.size[1] / 2 - 0.9;
      const side = pillar.size[0] / 2 - 0.13; // (its shaft is thinner than its foot)
      const spouts = new Solid();
      const [t, up] = [0.085, high - pillar.pos[1]];
      for (const s of [-1, 1]) {
        const [near, far] = [s * (side - 0.05), s * (side + 0.24)];
        const [lo, hi] = [Math.min(near, far), Math.max(near, far)];
        spouts.block([lo, up - 0.11, -t], [hi, up, t], 0.025).block([-t, up - 0.11, lo], [t, up, hi], 0.025);
      }
      this.put(pillar, spouts, { color: "#c9a13c", pattern: Pattern.Metal });
      this.props.push({ kind: "water", name: "spouts", pos: [x, y, z], size: [side + 0.2, high - y - 0.02] });
    }
    return true;
  }

  // A cluster of ice: a tall six-sided crystal, others round it in the corners
  // of the block, and small ones breaking out at its foot.
  private ice(b: Box): boolean {
    const [w, h, d] = b.size;
    const rand = chance(...b.pos);
    const foot = -h / 2 - 0.05;
    // lean: how far its tip hangs over, that way.
    const crystal = (into: Solid, cx: number, cz: number, r: number, tall: number, lean: number, way: number): void => {
      // (Every edge is cut off, which leaves a narrow face to catch the light.)
      const turn = rand() * 6.3;
      const round: P2[] = [];
      for (let i = 0; i < 6; i++) {
        const t = turn - (i / 6) * Math.PI * 2 + (rand() - 0.5) * 0.3;
        const far = r * (0.86 + 0.28 * rand());
        for (const c of [0.07, -0.07]) round.push([Math.cos(t + c) * far, Math.sin(t + c) * far]);
      }
      // Its point is off to one side; now and then it's broken off.
      const [side, off] = [rand() * 6.3, r * (0.15 + 0.45 * rand())];
      const broken = r < 0.5 && rand() < 0.25;
      const point = Math.min(0.5, (r * (1.1 + 0.9 * rand())) / tall);
      const rings = [[0, 1], [0.45, 0.95], [1 - point, 0.84], broken ? [1 - point * 0.6, 0.6] : [1, 0.03]].map(([up, wide], k) =>
        round.map(([x, z]): P3 => {
          const shift = k === 3 ? (broken ? 0.4 : 1) * off : 0;
          return [
            cx + x * wide + Math.cos(way) * lean * up + Math.cos(side) * shift,
            foot + up * tall + (k === 3 && broken ? x * 0.5 : 0),
            cz + z * wide + Math.sin(way) * lean * up + Math.sin(side) * shift,
          ];
        }),
      );
      for (let k = 0; k < 3; k++) for (let i = 0; i < 12; i++) into.face(rings[k][i], rings[k][(i + 1) % 12], rings[k + 1][(i + 1) % 12], rings[k + 1][i]);
      into.face(...rings[3]);
    };
    const [tall, small] = [new Solid(), new Solid()];
    const r = Math.min(w, d) / 2;
    crystal(tall, 0, 0, r * 0.84, h + 0.12, 0.12 * rand(), rand() * 6.3);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      crystal(tall, x * (w / 2 - r * 0.42), z * (d / 2 - r * 0.42), r * (0.38 + 0.14 * rand()), h * (0.42 + 0.42 * rand()), 0.12 + 0.12 * rand(), Math.atan2(z, x));
    }
    for (let i = 0; i < (this.low ? 5 : 11); i++) {
      const a = (i / 11) * Math.PI * 2 + 0.4 * rand();
      const size = 0.1 + 0.16 * rand();
      const long = 0.5 + 1.1 * rand();
      crystal(small, Math.cos(a) * w * 0.44, Math.sin(a) * d * 0.44, size, long, long * (0.25 + 0.4 * rand()), a);
    }
    this.put(b, tall, { color: b.color, pattern: Pattern.Ice });
    this.put(b, small, { color: lighter(b.color, 0.35), pattern: Pattern.Ice });
    return true;
  }

  // An iron fence on a low wall. (You can't see or shoot through it, so it
  // mustn't look as if you could: the bars stand against a dark panel.)
  private railing(b: Box): boolean {
    const [w, h, d] = b.size;
    const wide = w >= d;
    const [long, deep] = wide ? [w / 2, d / 2] : [d / 2, w / 2];
    const y = h / 2;
    const s = new Solid();
    const base = new Solid();
    const put = (into: Solid, x0: number, x1: number, y0: number, y1: number, z: number, bevel: number) => {
      if (wide) into.block([x0, y0, -z], [x1, y1, z], bevel, "-y");
      else into.block([-z, y0, x0], [z, y1, x1], bevel, "-y");
    };
    put(base, -long, long, -y, -y + 0.3, deep + 0.02, 0.03);
    put(s, -long, long, -y + 0.3, y - 0.16, 0.02, 0);
    for (const at of [-y + 0.38, y - 0.24]) put(s, -long, long, at, at + 0.05, 0.05, 0.01);
    const n = Math.round((long * 2) / 0.19);
    for (let i = 0; i <= n; i++) {
      const x = -long + 0.03 + (i / n) * (long * 2 - 0.06);
      const post = i % 12 === 0 || i === n;
      const [r, top] = post ? [0.055, y + 0.12] : [0.016, y];
      put(s, x - r, x + r, -y + 0.3, top - 0.1, r + 0.03, post ? 0.012 : 0);
      const tip: P2[] = wide ? [[x - r * 1.6, r * 1.6], [x + r * 1.6, r * 1.6], [x + r * 1.6, -r * 1.6], [x - r * 1.6, -r * 1.6]] : [[-r * 1.6, x + r * 1.6], [r * 1.6, x + r * 1.6], [r * 1.6, x - r * 1.6], [-r * 1.6, x - r * 1.6]];
      s.column(tip, top - 0.11, [[0, 0], [-r * 1.5, 0.14]], false);
    }
    this.put(b, base, { color: "#6f6a7c", pattern: Pattern.Rock });
    this.put(b, s, { color: IRON, pattern: Pattern.Metal });
    return true;
  }

  // The trunk of a great old tree: furrowed, wider at its foot, with a few
  // leafy boughs under whatever it carries.
  private trunk(b: Box): boolean {
    const [w, h, d] = b.size;
    const rand = chance(...b.pos);
    const phase = [rand() * 9, rand() * 9];
    const around = this.low ? 14 : 28;
    const rows = Math.max(4, Math.round(h / (this.low ? 1.6 : 0.6)));
    const s = new Solid().sheet(around, rows, (i, k) => {
      const a = -(((i % around) / around) * Math.PI * 2);
      const t = k / rows;
      const [c, n] = [Math.cos(a), Math.sin(a)];
      // A rounded square, so it fills the block it stands for.
      const square = 1 / (Math.abs(c) ** 5 + Math.abs(n) ** 5) ** (1 / 5);
      const furrow = 0.045 * Math.sin(a * 9 + phase[0] + 1.4 * Math.sin(t * h * 0.7)) + 0.03 * Math.sin(a * 17 + phase[1] + t * h * 0.5);
      const root = Math.max(0, 1 - (t * h) / 1.1);
      const flare = root * root * (0.16 + 0.14 * Math.sin(a * 5 + phase[1]));
      const r = square * (0.97 - 0.07 * t) + furrow + flare / Math.min(w, d);
      return [(c * r * w) / 2, -h / 2 + t * h, (n * r * d) / 2];
    });
    this.put(b, s, { color: "#6b4a30", pattern: Pattern.Bark });
    const boughs = h > 3.5 ? 4 : 0;
    for (let i = 0; i < boughs; i++) {
      const a = (i / boughs) * Math.PI * 2 + rand() * 0.8;
      const out = w * 0.5 + 0.5 + rand() * 0.7;
      const k = 1.25 + rand() * 0.5;
      this.model(b, rand() < 0.5 ? "bush1" : "bush2", [Math.cos(a) * out, h / 2 - 1.35 * k, Math.sin(a) * out], rand() * 6.3, [k, k * 0.9, k]);
    }
    return true;
  }

  // What gathers along a wall: ivy climbing it, ferns, fallen bits of stone.
  private overgrow(b: Box, rim = false): void {
    if (this.low || b.size[1] < 1.6) return;
    const ground = this.floor ? family(this.floor.color) : "plain";
    const green = ground === "grass" ? 1 : ground === "stone" || ground === "sand" ? 0.35 : 0;
    const rand = chance(b.pos[0], b.pos[2], b.size[0], 5);
    const y = -b.size[1] / 2;
    for (const side of this.sides(b)) {
      if (rim && !this.inward(b, side)) continue;
      const yaw = Math.atan2(side.out[0], side.out[1]);
      for (const [p, q] of this.free(b, side, y + 0.08, true)) {
        for (let t = p + 1.2 + rand() * 2.5; t < q - 1.1; t += 2.4 + rand() * 4.6) {
          const at = (o: number): P3 => [side.a[0] + side.dir[0] * t + side.out[0] * o, y, side.a[1] + side.dir[1] * t + side.out[1] * o];
          if (!this.clearOf(...this.at(b, ...at(0)))) continue;
          const pick = rand();
          if (pick < 0.42 * green) {
            const tall = Math.min(1.25, (b.size[1] - 0.45) / 2.9);
            if (tall > 0.45) this.model(b, rand() < 0.55 ? "ivy1" : "ivy2", at(0.02), yaw, [0.85 + rand() * 0.4, tall * (0.75 + rand() * 0.25), 1]);
          } else if (pick < 0.6 * green) this.model(b, "fern", at(0.28), rand() * 6.3, [0.62, 0.7, 0.62]);
          else if (pick < 0.72 * green && ground === "grass") this.model(b, rand() < 0.5 ? "flowers1" : "flowers2", at(0.3), rand() * 6.3, [0.6, 0.75, 0.6]);
          else if (pick > 0.72) this.model(b, rand() < 0.5 ? "rubble1" : "rubble2", at(0.05), yaw, [1, 1, 1], lighter(b.color, 0.1));
        }
      }
    }
  }

  // Lit windows where a wall is tall and clear enough for one.
  private windows(b: Box): void {
    if (this.buried) return; // (nothing but rock behind those walls)
    const h = b.size[1];
    if (h < 4.4) return;
    const rand = chance(b.pos[2], b.pos[0], h);
    for (const side of this.sides(b)) {
      if (side.long < 3.4) continue;
      const tall = Math.min(3.2, h - 2.2);
      const k = tall / 5.4; // (window2 is 5.4 m tall, 3 m wide)
      const y0 = -h / 2 + (h - tall) * (h > 8 ? 0.62 : 0.5);
      const clear = this.free(b, side, y0 + 0.2).flatMap(([p, q]) => this.free(b, side, y0 + tall * 0.8).map(([r, t]): Run => [Math.max(p, r), Math.min(q, t)])).filter(([p, q]) => q - p > 2.4);
      for (const [p, q] of clear) {
        const n = Math.floor((q - p) / 5) || 1;
        for (let i = 0; i < n; i++) {
          const t = p + ((i + 0.5) / n) * (q - p);
          const at: P3 = [side.a[0] + side.dir[0] * t, y0, side.a[1] + side.dir[1] * t];
          const [wx, wy, wz] = this.at(b, ...at);
          if (wy < this.wet) continue;
          if (rand() < 0.86 && this.clearOf(wx, wy + tall / 2, wz)) this.model(b, "window2", at, Math.atan2(side.out[0], side.out[1]), [k, k, Math.min(1, k * 1.4)]);
        }
      }
    }
  }

  // ---- The wall round an arena ----

  private isRim(b: Box): boolean {
    const [w, h, d] = b.size;
    if (h < 2.5 || Math.min(w, d) > 2.6 || Math.max(w, d) < 10) return false;
    const a = w < d ? 0 : 1; // the way it's thin
    const p = b.pos[a * 2];
    return Math.abs(p - this.lo[a]) < 1.2 || Math.abs(p - this.hi[a]) < 1.2;
  }

  // Does this side of a wall face the middle of the map?
  private inward(b: Box, side: Side): boolean {
    const [x, z] = [(this.lo[0] + this.hi[0]) / 2 - b.pos[0], (this.lo[1] + this.hi[1]) / 2 - b.pos[2]];
    return side.out[0] * x + side.out[1] * z > Math.max(Math.abs(x), Math.abs(z)) * 0.7;
  }

  // Battlements, buttresses, torches and banners, and a tower outside each corner.
  private rampart(b: Box): boolean {
    const [w, h, d] = b.size;
    const along = w > d;
    const color = b.color;
    if (along) {
      const z = Math.sign(b.pos[2]) * 1.45;
      for (const s of [-1, 1]) this.model(b, "cornerTower", [s * (w / 2 + 0.95), -h / 2, z], 0, [1, (h + 4.6) / 12.9, 1], color);
    }
    const side = this.sides(b).find((s) => this.inward(b, s));
    if (!side) return false;
    const trim: Paint = { color: lighter(b.color), pattern: Pattern.Rock };
    const s = new Solid();
    // (Its foot may be behind a terrace.)
    const y1 = h / 2;
    let y0 = -y1;
    while (y0 < y1 - 3 && this.free(b, side, y0 + 0.15).reduce((n, [p, q]) => n + q - p, 0) < side.long * 0.4) y0 += 0.25;
    const thick = Math.min(w, d);
    const foot = y1 - y0 > 4 ? 0.8 : 0.45;
    this.ring(b, s, y0, [[0.16, 0], [0.16, foot * 0.7], [0, foot]], { at: y0 + 0.1, below: true });
    // The wall walk's cornice, on small corbels.
    this.ring(b, s, y1, [[0, -0.62], [0.05, -0.55], [0.05, -0.45], [0.14, -0.3], [0.14, -0.04], [0.1, 0.02], [-thick / 2, 0.02]], { at: y1 - 0.2 });
    // Merlons: the wall's teeth.
    const teeth = new Solid();
    const caps = new Solid();
    const long = side.long;
    const step = 1.75;
    const n = Math.max(2, Math.round(long / step));
    const rand = chance(...b.pos, long);
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * long - long / 2;
      const half = (long / n) * 0.29;
      const tall = 0.92 + rand() * 0.03;
      const across = thick / 2 - 0.1;
      const lo: P3 = along ? [t - half, y1, -across] : [-across, y1, t - half];
      const hi: P3 = along ? [t + half, y1 + tall, across] : [across, y1 + tall, t + half];
      teeth.block(lo, hi, 0.03, "-y");
      const o: P2[] = along
        ? [[t - half, across], [t + half, across], [t + half, -across], [t - half, -across]]
        : [[-across, t + half], [across, t + half], [across, t - half], [-across, t - half]];
      caps.column(o, y1 + tall, [[0, -0.05], [0.07, 0.01], [0.07, 0.09], [-across * 0.55, 0.26]]);
    }
    this.put(b, s, trim);
    this.put(b, teeth, { color: b.color, pattern: Pattern.Brick });
    this.put(b, caps, trim);
    // Buttresses, with a torch or a banner in every bay.
    const bays = Math.max(1, Math.round(long / 8));
    const piers = new Solid();
    const free = this.free(b, side, y0 + 2);
    const clear = (t: number, r: number) => free.some(([p, q]) => p <= t - r && q >= t + r);
    for (let i = 0; i <= bays; i++) {
      const t = Math.min(long - 0.6, Math.max(0.6, (i / bays) * long));
      if (clear(t, 0.5) && this.open(...this.at(b, side.a[0] + side.dir[0] * t, y0 + 2, side.a[1] + side.dir[1] * t))) this.pier(piers, side, t, 1.0, 0.2, y0, y1 - 0.5);
      const m = ((i + 0.5) / bays) * long;
      if (i === bays || y1 - y0 < 4 || !clear(m, 1)) continue;
      const at = (y: number, o: number): P3 => this.at(b, side.a[0] + side.dir[0] * m + side.out[0] * o, y, side.a[1] + side.dir[1] * m + side.out[1] * o);
      const yaw = Math.atan2(side.out[0], side.out[1]);
      if (!this.clearOf(...at(y0 + 2.7, 0))) continue;
      if (i % 2) this.props.push({ kind: "banner", pos: [...at(y1 - 0.9, 0.12)], yaw, size: [1.3, Math.min(3.4, y1 - y0 - 2.4)], ...(this.snakes ? { color: "#1f5a3c", name: "snake" } : { color: ["#8c2a3c", "#2f4f9e", "#3b2a6b", "#3f7a4a"][Math.floor(rand() * 4)] }) });
      else this.props.push({ kind: "sconce", pos: [...at(y0 + 2.7, 0.32)], yaw, light: true });
    }
    this.put(b, piers, trim);
    this.overgrow(b, true);
    return false;
  }

  // A wall of tree trunks set side by side, sharpened at the top.
  private stockade(b: Box): boolean {
    const [w, h, d] = b.size;
    const along = w > d;
    const [long, thick] = along ? [w, d] : [d, w];
    const rand = chance(...b.pos, long);
    const n = Math.round(long / 0.46);
    const s = new Solid();
    const r = long / n / 2;
    for (let i = 0; i < n; i++) {
      const t = -long / 2 + (i + 0.5) * r * 2;
      const o: P2[] = [];
      const turn = rand() * 6;
      const k = r * (0.96 + rand() * 0.1);
      for (let j = 0; j < 7; j++) {
        const a = turn - (j / 7) * Math.PI * 2;
        const [x, z] = [t + Math.cos(a) * k, Math.sin(a) * (thick / 2) * (0.96 + 0.08 * rand())];
        o.push(along ? [x, z] : [z, x]);
      }
      if (!along) o.reverse();
      const top = h / 2 + 0.1 + rand() * 0.25;
      s.column(o, 0, [[0, -h / 2], [0, top - 0.34], [-r * 0.94, top + 0.12]], false);
    }
    this.put(b, s, { color: b.color, pattern: Pattern.Bark, only: "near" });
    const rails = new Solid();
    for (const y of [-h / 2 + h * 0.3, -h / 2 + h * 0.78]) {
      const deep = thick / 2 + 0.05;
      rails.block(along ? [-long / 2, y - 0.09, -deep] : [-deep, y - 0.09, -long / 2], along ? [long / 2, y + 0.09, deep] : [deep, y + 0.09, long / 2], 0.02);
    }
    this.put(b, rails, { color: darker(b.color, 0.2), pattern: Pattern.Grain, grain: along ? 0 : 2 });
    this.put(b, new Solid().block([-w / 2, -h / 2, -d / 2], [w / 2, h / 2 + 0.15, d / 2]), { color: b.color, pattern: Pattern.Bark, only: "far" });
    return true;
  }

  // A tall wall of green: overgrown, bushes along its foot.
  private thicket(b: Box): boolean {
    this.rock(b, b.color, b.color, Pattern.Leaf);
    const rand = chance(...b.pos);
    for (const side of this.sides(b)) {
      if (!this.inward(b, side)) continue;
      for (const [p, q] of this.free(b, side, -b.size[1] / 2 + 0.6)) {
        for (let t = p + 1 + rand() * 2; t < q - 1; t += 2.2 + rand() * 2.6) {
          const k = 1.0 + rand() * 0.55;
          this.model(b, rand() < 0.5 ? "bush1" : "bush2", [side.a[0] + side.dir[0] * t, -b.size[1] / 2, side.a[1] + side.dir[1] * t], rand() * 6.3, [k, k * 1.1, k]);
        }
      }
    }
    return true;
  }

  // ---- Wood ----

  private wood(b: Box): boolean {
    const [w, h, d] = b.size;
    const thin = Math.min(w, d);
    const long = Math.max(w, d);
    if (h <= 0.65 && thin >= 0.8) return this.deck(b);
    if (this.woods && h >= 1.9 * long && long >= 1 && thin > long * 0.8) return this.trunk(b);
    if (long <= 0.95 && h >= 1.3) return this.post(b);
    if (thin <= 0.6) return h >= 0.7 ? this.palisade(b) : this.beam(b);
    if (long <= 4.2 && h <= 4.2) return this.crates(b);
    return this.scaffold(b);
  }

  // Boards laid side by side over beams. l: the way you walk (0: x, 2: z).
  private boards(s: Solid, l: 0 | 2, half: P3, top: number, thick: number, rand: () => number, over = 0.04): void {
    const c = l === 0 ? 2 : 0;
    // (From below they're one flat face, just under the gaps between them.)
    const y = top - thick - 0.006;
    s.face([-half[0], y, -half[2]], [half[0], y, -half[2]], [half[0], y, half[2]], [-half[0], y, half[2]]);
    if (over < 0) {
      // Lengthwise, in pieces of a few meters, their ends staggered.
      const rows = Math.max(1, Math.round((half[c] * 2) / 0.27));
      const wide = (half[c] * 2) / rows;
      for (let r = 0; r < rows; r++) {
        for (let t = -half[l] - rand() * 3; t < half[l]; ) {
          const end = Math.min(half[l], t + 3.4 + rand() * 1.6);
          const lo = [0, top - thick, 0];
          const hi = [0, top - rand() * 0.012, 0];
          lo[l] = Math.max(-half[l], t) + 0.006;
          hi[l] = end - 0.006;
          lo[c] = -half[c] + r * wide + 0.008;
          hi[c] = lo[c] + wide - 0.016;
          if (hi[l] - lo[l] > 0.05) s.block(lo as unknown as P3, hi as unknown as P3, 0.012, "-y");
          t = end;
        }
      }
      return;
    }
    const n = Math.max(1, Math.round((half[l] * 2) / 0.27));
    const step = (half[l] * 2) / n;
    for (let i = 0; i < n; i++) {
      const lo = [0, top - thick, 0];
      const hi = [0, top - rand() * 0.012, 0];
      lo[l] = -half[l] + i * step + 0.008;
      hi[l] = lo[l] + step - 0.016;
      lo[c] = -half[c] - over * rand();
      hi[c] = half[c] + over * rand();
      s.block(lo as unknown as P3, hi as unknown as P3, 0.012, "-y");
    }
  }

  // A wooden bridge or platform.
  private deck(b: Box): boolean {
    const half: P3 = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2];
    const l = half[0] >= half[2] ? 0 : 2;
    const c = l === 0 ? 2 : 0;
    const rand = chance(...b.pos);
    const top = half[1];
    const s = new Solid();
    this.boards(s, l, half, top, 0.07, rand);
    this.put(b, s, { color: b.color, pattern: Pattern.Grain, grain: c, only: "near" });
    // Beams under it, and one along each edge.
    const beams = new Solid();
    const n = Math.max(2, Math.round((half[c] * 2) / 1.5) + 1);
    for (let i = 0; i < n; i++) {
      const at = -half[c] + 0.1 + (i / (n - 1)) * (half[c] * 2 - 0.2);
      const lo = [0, -half[1], 0];
      const hi = [0, top - 0.06, 0];
      lo[l] = -half[l] + 0.02;
      hi[l] = half[l] - 0.02;
      lo[c] = at - 0.09;
      hi[c] = at + 0.09;
      beams.block(lo as unknown as P3, hi as unknown as P3, 0.02);
    }
    this.put(b, beams, { color: darker(b.color), pattern: Pattern.Grain, grain: l });
    this.put(b, new Solid().block([-half[0], top - 0.07, -half[2]], [half[0], top - 0.005, half[2]]), { color: b.color, pattern: Pattern.Wood, only: "far" });
    return true;
  }

  private post(b: Box): boolean {
    const [x, y, z] = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2];
    const s = new Solid().block([-x, -y, -z], [x, y, z], Math.min(0.06, x * 0.3), "-y");
    this.put(b, s, { color: b.color, pattern: Pattern.Grain });
    const bands = new Solid();
    const outline: P2[] = [[-x, z], [x, z], [x, -z], [-x, -z]];
    for (const at of [-y + 0.25, y - 0.35]) bands.column(outline, at, [[0, 0], [0.015, 0.005], [0.015, 0.095], [0, 0.1]], false);
    this.put(b, bands, { color: IRON, pattern: Pattern.Metal, only: "near" });
    return true;
  }

  private beam(b: Box): boolean {
    const [x, y, z] = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2];
    this.put(b, new Solid().block([-x, -y, -z], [x, y, z], Math.min(0.03, y * 0.4)), { color: b.color, pattern: Pattern.Grain, grain: x > z ? 0 : 2 });
    return true;
  }

  // A wall of upright planks between posts.
  private palisade(b: Box): boolean {
    const half: P3 = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2];
    const l = half[0] >= half[2] ? 0 : 2;
    const c = l === 0 ? 2 : 0;
    const rand = chance(...b.pos);
    const s = new Solid();
    const n = Math.max(1, Math.round((half[l] * 2) / 0.24));
    const step = (half[l] * 2) / n;
    const put = (into: Solid, along: [number, number], y: [number, number], deep: number, bevel: number) => {
      const lo = [0, y[0], 0];
      const hi = [0, y[1], 0];
      lo[l] = along[0];
      hi[l] = along[1];
      lo[c] = -deep;
      hi[c] = deep;
      into.block(lo as unknown as P3, hi as unknown as P3, bevel);
    };
    for (let i = 0; i < n; i++) put(s, [-half[l] + i * step + 0.006, -half[l] + (i + 1) * step - 0.006], [-half[1], half[1] - 0.02 - rand() * 0.05], half[c] * (0.62 + rand() * 0.08), 0.015);
    this.put(b, s, { color: b.color, pattern: Pattern.Grain, only: "near" });
    const frame = new Solid();
    for (const y of [-half[1] + Math.min(0.3, half[1] * 0.4), half[1] - Math.min(0.3, half[1] * 0.4)]) put(frame, [-half[l], half[l]], [y - 0.08, y + 0.08], half[c] * 0.96, 0.02);
    const posts = Math.max(1, Math.round((half[l] * 2) / 2.6));
    for (let i = 0; i <= posts; i++) {
      const at = Math.min(half[l] - 0.09, Math.max(-half[l] + 0.09, -half[l] + (i / posts) * half[l] * 2));
      put(frame, [at - 0.09, at + 0.09], [-half[1], half[1]], half[c], 0.025);
    }
    this.put(b, frame, { color: darker(b.color, 0.2), pattern: Pattern.Grain });
    this.put(b, new Solid().block([-half[0] * 0.99, -half[1], -half[2] * 0.99], [half[0] * 0.99, half[1] - 0.04, half[2] * 0.99]), { color: b.color, pattern: Pattern.Wood, only: "far" });
    return true;
  }

  // Crates and barrels, stacked to fill the block.
  private crates(b: Box): boolean {
    const [w, h, d] = b.size;
    const cells = [w, h, d].map((v) => Math.max(1, Math.round(v / 1.25)));
    const [cw, ch, cd] = [w / cells[0], h / cells[1], d / cells[2]];
    const rand = chance(...b.pos, w);
    for (let i = 0; i < cells[0]; i++) {
      for (let j = 0; j < cells[1]; j++) {
        for (let k = 0; k < cells[2]; k++) {
          const at: P3 = [-w / 2 + (i + 0.5) * cw, -h / 2 + j * ch, -d / 2 + (k + 0.5) * cd];
          const quarter = Math.floor(rand() * 4);
          const [sx, sz] = quarter % 2 ? [cd, cw] : [cw, cd];
          const pick = rand();
          if (i > 0 && i < cells[0] - 1 && j < cells[1] - 1 && k > 0 && k < cells[2] - 1) continue; // buried
          // Something else on top of the pile, now and then.
          const lone = cells[0] * cells[1] * cells[2] === 1;
          const other = j === cells[1] - 1 && !lone && pick > 0.8;
          const name = other ? (pick > 0.93 ? "sacks" : pick > 0.87 ? "casks" : "barrel") : ["crate1", "crate2", "crate3"][Math.floor((pick / 0.8) * 3) % 3];
          this.model(b, name, at, (quarter * Math.PI) / 2, [sx, ch, sz], b.color);
        }
      }
    }
    return true;
  }

  // A big timber platform: posts, rails and cladding under a deck.
  private scaffold(b: Box): boolean {
    const half: P3 = [b.size[0] / 2, b.size[1] / 2, b.size[2] / 2];
    const rand = chance(...b.pos);
    const y = half[1];
    const l = half[0] >= half[2] ? 0 : 2;
    const lengthwise = half[l] > 6;
    const deck = new Solid();
    this.boards(deck, l, half, y, 0.08, rand, lengthwise ? -1 : 0.05);
    this.put(b, deck, { color: b.color, pattern: Pattern.Grain, grain: lengthwise === (l === 0) ? 0 : 2, only: "near" });
    const upright = new Solid();
    const level: Record<0 | 2, Solid> = { 0: new Solid(), 2: new Solid() }; // boards that lie, by which way
    const frame = new Solid();
    const inset = 0.07;
    for (const side of this.sides(b)) {
      // Clad only as far down as you can see it.
      let y0 = y;
      for (let i = 0; i <= 10; i++) {
        const at = -y + 0.06 + (i / 10) * (2 * y - 0.2);
        if (this.free(b, side, at).length) {
          y0 = i ? at - (2 * y) / 10 : -y;
          break;
        }
      }
      if (y - y0 < 0.1) continue;
      const at = (t: number, o: number): P2 => [side.a[0] + side.dir[0] * t + side.out[0] * o, side.a[1] + side.dir[1] * t + side.out[1] * o];
      const slab = (into: Solid, t0: number, t1: number, y0: number, y1: number, o0: number, o1: number, bevel: number) => {
        const [p, q] = [at(t0, o0), at(t1, o1)];
        into.block([Math.min(p[0], q[0]), y0, Math.min(p[1], q[1])], [Math.max(p[0], q[0]), y1, Math.max(p[1], q[1])], bevel);
      };
      if (side.long > 14 || y - y0 < 1.3) {
        const n = Math.max(1, Math.round((y - 0.08 - y0) / 0.28));
        const high = (y - 0.08 - y0) / n;
        const way = Math.abs(side.dir[0]) > 0.5 ? 0 : 2;
        for (let i = 0; i < n; i++) slab(level[way], 0.004, side.long - 0.004, y0 + i * high + 0.005, y0 + (i + 1) * high - 0.005, -inset - 0.06, -inset + rand() * 0.02 + 0.03, 0.014);
      } else {
        const n = Math.max(1, Math.round(side.long / 0.3));
        for (let i = 0; i < n; i++) slab(upright, (i / n) * side.long + 0.006, ((i + 1) / n) * side.long - 0.006, y0, y - 0.08, -inset - 0.06, -inset + rand() * 0.02, 0.012);
        for (const r of [y0 + 0.14, y - 0.24]) slab(frame, 0, side.long, r - 0.11, r + 0.11, -0.1, 0, 0.02);
      }
      const posts = Math.max(1, Math.round(side.long / (side.long > 14 ? 4.4 : 3)));
      if (y - y0 > 2.4 && side.long < 9) {
        // Crossed braces between the posts, one lapped over the other.
        const [low, high] = [y0 + 0.25, y - 0.35];
        const floors = Math.max(1, Math.round((high - low) / (side.long / posts)));
        for (let i = 0; i < posts; i++) {
          for (let f = 0; f < floors; f++) {
            const [t0, t1] = [((i + 0.04) / posts) * side.long, ((i + 0.96) / posts) * side.long];
            const [v0, v1] = [low + ((high - low) * f) / floors, low + ((high - low) * (f + 1)) / floors];
            for (const [p, q, o] of [[t0, t1, -0.02], [t1, t0, 0]]) {
              const [a, e] = [at(p, o), at(q, o)];
              frame.bar([a[0], v0, a[1]], [e[0], v1, e[1]], 0.15, 0.05, [side.out[0], 0, side.out[1]]);
            }
          }
        }
      }
      for (let i = 0; i < posts; i++) {
        const t = i === 0 ? 0.12 : (i / posts) * side.long;
        slab(frame, t - 0.12, t + 0.12, y0, y - 0.07, -0.2, 0.02, 0.025);
      }
    }
    this.put(b, upright, { color: b.color, pattern: Pattern.Grain, only: "near" });
    for (const way of [0, 2] as const) this.put(b, level[way], { color: b.color, pattern: Pattern.Grain, grain: way, only: "near" });
    this.put(b, frame, { color: darker(b.color, 0.25), pattern: Pattern.Grain, grain: 0 });
    this.put(b, new Solid().block([-half[0] + 0.02, -y, -half[2] + 0.02], [half[0] - 0.02, y - 0.01, half[2] - 0.02]), { color: b.color, pattern: Pattern.Wood, only: "far" });
    return true;
  }

  // ---- Ramps ----

  private ramp(b: Box, kind: string): boolean {
    const [w, h, d] = b.size;
    if (h > 0.7 || (kind !== "wood" && kind !== "stone" && kind !== "rock")) return false;
    const half: P3 = [w / 2, h / 2, d / 2];
    // Which way it climbs: the axis that isn't level.
    const m = this.frame(b);
    const l: 0 | 2 = Math.abs(m.elements[1]) > Math.abs(m.elements[9]) ? 0 : 2;
    const c = l === 0 ? 2 : 0;
    const rand = chance(...b.pos);
    const edges = new Solid();
    const edge = (into: Solid, s: number, wide: number, y0: number, y1: number, bevel: number) => {
      const lo = [0, y0, 0];
      const hi = [0, y1, 0];
      lo[l] = -half[l];
      hi[l] = half[l];
      const [p, q] = [s * (half[c] - wide), s * (half[c] + 0.03)];
      lo[c] = Math.min(p, q);
      hi[c] = Math.max(p, q);
      into.block(lo as unknown as P3, hi as unknown as P3, bevel);
    };
    if (kind !== "wood") {
      for (const s of [-1, 1]) edge(edges, s, 0.2, -half[1] - 0.03, half[1] + 0.07, 0.03);
      this.put(b, edges, { color: lighter(b.color, kind === "rock" ? 0.06 : 0.22), pattern: Pattern.Rock });
      return false;
    }
    const s = new Solid();
    this.boards(s, l, half, half[1], 0.07, rand);
    // Cleats, so feet don't slip.
    const n = Math.max(2, Math.round((half[l] * 2) / 0.9));
    const cleats = new Solid();
    for (let i = 0; i < n; i++) {
      const at = -half[l] + ((i + 0.5) / n) * half[l] * 2;
      const lo = [0, half[1] - 0.02, 0];
      const hi = [0, half[1] + 0.028, 0];
      lo[l] = at - 0.045;
      hi[l] = at + 0.045;
      lo[c] = -half[c] + 0.16;
      hi[c] = half[c] - 0.16;
      cleats.block(lo as unknown as P3, hi as unknown as P3, 0.012, "-y");
    }
    const across = c;
    this.put(b, s, { color: b.color, pattern: Pattern.Grain, grain: across, only: "near" });
    this.put(b, cleats, { color: darker(b.color, 0.25), pattern: Pattern.Grain, grain: across, only: "near" });
    for (const t of [-1, 1]) edge(edges, t, 0.13, -half[1], half[1] + 0.05, 0.02);
    this.put(b, edges, { color: darker(b.color, 0.25), pattern: Pattern.Grain, grain: l });
    this.put(b, new Solid().block([-half[0], half[1] - 0.07, -half[2]], [half[0], half[1] - 0.004, half[2]]), { color: b.color, pattern: Pattern.Wood, only: "far" });
    this.stilts(b, m, l, half);
    return true;
  }

  // Posts holding a ramp up, where it's high enough to need them.
  private stilts(b: Box, m: THREE.Matrix4, l: 0 | 2, half: P3): void {
    const c = l === 0 ? 2 : 0;
    const s = new Solid();
    const n = Math.max(1, Math.round((half[l] * 2) / 2.6));
    const p = new THREE.Vector3();
    const wood = b.color;
    for (let i = 0; i <= n; i++) {
      for (const t of [-1, 1]) {
        const v = [0, -half[1], 0];
        v[l] = -half[l] + 0.2 + (i / n) * (half[l] * 2 - 0.4);
        v[c] = t * (half[c] - 0.1);
        const { x, y, z } = p.set(v[0], v[1], v[2]).applyMatrix4(m);
        const ground = this.ground(b, x, y - 0.5, z);
        if (ground === null || y - ground < 0.7 || y - ground > 14 || this.covered(b, x, y - 0.4, z)) continue;
        s.block([x - 0.08 - b.pos[0], ground - b.pos[1], z - 0.08 - b.pos[2]], [x + 0.08 - b.pos[0], y + 0.12 - b.pos[1], z + 0.08 - b.pos[2]], 0.015, "-y");
      }
    }
    if (!s.empty) this.still.add(s.geometry(), new THREE.Matrix4().setPosition(...b.pos), { color: darker(wood, 0.25), pattern: Pattern.Grain });
  }

  // ---- Rock, earth and hedges ----

  // Weathered rock: the sides are worn back in ledges, corners and edges are
  // rounded. Where another block stands against it, it stays as it was, so no
  // gap opens. A lawn on top hangs over the edge.
  private rock(b: Box, side: string, top: string, pattern: PatternId = Pattern.Rock): boolean {
    const [w, h, d] = b.size;
    const [x, y, z] = [w / 2, h / 2, d / 2];
    const boulder = Math.max(w, d) <= 4.5;
    const most = Math.min(0.5, Math.min(w, d) * 0.16, h * 0.22); // how deep it's worn
    const rand = chance(...b.pos);
    const phase = [rand() * 9, rand() * 9, rand() * 9];
    const wave = (px: number, py: number, pz: number): number =>
      0.5 + 0.22 * Math.sin(px * 0.9 + phase[0] + 1.3 * Math.sin(pz * 0.7 + py * 0.4)) + 0.16 * Math.sin(pz * 1.7 + px * 1.1 + phase[1]) + 0.12 * Math.sin(px * 3.1 - pz * 2.3 + py * 1.9 + phase[2]);
    // Layers of harder and softer stone.
    const layer = (py: number, px: number, pz: number): number => {
      const v = (py + b.pos[1]) * 1.35 + 0.35 * Math.sin((px + b.pos[0]) * 0.35 + (pz + b.pos[2]) * 0.28);
      const f = v - Math.floor(v);
      const hard = Math.abs(Math.sin(Math.floor(v) * 12.9898) * 43758.5453) % 1;
      return hard * 0.7 + 0.3 * (f < 0.18 ? 1 - f / 0.18 : f > 0.85 ? (f - 0.85) / 0.15 : 0);
    };
    const sides = this.sides(b);
    const open = sides.map((s) => ({ low: this.free(b, s, -y + 0.3), high: this.free(b, s, y - 0.2) }));
    const shown = (i: number, t: number, up: number): boolean => (up > 0 ? open[i].high : open[i].low).some(([p, q]) => t >= p - 0.01 && t <= q + 0.01);
    // A corner is rounded if you can see both sides of it. (By where it is: is
    // x, is z positive?)
    const R = Math.min(boulder ? 0.75 : 0.6, Math.min(w, d) * 0.3);
    const round = new Map<number, number>();
    sides.forEach((s, i) => {
      const next = sides[(i + 1) % 4];
      const both = [-1, 1].every((up) => shown(i, s.long - 0.15, up) && shown((i + 1) % 4, 0.15, up));
      round.set((next.a[0] > 0 ? 2 : 0) + (next.a[1] > 0 ? 1 : 0), both ? R : 0);
    });
    const lawn = family(top) === "grass";
    const flat = lawn ? Pattern.Grass : pattern === Pattern.Rock && w * d > 24 ? Pattern.Sand : pattern;
    // The top is level where you walk; its rim dips to meet the worn sides.
    const inset = Math.min(most + (lawn ? 0.55 : 0.3), Math.min(x, z) * 0.6);
    const [soft, dip] = lawn ? [0.8, 0.13] : boulder ? [0.6, 0.1] : [0.45, 0.045];
    for (const only of ["near", "far"] as const) {
      const cell = only === "far" || this.low ? 1.7 : boulder ? 0.4 : 0.55;
      const around: { which: number; t: number }[] = [];
      sides.forEach((face, which) => {
        const cols = Math.max(boulder ? 3 : 2, Math.round(face.long / cell));
        for (let i = 0; i < cols; i++) around.push({ which, t: (i / cols) * face.long });
      });
      const n = around.length;
      const rows = Math.max(2, Math.round(h / (cell * 0.8)));
      const plan = (i: number): P2 => {
        const { which, t } = around[i % n];
        const f = sides[which];
        return [f.a[0] + f.dir[0] * t, f.a[1] + f.dir[1] * t];
      };
      // The skin, so high up (meters from the foot) and so far out.
      const skin = (i: number, up: number, out = 0): P3 => {
        const { which, t } = around[i % n];
        let [px, pz] = plan(i);
        const py = -y + up;
        let [ox, oz] = [sides[which].out[0], sides[which].out[1]] as [number, number];
        const r = round.get((px > 0 ? 2 : 0) + (pz > 0 ? 1 : 0)) ?? 0;
        const [cx, cz] = [Math.abs(px) - x + r, Math.abs(pz) - z + r];
        if (r > 0 && cx > 0 && cz > 0) {
          const l = Math.hypot(cx, cz);
          [ox, oz] = [(Math.sign(px) * cx) / l, (Math.sign(pz) * cz) / l];
          [px, pz] = [Math.sign(px) * (x - r) + ox * r, Math.sign(pz) * (z - r) + oz * r];
        }
        let worn = most * (0.55 * wave(px + b.pos[0], py + b.pos[1], pz + b.pos[2]) + 0.45 * layer(py, px, pz));
        // Rounded at the top edge, and flush at the foot.
        const edge = h - up;
        if (edge < soft) worn = worn * 0.6 + ((soft - edge) / soft) ** 2 * (soft * 0.3);
        worn = worn * Math.min(1, 0.35 + up * 0.8);
        if (!shown(which, t, py)) worn = 0;
        return [px - ox * (worn - out), edge < 0.01 ? py - dip : py, pz - oz * (worn - out)];
      };
      this.put(b, new Solid().sheet(n, rows, (i, k) => skin(i, (k / rows) * h), true), { color: side, pattern, only });
      const line = (i: number): P3 => {
        const [px, pz] = plan(i);
        return [(px / x) * (x - inset), y, (pz / z) * (z - inset)];
      };
      const lid = new Solid();
      const hem = lawn ? 1 : 0;
      lid.sheet(n, 2 + hem, (i, k) => {
        if (k < hem) return skin(i, h - 0.2 - 0.3 * Math.abs(Math.sin((i % n) * 2.4 + phase[0]) * Math.cos((i % n) * 1.3 + phase[1])), 0.035);
        const e = skin(i, h, lawn ? 0.03 : 0);
        const l = line(i);
        return k === hem ? e : k === hem + 2 ? l : [e[0] + (l[0] - e[0]) * 0.35, y - dip * 0.22, e[2] + (l[2] - e[2]) * 0.35];
      }, true);
      lid.face(...Array.from({ length: n }, (_, i) => line(i)));
      this.put(b, lid, { color: top, pattern: flat, only });
    }
    if (!lawn) this.scree(b, side);
    return true;
  }

  // Stones that have come off a rock, lying at its foot.
  private scree(b: Box, color: string): void {
    if (this.low) return;
    const rand = chance(b.pos[2], b.pos[0], b.size[2], 3);
    const y = -b.size[1] / 2;
    for (const side of this.sides(b)) {
      const yaw = Math.atan2(side.out[0], side.out[1]);
      for (const [p, q] of this.free(b, side, y + 0.08, true)) {
        for (let t = p + 0.9 + rand() * 1.5; t < q - 0.8; t += 1.6 + rand() * 3.4) {
          const o = -0.02 + rand() * 0.06;
          const at: P3 = [side.a[0] + side.dir[0] * t + side.out[0] * o, y, side.a[1] + side.dir[1] * t + side.out[1] * o];
          if (!this.clearOf(...this.at(b, ...at))) continue;
          if (rand() < 0.6) this.model(b, rand() < 0.5 ? "rubble1" : "rubble2", at, yaw, [1, 1.1, 1.15], color);
          else {
            const k = 0.3 + rand() * 0.22;
            this.model(b, `rock${1 + Math.floor(rand() * 3)}`, at, rand() * 6.3, [k, k * 0.8, k], color);
          }
        }
      }
    }
  }

  // Broken rock along the top of a map's rim, higher toward the outside.
  private crags(b: Box): void {
    const inner = this.sides(b).find((s) => this.inward(b, s));
    if (!inner) return;
    const thick = Math.min(b.size[0], b.size[2]);
    const cols = Math.round(inner.long / (this.low ? 2.4 : 1.1));
    const rand = chance(...b.pos);
    const phase = [rand() * 9, rand() * 9, rand() * 9];
    const s = new Solid().sheet(cols, 6, (i, k) => {
      const t = (i / cols) * inner.long;
      const w = t + b.pos[0] * 0.7 + b.pos[2] * 0.3;
      const tall = 0.7 + 1.5 * (0.5 + 0.3 * Math.sin(w * 0.31 + phase[0]) + 0.2 * Math.sin(w * 0.83 + phase[1])) * (0.55 + 0.45 * Math.abs(Math.sin(w * 1.7 + phase[2] + Math.sin(w * 0.6))));
      // From the wall's inner edge, up over the crest, and down outside.
      const [into, up] = ([[-0.02, -0.12], [-0.3, 0.34], [-0.62, 0.8], [-1, 1], [-1.45, 0.72], [-2.1, 0.25], [-2.6, -0.9]] as const)[k];
      const rough = k > 0 && k < 6 ? 0.22 * Math.sin(w * 2.9 + k * 2.1 + phase[1]) : 0;
      const out = into * Math.max(0.8, thick * 0.7) + (k > 1 ? rough : 0);
      return [inner.a[0] + inner.dir[0] * t + inner.out[0] * out, b.size[1] / 2 + up * tall + (k > 0 ? rough * 0.7 : 0), inner.a[1] + inner.dir[1] * t + inner.out[1] * out];
    });
    this.put(b, s, { color: b.color, pattern: Pattern.Rock });
  }

  // Clipped hedges, as many bushes as it takes.
  private hedge(b: Box): boolean {
    const [w, h, d] = b.size;
    const turned = d > w;
    const [long, deep] = turned ? [d, w] : [w, d];
    const n = Math.max(1, Math.round(long / 2.1));
    const rows = Math.max(1, Math.round(deep / 1.3));
    const tall = h > 1.9;
    const [mw, mh, md] = tall ? [2.0, 2.75, 0.95] : [2.0, 1.2, 0.9]; // (the models, without stray leaves)
    const rand = chance(...b.pos);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < rows; k++) {
        const t = -long / 2 + ((i + 0.5) / n) * long;
        const o = -deep / 2 + ((k + 0.5) / rows) * deep;
        const at: P3 = [turned ? o : t, -h / 2, turned ? t : o];
        this.model(b, tall ? "hedgeTall" : "hedge", at, (turned ? Math.PI / 2 : 0) + (rand() < 0.5 ? Math.PI : 0), [long / n / mw, h / mh, deep / rows / md], b.color);
      }
    }
    return true;
  }
}
