// Monsters and bosses in poses (dev server only: it isn't part of the built game):
//
//   /dev/creatures.html, then window.creatures({ who: [{ kind: "wolf", speed: 4 }] })

import * as THREE from "three";
import { BOSSES, type BossKind } from "../../shared/src/bosses.ts";
import { type MonsterKind, MONSTERS } from "../../shared/src/monsters.ts";
import { bossBody } from "../src/bosses/bossModels.ts";
import { Mask } from "../src/bosses/Mask.ts";
import { type Beast, beast, thing } from "../src/graphics/beast.ts";
import { redden } from "../src/graphics/creatureFx.ts";
import { magicTime } from "../src/graphics/magic.ts";
import { loadArenas, loadModels } from "../src/graphics/models.ts";
import { discard } from "../src/graphics/screen.ts";
import { initTextures } from "../src/graphics/textures.ts";
import { installWorldLight } from "../src/graphics/worldLight.ts";
import type { Creature } from "../src/motion/creature.ts";
import { type Quality, setQuality } from "../src/quality.ts";
import { type Mood, Horse, moverFor as moverForWild } from "../src/motion/forest.ts";
import { KINDS, WILDS } from "../../shared/src/levels/forestLife.ts";
import { moverFor } from "../src/royale/Monsters.ts";
import { buildMonster } from "../src/royale/monsterModels.ts";
import { devSky } from "./devSky.ts";
import { Sky, type SkyStyle } from "../src/Sky.ts";

type One = {
  kind: MonsterKind | BossKind;
  thing?: string; // instead of one of those: something from models/things.py
  model?: string; // or a model with joints, as it was made
  colors?: Record<string, string>;
  wild?: number; // or one of the forest's animals (its number in WILDS),
  mood?: Partial<Mood>; // and what it's doing
  boss?: boolean; // (there's a golem of either sort)
  speed?: number; // m/s, forward
  climb?: number; // m/s, up
  spin?: number; // radians a second
  turn?: number; // which way it faces: 0 toward you (radians)
  act?: string; // an attack,
  up?: number; // so far into drawing back for it (ms),
  hit?: number; // or so long after the blow landed
  dead?: number; // this long after being knocked out (ms)
  still?: boolean; // as it was modeled: no pose at all
  hurt?: boolean;
  part?: number; // (the Magister: of his health, so much is left,
  ago?: number; // and the last piece of his mask fell so long ago, ms)
  tint?: string;
  fly?: number; // this far above the ground
  high0?: number; // (a model's middle, above the ground)
  dist?: number; // from the camera, and how high that is and what it looks at (from its middle)
  high?: number;
  aim?: number;
  side?: number; // what it looks at: further right
};
export type Sheet = {
  who: One[];
  cell?: [number, number];
  cols?: number;
  quality?: Quality;
  sky?: SkyStyle;
  sun?: number; // where the sun is, from behind you (radians)
  dist?: number;
  high?: number;
  aim?: number;
  fov?: number;
};

let clock = 1e6;
Object.defineProperty(performance, "now", { value: () => clock });

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let sky: Sky;
let sun: THREE.DirectionalLight;
let floor: THREE.Mesh;

async function build(o: Sheet): Promise<void> {
  installWorldLight();
  setQuality(o.quality ?? "high");
  initTextures();
  await Promise.all([loadArenas(), loadModels()]);
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(o.fov ?? 30, 1, 0.1, 600);
  sky = devSky(scene, o.sky ?? "day");
  sun = new THREE.DirectionalLight(sky.light.sun, sky.light.sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.02;
  scene.add(camera, sun, sun.target, new THREE.HemisphereLight(sky.light.hemi, sky.light.ground, sky.light.hemiIntensity));
  floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: "#7d8a72" }));
  floor.receiveShadow = true;
  scene.add(floor);
}

