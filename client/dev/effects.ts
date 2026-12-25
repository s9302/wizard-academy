// A test stage for spell effects (dev server only: it isn't part of the built
// game). It plays effects on a small stage by a clock of its own, and draws
// them at several moments side by side: one row per effect, one column per
// moment. So timing and shape can be judged from a single picture.
//
//   /dev/effects.html, then window.show({ play: ["hit fireball"], times: [0.05, 0.2, 0.6] })

import * as THREE from "three";
import type { FieldInfo } from "../../shared/src/abilities.ts";
import { type SpellId, SPELLS } from "../../shared/src/combat.ts";
import type { Box, Level } from "../../shared/src/levels/types.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import * as recipes from "../src/graphics/effects.ts";
import { LightPool, lights } from "../src/graphics/lightPool.ts";
import { magic, magicTime, place } from "../src/graphics/magic.ts";
import { Particles, particles } from "../src/graphics/Particles.ts";
import { StaticBatch } from "../src/graphics/staticBatch.ts";
import { levelMaterial } from "../src/graphics/surface.ts";
import { initTextures } from "../src/graphics/textures.ts";
import { installWorldLight, worldLight } from "../src/graphics/worldLight.ts";
import { PALETTE } from "../src/levels/palette.ts";
import { setQuality, type Quality } from "../src/quality.ts";
import { Fields } from "../src/royale/Fields.ts";
import { Spells } from "../src/royale/Spells.ts";
import type { ServerClock } from "../src/ServerClock.ts";
import { Sky, type SkyStyle } from "../src/Sky.ts";

export type Sheet = {
  play: string[]; // see start() below
  times?: number[]; // seconds after it starts
  cell?: [number, number]; // size of one picture
  cols?: number; // pictures per row (default: one row per effect)
  eye?: Vec3;
  look?: Vec3;
  fov?: number;
  sky?: SkyStyle;
  quality?: Quality;
};

let clock = 0; // milliseconds
Object.defineProperty(performance, "now", { value: () => clock });
const server = { now: () => clock, ready: true } as unknown as ServerClock;

const BOXES: Box[] = [
  { pos: [0, -0.5, 0], size: [44, 1, 44], color: PALETTE.path ?? "#b9b2a4" },
  { pos: [0, 2.5, -6.25], size: [26, 5, 0.5], color: PALETTE.wall },
  { pos: [7, 0.6, -2.5], size: [1.2, 1.2, 1.2], color: PALETTE.wood ?? "#8a5a34" },
  { pos: [-7, 0.5, -3.5], size: [2.4, 1, 1], color: PALETTE.wall },
];
// Someone to compare sizes with: 1.8 m tall.
const PERSON: Box = { pos: [-3.4, 0.9, -1], size: [0.45, 1.8, 0.3], color: "#4a5a8a" };

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let pool: LightPool;
let sky: Sky;
let made = "";

async function build(o: Sheet): Promise<void> {
  installWorldLight();
  setQuality(o.quality ?? "high");
  initTextures();
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
  pool = new LightPool(scene);
  lights.set(pool);
  sky = new Sky(scene, scene, o.sky ?? "golden", true);
  const sun = new THREE.DirectionalLight(sky.sunColor, sky.preset.sunIntensity);
  sun.position.copy(sky.sunDirection).multiplyScalar(60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 140 });
  const hemi = new THREE.HemisphereLight(sky.preset.hemiSky, sky.preset.hemiGround, sky.preset.hemi);
  scene.add(sun, sun.target, hemi);
  const level = { id: `stage ${o.sky}`, boxes: [...BOXES, PERSON] } as unknown as Level;
  const still = new StaticBatch("preview");
  for (const b of level.boxes) still.add(new THREE.BoxGeometry(...b.size), new THREE.Matrix4().makeTranslation(...b.pos), { color: b.color, pattern: 2 });
  still.build(scene, levelMaterial());
  worldLight.begin();
  worldLight.bake(level, { toSun: sky.sunDirection, sun: sun.color, sunIntensity: sun.intensity, hemi: hemi.color, hemiIntensity: hemi.intensity, ground: hemi.groundColor }, () => false);
  for (let i = 0; i < 200 && !worldLight.ready; i++) {
    worldLight.update(1);
    await new Promise((r) => setTimeout(r, 30));
  }
}

