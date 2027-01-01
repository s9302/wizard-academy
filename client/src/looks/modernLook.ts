// What the walls and ground of a Call of Duty map are made of in the modern
// look: scanned surfaces (modernTiles.ts) under one physically based light
// model, and what time has done to them.
//
// Game-dev notes:
// - Nothing real is clean. Dirt gathers at the foot of a wall, rain leaves
//   streaks down it, water stands in the low spots, and no two square meters
//   are equally rough. None of that is in the textures: it's worked out per
//   pixel from where the spot is, so it never repeats.
// - Puddles mirror the street by looking up where the mirrored line of sight
//   comes out in the picture of a frame ago ("screen-space reflections").
//   What wasn't in that picture comes from the sky instead.
// - Light that bounced is the level's own baked grid (graphics/worldLight.ts).

import * as THREE from "three";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { withWorldLight } from "../graphics/worldLight.ts";
import { tileUniforms } from "./modernTiles.ts";

const nothing = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
nothing.needsUpdate = true;
nothing.userData.shared = true; // (screen.ts)
// The picture of a frame ago, for reflections (ModernFX.ts).
export const lastFrame = {
  uLast: { value: nothing as THREE.Texture },
  uLastDepth: { value: nothing as THREE.Texture },
  uLastView: { value: new THREE.Matrix4() }, // world to that frame's screen
  uLastOn: { value: 0 },
  uLastNear: { value: new THREE.Vector2(0.1, 600) },
};
export const modernTime = { value: 0 };
// How wet it's been (0..1).
export const wetness = { value: 1 };

const VERTEX_TOP = /* glsl */ `
attribute vec3 aRealUv;
attribute vec4 aReal;
attribute vec2 aUv;
attribute vec4 aSurf;
varying vec2 vTile;
varying float vHigh;
varying vec4 vReal;
varying vec3 vSpot;
varying vec3 vFace;
varying vec2 vPlain;
`;
const VERTEX = /* glsl */ `
vTile = aRealUv.xy;
vHigh = aRealUv.z;
vReal = aReal;
vPlain = aUv;
#ifndef SOFT_GROUND
if (aReal.w > 0.5) transformed = vec3(0.0); // (soft ground is there instead, or other plants)
#endif
vSpot = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFace = normal;
`;

