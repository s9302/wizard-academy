// Draws the arena features that do something: ladders, teleporter pads,
// jump pads, lava or void pits, and beds of fire. The rules live elsewhere (climbing and
// bouncing in PlayerController, teleports and pits on the server); this is
// what they look like, with a glow and particles so they read from afar.
// The still parts are merged with the rest of the level (parts.ts).

import * as THREE from "three";
import type { Box, JumpPad, Ladder, Level, Pit, Teleporter } from "../../../shared/src/levels/types.ts";
import { PAD_RADIUS, TELEPORT_RADIUS } from "../../../shared/src/levels/types.ts";
import { model, type Model } from "../graphics/models.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { Solid } from "../graphics/solid.ts";
import { Pattern } from "../graphics/surface.ts";
import { particles } from "../graphics/Particles.ts";
import { worldLight } from "../graphics/worldLight.ts";
import { quality } from "../quality.ts";
import { PALETTE } from "./palette.ts";
import type { LevelParts } from "./parts.ts";

const time = { value: 0 };

function ladder({ still }: LevelParts, l: Ladder): void {
  const w = l.width ?? 1;
  // Stand it against the wall: the climber faces yaw, the ladder is in front
  // of them, a hair off the wall.
  const place = new THREE.Matrix4().makeRotationY(l.yaw).setPosition(l.pos[0] + Math.sin(l.yaw) * 0.12, l.pos[1], l.pos[2] + Math.cos(l.yaw) * 0.12);
  const add = (g: THREE.BufferGeometry, x: number, y: number) => still.add(g, place.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0)), { color: "#8a5a36" });
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.055, l.height + 0.4, 10), (s * w) / 2, (l.height + 0.4) / 2);
  for (let y = 0.3; y < l.height + 0.2; y += 0.35) add(new THREE.CylinderGeometry(0.032, 0.032, w, 8).rotateZ(Math.PI / 2), 0, y);
}

function pad({ still, glow }: LevelParts, pos: readonly [number, number, number], color: string, radius: number, arrow: boolean): void {
  const at = (y: number) => new THREE.Matrix4().makeTranslation(pos[0], pos[1] + y, pos[2]);
  still.add(new THREE.CylinderGeometry(radius + 0.13, radius + 0.25, 0.16, 40), at(0.08), { color: "#3a3346", pattern: Pattern.Rock });
  const flat = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
  glow.add(flat(new THREE.RingGeometry(radius * 0.86, radius, 48)), at(0.17), color, 2.2);
  glow.add(flat(new THREE.RingGeometry(radius * 0.6, radius * 0.66, 48)), at(0.17), color, 2.2);
  // Runes round the rim: small wedges between the rings.
  for (let i = 0; i < 12; i++) glow.add(flat(new THREE.RingGeometry(radius * 0.69, radius * 0.82, 3, 1, (i / 12) * Math.PI * 2, i % 3 ? 0.12 : 0.3)), at(0.17), color, 1.6);
  if (arrow) {
    for (const [y, r] of [[0.24, 0.34], [0.5, 0.24]]) glow.add(new THREE.ConeGeometry(radius * r, radius * 0.3, 24, 1), at(y), color, 2.2);
  } else glow.add(flat(new THREE.CircleGeometry(radius * 0.4, 32)), at(0.171), color, 2.2);
  worldLight.add({ pos: [pos[0], pos[1] + 0.6, pos[2]], color, intensity: 3.5, distance: 6 });
}

