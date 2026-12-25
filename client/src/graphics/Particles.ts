// Particles: sparks, smoke, flames, magic dust, blast rings, scorch marks.
// Each is a small picture (effectAtlas.ts) on a flat card, and all of them
// are drawn in one go.
//
// Game-dev note: moving thousands of particles and telling the graphics card
// where each one is, every frame, used to be the slow part. So we don't. We
// only say how each one *starts*: where, how fast, what pulls on it, for how
// long. The graphics card works out where it has got to since, from the time
// alone (school physics, solved once: see the vertex shader). After the
// moment it's emitted, an effect costs the computer nothing.
//
// They're "fire and forget": nobody keeps a handle to one, and when the pool
// is full the oldest make room.

import * as THREE from "three";
import { quality, ultra } from "../quality.ts";
import { ATLAS_COLS, ATLAS_ROWS, effectAtlas, PICTURES, type Picture } from "./effectAtlas.ts";
import { AIR_LIGHT, withWorldLight } from "./worldLight.ts";

type Place = THREE.Vector3 | readonly [number, number, number];

export type Emit = {
  at: Place;
  count?: number;
  color: THREE.ColorRepresentation;
  color2?: THREE.ColorRepresentation; // each particle picks a color between the two
  end?: THREE.ColorRepresentation; // and turns into this one over its life
  // How it looks
  kind?: Picture; // default: a soft glow
  size?: number; // meters
  grow?: number; // size at the end, compared to the start (default 0.5)
  solid?: number; // 0: pure light, added to what's behind it; 1: covers it
  lit?: number; // 1: takes the light of the place (smoke, stones); 0: shines by itself
  hot?: number; // lit things that glow at first: how strongly (smoke of an explosion)
  burns?: number; // fire: each shades from `color` where it's hottest to `color2`, and cools this much over its life (0..1)
  alpha?: number; // 0..1
  // Where it starts and goes
  spread?: number; // start position jitter, meters
  ring?: number; // start on a circle this far out from `at`
  out?: number; // m/s away from the middle of that circle (negative: toward it)
  speed?: number; // m/s, in random directions
  up?: number; // extra upward speed
  dir?: THREE.Vector3; // extra speed in this direction
  life?: number; // seconds
  delay?: number; // seconds before it shows
  gravity?: number; // m/s^2 (negative floats up)
  drag?: number; // speed lost to the air, per second
  wander?: number; // drifts about, up to this many meters
  swirl?: number; // circles around `at`, radians per second
  spin?: number; // turns, radians per second
  stretch?: number; // drawn out along its way, by this many seconds of travel
  floor?: number; // the height of the ground: it stays above it, with a soft edge (up to 5 m below `at`)
  lies?: Place; // flat on a surface that faces this way (rings, scorch marks)
  to?: Place; // a straight beam from `at` to here (stretch 0..1: how much it flickers)
  even?: boolean; // exactly this many, whatever the graphics setting
};

const MAX: Record<string, number> = { low: 700, high: 3000, ultra: 6000 };
const STRIDE = 24; // numbers per particle