const FRAGMENT_TOP = /* glsl */ `
uniform sampler2DArray uColor, uNormal, uRough, uColor2, uNormal2, uRough2;
uniform vec2 uSlots[${tileUniforms.uSlots.value.length}];
uniform sampler2D uNoise;
uniform sampler2D uLast;
uniform highp sampler2D uLastDepth;
uniform mat4 uLastView;
uniform float uLastOn;
uniform vec2 uLastNear;
uniform float uTime;
uniform float uWet;
varying vec2 vTile;
varying float vHigh;
varying vec4 vReal;
varying vec3 vSpot;
varying vec3 vFace;
varying vec2 vPlain;
float mRough = 0.9;
float mShade = 1.0;
float mMetal = 0.0;
float mWet = 0.0; // standing water
float mDamp = 0.0;
vec2 mLean = vec2(0.0);

struct Tile { vec3 color; vec2 lean; vec3 rough; };
Tile tileAt(vec2 uv, vec2 dx, vec2 dy, float slot) {
  Tile t;
  if (slot > 99.5) {
    vec3 at = vec3(uv, slot - 100.0);
    t.color = textureGrad(uColor2, at, dx, dy).rgb;
    t.lean = textureGrad(uNormal2, at, dx, dy).rg * 2.0 - 1.0;
    t.rough = textureGrad(uRough2, at, dx, dy).rgb;
  } else {
    vec3 at = vec3(uv, slot);
    t.color = textureGrad(uColor, at, dx, dy).rgb;
    t.lean = textureGrad(uNormal, at, dx, dy).rg * 2.0 - 1.0;
    t.rough = textureGrad(uRough, at, dx, dy).rgb;
  }
  return t;
}
float heightAt(vec2 uv, vec2 dx, vec2 dy, float slot) {
  return slot > 99.5 ? textureGrad(uRough2, vec3(uv, slot - 100.0), dx, dy).b : textureGrad(uRough, vec3(uv, slot), dx, dy).b;
}

// Which way the picture runs over the surface here (view space).
void frameOf(vec3 at, out vec3 t, out vec3 b) {
  vec3 px = dFdx(at), py = dFdy(at);
  vec2 ux = dFdx(vTile), uy = dFdy(vTile);
  float det = ux.x * uy.y - ux.y * uy.x;
  float s = abs(det) < 1e-14 ? 0.0 : 1.0 / det;
  t = (px * uy.y - py * ux.y) * s;
  b = (py * ux.x - px * uy.x) * s;
}

vec4 modernShade(vec4 base, vec3 viewPos) {
  vec3 face = normalize(vFace);
  float up = face.y;
  vec4 wide = texture(uNoise, vSpot.xz * 0.011 + vSpot.y * 0.007);
  vec4 mid = texture(uNoise, vTile * 0.083 + 0.31);
  float much = 1.0;
  Tile t;
  float snow = 0.0, glass = 0.0;
  if (vReal.x < 0.5) {
    // (A few plain things have no scan: painted, and dusty.)
    vec4 own = texture(uNoise, vPlain * 0.13);
    t.color = base.rgb * (0.7 + 0.5 * own.g);
    t.lean = vec2(0.0);
    t.rough = vec3(0.72 + 0.24 * own.r, 1.0, 0.5);
  } else {
    vec2 which = uSlots[int(vReal.x - 0.5)];
    int kind = int(which.y + 0.5);
    snow = float((kind >> 2) & 1);
    glass = float((kind >> 3) & 1);
    vec2 uv = vTile;
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    // Up close the high spots hide a little of the low ones behind them.
    float away = length(viewPos);
    if (away < 9.0) {
      vec3 tv, bv;
      frameOf(-viewPos, tv, bv);
      vec3 eye = normalize(viewPos);
      float across = dot(tv, tv), along = dot(bv, bv);
      vec2 slide = vec2(dot(eye, tv) / max(across, 1e-6), dot(eye, bv) / max(along, 1e-6));
      float facing = max(abs(dot(eye, normalize(cross(tv, bv) + 1e-9))), 0.35);
      uv += slide / facing * (heightAt(uv, dx, dy, which.x) - 0.5) * 0.028 * (1.0 - smoothstep(5.0, 9.0, away));
    }
    t = tileAt(uv, dx, dy, which.x);
    if ((kind & 1) == 1) {
      // The same again, turned and larger, where the first would start to repeat.
      const mat2 turn = mat2(0.788, 0.616, -0.616, 0.788);
      mat2 by = turn * 0.77;
      Tile o = tileAt(by * uv + 0.37, by * dx, by * dy, which.x);
      o.lean = o.lean * turn; // (and its slopes turned back)
      float k = smoothstep(0.42, 0.58, texture(uNoise, vTile * 0.031 + 0.7).g + (o.rough.b - t.rough.b) * 0.22);
      t.color = mix(t.color, o.color, k);
      t.lean = mix(t.lean, o.lean, k);
      t.rough = mix(t.rough, o.rough, k);
    }
    mMetal = float((kind >> 1) & 1) * 0.75;
    // (Its tone: the light the map's makers painted on. Half of it: the real light does the rest.)
    float tone = vReal.z / 200.0;
    if (vReal.y > 128.0) t.color *= 2.0 * mix(base.rgb, vec3(dot(base.rgb, vec3(0.3, 0.6, 0.1))), 0.25);
    else t.color *= mix(1.0, tone * tone * 1.35, 0.55);
    #ifdef SOFT_GROUND
    much = vReal.w / 255.0;
    much = smoothstep(0.3, 0.7, much + (t.rough.b - 0.5) * 0.9 * (1.0 - abs(2.0 * much - 1.0)));
    #endif
  }
  mRough = t.rough.r;
  mShade = t.rough.g;
  mLean = t.lean;
  vec3 c = t.color;
  // No two square meters alike: paler here, browner there, duller or smoother.
  c *= 0.84 + 0.34 * wide.g;
  c *= mix(vec3(1.05, 1.0, 0.92), vec3(0.96, 1.0, 1.03), mid.r);
  c *= 0.9 + 0.22 * mid.g;
  mRough += (mid.r - 0.5) * 0.28 + (wide.r - 0.5) * 0.16;
  float wall = 1.0 - smoothstep(0.35, 0.7, abs(up));
  if (snow < 0.5) {
    // Dirt splashed up from the ground, dark streaks where rain runs down.
    float foot = wall * exp(-max(vHigh, 0.0) * 2.4) * smoothstep(0.1, 0.75, 0.45 + (mid.g - 0.35) * 1.1 + (0.5 - t.rough.b) * 0.5);
    c = mix(c, vec3(0.105, 0.085, 0.062) * (0.7 + 0.6 * mid.r), foot * 0.72);
    mRough = mix(mRough, 0.96, foot);
    float run = texture(uNoise, vec2((vSpot.x + vSpot.z) * 0.13, vSpot.y * 0.012 + 0.2)).g * texture(uNoise, vec2((vSpot.x - vSpot.z) * 0.34, vSpot.y * 0.025)).a;
    c *= 1.0 - wall * smoothstep(0.22, 0.55, run) * 0.3;
    // Dust settles on what's flat; scratches and scuffs there, too.
    float scuff = texture(uNoise, vec2(vSpot.x * 0.7 + vSpot.z * 0.2, vSpot.z * 0.06)).b;
    mRough -= scuff * 0.12 * (1.0 - wall);
    // Standing water, in the low spots of ground that lies open to the sky.
    if (up > 0.965 && uWet > 0.0 && glass < 0.5 && mMetal < 0.1) {
      float basin = texture(uNoise, vSpot.xz * 0.0125 + 0.13).g * 0.72 + texture(uNoise, vSpot.xz * 0.05).g * 0.28;
      float level = basin - (t.rough.b - 0.5) * 0.16;
      mDamp = smoothstep(0.55, 0.66, level) * uWet;
      mWet = smoothstep(0.665, 0.685, level) * uWet;
    }
  }
  if (glass > 0.5) {
    mRough = 0.12 + 0.3 * mid.g;
    c *= 0.6;
  }
  // (A lawn swallows nearly all of the light that falls on it.)
  c *= 1.0 - 0.45 * smoothstep(0.0, 0.035, c.g - max(c.r, c.b)) * smoothstep(0.4, 0.8, up);
  // (Nothing dry on Earth is blacker than coal or whiter than fresh snow.)
  c = clamp(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.74), 0.012, 0.82);
  mRough = clamp(mRough, 0.34, 1.0);
  return vec4(c, much);
}

// What the eye sees mirrored at this spot: a = how sure.
vec4 mirrored(vec3 from, vec3 way, float dither) {
  if (uLastOn < 0.5) return vec4(0.0);
  float stepped = 0.12;
  vec3 p = from + way * stepped * dither;
  for (int i = 0; i < 18; i++) {
    stepped *= 1.32;
    p += way * stepped;
    vec4 s = uLastView * vec4(p, 1.0);
    if (s.w <= 0.0) break;
    vec3 at = s.xyz / s.w * 0.5 + 0.5;
    if (any(lessThan(at.xy, vec2(0.0))) || any(greaterThan(at.xy, vec2(1.0)))) break;
    float d = textureLod(uLastDepth, at.xy, 0.0).r;
    float there = uLastNear.x * uLastNear.y / (uLastNear.y - d * (uLastNear.y - uLastNear.x));
    float behind = s.w - there;
    if (behind > 0.0 && behind < stepped * 1.6 + 0.1) {
      // Between the last step and this one: a closer look.
      vec3 a = p - way * stepped, b = p;
      for (int k = 0; k < 4; k++) {
        vec3 m = (a + b) * 0.5;
        vec4 q = uLastView * vec4(m, 1.0);
        vec2 o = q.xy / q.w * 0.5 + 0.5;
        float e = textureLod(uLastDepth, o, 0.0).r;
        float z = uLastNear.x * uLastNear.y / (uLastNear.y - e * (uLastNear.y - uLastNear.x));
        if (q.w > z) { b = m; at.xy = o; } else a = m;
      }
      vec2 edge = smoothstep(vec2(0.0), vec2(0.1), at.xy) * smoothstep(vec2(0.0), vec2(0.1), 1.0 - at.xy);
      vec3 seen = textureLod(uLast, at.xy, 0.0).rgb;
      if (any(isnan(seen))) return vec4(0.0);
      return vec4(min(seen, vec3(12.0)), edge.x * edge.y);
    }
  }
  return vec4(0.0);
}
`;

