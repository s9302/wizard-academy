// Monsters and bosses: each a model (models/monsters.py) that bends with a
// skeleton of its own, drawn in one go. (How that works: figure.ts.)
//
// The model file says where the joints are; the motion code
// (motion/beasts.ts, giants.ts, fliers.ts) turns them by name.
//
// All monsters of a kind share one shape on the graphics card. Fur, scales
// and wrinkles are small patterns drawn on top of it, and bend the light as
// if they were really there.
//
// Pickups, boulders and other things that don't bend (models/things.py) are
// made the same way, without the skeleton: thing().

import * as THREE from "three";
import { makeJoints } from "../motion/rig.ts";
import { type Quality, quality, ultra } from "../quality.ts";
import { Bones, type Cloth, SHADOW } from "./figure.ts";
import { GLOWS, MIRROR } from "./held.ts";
import { hideTexture } from "./hideTexture.ts";
import { type Model, model } from "./models.ts";
import { noiseTexture } from "./noiseTexture.ts";
import { Pattern } from "./surface.ts";
import { withWorldLight } from "./worldLight.ts";

export type Beast = {
  body: THREE.Group; // all of it, around its middle; its front is -z
  joints: Record<string, THREE.Group>; // by name
  mats: THREE.MeshLambertMaterial[]; // these turn red when it's hit
};

// From how near the detailed model of something 2 m big is drawn (m).
const NEAR: Record<Quality, number> = { low: 5, high: 12, ultra: 20 };

// A joint in the model file: its name, the one it hangs from, where from
// there, and -1 if everything on it is mirrored (a left wing).
type Joint = [name: string, parent: string, x: number, y: number, z: number, side?: number];

// near, count: how many of its corners are drawn up close, and with the
// simpler version for afar that comes after it.
type Part = { geometry: THREE.BufferGeometry; near: number; count: number };
type Shape = { solid: Part; clear: Part | null; ball: THREE.Sphere };
const shapes = new Map<string, Shape>();

// tint: everything takes on some of this color. cloth: moves the points its
// robe hangs from (they come after the joints). colors: what its color names
// ("coat") stand for.
export function beast(name: string, tint?: THREE.Color, cloth?: Cloth, colors: Record<string, string> = {}): Beast {
  const m = model(name);
  const list = m.extra.joints as Joint[];
  const joints: Record<string, THREE.Group> = m.extra.person ? (makeJoints() as unknown as Record<string, THREE.Group>) : {};
  for (const [n, parent, x, y, z, side] of list) {
    if (joints[n]) continue;
    const g = new THREE.Group();
    g.name = n;
    g.rotation.order = "YXZ";
    g.position.set(x, y, z);
    if (side) g.scale.x = side;
    if (parent) joints[parent].add(g);
    joints[n] = g;
  }
  const key = [name, ...Object.values(colors)].join(" ");
  const shape = shapes.get(key) ?? pour(m, colors);
  shapes.set(key, shape);
  const { ball } = shape;
  const big = (m.extra.big as number | undefined) ?? 1;
  const skeleton = new Bones(list.map(([n]) => joints[n]), joints.body, cloth ?? null);
  const mats: THREE.MeshLambertMaterial[] = [];
  const add = (part: Part, material: THREE.MeshLambertMaterial): void => {
    const mesh = new THREE.SkinnedMesh(part.geometry, material);
    mesh.castShadow = true;
    mesh.customDepthMaterial = SHADOW;
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = ball.clone();
    mesh.boundingBox = new THREE.Box3().setFromCenterAndSize(ball.center, new THREE.Vector3().setScalar(ball.radius * 2));
    simplerFromAfar(mesh, part, ball.radius);
    joints.body.add(mesh);
    mats.push(material);
  };
  add(shape.solid, hide({ tint, big, edge: m.extra.edge as string | undefined }));
  if (shape.clear) add(shape.clear, hide({ tint, big, clear: true }));
  return { body: joints.body, joints, mats };
}
const at = new THREE.Vector3();
const eye = new THREE.Vector3();

