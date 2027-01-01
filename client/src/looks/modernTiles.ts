// The modern look's surfaces: color, normal, and roughness + shading + height,
// scanned from real ones (all CC0, public/textures/CREDITS.md). Each map has
// its own two or three dozen of them, as texture arrays: the ones you see most
// of at 2048 pixels, the others at 1024.

import * as THREE from "three";
import type { SolidMap } from "../../../shared/src/levels/solidMap.ts";
import { REAL_ATLAS } from "../graphics/realAtlas.ts";
import { realTexture } from "../graphics/realLook.ts";
import { screenNumber } from "../graphics/screen.ts";
import { quality, ultra } from "../quality.ts";
import type { TileDone, TileJob } from "./tiles.worker.ts";

const BASE = "/textures/modern/";
// Those with a 2048 version (tiles.py, kept with the map converter).
const SHARP = new Set(["plasterDirty", "plasterSand", "dust", "grassPatchy", "grass", "snow", "stones", "mud", "earth", "plasterCracked", "stoneCut", "concrete", "stoneField", "stoneThin", "brickRed", "plasterBeige"]);
const SHARP_MOST = 8; // on one map
// Nothing in them lines up, so a second, turned copy can hide that they repeat.
const LOOSE = /^(plaster|paint|concrete(?!Plates|Lines)|dust|dirt|mud|earth|grass|gravel|stones|sand|debris|snow|rock|asphalt|tar|rubble|cloth|hay|leaves|rust|iron)/;
const METAL = /^(tin$|treadPlate|shutter)/;

// What the shader wants to know about each texture (by its number in REAL_ATLAS).
const LAYERS = REAL_ATLAS.layers.length;
const blank = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
blank.needsUpdate = true;
blank.userData.shared = true; // (screen.ts)
const slot = () => ({ value: blank as THREE.Texture });
export const tileUniforms = {
  uColor: slot(), uNormal: slot(), uRough: slot(),
  uColor2: slot(), uNormal2: slot(), uRough2: slot(),
  // Its place in its array (+ 100: the sharp one's); loose + metal * 2 + snow * 4 + glass * 8.
  uSlots: { value: Array.from({ length: LAYERS }, () => new THREE.Vector2(0, 0)) },
};

// Graphics cards in computers read these two kinds; most phones don't, and get
// the plain pixels of a smaller version.
let packs: boolean | null = null;
function canPack(): boolean {
  if (packs !== null) return packs;
  const gl = document.createElement("canvas").getContext("webgl2");
  packs = !!gl?.getExtension("WEBGL_compressed_texture_s3tc") && !!gl.getExtension("WEBGL_compressed_texture_s3tc_srgb") && !!gl.getExtension("EXT_texture_compression_rgtc");
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return packs;
}

// ---- The workers ----

let workers: Worker[] = [];
const waiting: { job: TileJob; done: (levels: Uint8Array[]) => void; fail: (e: Error) => void }[] = [];
const busy = new Map<Worker, (typeof waiting)[number]>();
let nextId = 1;

function next(w: Worker): void {
  const task = waiting.shift();
  if (!task) {
    busy.delete(w);
    // (All done: each holds a few megabytes.)
    if (!busy.size) {
      for (const one of workers) one.terminate();
      workers = [];
    }
    return;
  }
  busy.set(w, task);
  w.postMessage(task.job);
}
function makeTile(url: string, size: number, kind: TileJob["kind"]): Promise<Uint8Array[]> {
  return new Promise((done, fail) => {
    waiting.push({ job: { id: nextId++, url, size, kind }, done, fail });
    const most = Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 2));
    if (workers.length < most) {
      const w = new Worker(new URL("./tiles.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<TileDone>) => {
        const task = busy.get(w);
        if ("error" in e.data) task?.fail(new Error(e.data.error));
        else task?.done(e.data.levels);
        next(w);
      };
      w.onerror = (e) => {
        busy.get(w)?.fail(new Error(e.message));
        next(w);
      };
      workers.push(w);
      next(w);
    }
  });
}

