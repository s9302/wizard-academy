// A viewer for whole levels while building them (dev server only: it isn't
// part of the built game). It draws a level just as the game does, without
// logging in, the server or physics:
//   /dev/level.html?level=academy
//
// window.view({...}) draws one picture (used by the preview script).

import * as THREE from "three";
import { LEVELS } from "../../shared/src/levels/index.ts";
import { LightPool, lights } from "../src/graphics/lightPool.ts";
import { loadArenas, loadModels } from "../src/graphics/models.ts";
import { Particles, particles } from "../src/graphics/Particles.ts";
import { installSoftShadows, softenShadow } from "../src/graphics/softShadows.ts";
import { levelMaterial } from "../src/graphics/surface.ts";
import { CodLook } from "../src/looks/CodLook.ts";
import type { MapLook } from "../src/looks/mapLook.ts";
import { mapLookShown } from "../src/graphics/realLook.ts";
import { initTextures } from "../src/graphics/textures.ts";
import { installWorldLight, worldLight } from "../src/graphics/worldLight.ts";
import { addDecor, type Decor } from "../src/levels/Decor.ts";
import { Forest } from "../src/levels/Forest.ts";
import { Mere } from "../src/levels/Mere.ts";
import { MovingParts } from "../src/levels/doorLooks.ts";
import { Lake } from "../src/levels/Lake.ts";
import { Serpent } from "../src/levels/Serpent.ts";
import { addFeatures } from "../src/levels/Features.ts";
import { Courage } from "../src/levels/Courage.ts";
import { Stone } from "../src/levels/Stone.ts";
import { Vault } from "../src/levels/Vault.ts";
import type { VaultState } from "../../shared/src/levels/vaultRules.ts";
import { StoneLooks } from "../src/levels/stoneLooks.ts";
import { CourageLooks } from "../src/levels/courageLooks.ts";
import { fetchLevel } from "../src/levels/mapFiles.ts";
import { buildLevel } from "../src/levels/buildLevel.ts";
import { addOutskirts } from "../src/levels/outskirts.ts";
import { levelParts, type LevelParts } from "../src/levels/parts.ts";
import { Portals } from "../src/levels/Portals.ts";
import { loadLettering } from "../src/levels/Sign.ts";
import { addProps } from "../src/levels/Props.ts";
import { Npcs } from "../src/npcs/Npcs.ts";
import { fancy, quality, type Quality, setQuality, ultra } from "../src/quality.ts";
import { Sky } from "../src/Sky.ts";

export type View = {
  level?: string;
  quality?: Quality;
  at?: [number, number, number, number, number]; // x, y (feet), z, yaw, pitch: like a player
  width?: number;
  height?: number;
  fov?: number;
  people?: boolean;
  unlocked?: string[];
  shadow?: number; // shadow map size
  range?: number; // how far shadows reach
  time?: number; // s, for what swims in the lake
  vigil?: { p: [number, number, number]; s: number; of?: number }; // the stone serpent looks at someone at p, for s seconds now (of: 13)
  test?: { brave?: boolean; steps?: number[]; gates?: number[]; rides?: number; roars?: number }; // Gryffindor's test: as it looks at that moment (rides, roars: for how many seconds so far)
  stone?: { asleep?: boolean; open?: boolean; lit?: boolean; time?: number }; // under the trapdoor: the dog asleep, the plant and the doors open, purple fire behind you
  vault?: VaultState; // the Warden's Vault: how far you are
  look?: MapLook; // the Call of Duty maps' (realLook.ts)
  hour?: number; // the time of day (0 to 24)
  now?: number; // ms on the clock: where the castle's people are (an hour is 60000)
  sun?: boolean; // false: no shadow map (indoors it's only a waste of time)
};

let made = "";
let lookWas: MapLook | undefined;
let light: THREE.HemisphereLight;
let renderer: THREE.WebGLRenderer;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let cod: CodLook;
let sky: Sky;
let sun: THREE.DirectionalLight;
let props: ReturnType<typeof addProps>;
let decor: Decor | null = null;
let parts: LevelParts;
let portals: Portals | null = null;
let pool: LightPool;
let npcs: Npcs | null = null;
let lake: Lake | null = null;
let mere: Mere | null = null;
let forest: Forest | null = null;
let plain: { near: number; far: number; color: THREE.Color } | null = null; // the fog, without the forest's mist
let serpent: Serpent | null = null;
let system: Particles;
let courage: Courage | null = null;
let looks: CourageLooks | null = null;
let stone: Stone | null = null;
let stoneLooks: StoneLooks | null = null;
let vault: Vault | null = null;

