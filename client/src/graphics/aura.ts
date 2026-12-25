// Flames licking off somebody: "It" in a game of tag, and the cursed.
//
// It's their own body drawn a few times more, each time a little bigger, and
// only the side of it that faces away from you. So all you see is what shows
// around the edges of the real one, and it bends as they do. Every layer is
// thin and see-through, and the further out it is, the more of it is missing:
// what's left of the outer ones are the tips of the flames.

import * as THREE from "three";
import { quality, ultra } from "../quality.ts";
import { magicTime } from "./magic.ts";
import { noiseTexture } from "./noiseTexture.ts";

export type Aura = THREE.SkinnedMesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;

const VERTEX = /* glsl */ `
attribute vec4 aWhat;
uniform int uShown;
uniform float layers;
varying vec3 vN, vW;
varying float vOut;
#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 w = modelMatrix * vec4(transformed, 1.0);
  vN = normalize(mat3(modelMatrix) * objectNormal);
  vOut = (float(gl_InstanceID) + 1.0) / layers; // 0 on the body, 1 the outermost layer
  // Thicker from afar, so you can still tell who it is. Flames rise.
  float thick = 0.07 + 0.011 * distance(cameraPosition, w.xyz);
  w.xyz += vN * thick * vOut;
  w.y += thick * 1.7 * vOut * vOut * smoothstep(-0.9, 0.5, vN.y);
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  int slot = int(aWhat.z + 0.5);
  if (slot > 0 && ((uShown >> (slot - 1)) & 1) == 0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
uniform vec3 color;
uniform float boost;
uniform float layers;
uniform float time;
uniform sampler2D uNoise;
varying vec3 vN, vW;
varying float vOut;
#include <fog_pars_fragment>
void main() {
  float facing = abs(dot(normalize(vN), normalize(cameraPosition - vW))); // gone at its own edge
  vec2 at = vec2((vW.x + vW.z * 0.8) * 0.16, vW.y * 0.075 - time * 0.12);
  float flow = texture2D(uNoise, at).g * 0.7 + texture2D(uNoise, at * 2.3 + vec2(0.37, -time * 0.1)).g * 0.3;
  float lick = smoothstep(vOut * 0.5 - 0.06, vOut * 0.5 + 0.2, flow - 0.14);
  float a = smoothstep(0.0, 0.5, facing) * lick * mix(0.48, 0.30, vOut) * 5.0 / layers;
  #ifdef USE_FOG
  a *= 1.0 - 0.75 * smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  // Hottest against the body.
  vec3 c = mix(mix(color, vec3(1.0, 0.86, 0.4), 0.5), color, smoothstep(0.1, 0.7, vOut));
  gl_FragColor = vec4(linearToOutputTexel(vec4(c * boost, 1.0)).rgb * a, a * 0.8);
}`;

// body: whose it is. shown: which of their hands show (figure.ts). from, count:
// the triangles of the simpler body for afar, which will do.
export function aura(body: THREE.SkinnedMesh, shown: { value: number }, from: number, count: number): Aura {
  const layers = quality() === "low" ? 3 : 5;
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.attributes = body.geometry.attributes;
  geometry.index = body.geometry.index;
  geometry.instanceCount = layers;
  geometry.setDrawRange(from, count);
  const material = new THREE.ShaderMaterial({
    name: "aura",
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), color: { value: new THREE.Color() }, boost: { value: ultra() ? 1.8 : 1 }, layers: { value: layers }, time: magicTime, uNoise: { value: noiseTexture() }, uShown: shown },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: true,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh: Aura = new THREE.SkinnedMesh(geometry, material);
  mesh.name = "aura";
  mesh.bind(body.skeleton, new THREE.Matrix4());
  mesh.boundingSphere = body.boundingSphere;
  mesh.boundingBox = body.boundingBox;
  mesh.renderOrder = 6;
  mesh.visible = false;
  return mesh;
}
