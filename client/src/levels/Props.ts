// Draws a level's props: trees, torches, banners, furniture, water, crystals.
// Decoration only; anything solid is a box in the level data.
//
// Game-dev notes:
// - Props that stand still are merged with the level's blocks into a few big
//   meshes (graphics/staticBatch.ts), so fifty trees cost next to nothing.
//   Pictures and banners share one big image (graphics/atlas.ts).
// - What they look like is mostly models made in Blender (models/): lamps,
//   trees, chairs, suits of armor. This file says where they go and adds what
//   moves or shines: flames, sparks, water, spinning things.
// - Banners, water and flames move in their shaders, driven by one `time`
//   value, so animating them costs the CPU nothing.
// - Lamps and torches light the level ahead of time (graphics/worldLight.ts);
//   only the few flames nearest you get a real, flickering light as well.

import * as THREE from "three";
import type { Level } from "../../../shared/src/levels/types.ts";
import { model } from "../graphics/models.ts";
import { PALETTE } from "./palette.ts";
import { PictureBatch } from "../graphics/atlas.ts";
import { crystalMaterial, crystalShape } from "../graphics/crystal.ts";
import { lights } from "../graphics/lightPool.ts";
import { particles } from "../graphics/Particles.ts";
import { StaticBatch } from "../graphics/staticBatch.ts";
import { levelMaterial, wind } from "../graphics/surface.ts";
import { withWorldLight, worldLight } from "../graphics/worldLight.ts";
import { addBoard, resetBoards, tickBoards } from "../hub/hallOfFame.ts";
import { HOUSES } from "../../../shared/src/houses.ts";
import { floatingCandles, starryCeiling } from "./greatHall.ts";
import type { LevelParts } from "./parts.ts";
import { tapestry } from "./oils.ts";
import { drawEmblem, painting } from "./paintings.ts";
import { Portraits } from "./Portraits.ts";
import { plant } from "./plants.ts";
import { quality } from "../quality.ts";
import { fountainWater, spouts, waterMaterial, waterTime } from "./water.ts";

let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

type Animated = { update(time: number, dt: number, camera: THREE.Camera): void };

const at = (x: number, y: number, z: number, yaw = 0, s = 1, sy = s) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(s, sy, s));

// ---- Canvas textures (banners, stained glass) ----

// The academy's own banner device: a wizard's hat under a star.
function hatAndStar(g: CanvasRenderingContext2D): void {
  g.fillStyle = "#e8c547";
  g.beginPath();
  g.moveTo(64, 70);
  g.lineTo(88, 150);
  g.lineTo(40, 150);
  g.closePath();
  g.fill();
  g.fillRect(28, 150, 72, 10);
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 7 : 16;
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    g.lineTo(64 + Math.cos(a) * r, 40 + Math.sin(a) * r);
  }
  g.fill();
}

let woven: HTMLCanvasElement | null = null; // the tapestry
const banners = new Map<string, HTMLCanvasElement>();
function bannerCanvas(color: string, emblem?: string): HTMLCanvasElement {
  const key = `${color}|${emblem}`;
  const hit = banners.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 256);
  g.strokeStyle = "#e8c547";
  g.lineWidth = 5;
  g.strokeRect(9, 6, 110, 232);
  g.lineWidth = 1.5;
  g.strokeRect(15, 12, 98, 220);
  if (emblem) {
    // A house banner: its emblem instead of the academy's hat and star.
    // (Drawn on its own first: some emblems cut holes, which would go right
    // through the cloth.)
    const house = Object.values(HOUSES).find((h) => h.emblem === emblem);
    const badge = document.createElement("canvas");
    badge.width = badge.height = 128;
    drawEmblem(badge.getContext("2d")!, emblem, 64, 64, 88, house?.trim ?? "#e8c547");
    g.drawImage(badge, 0, 32);
  } else hatAndStar(g);
  // The cloth hangs in soft folds, deeper toward the bottom.
  g.globalCompositeOperation = "source-atop";
  for (let x = 0; x < 128; x += 2) {
    const fold = Math.sin(x * 0.105 + 0.8) * 0.6 + Math.sin(x * 0.23 + 2.1) * 0.4;
    const shade = g.createLinearGradient(0, 0, 0, 256);
    const ink = fold > 0 ? "255,244,220" : "10,4,24";
    shade.addColorStop(0, `rgba(${ink},${Math.abs(fold) * 0.05})`);
    shade.addColorStop(1, `rgba(${ink},${Math.abs(fold) * (fold > 0 ? 0.16 : 0.34)})`);
    g.fillStyle = shade;
    g.fillRect(x, 0, 2, 256);
  }
  // Woven threads.
  g.fillStyle = "rgba(0,0,0,0.05)";
  for (let y = 0; y < 256; y += 2) g.fillRect(0, y, 128, 1);
  // A swallowtail cut at the bottom (transparent).
  g.globalCompositeOperation = "destination-out";
  g.beginPath();
  g.moveTo(0, 256);
  g.lineTo(64, 214);
  g.lineTo(128, 256);
  g.fill();
  banners.set(key, c);
  return c;
}

