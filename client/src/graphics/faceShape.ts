// Faces of different shapes, all bent from the one head in people.pack: a wider
// jaw, a longer chin, fuller cheeks, another nose. First the shape someone
// chose, then whatever they changed with the Wardrobe's sliders (Sculpt).
// Beards are bent along with it. The top of the head stays where it is, so
// hats and hair fit everybody.
//
// (In meters from the middle of the head: y up, the nose toward -z, the eyes
// at y = 0, the mouth at -0.1, the chin at about -0.155.)

import * as THREE from "three";
import type { Sculpt, SculptId, Shape } from "../../../shared/src/appearance.ts";

// jaw, cheek: how much wider (0.1: a tenth); chin: longer (m); point: the chin
// alone, narrower or wider; nose: how much further out; bridge: how much wider;
// tip: up (m).
type Bend = { jaw?: number; cheek?: number; chin?: number; point?: number; nose?: number; bridge?: number; tip?: number };
const BENDS: Record<Shape, Bend> = {
  classic: {},
  round: { jaw: 0.09, cheek: 0.08, chin: -0.009, point: 0.1, nose: -0.1, bridge: 0.12 },
  long: { jaw: -0.07, cheek: -0.05, chin: 0.017, nose: 0.2, tip: -0.002 },
  square: { jaw: 0.15, cheek: 0.01, chin: 0.005, point: 0.26, bridge: 0.12 },
  heart: { jaw: -0.1, cheek: 0.06, chin: 0.002, point: -0.2, nose: -0.08, bridge: -0.1, tip: 0.002 },
  narrow: { jaw: -0.13, cheek: -0.07, chin: 0.009, point: -0.12, nose: 0.14, bridge: -0.16 },
  button: { jaw: 0.02, cheek: 0.05, chin: -0.005, nose: -0.3, bridge: 0.06, tip: 0.005 },
  strong: { jaw: 0.05, cheek: -0.03, chin: 0.008, point: 0.1, nose: 0.42, bridge: 0.2, tip: -0.004 },
};
// A slider all the way to the right (to the left: as much the other way), and
// how far shape and slider go together.
const REACH: Record<Exclude<keyof Bend, "chin">, [SculptId, number, number, number]> = {
  jaw: ["jaw", 0.14, -0.2, 0.22],
  cheek: ["cheeks", 0.09, -0.12, 0.13],
  point: ["chinWide", 0.26, -0.34, 0.4],
  nose: ["nose", 0.45, -0.45, 0.75],
  bridge: ["noseWide", 0.3, -0.35, 0.42],
  tip: ["noseTip", 0.008, -0.0065, 0.011],
};

const smooth = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const bump = (x: number, middle: number, wide: number): number => Math.exp(-(((x - middle) / wide) ** 2));
const clamp = (x: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, x));

// Moves a corner; color: what it's painted with ("hair": a brow).
export type FaceBend = (v: THREE.Vector3, color?: string) => void;

// What happens to an eye, all of it alike: ball, lids and the skin around.
export type EyeBend = { size: number; at: THREE.Vector3; tilt: number };
export function bendEyes(sculpt: Sculpt | undefined, eye: readonly number[]): EyeBend {
  const s = (id: SculptId) => (sculpt?.[id] ?? 0) / 100;
  return {
    size: 1 + s("eyeSize") * (s("eyeSize") > 0 ? 0.2 : 0.24),
    at: new THREE.Vector3(eye[0] + s("eyeApart") * 0.0065, eye[1] + s("eyeHigh") * 0.008, eye[2]),
    tilt: s("eyeTilt") * 0.3,
  };
}

const EYE_REACH = [0.043, 0.08]; // (m) this near its middle the skin goes with an eye; this far off it stays

