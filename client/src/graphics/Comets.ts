// Spells in flight: a ball of fire, frost, lightning or light with a tail
// streaming behind it. All of them are drawn in one call: each is a card that
// faces you (the ball) and a ribbon along the way it came (the tail), and a
// small shader paints them with drifting noise.

import * as THREE from "three";
import { quality, ultra } from "../quality.ts";
import { noiseTexture } from "./noiseTexture.ts";

// What it's made of.
export const Stuff = { arcane: 0, frost: 1, lightning: 2, fire: 3, holy: 4, hex: 5, nature: 6, streak: 7 } as const;
export type StuffName = keyof typeof Stuff;

export type Comet = {
  at: THREE.Vector3;
  going: THREE.Vector3; // m/s
  gravity: number;
  radius: number; // of the ball, meters
  tail: number; // seconds of flight the tail reaches back
  age: number; // seconds since it was cast
  core: THREE.Color;
  edge: THREE.Color;
  stuff: StuffName;
  seed: number; // 0..1
};

const MOST = 160;
const STRIDE = 20;
const PIECES = 10; // of a ribbon
const HALO = 3; // the card is this much bigger than the ball

const VERTEX = /* glsl */ `
attribute vec3 aPart;  // 0: ball, 1: tail; across (-1..1); along (-1..1, or 0 at the front to 1)
attribute vec4 aAt;    // where, how big
attribute vec4 aGoing; // how fast, and how far back the tail reaches (seconds)
attribute vec4 aCore;  // color, what it's made of
attribute vec4 aEdge;  // color, gravity
attribute vec4 aLife;  // seed, age
varying vec3 vPart;
varying vec3 vCore;
varying vec3 vEdge;
varying vec3 vLife;    // seed, stuff, how strongly it shows
varying vec2 vFlow;    // the way it's going, as you see it
#include <fog_pars_vertex>
void main() {
  vPart = aPart;
  vCore = aCore.rgb;
  vEdge = aEdge.rgb;
  float stuff = aCore.w;
  float shows = smoothstep( 0.0, 0.05, aLife.y );
  vec3 way = normalize( aGoing.xyz );
  vFlow = ( mat3( viewMatrix ) * way ).xy;
  vec4 mvPosition;
  if ( aPart.x < 0.5 ) {
    mvPosition = viewMatrix * vec4( aAt.xyz, 1.0 );
    mvPosition.xy += aPart.yz * aAt.w * ${HALO}.0;
  } else {
    float back = aPart.z * aGoing.w;
    vec3 p = aAt.xyz - aGoing.xyz * back - vec3( 0.0, 0.5 * aEdge.w * back * back, 0.0 );
    vec3 along = aGoing.xyz + vec3( 0.0, aEdge.w * back, 0.0 );
    mvPosition = viewMatrix * vec4( p, 1.0 );
    vec3 side = normalize( cross( mat3( viewMatrix ) * along, mvPosition.xyz ) + vec3( 0.0, 0.0, 1e-5 ) );
    float wide = stuff > 6.5 ? 0.5 : stuff > 2.5 && stuff < 3.5 ? mix( 1.45, 0.9, aPart.z ) : mix( 1.15, 0.35, aPart.z );
    mvPosition.xyz += side * aPart.y * aAt.w * wide;
  }
  // (Just cast: don't fill the whole view with your own spell.)
  vLife = vec3( aLife.x, stuff, shows * smoothstep( 0.35, 1.6, -mvPosition.z ) );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uNoise;
uniform float time;
uniform float boost;
varying vec3 vPart;
varying vec3 vCore;
varying vec3 vEdge;
varying vec3 vLife;
varying vec2 vFlow;
#include <fog_pars_fragment>
float lumps( vec2 p ) { return texture2D( uNoise, p ).g; }
float threads( vec2 p ) { return texture2D( uNoise, p ).b; }
mat2 turn( float a ) { float s = sin( a ), c = cos( a ); return mat2( c, s, -s, c ); }
// From barely glowing to white-hot.
vec3 glow( float h ) {
  vec3 c = mix( vEdge * vEdge * 0.7, vEdge, smoothstep( 0.0, 0.3, h ) );
  c = mix( c, vCore, smoothstep( 0.3, 0.68, h ) );
  return mix( c, vec3( 1.0, 0.98, 0.93 ), smoothstep( 0.68, 1.0, h ) * 0.85 );
}
void main() {
  float seed = vLife.x;
  int stuff = int( vLife.y + 0.5 );
  float h = 0.0;     // how hot this spot is
  float a = 0.0;     // how much light it gives
  float cover = 0.0; // how much it hides what's behind
  if ( vPart.x < 0.5 ) {
    vec2 q = vPart.yz;
    float r = length( q ) * ${HALO}.0; // 1 at the ball's own edge
    if ( r > ${HALO}.0 ) discard;
    float halo = exp( -r * 1.5 ) * ( 1.0 - r / ${HALO}.0 );
    if ( stuff == 3 ) {
      // Fire, blown back as it flies.
      vec2 drift = vFlow * time;
      float n = lumps( q * 0.1 + drift * 0.32 + seed );
      float m = lumps( q * 0.23 + drift * 0.75 - seed );
      float behind = max( dot( normalize( q + 1e-4 ), -vFlow ), 0.0 );
      float edge = 1.0 + ( n - 0.42 ) * 1.7 + behind * 0.7;
      float body = 1.0 - r / max( edge, 0.2 );
      h = clamp( body * 1.35 + ( m - 0.5 ) * 0.9, 0.0, 1.0 ) * step( 0.0, body );
      a = smoothstep( 0.0, 0.2, body );
      cover = a * 0.75;
      a = max( a, halo * 0.55 );
      h = max( h, 0.12 );
    } else if ( stuff == 0 ) {
      // Arcane: threads of light winding round a bright heart.
      float wind = 3.2 * exp( -r * 0.8 );
      float f = threads( turn( wind + time * 4.0 ) * q * 0.17 + seed ) + threads( turn( wind * 0.6 - time * 3.0 ) * q * 0.13 - seed );
      h = smoothstep( 0.95, 0.1, r ) + f * 0.55 * smoothstep( 2.1, 0.5, r );
      h += 0.35 * smoothstep( 0.22, 0.0, abs( r - 1.05 + ( lumps( q * 0.1 + time * 0.1 ) - 0.5 ) * 0.6 ) );
      a = min( h, 1.0 ) + halo * 0.6;
      h = min( h, 1.0 );
      cover = smoothstep( 1.0, 0.5, r ) * 0.5;
    } else if ( stuff == 2 ) {
      // Lightning: arcs that jump about.
      float tick = floor( time * 24.0 ) + seed * 40.0;
      vec2 w = turn( tick * 2.4 ) * q;
      float f = threads( w * 0.12 + fract( tick * 0.37 ) ) + 0.6 * threads( w * 0.2 - fract( tick * 0.61 ) );
      h = smoothstep( 0.75, 0.05, r ) + f * smoothstep( 2.8, 0.5, r );
      a = min( h, 1.0 ) + halo * 0.8;
      h = min( h, 1.0 );
    } else if ( stuff == 4 ) {
      // Holy: a star with slowly turning rays.
      float around = atan( q.y, q.x );
      float rays = pow( abs( cos( around * 3.0 + time * 1.4 + seed * 6.0 ) ), 22.0 ) + 0.7 * pow( abs( cos( around * 2.0 - time * 0.9 ) ), 30.0 );
      h = smoothstep( 1.0, 0.1, r ) + rays * exp( -r * 0.85 ) * ( 1.0 - r / ${HALO}.0 ) * 0.8;
      a = min( h, 1.0 ) + halo * 0.9;
      h = min( h, 1.0 );
    } else if ( stuff == 5 ) {
      // Hex: a hole in the light, with a burning rim.
      vec2 drift = vFlow * time;
      float n = lumps( turn( time * 1.5 ) * q * 0.1 + drift * 0.15 + seed );
      float body = 1.0 - r / ( 1.25 + ( n - 0.45 ) * 1.6 );
      float rim = smoothstep( 0.0, 0.16, body ) * smoothstep( 0.55, 0.16, body );
      h = rim * 0.75;
      a = rim + halo * 0.4 + smoothstep( 0.1, 0.4, body ) * 0.12;
      cover = smoothstep( 0.05, 0.4, body ) * 0.95;
    } else if ( stuff == 1 ) {
      // Frost: freezing mist around a splinter of ice (Spells.ts draws that).
      float n = lumps( q * 0.12 + vFlow * time * 0.25 + seed );
      a = smoothstep( 2.4, 0.2, r + ( n - 0.5 ) * 2.4 ) * 0.5 + halo * 0.5;
      h = 0.32 + 0.4 * halo + 0.5 * pow( texture2D( uNoise, q * 0.21 + seed + time * 0.03 ).a, 9.0 );
      cover = a * 0.25;
    } else {
      a = halo * ( stuff == 6 ? 0.8 : 0.0 );
      h = 0.45;
    }
  } else {
    float u = vPart.z;
    float v = vPart.y;
    float side = 1.0 - v * v;
    float fade = ( 1.0 - u ) * ( 1.0 - u ) * smoothstep( v * v * 0.12 - 0.02, v * v * 0.12 + 0.06, u ); // (a round nose)
    if ( stuff == 3 ) {
      float n = lumps( vec2( v * 0.045 + seed, u * 0.14 - time * 0.5 ) );
      float m = lumps( vec2( v * 0.09 - seed, u * 0.3 - time * 1.1 ) );
      h = clamp( side * 1.25 - u * 1.05 + ( n - 0.5 ) * 1.5 + ( m - 0.5 ) * 0.6, 0.0, 1.0 );
      a = smoothstep( 0.02, 0.3, h ) * ( 1.0 - smoothstep( 0.7, 1.0, u ) );
      cover = a * 0.4;
      h *= 0.85;
    } else if ( stuff == 0 || stuff == 5 ) {
      // Two strands wound around each other.
      float w = u * 7.0 - time * 16.0 + seed * 6.0;
      float open = 0.25 + 0.5 * u;
      float s1 = exp( -pow( ( v - sin( w ) * open ) * 5.0, 2.0 ) );
      float s2 = exp( -pow( ( v + sin( w ) * open ) * 5.0, 2.0 ) );
      h = ( s1 + s2 ) * 0.6 + exp( -v * v * 9.0 ) * ( 1.0 - u ) * 0.7;
      a = ( h + side * side * 0.18 ) * fade;
      h = min( h * ( 1.0 - 0.6 * u ), 1.0 );
      if ( stuff == 5 ) cover = side * side * fade * 0.5;
    } else if ( stuff == 2 ) {
      float tick = floor( time * 24.0 ) + seed * 9.0;
      float jag = ( lumps( vec2( u * 0.12 + tick * 0.31, tick * 0.17 ) ) - 0.5 ) * 2.6 * smoothstep( 0.0, 0.25, u );
      h = exp( -pow( ( v - jag ) * 7.0, 2.0 ) ) * 1.1;
      a = ( h + exp( -pow( ( v - jag ) * 2.2, 2.0 ) ) * 0.35 ) * ( 1.0 - u );
    } else if ( stuff == 7 ) {
      a = pow( side, 3.0 ) * fade * 0.3;
      h = 0.4;
    } else {
      float n = lumps( vec2( v * 0.05 + seed, u * 0.16 - time * 0.4 ) );
      float thin = stuff == 4 ? 1.0 : 0.62;
      a = pow( side, 2.0 ) * fade * ( 0.35 + n ) * thin;
      h = 0.3 + 0.5 * side * ( 1.0 - u ) * thin;
    }
  }
  a *= vLife.z;
  cover *= vLife.z;
  if ( max( a, cover ) < 0.004 ) discard;
  vec3 c = linearToOutputTexel( vec4( glow( h ) * boost, 1.0 ) ).rgb * min( a, 1.0 );
  gl_FragColor = vec4( c, clamp( cover, 0.0, 1.0 ) );
  #ifdef USE_FOG
  gl_FragColor *= 1.0 - smoothstep( fogNear, fogFar, vFogDepth );
  #endif
}`;

