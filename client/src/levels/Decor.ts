// Small things that cover the ground: grass on lawns, pebbles and dry tufts on
// sand and rock. Decoration only (no colliders).
//
// Game-dev note: a lawn has tens of thousands of blades, so only the ones
// near you exist. The ground is cut into squares; a square is planted the
// first time you come near it and drawn only while you're close, as
// "instances": many copies of one small shape in a single draw call. The
// wind, and the blades shrinking away at the edge of sight, are worked out
// by the graphics card.

import * as THREE from "three";
import { BoxGrid } from "../graphics/boxGrid.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { family } from "../graphics/surface.ts";
import { withWorldLight } from "../graphics/worldLight.ts";
import { ultra } from "../quality.ts";
import type { Box, Level } from "../../../shared/src/levels/types.ts";

const GRASS = new Set(["#6fae5c", "#4f7d45", "#6f8f4f", "#7c9a5a", "#5f9e4f"]);

// Is the ground at (x, y, z) a lawn? (For footstep sounds.)
export function onGrass(level: Level, x: number, y: number, z: number): boolean {
  const { wood } = level;
  if (wood && x < wood.area[1] && x > wood.area[0] && z > wood.area[2] && z < wood.area[3]) return Math.abs(wood.height(x, z) - y) < 1;
  for (const b of level.boxes) {
    if (b.rot || Math.abs(x - b.pos[0]) > b.size[0] / 2 || Math.abs(z - b.pos[2]) > b.size[2] / 2) continue;
    if (Math.abs(b.pos[1] + b.size[1] / 2 - y) < 0.3) return GRASS.has(b.color);
  }
  return false;
}

// The top of a flat, unrotated box, if it's big enough to decorate.
type Top = { box: Box; x0: number; x1: number; z0: number; z1: number; y: number; lawn: boolean };
function topOf(box: Box, water: number): Top | null {
  if (box.rot || box.gate || box.invisible) return null;
  const [w, h, d] = box.size;
  if (box.pos[1] + h / 2 < water) return null; // (Mere.ts plants the bottom of the water)
  if (w * d < 6 || Math.min(w, d) < 1.2) return null;
  const kind = family(box.color);
  if (kind !== "grass" && kind !== "sand" && (kind !== "rock" || w * d < 24)) return null;
  // (Rocks and mounds are worn round at the edge: see dress.ts.)
  const rim = kind === "rock" ? 0.8 : h >= 0.9 && h < 6 ? 0.35 : 0.1;
  const [x, z] = [w / 2 - rim, d / 2 - rim];
  return { box, x0: box.pos[0] - x, x1: box.pos[0] + x, z0: box.pos[2] - z, z1: box.pos[2] + z, y: box.pos[1] + h / 2, lawn: kind === "grass" };
}

