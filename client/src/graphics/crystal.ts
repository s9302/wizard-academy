// Magic crystals: cut six-sided, lit from within, their facets catching the
// light as they turn.

import * as THREE from "three";
import { quality } from "../quality.ts";

let shape: THREE.BufferGeometry | null = null;

// A crystal 2 units tall and about 1.1 across, every facet flat.
export function crystalShape(): THREE.BufferGeometry {
  if (!shape) {
    const side = [[0, -1], [0.3, -0.62], [0.52, -0.05], [0.5, 0.3], [0.26, 0.72], [0, 1]].map(([r, y]) => new THREE.Vector2(r, y));
    shape = new THREE.LatheGeometry(side, 6).toNonIndexed();
    shape.computeVertexNormals();
    shape.userData.shared = true;
  }
  return shape;
}

// One material per color (they're all the same shader).
export function crystalMaterial(color: THREE.ColorRepresentation, strength = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    fog: true,
    toneMapped: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(color) }, strength: { value: strength * (quality() === "ultra" ? 1.7 : 1) } }]),
    vertexShader: /* glsl */ `
      varying vec3 vN, vP, vL;
      #include <fog_pars_vertex>
      void main() {
        vL = position;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vP = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 color;
      uniform float strength;
      varying vec3 vN, vP, vL;
      #include <fog_pars_fragment>
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vP);
        float face = max(dot(n, v), 0.0);
        float rim = pow(1.0 - face, 2.5);
        // Each facet picks up a different part of the sky, and sparkles as it
        // comes round to you.
        float sky = 0.5 + 0.5 * dot(n, normalize(vec3(0.4, 0.8, 0.3)));
        float glint = pow(max(dot(reflect(-v, n), normalize(vec3(0.5, 0.75, 0.4))), 0.0), 24.0);
        // Light gathers in its heart.
        float heart = 1.0 - smoothstep(0.0, 0.9, length(cross(vL - vec3(0.0, 0.1, 0.0), normalize(vec3(0.2, 1.0, 0.1)))) + abs(vL.y) * 0.4);
        vec3 c = color * (0.34 + 0.62 * sky) + mix(color, vec3(1.0), 0.45) * (rim * 0.75 + heart * 0.5) + vec3(1.0) * glint * 0.9;
        gl_FragColor = vec4(c * strength, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}
