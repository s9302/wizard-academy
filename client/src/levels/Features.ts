// Draws the arena features that do something: ladders, teleporter pads,
// jump pads, and lava or void pits. The rules live elsewhere (climbing and
// bouncing in PlayerController, teleports and pits on the server); this is
// what they look like, with a glow and particles so they read from afar.
// The still parts are merged with the rest of the level (parts.ts).

import * as THREE from "three";
import type { JumpPad, Ladder, Level, Pit, Teleporter } from "../../../shared/src/levels/types.ts";
import { PAD_RADIUS, TELEPORT_RADIUS } from "../../../shared/src/levels/types.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { Pattern } from "../graphics/surface.ts";
import { particles } from "../graphics/Particles.ts";
import { worldLight } from "../graphics/worldLight.ts";
import { quality } from "../quality.ts";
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
function poolMaterial(kind: Pit["kind"]): THREE.ShaderMaterial {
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
               col *= 1.0 + ultra * 1.5 * heat;`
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

export type Features = { update(time: number, dt: number): void };

export function addFeatures(parent: THREE.Object3D, level: Level, parts: LevelParts): Features {
  for (const l of level.ladders ?? []) ladder(parts, l);
  const teleporters: Teleporter[] = level.teleporters ?? [];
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
    // A lip of rough stones around it.
    const lip = pit.kind === "lava" ? "#3a2a26" : "#2a2238";
    let seed = Math.round(pit.pos[0] * 7 + pit.pos[2] * 13 + 9001);
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [x, z, long, along] of [[0, -d / 2, w + 0.4, 0], [0, d / 2, w + 0.4, 0], [-w / 2, 0, d, 1], [w / 2, 0, d, 1]]) {
      const n = Math.max(2, Math.round(long / 0.75));
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n - 0.5) * long;
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(pit.pos[0] + x + (along ? 0 : t), pit.pos[1], pit.pos[2] + z + (along ? t : 0)),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rand() * 0.2, (along ? Math.PI / 2 : 0) + (rand() - 0.5) * 0.3, rand() * 0.2)),
          new THREE.Vector3((long / n) * 0.56, 0.1 + rand() * 0.05, 0.16 + rand() * 0.07),
        );
        parts.still.add(new THREE.IcosahedronGeometry(1, 1), m, { color: lip, pattern: Pattern.Rock });
      }
    }
    // It lights up what's around it.
    const nx = Math.min(6, Math.ceil(w / 4));
    const nz = Math.min(6, Math.ceil(d / 4));
    const lava = pit.kind === "lava";
    for (let i = 0; i < nx; i++) {
      for (let k = 0; k < nz; k++) {
        worldLight.add({
          pos: [pit.pos[0] + ((i + 0.5) / nx - 0.5) * w, pit.pos[1] + 0.7, pit.pos[2] + ((k + 0.5) / nz - 0.5) * d],
          color: lava ? "#ff6a1a" : "#8a4aff",
          intensity: lava ? 7 : 2.5,
          distance: lava ? 11 : 7,
        });
      }
    }
  }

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
    },
  };
}
