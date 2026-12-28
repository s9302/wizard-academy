// Lasting magic: circles of runes, pits, domes, whirlwinds, pillars of light.
// Each look is a short program for the graphics card that paints a simple
// shape (a disc, a tube, a ball) with moving noise.
//
//   const m = magic("circle", { color: "#ffe066", size: 4 });  // a mesh
//   m.material.uniforms.done.value = 0.5;                       // see below
//
// They all share one clock (magicTime).

import * as THREE from "three";
import { quality, ultra } from "../quality.ts";
import { noiseTexture } from "./noiseTexture.ts";
import { AIR_LIGHT, withWorldLight } from "./worldLight.ts";

export const magicTime = { value: 0 };

// ---- A circle of runes, drawn once into a picture ----

let runes: THREE.DataTexture | null = null;
function runeCircle(): THREE.DataTexture {
  if (runes) return runes;
  const S = 512;
  const layer = (draw: (c: CanvasRenderingContext2D) => void): Uint8ClampedArray => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = S;
    const c = canvas.getContext("2d", { willReadFrequently: true })!;
    c.fillStyle = "#000";
    c.fillRect(0, 0, S, S);
    c.translate(S / 2, S / 2);
    c.scale(S / 2, S / 2);
    c.strokeStyle = "#fff";
    c.lineCap = c.lineJoin = "round";
    c.shadowColor = "#fff";
    c.shadowBlur = 9;
    draw(c);
    return c.getImageData(0, 0, S, S).data;
  };
  const ring = (c: CanvasRenderingContext2D, r: number, w: number) => {
    c.lineWidth = w;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
  };
  const line = (c: CanvasRenderingContext2D, points: number[][], w: number) => {
    c.lineWidth = w;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  };
  let seed = 4711;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Outside: a band of letters nobody can read anymore.
  const outer = layer((c) => {
    ring(c, 0.965, 0.011);
    ring(c, 0.775, 0.008);
    for (let i = 0; i < 26; i++) {
      c.save();
      c.rotate((i / 26) * Math.PI * 2);
      c.translate(0, -0.87);
      const spot = () => [(Math.floor(rnd() * 3) - 1) * 0.036, (Math.floor(rnd() * 4) - 1.5) * 0.036];
      line(c, [[(Math.floor(rnd() * 3) - 1) * 0.03, -0.055], [(Math.floor(rnd() * 3) - 1) * 0.03, 0.055]], 0.011);
      for (let k = 0; k < 2 + Math.floor(rnd() * 2); k++) line(c, [spot(), spot(), spot()], 0.01);
      c.restore();
    }
  });
  // Inside: a seven-pointed star between two rings.
  const inner = layer((c) => {
    ring(c, 0.735, 0.009);
    ring(c, 0.33, 0.009);
    ring(c, 0.27, 0.006);
    const tip = (i: number, r: number) => [Math.sin((i / 7) * Math.PI * 2) * r, -Math.cos((i / 7) * Math.PI * 2) * r];
    line(c, Array.from({ length: 8 }, (_, i) => tip(i * 3, 0.735)), 0.009);
    for (let i = 0; i < 7; i++) {
      const [x, y] = tip(i, 0.735);
      c.lineWidth = 0.008;
      c.beginPath();
      c.arc(x * 0.79, y * 0.79, 0.04, 0, Math.PI * 2);
      c.stroke();
    }
  });
  const data = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    data[i * 4] = outer[i * 4];
    data[i * 4 + 1] = inner[i * 4];
    data[i * 4 + 3] = 255;
  }
  runes = new THREE.DataTexture(data, S, S);
  runes.magFilter = THREE.LinearFilter;
  runes.minFilter = THREE.LinearMipmapLinearFilter;
  runes.generateMipmaps = true;
  runes.anisotropy = 8;
  runes.needsUpdate = true;
  runes.userData.shared = true; // every room uses it (screen.ts)
  return runes;
}

// ---- The looks ----
//
// Each sets c (color), a (how much light it gives) and cover (how much it
// hides what's behind). `fade` and `boost` are applied afterwards.

