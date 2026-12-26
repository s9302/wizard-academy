// Water: pools, and the sheets falling from a fountain's bowls. Their
// movement is all in the shaders, driven by one `time` value.

import * as THREE from "three";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { particles } from "../graphics/Particles.ts";

export const waterTime = { value: 0 };
// x is 1 while the camera is under water (Mere.ts): then the lake's own murk
// hides what's far off, not the haze of the open air.
export const underWater = { value: new THREE.Vector4() };

// The sky's own direction, color and brightness (they change where time passes).
export type Shine = { sunDir: THREE.Vector3; sky: THREE.Color; daylight: { value: number } };

export function waterMaterial(color: string, { sunDir, sky, daylight }: Shine): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), deep: { value: new THREE.Color(color) }, sky: { value: sky }, sunDir: { value: sunDir }, daylight, time: waterTime },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 deep, sky, sunDir;
      uniform float time, daylight;
      varying vec3 vWorld;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vWorld.xz;
        // Ripples: a few sine waves in different directions make the normal.
        // (Far off they'd only flicker, so they fade.)
        float t = time;
        float near = 1.0 / (1.0 + 0.0009 * dot(vWorld - cameraPosition, vWorld - cameraPosition));
        vec2 g = vec2(0.0);
        g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 3.1 + t * 1.6) * 0.06;
        g += vec2(-0.5, 0.9) * cos(dot(p, vec2(-0.5, 0.9)) * 4.7 - t * 2.1) * 0.04;
        g += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 7.3 + t * 2.9) * 0.025;
        g = g * near + vec2(cos(p.x * 0.31 + t * 0.7), cos(p.y * 0.27 - t * 0.6)) * 0.02;
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 col = mix(deep * daylight, sky, 0.08 + 0.55 * fres);
        vec3 h = normalize(normalize(sunDir) + v);
        col += vec3(1.0, 0.95, 0.85) * pow(max(dot(n, h), 0.0), 120.0) * 1.6 * daylight;
        gl_FragColor = vec4(col, 0.82 + 0.15 * fres);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

// Falling water: bright streaks running down a thin sheet.
function fallMaterial(daylight: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: { daylight, time: waterTime, uNoise: { value: noiseTexture() } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float time, daylight;
      uniform sampler2D uNoise;
      varying vec2 vUv; // around, and 1 at the lip to 0 where it lands
      void main() {
        float down = 1.0 - vUv.y;
        // Whole turns round the bowl, so the streaks meet up behind.
        float a = texture2D(uNoise, vec2(vUv.x * 2.0, down * 0.09 - time * 0.16)).g;
        float b = texture2D(uNoise, vec2(vUv.x * 5.0, down * 0.16 - time * 0.27)).a;
        float streak = smoothstep(0.42, 0.75, a * 0.6 + b * 0.4);
        float torn = smoothstep(0.12, 0.7, a + (1.0 - down) * 0.6); // it breaks up as it falls
        float alpha = (0.14 + 0.6 * streak) * torn * smoothstep(0.0, 0.06, vUv.y);
        gl_FragColor = vec4(mix(vec3(0.42, 0.62, 0.8), vec3(0.95, 0.99, 1.0), streak) * daylight, alpha);
        #include <colorspace_fragment>
      }`,
  });
}

// Water arcing out of all four sides of a pillar into the pool it stands in.
// (x, y, z): the pillar's middle, at the water. from: how far out the spouts
// end. high: how far above the water.
export function spouts(parent: THREE.Object3D, x: number, y: number, z: number, from: number, high: number, daylight: { value: number }): (tick: boolean) => void {
  const reach = 0.42 * Math.sqrt(high);
  const [LONG, ROUND] = [9, 6];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let side = 0; side < 4; side++) {
    const [dx, dz] = [Math.sin((side * Math.PI) / 2), Math.cos((side * Math.PI) / 2)];
    for (let i = 0; i <= LONG; i++) {
      const t = i / LONG; // 0: at the spout, 1: in the pool
      const steep = Math.hypot(reach, 2 * high * t);
      const r = 0.045 + 0.05 * t;
      for (let k = 0; k <= ROUND; k++) {
        const a = (k / ROUND) * Math.PI * 2;
        const [across, along] = [Math.cos(a) * r, Math.sin(a) * r];
        const out = from + reach * t + (2 * high * t * along) / steep;
        pos.push(x + dx * out + dz * across, y + high * (1 - t * t) + (reach * along) / steep, z + dz * out - dx * across);
        uv.push(k / ROUND, 1 - t);
        const at = pos.length / 3 - 1;
        if (i < LONG && k < ROUND) idx.push(at, at + 1, at + ROUND + 1, at + 1, at + ROUND + 2, at + ROUND + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, fallMaterial(daylight));
  mesh.renderOrder = 1;
  parent.add(mesh);
  const splash = new THREE.Vector3();
  return (tick) => {
    if (!tick) return;
    const side = Math.floor(Math.random() * 4);
    const out = from + reach;
    splash.set(x + [0, 1, 0, -1][side] * out, y + 0.03, z + [1, 0, -1, 0][side] * out);
    particles.emit({ at: splash, count: 1, color: "#e6f6ff", color2: "#9fd0ee", up: 0.9, speed: 0.4, spread: 0.12, life: 0.4, size: 0.1, gravity: 3 });
  };
}

// The water in the stone fountain (models/furniture.py) standing at (x, y,
// z): its pool, two bowls, and what runs over their edges.
export function fountainWater(parent: THREE.Object3D, x: number, y: number, z: number, shine: Shine): (tick: boolean) => void {
  const still = waterMaterial("#2a6fa0", shine);
  const pool = (r: number, h: number, sides: number): void => {
    const g = new THREE.CircleGeometry(r / Math.cos(Math.PI / sides), sides, Math.PI / sides).rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(g, still);
    mesh.position.set(x, y + h, z);
    parent.add(mesh);
  };
  pool(3.12, 0.5, 8);
  pool(1.47, 1.49, 24);
  pool(0.7, 2.41, 20);
  const falling = fallMaterial(shine.daylight);
  const sheet = (r: number, top: number, bottom: number): void => {
    // Thrown outward a little, then dropping faster and faster.
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 7; i++) {
      const t = 1 - i / 7;
      pts.push(new THREE.Vector2(r + 0.03 + 0.2 * t, top - (top - bottom) * t * t));
    }
    const mesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), falling);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 1;
    parent.add(mesh);
  };
  sheet(1.55, 1.52, 0.5);
  sheet(0.77, 2.42, 1.5);
  const jet = new THREE.Vector3(x, y + 2.75, z);
  const splash = new THREE.Vector3();
  return (tick) => {
    if (!tick) return;
    particles.emit({ at: jet, count: 2, color: "#cfefff", color2: "#7fc4ff", up: 3.1, speed: 0.55, spread: 0.12, life: 0.85, size: 0.12, gravity: 7 });
    const a = Math.random() * Math.PI * 2;
    const [r, h] = Math.random() < 0.7 ? [1.76, 0.52] : [0.98, 1.52];
    particles.emit({ at: splash.set(x + Math.cos(a) * r, y + h, z + Math.sin(a) * r), count: 1, color: "#e6f6ff", color2: "#9fd0ee", up: 0.7, speed: 0.4, spread: 0.1, life: 0.4, size: 0.1, gravity: 3 });
  };
}
