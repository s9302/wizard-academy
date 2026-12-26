// People in one drawing: a head, hair, a hat, clothes and hands (models made
// in models/people.py) poured into a single mesh that bends with its skeleton.
//
// Game-dev note on draw calls: for every mesh, the browser hands the graphics
// card an order: this shape, in that material, over there. Giving the order
// takes longer than drawing a few dozen triangles, so a body in one piece costs
// far less than the same body in forty, and its shadow needs as many again.
//
// And on skinning: every corner of the mesh knows up to four joints and how
// much each one moves it, so a sleeve bends round the elbow instead of breaking
// there. The graphics card does the moving; all we send each frame is where the
// joints are. A robe hangs the same way from 84 points of cloth that skirt.ts
// moves around.
//
// Colors go by role ("main" is the robe's): corners hold a role's number, and
// each person has a little table of colors. So turning someone's hat red is
// one number, not a new mesh.

import * as THREE from "three";
import { HEAD_Y } from "../motion/rig.ts";
import type { Skirt } from "../motion/skirt.ts";
import { type Quality, quality, ultra } from "../quality.ts";
import type { BodyShape, Limbs } from "./bodyShape.ts";
import { type Aura, aura } from "./aura.ts";
import { FACE_NUMBERS, FACE_VERTEX, FACE_VERTEX_TOP, faceRow, faceTable } from "./faceMoves.ts";
import { GLOWS, MIRROR, PATTERNS } from "./held.ts";
import { type Model, model, SKIN_JOINTS } from "./models.ts";
import { noiseTexture } from "./noiseTexture.ts";
import { Pattern } from "./surface.ts";
import { withWorldLight } from "./worldLight.ts";

// What a person's colors are for. (0 is anything with a color of its own.)
const ROLES = ["", "skin", "hair", "hat", "main", "dark", "trim", "pants", "boots", "crest", "crestTrim"] as const;
export type Role = Exclude<(typeof ROLES)[number], "">;

// Parts that come and go: a relaxed hand, or one closed round something.
export const SLOTS = ["openR", "openL", "gripR", "gripL"] as const;
export type Slot = (typeof SLOTS)[number];

export type FigurePart = {
  model: string;
  on?: string; // the joint it hangs from, if its corners don't say
  at?: THREE.Matrix4; // where it goes on a body standing straight
  slot?: Slot;
  press?: (v: THREE.Vector3, color: string) => void; // moves corners first (hair under a hat); color: what it's painted with
  cut?: (v: THREE.Vector3) => boolean; // leaves out triangles that are in there with all their corners
  strict?: boolean; // (with any of them)
  wrap?: { role: Role; from: number; to: number }; // only its bare trunk between these heights, as a loose cloth of this color
};

// The skeleton's joints by name; those in models/people.pack, and any others
// that parts hang `on`.
export type FigureJoints = Record<string, THREE.Object3D | undefined>;

// From how near the detailed model is drawn (m).
const NEAR: Record<Quality, number> = { low: 5, high: 11, ultra: 18 };

// The graphics card's shadow pass, for bending meshes only (three.js would
// otherwise prepare its own one again each time a stiff mesh comes between).
export const SHADOW = new THREE.MeshDepthMaterial();

const at = new THREE.Vector3();
const eye = new THREE.Vector3();

export class Figure {
  readonly mesh: THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  private readonly aura: Aura;
  // Its own numbers in the shader.
  private readonly palette = ROLES.map(() => new THREE.Color("#888888"));
  private readonly shown = { value: 0 };
  readonly gaze = new THREE.Vector2(); // which way the eyes look (0, 0: ahead)
  readonly iris = new THREE.Color("#5a3a22");
  readonly marks = new THREE.Vector4(); // on the face, 0..1: rosy cheeks, freckles, a beauty mark, a scar
  readonly marks2 = new THREE.Vector4(); // and: a lightning scar, laugh lines, eyeliner, war paint
  readonly irisL = new THREE.Color("#5a3a22"); // the left eye's
  readonly stubble = { value: 0 };
  readonly lipColor = new THREE.Vector4(0, 0, 0, 0); // makeup, and how much of it
  readonly shadow = new THREE.Vector4(0, 0, 0, 0);
  readonly lips = { value: 1 }; // how full they are
  readonly eyeAt = new THREE.Vector3(0.0459, -0.0077, 1); // the middle of the right one, and its size
  face: Float32Array = new Float32Array(FACE_NUMBERS); // how much of each shape: right, left, right... (motion/face.ts)

