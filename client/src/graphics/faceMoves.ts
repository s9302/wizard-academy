// How faces move. Everyone has the same head (models/people.py), and with it
// comes a table: for each of its corners, how far each "shape" (the jaw
// dropping, a brow going up, lips pressed together...) moves it. A face is a
// few numbers, how much of each shape, and the graphics card adds them up.
//
// Game-dev note: these are usually called morph targets or blend shapes, and
// three.js has them built in, but it would keep a table for every person's
// whole body. Ours holds only faces, and there's one of it for everybody.

import * as THREE from "three";
import { type Model, model } from "./models.ts";

// In the order of SHAPES in models/lib/head.py. All but the last three can
// differ from one side of the face to the other.
export const SHAPES = ["out", "up", "open", "part", "cheek", "brow", "tilt", "pucker", "press", "tuck"] as const;
export type Shape = (typeof SHAPES)[number];
export const FACE_NUMBERS = SHAPES.length * 2; // each: their right side, their left

const WIDE = 100; // corners side by side in the table (each takes 2 texels a shape)
const PARTS = ["head", "hair_beard", "hair_mustache"];

type Table = { texture: THREE.DataTexture; first: Map<Model, number> };
let table: Table | null = null;

function build(): Table {
  const models = PARTS.flatMap((name) => {
    const m = model(name);
    return m.far ? [m, m.far] : [m];
  });
  const first = new Map<Model, number>();
  let rows = 1; // (0: a corner that doesn't move)
  for (const m of models) {
    first.set(m, rows);
    rows += m.n;
  }
  const wide = WIDE * SHAPES.length * 2;
  const high = Math.ceil(rows / WIDE);
  const data = new Float32Array(wide * high * 4);
  for (const m of models) {
    const { by, far, names } = m.moves!;
    if (names.join() !== SHAPES.join()) throw new Error("people.pack has other face shapes: build it again");
    const per = SHAPES.length * 6;
    for (let c = 0; c < m.n; c++) {
      const at = first.get(m)! + c;
      const to = (Math.floor(at / WIDE) * wide + (at % WIDE) * SHAPES.length * 2) * 4;
      for (let s = 0; s < SHAPES.length; s++) {
        for (let k = 0; k < 3; k++) {
          data[to + s * 8 + k] = (by[c * per + s * 6 + k] / 127) * far;
          data[to + s * 8 + 4 + k] = (by[c * per + s * 6 + 3 + k] / 127) * 2;
        }
      }
    }
  }
  const texture = new THREE.DataTexture(data, wide, high, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  return { texture, first };
}

export const faceTable = (): THREE.DataTexture => (table ??= build()).texture;

// Where a model's corners start in the table (0: it isn't part of a face).
export const faceRow = (m: Model): number => (table ??= build()).first.get(m) ?? 0;

export const FACE_VERTEX_TOP = /* glsl */ `
attribute vec2 aFace;
uniform highp sampler2D uFaceTable;
uniform vec2 uFace[${SHAPES.length}];`;

// Before the skeleton bends it: `faceMove` and `faceTurn`.
export const FACE_VERTEX = /* glsl */ `
vec3 faceMove = vec3(0.0), faceTurn = vec3(0.0);
if (aFace.x > 0.5) {
  int row = int(aFace.x + 0.5);
  ivec2 at = ivec2((row % ${WIDE}) * ${SHAPES.length * 2}, row / ${WIDE});
  float left = 0.5 - 0.5 * clamp(position.x / 0.012, -1.0, 1.0); // (+x is their own right)
  for (int s = 0; s < ${SHAPES.length}; s++) {
    float much = mix(uFace[s].x, uFace[s].y, left);
    if (much == 0.0) continue;
    faceMove += much * texelFetch(uFaceTable, at + ivec2(s * 2, 0), 0).xyz;
    faceTurn += much * texelFetch(uFaceTable, at + ivec2(s * 2 + 1, 0), 0).xyz;
  }
}`;
