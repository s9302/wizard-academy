// Ultra's sun shadows: sharp where something touches the ground, softer the
// farther the shadow falls from what casts it, like real sunlight (the sun is
// a disc, not a point). The technique is called PCSS:
//
// 1. Look around this spot in the shadow map for things blocking the sun,
//    and how far away they are.
// 2. The farther they are, the wider the area to average: that average of
//    "lit or not" is how much sun gets through.
//
// three.js has no setting for this, so it replaces the lookup used by
// BasicShadowMap (which only Ultra uses; Low and High keep three's own).

import * as THREE from "three";

// The sun's apparent size: meters of blur per meter between the caster and
// its shadow. The real sun is about 0.01; bigger looks dreamier.
const SOFTNESS = 0.045;

const SOFT_LOOKUP = /* glsl */ `
  vec2 softDisk( int i, int count, float phi ) {
    float r = sqrt( ( float( i ) + 0.5 ) / float( count ) );
    float a = float( i ) * 2.399963 + phi;
    return vec2( cos( a ), sin( a ) ) * r;
  }

  // shadowRadius: blur (as a share of the map) per unit of map depth.
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 c = shadowCoord.xyz / shadowCoord.w;
    // How the surface itself slopes away from the sun, so it doesn't count
    // as blocking itself when we look to the side.
    vec3 dx = dFdx( c );
    vec3 dy = dFdy( c );
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = abs( det ) > 1e-14 ? vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det : vec2( 0.0 );
    slope *= min( 1.0, 8.0 / max( length( slope ), 1e-5 ) );
    if ( c.x <= 0.0 || c.x >= 1.0 || c.y <= 0.0 || c.y >= 1.0 || c.z > 1.0 ) return 1.0;
    c.z += shadowBias;

    float texel = 1.0 / shadowMapSize.x;
    float phi = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * PI2;
    float search = 0.011;
    float gap = 0.0;
    float blockers = 0.0;
    // Packed toward the middle, so thin things right here aren't missed. A
    // blocker only counts if it's high enough above us to blur this far.
    for ( int i = 0; i < 16; i ++ ) {
      float r = float( i ) / 16.0 * search;
      float a = float( i ) * 2.399963 + phi;
      vec2 o = vec2( cos( a ), sin( a ) ) * r;
      float d = c.z + dot( slope, o ) - textureLod( shadowMap, c.xy + o, 0.0 ).r;
      if ( d > 0.0 && d * shadowRadius + texel * 2.0 >= r ) {
        gap += d;
        blockers += 1.0;
      }
    }
    if ( blockers < 0.5 ) return 1.0;
    float radius = clamp( gap / blockers * shadowRadius, texel * 1.5, search );
    float lit = 0.0;
    for ( int i = 0; i < 24; i ++ ) {
      vec2 o = softDisk( i, 24, phi ) * radius;
      lit += step( c.z + dot( slope, o ), textureLod( shadowMap, c.xy + o, 0.0 ).r );
    }
    // Fade out at the edge of the area the shadow map covers.
    vec2 e = min( c.xy, 1.0 - c.xy );
    float inside = smoothstep( 0.0, 0.06, min( e.x, e.y ) );
    return mix( 1.0, lit / 24.0, shadowIntensity * inside );
  }
`;

let installed = false;

// Call before any material is compiled, then use THREE.BasicShadowMap.
export function installSoftShadows(): void {
  if (installed) return;
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  // Three versions of the function, one per shadow type; Basic's is the last.
  const from = chunk.lastIndexOf("float getShadow(");
  let to = chunk.indexOf("{", from);
  for (let depth = 0; from >= 0 && to >= 0 && to < chunk.length; to++) {
    if (chunk[to] === "{") depth++;
    else if (chunk[to] === "}" && --depth === 0) break;
  }
  if (from < 0 || !chunk.slice(from, to).includes("sampler2D shadowMap") || !chunk.slice(from, to).includes("step(")) {
    console.warn("soft shadows: three.js's shadow shader changed; using hard shadows");
    return;
  }
  THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, from) + SOFT_LOOKUP + chunk.slice(to + 1);
  installed = true;
}

// Set up a light whose (square, orthographic) shadow camera is ready.
export function softenShadow(shadow: THREE.DirectionalLightShadow): void {
  const cam = shadow.camera;
  shadow.radius = (SOFTNESS * (cam.far - cam.near)) / (cam.right - cam.left);
  shadow.bias = -0.0004;
  shadow.normalBias = 0.03;
}