// Starts an effect. What it returns is called every step.
type Run = { step?: (dt: number) => void; end?: () => void };
function start(name: string): Run {
  const [what, which = "", ...rest] = name.split(" ");
  const spell = which as SpellId;
  const floor: Vec3 = [0, 0.02, 0];
  const body: Vec3 = [0, 0.95, 0];
  switch (what) {
    case "hit": // on the floor
      recipes.impact(spell, floor, [0, 1, 0]);
      return {};
    case "wall":
      recipes.impact(spell, [0, 1.5, -5.99], [0, 0, 1]);
      return {};
    case "body":
      recipes.impact(spell, body, null);
      return {};
    case "fly": { // from the left, into a wall far to the right
      const s = new Spells(scene, server, BOXES);
      const from: Vec3 = [-9, 1.5, 0.5];
      s.started(1, spell, from, [1, 0, 0], clock, null);
      const far = Number(rest[0] ?? 14);
      const lands = clock + (far / SPELLS[spell].speed) * 1000;
      let landed = false;
      return {
        step: () => {
          if (!landed && clock >= lands) {
            landed = true;
            s.ended(1, [from[0] + far, 1.5, 0.5]);
          }
          s.update();
        },
        end: () => s.dispose(),
      };
    }
    case "field": {
      const f = new Fields(scene, server);
      const r = Number(rest[0] ?? 3);
      const ms = Number(rest[1] ?? 1.5) * 1000;
      const info: FieldInfo = { id: 1, kind: which as FieldInfo["kind"], owner: 1, p: [0, 0, 0], r, time: clock, ms, ...(which === "tornado" ? { d: [0.6, 0, 0] as Vec3 } : {}) };
      f.add(info);
      let over = false;
      return {
        step: (dt) => {
          if (!over && clock >= info.time + ms) {
            over = true;
            f.remove(1);
          }
          f.update(dt);
        },
        end: () => f.dispose(),
      };
    }
    case "blink":
      recipes.blink(body);
      return {};
    case "blessing":
      recipes.blessing(body, "#fff6d8", "#ffcf4a", { strong: 1.3 });
      return {};
    case "heal":
      recipes.blessing(body, "#e9ffd8", "#5fd86a");
      return {};
    case "freeze":
      recipes.freeze(body);
      return {};
    case "burn":
      recipes.burn(body);
      return {};
    case "soul":
      recipes.soul(body);
      return {};
    case "frostnova":
      recipes.frostNova(body, 6, [0, 1, 0]);
      return {};
    case "holynova":
      recipes.holyNova(body, 6);
      return {};
    case "whirl":
      recipes.whirl(body, 3, "#e6e0cc", false);
      return {};
    case "cyclone":
      recipes.whirl(body, 5, "#bff5ff", true);
      return {};
    case "flurry":
      recipes.flurry(body);
      return {};
    case "ward":
      recipes.ward(body);
      return {};
    case "rubble":
      recipes.rubble(body);
      return {};
    case "launch":
      recipes.launch([0, 0.02, 0], "#7dffb0");
      return {};
    case "celebrate":
      recipes.celebrate([0, 1.6, 0], "#ffd34a");
      return {};
    case "shockwave":
      recipes.shockwave([0, 0, 0], Number(which || 5), "#ffe2a8", "#ff9a3a");
      return {};
    case "explosion":
      recipes.explosion([0, 0.3, 0], Number(which || 3), [0, 1, 0]);
      return {};
    case "lightning":
      recipes.lightning([-4, 6, -2], [2, 0.1, 0.5], "#ffffff", "#7ab8ff", 0.12, 0.35, 14, 4);
      return {};
    case "barrier": {
      const m = magic("barrier", { color: "#9a5bff", size: 1 }, new THREE.BoxGeometry(6, 4, 0.4));
      m.position.set(0, 2, -2);
      scene.add(m);
      place(m);
      return { end: () => m.removeFromParent() };
    }
    case "storm": {
      const m = magic("storm", { color: "#8a4bff", size: 40, height: 40 });
      m.position.set(0, 0, 0);
      scene.add(m);
      place(m);
      return { end: () => m.removeFromParent() };
    }
  }
  throw new Error(`no such effect: ${name}`);
}

async function show(o: Sheet): Promise<string> {
  const key = `${o.quality}|${o.sky}`;
  if (made && made !== key) throw new Error("reload the page for another quality or sky");
  if (!made) await build(o);
  made = key;
  const r = renderer!;
  const [w, h] = o.cell ?? [320, 200];
  const times = o.times ?? [0.05, 0.15, 0.35, 0.8, 1.6];
  r.setPixelRatio(1);
  const cols = o.cols ?? times.length;
  const rows = Math.ceil((times.length * o.play.length) / cols);
  r.setSize(w * cols, h * rows);
  r.autoClear = false;
  r.setScissorTest(false);
  r.clear();
  r.setScissorTest(true);
  camera.fov = o.fov ?? 50;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  camera.position.set(...(o.eye ?? [0.8, 2.3, 6.5]));
  camera.lookAt(...(o.look ?? [0, 1.1, 0]));
  camera.updateMatrixWorld();
  sky.update(camera, 0.016);
  const step = 1 / 60;
  const spent: number[] = [];
  for (const [row, name] of o.play.entries()) {
    clock += 60_000; // whatever lights the last one left are out
    const ps = new Particles(scene);
    particles.set(ps);
    const run = start(name);
    let t = 0;
    for (const [col, until] of times.entries()) {
      while (t < until - 1e-6) {
        t += step;
        clock += step * 1000;
        magicTime.value = clock / 1000;
        run.step?.(step);
        ps.update(step);
        pool.update(camera, step);
      }
      const n = row * times.length + col;
      const [left, bottom] = [(n % cols) * w, (rows - 1 - Math.floor(n / cols)) * h];
      r.setViewport(left, bottom, w, h);
      r.setScissor(left, bottom, w, h);
      r.clear();
      const t0 = Date.now();
      r.render(scene, camera);
      r.getContext().finish();
      spent.push(Date.now() - t0);
    }
    run.end?.();
    ps.dispose();
  }
  particles.set(null);
  return JSON.stringify({ ms: spent, programs: r.info.programs?.length, errors: r.info.programs?.filter((p) => (p as unknown as { diagnostics?: { runnable: boolean } }).diagnostics?.runnable === false).map((p) => p.name) });
}

declare global {
  interface Window {
    show: typeof show;
  }
}
window.show = show;
