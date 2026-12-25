// The Great Hall's magic: candles hanging in the air over the tables, and a
// ceiling bewitched to look like the night sky.
//
// Game-dev notes:
// - All the candles are one mesh, drawn many times over ("instanced"): each
//   copy only brings its own place and size. They bob in the shader, and so
//   do their flames (Flames.ts), by the same sum, so wick and flame stay
//   together.
// - The sky isn't a picture on the ceiling: what each pixel shows depends on
//   the direction you look, not on where on the roof it is. Walk along the
//   hall and the stars come with you, the way real ones do, and your eye
//   takes the roof for open air.

import * as THREE from "three";
import type { Prop } from "../../../shared/src/levels/types.ts";
import { BOB, type Flames } from "../graphics/Flames.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { quality } from "../quality.ts";
import { waterTime } from "./water.ts";

let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// pos: the middle of the cloud of candles, at its lowest; size: how long (x)
// and wide (z) it is; scale: how high it reaches.
export function floatingCandles(parent: THREE.Object3D, flames: Flames, p: Prop): void {
  seed = 90210;
  const [x, y, z] = p.pos;
  const [long, wide] = p.size ?? [30, 16];
  const high = p.scale ?? 5;
  const n = Math.round(long * wide * (quality() === "low" ? 0.16 : 0.4));
  const at = new Float32Array(n * 4);
  const shape = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    // Scattered evenly (each next one lands in the biggest gap), more of them
    // over the tables than over the aisle.
    const u = (0.5 + i * 0.7548776662) % 1;
    const v = (0.5 + i * 0.5698402909) % 1;
    const side = v < 0.5 ? -1 : 1;
    const across = 0.08 + 0.92 * Math.abs(v - 0.5) * 2;
    const tall = 0.22 + rand() * 0.3;
    const thick = 0.026 + rand() * 0.012;
    const px = x + (u - 0.5) * long + (rand() - 0.5) * 0.7;
    const pz = z + side * across * (wide / 2) + (rand() - 0.5) * 0.5;
    const py = y + rand() ** 1.5 * high + Math.abs(px - x) * 0.01;
    // (Flames.ts works each flame's phase out the same way.)
    const phase = flames.add([px, py + tall + 0.012, pz], { width: 0.12, height: 0.24, color: "#ffb04a", calm: 0.8, bob: 1 });
    at.set([px, py, pz, phase], i * 4);
    shape.set([thick, tall], i * 2);
  }
  const stick = new THREE.CylinderGeometry(1, 1.05, 1, 7, 1).translate(0, 0.5, 0);
  const g = new THREE.InstancedBufferGeometry();
  g.index = stick.index;
  g.setAttribute("position", stick.getAttribute("position"));
  g.setAttribute("normal", stick.getAttribute("normal"));
  g.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4));
  g.setAttribute("aShape", new THREE.InstancedBufferAttribute(shape, 2));
  g.instanceCount = n;
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      fog: true,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: waterTime },
      vertexShader: /* glsl */ `
        uniform float time;
        attribute vec4 aAt;
        attribute vec2 aShape;
        varying float vUp, vSide;
        #include <fog_pars_vertex>
        ${BOB}
        void main() {
          vUp = position.y;
          vec3 w = aAt.xyz + position * vec3(aShape.x, aShape.y, aShape.x);
          w.y += bob(aAt.w, time);
          vSide = 0.75 + 0.25 * abs(dot(normal, normalize(cameraPosition - w)));
          vec4 mvPosition = viewMatrix * vec4(w, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */ `
        varying float vUp, vSide;
        #include <fog_pars_fragment>
        void main() {
          // Wax lets the flame's light through near the top.
          vec3 col = mix(vec3(0.34, 0.24, 0.17), vec3(1.0, 0.74, 0.42), pow(vUp, 2.2)) * vSide;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    }),
  );
  mesh.name = "floating candles";
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  parent.add(mesh);
}