// Draws the detailed model up close and the simpler one from afar (one comes
// after the other in the same list of triangles).
function simplerFromAfar(mesh: THREE.Mesh, { geometry, near, count }: Part, size: number): void {
  const pick = (camera: THREE.Camera): void => {
    const away = at.setFromMatrixPosition(mesh.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld));
    const far = away > NEAR[quality()] * Math.max(1, (size * mesh.matrixWorld.getMaxScaleOnAxis()) / 1.2);
    geometry.setDrawRange(far ? near : 0, far ? count - near : near);
  };
  mesh.onBeforeRender = (_r, _s, camera) => pick(camera);
  mesh.onBeforeShadow = (_r, _s, camera) => pick(camera);
}

// Something that doesn't bend. colors: what its color names ("team") stand for.
export function thing(name: string, colors: Record<string, string> = {}): THREE.Group {
  const m = model(name);
  const key = `${name} ${Object.values(colors)}`;
  const shape = shapes.get(key) ?? pour(m, colors, false);
  shapes.set(key, shape);
  const big = (m.extra.big as number | undefined) ?? 1;
  const group = new THREE.Group();
  for (const [part, clear] of [[shape.solid, false], [shape.clear, true]] as const) {
    if (!part) continue;
    part.geometry.boundingSphere = shape.ball;
    const mesh = new THREE.Mesh(part.geometry, hide({ big, clear }));
    mesh.castShadow = !clear;
    simplerFromAfar(mesh, part, shape.ball.radius);
    group.add(mesh);
  }
  return group;
}

// ---- The shape ----

const a = new THREE.Color();
const b = new THREE.Color();

function pour(m: Model, colors: Record<string, string> = {}, bends = true): Shape {
  const versions = [m, m.far ?? m];
  const corners = versions.reduce((n, v) => n + v.n, 0);
  const pos = new Float32Array(corners * 3);
  const nor = new Int8Array(corners * 4);
  const uv = new Float32Array(corners * 2);
  const what = new Uint8Array(corners * 4);
  const tint = new Uint8Array(corners * 4); // color (its square root), openness
  const joint = new Uint8Array(corners * 4);
  const weight = new Uint8Array(corners * 4);
  let first = 0;
  for (const v of versions) {
    pos.set(v.pos, first * 3);
    uv.set(v.uv, first * 2);
    // "#24222f>#6a6480": from one color to the other, by uv's first number.
    const looks = v.parts.map((p) => ({ mix: p.color.split(">").map((c) => colors[c] ?? c), kind: p.pattern + (p.glow ? GLOWS : 0) }));
    for (let c = 0, k = first; c < v.n; c++, k++) {
      for (let i = 0; i < 3; i++) nor[k * 4 + i] = v.nor[c * 3 + i];
      const { mix, kind } = looks[v.sur[c * 3 + 2]];
      a.set(mix[0]);
      if (mix[1]) a.lerp(b.set(mix[1]), v.uv[c * 2]);
      const tone = v.sur[c * 3 + 1] / 127.5;
      tint[k * 4] = Math.sqrt(Math.min(1, a.r * tone)) * 255;
      tint[k * 4 + 1] = Math.sqrt(Math.min(1, a.g * tone)) * 255;
      tint[k * 4 + 2] = Math.sqrt(Math.min(1, a.b * tone)) * 255;
      tint[k * 4 + 3] = v.sur[c * 3];
      what[k * 4] = kind;
      for (let j = 0; bends && j < 4; j++) {
        joint[k * 4 + j] = v.skin![c * 8 + j];
        weight[k * 4 + j] = v.skin![c * 8 + 4 + j];
      }
    }
    first += v.n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute("aUv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aWhat", new THREE.BufferAttribute(what, 4));
  g.setAttribute("aTint", new THREE.BufferAttribute(tint, 4, true));
  if (bends) {
    g.setAttribute("skinIndex", new THREE.BufferAttribute(joint, 4));
    g.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4, true));
  }
  // Jelly is drawn after everything else, as a mesh of its own, from the same
  // corners.
  const part = (clear: boolean): Part => {
    const idx: number[] = [];
    let [from, near] = [0, 0];
    for (const v of versions) {
      for (let t = 0; t < v.idx.length; t += 3) {
        if ((v.parts[v.sur[v.idx[t] * 3 + 2]].pattern === Pattern.Jelly) !== clear) continue;
        idx.push(from + v.idx[t], from + v.idx[t + 1], from + v.idx[t + 2]);
      }
      if (v === m) near = idx.length;
      from += v.n;
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(g.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx), 1));
    geometry.userData.shared = true; // (screen.ts: every room uses it)
    return { geometry, near, count: idx.length };
  };
  const clear = part(true);
  // Is it in view? With room for its limbs, wherever they swing.
  const box = new THREE.Box3(new THREE.Vector3(...m.lo), new THREE.Vector3(...m.hi));
  const ball = box.getBoundingSphere(new THREE.Sphere());
  ball.radius = ball.radius * 1.2 + 0.25;
  return { solid: part(false), clear: clear.count ? clear : null, ball };
}