const VERTEX = /* glsl */ `
attribute vec4 aAt;    // the middle it starts from; when (seconds)
attribute vec4 aVel;   // speed (or: the way it faces, or a beam's other end); how long it lives
attribute vec4 aForm;  // size at first and at last, stretch, spin
attribute vec4 aWay;   // gravity, drag, wander, swirl
attribute vec4 aOff;   // where it starts, from the middle; picture, chance and kind of card
attribute vec4 aPack;  // colors and traits, packed
uniform float now;
varying vec2 vUv;
varying vec3 vColor;
varying vec3 vEdge;    // where it's cooler
varying float vClear;  // how far above the ground, compared to its size
varying vec4 vHow;     // opacity, wear, solid, lit
varying vec3 vAround;  // light from all around, and from the sun
varying vec3 vSun;
varying vec3 vToSun;   // toward the sun, as the card sees it
varying float vHot;
#include <fog_pars_vertex>
${AIR_LIGHT}
const vec2 CELL = vec2( 1.0 / ${ATLAS_COLS}.0, 1.0 / ${ATLAS_ROWS}.0 );
vec3 color( float f ) {
  uint u = uint( f );
  vec3 c = vec3( float( ( u >> 16 ) & 255u ), float( ( u >> 8 ) & 255u ), float( u & 255u ) ) / 255.0;
  return c * c;
}
void main() {
  float t = now - aAt.w;
  float k = t / aVel.w;
  if ( k < 0.0 || k >= 1.0 ) {
    gl_Position = vec4( 0.0, 0.0, 2.0, 1.0 ); // not born yet, or gone: off the screen
    return;
  }
  float card = floor( aOff.w / 64.0 ); // 0: faces you; 1: lies flat; 2: a beam
  float rest = aOff.w - card * 64.0;
  float cell = floor( rest );
  float chance = rest - cell;
  uint traits = uint( aPack.z );
  float solid = float( traits & 15u ) / 15.0;
  float lit = float( ( traits >> 4 ) & 15u ) / 15.0;
  float alpha = float( ( traits >> 8 ) & 255u ) / 255.0;
  vClear = 1.0;
  float size = mix( aForm.x, aForm.y, k * ( 2.0 - k ) );

  // Where it is by now. (With air drag d, speed falls off as exp(-d t); this
  // is that, added up from the start until now.)
  vec3 p = aAt.xyz;
  vec3 v = aVel.xyz;
  if ( card < 0.5 ) {
    float d = max( aWay.y, 0.01 );
    float left = exp( -d * t );
    vec3 fall = vec3( 0.0, -aWay.x / d, 0.0 ); // the speed it would fall at in the end
    vec3 way = aOff.xyz + ( v - fall ) * ( 1.0 - left ) / d + fall * t;
    v = ( v - fall ) * left + fall;
    vec3 phase = chance * vec3( 41.3, 77.7, 113.1 );
    way += aWay.z * ( sin( phase + t * vec3( 2.3, 1.7, 2.9 ) ) - sin( phase ) ) * vec3( 0.6, 0.4, 0.6 );
    float turned = aWay.w * t;
    float s = sin( turned ), c = cos( turned );
    way.xz = mat2( c, s, -s, c ) * way.xz;
    v.xz = mat2( c, s, -s, c ) * v.xz + aWay.w * vec2( -way.z, way.x );
    p += way;
  } else p += aOff.xyz;
  // Puffs roll along the ground instead of sinking into it.
  float below = float( traits >> 16 );
  float ground = aAt.y - ( below - 1.0 ) * 0.02;
  if ( below > 0.5 ) p.y = max( p.y, ground + size * 0.2 );

  float angle = chance * 6.2832 + aForm.w * t;
  float s = sin( angle ), c = cos( angle );
  vec2 corner = position.xy;
  vec4 mvPosition;
  if ( card < 0.5 ) {
    mvPosition = viewMatrix * vec4( p, 1.0 );
    if ( aForm.z > 0.0 ) {
      vec3 going = mat3( viewMatrix ) * v;
      float fast = max( length( going ), 1e-3 );
      going /= fast;
      vec3 side = normalize( cross( going, mvPosition.xyz ) + vec3( 0.0, 0.0, 1e-5 ) );
      mvPosition.xyz += going * ( corner.y - 0.4 ) * ( size + fast * aForm.z ) + side * corner.x * size;
    } else mvPosition.xy += mat2( c, s, -s, c ) * corner * size;
    if ( below > 0.5 ) vClear = ( p.y + ( mvPosition.xyz - ( viewMatrix * vec4( p, 1.0 ) ).xyz ).y * viewMatrix[ 1 ][ 1 ] - ground ) / ( size * 0.24 );
  } else if ( card < 1.5 ) {
    vec3 n = normalize( v );
    vec3 tx = normalize( cross( n, abs( n.y ) < 0.9 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 ) ) );
    vec2 q = mat2( c, s, -s, c ) * corner * size;
    p += tx * q.x + cross( n, tx ) * q.y + n * ( 0.02 + 0.015 * chance );
    mvPosition = viewMatrix * vec4( p, 1.0 );
  } else {
    p += v * ( corner.y * ( 1.0 + size * 0.5 / max( length( v ), 1e-3 ) ) + 0.5 );
    mvPosition = viewMatrix * vec4( p, 1.0 );
    vec3 side = normalize( cross( mat3( viewMatrix ) * v, mvPosition.xyz ) + vec3( 0.0, 0.0, 1e-5 ) );
    mvPosition.xyz += side * corner.x * size;
    alpha *= 1.0 - aForm.z * ( 0.45 - 0.45 * sin( chance * 90.0 + floor( now * 24.0 ) * 2.4 ) ); // lightning flickers
  }
  gl_Position = projectionMatrix * mvPosition;
  // A puff is a flat card, and where it meets the floor you'd see a hard
  // line. Pretending it's a little closer hides that.
  if ( card < 0.5 ) {
    float z = mvPosition.z + min( size * 0.4, -mvPosition.z * 0.4 );
    gl_Position.z = ( projectionMatrix[ 2 ][ 2 ] * z + projectionMatrix[ 3 ][ 2 ] ) / -z * gl_Position.w;
  }

  // Which picture, and which part of it this corner shows.
  vec2 at = vec2( mod( cell, ${ATLAS_COLS}.0 ), floor( cell / ${ATLAS_COLS}.0 ) );
  vUv = ( at + corner + 0.5 ) * CELL;

  // Light fades from the start; solid things last, then crumble.
  float shine = k < 0.12 ? k / 0.12 : 1.0 - ( k - 0.12 ) / 0.88;
  float hold = smoothstep( 0.0, card > 0.5 ? 0.02 : 0.08, k ) * ( 1.0 - smoothstep( 0.62, 1.0, k ) );
  vHow = vec4( alpha * mix( shine, hold, step( 0.5, solid ) ), k * k * mix( 0.75, 0.62, step( 0.5, solid ) ), solid, lit );
  if ( card < 1.5 ) vHow.x *= smoothstep( 0.08, 0.6, -mvPosition.z ); // not in your face
  if ( aPack.w < 0.0 ) {
    vColor = color( aPack.x );
    vEdge = color( aPack.y );
    vHot = 1.0 + aPack.w * k;
  } else {
    vColor = vEdge = mix( color( aPack.x ), color( aPack.y ), k );
    vHot = lit > 0.0 ? aPack.w * ( 1.0 - smoothstep( 0.0, 0.45, k ) ) : 1.0;
  }
  vAround = vec3( 1.0 );
  vSun = vec3( 0.0 );
  vToSun = vec3( 0.0, 0.0, 1.0 );
  if ( lit > 0.0 ) {
    airLight( p + ( card > 0.5 && card < 1.5 ? normalize( aVel.xyz ) * 0.4 : vec3( 0.0 ) ), vAround, vSun );
    vAround *= 0.3183;
    vSun *= 0.3183;
    vToSun = mat3( viewMatrix ) * uToSun;
    if ( card < 0.5 ) vToSun.xy = mat2( c, -s, s, c ) * vToSun.xy; // the picture is turned: turn the sun back
    else if ( card < 1.5 ) vToSun = vec3( 0.0, 0.0, max( dot( normalize( aVel.xyz ), uToSun ), 0.0 ) );
  }
  #include <fog_vertex>
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uPictures;
uniform float boost;
varying vec2 vUv;
varying vec3 vColor;
varying vec3 vEdge;    // where it's cooler
varying float vClear;  // how far above the ground, compared to its size
varying vec4 vHow;
varying vec3 vAround;
varying vec3 vSun;
varying vec3 vToSun;
varying float vHot;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D( uPictures, vUv );
  float a = t.a * vHow.x * smoothstep( 0.0, 1.0, vClear );
  vec3 c;
  if ( vHow.w > 0.0 ) {
    // Takes the light of the place, from the side the sun is on.
    a *= smoothstep( vHow.y - 0.02, vHow.y + 0.26, t.r + 0.02 );
    vec3 n = vec3( t.gb * 2.0 - 1.0, 0.0 );
    n.z = sqrt( max( 0.0, 1.0 - dot( n.xy, n.xy ) ) );
    vec3 light = vAround * ( 0.72 + 0.28 * n.z ) + vSun * ( 0.22 + 0.78 * max( dot( n, vToSun ), 0.0 ) );
    c = vColor * mix( vec3( 1.0 ), light, vHow.w );
    // Fire inside it shines through where it's thin.
    c += vHot * boost * vec3( 1.0, 0.34, 0.06 ) * smoothstep( 0.75, 0.25, t.r ) * ( 0.4 + 0.6 * n.z );
  } else {
    // Shines: white-hot in the middle, deep color at the edge.
    a *= smoothstep( vHow.y - 0.25, vHow.y + 0.1, t.g );
    float heat = t.r * vHot;
    c = mix( vEdge * vEdge * 0.5, vEdge, smoothstep( 0.0, 0.3, heat ) );
    c = mix( c, vColor, smoothstep( 0.28, 0.6, heat ) );
    c = mix( c, max( c, vec3( 1.0, 0.97, 0.9 ) ), smoothstep( 0.55, 1.0, heat ) * 0.85 ) * boost;
  }
  if ( a < 0.004 ) discard;
  #ifdef USE_FOG
  float fogged = smoothstep( fogNear, fogFar, vFogDepth );
  c = mix( c, fogColor * vHow.z, fogged );
  #endif
  // (Into the screen's own color scale first, then faded: the other way
  // round, soft edges come out as bright rims.)
  c = linearToOutputTexel( vec4( c, 1.0 ) ).rgb;
  gl_FragColor = vec4( c * a, a * vHow.z );
}`;