// The bewitched ceiling: two slopes just under the roof's boards. pos: the
// middle of the ridge; size: how long it is (x), and how far each side comes
// out; scale: how far it drops for every meter out.
export function starryCeiling(parent: THREE.Object3D, p: Prop): void {
  const [x, y, z] = p.pos;
  const [long, half] = p.size ?? [48, 11.4];
  const slope = p.scale ?? 1.45;
  const g = new THREE.BufferGeometry();
  const [a, b] = [x - long / 2, x + long / 2];
  const foot = y - half * slope;
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, foot, z - half, b, foot, z - half, a, y, z, b, y, z, a, foot, z + half, b, foot, z + half], 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4]);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { time: waterTime, uNoise: { value: noiseTexture() }, foot: { value: foot }, top: { value: y } },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vWorld = position;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float time, foot, top;
        uniform sampler2D uNoise;
        varying vec3 vWorld;
        float hash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        // Stars: one in some of the cells of a grid laid over the sky.
        vec3 starField(vec2 p, float cells, float share) {
          vec2 q = p * cells;
          vec2 id = floor(q);
          float h = hash(id);
          if (h > share) return vec3(0.0);
          vec2 at = vec2(hash(id + 7.1), hash(id + 3.7)) * 0.6 + 0.2;
          float d = length(fract(q) - at);
          float size = 0.02 + 0.05 * pow(hash(id + 1.3), 6.0);
          float px = max(length(fwidth(q)) * 0.7, 1e-4);
          float s = (1.0 - smoothstep(size, size + px, d)) * min(1.0, size * 2.2 / px);
          s += 0.14 * exp(-d * d / (size * size * 9.0));
          float twinkle = 0.72 + 0.28 * sin(time * (1.0 + 2.4 * hash(id + 5.0)) + h * 900.0);
          vec3 tint = mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.86, 0.68), hash(id + 9.0));
          return tint * s * twinkle;
        }
        void main() {
          vec3 d = normalize(vWorld - cameraPosition);
          float up = max(d.y, 0.02);
          // Lay the sky out flat, far overhead.
          vec2 p = d.xz / (up + 0.28);
          vec3 col = mix(vec3(0.16, 0.1, 0.3), vec3(0.012, 0.022, 0.1), smoothstep(0.05, 0.85, up));
          // A river of faint stars, and thin clouds that drift.
          vec2 r = mat2(0.82, 0.57, -0.57, 0.82) * p;
          float band = exp(-pow((r.y - 0.12 + 0.12 * sin(r.x * 2.0)) * 2.6, 2.0));
          float dust = texture2D(uNoise, r * vec2(0.16, 0.3)).g;
          col += band * (0.35 + 0.65 * smoothstep(0.3, 0.75, dust)) * vec3(0.13, 0.12, 0.24);
          float cloud = texture2D(uNoise, p * 0.11 + vec2(time * 0.0016, time * 0.0006)).g * 0.65 + texture2D(uNoise, p * 0.27 - vec2(time * 0.0021, 0.0)).g * 0.35;
          float veil = smoothstep(0.47, 0.74, cloud);
          vec3 stars = starField(r, 9.0, 0.5) * 1.5 + starField(r + 3.1, 21.0, 0.55) * 0.9 + starField(r + 7.7, 44.0, 0.5 * band + 0.12) * 0.55;
          col += stars * (1.0 - 0.85 * veil);
          col = mix(col, vec3(0.2, 0.15, 0.33), veil * 0.5);
          // The moon, a few days short of full.
          vec3 m = normalize(vec3(-0.62, 0.7, 0.18));
          float near = dot(d, m);
          float disc = smoothstep(0.99885, 0.99905, near);
          float dark = smoothstep(0.9982, 0.9994, dot(d, normalize(m + vec3(0.028, 0.012, -0.03))));
          float seas = texture2D(uNoise, d.xz * 1.1).r;
          col += disc * (1.0 - 0.8 * dark) * vec3(1.0, 0.95, 0.82) * (0.75 + 0.35 * seas);
          col += vec3(0.55, 0.55, 0.8) * (0.55 * pow(max(near, 0.0), 220.0) + 0.12 * pow(max(near, 0.0), 24.0)) * (1.0 - 0.3 * veil);
          // Now and then, a falling star.
          float turn = floor(time / 9.0);
          float t = fract(time / 9.0) * 9.0;
          vec2 from = vec2(hash(vec2(turn, 1.0)), hash(vec2(turn, 2.0))) * 1.6 - 0.8;
          vec2 go = normalize(vec2(hash(vec2(turn, 3.0)) - 0.5, hash(vec2(turn, 4.0)) - 0.5));
          vec2 q = p - from - go * t * 1.5;
          float along = -dot(q, go);
          float off = abs(dot(q, vec2(-go.y, go.x)));
          col += step(t, 0.8) * step(0.0, along) * exp(-along * 7.0) * exp(-off * off * 60000.0) * vec3(1.2, 1.2, 1.4);
          // Low down it melts into candlelit haze, where the walls begin.
          float low = 1.0 - smoothstep(0.0, 0.3, (vWorld.y - foot) / (top - foot));
          col = mix(col, vec3(0.2, 0.125, 0.14), low * 0.75);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.name = "night ceiling";
  mesh.matrixAutoUpdate = false;
  parent.add(mesh);
}