  // joints: standing straight, before they've moved. shape: a body of another
  // build than the clothes were made for.
  constructor(parts: FigurePart[], joints: FigureJoints, skirt: Skirt | null, shape: BodyShape | null = null) {
    const others = [...new Set(parts.flatMap((p) => (p.on && !SKIN_JOINTS.includes(p.on) ? [p.on] : [])))];
    const names = [...SKIN_JOINTS, ...others];
    const { geometry, nearCount, count } = pour(parts, names, shape);
    this.mesh = new THREE.SkinnedMesh(geometry, this.material());
    this.mesh.castShadow = true;
    this.mesh.customDepthMaterial = SHADOW;
    this.mesh.bind(new Bones(names.map((n) => joints[n] ?? null), joints.hips!, skirt), new THREE.Matrix4());
    // Is it in view? With room for its limbs, wherever they swing.
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.1, 0), 1.5);
    this.mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -1, -1.2), new THREE.Vector3(1.2, 1.5, 1.2));
    // Up close, or simpler from afar: one after the other in the same list of
    // triangles, and only one of them is drawn.
    const pick = (camera: THREE.Camera): void => {
      const far = at.setFromMatrixPosition(this.mesh.matrixWorld).distanceTo(eye.setFromMatrixPosition(camera.matrixWorld)) > NEAR[quality()];
      geometry.setDrawRange(far ? nearCount : 0, far ? count - nearCount : nearCount);
    };
    this.mesh.onBeforeRender = (_r, _s, camera) => pick(camera);
    this.mesh.onBeforeShadow = (_r, _s, camera) => pick(camera);
    this.aura = aura(this.mesh, this.shown, nearCount, count - nearCount);
    this.mesh.add(this.aura);
  }

  // Light in this color licks off them (null: no more).
  glow(color: THREE.ColorRepresentation | null): void {
    this.aura.visible = color !== null;
    if (color !== null) this.aura.material.uniforms.color.value.set(color);
  }

  paint(role: Role, color: THREE.ColorRepresentation): void {
    this.palette[ROLES.indexOf(role)].set(color);
  }

  show(slot: Slot, on: boolean): void {
    const bit = 1 << SLOTS.indexOf(slot);
    this.shown.value = on ? this.shown.value | bit : this.shown.value & ~bit;
  }

  private material(): THREE.MeshLambertMaterial {
    const fine = quality() !== "low";
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = (shader) => {
      withWorldLight(shader);
      Object.assign(shader.uniforms, {
        uNoise: { value: noiseTexture() },
        uPalette: { value: this.palette },
        uShown: this.shown,
        uGaze: { value: this.gaze },
        uIris: { value: this.iris },
        uIrisL: { value: this.irisL },
        uMarks: { value: this.marks },
        uMarks2: { value: this.marks2 },
        uLipColor: { value: this.lipColor },
        uShadow: { value: this.shadow },
        uLips: this.lips,
        uEyeAt: { value: this.eyeAt },
        uStubble: this.stubble,
        uFaceTable: { value: faceTable() },
        uFace: { value: this.face },
      });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>${VERTEX_TOP}${FACE_VERTEX_TOP}`)
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>${FACE_VERTEX}\nobjectNormal += faceTurn;`)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed += faceMove;")
        .replace("#include <project_vertex>", `#include <project_vertex>${VERTEX}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>${FRAGMENT_TOP}`)
        .replace("#include <color_fragment>", `#include <color_fragment>${paint(fine)}`)
        .replace("#include <opaque_fragment>", LIVING + MIRROR);
    };
    m.customProgramCacheKey = () => `figure ${quality()}`;
    return m;
  }
}

// ---- The skeleton ----

// Points that cloth hangs from, besides the joints: it writes how far each has
// moved (hips: where the body they hang on is) into a list of matrices.
export type Cloth = { readonly points: number; write(hips: THREE.Matrix4, out: Float32Array, at: number): void };

// Where the joints are, as the graphics card wants it: for each, how far it
// has moved the corners that hang from it since the body stood straight.
export class Bones extends THREE.Skeleton {
  private readonly hips: THREE.Object3D;
  private readonly cloth: Cloth | null;
  private readonly joints: (THREE.Object3D | null)[];