function build(o: View): void {
  const level = LEVELS[o.level ?? "academy"];
  installWorldLight();
  renderer = new THREE.WebGLRenderer({ antialias: quality() === "high", preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = ultra() ? THREE.BasicShadowMap : THREE.PCFShadowMap;
  if (ultra()) installSoftShadows();
  document.body.appendChild(renderer.domElement);
  Object.assign(window, { renderer });
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(75, 1, 0.1, 600);
  camera.rotation.order = "YXZ";
  const ps = new Particles(scene);
  particles.set(ps);
  system = ps;
  pool = new LightPool(scene);
  lights.set(pool);
  const root = new THREE.Group();
  sun = new THREE.DirectionalLight("#fff", 1);
  const hemi = new THREE.HemisphereLight("#fff", "#444", 1);
  scene.add(root, sun, sun.target, (light = hemi));
  worldLight.begin();
  const unlocked = new Set(o.unlocked ?? []);
  parts = levelParts(level.id);
  buildLevel(root, { createCollider: () => {} } as never, level, parts, unlocked);
  decor = fancy() ? addDecor(root, level) : null;
  sky = new Sky(root, scene, level, fancy(), o.now ?? 0, level.boxes[0]?.solid ? (o.hour ?? null) : undefined);
  if (o.hour !== undefined) {
    sky.pinned = o.hour;
    sky.update(camera, 0, o.now ?? 0);
  }
  const country = addOutskirts(root, level, sky);
  sun.color.copy(sky.light.sun);
  sun.intensity = sky.light.sunIntensity;
  sun.castShadow = o.sun ?? true;
  const r = o.range ?? 40;
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, far: 200 });
  sun.shadow.mapSize.setScalar(o.shadow ?? 2048);
  if (ultra()) {
    softenShadow(sun.shadow);
    scene.environment = sky.reflection(new THREE.PMREMGenerator(renderer)).texture;
    scene.environmentIntensity = 0.6;
  }
  cod = new CodLook({ renderer, scene, camera, sun, hemi, changed: () => {} });
  hemi.color.copy(sky.light.hemi);
  hemi.groundColor.copy(sky.light.ground);
  hemi.intensity = sky.light.hemiIntensity;
  addFeatures(root, level, parts);
  props = addProps(root, level, parts, { sunDir: sky.sunDirection, sky: sky.horizon, daylight: sky.daylight });
  if (level.courage) {
    const nothing = () => {};
    courage = new Courage({ createCollider: () => ({ setEnabled: nothing }) } as never, level.courage, { caught: nothing, landed: nothing, blown: nothing, grounded: nothing }, false);
    looks = new CourageLooks(root, level.id, courage);
  }
  portals = level.portals ? new Portals(root, level.portals, {}, parts.still) : null;
  const moving = new MovingParts(root, level.id);
  for (const d of level.doors ?? []) moving.door(d);
  if (level.ordeal) {
    const still = { setEnabled: () => {}, setTranslation: () => {} };
    stone = new Stone({ createCollider: () => still } as never, level.ordeal, {} as never);
    stoneLooks = new StoneLooks(root, stone, moving.piece);
  }
  if (level.vault) vault = new Vault(root, { createCollider: () => ({ setEnabled: () => {} }) } as never, document.body, moving.piece, () => {});
  if (level.mere) mere = new Mere(root, level, country, sky.daylight, moving.boat);
  if (level.lake) root.add((lake = new Lake(level.lake, sky.daylight)).root, lake.light);
  if (level.vigil) root.add((serpent = new Serpent(level.vigil, moving.serpent)).root);
  if (level.wood) forest = new Forest(root, level, levelMaterial(), sky.daylight);
  parts.still.build(root, levelMaterial(parts.still.photos));
  parts.glow.build(root);
  parts.clear.build(root, sky.sunDirection, sky.horizon);
  parts.flames.build(root);
  cod.setLevel(level.boxes[0]?.solid ?? null, level.id, sky, root);
  worldLight.bake(level, sky.light, (b) => !!b.gate && unlocked.has(b.gate), sky.moves);
  if (o.people) npcs = new Npcs(scene, level);
}

