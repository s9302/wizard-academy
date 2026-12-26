// People in poses (dev server only: it isn't part of the built game):
//
//   /dev/people.html, then window.people({ who: [{ look: { outfit: "robe" }, weapon: "sword", speed: 4 }] })

import * as THREE from "three";
import { randomAppearance } from "../../shared/src/appearance.ts";
import type { WeaponId } from "../../shared/src/classes.ts";
import { DEFAULT_LOOK, type Look } from "../../shared/src/unlocks.ts";
import { animateAvatar, type AvatarStatus, chillAvatar, createAvatar, dieAvatar, disposeAvatar, emoteAvatar, fadeAvatar, feelAvatar, flashAvatar, glowAvatar, sayAvatar, setAvatarBroom, setAvatarStatus, setAvatarWeapon, swingAvatar } from "../src/Avatar.ts";
import { magicTime } from "../src/graphics/magic.ts";
import { loadModels } from "../src/graphics/models.ts";
import { initTextures } from "../src/graphics/textures.ts";
import { installWorldLight } from "../src/graphics/worldLight.ts";
import { type Quality, setQuality } from "../src/quality.ts";
import type { EmoteId } from "../../shared/src/emotes.ts";
import type { Feeling } from "../src/motion/face.ts";
import { devSky } from "./devSky.ts";
import { Sky, type SkyStyle } from "../src/Sky.ts";

type One = {
  id?: number;
  look?: Partial<Look>;
  random?: number; // a random look, from this seed
  weapon?: WeaponId;
  speed?: number; // m/s, forward
  ms?: number; // this long into an attack
  turn?: number; // which way they face: 0 toward you (radians)
  crouch?: boolean;
  air?: boolean;
  broom?: boolean;
  dead?: number; // this long after being knocked out (ms)
  status?: AvatarStatus;
  under?: "flash" | "chill" | "glow" | "fade";
  pitch?: number; // looking up (radians)
  ladder?: boolean;
  glance?: number;
  swim?: number; // this far under water (m)...
  up?: number; // ...going up this fast (m/s)
  after?: number; // this long into it (ms)
  feel?: [Feeling, number]; // this, for so long already (ms)
  emote?: [EmoteId, number]; // so far into it (ms)
  say?: [string, number]; // this far into saying it (ms)
};
export type Sheet = {
  who: One[];
  cell?: [number, number];
  cols?: number;
  quality?: Quality;
  sky?: SkyStyle;
  sun?: number; // where the sun is, from behind you (radians)
  dist?: number; // how far the camera is, and how high (from the middle of a person), and what it looks at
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

async function build(o: Sheet): Promise<void> {
  installWorldLight();
  setQuality(o.quality ?? "high");
  initTextures();
  await loadModels();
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
  const s = sun.shadow.camera;
  [s.left, s.right, s.top, s.bottom, s.near, s.far] = [-1.6, 1.6, 1.6, -1.6, 1, 30];
  sun.shadow.normalBias = 0.02;
  scene.add(camera, sun, sun.target, new THREE.HemisphereLight(sky.light.hemi, sky.light.ground, sky.light.hemiIntensity));
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2).translate(0, -0.905, 0), new THREE.MeshLambertMaterial({ color: "#7d8a72" }));
  floor.receiveShadow = true;
  scene.add(floor);
}

async function people(o: Sheet): Promise<string> {
  if (!renderer) await build(o);
  const r = renderer!;
  const [w, h] = o.cell ?? [300, 420];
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
  const high = o.high ?? 0.35;
  camera.position.set(0, high, o.dist ?? 4.3);
  camera.lookAt(0, o.aim ?? 0.05, 0);
  sky.update(camera, 0.016, 0);
  const a = o.sun ?? -0.7;
  sun.position.set(Math.sin(a) * 9, 11, Math.cos(a) * 9);
  const each: string[] = [];
  for (const [n, one] of o.who.entries()) {
    const look = { ...DEFAULT_LOOK, ...(one.random !== undefined ? randomAppearance(one.random) : {}), ...one.look } as Look;
    const body = createAvatar(one.id ?? 3, "", look, false, { nameTag: false });
    scene.add(body);
    if (one.weapon) setAvatarWeapon(body, one.weapon);
    if (one.status) setAvatarStatus(body, one.status);
    if (one.broom) setAvatarBroom(body, true);
    const turn = Math.PI + (one.turn ?? 0.35);
    const speed = one.speed ?? 0;
    const go = (ms: number): void => {
      for (let t = 0; t < ms; t += 16) {
        clock += Math.min(16, ms - t);
        magicTime.value = clock / 1000;
        body.rotation.y = turn;
        body.position.x -= Math.sin(turn) * speed * 0.016;
        body.position.z -= Math.cos(turn) * speed * 0.016;
        animateAvatar(body, clock, { vx: -Math.sin(turn) * speed, vz: -Math.cos(turn) * speed, vy: one.up ?? 0, swim: one.swim, crouch: one.crouch, air: one.air, pitch: one.pitch, ladder: one.ladder, glance: one.glance, floor: () => body.position.y - 0.9 });
      }
    };
    // (The walk's rhythm starts anywhere: give it a while, and always the same one.)
    go(one.after ?? 1500);
    if (one.ms !== undefined) {
      swingAvatar(body);
      go(one.ms);
    }
    if (one.feel) {
      feelAvatar(body, one.feel[0], 9999);
      go(one.feel[1]);
    }
    if (one.emote) {
      emoteAvatar(body, one.emote[0], clock);
      go(one.emote[1]);
    }
    if (one.say) {
      sayAvatar(body, one.say[0], clock);
      go(one.say[1]);
    }
    if (one.under === "flash") flashAvatar(body);
    if (one.under === "chill") chillAvatar(body, 1000);
    if (one.under === "glow") glowAvatar(body, "#6a5a10", 1000);
    if (one.under === "fade") fadeAvatar(body, 0.35);
    if (one.dead !== undefined) {
      dieAvatar(body);
      go(one.dead);
    }
    // Back in front of the camera.
    const { x, z } = body.position;
    body.position.set(0, 0, 0);
    body.updateMatrixWorld(true);
    const [left, bottom] = [(n % cols) * w, (rows - 1 - Math.floor(n / cols)) * h];
    r.setViewport(left, bottom, w, h);
    r.setScissor(left, bottom, w, h);
    r.clear();
    const [calls, triangles] = [r.info.render.calls, r.info.render.triangles];
    r.render(scene, camera);
    each.push(`${r.info.render.calls - calls}/${r.info.render.triangles - triangles}`);
    void x, z;
    scene.remove(body);
    disposeAvatar(body);
  }
  return JSON.stringify({ "calls/triangles": each.join(" "), geometries: r.info.memory.geometries, textures: r.info.memory.textures });
}

declare global {
  interface Window {
    people: typeof people;
  }
}
window.people = people;