  constructor(joints: (THREE.Object3D | null)[], hips: THREE.Object3D, cloth: Cloth | null) {
    const all = [...joints, ...(cloth ? Array.from({ length: cloth.points }, () => null) : [])];
    super(all as unknown as THREE.Bone[], all.map((o) => (o ? standing(o).invert() : new THREE.Matrix4())));
    this.joints = joints;
    this.hips = hips;
    this.cloth = cloth;
  }

  override update(): void {
    const { joints, boneInverses } = this;
    const boneMatrices = this.boneMatrices!;
    for (let i = 0; i < joints.length; i++) {
      const o = joints[i];
      if (o) m.multiplyMatrices(o.matrixWorld, boneInverses[i]).toArray(boneMatrices, i * 16);
    }
    this.cloth?.write(this.hips.matrixWorld, boneMatrices, joints.length * 16);
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
}
const m = new THREE.Matrix4();

// Where a joint is, seen from the middle of the body.
function standing(o: THREE.Object3D): THREE.Matrix4 {
  const out = new THREE.Matrix4();
  for (let p: THREE.Object3D | null = o; p && p.name !== "body"; p = p.parent) {
    p.updateMatrix();
    out.premultiply(p.matrix);
  }
  return out;
}

// ---- The mesh ----

// What part of the body each joint belongs to.
const limbOf = (joint: string): "arm" | "leg" | "head" | null =>
  /^(arm|elbow|hand|grip)[LR]$/.test(joint) ? "arm" : /^(leg|knee|foot)[LR]$/.test(joint) ? "leg" : /^(head|tail|lid[LR])$/.test(joint) ? "head" : null;

function pour(parts: FigurePart[], names: string[], shape: BodyShape | null): { geometry: THREE.BufferGeometry; nearCount: number; count: number } {
  const near = parts.map((p) => ({ p, m: model(p.model) }));
  const all = [...near, ...near.map(({ p, m }) => ({ p, m: m.far ?? m }))];
  const corners = all.reduce((n, a) => n + a.m.n, 0);
  const pos = new Float32Array(corners * 3);
  const nor = new Int8Array(corners * 4);
  const uv = new Float32Array(corners * 2);
  const what = new Uint8Array(corners * 4); // role, pattern, slot, tone x 127.5
  const tint = new Uint8Array(corners * 4); // its own color (the square root of it), openness
  const joint = new Uint8Array(corners * 4);
  const weight = new Uint8Array(corners * 4);
  const face = new Uint16Array(corners * 2); // its row in the table of faces (0: none)
  const idx: number[] = [];
  let first = 0;
  let nearCount = 0;
  const v = new THREE.Vector3();
  const turn = new THREE.Matrix3();
  const facing = new THREE.Vector3();
  const loose = new THREE.Vector3(); // the way a wrap faces
  const limbs = names.map((name) => ({ limb: limbOf(name), side: name.endsWith("L") ? -1 : 1 }));
  const hung: Limbs = { arm: 0, leg: 0, head: 0, side: 1 };
  const hangs = (joint: number, much: number): void => {
    const l = limbs[joint]; // (none: cloth)
    if (!l?.limb || !much) return;
    hung[l.limb] += much;
    if (l.limb !== "head") hung.side = l.side;
  };
  const gone = new Uint8Array(Math.max(...all.map((a) => a.m.n)));
  for (const [i, { p, m }] of all.entries()) {
    if (i === near.length) nearCount = idx.length;
    const { place, on } = hang(p, m, names);
    turn.getNormalMatrix(place);
    const looks = m.parts.map((part) => partLook(part));
    const row = m.moves ? faceRow(m) : 0;
    const slot = p.slot ? SLOTS.indexOf(p.slot) + 1 : 0;
    for (let c = 0, k = first; c < m.n; c++, k++) {
      v.fromArray(m.pos, c * 3);
      p.press?.(v, m.parts[m.sur[c * 3 + 2]].color);
      if (p.wrap) {
        const { from, to } = p.wrap;
        let onLimbs = 0;
        for (let j = 0; j < 4; j++) if (m.skin && m.skin[c * 8 + j] < names.length && limbOf(names[m.skin[c * 8 + j]])) onLimbs += m.skin[c * 8 + 4 + j];
        // (Straight edges: what's past them is folded back onto them.)
        gone[c] = m.parts[m.sur[c * 3 + 2]].color !== "skin" || onLimbs > 90 || v.y < from || v.y > to ? 1 : 0;
        const y = Math.max(from, Math.min(to, v.y));
        // It hangs smoothly from the chest: an oval, a little rounder than an egg.
        const up = (y - from) / (to - from);
        const [wide, deep] = [0.18 + 0.03 * up, 0.14 + 0.016 * up];
        const far = (Math.abs(v.x / wide) ** 2.4 + Math.abs(v.z / deep) ** 2.4) ** (1 / 2.4) || 1;
        const over = Math.max(1 / far, 1.04); // (never inside what it covers)
        v.set(v.x * over, y, v.z * over);
        loose.set(v.x / (wide * wide), 0, v.z / (deep * deep)).normalize();
      }
      if (p.cut) gone[c] = p.cut(v) ? 1 : 0;
      v.applyMatrix4(place);
      facing.set(m.nor[c * 3], m.nor[c * 3 + 1], m.nor[c * 3 + 2]).applyMatrix3(turn).normalize();
      if (p.wrap) facing.copy(loose);
      if (shape) {
        hung.arm = hung.leg = hung.head = 0;
        if (m.skin && on < 0) for (let j = 0; j < 4; j++) hangs(m.skin[c * 8 + j] < SKIN_JOINTS.length ? m.skin[c * 8 + j] : -1, m.skin[c * 8 + 4 + j] / 255);
        else hangs(on, 1);
        shape.apply(v, facing, hung);
      }
      v.toArray(pos, k * 3);
      nor[k * 4] = facing.x * 127;
      nor[k * 4 + 1] = facing.y * 127;
      nor[k * 4 + 2] = facing.z * 127;
      if (row) face[k * 2] = row + c;
      uv[k * 2] = m.uv[c * 2];
      uv[k * 2 + 1] = m.uv[c * 2 + 1];
      const look = p.wrap ? { role: ROLES.indexOf(p.wrap.role), kind: Pattern.Cloth, rgb: [0, 0, 0] } : looks[m.sur[c * 3 + 2]];
      what[k * 4] = look.role;
      what[k * 4 + 1] = look.kind;
      what[k * 4 + 2] = slot;
      what[k * 4 + 3] = m.sur[c * 3 + 1];
      tint[k * 4] = look.rgb[0];
      tint[k * 4 + 1] = look.rgb[1];
      tint[k * 4 + 2] = look.rgb[2];
      tint[k * 4 + 3] = m.sur[c * 3];
      if (m.skin && on < 0) {
        for (let j = 0; j < 4; j++) {
          const b = m.skin[c * 8 + j];
          joint[k * 4 + j] = b < SKIN_JOINTS.length ? b : b - SKIN_JOINTS.length + names.length; // (the skirt's points come last)
          weight[k * 4 + j] = m.skin[c * 8 + 4 + j];
        }
      } else {
        joint[k * 4] = on;
        weight[k * 4] = 255;
      }
    }
    const flip = place.determinant() < 0;
    for (let t = 0; t < m.idx.length; t += 3) {
      const [a, b, c] = [m.idx[t], m.idx[t + (flip ? 2 : 1)], m.idx[t + (flip ? 1 : 2)]];
      if ((p.cut || p.wrap) && (p.strict ? gone[a] || gone[b] || gone[c] : gone[a] && gone[b] && gone[c])) continue;
      idx.push(first + a, first + b, first + c);
    }
    first += m.n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute("aUv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aWhat", new THREE.BufferAttribute(what, 4));
  g.setAttribute("aTint", new THREE.BufferAttribute(tint, 4, true));
  g.setAttribute("aFace", new THREE.BufferAttribute(face, 2));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(joint, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4, true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  return { geometry: g, nearCount, count: idx.length };
}

// Where a part goes on a body standing straight, and the joint all of it hangs
// from (-1: its corners say).
function hang(p: FigurePart, m: Model, names: string[]): { place: THREE.Matrix4; on: number } {
  return { place: p.at ?? new THREE.Matrix4(), on: p.on ? names.indexOf(p.on) : m.skin ? -1 : names.indexOf("head") };
}

const c = new THREE.Color();
function partLook(part: Model["parts"][number]): { role: number; kind: number; rgb: [number, number, number] } {
  const role = Math.max(0, (ROLES as readonly string[]).indexOf(part.color));
  if (!role) c.set(part.color);
  const kind = (role === 1 && part.pattern === Pattern.Plain ? Pattern.Skin : part.pattern) + (part.glow ? GLOWS : 0);
  const byte = (x: number) => Math.round(Math.sqrt(x) * 255);
  return { role, kind, rgb: role ? [0, 0, 0] : [byte(c.r), byte(c.g), byte(c.b)] };
}

// ---- What it looks like ----

const VERTEX_TOP = /* glsl */ `
attribute vec4 aWhat, aTint;
attribute vec2 aUv;
uniform vec3 uPalette[${ROLES.length}];
uniform int uShown;
varying vec3 vTint, vStill, vStillN;
varying vec4 vWhat;`; // (what it's made of, openness, uv)

const VERTEX = /* glsl */ `
{
  int role = int(aWhat.x + 0.5);
  vTint = (role > 0 ? uPalette[role] : aTint.rgb * aTint.rgb) * (aWhat.w / 127.5);
  vStill = position;
  vStillN = normal;
  vWhat = vec4(aWhat.y, aTint.a, aUv);
  // Hidden: all of its corners in one spot, so there's nothing to draw.
  int slot = int(aWhat.z + 0.5);
  if (slot > 0 && ((uShown >> (slot - 1)) & 1) == 0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT_TOP = /* glsl */ `
varying vec3 vTint, vStill, vStillN;
varying vec4 vWhat;
#define OPENNESS vWhat.y
uniform sampler2D uNoise;
uniform vec3 uPalette[${ROLES.length}];
uniform vec2 uGaze;
uniform vec3 uIris, uIrisL;
uniform vec4 uMarks, uMarks2, uLipColor, uShadow;
uniform float uLips;
uniform vec3 uEyeAt;
uniform float uStubble;
float heldMetal = 0.0;
float heldGlow = 0.0;
float skinny = 0.0; // how much it's skin
float shiny = 0.0; // eyes, wet lips
float combed = 0.0; // hair

float blob(vec2 p, vec2 middle, vec2 size) {
  p = (p - middle) / size;
  return exp(-dot(p, p));
}

// How far p is from the line a-b.
float fromLine(vec2 p, vec2 a, vec2 b) {
  return length(p - mix(a, b, clamp(dot(p - a, b - a) / dot(b - a, b - a), 0.0, 1.0)));
}

// A face seen from the front, in meters from the middle of the head (+x is
// their own right). front: 1 there, 0 at the back of the head.
vec3 faceAt(vec2 p, vec3 c, float wide, float front) {
  float side = abs(p.x);
  // Warmer where the blood is: cheeks, nose, ears.
  float warm = blob(vec2(side, p.y), vec2(0.054, -0.048), vec2(0.024, 0.019)) * (0.30 + 0.75 * uMarks.x);
  warm += blob(p, vec2(0.0, -0.047), vec2(0.016, 0.013)) * (0.32 + 0.2 * uMarks.x);
  warm *= front;
  warm += 0.35 * smoothstep(0.112, 0.128, side);
  // Lips.
  float along = side / 0.0335;
  float line = -0.0985 + 0.0035 * along * along - 0.0016 * exp(-pow(p.x / 0.006, 2.0));
  float up = p.y - line;
  float full = max(0.0, 1.0 - along * along);
  float bow = 0.0085 * uLips * sqrt(full) * (0.92 - 0.16 * exp(-pow(p.x / 0.0055, 2.0)));
  float low = 0.0118 * uLips * pow(full, 0.65);
  float lips = up > 0.0 ? 1.0 - smoothstep(bow - 0.0022, bow + 0.0008, up) : 1.0 - smoothstep(low - 0.0035, low + 0.0006, -up);
  lips *= step(side, 0.0345) * front;
  vec3 blood = c * vec3(1.02, 0.66, 0.62) + vec3(0.012, 0.0, 0.0);
  c = mix(c, blood, clamp(warm, 0.0, 0.85));
  c = mix(c, c * vec3(0.90, 0.56, 0.55) + vec3(0.018, 0.002, 0.004), lips * 0.78);
  c = mix(c, uLipColor.rgb, lips * uLipColor.a * 0.82);
  shiny = lips * (0.35 + 0.3 * uLipColor.a);
  // The shade under the lower lip and beside the nose, a little deeper than the light makes it.
  c *= 1.0 - 0.10 * front * blob(p, vec2(0.0, -0.1175), vec2(0.016, 0.0035));
  float near = 1.0 - smoothstep(0.0009, 0.003, wide);
  if (uMarks.y > 0.0) {
    // Freckles: at most one to each little square, more of them near the nose.
    float where = front * min(1.0, blob(vec2(side, p.y), vec2(0.040, -0.040), vec2(0.030, 0.018)) * 1.25 + blob(p, vec2(0.0, -0.030), vec2(0.014, 0.016)));
    vec2 cell = floor(p / 0.0062);
    vec4 r = fract(sin(vec4(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)), dot(cell, vec2(73.16, 52.24)), dot(cell, vec2(27.17, 91.72)))) * 43758.5);
    float d = length(p / 0.0062 - cell - 0.25 - 0.5 * r.xy);
    float dot_ = (1.0 - smoothstep(0.10 + 0.16 * r.z, 0.24 + 0.16 * r.z, d)) * step(r.w, where * 1.15);
    c = mix(c, c * vec3(0.62, 0.43, 0.33), mix(where * 0.22, dot_ * 0.72, near) * uMarks.y);
  }
  c = mix(c, vec3(0.045, 0.022, 0.014), (1.0 - smoothstep(0.0013, 0.0021 + wide * 0.5, length(p - vec2(-0.038, -0.079)))) * uMarks.z * front);
  if (uMarks.w > 0.0) {
    // A scar, down over the brow and the cheek.
    vec2 a = vec2(-0.066, 0.040), b = vec2(-0.043, -0.052);
    float t = clamp(dot(p - a, b - a) / dot(b - a, b - a), 0.0, 1.0);
    float off = length(p - mix(a, b, t) - vec2(0.0022 * sin(t * 9.0), 0.0));
    float thick = 0.0021 * (1.0 - 0.75 * abs(t * 2.0 - 1.0)) + 0.0006;
    c = mix(c, c * vec3(0.98, 0.60, 0.58) + vec3(0.05, 0.02, 0.02), (1.0 - smoothstep(thick, thick + 0.0012 + wide * 0.5, off)) * uMarks.w * 0.85 * front);
  }
  if (uMarks2.x > 0.0) {
    // The famous one, on the forehead.
    vec2 q = p - vec2(-0.034, 0.064);
    float off = min(fromLine(q, vec2(0.0050, 0.0150), vec2(-0.0050, 0.0015)), min(fromLine(q, vec2(-0.0050, 0.0015), vec2(0.0055, 0.0005)), fromLine(q, vec2(0.0055, 0.0005), vec2(-0.0040, -0.0150))));
    c = mix(c, c * vec3(0.92, 0.42, 0.40) + vec3(0.05, 0.01, 0.01), (1.0 - smoothstep(0.0011, 0.0026 + wide * 0.5, off)) * uMarks2.x * front);
  }
  if (uMarks2.y > 0.0) {
    // Years of laughing: from the nose down past the mouth, and beside the eyes.
    vec2 q = vec2(side, p.y);
    float fold = abs(q.x - (0.0265 + 0.016 * smoothstep(-0.062, -0.106, q.y))) - 0.0002;
    float line_ = (1.0 - smoothstep(0.0004, 0.0024, fold)) * smoothstep(-0.112, -0.098, q.y) * smoothstep(-0.056, -0.068, q.y);
    for (int i = -1; i <= 1; i++) {
      float f = float(i);
      line_ = max(line_, 0.8 * (1.0 - smoothstep(0.0003, 0.0018, fromLine(q, vec2(0.0830, -0.006 + f * 0.0050), vec2(0.0960, -0.006 + f * 0.0105)))));
      line_ = max(line_, 0.55 * (1.0 - smoothstep(0.0003, 0.0022, abs(p.y - 0.062 - f * 0.0125 - 0.003 * cos(p.x * 60.0)))) * smoothstep(0.052, 0.030, side));
    }
    c *= 1.0 - vec3(0.34, 0.44, 0.46) * line_ * uMarks2.y * front;
  }
  if (uMarks2.w > 0.0) {
    // Two stripes on each cheek, in the color of the robe.
    vec2 q = vec2(side, p.y);
    float stripe = min(fromLine(q, vec2(0.040, -0.041), vec2(0.082, -0.031)), fromLine(q, vec2(0.042, -0.054), vec2(0.080, -0.046)));
    float rub = 0.75 + 0.5 * (texture2D(uNoise, p * 14.0).a - 0.4);
    c = mix(c, uPalette[4], (1.0 - smoothstep(0.0030, 0.0042 + wide * 0.5, stripe)) * clamp(rub, 0.0, 1.0) * uMarks2.w * front);
  }
  return c;
}

// Makeup round the eyes. p: from the middle of the head, as the face is now.
vec3 madeUp(vec3 c, vec3 p) {
  if (p.z > -0.06 || uShadow.a + uMarks2.z <= 0.0) return c;
  vec2 q = (vec2(abs(p.x), p.y) - uEyeAt.xy) / uEyeAt.z - vec2(0.0065, 0.0);
  float up = smoothstep(-0.004, 0.006, q.y);
  c = mix(c, uShadow.rgb, uShadow.a * 0.72 * up * (1.0 - smoothstep(0.55, 1.0, length(q / vec2(0.035, 0.032)))));
  if (uMarks2.z > 0.0) {
    float rim = length(q / vec2(0.0250, 0.0180));
    float wing = 1.0 - smoothstep(0.0012, 0.0024, fromLine(q, vec2(0.021, 0.005), vec2(0.035, 0.014)) + 0.0014 * smoothstep(0.021, 0.035, q.x));
    c = mix(c, vec3(0.012, 0.009, 0.012), uMarks2.z * 0.9 * max(wing, 1.0 - smoothstep(0.98, 1.10, rim)));
  }
  return c;
}

// Where a man's beard would grow: 0..1.
float jaw(vec2 p, vec3 still) {
  float side = abs(p.x);
  float edge = -0.060 + 0.62 * max(0.0, side - 0.058); // down the cheeks from the ears
  float beard = 1.0 - smoothstep(edge - 0.016, edge + 0.004, p.y);
  beard *= smoothstep(-0.178, -0.150, p.y) * smoothstep(0.045, 0.0, still.z);
  beard *= 1.0 - 0.75 * blob(p, vec2(0.0, -0.066), vec2(0.010, 0.010)); // the groove under the nose
  return beard;
}

// An eye: p is the way that spot of it looks.
vec3 eyeAt(vec2 p, vec3 uIris) {
  vec2 d = p - uGaze;
  float r = length(d);
  float w = max(fwidth(r), 0.012);
  float turn = atan(d.y, d.x);
  float rays = 0.5 + 0.5 * sin(turn * 23.0 + 2.0 * sin(turn * 7.0));
  vec3 iris = uIris * (0.55 + 1.15 * smoothstep(0.34, 0.16, r)) * (0.82 + 0.3 * rays);
  iris += uIris * 0.5 * smoothstep(0.1, -0.3, d.y); // light falls in from above and lands below
  iris *= 1.0 - 0.72 * smoothstep(0.30, 0.375, r);
  vec3 white = vec3(0.78, 0.755, 0.735) * (1.0 - 0.25 * smoothstep(0.45, 0.9, length(p)));
  vec3 c = mix(iris, white, smoothstep(0.375 - w, 0.375 + w, r));
  c = mix(vec3(0.006), c, smoothstep(0.155 - w, 0.155 + w, r));
  c *= 1.0 - 0.5 * smoothstep(0.12, 0.58, p.y); // in the shade of the lid
  float spark = 1.0 - smoothstep(0.045, 0.045 + w * 1.6, length(d - vec2(-0.13, 0.17)));
  return mix(c, vec3(1.6), spark * 0.9);
}`;

// (Ultra's light is stronger: pale skin would come out white.)
const paint = (fine: boolean) => /* glsl */ `
{
  int kind = int(vWhat.x + 0.5);
  if (kind >= ${GLOWS}) { kind -= ${GLOWS}; heldGlow = 1.0; }
  heldMetal = kind == ${Pattern.Metal} ? 1.0 : 0.0;
  vec3 tone = vTint;
  float open = 0.40 + 0.60 * OPENNESS;
  // Laid on from the side each spot mostly faces.
  vec3 flat_ = abs(vStillN);
  vec2 uv = flat_.y > 0.75 * max(flat_.x, flat_.z) + 0.2 ? vStill.xz : flat_.x > flat_.z ? vStill.zy : vStill.xy;
  if (kind == ${Pattern.Eye}) {
    tone = eyeAt(vWhat.zw, vStill.x < 0.0 ? uIrisL : uIris);
    shiny = 1.0;
  } else if (kind == ${Pattern.Face} || kind == ${Pattern.Skin}) {
    skinny = 1.0;
    ${fine ? "vec4 soft = texture2D(uNoise, uv * 1.4); tone *= 0.95 + 0.10 * soft.g; tone.gb *= 1.03 - 0.06 * texture2D(uNoise, uv * 0.6 + 0.4).g;" : ""}
    tone = madeUp(tone, vStill - vec3(0.0, ${HEAD_Y.toFixed(4)}, 0.0));
    if (kind == ${Pattern.Face}) {
      float wide = length(fwidth(vWhat.zw));
      tone = faceAt(vWhat.zw, tone, wide, smoothstep(0.0, -0.04, vStill.z));
      if (uStubble > 0.0) {
        float grain = texture2D(uNoise, vWhat.zw * 15.0).a;
        float beard = jaw(vWhat.zw, vStill) * (1.0 - shiny * 2.0);
        tone = mix(tone, uPalette[2] * 0.55, clamp(beard * uStubble * mix(0.40, smoothstep(0.40, 0.66, grain) * 0.52 + 0.18, 1.0 - smoothstep(0.0006, 0.0020, wide)), 0.0, 1.0));
      }
    }
  } else if (kind == ${Pattern.Hair}) {
    combed = 1.0;
    ${fine ? "vec2 strand = vWhat.zw; tone *= 0.60 + 0.38 * texture2D(uNoise, vec2(strand.x * 3.0, strand.y * 0.16)).a + 0.30 * texture2D(uNoise, vec2(strand.x * 0.9 + 0.3, strand.y * 0.1)).g;" : ""}
  } else if (kind == ${Pattern.Stubble}) {
    skinny = 0.6;
    float grain = texture2D(uNoise, vWhat.zw * 7.0).a;
    tone = mix(uPalette[1], tone * 0.8, 0.52 + 0.4 * (grain - 0.5));
  } else if (kind == ${Pattern.Cloth}) {
    ${fine ? CLOTH : ""}
  } else {
    ${fine ? `${PATTERNS.replace("diffuseColor.rgb *= shade;", "tone *= shade;")}` : ""}
  }
  // (Light gets into skin, and some of it comes out again in the creases, redder.)
  vec3 crease = skinny > 0.5 ? vec3(open * 0.72 + 0.28, open, open * 1.02 - 0.02) : vec3(open);
  diffuseColor.rgb = tone * (heldGlow > 0.5 ? vec3(1.0) : crease)${ultra() ? " * 0.82" : ""};
}`;

// Woven cloth, worn a little lighter where it's rubbed. (Threads only show
// from close by.)
const CLOTH = /* glsl */ `
    float wide = length(fwidth(uv));
    float close = 1.0 - smoothstep(0.0004, 0.0016, wide);
    float weave = sin(uv.x * 2600.0) * sin(uv.y * 2600.0);
    float worn = texture2D(uNoise, uv * 0.9).g;
    tone *= 0.93 + 0.13 * worn + (0.055 * weave + 0.10 * (texture2D(uNoise, uv * 5.0).a - 0.5)) * close;`;

// Skin, eyes and hair in the light.
const LIVING = /* glsl */ `
{
  vec3 see = normalize(vViewPosition);
  float edge = 1.0 - max(dot(see, normal), 0.0);
  if (skinny > 0.0) {
    // Where the light turns to shade, skin glows red.
    vec3 whole = diffuseColor.rgb + 0.004;
    float lit = dot(outgoingLight / whole, vec3(0.3, 0.59, 0.11));
    float turn = clamp(lit / 0.9, 0.0, 1.0);
    outgoingLight += diffuseColor.rgb * vec3(0.17, 0.035, 0.015) * skinny * turn * (1.0 - turn) * 4.0;
    outgoingLight += diffuseColor.rgb * vec3(0.30, 0.13, 0.09) * skinny * edge * edge * edge * min(lit, 1.0);
  }
  #if NUM_DIR_LIGHTS > 0
  vec3 halfway = normalize(see + directionalLights[0].direction);
  float shine = max(dot(normal, halfway), 0.0);
  vec3 sun = directionalLights[0].color * worldSpot.sun * smoothstep(-0.1, 0.3, dot(normal, directionalLights[0].direction));
  outgoingLight += sun * (skinny * 0.055 * pow(shine, 22.0) + shiny * (0.10 * pow(shine, 40.0) + 0.5 * pow(shine, 260.0)));
  outgoingLight += sun * (diffuseColor.rgb * 0.7 + 0.02) * combed * pow(shine, 16.0);
  #endif
}
`;
