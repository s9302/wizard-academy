// The Call of Duty maps' other look: photographs of real brick, plaster, planks
// and mud (all CC0; credits in public/textures/CREDITS.md) in place of the
// storybook patterns. Each player picks for themselves in the Esc menu; the
// choice is remembered in this browser and switches at once. No other map
// changes.
//
// The photos come as two pictures, a grid of square tiles listed in
// realAtlas.ts: their colors, and how high each spot stands out. They're
// fetched the first time a Call of Duty map is drawn this way, and copied into
// one texture array: color in rgb, height in alpha.

import * as THREE from "three";
import { quality } from "../quality.ts";
import { REAL_ATLAS } from "./realAtlas.ts";

export type CodLook = "storybook" | "realistic";
export const COD_LOOK_NAMES: Record<CodLook, string> = { storybook: "Storybook", realistic: "Realistic" };
const KEY = "wa.codlook";

function saved(): CodLook {
  try {
    return localStorage.getItem(KEY) === "realistic" ? "realistic" : "storybook";
  } catch {
    return "storybook";
  }
}
let current: CodLook = saved();
export const codLook = (): CodLook => current;

const placeholder = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 128]), 1, 1, 1);
placeholder.needsUpdate = true;
placeholder.userData.shared = true; // (screen.ts)
export const realUniforms = {
  uRealOn: { value: 0 },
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

let loading: Promise<void> | null = null;
function load(): Promise<void> {
  return (loading ??= (async () => {
    const [color, height] = await Promise.all([picture(REAL_ATLAS.color), picture(REAL_ATLAS.height)]);
    const { tile, columns, layers } = REAL_ATLAS;
    const size = quality() === "low" ? tile / 2 : tile;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    const read = (from: ImageBitmap, i: number): Uint8ClampedArray => {
      ctx.drawImage(from, (i % columns) * tile, Math.floor(i / columns) * tile, tile, tile, 0, 0, size, size);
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
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    tex.userData.shared = true;
    realUniforms.uReal.value = tex;
  })().catch((e) => {
    loading = null;
    throw e;
  }));
}

let wanted = false; // a Call of Duty map has been drawn this visit
let softGround: THREE.Object3D[] = []; // what only this look shows of the map you're in
async function show(): Promise<void> {
  if (current === "realistic" && wanted) await load();
  const on = current === "realistic" && wanted;
  realUniforms.uRealOn.value = on ? 1 : 0;
  for (const mesh of softGround) mesh.visible = on;
}

// Resolves once the new look is showing (or will, on the next such map).
export function setCodLook(look: CodLook): Promise<void> {
  current = look;
  try {
    localStorage.setItem(KEY, look);
  } catch {
    // not remembered, but used for this visit
  }
  return show();
}

// One of the maps is about to be drawn. (Until the photos are here, or if
// they can't be fetched, it's the storybook look.)
export function codMapDrawn(soft: THREE.Object3D[]): Promise<void> {
  wanted = true;
  softGround = soft;
  for (const mesh of soft) mesh.visible = realUniforms.uRealOn.value === 1;
  return show().catch((e) => console.warn("realistic look:", e));
}