const LOOKS = {
  // A circle of runes on the floor. done: 0..1, a ring closing in on the middle.
  circle: /* glsl */ `
    vec2 q = ( vW - at ).xz / size.x;
    float r = length( q );
    if ( r > 1.0 ) discard;
    float n = lumps( q * 0.35 + time * 0.012 );
    float outer = texture2D( uRunes, turn( time * 0.16 ) * q * 0.5 + 0.5 ).r;
    float inner = texture2D( uRunes, turn( -time * 0.24 ) * q * 0.5 + 0.5 ).g;
    // It draws itself from the middle outward.
    float drawn = smoothstep( 0.0, 0.06, age * 3.2 - r );
    float lines = ( outer + inner * 0.8 ) * drawn;
    float closing = done > 0.0 ? exp( -pow( ( r - ( 1.0 - done ) ) * 22.0, 2.0 ) ) : 0.0;
    a = lines * ( 0.6 + 0.7 * n ) + ( 0.07 + 0.2 * n * n + 0.25 * done * done ) * smoothstep( 1.0, 0.55, r ) * drawn + closing * 0.7;
    c = mix( color, vec3( 1.0 ), clamp( lines * 0.3 + closing * 0.4, 0.0, 0.6 ) );
    cover = lines * 0.35;`,

  // A hole in the ground with fire at the bottom.
  pit: /* glsl */ `
    vec2 q = ( vW - at ).xz / size.x;
    float r = length( q );
    vec2 way = q / max( r, 0.01 );
    float open = smoothstep( 0.0, 0.35, age );
    float rim = ( 0.8 + ( lumps( way * 0.11 + 0.37 ) - 0.5 ) * 0.34 ) * open;
    if ( r < rim ) {
      // Where does this line of sight meet the pit's wall, or its bottom?
      vec3 d = normalize( vW - cameraPosition );
      float A = max( dot( d.xz, d.xz ), 1e-4 ), B = dot( q, d.xz ), C = r * r - rim * rim;
      float t = ( -B + sqrt( max( B * B - A * C, 0.0 ) ) ) / A;
      float down = max( -d.y, 0.02 );
      float depth = t * down;
      float heat;
      if ( depth > 0.85 ) {
        vec2 f = q + d.xz * 0.85 / down;
        float fr = length( f );
        vec2 w = turn( time * 0.5 + 1.6 / ( fr + 0.35 ) ) * f;
        float crust = lumps( w * 0.16 + 0.1 ) * 0.7 + lumps( w * 0.37 - time * 0.02 ) * 0.4;
        heat = smoothstep( 0.72, 0.36, crust ) * 0.75 + 0.3;
      } else {
        vec2 f = q + d.xz * t;
        float round = atan( f.y, f.x );
        float rock = lumps( vec2( cos( round ), sin( round ) ) * 0.1 + vec2( 0.0, depth * 0.24 ) );
        float veins = threads( vec2( cos( round ), sin( round ) ) * 0.12 + vec2( depth * 0.2, time * 0.004 ) );
        heat = pow( depth / 0.85, 2.2 ) * 0.62 * ( 0.4 + rock ) + veins * 0.4 * ( 0.25 + depth );
        c += vec3( 0.05, 0.03, 0.025 ) * rock * ( 1.0 - depth );
      }
      c = vec3( 0.045, 0.025, 0.02 ) * lumps( q * 0.4 ) + fire( heat * ( 0.88 + 0.12 * sin( time * 5.0 + r * 9.0 ) ) );
      // The edge itself glows, and hides the seam.
      c += color * smoothstep( 0.07, 0.0, rim - r ) * 0.9;
      a = cover = 1.0;
    } else {
      // Cracks in the scorched ground around it.
      float out_ = ( r - rim ) / max( 1.0 - rim, 0.05 );
      float v = threads( q * 0.19 + 0.2 );
      float burnt = smoothstep( 1.0, 0.0, out_ );
      a = ( v * 0.9 + 0.25 * lumps( q * 0.3 ) ) * burnt * burnt * open;
      c = mix( color, vec3( 1.0, 0.75, 0.3 ), v * burnt * 0.6 );
      cover = burnt * 0.75 * open;
    }`,

  // A hole in space. Light passing close by is bent around it, so you see the
  // glowing disc's far side above and below: this follows each line of sight
  // in small steps, as gravity pulls it off course.
  hole: /* glsl */ `
    vec3 ro = ( cameraPosition - at ) / size.x;
    vec3 rd = normalize( vW - cameraPosition );
    // Skip ahead to where it starts to matter.
    float near = -dot( ro, rd );
    float miss = length( ro + rd * near );
    if ( miss > 1.0 ) discard;
    vec3 p = ro + rd * max( near - 1.25, 0.0 );
    vec3 v = rd;
    vec3 axis = normalize( vec3( 0.22, 1.0, 0.14 ) );
    vec3 h = cross( p, v );
    float h2 = dot( h, h );
    const float RS = 0.2; // the size of the black ball
    vec3 light = vec3( 0.0 );
    float thick = 0.0;
    for ( int i = 0; i < STEPS; i++ ) {
      float r2 = dot( p, p );
      if ( r2 < RS * RS ) { cover = 1.0; break; }
      if ( r2 > 1.7 && dot( p, v ) > 0.0 ) break;
      float dt = max( 0.03, 0.17 * sqrt( r2 ) ) * ( 26.0 / float( STEPS ) );
      v += -1.5 * RS * h2 * p / ( r2 * r2 * sqrt( r2 ) ) * dt;
      vec3 next = p + v * dt;
      float s0 = dot( p, axis ), s1 = dot( next, axis );
      if ( s0 * s1 < 0.0 ) {
        vec3 f = mix( p, next, s0 / ( s0 - s1 ) );
        float fr = length( f );
        float ring = smoothstep( 0.3, 0.38, fr ) * smoothstep( 0.98, 0.5, fr );
        if ( ring > 0.0 ) {
          float spin = time * 2.6 / ( fr * 1.7 + 0.12 );
          vec2 w = turn( spin ) * f.xz;
          float grain = lumps( w * 0.33 ) * 0.65 + lumps( turn( spin * 0.35 ) * f.xz * 0.8 + 0.4 ) * 0.5;
          float toward = 1.0 + 0.55 * dot( normalize( cross( axis, f ) ), -v ); // brighter where it comes at you
          float glow_ = ring * smoothstep( 0.3, 0.85, grain ) * toward * ( 1.0 - thick );
          light += mix( color, vec3( 1.0, 0.93, 1.0 ), smoothstep( 0.6, 0.34, fr ) ) * glow_ * 1.7;
          thick = min( 1.0, thick + glow_ * 0.6 );
        }
      }
      p = next;
    }
    // Light trapped around the edge.
    float hug = exp( -pow( ( miss - 0.335 ) * 26.0, 2.0 ) );
    light += mix( color, vec3( 1.0 ), 0.55 ) * hug * 0.9 * ( 1.0 - cover );
    float dim = smoothstep( 1.0, 0.25, miss ); // it swallows the light around it
    c = light;
    a = 1.0;
    cover = max( cover, max( thick, dim * 0.55 ) );`,

  // A whirlwind (its shape is bent in the vertex part). size: radius, height.
  funnel: /* glsl */ `
    float h = vUv.y;
    float n = lumps( vec2( vUv.x + time * mix( 1.5, 0.75, h ) + h * 0.45, h * 0.3 - time * 0.1 ) );
    float m = lumps( vec2( vUv.x * 2.0 + time * 2.1 + h * 0.8, h * 0.75 - time * 0.22 ) );
    float body = smoothstep( 0.3, 0.72, n * 0.7 + m * 0.42 );
    float facing = abs( dot( normalize( vN ), normalize( cameraPosition - vW ) ) );
    a = body * smoothstep( 0.0, 0.5, facing ) * smoothstep( 0.0, 0.05, h ) * smoothstep( 1.0, 0.72, h );
    a *= 0.85 * smoothstep( 0.0, 0.3, age );
    c = color * ( 0.6 + 0.75 * m ) * vAir;
    lit = true;
    cover = a;`,

  // A bubble that magic can't get through: six-sided cells, bright where you
  // look along it and where it meets the ground.
  dome: /* glsl */ `
    vec3 n = normalize( vN );
    float facing = abs( dot( n, normalize( cameraPosition - vW ) ) );
    float edge = pow( 1.0 - facing, 2.6 );
    vec3 local = ( vW - at ) / size.x;
    vec2 g = vec2( atan( local.z, local.x ) * 3.8197, asin( clamp( local.y, -1.0, 1.0 ) ) * 6.6 );
    // The nearest cell's middle, on two staggered grids.
    vec2 cell = vec2( 1.0, 1.7320508 );
    vec2 h1 = mod( g, cell ) - cell * 0.5;
    vec2 h2 = mod( g - cell * 0.5, cell ) - cell * 0.5;
    vec2 near = dot( h1, h1 ) < dot( h2, h2 ) ? h1 : h2;
    vec2 id = g - near;
    float wall = max( abs( near.x ), dot( abs( near ), vec2( 0.5, 0.8660254 ) ) ); // 0.5 at the cell's edge
    float web = smoothstep( 0.42, 0.495, wall );
    float wave = lumps( id * 0.035 + vec2( 0.0, -time * 0.05 ) );
    float lit_ = smoothstep( 0.52, 0.72, wave );
    float ground = exp( -abs( vW.y - at.y ) * 5.5 );
    float polar = smoothstep( 0.98, 0.8, abs( local.y ) );
    a = edge * 0.75 + web * ( 0.13 + 0.5 * lit_ + 0.4 * edge ) * polar + lit_ * 0.07 + ground * 0.75;
    a *= smoothstep( -0.15, 0.1, age * 2.6 - 1.0 + ( 1.0 - abs( local.y ) ) );
    c = mix( color, vec3( 1.0 ), clamp( web * lit_ * 0.5 + ground * 0.4 + edge * 0.25, 0.0, 0.8 ) );
    cover = a * 0.12;`,

  // A pillar of light from the sky. done: 0..1, from strike to gone.
  pillar: /* glsl */ `
    float facing = abs( dot( normalize( vN ), normalize( cameraPosition - vW ) ) );
    float streak = lumps( vec2( vUv.x * 1.0, vUv.y * 0.12 + time * 0.55 ) );
    float core = pow( facing, 2.2 );
    a = core * ( 0.6 + 0.8 * streak ) * smoothstep( 1.0, 0.55, vUv.y ) * ( 1.0 - done );
    c = mix( color, vec3( 1.0 ), smoothstep( 0.45, 0.95, core ) * ( 1.0 - done * 0.6 ) );
    cover = a * 0.4;`,

  // Light rising off the ground in curtains.
  curtain: /* glsl */ `
    float h = vUv.y;
    float s = lumps( vec2( vUv.x * 1.0 + time * 0.012, h * 0.03 - time * 0.045 ) );
    float s2 = lumps( vec2( vUv.x * 2.0 - time * 0.02, h * 0.05 - time * 0.09 ) );
    a = pow( 1.0 - h, 2.4 ) * ( smoothstep( 0.4, 0.8, s ) * 0.8 + smoothstep( 0.45, 0.8, s2 ) * 0.4 + 0.12 ) * smoothstep( 0.0, 0.5, age );
    c = mix( color, vec3( 1.0 ), smoothstep( 0.3, 0.0, h ) * 0.35 );`,

  // A blast front racing outward along the ground: a low wall of flames, and
  // the ground lit up and cracking behind it. (uv: the ground up to 0.5, the
  // wall from there.)
  wave: /* glsl */ `
    float side = smoothstep( 0.3, 0.7, vN.x * vN.x );
    float along = mix( vW.x, vW.z + 7.3, side );
    if ( vUv.y < 0.5 ) {
      float u = vUv.y * 2.0;
      float n = lumps( vW.xz * 0.06 );
      float v = threads( vW.xz * 0.075 );
      a = pow( u, 3.0 ) * ( 0.3 + 0.6 * n ) + v * u * u * 0.9;
      c = mix( color, vec3( 1.0 ), v * u * 0.6 );
      cover = u * u * 0.25;
    } else {
      float u = ( vUv.y - 0.5 ) * 2.0;
      float n = lumps( vec2( along * 0.085, u * 0.13 - time * 0.42 ) );
      float m = lumps( vec2( along * 0.21 + 0.4, u * 0.2 - time * 0.8 ) );
      float tip = 0.25 + 1.15 * ( n * 0.65 + m * 0.45 );
      float body = smoothstep( tip, tip * 0.35, u );
      float hot = exp( -u * 9.0 );
      a = body * ( 0.34 + 0.62 * smoothstep( 0.3, 0.7, m ) ) + hot * 0.3;
      c = mix( color * mix( 0.55, 1.0, smoothstep( 0.25, 0.65, m ) ), vec3( 1.0 ), clamp( hot * 0.5 + smoothstep( 0.55, 0.85, m ) * body * 0.22, 0.0, 0.7 ) );
      cover = body * 0.62;
    }`,

  // The wall of the storm. size: radius, height.
  storm: /* glsl */ `
    // The clouds are painted from two sides, blended into each other where
    // the wall turns. (So they keep their size as it closes in.)
    float h = vW.y - at.y;
    float side = smoothstep( 0.3, 0.7, vN.x * vN.x );
    vec2 p1 = vec2( vW.x * 0.0072, h * 0.016 ), p2 = vec2( vW.z * 0.0072 + 0.37, h * 0.016 );
    vec2 drift = vec2( time * 0.012, -time * 0.004 );
    float n = mix( lumps( p1 + drift ), lumps( p2 + drift ), side );
    drift = vec2( time * 0.035, n * 0.12 );
    float m = mix( lumps( p1 * 2.6 + drift ), lumps( p2 * 2.6 + drift ), side );
    float cloud = n * 0.65 + m * 0.4;
    float tall = 1.0 - smoothstep( size.y * 0.25, size.y * 0.85, h + ( cloud - 0.5 ) * 22.0 );
    float low = smoothstep( 5.0, 0.0, h );
    // Lightning deep inside, here and there.
    float tick = floor( time * 7.0 );
    float where = fract( sin( tick * 91.7 ) * 4375.5 );
    float bolt = step( 0.72, fract( sin( tick * 12.9 ) * 4758.5 ) ) * smoothstep( 0.09, 0.0, abs( fract( vUv.x - where + 0.5 ) - 0.5 ) );
    a = 1.0;
    c = mix( color * color * 0.16, color * 0.85, smoothstep( 0.36, 0.78, cloud ) );
    c += mix( color, vec3( 1.0 ), 0.5 ) * ( bolt * smoothstep( 0.4, 0.75, m ) * 1.3 + low * low * smoothstep( 0.4, 0.7, m ) * 0.6 );
    float body = ( 0.34 + 0.5 * smoothstep( 0.35, 0.7, cloud ) + low * 0.12 ) * tall;
    a = body;
    cover = body * 0.92;`,

  // A magic barrier: threads of light drifting through glass.
  barrier: /* glsl */ `
    vec3 n = abs( normalize( vN ) );
    vec2 p = n.x > n.z ? vW.zy : vW.xy;
    if ( n.y > max( n.x, n.z ) ) p = vW.xz;
    float w = lumps( p * 0.03 + vec2( 0.0, -time * 0.012 ) );
    float t1 = threads( p * 0.035 + vec2( w * 0.12, -time * 0.018 ) );
    float t2 = threads( p * 0.06 - vec2( w * 0.1 - time * 0.01, time * 0.009 ) + 0.4 );
    float facing = abs( dot( normalize( vN ), normalize( cameraPosition - vW ) ) );
    float edge = pow( 1.0 - facing, 3.0 );
    a = 0.16 + 0.22 * w + t1 * 0.55 + t2 * 0.3 + edge * 0.4;
    c = mix( color, vec3( 1.0 ), clamp( t1 * 0.45 + edge * 0.25, 0.0, 0.7 ) );
    cover = 0.3 + 0.2 * w;`,

  // Where a map ends (the Call of Duty ones): threads of light, there only
  // when you come near.
  edge: /* glsl */ `
    float off = distance( cameraPosition, vW );
    if ( off > 11.0 ) discard;
    vec2 p = abs( vN.x ) > abs( vN.z ) ? vW.zy : vW.xy;
    float w = lumps( p * 0.03 + vec2( 0.0, -time * 0.012 ) );
    float t1 = threads( p * 0.045 + vec2( w * 0.12, -time * 0.018 ) );
    float t2 = threads( p * 0.08 - vec2( w * 0.1 - time * 0.01, time * 0.009 ) + 0.4 );
    float close = smoothstep( 11.0, 3.0, off );
    a = ( 0.12 + 0.2 * w + t1 * 0.6 + t2 * 0.35 ) * close;
    c = mix( color, vec3( 1.0 ), clamp( t1 * 0.45, 0.0, 0.7 ) );
    cover = ( 0.22 + 0.15 * w ) * close;`,
} as const;
export type Look = keyof typeof LOOKS;

