// Fire: every torch, candle and hearth in a level, drawn together in one
// call. Each flame is a flat card that turns to face you; a small shader
// shapes it into licking tongues of fire with drifting noise.

import * as THREE from "three";
import { ultra } from "../quality.ts";
import { noiseTexture } from "./noiseTexture.ts";

// bob: it hangs in the air, and drifts up and down (1: a hand's breadth).
export type FlameLook = { width: number; height: number; color?: THREE.ColorRepresentation; calm?: number; bob?: number };

// How far something that hangs in the air has drifted. (Used for the candles
// under the flames too: levels/greatHall.ts.)
export const BOB = /* glsl */ `
float bob(float phase, float time) {
  return 0.09 * sin(time * (0.45 + 0.4 * fract(phase * 7.0)) + phase * 6.2832);
}
`;

const VERTEX = /* glsl */ `
attribute vec4 aAt; // foot of the flame, and a random phase
uniform float time;
uniform float swell;
attribute vec4 aShape; // width, height, calmness (candles barely move), how much it bobs
attribute vec3 aColor;
varying vec2 vUv;
varying vec3 vColor;
varying vec2 vWild;
#include <fog_pars_vertex>
${BOB}
void main() {
  vUv = uv;
  vColor = aColor;
  vWild = vec2(aAt.w, aShape.z);
  // Turn around the upright axis to face the camera.
  vec3 to = cameraPosition - aAt.xyz;
  vec3 side = normalize(vec3(to.z, 0.0, -to.x) + vec3(1e-5, 0.0, 0.0));
  vec3 w = aAt.xyz + side * (uv.x - 0.5) * aShape.x + vec3(0.0, uv.y * aShape.y * swell + aShape.w * bob(aAt.w, time), 0.0);
  vec4 mvPosition = viewMatrix * vec4(w, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
uniform float time;
uniform float boost;
uniform float core;
uniform float black;
uniform sampler2D uNoise;
varying vec2 vUv;
varying vec3 vColor;
varying vec2 vWild;
#include <fog_pars_fragment>
void main() {
  float y = vUv.y;
  float wild = 1.0 - vWild.y;
  float t = time + vWild.x * 37.0;
  // Noise drifting upward pushes the flame sideways, more toward its tip.
  float n1 = texture2D(uNoise, vec2(vUv.x * 0.02 + vWild.x, y * 0.035 - t * 0.045)).r - 0.5;
  float n2 = texture2D(uNoise, vec2(vUv.x * 0.05 - vWild.x, y * 0.08 - t * 0.11)).r - 0.5;
  float x = (vUv.x - 0.5) * 2.0 + (n1 * 1.5 + n2 * 0.9) * y * (0.25 + 0.75 * wild);
  // A teardrop: round at the foot, drawn to a point.
  float reach = 0.92 + 0.16 * sin(t * 5.1) * wild;
  float h = y / reach;
  float width = 0.62 * smoothstep(-0.12, 0.2, h) * pow(max(1.0 - h, 0.0), 0.8);
  float edge = abs(x) / max(width, 1e-3);
  float body = 1.0 - smoothstep(0.55, 1.0, edge);
  // Tongues: noise eats into the upper half.
  float lick = texture2D(uNoise, vec2(vUv.x * 0.05 + vWild.x * 2.0, y * 0.05 - t * 0.09)).g;
  body *= mix(1.0, smoothstep(0.25, 0.6, lick + (1.0 - h) * 0.6), smoothstep(0.3, 0.9, h) * wild);
  float heat = body * (1.15 - h * 0.85);
  vec3 col = mix(vColor * vec3(1.0, 0.42, 0.2), vColor, smoothstep(0.1, 0.55, heat));
  col = mix(col, vec3(1.0, 0.93, 0.72), smoothstep(0.55, 1.0, heat) * core);
  // The blue root of the flame, where it meets the wick.
  col = mix(col, vec3(0.25, 0.4, 1.0) * 0.6, (1.0 - smoothstep(0.0, 0.14, h)) * 0.5);
  // Black fire: only its edges glow.
  col = mix(col, mix(vColor * 1.6, vColor * 0.06, smoothstep(0.12, 0.6, heat)), black);
  float a = body * smoothstep(0.0, 0.08, y);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col * boost * a, a * mix(0.55, 0.93, black));
  #ifdef USE_FOG
  float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  gl_FragColor *= 1.0 - fogFactor;
  #endif
  #include <colorspace_fragment>
}`;