// Lava: cooling crust drifting over glowing rock. Void: a slow whirl of
// dark smoke with sparks in it.
export function poolMaterial(kind: Pit["kind"]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    toneMapped: false,
    uniforms: { time, ultra: { value: quality() === "ultra" ? 1 : 0 }, uNoise: { value: noiseTexture() } },
    vertexShader: /* glsl */ `
      varying vec2 vXZ;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vXZ = w.xz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time, ultra;
      uniform sampler2D uNoise;
      varying vec2 vXZ;
      float fbm(vec2 p) { return texture2D(uNoise, p / 32.0).g; }
      void main() {
        vec2 p = vXZ * 0.8;
        ${
          kind === "lava"
            ? `// The flow pushes the crust's own pattern around.
               vec2 flow = vec2(fbm(p * 0.6 + time * 0.03), fbm(p * 0.6 + 17.0 - time * 0.025)) - 0.5;
               float crust = fbm(p + flow * 3.0 + vec2(time * 0.05, 0.0));
               float fine = fbm(p * 3.1 + flow * 5.0);
               float hot = 1.0 - smoothstep(0.34, 0.6, crust * 0.75 + fine * 0.3);
               float vein = 1.0 - smoothstep(0.0, 0.09, abs(crust - 0.52));
               float heat = clamp(hot + vein * 0.7, 0.0, 1.0) * (0.85 + 0.15 * sin(time * 1.3 + crust * 12.0));
               vec3 col = mix(vec3(0.06, 0.02, 0.015) * (0.6 + fine), vec3(0.85, 0.12, 0.01), smoothstep(0.05, 0.5, heat));
               col = mix(col, vec3(1.0, 0.55, 0.08), smoothstep(0.45, 0.8, heat));
               col = mix(col, vec3(1.0, 0.9, 0.5), smoothstep(0.85, 1.0, heat));
               // Ultra lets bright things glow. A lake of lava mustn't, or it drowns
               // the whole picture: only its hottest veins do.
               col *= 1.0 + ultra * 1.3 * smoothstep(1.25, 1.6, hot + vein * 0.7);`
            : `float r = length(vXZ);
               float turn = time * 0.25 + 2.0 / (0.4 + fbm(vXZ * 0.1));
               vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * p;
               float smoke = fbm(q * 0.8 + fbm(p * 0.5 - time * 0.04) * 3.0);
               float wisp = fbm(q * 2.3 - time * 0.06);
               vec3 col = mix(vec3(0.012, 0.0, 0.03), vec3(0.22, 0.05, 0.42), smoothstep(0.42, 0.85, smoke));
               col += vec3(0.45, 0.2, 0.95) * smoothstep(0.66, 0.9, wisp * 0.6 + smoke * 0.5) * (0.7 + ultra);
               float star = texture2D(uNoise, p * 0.11 + time * 0.002).a;
               col += vec3(0.7, 0.6, 1.0) * smoothstep(0.86, 0.95, star) * (0.5 + 0.5 * sin(time * 3.0 + star * 90.0));`
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// A shaft of light standing on a teleporter: bright at the floor, gone at the top.
function beamMaterial(color: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    uniforms: { time, color: { value: new THREE.Color(color) }, uNoise: { value: noiseTexture() } },
    vertexShader: "varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 color;
      uniform sampler2D uNoise;
      varying vec2 vUv;
      void main() {
        float streaks = texture2D(uNoise, vec2(vUv.x * 0.25, vUv.y * 0.04 - time * 0.05)).g;
        float a = pow(1.0 - vUv.y, 1.6) * smoothstep(0.35, 0.8, streaks);
        gl_FragColor = vec4(color * a * 0.8, 1.0);
      }`,
  });
}

// ---- Beds of fire: the heart of the Ember Forge, and the volcano's crater ----

const EMBER = "#ff7a2e";
// Is this glowing block one of them?
export const isFire = (box: Box): boolean => !!box.glow && box.color === EMBER;

type FireBed = { at: [number, number, number]; wide: number; crater: boolean };

