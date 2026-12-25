// Things that light up on their own: brighter than white in Ultra, where they
// bloom.

import * as THREE from "three";
import { quality } from "../quality.ts";

export const glowMat = (color: string, k = 2.2): THREE.MeshBasicMaterial => {
  const m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  if (quality() === "ultra") m.color.multiplyScalar(k);
  return m;
};