export class Flames {
  private at: number[] = [];
  private shape: number[] = [];
  private color: number[] = [];
  private time = { value: 0 };
  private swell = { value: 1 };
  private mesh: THREE.Mesh | null = null;
  private core: number;
  private black: boolean;

  // core: how white they are at heart. Less than 1 for flames that burn close
  // together: they add up, and would turn plain white.
  // black: it hides what's behind it, and only its edges glow.
  constructor(core = 1, black = false) {
    this.core = core;
    this.black = black;
  }
  private c = new THREE.Color();

  // foot: the bottom middle of the flame. Returns its phase (0..1), which is
  // what makes it burn and bob out of step with the others.
  add(foot: THREE.Vector3 | readonly [number, number, number], look: FlameLook): number {
    const [x, y, z] = foot instanceof THREE.Vector3 ? foot.toArray() : foot;
    const phase = Math.abs(Math.sin(x * 12.99 + y * 7.3 + z * 78.23) * 43758.5) % 1;
    this.at.push(x, y, z, phase);
    this.shape.push(look.width, look.height, look.calm ?? 0, look.bob ?? 0);
    this.c.set(look.color ?? "#ffa53a");
    this.color.push(this.c.r, this.c.g, this.c.b);
    return phase;
  }

  // The real fires among them, not the candles (audio/Fires.ts). Several
  // flames of one fire are one.
  fires(): { at: [number, number, number]; big: number }[] {
    const out: { at: [number, number, number]; big: number }[] = [];
    for (let i = 0; i * 4 < this.at.length; i++) {
      const [x, y, z] = this.at.slice(i * 4, i * 4 + 3);
      const [wide] = this.shape.slice(i * 4);
      if (wide < 0.4) continue;
      const same = out.find(({ at: [a, b, c] }) => Math.hypot(a - x, b - y, c - z) < 1.5);
      if (same) same.big = Math.max(same.big, wide);
      else out.push({ at: [x, y, z], big: wide });
    }
    return out;
  }

  build(parent: THREE.Object3D): void {
    if (!this.at.length) return;
    const g = new THREE.InstancedBufferGeometry();
    const card = new THREE.PlaneGeometry(1, 1);
    g.index = card.index;
    g.setAttribute("position", card.getAttribute("position"));
    g.setAttribute("uv", card.getAttribute("uv"));
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(this.at), 4));
    g.setAttribute("aShape", new THREE.InstancedBufferAttribute(new Float32Array(this.shape), 4));
    g.setAttribute("aColor", new THREE.InstancedBufferAttribute(new Float32Array(this.color), 3));
    g.instanceCount = this.at.length / 4;
    const material = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: this.time, swell: this.swell, boost: { value: (ultra() ? 2.6 : 1.25) * (0.5 + 0.5 * this.core) }, core: { value: this.core }, black: { value: this.black ? 1 : 0 }, uNoise: { value: noiseTexture() } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      fog: true,
      toneMapped: false,
      // Colors are already multiplied by their opacity: mostly adds light,
      // but still covers a bright background a little.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.name = "flames";
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    parent.add(mesh);
    this.mesh = mesh;
  }

  // swell: how high they all burn (1: as high as they were made; 0: out).
  update(time: number, swell = 1): void {
    this.time.value = time;
    this.swell.value = swell;
    if (this.mesh) this.mesh.visible = swell > 0.01;
  }
}