const VERTEX = /* glsl */ `
uniform float time, age;
uniform vec3 at;
uniform vec2 size;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying vec3 vAir;
#include <fog_pars_vertex>
#ifdef FUNNEL
${AIR_LIGHT}
#endif
void main() {
  vUv = uv;
  vN = normalize( mat3( modelMatrix ) * normal );
  vAir = vec3( 1.0 );
  #if defined( FUNNEL )
    // Narrow at the foot, wide at the top, swaying more the higher up.
    float h = uv.y;
    float r = size.x * mix( 0.22, 1.3, pow( h, 1.5 ) ) * modelMatrix[ 0 ][ 0 ];
    vec2 lean = vec2( sin( time * 1.9 + h * 3.2 ), cos( time * 1.5 + h * 2.6 ) ) * h * h * 0.45 * size.x;
    vec3 w = at + vec3( position.x * r + lean.x, h * size.y, position.z * r + lean.y );
    vec3 around, sun;
    airLight( w, around, sun );
    vAir = ( around + sun * ( 0.35 + 0.65 * max( dot( vN, uToSun ), 0.0 ) ) ) * 0.3183;
    vec4 world = vec4( w, 1.0 );
  #elif defined( BILLBOARD )
    // Faces you, wherever you are.
    vec3 right = vec3( viewMatrix[ 0 ][ 0 ], viewMatrix[ 1 ][ 0 ], viewMatrix[ 2 ][ 0 ] );
    vec3 up = vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] );
    vec4 world = vec4( at + ( right * position.x + up * position.y ) * size.x * 2.2, 1.0 );
  #else
    vec4 world = modelMatrix * vec4( position, 1.0 );
  #endif
  vW = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = (look: Look) => /* glsl */ `