function fireBed(parent: THREE.Object3D, { still, flames }: LevelParts, box: Box): FireBed {
  const [w, h, d] = box.size;
  const [cx, cy, cz] = box.pos;
  const crater = h < 0.6;
  const top = cy + h / 2;
  let seed = 7341;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const place = new THREE.Matrix4().makeTranslation(cx, cy, cz);
  const edge = crater ? 0.1 : 0.3; // how thick what's round it is
  if (crater) {
    // Slag, heaped up round the hole.
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rand() * 0.15;
      const out = 1.04 + rand() * 0.16;
      const big = 0.4 + rand() * 0.26;
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 0.7, rand() * 6.3, (rand() - 0.5) * 0.7));
      const at = new THREE.Vector3(cx + Math.cos(a) * (w / 2) * out, top - 0.4 + rand() * 0.1, cz + Math.sin(a) * (d / 2) * out);
      still.model(model(`rock${1 + (i % 3)}`), new THREE.Matrix4().compose(at, turn, new THREE.Vector3(big, big * (0.95 + rand() * 0.6), big)), { ...PALETTE, "#8f8a96": i % 3 ? "#51484f" : "#645a5e" });
    }
  } else {
    // A hearth of cut stone, black with soot on the inside.
    const s = new Solid();
    for (const side of [0, 1, 2, 3]) {
      const [long, deep] = side % 2 ? [d, w] : [w, d];
      const n = Math.max(2, Math.round(long / 0.7));
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n - 0.5) * long, ((i + 1) / n - 0.5) * long];
        const high = h / 2 + 0.02 + rand() * 0.05;
        const [near, far] = [deep / 2 - edge, deep / 2 + 0.01 + rand() * 0.03];
        const [z0, z1] = side < 2 ? [near, far] : [-far, -near];
        if (side % 2) s.block([z0, -h / 2, a], [z1, high, b], 0.035, "-y");
        else s.block([a, -h / 2, z0], [b, high, z1], 0.035, "-y");
      }
    }
    still.add(s.geometry(), place, { color: "#57506a", pattern: Pattern.Rock });
    // Iron at its corners.
    const iron = new Solid();
    for (const x of [-1, 1]) for (const z of [-1, 1]) iron.block([x * (w / 2) - 0.1, -h / 2, z * (d / 2) - 0.1], [x * (w / 2) + 0.1, h / 2 + 0.13, z * (d / 2) + 0.1], 0.03, "-y");
    still.add(iron.geometry(), place, { color: "#3a3742", pattern: Pattern.Metal });
  }
  // What glows, a hand below the edge; and in the forge, coals heaped on it.
  const [iw, id] = [w - edge * 2, d - edge * 2];
  const glow = new THREE.Mesh(crater ? new THREE.CircleGeometry(w / 2 + 0.12, 32) : new THREE.PlaneGeometry(iw, id), poolMaterial("lava"));
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(cx, top - 0.14, cz);
  parent.add(glow);
  if (!crater) {
    for (let i = 0; i < 78; i++) {
      const [x, z] = [(rand() - 0.5) * (iw - 0.1), (rand() - 0.5) * (id - 0.1)];
      const heap = 1 - Math.min(1, Math.hypot(x / iw, z / id) * 1.9);
      const big = 0.055 + rand() * 0.06;
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 6, rand() * 6, 0));
      const at = new THREE.Vector3(cx + x, top - 0.14 + heap * 0.2 * rand() + big * 0.2, cz + z);
      still.add(new THREE.IcosahedronGeometry(1, 0), new THREE.Matrix4().compose(at, turn, new THREE.Vector3(big, big * 0.8, big)), { color: rand() < 0.3 ? "#6b2a18" : "#1f1a1c", pattern: Pattern.Rock });
    }
    for (let i = 0; i < 7; i++) {
      const [a, out] = [(i / 6) * Math.PI * 2, i === 6 ? 0 : 0.5 + rand() * 0.25];
      const big = i === 6 ? 1.25 : 0.7 + rand() * 0.35;
      flames.add([cx + (Math.cos(a) * iw * out) / 2, top - 0.12, cz + (Math.sin(a) * id * out) / 2], { width: 0.62 * big, height: 0.95 * big });
    }
  }
  return { at: [cx, top, cz], wide: Math.min(iw, id), crater };
}

