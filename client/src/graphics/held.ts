// Things people hold: weapons, and in your own view the hands and sleeves
// holding them. They're models (models/weapons.py), merged into one mesh for
// everything that moves together.
//
// They're seen from close by, so they get a material of their own: fine
// leather, wood grain and brushed steel, and metal mirrors a simple sky
// (worked out from the level's own light, no picture of the surroundings).

import * as THREE from "three";
import { quality, ultra } from "../quality.ts";
import { magicTime } from "./magic.ts";
import { type Model, model } from "./models.ts";
import { noiseTexture } from "./noiseTexture.ts";
import { Pattern } from "./surface.ts";
import { withWorldLight } from "./worldLight.ts";

export type HeldPart = { model: string; at?: THREE.Matrix4 };
export const GLOWS = 32; // added to the pattern of a part that shines

const shapes = new Map<string, THREE.BufferGeometry>();

// The parts as one shape. colors: what the models' roles stand for ("skin",
// "cloth"). simple: the versions with fewer triangles.
export function heldShape(parts: HeldPart[], colors: Record<string, string>, simple = false): THREE.BufferGeometry {
  const key = JSON.stringify([parts.map((p) => [p.model, p.at?.elements.map((v) => Math.round(v * 1e4))]), colors, simple]);
  const known = shapes.get(key);
  if (known) return known;
  const from = parts.map((p) => {
    const m = model(p.model);
    return { m: (simple && m.far) || m, at: p.at ?? new THREE.Matrix4() };
  });
  const corners = from.reduce((n, f) => n + f.m.n, 0);
  const pos = new Float32Array(corners * 3);
  const nor = new Float32Array(corners * 3);
  const col = new Float32Array(corners * 3);
  const more = new Float32Array(corners * 4); // u, v (meters), what it's made of, openness
  const idx: number[] = [];
  let first = 0;
  for (const { m, at } of from) {
    put(m, at, colors, first, pos, nor, col, more);
    const flip = at.determinant() < 0;
    for (let i = 0; i < m.idx.length; i += 3) idx.push(first + m.idx[i], first + m.idx[i + (flip ? 2 : 1)], first + m.idx[i + (flip ? 1 : 2)]);
    first += m.n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aHeld", new THREE.BufferAttribute(more, 4));
  g.setIndex(idx);
  g.userData.shared = true; // (screen.ts: every room uses it)
  shapes.set(key, g);
  return g;
}

function put(m: Model, at: THREE.Matrix4, colors: Record<string, string>, first: number, pos: Float32Array, nor: Float32Array, col: Float32Array, more: Float32Array): void {
  const paints = m.parts.map((p) => ({ c: new THREE.Color(colors[p.color] ?? p.color), kind: p.pattern + (p.glow ? GLOWS : 0) }));
  const turn = new THREE.Matrix3().getNormalMatrix(at);
  const v = new THREE.Vector3();
  for (let i = 0; i < m.n; i++) {
    const k = first + i;
    v.fromArray(m.pos, i * 3).applyMatrix4(at).toArray(pos, k * 3);
    v.set(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]).applyMatrix3(turn).normalize().toArray(nor, k * 3);
    const { c, kind } = paints[m.sur[i * 3 + 2]];
    const tone = m.sur[i * 3 + 1] / 127.5;
    col.set([c.r * tone, c.g * tone, c.b * tone], k * 3);
    more.set([m.uv[i * 2], m.uv[i * 2 + 1], kind, m.sur[i * 3] / 255], k * 4);
  }
}

const VERTEX_TOP = /* glsl */ `
attribute vec4 aHeld;
varying vec4 vHeld;`;

// Your own hands are never inside a wall: they're drawn as if they were right
// in front of your eyes, nearer than anything else, but still in the right
// order among themselves.
export const IN_FRONT = /* glsl */ `gl_Position.z = gl_Position.z * 0.01 - gl_Position.w * 0.99;`;

const FRAGMENT_TOP = /* glsl */ `
varying vec4 vHeld;
#define OPENNESS vHeld.w
uniform sampler2D uNoise;
float heldMetal = 0.0;
float heldGlow = 0.0;`;