// A tuft: a few curved blades leaning out from one spot, 1 unit tall. `aBend`
// is how far up its blade each corner is (0..1).
function tuftShape(blades: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const bend: number[] = [];
  const index: number[] = [];
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + rand();
    const out = 0.1 + rand() * 0.28; // how far it leans
    const tall = 0.62 + rand() * 0.38;
    const wide = 0.055 + rand() * 0.03;
    const [cx, cz] = [Math.cos(a) * 0.1 * rand() * 2, Math.sin(a) * 0.1 * rand() * 2];
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const first = pos.length / 3;
    for (const [t, w] of [[0, 1], [0.5, 0.75], [1, 0]]) {
      const lean = out * t * t;
      for (const s of w ? [-1, 1] : [0]) {
        pos.push(cx + dx * lean - dz * s * w * wide, t * tall, cz + dz * lean + dx * s * w * wide);
        bend.push(t);
      }
    }
    index.push(first, first + 1, first + 3, first, first + 3, first + 2, first + 2, first + 3, first + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aBend", new THREE.Float32BufferAttribute(bend, 1));
  // Lit like the lawn they stand on.
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return g;
}

function pebbleShape(): THREE.BufferGeometry {
  const ball = new THREE.IcosahedronGeometry(1, ultra() ? 1 : 0).getAttribute("position");
  // (The half that's in the ground isn't drawn.)
  const kept: number[] = [];
  for (let i = 0; i < ball.count; i += 3) {
    if (Math.max(ball.getY(i), ball.getY(i + 1), ball.getY(i + 2)) > 0.05) for (let k = i * 3; k < i * 3 + 9; k++) kept.push(ball.array[k]);
  }
  const g = new THREE.BufferGeometry();
  const p = new THREE.Float32BufferAttribute(kept, 3);
  g.setAttribute("position", p);
  for (let i = 0; i < p.count; i++) {
    // Uneven, but the same for corners in the same place.
    const k = 0.85 + 0.3 * Math.abs(Math.sin(p.getX(i) * 9.1 + p.getY(i) * 5.3 + p.getZ(i) * 7.7));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.6, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

export type Decor = { update(time: number, camera: THREE.Camera, feet: THREE.Vector3): void };

export function addDecor(parent: THREE.Object3D, level: Level): Decor {
  const tops = level.boxes.map((b) => topOf(b, level.mere?.built ? level.mere.y : -Infinity)).filter((t) => t !== null);
  const grid = new BoxGrid(level.boxes.filter((b) => !b.gate && !b.solid));
  const range = ultra() ? 28 : 19; // how far off grass is drawn
  const SQUARE = tops.some((t) => t.lawn) ? 9 : 18; // meters (where little grows, a few big ones do)
  const perMeter = ultra() ? 9 : 5; // tufts per square meter
  // Nothing grows on lava or a void.
  const pools = (level.pits ?? []).map((p) => ({ x: p.pos[0], y: p.pos[1], z: p.pos[2], w: p.size[0] / 2 + 0.12, d: p.size[1] / 2 + 0.12 }));
  const inPool = (x: number, y: number, z: number) => pools.some((p) => Math.abs(x - p.x) < p.w && Math.abs(z - p.z) < p.d && Math.abs(y - p.y) < 0.8);
  // Dry grass stands in patches.
  const patch = (x: number, z: number) => Math.sin(x * 0.37 + 1.7 * Math.sin(z * 0.23)) + Math.sin(z * 0.41 + 1.3 * Math.sin(x * 0.19 + 2));
  const uniforms = { time: { value: 0 }, uRange: { value: range }, uFeet: { value: new THREE.Vector3() }, uNoise: { value: noiseTexture() } };

  const grassMaterial = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  grassMaterial.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec4 aAt; // where it stands, and its turn
        attribute vec4 aLook; // its color, and height
        attribute float aBend;
        uniform float time;
        uniform float uRange;
        uniform vec3 uFeet;
        uniform sampler2D uNoise;
        varying vec3 vTint;`,
      )
      .replace(
        "#include <begin_vertex>",
        `float turn = aAt.w;
        float far = distance(aAt.xz, cameraPosition.xz);
        float tall = aLook.w * (1.0 - smoothstep(uRange * 0.65, uRange, far));
        vec3 transformed = vec3(cos(turn) * position.x + sin(turn) * position.z, position.y, cos(turn) * position.z - sin(turn) * position.x) * vec3(aLook.w, tall, aLook.w);
        // Gusts roll across the lawn.
        float gust = texture2D(uNoise, aAt.xz * 0.004 + vec2(time * 0.011, time * 0.004)).r;
        vec2 push = vec2(0.8, 0.45) * (gust * 0.5 - 0.1 + 0.05 * sin(time * 3.1 + aAt.x * 2.0 + aAt.z));
        // And blades lean away from your feet.
        vec2 away = aAt.xz - uFeet.xz;
        float near = 1.0 - smoothstep(0.2, 0.9, length(away) + abs(aAt.y - uFeet.y));
        push += normalize(away + 1e-4) * near * 0.9;
        transformed.xz += push * aBend * aBend * tall;
        transformed.y -= near * aBend * tall * 0.45;
        transformed += aAt.xyz;
        // The same patches as the ground's own pattern (surface.ts), dark at
        // the root and bright at the tip.
        float meadow = texture2D(uNoise, aAt.xz * 0.35 / 32.0).g;
        vTint = aLook.rgb * mix(vec3(0.84, 0.72, 0.56), vec3(1.26, 0.9, 0.8), meadow) * mix(0.62, ${ultra() ? 1.08 : 1.32}, aBend);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTint;")
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vTint;")
      // Both sides of a blade face the sky.
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;\nfloat faceDirection = 1.0;");
  };
  grassMaterial.customProgramCacheKey = () => "grass2";
  const pebbleMaterial = new THREE.MeshLambertMaterial();
  pebbleMaterial.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 aAt;\nattribute vec4 aLook;\nvarying vec3 vTint;")
      .replace("#include <begin_vertex>", "vec3 transformed = vec3(cos(aAt.w) * position.x + sin(aAt.w) * position.z, position.y, cos(aAt.w) * position.z - sin(aAt.w) * position.x) * aLook.w + aAt.xyz;\nvTint = aLook.rgb;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTint;").replace("#include <color_fragment>", "diffuseColor.rgb *= vTint;");
  };
  pebbleMaterial.customProgramCacheKey = () => "pebbles2";

  const shapes = { grass: tuftShape(ultra() ? 6 : 5), sand: pebbleShape() };
  const c = new THREE.Color();
  const straw = new THREE.Color("#b89a55");
  const dust = new THREE.Color("#8e8170");

  // Plant one square.
  const plant = (i: number, k: number): THREE.Mesh[] => {
    const [x0, z0] = [i * SQUARE, k * SQUARE];
    let seed = ((i + 700) * 7919 + (k + 700) * 104729) % 2147483646 || 1;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const made: THREE.Mesh[] = [];
    for (const kind of ["grass", "sand"] as const) {
      const at: number[] = [];
      const look: number[] = [];
      let low = Infinity;
      let high = -Infinity;
      for (const t of tops) {
        if (t.lawn && kind === "sand") continue;
        const ax = Math.max(t.x0, x0);
        const bx = Math.min(t.x1, x0 + SQUARE);
        const az = Math.max(t.z0, z0);
        const bz = Math.min(t.z1, z0 + SQUARE);
        if (ax >= bx || az >= bz) continue;
        const n = Math.round((bx - ax) * (bz - az) * (kind === "sand" ? 0.36 : t.lawn ? perMeter : perMeter * 0.5));
        for (let q = 0; q < n; q++) {
          const x = ax + rand() * (bx - ax);
          const z = az + rand() * (bz - az);
          if (kind === "grass" && !t.lawn && patch(x, z) < 0.75 + rand() * 0.9) continue;
          if (grid.covered(t.box, x, t.y + 0.06, z, 0.05) || grid.covered(t.box, x, t.y + 0.5, z, 0.05) || inPool(x, t.y, z)) continue;
          if (kind === "sand") {
            c.set(t.box.color).lerp(dust, 0.3).multiplyScalar((0.62 + rand() * 0.5) * (ultra() ? 0.75 : 1));
            look.push(c.r, c.g, c.b, 0.03 + rand() ** 2 * 0.12 + rand() ** 12 * 0.16);
          } else if (t.lawn) {
            c.set(t.box.color).offsetHSL(rand() * 0.03 - 0.015, rand() * 0.08 - 0.02, rand() * 0.05 - 0.02);
            look.push(c.r, c.g, c.b, 0.2 + rand() * rand() * 0.28);
          } else {
            c.set(t.box.color).lerp(straw, 0.75).offsetHSL(rand() * 0.02 - 0.01, 0, rand() * 0.08 - 0.04);
            look.push(c.r, c.g, c.b, 0.16 + rand() * rand() * 0.3);
          }
          at.push(x, kind === "sand" ? t.y : t.y - 0.02, z, rand() * Math.PI * 2);
          low = Math.min(low, t.y);
          high = Math.max(high, t.y);
        }
      }
      if (!at.length) continue;
      const g = new THREE.InstancedBufferGeometry();
      g.index = shapes[kind].index;
      for (const [name, a] of Object.entries(shapes[kind].attributes)) g.setAttribute(name, a);
      g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
      g.setAttribute("aLook", new THREE.InstancedBufferAttribute(new Float32Array(look), 4));
      g.instanceCount = at.length / 4;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + SQUARE / 2, (low + high) / 2, z0 + SQUARE / 2), Math.hypot(SQUARE * 0.72, (high - low) / 2 + 0.6));
      const mesh = new THREE.Mesh(g, kind === "grass" ? grassMaterial : pebbleMaterial);
      mesh.name = `ground:${kind}`;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      made.push(mesh);
    }
    return made;
  };

  const planted = new Map<number, THREE.Mesh[]>();
  const showing = new Set<THREE.Mesh[]>();
  return {
    update(time, camera, feet) {
      if (!tops.length) return;
      uniforms.time.value = time;
      uniforms.uFeet.value.copy(feet);
      const { x, z } = camera.position;
      const reach = Math.ceil(range / SQUARE);
      const ci = Math.floor(x / SQUARE);
      const ck = Math.floor(z / SQUARE);
      let budget = 2; // new squares per frame, so walking stays smooth
      for (const s of showing) for (const m of s) m.visible = false;
      showing.clear();
      for (let i = ci - reach; i <= ci + reach; i++) {
        for (let k = ck - reach; k <= ck + reach; k++) {
          const dx = Math.max(i * SQUARE - x, 0, x - (i + 1) * SQUARE);
          const dz = Math.max(k * SQUARE - z, 0, z - (k + 1) * SQUARE);
          if (dx * dx + dz * dz > range * range) continue;
          const key = (i + 512) * 1024 + (k + 512);
          let meshes = planted.get(key);
          if (!meshes) {
            if (budget-- <= 0) continue;
            planted.set(key, (meshes = plant(i, k)));
          }
          for (const m of meshes) m.visible = true;
          if (meshes.length) showing.add(meshes);
        }
      }
    },
  };
}
