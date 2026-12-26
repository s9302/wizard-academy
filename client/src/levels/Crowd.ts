// The people in the stands: a thousand of them, so they're one simple shape on
// the graphics card and a list of where they stand ("instancing"). Each shifts
// about in their own time, and when somebody scores they jump and throw up
// their arms; all of that is worked out in the shader.

import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Spectator } from "../../../shared/src/levels/types.ts";
import { chance } from "../graphics/solid.ts";
import { withWorldLight } from "../graphics/worldLight.ts";
import { quality } from "../quality.ts";

const excited = { value: 0 }; // 0..1
const clock = { value: 0 };
let left = 0; // s

export function cheer(seconds: number): void {
  left = Math.max(left, seconds);
}

// What a corner belongs to: its color comes from there.
const [ROBE, SKIN, HAIR, SCARF, STRIPE] = [0, 1, 2, 3, 4];

// A person in a robe, 1.6 m tall, facing +z. aOf: what a corner belongs to,
// and which arm it's on (-1, 1; 0: neither).
function person(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, of: number, arm = 0) => {
    const n = g.getAttribute("position").count;
    g.setAttribute("aOf", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [of, arm]).flat(), 2));
    g.deleteAttribute("uv");
    parts.push(g);
  };
  add(new THREE.CylinderGeometry(0.15, 0.27, 1.2, 7, 1, true).scale(1.15, 1, 0.8).translate(0, 0.62, 0), ROBE);
  add(new THREE.SphereGeometry(0.2, 7, 3, 0, 6.29, 0, 1.6).scale(1.05, 0.55, 0.75).translate(0, 1.2, 0), ROBE);
  add(new THREE.SphereGeometry(0.135, 8, 6).scale(0.92, 1.12, 1).translate(0, 1.44, 0.01), SKIN);
  add(new THREE.SphereGeometry(0.155, 8, 4, 0, 6.29, 0, 1.75).rotateX(-0.45).translate(0, 1.47, -0.015), HAIR);
  add(new THREE.TorusGeometry(0.135, 0.055, 5, 9).rotateX(Math.PI / 2).translate(0, 1.27, 0.01), SCARF);
  for (const [y, of] of [[1.13, SCARF], [0.99, STRIPE], [0.85, SCARF]]) add(new THREE.BoxGeometry(0.11, 0.14, 0.03).translate(0.07, y, 0.19), of);
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.055, 0.085, 0.52, 5, 1, true).translate(s * 0.24, 0.93, 0.02), ROBE, s);
    add(new THREE.SphereGeometry(0.055, 5, 3).translate(s * 0.24, 0.65, 0.02), SKIN, s);
  }
  return mergeGeometries(parts)!;
}

const SKINS = ["#f0c9a8", "#dba67c", "#b97f56", "#8a5a3a", "#5f3d29", "#f4d6bc"];
const HAIRS = ["#2a1d16", "#4a3020", "#7a4a26", "#b5803e", "#d8b56a", "#96371c", "#1a1718", "#8b8790"];

export class Crowd {
  constructor(parent: THREE.Object3D, people: Spectator[]) {
    const rand = chance(5, 9, 2);
    const here = quality() === "low" ? people.filter((_, i) => i % 2) : people;
    const n = here.length;
    const g = person();
    const data = { aScarf: new Float32Array(n * 3), aTrim: new Float32Array(n * 3), aSkin: new Float32Array(n * 3), aHair: new Float32Array(n * 3), aOdd: new Float32Array(n) };
    const material = new THREE.MeshLambertMaterial();
    material.onBeforeCompile = (s) => {
      withWorldLight(s);
      s.uniforms.uExcited = excited;
      s.uniforms.uClock = clock;
      s.vertexShader = s.vertexShader
        .replace("#include <common>", /* glsl */ `#include <common>
          uniform float uExcited, uClock;
          attribute vec2 aOf;
          attribute vec3 aScarf, aTrim, aSkin, aHair;
          attribute float aOdd;
          varying vec3 vOwn;
          // How far an arm is raised (radians): now and then one, all of them at a goal.
          float raised() {
            float wave = smoothstep(0.93, 1.0, sin(uClock * 0.45 + aOdd * 57.0 + aOf.y));
            float up = max(wave, uExcited * smoothstep(0.0, 0.25, uExcited - aOdd * 0.3));
            return up * (2.55 + 0.3 * sin(uClock * 9.0 + aOdd * 40.0 + aOf.y));
          }
          mat2 turned(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }`)
        .replace("#include <beginnormal_vertex>", /* glsl */ `#include <beginnormal_vertex>
          if (aOf.y != 0.0) objectNormal.xy = turned(raised() * aOf.y) * objectNormal.xy;`)
        .replace("#include <begin_vertex>", /* glsl */ `#include <begin_vertex>
          if (aOf.y != 0.0) {
            vec2 shoulder = vec2(aOf.y * 0.2, 1.17);
            transformed.xy = turned(raised() * aOf.y) * (transformed.xy - shoulder) + shoulder;
          }
          transformed.x += 0.035 * transformed.y * sin(uClock * (0.8 + aOdd) + aOdd * 40.0);
          transformed.y += uExcited * 0.28 * abs(sin(uClock * (5.5 + aOdd * 2.0) + aOdd * 30.0));
          // (Black robes, but plenty have come in their house's color, and a few in its other one.)
          vOwn = aOf.x < 0.5 ? (aOdd < 0.42 ? aScarf * 0.85 : aOdd < 0.56 ? aTrim * 0.8 : vec3(0.022, 0.02, 0.028)) : aOf.x < 1.5 ? aSkin : aOf.x < 2.5 ? aHair : aOf.x < 3.5 ? aScarf : aTrim;`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vOwn;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb = vOwn;");
    };
    const mesh = new THREE.InstancedMesh(g, material, n);
    const [m, q, up, c] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Color()];
    here.forEach((p, i) => {
      const k = 0.92 + rand() * 0.2;
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(...p.pos), q.setFromAxisAngle(up, p.yaw), new THREE.Vector3(k, k, k)));
      c.set(p.color).toArray(data.aScarf, i * 3);
      c.set(p.trim).toArray(data.aTrim, i * 3);
      c.set(SKINS[Math.floor(rand() * SKINS.length)]).toArray(data.aSkin, i * 3);
      c.set(HAIRS[Math.floor(rand() * HAIRS.length)]).toArray(data.aHair, i * 3);
      data.aOdd[i] = rand();
    });
    for (const [name, a] of Object.entries(data)) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, a.length / n));
    mesh.name = "crowd";
    mesh.frustumCulled = false; // (they're all round you)
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    parent.add(mesh);
    left = excited.value = 0;
  }

  update(t: number, dt: number): void {
    clock.value = t % 3600;
    left = Math.max(0, left - dt);
    excited.value += ((left > 0 ? 1 : 0) - excited.value) * Math.min(1, dt * (left > 0 ? 5 : 1.2));
  }
}
