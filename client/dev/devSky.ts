// A sky for the viewers in this folder: late morning, and time stands still.

import * as THREE from "three";
import type { Level } from "../../shared/src/levels/types.ts";
import { Sky, type SkyStyle } from "../src/Sky.ts";

export function devSky(scene: THREE.Scene, style: SkyStyle): Sky {
  const sky = new Sky(scene, scene, { skyStyle: style } as Level, true, 0);
  sky.pinned = 11;
  sky.update(new THREE.PerspectiveCamera(), 0, 0);
  return sky;
}
