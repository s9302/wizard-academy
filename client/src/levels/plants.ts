// Trees, bushes and rocks: a few models of each (models/nature.py), told apart
// by how they're turned, their size and a slightly different green.

import * as THREE from "three";
import { model } from "../graphics/models.ts";
import type { LevelParts } from "./parts.ts";
import { PALETTE } from "./palette.ts";

const KINDS = {
  tree: ["tree1", "tree2", "tree3"],
  pine: ["pine1", "pine2"],
  tallPine: ["tallPine1", "tallPine2"], // in a wood: bare below, all its boughs up in the light
  bush: ["bush1", "bush2"],
  rock: ["rock1", "rock2", "rock3"],
};

// Numbers that go with a spot (0..1): the same tree stands in the same place,
// turned the same way, every visit.
const chance = (x: number, z: number, i: number): number => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + i * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

function vary(color: string, by: number): string {
  const c = new THREE.Color(color);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return "#" + c.setHSL(hsl.h + by * 0.015, hsl.s, Math.min(1, Math.max(0, hsl.l + by * 0.05))).getHexString();
}

// One of a kind, standing at (x, y, z). leaf: its green.
export function plant(parts: LevelParts, kind: keyof typeof KINDS, x: number, y: number, z: number, scale: number, leaf?: string): void {
  const names = KINDS[kind];
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), chance(x, z, 1) * Math.PI * 2),
    new THREE.Vector3(scale, scale * (0.94 + chance(x, z, 2) * 0.12), scale),
  );
  parts.still.model(model(names[Math.floor(chance(x, z, 0) * names.length)]), matrix, leaf ? { ...PALETTE, leaf: vary(leaf, chance(x, z, 3) * 2 - 1) } : PALETTE);
}