export class Comets {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private data = new Float32Array(MOST * STRIDE);
  private buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE);
  private n = 0;

  constructor(parent: THREE.Object3D) {
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    const part = [0, -1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1];
    const index = [4, 5, 6, 5, 7, 6].map((i) => i + 2 * PIECES - 2);
    // (The tail first, so the ball is drawn over it.)
    const ribbon: number[] = [];
    const order: number[] = [];
    for (let i = 0; i <= PIECES; i++) {
      ribbon.push(1, -1, i / PIECES, 1, 1, i / PIECES);
      if (i < PIECES) order.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const parts = new Float32Array([...ribbon, ...part]);
    g.setAttribute("aPart", new THREE.BufferAttribute(parts, 3));
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(parts.length), 3)); // (three.js wants one)
    g.setIndex([...order, ...index]);
    ["aAt", "aGoing", "aCore", "aEdge", "aLife"].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: "comets",
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: { value: 0 }, boost: { value: ultra() ? 2.6 : 1.25 }, uNoise: { value: noiseTexture() } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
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
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = "comets";
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = 11;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  // Each frame: begin, add every spell in flight, end.
  begin(time: number): void {
    this.n = 0;
    this.mesh.material.uniforms.time.value = time % 600;
  }

  add(c: Comet): void {
    if (this.n >= MOST) return;
    const tail = quality() === "low" ? c.tail * 0.7 : c.tail;
    this.data.set(
      [
        c.at.x, c.at.y, c.at.z, c.radius,
        c.going.x, c.going.y, c.going.z, Math.min(tail, c.age),
        c.core.r, c.core.g, c.core.b, Stuff[c.stuff],
        c.edge.r, c.edge.g, c.edge.b, c.gravity,
        c.seed, c.age, 0, 0,
      ],
      this.n++ * STRIDE,
    );
  }

  end(): void {
    this.mesh.visible = this.n > 0;
    this.mesh.geometry.instanceCount = this.n;
    if (!this.n) return;
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.n * STRIDE);
    this.buffer.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