// (Square roots: more shades for dark colors, which eyes tell apart best.)
const pack = (r: number, g: number, b: number): number => Math.round(Math.sqrt(Math.min(1, r)) * 255) * 65536 + Math.round(Math.sqrt(Math.min(1, g)) * 255) * 256 + Math.round(Math.sqrt(Math.min(1, b)) * 255);
const packed = (c: THREE.Color): number => pack(c.r, c.g, c.b);
const xyz = (p: Place): readonly [number, number, number] => (p instanceof THREE.Vector3 ? [p.x, p.y, p.z] : p);

function particleMaterial(): THREE.ShaderMaterial {
  const material = new THREE.ShaderMaterial({
    name: "particles",
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), now: { value: 0 }, boost: { value: ultra() ? 2.4 : 1.2 }, uPictures: { value: effectAtlas() } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    fog: true,
    toneMapped: false,
    // Colors are already multiplied by their opacity, so light (which only
    // adds) and smoke (which covers) can be drawn together.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  withWorldLight(material);
  return material;
}

class Pool {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private max: number;
  private data: Float32Array;
  private buffer: THREE.InstancedInterleavedBuffer;
  private next = 0;
  private used = 0; // slots taken since the pool was last empty
  private last = 0; // when the last of them is gone
  private dirtyFrom = 0;
  private dirty = 0;
  private now: { value: number };
  private a = new THREE.Color();
  private b = new THREE.Color();
  private c = new THREE.Color();

  constructor(parent: THREE.Object3D, material: THREE.ShaderMaterial, most: number, order: number) {
    this.max = most;
    this.now = material.uniforms.now as { value: number };
    this.data = new Float32Array(this.max * STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE);
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    const card = new THREE.PlaneGeometry(1, 1);
    g.index = card.index;
    g.setAttribute("position", card.getAttribute("position"));
    ["aAt", "aVel", "aForm", "aWay", "aOff", "aPack"].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = "particles";
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    parent.add(this.mesh);
  }

  emit(e: Emit, density: number): void {
    const count = e.even ? (e.count ?? 1) : Math.max(1, Math.round((e.count ?? 10) * density));
    const [x, y, z] = xyz(e.at);
    const a = this.a.set(e.color);
    const b = this.b.set(e.color2 ?? e.color);
    const end = e.end === undefined ? -1 : packed(this.c.set(e.end));
    const [first, versions] = PICTURES[e.kind ?? "glow"];
    const speed = e.speed ?? 0;
    const spread = e.spread ?? 0;
    const lies = e.lies ? xyz(e.lies) : null;
    const to = e.to ? xyz(e.to) : null;
    const solid = e.solid ?? (e.lit ? 1 : 0);
    const below = e.floor === undefined ? 0 : 1 + Math.min(254, Math.max(0, Math.round((y - e.floor) / 0.02)));
    const traits = Math.round(solid * 15) + Math.round((e.lit ?? 0) * 15) * 16 + Math.round((e.alpha ?? 1) * 255) * 256 + below * 65536;
    const d = this.data;
    if (!this.dirty) this.dirtyFrom = this.next;
    for (let k = 0; k < count; k++) {
      const o = this.next * STRIDE;
      this.next = (this.next + 1) % this.max;
      const life = (e.life ?? 0.6) * (e.even ? 1 : 0.6 + Math.random() * 0.5);
      const born = this.now.value + (e.delay ?? 0);
      const size = (e.size ?? 0.2) * (e.even ? 1 : 0.7 + Math.random() * 0.6);
      d[o] = x;
      d[o + 1] = y;
      d[o + 2] = z;
      d[o + 3] = born;
      d[o + 7] = life;
      let ox = (Math.random() - 0.5) * spread;
      const oy = (Math.random() - 0.5) * spread;
      let oz = (Math.random() - 0.5) * spread;
      if (lies || to) {
        [d[o + 4], d[o + 5], d[o + 6]] = lies ?? [to![0] - x, to![1] - y, to![2] - z];
      } else {
        // A random direction on a sphere.
        const u = Math.random() * 2 - 1;
        const w = Math.random() * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        const s = speed * (0.4 + Math.random() * 0.6);
        d[o + 4] = r * Math.cos(w) * s + (e.dir?.x ?? 0);
        d[o + 5] = u * s + (e.up ?? 0) + (e.dir?.y ?? 0);
        d[o + 6] = r * Math.sin(w) * s + (e.dir?.z ?? 0);
        if (e.ring !== undefined) {
          const round = ((k + Math.random()) / count) * Math.PI * 2;
          const out = (e.out ?? 0) * (0.8 + Math.random() * 0.4);
          ox += Math.cos(round) * e.ring;
          oz += Math.sin(round) * e.ring;
          d[o + 4] += Math.cos(round) * out;
          d[o + 6] += Math.sin(round) * out;
        }
      }
      d[o + 8] = size;
      d[o + 9] = size * (e.grow ?? 0.5);
      d[o + 10] = e.stretch ?? 0;
      d[o + 11] = (e.spin ?? 0) * (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random());
      d[o + 12] = e.gravity ?? 0;
      d[o + 13] = e.drag ?? 0;
      d[o + 14] = e.wander ?? 0;
      d[o + 15] = e.swirl ?? 0;
      d[o + 16] = ox;
      d[o + 17] = oy;
      d[o + 18] = oz;
      d[o + 19] = first + Math.floor(Math.random() * versions) + Math.random() * 0.99 + (lies ? 64 : to ? 128 : 0);
      if (e.burns !== undefined) {
        d[o + 20] = packed(a);
        d[o + 21] = packed(b);
      } else {
        const m = Math.random();
        d[o + 20] = pack(a.r + (b.r - a.r) * m, a.g + (b.g - a.g) * m, a.b + (b.b - a.b) * m);
        d[o + 21] = end < 0 ? d[o + 20] : end;
      }
      d[o + 22] = traits;
      d[o + 23] = e.burns !== undefined ? -Math.max(0.001, e.burns) : (e.hot ?? 0);
      this.last = Math.max(this.last, born + life);
    }
    this.dirty = Math.min(this.max, this.dirty + count);
    this.used = Math.min(this.max, this.used + count);
  }

  update(): void {
    if (this.dirty) {
      // Only what's new goes to the graphics card.
      const tail = Math.min(this.dirty, this.max - this.dirtyFrom);
      this.buffer.addUpdateRange(this.dirtyFrom * STRIDE, tail * STRIDE);
      if (this.dirty > tail) this.buffer.addUpdateRange(0, (this.dirty - tail) * STRIDE);
      this.buffer.needsUpdate = true;
      this.dirty = 0;
    }
    if (this.now.value > this.last) this.next = this.used = 0; // all gone: start over
    this.mesh.geometry.instanceCount = this.used;
    this.mesh.visible = this.used > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}

export class Particles {
  // Fewer particles on lower settings: every emit is scaled by this.
  readonly density: number;
  private material: THREE.ShaderMaterial;
  private air: Pool;
  // Marks and rings on floors and walls: drawn first, so fire and smoke in
  // front of them cover them up.
  private flat: Pool;

  // most: how many at once (default: plenty, for everyone to share).
  constructor(parent: THREE.Object3D, most?: number) {
    const q = quality();
    this.density = q === "low" ? 0.35 : q === "high" ? 0.7 : 1;
    this.material = particleMaterial();
    this.air = new Pool(parent, this.material, most ?? MAX[q], 10);
    this.flat = new Pool(parent, this.material, most ? 8 : MAX[q] / 10, 3);
  }

  emit(e: Emit): void {
    (e.lies ? this.flat : this.air).emit(e, this.density);
  }

  update(dt: number): void {
    this.material.uniforms.now.value += dt;
    this.air.update();
    this.flat.update();
  }

  dispose(): void {
    this.air.dispose();
    this.flat.dispose();
    this.material.dispose();
  }
}

// One shared pool per game (set by Game.ts), so any module can emit.
let shared: Particles | null = null;
export const particles = {
  set(p: Particles | null): void {
    shared = p;
  },
  emit(e: Emit): void {
    shared?.emit(e);
  },
  get density(): number {
    return shared?.density ?? 0;
  },
};