// (Ultra's light is stronger: pale skin would come out white.)
const paint = (fine: boolean) => /* glsl */ `
{
  ${ultra() ? "diffuseColor.rgb *= 0.8;" : ""}
  int kind = int(vHeld.z + 0.5);
  if (kind >= ${GLOWS}) { kind -= ${GLOWS}; heldGlow = 1.0; }
  heldMetal = kind == ${Pattern.Metal} ? 1.0 : 0.0;
  ${fine ? `vec2 uv = vHeld.xy; ${PATTERNS}` : ""}
  diffuseColor.rgb *= heldGlow > 0.5 ? 1.0 : 0.42 + 0.58 * vHeld.w;
}`;

// What `kind` looks like at uv (in meters). (Not on Low: every look at the
// noise picture costs a little.)
export const PATTERNS = /* glsl */ `
  float wide = length(fwidth(uv));
  float near = 1.0 - smoothstep(0.0006, 0.004, wide); // (fine detail, seen from close by)
  vec4 soft = texture2D(uNoise, uv * 0.55);
  float shade = 1.0;
  if (kind == ${Pattern.Metal}) {
    float scratch = texture2D(uNoise, uv * vec2(9.0, 0.8)).a;
    shade = 0.86 + 0.22 * soft.g + 0.12 * (scratch - 0.5) * near;
  } else if (kind == ${Pattern.Cloth}) {
    float weave = 0.5 + 0.25 * (sin(uv.x * 3400.0) + sin(uv.y * 3400.0));
    shade = (0.84 + 0.3 * soft.g) * mix(1.0, 0.82 + 0.36 * weave, near);
  } else if (kind == ${Pattern.Grain}) {
    vec4 wood = texture2D(uNoise, vec2(uv.x * 0.7, uv.y * 9.0) + 0.3);
    shade = (0.62 + 0.62 * wood.g) * (0.92 + 0.16 * wood.a);
  } else if (kind == ${Pattern.Bark}) {
    float furrow = texture2D(uNoise, vec2(uv.x * 0.9, uv.y * 7.0)).g;
    shade = mix(0.55, 1.18, smoothstep(0.36, 0.64, furrow)) * (0.85 + 0.3 * soft.g);
  } else {
    shade = 0.93 + 0.14 * soft.g;
  }
  diffuseColor.rgb *= shade;`;

// What metal mirrors: a sky bright toward the horizon, the ground, the sun,
// and the lamplight around. Everything else only shines a little at its edge.
export const MIRROR = /* glsl */ `
{
  vec3 see = normalize(vViewPosition);
  vec3 back = reflect(-see, normal);
  float up = inverseTransformDirection(back, viewMatrix).y;
  vec3 above = vec3(0.4), below = vec3(0.16);
  #if NUM_HEMI_LIGHTS > 0
  above = hemisphereLights[0].skyColor * 0.42;
  below = hemisphereLights[0].groundColor * 0.2;
  #endif
  vec3 air = mix(below, above, smoothstep(-0.3, 0.12, up)) * (1.0 + 0.9 * exp(-pow((up - 0.2) * 5.0, 2.0)) - 0.35 * smoothstep(0.35, 1.0, up));
  air = mix(vec3(dot(air, vec3(0.3, 0.59, 0.11))) * 0.6, air, worldSpot.sky) * (0.15 + 0.85 * worldSpot.sky);
  air += worldSpot.light * (0.22 + 0.5 * smoothstep(-0.5, 0.6, up));
  #if NUM_DIR_LIGHTS > 0
  float glint = max(dot(back, directionalLights[0].direction), 0.0);
  air += directionalLights[0].color * worldSpot.sun * (pow(glint, 160.0) * 2.4 + pow(glint, 18.0) * 0.16);
  #endif
  float edge = pow(1.0 - max(dot(see, normal), 0.0), 4.0);
  outgoingLight = mix(outgoingLight + air * (0.03 + 0.22 * edge) * OPENNESS, outgoingLight * 0.3 + diffuseColor.rgb * air * (0.4 + 0.6 * OPENNESS) * 1.15 + air * edge * 0.25, heldMetal);
  // Pale skin and cloth keep their shading in the sun instead of going white.
  // (Along the edge of a very thin triangle the card can hand us a color
  // darker than black, and this would turn it into a blinding dot.)
  outgoingLight = max(outgoingLight, 0.0);
  float most = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
  float over = max(most - 0.45, 0.0);
  outgoingLight *= (min(most, 0.45) + over / (1.0 + 1.1 * over)) / max(most, 0.001);
  outgoingLight = mix(outgoingLight, clamp(diffuseColor.rgb, 0.0, 4.0) * (0.75 + 0.75 * pow(max(dot(see, normal), 0.0), 1.5)), heldGlow);
}
#include <opaque_fragment>`;