// A rock without what's under the ground: nobody sees that.
const halfRocks = new Map<Model, Model>();
function halfRock(m: Model): Model {
  let half = halfRocks.get(m);
  if (!half) {
    const idx = m.idx.filter((_, i) => { const t = i - (i % 3); return [0, 1, 2].some((k) => m.pos[m.idx[t + k] * 3 + 1] > 0); });
    halfRocks.set(m, (half = { ...m, idx, far: m.far && halfRock(m.far) }));
  }
  return half;
}

// Rough rocks along a pit's edge, big and small, half sunk in the ground, and
// a few that rolled off. They stay low: you judge your jump by this edge.
function lip({ still }: LevelParts, { pos, size: [w, d], kind }: Pit, boxes: Box[]): void {
  const colors = kind === "lava" ? ["#54474a", "#65575a", "#463b3e"] : ["#4d4563", "#5d5476", "#3f3853"];
  let seed = Math.round(pos[0] * 7 + pos[2] * 13 + 9001);
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const biggest = Math.min(1.25, Math.min(w, d) * 0.4);
  // Some pits end at a wall, or have a bridge across: no rocks inside those.
  const solid = boxes.filter((b) => !b.rot && !b.invisible && Math.abs(b.pos[1] - pos[1] - 0.1) < b.size[1] / 2);
  const hidden = (x: number, z: number) => solid.some((b) => Math.abs(b.pos[0] - x) < b.size[0] / 2 && Math.abs(b.pos[2] - z) < b.size[2] / 2);
  // t: along the edge. out: away from the pit.
  const rock = (side: THREE.Matrix4, t: number, out: number, [long, high, wide]: [number, number, number], simple: boolean) => {
    const m = halfRock(model(`rock${1 + Math.floor(rand() * 3)}`));
    // (A rock is about 1.4 m across and 0.8 m high. Squashed after it's turned, so it lies along the edge.)
    const at = side.clone().multiply(new THREE.Matrix4().makeTranslation(t, 0, out)).multiply(new THREE.Matrix4().makeScale(long / 1.4, high / 0.8, wide / 1.4));
    at.multiply(new THREE.Matrix4().makeRotationY(rand() * Math.PI * 2));
    still.model(simple && m.far ? { ...m.far, far: m.far } : m, at, { ...PALETTE, "#8f8a96": colors[Math.floor(rand() * 3)] });
  };
  for (let i = 0; i < 4; i++) {
    const [long, across] = i % 2 ? [d, w] : [w, d];
    const side = new THREE.Matrix4().makeTranslation(...pos).multiply(new THREE.Matrix4().makeRotationY((i * Math.PI) / 2)).multiply(new THREE.Matrix4().makeTranslation(0, 0, across / 2));
    const end = long / 2 + 0.15;
    for (let t = -end, l = 0; t < end - 0.1; t += l * 0.92) {
      l = Math.min(biggest, 0.5 + rand() * rand() * 0.75);
      if (end - t - l < 0.3) l = end - t; // (the last one ends at the corner)
      const at = new THREE.Vector3(t + l / 2, 0, 0).applyMatrix4(side);
      if (hidden(at.x, at.z)) continue;
      rock(side, t + l / 2, 0.04 + (rand() - 0.5) * 0.08, [l * 1.15, 0.1 + l * 0.08 + rand() * 0.06, 0.4 + rand() * 0.14], false);
      if (rand() > 0.35) continue;
      const s = 0.13 + rand() * 0.14;
      rock(side, t + rand() * l, 0.36 + rand() * 0.3, [s, s * 0.6, s], true);
    }
  }
}

export type Features = { update(time: number, dt: number): void };