// One array: the same kind of picture of several surfaces.
async function makeArray(names: string[], which: "c" | "n" | "m", size: number): Promise<THREE.Texture> {
  const packed = canPack();
  const s = (packed ? size : size / 2) / (quality() === "low" ? 2 : 1);
  const tiles = await Promise.all(names.map((n) => makeTile(`${BASE}${n}.${which}.webp`, s, !packed ? "raw" : which === "n" ? "normal" : "color")));
  const mipmaps = tiles[0].map((first, l) => {
    const data = new Uint8Array(first.length * tiles.length);
    tiles.forEach((t, i) => data.set(t[l], i * first.length));
    const w = Math.max(1, s >> l);
    return { data, width: w, height: w };
  });
  let t: THREE.Texture;
  if (packed) t = new THREE.CompressedArrayTexture(mipmaps as never, s, s, names.length, which === "n" ? THREE.RED_GREEN_RGTC2_Format : (THREE.RGB_S3TC_DXT1_Format as never), THREE.UnsignedByteType);
  else {
    t = new THREE.DataArrayTexture(mipmaps[0].data, s, s, names.length);
    t.generateMipmaps = true;
  }
  if (which === "c") t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.anisotropy = ultra() ? 16 : 8;
  t.userData.shared = true;
  t.needsUpdate = true;
  // (Once it's on the card, the copy here isn't needed.)
  t.onUpdate = () => {
    t.onUpdate = null;
    t.mipmaps = packed ? mipmaps.map((m) => ({ ...m, data: null })) as never : t.mipmaps;
  };
  return t;
}

let have: { key: string; textures: THREE.Texture[] } | null = null;
let under: { key: string; job: Promise<void> } | null = null;

// Everything this map is made of. Resolves once it can be drawn.
export function loadTiles(map: SolidMap): Promise<void> {
  const names = new Set(["leaves", "bark"]);
  for (const [, , , photo] of map.head.palette) if (realTexture(photo)) names.add(photo!.replace("*", ""));
  const key = `${screenNumber()}:${[...names].sort().join()}`; // (a new canvas needs them again)
  if (have?.key === key) return Promise.resolve();
  if (under?.key === key) return under.job;
  const job = (async () => {
    // How much there is of each.
    const area = new Map<string, number>();
    const d = map.drawn;
    if (d) {
      for (let t = 0; t < d.index.length; t += 3) {
        const [a, b, c] = [d.index[t] * 3, d.index[t + 1] * 3, d.index[t + 2] * 3];
        const [ux, uy, uz, vx, vy, vz] = [d.pos[b] - d.pos[a], d.pos[b + 1] - d.pos[a + 1], d.pos[b + 2] - d.pos[a + 2], d.pos[c] - d.pos[a], d.pos[c + 1] - d.pos[a + 1], d.pos[c + 2] - d.pos[a + 2]];
        const name = map.head.palette[d.mat[a / 3]][3]?.replace("*", "") ?? "";
        area.set(name, (area.get(name) ?? 0) + Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx));
      }
    }
    const list = [...names].sort((a, b) => (area.get(b) ?? 0) - (area.get(a) ?? 0));
    const sharp = list.filter((n) => SHARP.has(n)).slice(0, SHARP_MOST);
    const rest = list.filter((n) => !sharp.includes(n));
    const sets = await Promise.all([...(["c", "n", "m"] as const).map((k) => makeArray(rest, k, 1024)), ...(["c", "n", "m"] as const).map((k) => (sharp.length ? makeArray(sharp, k, 2048) : blank))]);
    if (under?.key !== key) {
      for (const t of sets) if (t !== blank) t.dispose(); // (another map's wanted by now)
      return;
    }
    under = null;
    forgetTiles();
    const u = tileUniforms;
    [u.uColor.value, u.uNormal.value, u.uRough.value, u.uColor2.value, u.uNormal2.value, u.uRough2.value] = sets;
    REAL_ATLAS.layers.forEach(({ name }, i) => {
      const [a, b] = [rest.indexOf(name), sharp.indexOf(name)];
      u.uSlots.value[i].set(b >= 0 ? b + 100 : Math.max(0, a), +LOOSE.test(name) + 2 * +METAL.test(name) + 4 * +(name === "snow") + 8 * +(name === "glass"));
    });
    have = { key, textures: sets.filter((t) => t !== blank) };
  })();
  under = { key, job };
  job.catch(() => {
    if (under?.job === job) under = null;
  });
  return job;
}

// Gives back the card's memory.
export function forgetTiles(): void {
  const u = tileUniforms;
  for (const k of ["uColor", "uNormal", "uRough", "uColor2", "uNormal2", "uRough2"] as const) u[k].value = blank;
  for (const t of have?.textures ?? []) t.dispose();
  have = null;
}
