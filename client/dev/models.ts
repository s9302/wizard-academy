// A viewer for the models made in models/ (dev server only: it isn't part of
// the built game). Open /dev/models.html?pack=/dev/tmp/preview.pack to see
// every model in a pack side by side, drawn with the game's own materials.
//
// window.show({...}) sets the picture up again (used by the preview script).

import * as THREE from "three";
import { loadPack, model, modelNames } from "../src/graphics/models.ts";
import { ClearBatch } from "../src/graphics/clearGlass.ts";
import { GlowBatch } from "../src/graphics/glowBatch.ts";
import { setQuality, type Quality } from "../src/quality.ts";
import { StaticBatch } from "../src/graphics/staticBatch.ts";
import { levelMaterial } from "../src/graphics/surface.ts";
import { installWorldLight } from "../src/graphics/worldLight.ts";
import { PALETTE } from "../src/levels/palette.ts";
import { devSky } from "./devSky.ts";
import type { SkyStyle } from "../src/Sky.ts";

export type Shot = {
  pack?: string;
  only?: string[]; // which models (default: all)
  gap?: number;
  eye?: [number, number, number]; // default: far enough to see everything
  look?: [number, number, number];
  fov?: number;
  turn?: number; // degrees the models are turned
  sky?: SkyStyle;
  quality?: Quality;
  wall?: boolean; // stand them against a wall
  width?: number;
  height?: number;
};

installWorldLight();
let renderer: THREE.WebGLRenderer | null = null;

async function show(o: Shot): Promise<string> {
  setQuality(o.quality ?? "high");
  await loadPack(`${o.pack ?? new URLSearchParams(location.search).get("pack")}?${Date.now()}`);
  const w = o.width ?? innerWidth;
  const h = o.height ?? innerHeight;
  renderer?.dispose();
  renderer?.domElement.remove();
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(w, h);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const sky = devSky(scene, o.sky ?? "golden");
  scene.fog = null;
  const sun = new THREE.DirectionalLight(sky.light.sun, sky.light.sunIntensity);
  scene.add(sun, sun.target, new THREE.HemisphereLight(sky.light.hemi, sky.light.ground, sky.light.hemiIntensity));
  const still = new StaticBatch("preview");
  const glow = new GlowBatch();
  const clear = new ClearBatch();
  const names = o.only ?? modelNames();
  let x = 0;
  let top = 0;
  for (const name of names) {
    const m = model(name);
    const turn = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(o.turn ?? 0));
    const box = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.hi)).applyMatrix4(turn);
    const at = new THREE.Matrix4().makeTranslation(x - box.min.x, 0, 0).multiply(turn);
    still.model(m, at, PALETTE);
    glow.model(m, at, PALETTE);
    clear.model(m, at);
    x += box.max.x - box.min.x + (o.gap ?? 0.6);
    top = Math.max(top, box.max.y);
  }
  const wide = x - (o.gap ?? 0.6);
  still.add(new THREE.BoxGeometry(wide + 60, 0.2, 60), new THREE.Matrix4().makeTranslation(wide / 2, -0.1, 0), { color: "#6fae5c", pattern: 1 });
  if (o.wall) still.add(new THREE.BoxGeometry(wide + 4, top + 2, 0.4), new THREE.Matrix4().makeTranslation(wide / 2, (top + 2) / 2, -0.2), { color: PALETTE.wall, pattern: 2 });
  still.build(scene, levelMaterial());
  glow.build(scene);
  clear.build(scene, sky.sunDirection, sky.horizon);
  const fov = o.fov ?? 30;
  const camera = new THREE.PerspectiveCamera(fov, w / h, 0.05, 900);
  const far = (Math.max(top * 1.15, (wide * 1.1 * h) / w) / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2))) * 1.05;
  camera.position.set(...(o.eye ?? [wide / 2 + far * 0.3, top * 0.6 + far * 0.1, far]));
  camera.lookAt(...(o.look ?? [wide / 2, top * 0.48, 0]));
  const span = Math.max(wide, top) * 0.75 + 2;
  sun.position.copy(sky.sunDirection).multiplyScalar(120).add(new THREE.Vector3(wide / 2, top / 2, 0));
  sun.target.position.set(wide / 2, top / 2, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 300 });
  scene.updateMatrixWorld();
  renderer.render(scene, camera);
  return JSON.stringify({ triangles: renderer.info.render.triangles, wide, top });
}

declare global {
  interface Window {
    show: typeof show;
  }
}
window.show = show;
if (new URLSearchParams(location.search).get("pack")) void show({});
