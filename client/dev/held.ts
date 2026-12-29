// Your own hands and weapons, and how others see them (dev server only: it
// isn't part of the built game). One row per weapon, one picture per moment
// of its attack:
//
//   /dev/held.html, then window.held({ weapons: ["sword"], ms: [-1, 80, 160, 240] })

import * as THREE from "three";
import { magicTime } from "../src/graphics/magic.ts";
import { loadModels } from "../src/graphics/models.ts";
import { initTextures } from "../src/graphics/textures.ts";
import { installWorldLight } from "../src/graphics/worldLight.ts";
import { type Quality, setQuality } from "../src/quality.ts";
import { DRAWING, type InHand, POSE, Viewmodel } from "../src/royale/Viewmodel.ts";
import { type Dress, makeWeapon, PLAIN, setBowDraw } from "../src/royale/WeaponModels.ts";
import { isGun } from "../../shared/src/guns.ts";
import { devSky } from "./devSky.ts";
import { Sky, type SkyStyle } from "../src/Sky.ts";

export type Sheet = {
  weapons: InHand[];
  ms?: number[]; // since the attack began (-1: just holding it)
  dress?: Partial<Dress>;
  cell?: [number, number];
  cols?: number;
  quality?: Quality;
  sky?: SkyStyle;
  yaw?: number; // which way you look
  pitch?: number;
  spell?: string;
  id?: number; // whose wand
  broom?: string; // which broom (a model)
  others?: boolean; // the weapon by itself, as others see it, from a few sides
  pose?: Partial<typeof POSE>; // try out how a weapon is held
  drawing?: [number, number, number];
  aim?: number; // a gun: down its sights, 0..1
};

let clock = 1e6;
Object.defineProperty(performance, "now", { value: () => clock });

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let sky: Sky;

async function build(o: Sheet): Promise<void> {
  installWorldLight();
  setQuality(o.quality ?? "high");
  initTextures();
  await loadModels();
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(75, 1, 0.1, 600);
  camera.rotation.order = "YXZ";
  sky = devSky(scene, o.sky ?? "day");
  const sun = new THREE.DirectionalLight(sky.light.sun, sky.light.sunIntensity);
  sun.position.copy(sky.sunDirection).multiplyScalar(60);
  scene.add(camera, sun, sun.target, new THREE.HemisphereLight(sky.light.hemi, sky.light.ground, sky.light.hemiIntensity));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#6f8f5c" }));
  scene.add(floor);
}

async function held(o: Sheet): Promise<string> {
  if (!renderer) await build(o);
  const r = renderer!;
  const [w, h] = o.cell ?? [480, 270];
  const ms = o.ms ?? [-1];
  const cols = o.cols ?? ms.length;
  const rows = Math.ceil((ms.length * o.weapons.length) / cols);
  r.setPixelRatio(1);
  r.setSize(w * cols, h * rows);
  r.autoClear = false;
  r.info.autoReset = false;
  r.info.reset();
  r.setScissorTest(false);
  r.clear();
  r.setScissorTest(true);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  camera.position.set(0, 1.6, 0);
  camera.rotation.set(o.pitch ?? -0.05, o.yaw ?? 0.6, 0);
  camera.updateMatrixWorld();
  sky.update(camera, 0.016, 0);
  Object.assign(POSE, o.pose);
  if (o.drawing) for (const i of [0, 1, 2]) DRAWING[i] = o.drawing[i];
  const own = new Viewmodel(camera);
  own.aiming = o.aim ?? 0;
  own.setOwner(o.id ?? 0, o.broom ?? "broom");
  own.setDress({ ...PLAIN, ...o.dress });
  let n = 0;
  for (const weapon of o.weapons) {
    const alone = o.others ? new THREE.Group().add(makeWeapon(weapon === "broom" ? "wand" : weapon, o.spell)) : null;
    if (alone) camera.add(alone);
    else own.show(weapon, o.spell);
    for (const t of ms) {
      clock += 100_000;
      magicTime.value = clock / 1000;
      if (alone) {
        alone.position.set(0, -0.05, isGun(weapon) ? -0.75 : -1.5);
        alone.rotation.set(0.25, isGun(weapon) ? 1.4 : (n * Math.PI) / 2.6 + 0.4, 0);
        setBowDraw(alone.children[0], (n % 3) / 2, n % 3 > 0);
      } else if (t >= 0) {
        own.swing(900);
        clock += t;
      }
      if (!alone) own.update({ x: 0, y: 0, z: 0, tilt: 0 });
      camera.updateMatrixWorld(true);
      const [left, bottom] = [(n % cols) * w, (rows - 1 - Math.floor(n / cols)) * h];
      r.setViewport(left, bottom, w, h);
      r.setScissor(left, bottom, w, h);
      r.clear();
      r.render(scene, camera);
      n++;
    }
    alone?.removeFromParent();
  }
  own.dispose();
  return JSON.stringify({ calls: r.info.render.calls, triangles: r.info.render.triangles, errors: r.info.programs?.filter((p) => (p as unknown as { diagnostics?: { runnable: boolean } }).diagnostics?.runnable === false).map((p) => p.name) });
}

declare global {
  interface Window {
    held: typeof held;
  }
}
window.held = held;