#define STEPS ${quality() === "low" ? 18 : quality() === "high" ? 30 : 44}
uniform float time, age, done, fade, boost;
uniform vec3 color, at;
uniform vec2 size;
uniform sampler2D uNoise, uRunes;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vW;
varying vec3 vAir;
#include <fog_pars_fragment>
float lumps( vec2 p ) { return texture2D( uNoise, p ).g; }
float threads( vec2 p ) { return texture2D( uNoise, p ).b; }
mat2 turn( float a ) { float s = sin( a ), c = cos( a ); return mat2( c, s, -s, c ); }
vec3 fire( float h ) {
  vec3 c = mix( vec3( 0.0 ), vec3( 0.75, 0.07, 0.01 ), smoothstep( 0.0, 0.4, h ) );
  c = mix( c, vec3( 1.0, 0.42, 0.05 ), smoothstep( 0.35, 0.68, h ) );
  return mix( c, vec3( 1.0, 0.88, 0.5 ), smoothstep( 0.68, 1.05, h ) );
}
void main() {
  vec3 c = vec3( 0.0 );
  float a = 0.0, cover = 0.0;
  bool lit = false;
  {${LOOKS[look]}
  }
  a *= fade;
  cover *= fade;
  if ( max( a, cover ) < 0.004 ) discard;
  if ( ! lit ) c *= boost;
  #ifdef USE_FOG
  float fogged = smoothstep( fogNear, fogFar, vFogDepth );
  c = mix( c, fogColor * cover, fogged );
  #endif
  gl_FragColor = vec4( linearToOutputTexel( vec4( c, 1.0 ) ).rgb * a, clamp( cover, 0.0, 1.0 ) );
}`;

const FLAT = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const TUBE = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0);
const FUNNEL = new THREE.CylinderGeometry(1, 1, 1, 36, 22, true).translate(0, 0.5, 0);
const BALL = new THREE.SphereGeometry(1, 40, 24);
const WAVE = new THREE.LatheGeometry([[0.72, 0.05], [0.86, 0.05], [0.995, 0.06], [1.0, 0.5], [1.012, 1]].map(([r, y]) => new THREE.Vector2(r, y)), 96);
const CARD = new THREE.PlaneGeometry(1, 1);
for (const g of [FLAT, TUBE, FUNNEL, BALL, WAVE, CARD]) g.userData.shared = true; // (screen.ts)
const SHAPE: Record<Look, THREE.BufferGeometry> = { circle: FLAT, pit: FLAT, hole: CARD, funnel: FUNNEL, dome: BALL, pillar: TUBE, curtain: TUBE, wave: WAVE, storm: TUBE, barrier: CARD, edge: CARD };

export type MagicMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
export type MagicOptions = {
  color: THREE.ColorRepresentation;
  size: number; // radius, meters
  height?: number;
  strength?: number;
};

// A mesh with this look, its middle (or foot) at the origin of its parent.
// Call place() when it moves.
export function magic(look: Look, o: MagicOptions, geometry = SHAPE[look]): MagicMesh {
  const material = new THREE.ShaderMaterial({
    name: `magic ${look}`,
    defines: look === "funnel" ? { FUNNEL: "" } : look === "hole" ? { BILLBOARD: "" } : {},
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      time: magicTime,
      age: { value: 10 }, // seconds since it appeared
      done: { value: 0 },
      fade: { value: 1 },
      boost: { value: (o.strength ?? 1) * (ultra() ? (look === "storm" || look === "barrier" || look === "edge" ? 1.3 : 2) : 1.1) },
      color: { value: new THREE.Color(o.color) },
      at: { value: new THREE.Vector3() },
      size: { value: new THREE.Vector2(o.size, o.height ?? o.size) },
      uNoise: { value: noiseTexture() },
      uRunes: { value: runeCircle() },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT(look),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    fog: true,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  withWorldLight(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `magic ${look}`;
  if (geometry === FLAT || geometry === BALL) mesh.scale.setScalar(o.size);
  else if (geometry === TUBE || geometry === WAVE) mesh.scale.set(o.size, o.height ?? 1, o.size);
  mesh.frustumCulled = look !== "funnel" && look !== "hole"; // (those are shaped on the graphics card)
  mesh.renderOrder = look === "circle" || look === "pit" ? 2 : 6;
  return mesh;
}

// Tell it where it is. (The shaders work in the world's own coordinates.)
export function place(mesh: MagicMesh): void {
  mesh.updateWorldMatrix(true, false);
  mesh.material.uniforms.at.value.setFromMatrixPosition(mesh.matrixWorld);
}

// One of each, hidden, so their shaders are ready before the first is needed.
export function warmUp(looks: Look[] = Object.keys(LOOKS) as Look[]): THREE.Group {
  const group = new THREE.Group();
  group.name = "warm up";
  group.visible = false;
  for (const look of looks) group.add(magic(look, { color: "#ffffff", size: 1 }));
  return group;
}