// own: in your own view (see IN_FRONT).
export function heldMaterial(own = false): THREE.MeshLambertMaterial {
  const fine = quality() !== "low";
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    shader.uniforms.uNoise = { value: noiseTexture() };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>${VERTEX_TOP}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\nvHeld = aHeld;${own ? IN_FRONT : ""}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${FRAGMENT_TOP}`)
      .replace("#include <color_fragment>", `#include <color_fragment>${paint(fine)}`)
      .replace("#include <opaque_fragment>", MIRROR);
  };
  m.customProgramCacheKey = () => `held ${own} ${quality()}`;
  return m;
}

// ---- Magic in the open hand ----

// A small ball of it, its light stirring inside, and a glow around it.
export function magicOrb(color: string, size: number, own = false): THREE.Group {
  const uniforms = { uColor: { value: new THREE.Color(color) }, uNoise: { value: noiseTexture() }, time: magicTime, uSize: { value: size } };
  const near = own ? IN_FRONT : "";
  const ball = new THREE.Mesh(
    orbShape(),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: /* glsl */ `
        uniform float uSize;
        varying vec3 vAt, vNormalV, vSee;
        void main() {
          vAt = position;
          vNormalV = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position * uSize, 1.0);
          vSee = -mv.xyz;
          gl_Position = projectionMatrix * mv;
          ${near}
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform sampler2D uNoise;
        uniform float time;
        varying vec3 vAt, vNormalV, vSee;
        void main() {
          // Two layers of cloud turning past each other.
          vec2 a = vec2(atan(vAt.x, vAt.z) * 0.16, vAt.y * 0.24);
          float one = texture2D(uNoise, a + vec2(time * 0.031, time * 0.011)).g;
          float two = texture2D(uNoise, a * 1.7 + vec2(0.4 - time * 0.043, one * 0.12)).g;
          float swirl = smoothstep(0.34, 0.72, one * 0.55 + two * 0.45);
          float facing = max(dot(normalize(vNormalV), normalize(vSee)), 0.0);
          float rim = pow(1.0 - facing, 2.2);
          vec3 c = uColor * (0.35 + 1.0 * swirl) + mix(uColor, vec3(1.0), 0.65) * (pow(facing, 3.0) * (0.35 + 0.75 * swirl) + rim * 0.5);
          gl_FragColor = vec4(c * 1.15, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  const g = new THREE.Group();
  g.add(ball, halo(color, size, own));
  return g;
}

// A glow around something this big.
export function halo(color: string, size: number, own = false): THREE.Mesh {
  const uniforms = { uColor: { value: new THREE.Color(color) }, time: magicTime, uSize: { value: size } };
  const near = own ? IN_FRONT : "";
  const glow = new THREE.Mesh(
    haloShape(),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uSize;
        varying vec2 vAt;
        void main() {
          vAt = position.xy;
          // Always turned to face you.
          vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          mv.xy += position.xy * uSize * 3.4 * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * mv;
          ${near}
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float time;
        varying vec2 vAt;
        void main() {
          float d = length(vAt);
          float light = pow(max(0.0, 1.0 - d), 2.6) * (0.5 + 0.06 * sin(time * 5.0) + 0.04 * sin(time * 13.0));
          gl_FragColor = vec4(uColor * light, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  glow.renderOrder = 1;
  return glow;
}
let orb: THREE.BufferGeometry | null = null;
const orbShape = (): THREE.BufferGeometry => (orb ??= shared(new THREE.IcosahedronGeometry(1, 4)));
let card: THREE.BufferGeometry | null = null;
const haloShape = (): THREE.BufferGeometry => (card ??= shared(new THREE.PlaneGeometry(2, 2)));
const shared = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  g.userData.shared = true;
  return g;
};
