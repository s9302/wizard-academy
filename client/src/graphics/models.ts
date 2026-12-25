// The game's 3D models: castle pieces, people, creatures, furniture. They're
// made in Blender by the scripts in models/ and come as a few "pack" files
// (whole numbers, zipped). This unpacks them; staticBatch.ts puts the still
// ones in a level, and Avatar.ts builds people from theirs.

import arena from "../models/arena.pack?url";
import castle from "../models/castle.pack?url";
import furniture from "../models/furniture.pack?url";
import nature from "../models/nature.pack?url";
import weapons from "../models/weapons.pack?url";
import { Pattern, type PatternId } from "./surface.ts";

// One material of a model: a color by its role ("trim", "roof": each level
// has its own palette) or a fixed one ("#d9b45a"), and what it's made of.
export type ModelPart = { color: string; pattern: PatternId; glass: number; glow: boolean; fine: boolean };

export type Model = {
  name: string;
  n: number; // corners
  pos: Float32Array; // x, y, z
  nor: Int8Array; // direction x 127
  uv: Float32Array; // meters along the surface
  sur: Uint8Array; // openness x 255, tone x 127.5, part
  idx: Uint16Array;
  parts: ModelPart[];
  far: Model | null; // a simpler version for the distance (null: too small to see from there)
  lo: number[];
  hi: number[];
  lamps: number[][]; // each lit pane: its middle, the way it faces, its square meters
  extra: Record<string, unknown>;
};

const PATTERNS: Record<string, PatternId> = {
  plain: Pattern.Plain, grass: Pattern.Grass, brick: Pattern.Brick, wood: Pattern.Wood, sand: Pattern.Sand, slab: Pattern.Slab, roof: Pattern.Roof,
  grain: Pattern.Grain, rock: Pattern.Rock, metal: Pattern.Metal, cloth: Pattern.Cloth, leaf: Pattern.Leaf, bark: Pattern.Bark, foliage: Pattern.Foliage,
};
// Kinds of lit glass (glowBatch.ts draws their leading).
export const GLASS: Record<string, number> = { glass: 1, stained: 2, rose: 3 };

type Header = { models: Record<string, { n: number; t: number; lo: number[]; hi: number[]; uv: number; mats: string[]; lamps?: number[][]; pos: number; nor: number; tex: number; sur: number; idx: number } & Record<string, unknown>> };

const models = new Map<string, Model>();

export function readPack(buffer: ArrayBuffer): Model[] {
  const view = new DataView(buffer);
  if (view.getUint32(0, false) !== 0x57414b31) throw new Error("not a model pack");
  const size = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size))) as Header;
  const at = 8 + size;
  return Object.entries(head.models).map(([name, m]) => {
    const q = new Uint16Array(buffer, at + m.pos, m.n * 3);
    const pos = new Float32Array(m.n * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = m.lo[i % 3] + (q[i] / 65535) * Math.max(1e-6, m.hi[i % 3] - m.lo[i % 3]);
    const t = new Int16Array(buffer, at + m.tex, m.n * 2);
    const uv = new Float32Array(m.n * 2);
    for (let i = 0; i < uv.length; i++) uv[i] = (t[i] / 32767) * m.uv;
    return {
      name,
      n: m.n,
      pos,
      uv,
      nor: new Int8Array(buffer, at + m.nor, m.n * 3),
      sur: new Uint8Array(buffer, at + m.sur, m.n * 3),
      idx: new Uint16Array(buffer, at + m.idx, m.t * 3),
      parts: m.mats.map((mat) => {
        const [main, ...flags] = mat.split("+");
        const [color, pattern = "plain"] = main.split(":");
        return { color, pattern: PATTERNS[pattern] ?? Pattern.Plain, glass: GLASS[pattern] ?? 0, glow: flags.includes("glow"), fine: flags.includes("fine") };
      }),
      far: null,
      lo: m.lo,
      hi: m.hi,
      lamps: m.lamps ?? [],
      extra: m,
    };
  });
}

// Fetches a pack and keeps its models. (They're already zipped, whatever the
// server does; the browser unzips.)
export async function loadPack(url: string): Promise<void> {
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`models: ${r.status} for ${url}`);
  const data = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const found = new Map(readPack(data).map((m) => [m.name, m]));
  for (const [name, m] of found) {
    if (name.endsWith("~")) continue;
    m.far = found.get(`${name}~`) ?? null;
    models.set(name, m);
  }
}

// Everything the game needs, once. (Asking again after a failure tries again.)
let loading: Promise<void> | null = null;
export function loadModels(): Promise<void> {
  loading ??= Promise.all([castle, nature, furniture, arena, weapons].map(loadPack)).then(
    () => {},
    (error) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

export function model(name: string): Model {
  const m = models.get(name);
  if (!m) throw new Error(`no model called ${name}`);
  return m;
}
export const hasModel = (name: string): boolean => models.has(name);
export const modelNames = (): string[] => [...models.keys()];