async function creatures(o: Sheet): Promise<string> {
  if (!renderer) await build(o);
  const r = renderer!;
  const [w, h] = o.cell ?? [420, 360];
  const cols = o.cols ?? o.who.length;
  const rows = Math.ceil(o.who.length / cols);
  r.setPixelRatio(1);
  r.setSize(w * cols, h * rows);
  r.autoClear = false;
  r.info.autoReset = false;
  r.info.reset();
  r.setScissorTest(false);
  r.clear();
  r.setScissorTest(true);
  camera.aspect = w / h;
  camera.fov = o.fov ?? 30;
  camera.updateProjectionMatrix();
  const each: string[] = [];
  for (const [n, one] of o.who.entries()) {
    const wild = one.wild === undefined ? null : WILDS[one.wild];
    const boss = one.boss || !(one.kind in MONSTERS);
    const { height } = wild ? { height: KINDS[wild.kind].high } : one.thing || one.model ? { height: one.high0 ?? 0 } : boss ? BOSSES[one.kind as BossKind] : MONSTERS[one.kind as MonsterKind];
    const { model, mover }: { model: Beast; mover: Creature } = wild
      ? ((m) => ({ model: m, mover: moverForWild(wild.kind, m.joints) }))(beast(wild.model, undefined, undefined, wild.colors))
      : one.thing
      ? { model: { body: thing(one.thing, one.colors), joints: {}, mats: [] }, mover: null! }
      : one.model
      ? { model: beast(one.model, undefined, undefined, one.colors), mover: null! }
      : boss
      ? bossBody(one.kind as BossKind, () => {})
      : ((m) => ({ model: m, mover: moverFor(one.kind as MonsterKind, m.joints, () => {}) }))(buildMonster(one.kind as MonsterKind, one.tint ? new THREE.Color(one.tint) : undefined));
    if (mover instanceof Horse) Object.assign(mover.mood, one.mood);
    const root = new THREE.Group();
    root.add(model.body);
    scene.add(root);
    const under = -height - (one.fly ?? 0);
    floor.position.y = under;
    const dist = one.dist ?? o.dist ?? 5;
    camera.position.set(one.side ?? 0, one.high ?? o.high ?? 0.6, dist);
    camera.lookAt(one.side ?? 0, one.aim ?? o.aim ?? 0, 0);
    sky.update(camera, 0.016, 0);
    const a = o.sun ?? -0.7;
    sun.position.set(Math.sin(a) * 18, 22, Math.cos(a) * 18);
    const s = sun.shadow.camera;
    const reach = dist * 0.4;
    [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-reach, reach, reach, -reach, 1, 60];
    s.updateProjectionMatrix();
    const speed = one.speed ?? 0;
    let yaw = Math.PI + (one.turn ?? 0.5);
    let at = new THREE.Vector3();
    const go = (ms: number): void => {
      if (one.still || one.thing || one.model) return;
      for (let t = 0; t < ms; t += 16) {
        const dt = Math.min(16, ms - t) / 1000;
        clock += dt * 1000;
        magicTime.value = clock / 1000;
        yaw += (one.spin ?? 0) * dt;
        const v = new THREE.Vector3(-Math.sin(yaw) * speed, one.climb ?? 0, -Math.cos(yaw) * speed);
        at.addScaledVector(v, dt);
        mover.update({ now: clock, dt, x: at.x, y: at.y, z: at.z, yaw, vx: v.x, vy: v.y, vz: v.z, ground: () => at.y + under });
      }
    };
    go(1600);
    if (one.act) {
      const ms = boss ? 900 : MONSTERS[one.kind as MonsterKind].windupMs;
      mover.draw(one.act, ms, clock);
      go(one.up ?? ms);
      if (one.hit !== undefined) {
        mover.land(clock);
        go(one.hit);
      }
    }
    if (one.dead !== undefined) {
      for (let t = 0; t <= one.dead; t += 16) {
        clock += 16;
        mover.fall(t, under, 0.24);
      }
    }
    root.rotation.y = yaw;
    if (one.part !== undefined) {
      const mask = new Mask(model.joints);
      mask.update(one.part + 0.13, 0.5, true);
      for (let t = 0; t <= (one.ago ?? 3000); t += 16) mask.update(one.part, 0.016);
    }
    if (mover) redden(model.mats, mover.act.up, one.hurt ? 0 : 1e9);
    root.updateMatrixWorld(true);
    const [left, bottom] = [(n % cols) * w, (rows - 1 - Math.floor(n / cols)) * h];
    r.setViewport(left, bottom, w, h);
    r.setScissor(left, bottom, w, h);
    r.clear();
    const [calls, triangles] = [r.info.render.calls, r.info.render.triangles];
    r.render(scene, camera);
    each.push(`${r.info.render.calls - calls}/${r.info.render.triangles - triangles}`);
    scene.remove(root);
    discard(root);
  }
  return JSON.stringify({ "calls/triangles": each.join(" "), geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs?.length });
}

declare global {
  interface Window {
    creatures: typeof creatures;
  }
}
window.creatures = creatures;