async function view(o: View): Promise<string> {
  const key = `${o.level}|${o.quality}|${o.people}|${o.unlocked}|${o.range}|${o.hour}`;
  const t0 = performance.now();
  if (made && made !== key) throw new Error("reload the page to see another level");
  if (!made) {
    made = key;
    setQuality(o.quality ?? "high");
    initTextures();
    await Promise.all([loadModels(), o.level === "vault" ? loadArenas() : null]);
    await loadLettering();
    await fetchLevel(LEVELS[o.level ?? "academy"]);
    build(o);
    while (!worldLight.ready) {
      worldLight.update(1);
      await new Promise((r) => setTimeout(r, 30));
    }
  }
  await mapLookShown(o.look ?? "storybook");
  await cod.fill();
  if (o.look !== lookWas) {
    // (Another sky, so another light.)
    lookWas = o.look;
    plain = null;
    sky.update(camera, 0, o.now ?? 0);
    sun.color.copy(sky.light.sun);
    sun.intensity = sky.light.sunIntensity;
    sun.castShadow = (o.sun ?? true) && o.look !== "old";
    light.color.copy(sky.light.hemi);
    light.groundColor.copy(sky.light.ground);
    light.intensity = sky.light.hemiIntensity;
    if (o.look === "modern") {
      scene.environment = sky.reflection(new THREE.PMREMGenerator(renderer)).texture;
      scene.environmentIntensity = 0.6;
    }
    worldLight.follow(sky.light, 0, true);
    for (let i = 0; i < 200; i++) {
      worldLight.update(1);
      await new Promise((r) => setTimeout(r, 15));
    }
  }
  const t1 = performance.now();
  const [x, y, z, yaw, pitch] = o.at ?? [0, 0, 30, 0, 0.1];
  const [w, h] = [o.width ?? innerWidth, o.height ?? innerHeight];
  cod.resize(w, h, 1);
  camera.fov = o.fov ?? 75;
  camera.updateProjectionMatrix();
  camera.position.set(x, y + 1.6, z);
  camera.rotation.set(pitch, yaw, 0);
  sun.target.position.set(x, y, z);
  sun.position.copy(sky.sunDirection).multiplyScalar(90).add(sun.target.position);
  const feet = new THREE.Vector3(x, y + 0.9, z);
  for (let i = 0; i < 60; i++) decor?.update(1, camera, feet);
  for (let i = 0; i < 4; i++) worldLight.update(1);
  sky.update(camera, 0.016, o.now ?? 0);
  mere?.update(camera.position, scene.fog as THREE.Fog);
  camera.updateMatrixWorld();
  {
    const fog = scene.fog as THREE.Fog;
    plain ??= { near: fog.near, far: fog.far, color: fog.color.clone() };
    Object.assign(fog, { near: plain.near, far: plain.far });
    fog.color.copy(plain.color);
    forest?.update(camera, camera.position, fog, 1);
  }
  for (let i = 0; i < 60; i++) props.update(1 + i * 0.05, 0.05, camera); // (the portraits are painted one a frame)
  parts.flames.update(1.3);
  parts.still.update(camera.position);
  portals?.update(1.3);
  lake?.update((o.time ?? 0) * 1000);
  if (serpent) {
    const v = o.vigil;
    const t = 1e7;
    if (v) serpent.hear({ t: "vigil", by: 1, p: v.p, from: t, until: t + (v.of ?? 13) * 1000 }, t);
    for (let s = 0; s < (v?.s ?? 0); s += 1 / 60) serpent.update(t + s * 1000, 1 / 60, false);
  }
  if (npcs) {
    if (npcs.residents) npcs.residents.pinned = o.now ?? 0;
    for (let i = 0; i < 40; i++) npcs.update(1.3 + i * 0.03, 0.03, feet, o.now ?? 0);
  }
  if (stone && stoneLooks) {
    const t = o.stone ?? {};
    Object.assign(stone, { time: t.time ?? 5, asleep: t.asleep ? 1 : 0, grip: t.open ? 0 : 1, opened: t.open ? 1 : 0, gate: t.open ? 1 : 0, lit: !!t.lit });
    for (let i = 0; i < 40; i++) stoneLooks.update(0.05, camera.position, [x, y + 0.9, z]);
  }
  if (vault) {
    vault.hear(o.vault ?? { stage: 0, left: 3, wave: 0, vials: ["jade", "amber", "violet", "silver", "rose"], clues: [] });
    for (let i = 0; i < 80; i++) {
      vault.update(1000 + (o.time ?? 0) + i * 0.03, 0.03, camera.position);
      system.update(0.03);
    }
  }
  if (courage && looks) {
    const t = o.test ?? {};
    courage.brave = !!t.brave;
    courage.steps = courage.steps.map((_, i) => t.steps?.[i] ?? 0);
    courage.gates = courage.gates.map((_, i) => t.gates?.[i] ?? 0);
    const from = courage.def.up;
    courage.riding = t.rides ? { how: "leap", from, speed: 0, t: t.rides } : null;
    if (t.roars) looks.roar();
    const long = t.roars ?? t.rides ?? 4;
    for (let s = 0; s < long; s += 0.03) {
      looks.update(1.3 + s, 0.03, camera.position, [x, y + 0.9, z]);
      system.update(0.03);
    }
  }
  camera.updateMatrixWorld();
  pool.update(camera, 0.5);
  renderer.info.autoReset = false;
  renderer.info.reset();
  cod.update(0.016, () => []);
  for (let i = 0; i < (o.look === "modern" ? 3 : 1); i++) cod.render(0.016, true);
  let all = 0;
  scene.traverse((m) => {
    if (m instanceof THREE.Mesh && !(m.geometry instanceof THREE.InstancedBufferGeometry)) all += (m.geometry.index?.count ?? m.geometry.getAttribute("position").count) / 3;
  });
  return JSON.stringify({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, inScene: Math.round(all), building: Math.round(t1 - t0), drawing: Math.round(performance.now() - t1) });
}

declare global {
  interface Window {
    view: typeof view;
  }
}
window.view = view;
const asked = new URLSearchParams(location.search).get("level");
if (asked) void view({ level: asked });