// eye: the middle of the right one, as it's stored.
export function bendFace(shape: Shape, sculpt: Sculpt | undefined, eye: readonly number[]): FaceBend | undefined {
  const base = BENDS[shape] ?? {};
  const on = !!sculpt && Object.keys(sculpt).length > 0;
  if (!on && (shape === "classic" || !BENDS[shape])) return undefined;
  const s = (id: SculptId) => (sculpt?.[id] ?? 0) / 100;
  const total = (k: keyof typeof REACH): number => {
    const [id, far, least, most] = REACH[k];
    return s(id) ? clamp((base[k] ?? 0) + s(id) * far, least, most) : (base[k] ?? 0);
  };
  const chin = base.chin ?? 0;
  const longer = s("chin") * (s("chin") > 0 ? 0.02 : 0.014);
  const [jaw, cheek, point, nose, bridge, tip] = (["jaw", "cheek", "point", "nose", "bridge", "tip"] as const).map(total);
  const [ears, earPoint, noseBridge, mouthWide, mouthHigh, lips] = (["ears", "earPoint", "noseBridge", "mouthWide", "mouthHigh", "lips"] as const).map(s);
  const [browThick, browHigh, browTilt] = (["browThick", "browHigh", "browTilt"] as const).map(s);
  const eyes = bendEyes(sculpt, eye);
  const eyesMove = eyes.size !== 1 || eyes.tilt !== 0 || eyes.at.x !== eye[0] || eyes.at.y !== eye[1];
  const [c, sn] = [Math.cos(eyes.tilt), Math.sin(eyes.tilt)];

  return (v, color) => {
    if (color === "hair" && v.y > 0 && v.z < -0.05 && (browThick || browHigh || browTilt)) {
      // A brow: about the line through its middle (brow_at in models/people.py).
      const side = Math.abs(v.x);
      const middle = 0.0205 + 0.0095 * Math.sin(Math.PI * clamp(0.18 + 0.72 * ((side - 0.017) / 0.057), 0, 1));
      const up = browHigh * 0.010 + browTilt * 0.24 * (side - 0.045);
      v.y = middle + (v.y - middle) * (1 + browThick * (browThick > 0 ? 0.85 : 0.6)) + up;
      v.z += up * 0.22; // (the forehead leans back)
      v.z -= 0.0012 * Math.max(0, browThick);
    }
    if (eyesMove) {
      const side = v.x < 0 ? -1 : 1;
      const [x, y, z] = [v.x * side - eye[0], v.y - eye[1], v.z - eye[2]];
      const w = 1 - smooth((Math.hypot(x, y, z) - EYE_REACH[0]) / (EYE_REACH[1] - EYE_REACH[0]));
      if (w > 0) {
        const k = eyes.size;
        v.x += (eyes.at.x + (x * c - y * sn) * k - eye[0] - x) * w * side;
        v.y += (eyes.at.y + (x * sn + y * c) * k - eye[1] - y) * w;
        v.z += z * (k - 1) * w;
      }
    }
    const { x, y, z } = v;
    if (ears || earPoint) {
      const side = x < 0 ? -1 : 1;
      const ear = smooth((x * side - 0.103) / 0.012) * smooth((y + 0.099) / 0.02) * smooth((0.047 - y) / 0.02) * smooth((z + 0.06) / 0.02);
      if (ear > 0) {
        const big = 1 + ears * (ears > 0 ? 0.42 : 0.3);
        // (From the lobe up, so earrings hang where they did.)
        v.x += side * (x * side - 0.106) * (big - 1) * ear;
        v.y += (y + 0.055) * (big - 1) * ear;
        v.z += (z - 0.005) * (big - 1) * ear;
        const high = smooth((y + 0.035) / 0.055);
        if (earPoint > 0) {
          v.y += earPoint * 0.04 * high * high * ear;
          v.z += (0.022 - v.z) * earPoint * 0.62 * high * ear;
          v.x += side * earPoint * 0.012 * high * ear;
        } else v.y += earPoint * 0.012 * high * ear;
      }
    }
    const neck = smooth((y + 0.2) / 0.035); // 0 below the chin
    const front = smooth((0.02 - z) / 0.07); // 0 behind the ears
    const face = neck * front;
    if (face <= 0) return;
    // The nose: what sticks out of the face, under the glasses.
    const n = smooth((-0.136 - z) / 0.018) * smooth((0.034 - Math.abs(x)) / 0.014) * smooth((-0.012 - y) / 0.02) * smooth((y + 0.077) / 0.012);
    v.z += (z + 0.136) * nose * n;
    v.y += tip * n;
    if (noseBridge) v.z -= noseBridge * 0.0068 * bump(y, -0.026, 0.017) * bump(x, 0, 0.013) * smooth((-0.11 - z) / 0.02);
    const wider = jaw * smooth((-0.045 - y) / 0.05) + cheek * bump(y, -0.045, 0.03) + point * smooth((-0.118 - y) / 0.03);
    v.x *= 1 + face * wider * (1 - n) + bridge * n;
    v.y -= chin * face * smooth((-0.055 - y) / 0.09);
    v.y -= longer * face * smooth((-0.119 - y) / 0.035); // (under the lips, or they'd come apart)
    if (mouthWide || mouthHigh || lips) {
      const near = bump(y, -0.101, 0.022) * smooth((-0.085 - z) / 0.03) * (1 - n);
      v.x *= 1 + mouthWide * 0.24 * near * smooth((0.075 - Math.abs(x)) / 0.045);
      v.y += mouthHigh * 0.006 * near * smooth((0.06 - Math.abs(x)) / 0.03);
      const lip = bump(y, -0.0925, 0.0065) + bump(y, -0.1115, 0.008); // (the mouth is stored a little open)
      v.z -= lips * 0.0065 * lip * smooth((0.034 - Math.abs(x)) / 0.02) * smooth((-0.12 - z) / 0.015);
    }
  };
}

// The beards that aren't models of their own: the full one, trimmed to the
// chin, or grown down to the chest.
export function trimBeard(v: THREE.Vector3): void {
  // What's shaved off goes to one spot behind the chin.
  if (Math.abs(v.x) > 0.036) return void v.set(0, -0.12, -0.1);
  v.x *= 1 - 0.4 * smooth((-0.16 - v.y) / 0.07);
  if (v.y < -0.17) v.y = -0.17 + (v.y + 0.17) * 0.75;
}
export const trimmed = (v: THREE.Vector3): boolean => Math.abs(v.x) < 1e-6 && v.z > -0.105;

export function growBeard(v: THREE.Vector3): void {
  const down = Math.max(0, -0.165 - v.y);
  if (!down) return;
  v.y = -0.165 - down * 3.1;
  v.z -= 0.034 * smooth(down / 0.05);
  v.x *= 1 - 0.3 * smooth((down - 0.03) / 0.06);
}
