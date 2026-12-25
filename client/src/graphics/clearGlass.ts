// Glass you can see through: the houses' great hourglasses, the greenhouse,
// the windows of Ravenhand's common room. A level's glass is one mesh.
//
// Game-dev note: real glass bends and mirrors what's around it, which costs a
// lot to work out. What tells your eye "glass" is mostly this: you see right
// through where you look at it straight on, less and less toward its edges
// (they mirror the sky), and there's a bright streak where a window or the sun
// is reflected. That's a few lines of shader.

import * as THREE from "three";
import type { Model } from "./models.ts";

export const CLEAR = 4; // the kind of glass this draws (GLASS in models.ts)

export class ClearBatch {
  private pos: number[] = [];
  private nor: number[] = [];
  private idx: number[] = [];

  // The clear parts of a Blender model.
  model(m: Model, matrix: THREE.Matrix4): void {
    if (!m.parts.some((p) => p.glass === CLEAR)) return;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const v = new THREE.Vector3();
    const seen = new Map<number, number>();
    for (let i = 0; i < m.idx.length; i++) {
      const a = m.idx[i];
      if (m.parts[m.sur[a * 3 + 2]].glass !== CLEAR) continue;
      let id = seen.get(a);
      if (id === undefined) {
        id = this.pos.length / 3;
        seen.set(a, id);
        v.fromArray(m.pos, a * 3).applyMatrix4(matrix);
        this.pos.push(v.x, v.y, v.z);
        v.set(m.nor[a * 3], m.nor[a * 3 + 1], m.nor[a * 3 + 2]).applyMatrix3(nm).normalize();
        this.nor.push(v.x, v.y, v.z);
      }
      this.idx.push(id);
    }
  }

  build(parent: THREE.Object3D, sunDir: THREE.Vector3, sky: THREE.Color): void {
    if (!this.idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setIndex(this.idx);
    const mesh = new THREE.Mesh(g, clearMaterial(sunDir, sky));
    mesh.name = "clear glass";
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 2; // over water and the like
    parent.add(mesh);
    this.pos = [];
    this.nor = [];
    this.idx = [];
  }
}

function clearMaterial(sunDir: THREE.Vector3, sky: THREE.Color): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { sky: { value: sky.clone() }, sunDir: { value: sunDir.clone().normalize() } }]),
    vertexShader: /* glsl */ `
      varying vec3 vWorld, vNormal;
      #include <fog_pars_vertex>
      void main() {
        vWorld = position;
        vNormal = normal;
        vec4 mvPosition = viewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sky, sunDir;
      varying vec3 vWorld, vNormal;
      #include <fog_pars_fragment>
      void main() {
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 n = normalize(vNormal);
        if (dot(n, v) < 0.0) n = -n;
        float edge = pow(1.0 - dot(n, v), 2.6);
        vec3 r = reflect(-v, n);
        // What it mirrors: the sky above, dim stone below.
        vec3 col = mix(vec3(0.2, 0.19, 0.26), sky * 1.1 + 0.12, smoothstep(-0.25, 0.6, r.y));
        // The streaks: the sun, and a tall bright window that's always about.
        float streak = pow(max(dot(r, sunDir), 0.0), 260.0) + 0.55 * pow(max(dot(r, normalize(vec3(-0.5, 0.35, 0.8))), 0.0), 70.0);
        gl_FragColor = vec4(col + streak, clamp(0.055 + 0.62 * edge + streak * 0.8, 0.0, 1.0));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
