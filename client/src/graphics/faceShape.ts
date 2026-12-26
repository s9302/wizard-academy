// Faces of different shapes, all bent from the one head in people.pack: a wider
// jaw, a longer chin, fuller cheeks, another nose. Beards are bent along with
// it. The eyes, the brows and the top of the head stay where they are, so
// glasses, hats and hair fit everybody.
//
// (In meters from the middle of the head: y up, the nose toward -z, the eyes
// at y = 0, the mouth at -0.1, the chin at about -0.155.)

import type * as THREE from "three";
import type { Shape } from "../../../shared/src/appearance.ts";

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

const smooth = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const bump = (x: number, middle: number, wide: number): number => Math.exp(-(((x - middle) / wide) ** 2));

export function bendFace(shape: Shape): ((v: THREE.Vector3) => void) | undefined {
  const b = BENDS[shape];
  if (!b || shape === "classic") return undefined;
  const { jaw = 0, cheek = 0, chin = 0, point = 0, nose = 0, bridge = 0, tip = 0 } = b;
  return (v) => {
    const { x, y, z } = v;
    const neck = smooth((y + 0.2) / 0.035); // 0 below the chin
    const front = smooth((0.02 - z) / 0.07); // 0 behind the ears
    const face = neck * front;
    if (face <= 0) return;
    // The nose: what sticks out of the face, under the glasses.
    const n = smooth((-0.136 - z) / 0.018) * smooth((0.034 - Math.abs(x)) / 0.014) * smooth((-0.012 - y) / 0.02) * smooth((y + 0.077) / 0.012);
    v.z += (z + 0.136) * nose * n;
    v.y += tip * n;
    const wider = jaw * smooth((-0.045 - y) / 0.05) + cheek * bump(y, -0.045, 0.03) + point * smooth((-0.118 - y) / 0.03);
    v.x *= 1 + face * wider * (1 - n) + bridge * n;
    v.y -= chin * face * smooth((-0.055 - y) / 0.09);
  };
}