export function addFeatures(parent: THREE.Object3D, level: Level, parts: LevelParts): Features {
  for (const l of level.ladders ?? []) ladder(parts, l);
  const teleporters: Teleporter[] = (level.teleporters ?? []).filter((t) => !t.hidden);
  const pads: JumpPad[] = level.jumpPads ?? [];
  const pits: Pit[] = level.pits ?? [];
  for (const t of teleporters) {
    const color = t.color ?? "#5ac8ff";
    pad(parts, t.pos, color, TELEPORT_RADIUS, false);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(TELEPORT_RADIUS * 0.95, TELEPORT_RADIUS * 0.85, 3.2, 32, 1, true), beamMaterial(color));
    beam.position.set(t.pos[0], t.pos[1] + 1.77, t.pos[2]);
    parent.add(beam);
  }
  for (const p of pads) pad(parts, p.pos, "#7dffb0", PAD_RADIUS, true);
  for (const pit of pits) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pit.size[0], pit.size[1]), poolMaterial(pit.kind));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(...pit.pos);
    parent.add(mesh);
    const [w, d] = pit.size;
    lip(parts, pit, level.boxes);
    // It lights up what's around it: a lamp every few meters, higher up where they're far apart.
    const lamps = (long: number) => Math.max(Math.min(6, Math.ceil(long / 4)), Math.ceil(long / 8));
    const spread = (i: number, n: number, long: number) => (n > 1 ? (i / (n - 1) - 0.5) * (long - 3) : 0);
    const [nx, nz] = [lamps(w), lamps(d)];
    const high = 0.7 + Math.max(0, Math.max(w / nx, d / nz) - 4.5) * 0.5;
    const lava = pit.kind === "lava";
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        worldLight.add({
          pos: [pit.pos[0] + spread(i, nx, w), pit.pos[1] + high, pit.pos[2] + spread(k, nz, d)],
          color: lava ? "#ff6a1a" : "#8a4aff",
          intensity: lava ? 7 : 2.5,
          distance: lava ? 11 : 7,
        });
      }
    }
  }

  const fires = level.boxes.filter(isFire).map((box) => fireBed(parent, parts, box));

  let clock = 0;
  return {
    update(t: number, dt: number) {
      time.value = t;
      clock += dt;
      if (clock < 1 / 15) return;
      clock = 0;
      for (const tp of teleporters) {
        const a = Math.random() * Math.PI * 2;
        particles.emit({
          at: [tp.pos[0] + Math.cos(a) * TELEPORT_RADIUS * 0.8, tp.pos[1] + 0.2, tp.pos[2] + Math.sin(a) * TELEPORT_RADIUS * 0.8],
          count: 1, color: tp.color ?? "#5ac8ff", color2: "#ffffff", up: 2.2, speed: 0.1, life: 1.2, size: 0.12,
        });
      }
      for (const p of pads) particles.emit({ at: [p.pos[0], p.pos[1] + 0.3, p.pos[2]], count: 1, color: "#7dffb0", up: 3, speed: 0.4, spread: PAD_RADIUS, life: 0.7, size: 0.1 });
      for (const pit of pits) {
        const at: [number, number, number] = [pit.pos[0] + (Math.random() - 0.5) * pit.size[0], pit.pos[1] + 0.1, pit.pos[2] + (Math.random() - 0.5) * pit.size[1]];
        if (pit.kind === "lava") particles.emit({ at, count: 1, color: "#ffb347", color2: "#ff3c0a", up: 1.5, speed: 0.3, life: 1.4, size: 0.14, gravity: -0.3 });
        else particles.emit({ at, count: 1, color: "#9a5aff", color2: "#2a1050", up: 0.8, speed: 0.2, life: 1.8, size: 0.2 });
      }
      for (const { at, wide, crater } of fires) {
        particles.emit({ at, kind: "spark", count: 1, color: "#ffd27a", color2: "#ff5a14", spread: wide * 0.8, speed: 0.5, up: 2.2, gravity: -0.6, wander: 0.35, size: 0.045, life: 1.5 });
        // (The volcano smokes.)
        if (Math.random() < (crater ? 0.3 : 0.12)) particles.emit({ at: [at[0], at[1] + 0.6, at[2]], kind: "smoke", count: 1, color: "#5a5058", color2: "#2e2830", solid: 1, lit: 0.7, alpha: crater ? 0.4 : 0.22, spread: wide * 0.5, speed: 0.2, up: 1.3, gravity: -0.4, wander: 0.5, size: crater ? 1 : 0.6, grow: 2.8, spin: 0.5, life: 2.8 });
      }
    },
  };
}