const made = new Map<boolean, THREE.MeshStandardMaterial>();

// soft: ground that thins out over other ground.
export function modernMaterial(soft: boolean): THREE.MeshStandardMaterial {
  const known = made.get(soft);
  if (known) return known;
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 0, roughness: 1,
    ...(soft ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } : {}),
  });
  material.name = soft ? "modern soft ground" : "modern";
  material.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    Object.assign(shader.uniforms, tileUniforms, lastFrame, { uNoise: { value: noiseTexture() }, uTime: modernTime, uWet: wetness });
    const define = soft ? "#define SOFT_GROUND\n" : "";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${define}${VERTEX_TOP}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${define}${FRAGMENT_TOP}`)
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor = modernShade(diffuseColor, vViewPosition);")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(mRough, mRough * 0.62, mDamp);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = mMetal;")
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `#include <normal_fragment_maps>
        float wetNow = 0.0;
        {
          // (Under a roof nothing gets wet.)
          float open = smoothstep(0.55, 0.85, worldSpotAt(-vViewPosition, normal).sky);
          mDamp *= open;
          wetNow = mWet * open;
          diffuseColor.rgb *= mix(1.0, 0.56, mDamp) * mix(1.0, 0.62, wetNow);
          if (vReal.x > 0.5) {
            vec3 t, b;
            frameOf(-vViewPosition, t, b);
            float fade = 1.0 - 0.6 * smoothstep(8.0, 40.0, length(vViewPosition));
            vec2 lean = mLean * 1.15 * fade * (1.0 - wetNow);
            normal = normalize(normal * sqrt(max(0.05, 1.0 - min(dot(mLean, mLean), 0.95))) + (dot(t, t) > 0.0 ? normalize(t) * lean.x - normalize(b) * lean.y : vec3(0.0)));
          }
          if (wetNow > 0.0) {
            // A breath of wind on the water.
            vec2 w = texture(uNoise, vSpot.xz * 0.21 + uTime * vec2(0.011, 0.007)).rg - texture(uNoise, vSpot.xz * 0.19 - uTime * vec2(0.008, 0.012)).rg;
            normal = normalize(normal + (viewMatrix * vec4(w.x, 0.0, w.y, 0.0)).xyz * 0.022 * wetNow);
          }
          roughnessFactor = mix(roughnessFactor, 0.05, wetNow);
          mShade = mix(mShade, 1.0, wetNow);
        }`,
      )
      .replace(
        "#include <lights_physical_fragment>",
        /* glsl */ `#include <lights_physical_fragment>
        // (Dusty things hardly shine at all; dust fills what would.)
        material.specularColor *= mix(0.5 + 0.3 * mDamp, 0.75, wetNow);
        material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);
        material.specularF90 = mix(0.35, 1.0, max(wetNow, metalnessFactor));`,
      )
      .replace(
        "#include <lights_fragment_maps>",
        /* glsl */ `#include <lights_fragment_maps>
        #ifdef USE_ENVMAP
        iblIrradiance = vec3(0.0); // (the sky's soft light comes from the hemisphere light)
        float shiny = max(wetNow, (1.0 - smoothstep(0.1, 0.34, material.roughness)));
        if (shiny > 0.02) {
          vec3 out_ = reflect(-geometryViewDir, geometryNormal) * mat3(viewMatrix);
          vec4 seen = mirrored(vSpot, normalize(vec3(out_.x, max(out_.y, 0.02), out_.z)), fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))));
          radiance = mix(radiance, seen.rgb, seen.a * shiny);
        }
        #endif`,
      )
      .replace(
        "#include <aomap_fragment>",
        /* glsl */ `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= mShade;
        reflectedLight.indirectSpecular *= mix(mShade * mShade, 1.0, wetNow);
        reflectedLight.directDiffuse *= mix(1.0, mShade, 0.3);`,
      );
  };
  material.customProgramCacheKey = () => `modern1-${soft}`;
  material.userData.shared = true;
  made.set(soft, material);
  return material;
}
