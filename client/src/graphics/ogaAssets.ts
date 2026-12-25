// The OpenGameArt look's sky (beside the texture atlas, see textures.ts):
// Kenney's sky panoramas, a moon and a sun flare. All CC0; credits in
// public/oga/CREDITS.md. Loaded once, the first time that look is chosen.

import * as THREE from "three";

const BASE = "/oga/sky/";

export type SkyKind = "day" | "morning" | "night";
export type OgaAssets = { sky: Record<SkyKind, THREE.Texture>; sun: THREE.Texture; moon: THREE.Texture };

let assets: OgaAssets | null = null;
let loading: Promise<OgaAssets> | null = null;
export const ogaAssets = (): OgaAssets | null => assets;

async function load(name: string): Promise<THREE.Texture> {
  const t = await new THREE.TextureLoader().loadAsync(BASE + name);
  t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true; // every room uses it (screen.ts)
  return t;
}

export function loadOgaAssets(): Promise<OgaAssets> {
  return (loading ??= (async () => {
    const [day, morning, night, sun, moon] = await Promise.all(["day.jpg", "morning.jpg", "night.jpg", "sun.png", "moon.png"].map(load));
    for (const t of [day, morning, night]) t.mapping = THREE.EquirectangularReflectionMapping;
    assets = { sky: { day, morning, night }, sun, moon };
    return assets;
  })().catch((e) => {
    loading = null;
    throw e;
  }));
}