// A picture frame: a molding (how far out from the picture, how far forward)
// run round a picture w x h.
const MOLDING: [number, number][] = [[-0.012, 0.012], [0.012, 0.03], [0.03, 0.022], [0.055, 0.06], [0.09, 0.072], [0.12, 0.05], [0.14, -0.03]];
export function frameShape(w: number, h: number, k = 1): THREE.BufferGeometry {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const pos: number[] = [];
  const at = (c: number[], [out, z]: [number, number]) => [c[0] * (w / 2 + out * k), c[1] * (h / 2 + out * k), z * k];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [corners[i], corners[(i + 1) % 4]];
    for (let j = 0; j + 1 < MOLDING.length; j++) {
      const [p, q, r, s] = [at(a, MOLDING[j]), at(a, MOLDING[j + 1]), at(b, MOLDING[j + 1]), at(b, MOLDING[j])];
      pos.push(...p, ...q, ...r, ...p, ...r, ...s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// ---- Animated materials ----

const time = waterTime; // everything that moves in its shader

// One banner, hanging from its middle top edge: fine enough to sway smoothly.
function bannerShape(w: number, h: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, 6, 14).translate(0, -h / 2, 0);
  const uv = g.getAttribute("uv");
  const hang = new Float32Array(uv.count);
  for (let i = 0; i < uv.count; i++) hang[i] = 1 - uv.getY(i);
  g.setAttribute("aHang", new THREE.BufferAttribute(hang, 1));
  return g;
}

function bannerMaterial(map: THREE.Texture): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: 0.5 });
  m.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float time;\nattribute float aHang; // 0 at the pole, 1 at the bottom")
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        // The lower, the more it sways; the folds tilt with it.
        float along = dot(position.xz, vec2(1.7, 1.3));
        float swing = sin(time * 1.3 + along * 0.6 + aHang * 2.6);
        vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), objectNormal));
        float ripple = cos(dot(position.xz, across.xz) * 9.0 + time * 1.7);
        objectNormal = normalize(objectNormal + across * ripple * 0.35 * aHang);`,
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += normal * (swing * 0.1 + ripple * 0.035) * aHang;");
  };
  m.customProgramCacheKey = () => "banner2";
  return m;
}

// ---- Building props ----

export type PropOptions = { sunDir: THREE.Vector3; sky: THREE.Color };

const PORTRAIT_FRAMES = ["#c39a3e", "#a87e30", "#c39a3e", "#4e3322", "#b98d3a"];
const NEAR = 32; // meters: small moving things farther off than this aren't drawn

export function addProps(parent: THREE.Object3D, level: Level, parts: LevelParts, opts: PropOptions): Animated {
  const props = [...(level.props ?? []), ...parts.props];
  seed = 4242;
  const q = quality();
  const cloths = new PictureBatch();
  const canvases = new PictureBatch();
  const portraits = new Portraits();
  let sitter = 0;
  const sparks: { pos: THREE.Vector3; every: number; next: number; big: number }[] = [];
  const fountains: ((tick: boolean) => void)[] = [];
  const crystals: { obj: THREE.Object3D; y: number }[] = [];
  const spinners: { obj: THREE.Object3D; speed: number }[] = [];
  const brews: { pos: THREE.Vector3; color: string }[] = [];
  const embers: THREE.Vector3[] = [];
  const clocks: { hour: THREE.Object3D; minute: THREE.Object3D }[] = [];
  resetBoards();
  // One of the models, standing (or hanging) at a matrix. color: its accent.
  const put = (name: string, m: THREE.Matrix4, color?: string, inside = false) => {
    const it = model(name);
    const colors = color ? { ...PALETTE, accent: color, glow: color } : PALETTE;
    parts.still.model(it, m, colors, inside);
    parts.glow.model(it, m, colors);
    parts.clear.model(it, m);
    // Lit windows light what's in front of them.
    for (const [lx, ly, lz, nx, ny, nz, area] of it.lamps) {
      const size = Math.sqrt(Math.min(9, area));
      worldLight.add({ pos: new THREE.Vector3(lx + nx * 0.6, ly + ny * 0.6, lz + nz * 0.6).applyMatrix4(m), color: PALETTE.glass, intensity: 2.4 * size, distance: 3.5 + 2.5 * size });
    }
  };
  const add = (color: string, g: THREE.BufferGeometry, m: THREE.Matrix4, flat = false) => parts.still.add(g, m, { color, flat });
  const nearby = (obj: THREE.Object3D, x: number, y: number, z: number) => {
    parent.add(obj);
    parts.small.push({ obj, pos: new THREE.Vector3(x, y, z), reach: NEAR });
  };
  const lamp = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => worldLight.add({ pos: [x, y, z], color, intensity, distance });
  // Firelight: most of it steady, worked out ahead of time; the rest a real
  // light that flickers, for the few flames nearest you.
  const firelight = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => {
    lamp(x, y, z, color, intensity * 0.8, distance);
    if (q !== "low") lights.add({ pos: new THREE.Vector3(x, y, z), color, intensity: intensity * 0.35, distance: distance * 0.7, flicker: 1.6 });
  };
  // A small still flame (candles, chandeliers): no smoke, no light of its own.
  const candleFlame = (x: number, y: number, z: number, s = 1) => parts.flames.add([x, y - 0.01, z], { width: 0.09 * s, height: 0.17 * s, color: "#ffb04a", calm: 0.85 });
  // Where a point at (dx, dy, dz) in a prop's own frame (front = +z) lands.
  const local = (x: number, y: number, z: number, yaw: number, dx: number, dy: number, dz: number) =>
    at(x + dx * Math.cos(yaw) + dz * Math.sin(yaw), y + dy, z - dx * Math.sin(yaw) + dz * Math.cos(yaw), yaw);
  // A torch's flame, y = the middle of the bowl. light: it flickers, too.
  const flame = (x: number, y: number, z: number, light: boolean) => {
    parts.flames.add([x, y - 0.06, z], { width: 0.42, height: 0.72 });
    sparks.push({ pos: new THREE.Vector3(x, y + 0.3, z), every: 0.35, next: rand(), big: 0.06 });
    if (light) firelight(x, y + 0.35, z, "#ffa24a", 7, 11);
    else lamp(x, y + 0.35, z, "#ffa24a", 4.5, 9);
  };
  // Turned the same way every visit.
  const spin = (x: number, z: number) => Math.abs(Math.sin(x * 3.7 + z * 1.3)) * Math.PI * 2;

  for (const p of props) {
    const [x, y, z] = p.pos;
    const s = p.scale ?? 1;
    const yaw = p.yaw ?? 0;
    switch (p.kind) {
      case "model": {
        const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(...(p.stretch ?? [s, s, s])));
        put(p.name!, matrix, p.color, p.inside);
        break;
      }
      case "tree":
        plant(parts, "tree", x, y, z, s, p.color);
        break;
      case "pine":
        plant(parts, p.name === "tall" ? "tallPine" : "pine", x, y, z, s, p.color ?? "#2f6a46");
        break;
      case "bush":
        plant(parts, "bush", x, y, z, s, p.color ?? "#4f8a45");
        break;
      case "rock":
        plant(parts, "rock", x, y - 0.04 * s, z, s);
        break;
      case "flowers": {
        // Clumps of one kind each, close enough together to be a bed.
        const [w, d] = p.size ?? [2, 1.2];
        const colors = ["#ff8fb8", "#ffd25a", "#8fb8ff", "#ff7a5a", "#ffffff", "#c58fff"];
        const nx = Math.max(1, Math.round(w / 0.75));
        const nz = Math.max(1, Math.round(d / 0.7));
        for (let i = 0; i < nx; i++) {
          for (let k = 0; k < nz; k++) {
            const fx = x + ((i + 0.5) / nx - 0.5) * w + (rand() - 0.5) * 0.2;
            const fz = z + ((k + 0.5) / nz - 0.5) * d + (rand() - 0.5) * 0.2;
            const color = p.color ?? colors[Math.floor(rand() * colors.length)];
            parts.still.model(model(rand() < 0.5 ? "flowers1" : "flowers2"), at(fx, y, fz, rand() * 6.3, 0.9 + rand() * 0.25), { ...PALETTE, accent: color });
          }
        }
        break;
      }
      case "torch":
        put("torch", at(x, y, z, spin(x, z)));
        flame(x, y + 1.88, z, p.light ?? true);
        break;
      case "sconce":
        put("sconce", at(x, y, z, yaw));
        flame(x, y, z, p.light ?? true);
        break;
      case "lamp":
        put("lampPost", at(x, y, z, Math.round(spin(x, z)) * (Math.PI / 3)));
        lamp(x, y + 3.05, z, "#ffd08a", 8, 12);
        break;
      case "banner": {
        const [w, h] = p.size ?? [1.6, 4];
        cloths.add(p.name === "tapestry" ? (woven ??= tapestry(448, Math.round((448 * h) / w))) : bannerCanvas(p.color ?? "#4a2a9e", p.name), w, h, at(x, y, z, yaw));
        add("#e8c547", new THREE.CylinderGeometry(0.04, 0.04, w + 0.4, 10).rotateZ(Math.PI / 2), at(x, y + 0.04, z, yaw));
        for (const end of [-1, 1]) add("#e8c547", new THREE.SphereGeometry(0.075, 12, 8), local(x, y + 0.04, z, yaw, (end * (w + 0.45)) / 2, 0, 0));
        break;
      }
      case "cone": {
        const [r, h] = p.size ?? [4, 6];
        put("spireRoof", new THREE.Matrix4().makeScale(r / 4, h / 6, r / 4).setPosition(x, y, z), p.color ?? "#3b2a6b");
        break;
      }
      case "water": {
        const [w, d] = p.size ?? [4, 4];
        if (p.name === "spouts") {
          fountains.push(spouts(parent, x, y, z, w, d));
          break;
        }
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), waterMaterial(p.color ?? "#1f5f8f", opts.sunDir, opts.sky));
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(x, y, z);
        parent.add(mesh);
        break;
      }
      case "fountain":
        put("fountain", at(x, y, z, yaw));
        fountains.push(fountainWater(parent, x, y, z, opts.sunDir, opts.sky));
        break;
      case "crystal": {
        const color = p.color ?? "#e8c547";
        const group = new THREE.Group();
        group.position.set(x, y, z);
        const material = crystalMaterial(color, 1.15);
        const heart = new THREE.Mesh(crystalShape(), material);
        heart.scale.setScalar(1.15 * s);
        heart.castShadow = true;
        group.add(heart);
        // Three splinters going round it.
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const bit = new THREE.Mesh(crystalShape(), material);
          bit.position.set(Math.cos(a) * 0.95 * s, (i - 1) * 0.28 * s, Math.sin(a) * 0.95 * s);
          bit.rotation.set(0.3, a, 0.25);
          bit.scale.setScalar(0.24 * s);
          group.add(bit);
        }
        parent.add(group);
        crystals.push({ obj: group, y });
        lamp(x, y, z, color, 14, 14);
        break;
      }
      case "window": {
        const [w, h] = p.size ?? [2, 3];
        if (Math.abs(w - h) < 0.01) put("roundel", new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(w / 1.6, h / 1.6, 1)));
        else {
          // (Its sill is y = 0, its point 3.25 m up, 1.8 m across with its frame.)
          const k = new THREE.Vector3(w / 1.8, h / 3.4, 1);
          put("stained", new THREE.Matrix4().compose(new THREE.Vector3(x, y - h / 2 + 0.1, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), k));
        }
        const out = local(x, y, z, yaw, 0, 0, 0.5).elements;
        lamp(out[12], out[13], out[14], "#c79bff", 1.2 * Math.sqrt(w * h), 4 + Math.sqrt(w * h));
        break;
      }
      case "painting": {
        const [w, h] = p.size ?? [2, 1.5];
        const [subject, caption = ""] = (p.name ?? "landscape").split("|");
        parts.still.add(frameShape(w, h, subject === "notices" || subject === "blackboard" ? 0.8 : 1.15), at(x, y, z, yaw), { color: subject === "notices" || subject === "blackboard" ? "#4e3322" : "#c39a3e", pattern: subject === "notices" || subject === "blackboard" ? 7 : 9 });
        add("#2a1e10", new THREE.BoxGeometry(w, h, 0.03), local(x, y, z, yaw, 0, 0, -0.02));
        canvases.add(painting(subject, caption, p.color, w / h), w, h, at(x, y, z, yaw));
        break;
      }
      case "portrait": {
        // Someone who watches you go by. (Which of them, if it doesn't say: the
        // next in line, some of them the other way round.)
        const [w, h] = p.size ?? [0.9, 1.17];
        const who = p.name ? Number(p.name) : (sitter * 7) % 24;
        const wide = Math.min(1.35, Math.max(0.7, w));
        parts.still.add(frameShape(w, h, wide), at(x, y, z, yaw), { color: PORTRAIT_FRAMES[sitter % PORTRAIT_FRAMES.length], pattern: sitter % 5 === 3 ? 7 : 9 });
        add("#1c130c", new THREE.PlaneGeometry(w, h), local(x, y, z, yaw, 0, 0, -0.012));
        portraits.add(new THREE.Vector3(x, y, z), yaw, w, h, who, sitter % 3 === 1);
        sitter++;
        break;
      }
      case "armor":
        put("armor", at(x, y, z, yaw), p.color ?? "#c8323c", true);
        break;
      case "chandelier": {
        const [r, chain] = p.size ?? [1.8, 1.8];
        const k = r / 1.8;
        const ringY = y - chain;
        put("chandelier", at(x, ringY, z, 0, k), undefined, p.inside);
        for (let h = y; h > ringY + 1.32 * k; h -= 0.5) put("chain", at(x, h, z), undefined, p.inside);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          candleFlame(x + Math.cos(a) * r, ringY + 0.27 * k, z + Math.sin(a) * r, 1.4 * k);
        }
        if (p.light) lamp(x, ringY - 0.3, z, "#ffd08a", 12, 16);
        else lamp(x, ringY - 0.3, z, "#ffd08a", 7, 12);
        break;
      }
      case "candle":
        put("candle", at(x, y, z, spin(x, z), s), undefined, true);
        candleFlame(x, y + 0.21 * s, z, s);
        lamp(x, y + 0.35 * s, z, "#ffc07a", 0.8 * s, 3.5);
        break;
      case "floatingCandles":
        floatingCandles(parent, parts.flames, p);
        break;
      case "starryCeiling":
        starryCeiling(parent, p);
        break;
      case "fire":
        put("logs", at(x, y, z, yaw));
        for (const [dx, dz, w, h] of [[0, 0, 0.75, 1.05], [-0.25, 0.1, 0.5, 0.7], [0.25, -0.1, 0.55, 0.75], [0.06, 0.16, 0.4, 0.5]]) parts.flames.add([x + dx, y + 0.08, z + dz], { width: w, height: h });
        sparks.push({ pos: new THREE.Vector3(x, y + 0.6, z), every: 0.12, next: rand(), big: 0.05 });
        firelight(x, y + 0.7, z, "#ff9a4a", p.light ? 9 : 5, 9);
        break;
      case "cauldron": {
        const color = p.color ?? "#7dff5a";
        put("cauldron", at(x, y, z, spin(x, z), s), undefined, true);
        parts.glow.add(new THREE.CircleGeometry(0.34 * s, 24).rotateX(-Math.PI / 2), at(x, y + 0.74 * s, z), color, 1.8);
        brews.push({ pos: new THREE.Vector3(x, y + 0.76 * s, z), color });
        lamp(x, y + 1.1 * s, z, color, 1.6, 4);
        break;
      }
      case "globe": {
        put("globeStand", at(x, y, z), undefined, true);
        const c = document.createElement("canvas");
        c.width = 256;
        c.height = 128;
        const g = c.getContext("2d")!;
        const sea = g.createLinearGradient(0, 0, 0, 128);
        sea.addColorStop(0, "#5f8fae");
        sea.addColorStop(0.5, "#2f6fa8");
        sea.addColorStop(1, "#5f8fae");
        g.fillStyle = sea;
        g.fillRect(0, 0, 256, 128);
        // Old lands: blots with a paler shore.
        for (let i = 0; i < 9; i++) {
          const [lx, ly] = [rand() * 256, 24 + rand() * 80];
          for (const [grow, color] of [[3, "#cdbb8a"], [0, ["#6fae5c", "#b9a468", "#4f7d45"][i % 3]]] as const) {
            g.fillStyle = color;
            const r0 = seed;
            for (let k = 0; k < 7; k++) {
              g.beginPath();
              g.ellipse(lx + (rand() - 0.5) * 34, ly + (rand() - 0.5) * 22, 5 + rand() * 11 + grow, 4 + rand() * 7 + grow, rand() * 3, 0, Math.PI * 2);
              g.fill();
            }
            if (grow) seed = r0; // the same blots again, smaller
          }
        }
        g.strokeStyle = "rgba(60,40,20,0.35)";
        g.lineWidth = 1;
        for (let i = 0; i <= 12; i++) {
          g.beginPath();
          g.moveTo((i / 12) * 256, 0);
          g.lineTo((i / 12) * 256, 128);
          if (i < 6) {
            g.moveTo(0, (i / 6) * 128);
            g.lineTo(256, (i / 6) * 128);
          }
          g.stroke();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.46, 28, 18), new THREE.MeshLambertMaterial({ map: tex }));
        ball.position.set(x, y + 1.3, z);
        ball.rotation.z = 0.4;
        ball.castShadow = true;
        nearby(ball, x, y, z);
        spinners.push({ obj: ball, speed: 0.25 });
        break;
      }
      case "orrery": {
        const k = p.scale ?? 1;
        add("#b8923a", new THREE.CylinderGeometry(0.3 * k, 0.35 * k, 0.08 * k, 20), at(x, y + 0.04 * k, z));
        add("#b8923a", new THREE.CylinderGeometry(0.03 * k, 0.03 * k, 0.5 * k, 10), at(x, y + 0.3 * k, z));
        for (const tilt of [0.5, -0.4]) add("#b8923a", new THREE.TorusGeometry(0.82 * k, 0.014 * k, 6, 48).rotateX(Math.PI / 2 + tilt), at(x, y + 0.6 * k, z));
        parts.glow.add(new THREE.SphereGeometry(0.12 * k, 16, 12), at(x, y + 0.6 * k, z), "#ffd25a", 2.4);
        const brass = new THREE.MeshLambertMaterial({ color: "#b8923a" });
        [[0.3, "#9ad0ff", 0.06, 1.1], [0.5, "#ff8a5a", 0.08, 0.7], [0.7, "#c58fff", 0.07, 0.45]].forEach(([r, color, size, speed]) => {
          const pivot = new THREE.Group();
          pivot.position.set(x, y + 0.6 * k, z);
          pivot.scale.setScalar(k);
          pivot.rotation.y = rand() * 6;
          const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, r as number, 6).rotateZ(Math.PI / 2), brass);
          arm.position.x = (r as number) / 2;
          const planet = new THREE.Mesh(new THREE.SphereGeometry(size as number, 16, 12), new THREE.MeshLambertMaterial({ color: color as string }));
          planet.position.x = r as number;
          pivot.add(arm, planet);
          nearby(pivot, x, y, z);
          spinners.push({ obj: pivot, speed: speed as number });
        });
        break;
      }
      case "phoenix":
        put("perch", at(x, y, z, yaw), undefined, true);
        put("phoenix", at(x, y + 1.62, z, yaw));
        embers.push(new THREE.Vector3(x, y + 1.9, z));
        lamp(x, y + 2.1, z, "#ff8a3a", 3, 5);
        break;
      case "hoop": {
        // A ditchquid hoop: a glowing ring facing along x, gold-edged.
        const [r, thick] = p.size ?? [1.7, 0.12];
        parts.glow.add(new THREE.TorusGeometry(r, thick, 12, 56).rotateY(Math.PI / 2), at(x, y, z), p.color ?? "#ffd25a", 1.6);
        add("#e8c547", new THREE.TorusGeometry(r + thick * 1.6, thick * 0.5, 10, 56).rotateY(Math.PI / 2), at(x, y, z));
        lamp(x, y, z, p.color ?? "#ffd25a", 6, 9);
        break;
      }
      case "clock": {
        // Its hands are two small meshes of their own, turned to the time.
        put("clockFace", at(x, y, z, yaw));
        const hand = (name: string, out: number): THREE.Group => {
          const group = new THREE.Group();
          const batch = new StaticBatch(level.id);
          batch.model(model(name), new THREE.Matrix4(), PALETTE);
          batch.build(group, levelMaterial());
          group.position.set(x + Math.sin(yaw) * out, y, z + Math.cos(yaw) * out);
          group.rotation.y = yaw;
          parent.add(group);
          parts.small.push({ obj: group, pos: group.position, reach: 170 });
          return group;
        };
        clocks.push({ hour: hand("hourHand", 0.12), minute: hand("minuteHand", 0.19) });
        lamp(x + Math.sin(yaw) * 2, y, z + Math.cos(yaw) * 2, "#f0dca8", 10, 14);
        break;
      }
      case "board": {
        const [w, h] = p.size ?? [6, 4];
        const canvas = document.createElement("canvas");
        canvas.width = 1024;
        canvas.height = Math.round((1024 * h) / w);
        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
        mesh.position.set(x, y, z);
        mesh.rotation.y = yaw;
        nearby(mesh, x, y, z);
        parts.still.add(frameShape(w, h, 1.7), at(x, y, z, yaw), { color: "#4e3322", pattern: 7 });
        addBoard({ canvas, kind: p.name ?? "xp", texture });
        break;
      }
      default:
        break; // students and NPCs are drawn elsewhere
    }
  }
  const cloth = cloths.build(bannerShape);
  if (cloth) {
    const mesh = new THREE.Mesh(cloth.geometry, bannerMaterial(cloth.texture));
    mesh.castShadow = true;
    parent.add(mesh);
  }
  portraits.build(parent);
  const hung = canvases.build();
  if (hung) {
    const mesh = new THREE.Mesh(hung.geometry, new THREE.MeshLambertMaterial({ map: hung.texture }));
    mesh.receiveShadow = true;
    parent.add(mesh);
  }

  let emitClock = 0;
  let cullClock = 0;
  const eye = new THREE.Vector3();
  const close = (at: THREE.Vector3) => eye.distanceToSquared(at) < NEAR * NEAR;
  return {
    update(t: number, dt: number, camera: THREE.Camera) {
      time.value = wind.value = t;
      eye.copy(camera.position);
      portraits.update();
      cullClock -= dt;
      if (cullClock <= 0) {
        cullClock = 0.2;
        for (const { obj, pos, reach, floor = Infinity } of parts.small) obj.visible = eye.distanceToSquared(pos) < reach * reach && Math.abs(eye.y - pos.y) < floor;
      }
      emitClock += dt;
      const tick = emitClock > 1 / 30; // particles at 30 Hz is plenty
      if (tick) emitClock = 0;
      for (const f of sparks) {
        if (t < f.next) continue;
        f.next = t + f.every * (0.5 + Math.random());
        if (close(f.pos)) particles.emit({ at: f.pos, count: 1, color: "#ffc46a", color2: "#ff5a1f", up: 1.3, speed: 0.35, spread: 0.18, life: 0.9, size: f.big, gravity: -0.6 });
      }
      tickBoards(Date.now());
      if (tick && clocks.length) {
        const now = new Date();
        const minutes = now.getMinutes() + now.getSeconds() / 60;
        for (const c of clocks) {
          c.minute.rotation.z = (-minutes / 60) * Math.PI * 2;
          c.hour.rotation.z = (-((now.getHours() % 12) + minutes / 60) / 12) * Math.PI * 2;
        }
      }
      for (const sp of spinners) sp.obj.rotation.y += sp.speed * dt;
      for (const c of crystals) {
        c.obj.rotation.y = t * 0.7;
        c.obj.position.y = c.y + Math.sin(t * 1.6) * 0.2;
        if (tick && Math.random() < 0.3) particles.emit({ at: c.obj.position, count: 1, color: "#fff2b0", speed: 0.8, spread: 1.2, life: 1.2, size: 0.12, gravity: -0.3 });
      }
      for (const f of fountains) f(tick);
      if (!tick) return;
      for (const e of embers) if (Math.random() < 0.15 && close(e)) particles.emit({ at: e, count: 1, color: "#ffb84a", color2: "#ff5a1f", up: 0.4, speed: 0.3, spread: 0.2, life: 0.8, size: 0.08, gravity: -0.2 });
      for (const b of brews) if (Math.random() < 0.12 && close(b.pos)) particles.emit({ at: b.pos, count: 1, color: b.color, speed: 0.15, spread: 0.2, up: 0.6, life: 0.9, size: 0.12, gravity: -0.4 });
    },
  };
}