// ---- What it looks like ----

// tint: everything takes on some of this color. big: how many times life size
// it is (its scales are, too). edge: torn cloth shines this color along its
// edges (without one, there's no torn cloth). clear: jelly.
type Look = { tint?: THREE.Color; big: number; edge?: string; clear?: boolean };
const kept = new Map<string, THREE.Material>();

function hide({ tint, big, edge, clear }: Look): THREE.MeshLambertMaterial {
  const fine = quality() !== "low";
  const torn = edge !== undefined;
  // (Torn cloth has two sides; and bosses in robes fade away in the end.)
  const m = new THREE.MeshLambertMaterial(clear ? { transparent: true, depthWrite: false } : torn ? { transparent: true, side: THREE.DoubleSide, forceSinglePass: true } : {});
  const side = new THREE.Vector4(0, 0, 0, 0);
  if (tint) side.set(tint.r, tint.g, tint.b, 0.6);
  const own = { uSide: { value: side }, uBig: { value: big }, uEdge: { value: new THREE.Color(edge ?? "#000000") } };
  m.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    Object.assign(shader.uniforms, own, { uNoise: { value: noiseTexture() }, uHide: { value: hideTexture() } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>${VERTEX_TOP}`)
      .replace("#include <project_vertex>", `#include <project_vertex>${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>${FRAGMENT_TOP}`)
      .replace("#include <color_fragment>", `#include <color_fragment>${paint(fine, torn)}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>${fine ? RELIEF : ""}`)
      .replace("#include <emissivemap_fragment>", REDDER)
      .replace("#include <opaque_fragment>", ALIVE + (clear ? JELLY : "") + MIRROR.replace("* OPENNESS, outgoingLight", "* OPENNESS * gloss, outgoingLight"));
  };
  const key = `beast ${quality()} ${torn} ${!!clear}`;
  m.customProgramCacheKey = () => key;
  // (The first one stays, or the shader would go when the last monster does,
  // and have to be made again for the next.)
  if (!kept.has(key)) {
    kept.set(key, m);
    m.dispose = () => {};
  }
  return m;
}

const VERTEX_TOP = /* glsl */ `
attribute vec4 aWhat, aTint;
attribute vec2 aUv;
varying vec3 vTint, vStill, vStillN;
varying vec4 vWhat;`; // (what it's made of, openness, uv)

const VERTEX = /* glsl */ `
vTint = aTint.rgb * aTint.rgb;
vStill = position;
vStillN = normal;
vWhat = vec4(aWhat.x, aTint.a, aUv);`;

const FRAGMENT_TOP = /* glsl */ `
varying vec3 vTint, vStill, vStillN;
varying vec4 vWhat;
#define OPENNESS vWhat.y
uniform sampler2D uNoise, uHide;
uniform vec4 uSide;
uniform vec3 uEdge;
uniform float uBig;
float heldMetal = 0.0;
float heldGlow = 0.0;
float relief = 0.0; // how high the pattern is here (m)
float seam = 0.0; // 1 where the pattern jumps, from one side it's laid on from to the next
float furry = 0.0;
float wet = 0.0; // shine: teeth, wet noses, scales
float thin = 0.0; // light comes through: wings, ears
float icy = 0.0;
float gloss = 0.0; // how much of the sky it mirrors`;

// (Ultra's light is stronger: pale things would come out white.)
const paint = (fine: boolean, torn: boolean) => /* glsl */ `
{
  int kind = int(vWhat.x + 0.5);
  if (kind >= ${GLOWS}) { kind -= ${GLOWS}; heldGlow = 1.0; }
  heldMetal = kind == ${Pattern.Metal} ? 1.0 : 0.0;
  vec3 tone = mix(vTint, uSide.rgb * (0.25 + 1.5 * dot(vTint, vec3(0.3, 0.59, 0.11))), uSide.a * (1.0 - heldGlow));
  float open = 0.34 + 0.66 * OPENNESS;
  // Laid on from the side each spot mostly faces.
  vec3 still = vStill / uBig;
  vec3 flat_ = abs(vStillN);
  bool top = flat_.y > 0.75 * max(flat_.x, flat_.z) + 0.2;
  bool flank = flat_.x > flat_.z;
  vec2 uv = top ? still.xz : flank ? still.zy : still.xy;
  if (kind == ${Pattern.Slit}) {
    // An eye that burns, its pupil a slit. (uv: which way each spot looks)
    vec2 d = vWhat.zw;
    float r = length(d);
    float pupil = smoothstep(0.075, 0.115, abs(d.x) + 0.16 * d.y * d.y);
    tone *= mix(0.03, 1.0, pupil) * (1.25 - 0.9 * smoothstep(0.1, 0.75, r)) * (0.8 + 0.35 * sin(atan(d.y, d.x) * 19.0) * smoothstep(0.12, 0.3, r));
    heldGlow = 1.0;
  } else if (kind == ${Pattern.Jelly}) {
    float cloud = texture2D(uNoise, still.xy * 0.07 + still.z * 0.05).r;
    tone *= 0.55 + 0.75 * cloud;
    wet = 1.6;
    gloss = 2.2;
  }${torn ? TORN : ""}${fine ? PATTERNS : ""}
  diffuseColor.rgb = tone * (heldGlow > 0.5 ? 1.0 : open)${ultra() ? " * 0.85" : ""};
}`;

// Cloth that's in shreds toward its hem. (uv: round it, and how far down: at 1
// there's nothing left of it.)
const TORN = /* glsl */ `
  else if (kind == ${Pattern.Shroud}) {
    vec2 at = vWhat.zw;
    float shred = texture2D(uNoise, vec2(at.x, at.y * 0.055 + 0.31)).g * 0.62 + texture2D(uNoise, vec2(at.x * 3.0, at.y * 0.30 + 0.17)).g * 0.38;
    float left = (shred - 0.5) * 2.1 + 0.62 - 1.35 * smoothstep(0.42, 1.0, at.y);
    if (left < 0.0) discard;
    float worn = texture2D(uNoise, vec2(at.x * 2.0, at.y * 0.8)).g;
    tone *= (0.62 + 0.6 * worn) * mix(1.12, 0.62, at.y);
    if (!gl_FrontFacing) tone *= 0.4;
    relief = 0.05 * texture2D(uNoise, vec2(at.x * 2.0, at.y * 0.16)).g + 0.012 * worn;
    float burn = smoothstep(0.13, 0.0, left) * smoothstep(0.35, 0.7, at.y);
    tone = mix(tone, uEdge * 1.3, burn);
    heldGlow = burn;
    furry = 0.5;
  }`;

const PATTERNS = /* glsl */ `
  else {
    float wide = length(fwidth(uv));
    seam = step(length(fwidth(still)) * 1.5 + 1e-4, wide);
    float near = 1.0 - smoothstep(0.004, 0.016, wide);
    vec4 soft = texture2D(uNoise, uv * 0.35);
    if (kind == ${Pattern.Fur}) {
      // Strands run back along the body, and down the legs (uv's second number).
      vec2 q = top ? still.xz : flank ? (vWhat.w > 0.5 ? still.zy : still.yz) : still.xy;
      float hair = texture2D(uHide, q * vec2(1.9, 1.15)).g;
      float tuft = texture2D(uNoise, q * vec2(1.1, 0.32)).g;
      tone *= mix(0.88, 0.60 + 0.56 * hair, near) * (0.72 + 0.56 * tuft);
      relief = 0.0035 * hair * near + 0.012 * tuft;
      furry = 1.0;
    } else if (kind == ${Pattern.Scales}) {
      vec2 q = uv * 1.75 + 0.04 * (soft.rg - 0.5);
      float scale = texture2D(uHide, q).r;
      float small = texture2D(uHide, uv * 4.4).r;
      float crisp = 1.0 - smoothstep(0.0025, 0.009, wide);
      tone *= mix(0.86, (0.42 + 0.72 * scale) * (0.86 + 0.18 * small), near) * (0.8 + 0.4 * soft.g);
      relief = (0.0075 * scale + 0.0014 * small) * mix(0.3 * near, 1.0, crisp);
      wet = (0.08 + 0.22 * scale) * mix(0.4, 1.0, crisp);
      gloss = 0.5;
    } else if (kind == ${Pattern.Bone}) {
      float pit = texture2D(uHide, uv * 1.7).a;
      float stain = texture2D(uNoise, uv * 1.3 + 0.2).g;
      float crack = texture2D(uNoise, uv * 1.1).b * step(0.52, stain);
      tone *= mix(vec3(0.62, 0.50, 0.36), vec3(1.08, 1.06, 1.02), smoothstep(0.28, 0.60, stain * 0.7 + OPENNESS * 0.3)) * mix(1.0, 0.72 + 0.28 * pit, near);
      tone *= 1.0 - 0.5 * crack * near;
      relief = (0.0007 * pit - 0.0012 * crack) * near + 0.004 * stain;
      wet = 0.10;
      gloss = 0.35;
    } else if (kind == ${Pattern.Hide}) {
      float crease = texture2D(uHide, uv * 3.7 + 0.08 * soft.rg).b;
      float grain = texture2D(uHide, uv * 5.5).a;
      tone *= mix(0.94, 0.76 + 0.26 * crease, near) * (0.80 + 0.4 * soft.g) * mix(1.0, 0.9 + 0.1 * grain, near);
      relief = (0.0016 * crease + 0.0005 * grain) * near + 0.004 * soft.g;
      wet = 0.16;
      gloss = 0.3;
    } else if (kind == ${Pattern.Face}) {
      // Bare skin: pores, blotches, fine wrinkles.
      float fold = texture2D(uHide, uv * 6.3 + 0.12 * soft.rg).b;
      float pore = texture2D(uHide, uv * 7.7).a;
      float blotch = texture2D(uNoise, uv * 1.15 + 0.4).g;
      tone *= (0.70 + 0.34 * blotch + 0.22 * soft.g) * mix(1.0, (0.89 + 0.12 * fold) * (0.92 + 0.08 * pore), near);
      relief = (0.0005 * fold + 0.0003 * pore) * near + 0.0025 * blotch;
      wet = 0.10;
      gloss = 0.18;
    } else if (kind == ${Pattern.Hair}) {
      tone *= 0.86 + 0.3 * soft.g;
      wet = 0.12;
      furry = 0.35;
    } else if (kind == ${Pattern.Membrane}) {
      // uv: across the sail from one finger to the next, and out along them.
      float vein = texture2D(uNoise, vWhat.zw * vec2(0.55, 0.4 / uBig)).b;
      tone *= (0.72 + 0.45 * soft.g) * (1.0 - 0.35 * vein * near);
      relief = 0.002 * vein * near + 0.008 * soft.g;
      thin = 1.0;
      wet = 0.08;
    } else if (kind == ${Pattern.Ice}) {
      float crack = texture2D(uNoise, uv * 0.5 + 0.3).b;
      tone *= 0.72 + 0.5 * soft.g + 0.5 * crack;
      relief = 0.012 * soft.g;
      icy = 1.0;
      wet = 1.0;
      gloss = 1.6;
    } else if (kind == ${Pattern.Rock}) {
      vec4 big = texture2D(uNoise, uv * 0.11 + 0.22);
      vec4 more = texture2D(uNoise, uv * 0.9);
      float crack = max(big.b, soft.b * 0.7);
      tone *= (0.55 + 0.42 * big.g + 0.30 * soft.g + 0.18 * more.a * near) * mix(vec3(0.94, 0.97, 1.05), vec3(1.07, 1.0, 0.91), big.g);
      tone *= 1.0 - 0.55 * crack;
      relief = 0.020 * big.g + 0.014 * soft.g + 0.004 * more.g * near - 0.014 * crack;
    } else if (kind == ${Pattern.Leaf}) {
      // Moss: soft little cushions.
      float cushion = texture2D(uNoise, uv * 1.5 + 0.1).g;
      float fuzz = texture2D(uHide, uv * 5.0).a * texture2D(uHide, uv * 2.3 + 0.4).a;
      float dry = texture2D(uNoise, uv * 0.22 + 0.6).g;
      tone *= (0.45 + 0.95 * cushion) * mix(1.0, 0.62 + 0.46 * fuzz, near) * mix(vec3(0.72, 0.92, 0.78), vec3(1.25, 1.10, 0.72), dry);
      relief = 0.026 * cushion + 0.0035 * fuzz * near;
      furry = 0.7;
    } else if (kind == ${Pattern.Metal}) {
      float scratch = texture2D(uNoise, uv * vec2(4.0, 0.5)).a;
      float dent = texture2D(uNoise, uv * 0.6).g;
      tone *= 0.80 + 0.24 * soft.g + 0.12 * (scratch - 0.5) * near;
      relief = 0.0025 * dent + 0.0005 * scratch * near;
      // Rust, where it's worn (uv's first number).
      float rust = smoothstep(0.40, 0.62, vWhat.z * 0.75 + 0.5 * soft.g + 0.25 * (dent - 0.5) - 0.02);
      tone = mix(tone, mix(vec3(0.20, 0.075, 0.030), vec3(0.085, 0.045, 0.032), dent) * (0.6 + 0.8 * scratch) * 1.5, rust);
      relief += 0.002 * rust * scratch;
      heldMetal = 1.0 - 0.9 * rust;
    } else if (kind == ${Pattern.Cloth}) {
      float weave = sin(uv.x * 900.0) * sin(uv.y * 900.0) * (1.0 - smoothstep(0.0012, 0.004, wide));
      float worn = texture2D(uNoise, uv * 0.9).g;
      tone *= 0.74 + 0.36 * worn + 0.07 * weave + 0.12 * (texture2D(uNoise, uv * 3.0).a - 0.5) * near;
      relief = 0.003 * worn;
    } else if (kind == ${Pattern.Grain}) {
      vec4 wood = texture2D(uNoise, vec2(vWhat.z * 0.7, vWhat.w * 5.0) + 0.3);
      tone *= (0.58 + 0.66 * wood.g) * (0.92 + 0.16 * wood.a);
      relief = 0.004 * wood.g;
    } else {
      tone *= 0.92 + 0.16 * soft.g;
      wet = 0.3;
      gloss = 0.8;
    }
  }`;

// Bends the light along the pattern's hills and creases. (Neighboring pixels
// tell how steep they are. Where a pattern breaks off, at the edge of a horn
// say, that would be a cliff: too steep to be true, so it doesn't count.)
const RELIEF = /* glsl */ `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 slope = sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * uBig / max(abs(det), 1e-9);
  normal = normalize(normal - slope * (1.0 - seam) / (1.0 + 0.9 * dot(slope, slope)));
}`;

// Turning red (creatureFx.ts), it glows along its edges most: so it still has
// a shape.
const REDDER = /* glsl */ `
totalEmissiveRadiance *= 0.14 + 1.7 * pow(1.0 - max(dot(normalize(vViewPosition), normal), 0.0), 1.8);`;

// How skins, fur, bone and wings take the light.
const ALIVE = /* glsl */ `
{
  vec3 see = normalize(vViewPosition);
  float edge = 1.0 - max(dot(see, normal), 0.0);
  vec3 whole = diffuseColor.rgb + 0.004;
  float lit = dot(outgoingLight / whole, vec3(0.3, 0.59, 0.11));
  // The tips of fur catch the light from behind.
  outgoingLight += (diffuseColor.rgb * 1.1 + 0.006) * furry * pow(edge, 2.2) * min(lit, 1.5) * 1.1;
  // Ice is lit from inside.
  outgoingLight += icy * vec3(0.16, 0.30, 0.38) * (0.35 + 0.9 * pow(edge, 1.6)) * (0.25 + 0.75 * worldSpot.sky);
  #if NUM_DIR_LIGHTS > 0
  vec3 sunny = directionalLights[0].color * worldSpot.sun;
  vec3 halfway = normalize(see + directionalLights[0].direction);
  float shine = max(dot(normal, halfway), 0.0);
  float facing = smoothstep(-0.05, 0.3, dot(normal, directionalLights[0].direction));
  outgoingLight += sunny * facing * wet * (0.06 * pow(shine, 14.0) + 0.42 * pow(shine, 90.0)) * (0.3 + 0.7 * OPENNESS);
  outgoingLight += thin * sunny * diffuseColor.rgb * vec3(1.25, 0.72, 0.5) * max(-dot(normal, directionalLights[0].direction), 0.0) * 0.75;
  #endif
}
`;

// Jelly: you see through its middle, its rim is thick; and light that goes in
// on one side comes out all over.
const JELLY = /* glsl */ `
{
  vec3 see = normalize(vViewPosition);
  float edge = 1.0 - max(dot(see, normal), 0.0);
  float shine = 0.0;
  outgoingLight *= 0.42 + 0.45 * edge;
  #if NUM_DIR_LIGHTS > 0
  vec3 to = directionalLights[0].direction;
  outgoingLight += diffuseColor.rgb * directionalLights[0].color * worldSpot.sun * (0.05 + 0.30 * pow(max(0.5 - 0.5 * dot(normal, to), 0.0), 2.0) + 0.14 * pow(edge, 2.0));
  shine = worldSpot.sun * pow(max(dot(normal, normalize(see + to)), 0.0), 60.0);
  #endif
  #if NUM_HEMI_LIGHTS > 0
  outgoingLight += diffuseColor.rgb * hemisphereLights[0].skyColor * worldSpot.sky * (0.06 + 0.20 * pow(edge, 1.6));
  #endif
  diffuseColor.a *= clamp(0.50 + 0.48 * pow(edge, 1.2) + shine, 0.0, 1.0);
}
`;
