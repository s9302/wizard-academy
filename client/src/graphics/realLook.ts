// The Call of Duty maps' other looks (looks/mapLook.ts says what they are): the
// photographs that stand in for the storybook patterns, and which look shows.
// No other map changes. This file has those of "realistic" and "old";
// "modern" has its own (looks/modernTiles.ts), and a material of its own.
//
// The photos come as two pictures, a grid of square tiles listed in
// realAtlas.ts: their colors, and how high each spot stands out. They're
// fetched the first time a Call of Duty map is drawn this way, and copied into
// one texture array: color in rgb, height in alpha. All CC0; credits in
// public/textures/CREDITS.md.

import * as THREE from "three";
import type { SolidMap } from "../../../shared/src/levels/solidMap.ts";
import { lighterLook, lookShown, type MapLook, nowShown } from "../looks/mapLook.ts";
import { modernMaterial } from "../looks/modernLook.ts";
import { forgetTiles, loadTiles } from "../looks/modernTiles.ts";
import { quality } from "../quality.ts";
import { REAL_ATLAS } from "./realAtlas.ts";

let asked: MapLook = "storybook"; // what the room says

const placeholder = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1);
placeholder.needsUpdate = true;
placeholder.userData.shared = true; // (screen.ts)
export const realUniforms = {
  uRealOn: { value: 0 }, // 1: photos; 2: those of the old look
  uReal: { value: placeholder as THREE.DataArrayTexture },
};

// A texture by its name in the map's file ("name*": painted the palette's
// color). Null: none, the storybook look stays.
export type RealTexture = { layer: number; meters: number; laid: boolean; painted: boolean };
const byName = new Map(REAL_ATLAS.layers.map((l, layer) => [l.name, { layer, meters: l.meters, laid: l.laid === 1 }]));
export function realTexture(name: string | undefined): RealTexture | null {
  const found = name && byName.get(name.replace("*", ""));
  return found ? { ...found, painted: name.endsWith("*") } : null;
}

async function picture(url: string): Promise<ImageBitmap> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return createImageBitmap(await res.blob());
}

const sets = new Map<"realistic" | "old", Promise<THREE.DataArrayTexture>>();
function load(which: "realistic" | "old"): Promise<THREE.DataArrayTexture> {
  let job = sets.get(which);
  if (job) return job;
  job = (async () => {
    const old = which === "old";
    const [color, height] = await Promise.all([picture(old ? "/textures/old/old-color.webp" : REAL_ATLAS.color), picture(REAL_ATLAS.height)]);
    const { tile, columns, layers } = REAL_ATLAS;
    const size = old || quality() === "low" ? tile / 2 : tile;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const read = (from: ImageBitmap, i: number): Uint8ClampedArray => {
      const t = from.width / columns;
      ctx.drawImage(from, (i % columns) * t, Math.floor(i / columns) * t, t, t, 0, 0, size, size);
      return ctx.getImageData(0, 0, size, size).data;
    };
    const data = new Uint8Array(size * size * 4 * layers.length);
    for (let i = 0; i < layers.length; i++) {
      const at = i * size * size * 4;
      data.set(read(color, i), at);
      const h = read(height, i);
      for (let k = 0; k < h.length; k += 4) data[at + k + 3] = h[k];
      if (i % 8 === 7) await new Promise((r) => setTimeout(r)); // (let the game draw)
    }
    color.close();
    height.close();
    const tex = new THREE.DataArrayTexture(data, size, size, layers.length);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = old ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter; // (as it was then)
    tex.generateMipmaps = true;
    tex.anisotropy = old ? 1 : 8;
    tex.needsUpdate = true;
    tex.userData.shared = true;
    return tex;
  })();
  sets.set(which, job);
  job.catch(() => sets.delete(which));
  return job;
}

// The Call of Duty map being drawn, if it's one.
type Drawn = { map: SolidMap; meshes: THREE.Mesh[]; plain: THREE.Material; soft: THREE.Mesh[]; softPlain: THREE.Material | null };
let here: Drawn | null = null;

let turn = 0;
async function show(): Promise<void> {
  const mine = ++turn;
  const on = here;
  const look: MapLook = !on ? "storybook" : asked === "modern" && lighterLook() ? "realistic" : asked;
  const photos = look === "realistic" || look === "old" ? await load(look) : null;
  if (look === "modern") await loadTiles(on!.map);
  if (mine !== turn) return; // (something else was asked for meanwhile)
  if (photos) realUniforms.uReal.value = photos;
  realUniforms.uRealOn.value = look === "storybook" ? 0 : look === "old" ? 2 : 1;
  if (on) {
    const modern = look === "modern";
    const [solid, soft] = modern ? [modernMaterial(false), modernMaterial(true)] : [on.plain, on.softPlain!];
    for (const mesh of on.meshes) mesh.material = solid;
    for (const mesh of on.soft) {
      mesh.material = soft;
      mesh.visible = look !== "storybook";
    }
  }
  if (look !== "modern") forgetTiles();
  nowShown(look);
}

// Until the photos are here it's the storybook look (or what it was). If they
// can't be fetched, it tries again a few times.
function showSoon(tries = 4): void {
  show().catch((e) => {
    console.warn(`the ${asked} look:`, e);
    if (tries > 1) setTimeout(() => showSoon(tries - 1), 4000);
  });
}

export function setMapLook(look: MapLook): void {
  asked = look;
  showSoon();
}
// (The player's own "lighter" setting changed.)
export const lookAgain = (): void => showSoon();

// One of the maps is about to be drawn: its walls and ground, and its soft
// ground (staticBatch.ts).
export function codMapDrawn(map: SolidMap, meshes: THREE.Mesh[], plain: THREE.Material, soft: THREE.Mesh[]): void {
  here = { map, meshes, plain, soft, softPlain: (soft[0]?.material as THREE.Material) ?? null };
  const on = lookShown() === "realistic" || lookShown() === "old";
  for (const mesh of soft) mesh.visible = on;
  if (lookShown() === "modern") realUniforms.uRealOn.value = 0;
  showSoon();
}

// Another map is being built: this one's gone.
export function codMapGone(): void {
  if (!here) return;
  here = null;
  turn++;
  realUniforms.uRealOn.value = 0;
  nowShown("storybook");
}

// Resolves once it shows (dev/level.ts).
export function mapLookShown(look: MapLook): Promise<void> {
  asked = look;
  return show();
}
