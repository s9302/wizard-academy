// The game's 3D models: castle pieces, people, creatures, furniture. They're
// made in Blender by the scripts in models/ and come as a few "pack" files
// (whole numbers, zipped). This unpacks them; staticBatch.ts puts the still
// ones in a level, figure.ts builds people from theirs, and beast.ts monsters.

import academy from "../models/academy.pack?url";
import arena from "../models/arena.pack?url";
import brooms from "../models/brooms.pack?url";
import castle from "../models/castle.pack?url";
import chamber from "../models/chamber.pack?url";
import cloister from "../models/cloister.pack?url";
import dorms from "../models/dorms.pack?url";
import elves from "../models/elves.pack?url";
import forest from "../models/forest.pack?url";
import furniture from "../models/furniture.pack?url";
import lake from "../models/lake.pack?url";
import library from "../models/library.pack?url";
import liondor from "../models/liondor.pack?url";
import monsters from "../models/monsters.pack?url";
import nature from "../models/nature.pack?url";
import people from "../models/people.pack?url";
import quidditch from "../models/quidditch.pack?url";
import school from "../models/school.pack?url";
import shack from "../models/shack.pack?url";
import snakerins from "../models/snakerins.pack?url";
import sorting from "../models/sorting.pack?url";
import things from "../models/things.pack?url";
import vault from "../models/vault.pack?url";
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
  skin: Uint8Array | null; // for what bends: four joints (SKIN_JOINTS), and how much each counts x 255
  moves: { by: Int8Array; far: number; names: string[] } | null; // a face: how each shape moves each corner, and turns it (faceMoves.ts)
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
  face: Pattern.Face, eye: Pattern.Eye, hair: Pattern.Hair, stubble: Pattern.Stubble,
  fur: Pattern.Fur, scales: Pattern.Scales, bone: Pattern.Bone, hide: Pattern.Hide, membrane: Pattern.Membrane, ice: Pattern.Ice, slit: Pattern.Slit,
  jelly: Pattern.Jelly, shroud: Pattern.Shroud,
};
// Kinds of lit glass (glowBatch.ts draws their leading), and the kind you can
// see through (clearGlass.ts).
export const GLASS: Record<string, number> = { glass: 1, stained: 2, rose: 3, clear: 4 };

// The joints that corners of a bending model hang from, by number: the names
// in motion/rig.ts, and a few that swing by themselves (figure.ts). Numbers
// after the last are the points of its skirt.
export const SKIN_JOINTS: string[] = [];

type Header = { joints?: string[]; models: Record<string, { n: number; t: number; lo: number[]; hi: number[]; uv: number; mats: string[]; lamps?: number[][]; pos: number; nor: number; tex: number; sur: number; idx: number; skin?: number; moves?: number; shapes?: string[]; far?: number } & Record<string, unknown>> };

const models = new Map<string, Model>();

// Undoes _diff() in models/lib/pack.py: numbers written as steps from the one
// before, a column at a time, the low bytes of all of them first.
function steps(from: Uint8Array, at: number, rows: number, columns: number, bytes: 1 | 2, out: Uint8Array | Int8Array | Uint16Array | Int16Array): void {
  const count = rows * columns;
  for (let c = 0, i = at; c < columns; c++) {
    let now = 0;
    for (let r = 0, to = c; r < rows; r++, i++, to += columns) {
      const z = bytes === 2 ? from[i] | (from[i + count] << 8) : from[i];
      now += z & 1 ? -(z >> 1) - 1 : z >> 1;
      out[to] = now;
    }
  }
}

export function readPack(buffer: ArrayBuffer): Model[] {
  const view = new DataView(buffer);
  if (view.getUint32(0, false) !== 0x57414b32) throw new Error("not a model pack");
  const size = view.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size))) as Header;
  if (head.joints) SKIN_JOINTS.splice(0, Infinity, ...head.joints);
  const data = new Uint8Array(buffer, 8 + size);
  return Object.entries(head.models).map(([name, m]) => {
    const q = new Uint16Array(m.n * 3);
    steps(data, m.pos, m.n, 3, 2, q);
    const pos = new Float32Array(m.n * 3);
    for (let i = 0; i < pos.length; i++) pos[i] = m.lo[i % 3] + (q[i] / 65535) * Math.max(1e-6, m.hi[i % 3] - m.lo[i % 3]);
    const t = new Int16Array(m.n * 2);
    steps(data, m.tex, m.n, 2, 2, t);
    const uv = new Float32Array(m.n * 2);
    for (let i = 0; i < uv.length; i++) uv[i] = (t[i] / 32767) * m.uv;
    const nor = new Int8Array(m.n * 3);
    steps(data, m.nor, m.n, 3, 1, nor);
    const sur = new Uint8Array(m.n * 3);
    steps(data, m.sur, m.n, 3, 1, sur);
    let skin: Uint8Array | null = null;
    if (m.skin !== undefined) steps(data, m.skin, m.n, 8, 1, (skin = new Uint8Array(m.n * 8)));
    let moves: Model["moves"] = null;
    if (m.moves !== undefined) {
      moves = { by: new Int8Array(m.n * m.shapes!.length * 6), far: m.far!, names: m.shapes! };
      steps(data, m.moves, m.n, m.shapes!.length * 6, 1, moves.by);
    }
    // Triangles: how far back each corner was first used (0: a new one).
    const idx = new Uint16Array(m.t * 3);
    for (let i = 0, next = 0; i < idx.length; i++) {
      const back = data[m.idx + i] | (data[m.idx + idx.length + i] << 8);
      idx[i] = next - back;
      if (!back) next++;
    }
    return {
      name,
      n: m.n,
      pos,
      uv,
      nor,
      sur,
      idx,
      skin,
      moves,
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

// Loads some packs, once. (Asking again after a failure tries again.)
function once(...packs: string[]): () => Promise<void> {
  let loading: Promise<void> | null = null;
  return () =>
    (loading ??= Promise.all(packs.map(loadPack)).then(
      () => {},
      (error) => {
        loading = null;
        throw error;
      },
    ));
}
export const loadModels = once(castle, quidditch, academy, liondor, cloister, dorms, elves, snakerins, forest, shack, school, library, lake, chamber, sorting, nature, furniture, arena, weapons, people, brooms);
// Monsters, pickups, boulders: there are none in the academy, so nobody has to
// wait for them at the gate.
export const loadArenas = once(monsters, things, vault);

export function model(name: string): Model {
  const m = models.get(name);
  if (!m) throw new Error(`no model called ${name}`);
  return m;
}
// One made on the spot (guns/models.ts).
export const addModel = (m: Model): void => void models.set(m.name, m);
export const hasModel = (name: string): boolean => models.has(name);
export const modelNames = (): string[] => [...models.keys()];
