// Light that fills the level: every lamp, torch, window and portal, light
// bouncing off floors and walls, and how much sky each spot can see. A
// background thread works it out when a level loads (bakeLight.ts); this
// hands it to the graphics card, and teaches every lit material to use it.
//
// Whoever builds the level calls worldLight.add() for each lamp, then
// worldLight.bake() once. Until the answer comes back (well under a second
// for an arena), surfaces are lit by the sun and sky alone; then the lamps
// fade in.
//
// Moving or flashing lights (spells, flickering flames) are real three.js
// lights instead: see lightPool.ts.

import * as THREE from "three";
import { SMALL_THING, type SolidMap, STOPS_SPELLS } from "../../../shared/src/levels/solidMap.ts";
import type { Box, Level } from "../../../shared/src/levels/types.ts";
import { quality } from "../quality.ts";
import { type BakeJob, type BakeResult, BOX_STRIDE, LIGHT_STRIDE, type SunJob } from "./bakeLight.ts";

export type FixedLight = { pos: THREE.Vector3 | readonly [number, number, number]; color: THREE.ColorRepresentation; intensity: number; distance: number };

function texture3d(data: Uint16Array | Uint8Array, w: number, h: number, d: number): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(data as Uint8Array<ArrayBuffer>, w, h, d);
  t.format = THREE.RGBAFormat;
  t.type = data instanceof Uint16Array ? THREE.HalfFloatType : THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.unpackAlignment = 4;
  t.needsUpdate = true;
  return t;
}
const EMPTY_LIGHT = texture3d(new Uint16Array(4), 1, 1, 1);
const EMPTY_FROM = texture3d(new Uint8Array(4), 1, 1, 1);
EMPTY_LIGHT.userData.shared = EMPTY_FROM.userData.shared = true; // (screen.ts)

const NO_ROOF = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
NO_ROOF.needsUpdate = true;
NO_ROOF.userData.shared = true;

const uniforms = {
  uWorldLight: { value: EMPTY_LIGHT },
  uWorldFrom: { value: EMPTY_FROM },
  uWorldMin: { value: new THREE.Vector3() },
  uWorldInv: { value: new THREE.Vector3(1, 1, 1) },
  // How far it has faded in (0..1), a grid cell's size, and how much of the
  // sky's light even the darkest corner gets (so nothing is pitch black).
  uWorldOn: { value: new THREE.Vector3(0, 1, 0.34) },
  // For what floats in the air (AIR_LIGHT): the open sky's light, and the sun's.
  uAirSky: { value: new THREE.Color(1, 1, 1) },
  uAirSun: { value: new THREE.Color(1, 1, 1) },
  uToSun: { value: new THREE.Vector3(0, 1, 0) },
  // A forest's leaves (leafRoof): how much of the sky gets through them, and how
  // high the ground is below; and where that is (corner x, z, 1 / size).
  uRoof: { value: NO_ROOF },
  uRoofAt: { value: new THREE.Vector4() },
};

const ROOF = /* glsl */ `
uniform sampler2D uRoof;
uniform vec4 uRoofAt;
// How much of the sky's light the leaves over this spot let through.
float leafRoof( vec3 p ) {
	if ( uRoofAt.z <= 0.0 ) return 1.0;
	vec2 t = ( p.xz - uRoofAt.xy ) * uRoofAt.zw;
	if ( any( lessThan( t, vec2( 0.0 ) ) ) || any( greaterThan( t, vec2( 1.0 ) ) ) ) return 1.0;
	vec4 r = textureLod( uRoof, t, 0.0 );
	return mix( r.r, 1.0, smoothstep( 4.0, 13.0, p.y - r.g * 31.875 + 10.0 ) );
}
`;

const DECLARE = /* glsl */ `
${ROOF}
uniform sampler3D uWorldLight;
uniform sampler3D uWorldFrom;
uniform vec3 uWorldMin;
uniform vec3 uWorldInv;
uniform vec3 uWorldOn;
struct WorldSpot {
	vec3 light; // from lamps and bounces
	float sky;  // share of the sky in view
	float sun;  // share of the sun in view
};
// The light where this pixel is, looked up a little way off its surface.
WorldSpot worldSpotAt( vec3 viewPos, vec3 viewNormal ) {
	WorldSpot s = WorldSpot( vec3( 0.0 ), 1.0, 1.0 );
	vec3 p = cameraPosition + viewPos * mat3( viewMatrix );
	float leaves = leafRoof( p );
	s.sky = mix( 0.42, 1.0, leaves );
	s.sun = mix( 0.10, 1.0, leaves );
	if ( uWorldOn.x <= 0.0 ) return s;
	vec3 n = viewNormal * mat3( viewMatrix );
	vec3 t = ( p + n * uWorldOn.y * 0.75 - uWorldMin ) * uWorldInv;
	if ( any( lessThan( t, vec3( 0.0 ) ) ) || any( greaterThan( t, vec3( 1.0 ) ) ) ) return s;
	vec4 a = texture( uWorldLight, t );
	vec4 b = texture( uWorldFrom, t );
	vec3 from = b.xyz * 2.0 - 1.0;
	float focus = 0.75 * length( from ); // 1: from one place; 0: from all around
	s.light = a.rgb * ( ( 1.0 - focus ) * 0.5 + 0.75 * max( dot( n, from ), 0.0 ) ) * uWorldOn.x;
	s.sky *= mix( 1.0, mix( uWorldOn.z, 1.0, a.a ), uWorldOn.x );
	s.sun *= mix( 1.0, b.a, uWorldOn.x );
	return s;
}
`;

// The same for smoke, dust and other things without a surface of their own, to
// use in a hand-written shader's vertex part: how much light reaches a spot
// from all around it, and how much from the sun. (Divide by pi, as for a wall.)
export const AIR_LIGHT = /* glsl */ `
${ROOF}
uniform highp sampler3D uWorldLight;
uniform highp sampler3D uWorldFrom;
uniform vec3 uWorldMin;
uniform vec3 uWorldInv;
uniform vec3 uWorldOn;
uniform vec3 uAirSky;
uniform vec3 uAirSun;
uniform vec3 uToSun;
void airLight( vec3 p, out vec3 around, out vec3 sun ) {
  float leaves = leafRoof( p );
  around = uAirSky * mix( 0.42, 1.0, leaves );
  sun = uAirSun * mix( 0.10, 1.0, leaves );
  vec3 t = ( p - uWorldMin ) * uWorldInv;
  if ( uWorldOn.x <= 0.0 || any( lessThan( t, vec3( 0.0 ) ) ) || any( greaterThan( t, vec3( 1.0 ) ) ) ) return;
  vec4 a = textureLod( uWorldLight, t, 0.0 );
  float sky = mix( 1.0, mix( uWorldOn.z, 1.0, a.a ), uWorldOn.x );
  around *= sky;
  around = mix( vec3( dot( around, vec3( 0.3, 0.59, 0.11 ) ) ), around, sky ) + a.rgb * 0.6 * uWorldOn.x;
  sun *= mix( 1.0, textureLod( uWorldFrom, t, 0.0 ).a, uWorldOn.x );
}
`;

let installed = false;
// Call once, before any material is compiled.
export function installWorldLight(): void {
  if (installed) return;
  installed = true;
  const chunk = THREE.ShaderChunk as Record<string, string>;
  const patch = (name: string, find: string, replace: string) => {
    if (!chunk[name].includes(find)) return console.warn(`world light: three.js's ${name} changed`);
    chunk[name] = chunk[name].replace(find, () => replace);
  };
  chunk.lights_pars_begin += DECLARE;
  patch("lights_fragment_begin", "IncidentLight directLight;", "WorldSpot worldSpot = worldSpotAt( geometryPosition, geometryNormal );\nIncidentLight directLight;");
  // Beyond the shadow map's reach (and on things that skip it), whether the
  // sun shines somewhere comes from the grid.
  patch(
    "lights_fragment_begin",
    "getDirectionalLightInfo( directionalLight, directLight );",
    /* glsl */ `getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		vec2 shadowEdge = min( vDirectionalShadowCoord[ i ].xy, 1.0 - vDirectionalShadowCoord[ i ].xy );
		directLight.color *= receiveShadow ? mix( worldSpot.sun, 1.0, clamp( min( shadowEdge.x, shadowEdge.y ) * 16.0, 0.0, 1.0 ) ) : worldSpot.sun;
		#else
		directLight.color *= worldSpot.sun;
		#endif`,
  );
  // (Indoors, what's left of the sky's light is gray: no blue from above, no
  // green from the lawn.)
  patch(
    "lights_fragment_begin",
    "#ifdef USE_LIGHT_PROBES_GRID",
    `irradiance = mix( vec3( dot( irradiance, vec3( 0.3, 0.59, 0.11 ) ) ), irradiance, worldSpot.sky ) * worldSpot.sky + worldSpot.light;

	#ifdef USE_LIGHT_PROBES_GRID`,
  );
  // Indoors there's no sky to mirror.
  patch("lights_fragment_maps", "radiance += iblRadiance;", "radiance += iblRadiance * worldSpot.sky * worldSpot.sky;");
  // Every material gets the textures. (One that sets its own
  // onBeforeCompile has to call withWorldLight itself.)
  THREE.Material.prototype.onBeforeCompile = function (shader) {
    withWorldLight(shader);
  };
}

export function withWorldLight(shader: { uniforms: Record<string, { value: unknown }> }): void {
  Object.assign(shader.uniforms, uniforms);
}

// The leaves over a forest. map: for each spot of its area, how much of the sky
// you see from there, and its height ((m + 10) x 8). null: no forest here.
export function leafRoof(roof: { map: Uint8Array; w: number; h: number; area: readonly [number, number, number, number] } | null): void {
  const { uRoof, uRoofAt } = uniforms;
  if (uRoof.value !== NO_ROOF) uRoof.value.dispose();
  uRoof.value = NO_ROOF;
  uRoofAt.value.set(0, 0, 0, 0);
  if (!roof) return;
  const [x0, x1, z0, z1] = roof.area;
  const t = new THREE.DataTexture(roof.map as Uint8Array<ArrayBuffer>, roof.w, roof.h);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  uRoof.value = t;
  uRoofAt.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
}

// Lamps were set against a sky that shone through walls; now that rooms are
// really indoors, they have more to do.
const LAMPS = 1.7;

// Where the sun moves: seconds between two looks at what it reaches.
const sunEvery = () => (quality() === "low" ? 14 : 8);

export type SkyLight = { toSun: THREE.Vector3; sun: THREE.Color; sunIntensity: number; hemi: THREE.Color; hemiIntensity: number; ground?: THREE.Color };

const sunLight = (sky: SkyLight) => {
  const rgb = (c: THREE.Color, k: number): [number, number, number] => [c.r * k, c.g * k, c.b * k];
  return { toSun: sky.toSun.toArray() as [number, number, number], sunLight: rgb(sky.sun, sky.sunIntensity), skyLight: rgb(sky.hemi, sky.hemiIntensity) };
};

class WorldLight {
  private lights: FixedLight[] = [];
  private worker: Worker | null = null;
  private wanted = 0;
  private done = new Map<string, BakeResult>(); // levels seen this visit, newest last
  private keys = new Map<number, string>();
  private fade = 0;
  private next = 1;
  private kept = 0; // the job whose level the worker remembers (its sun moves)
  private sunIn = 0; // seconds until the next SunJob
  private asked = 0; // the SunJob being worked on

  // A new level: forget the old one's lamps.
  begin(): void {
    leafRoof(null);
    this.lights = [];
    this.wanted = 0;
    this.fade = 0;
    this.kept = this.asked = 0;
    uniforms.uWorldOn.value.x = 0;
  }

  add(light: FixedLight): void {
    this.lights.push(light);
  }

  // Everything's been added: work it out. `gone` says which boxes aren't
  // there for this player (barriers they've opened). `moves`: the sun won't stay
  // where it is (see follow).
  bake(level: Level, sky: SkyLight, gone: (box: Box) => boolean, moves = false): void {
    this.air(sky);
    const boxes = level.boxes.filter((b) => !b.gate && !gone(b) && b.part !== "leaves" && !b.clear && !b.solid);
    const map = level.boxes.find((b) => b.solid);
    const key = `${level.id}:${quality()}:${boxes.length}:${this.lights.length}`;
    const ready = this.done.get(key);
    // (With a moving sun, what we have is of another hour: good for a start.)
    if (ready) this.show(ready);
    if (ready && !moves) return;
    const job = this.job(level, boxes, sky, map);
    job.keep = moves;
    if (moves) this.kept = job.id;
    this.sunIn = sunEvery();
    this.wanted = job.id;
    this.keys.set(job.id, key);
    try {
      this.worker ??= this.start();
      this.worker.postMessage(job);
    } catch (e) {
      console.warn("no background thread for lighting:", e); // stays sun and sky only
    }
  }

  // The sky's light on what floats in the air.
  private air(sky: SkyLight): void {
    uniforms.uAirSky.value.copy(sky.hemi).lerp(sky.ground ?? sky.hemi, 0.35).multiplyScalar(sky.hemiIntensity);
    uniforms.uAirSun.value.copy(sky.sun).multiplyScalar(sky.sunIntensity);
    uniforms.uToSun.value.copy(sky.toSun).normalize();
  }

  // Every frame under a moving sun: now and then, look again at what it
  // reaches. `jumped`: the moon took over from the sun, or the other way round.
  follow(sky: SkyLight, dt: number, jumped: boolean): void {
    this.air(sky);
    this.sunIn = jumped ? 0 : this.sunIn - dt;
    if (this.sunIn > 0 || !this.kept || !this.worker || this.wanted || this.asked) return;
    this.sunIn = sunEvery();
    const job: SunJob = { id: this.next++, of: this.kept, ...sunLight(sky) };
    this.asked = job.id;
    this.worker.postMessage(job);
  }

  private start(): Worker {
    const worker = new Worker(new URL("./bakeLight.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<BakeResult>) => {
      const key = this.keys.get(e.data.id);
      this.keys.delete(e.data.id);
      if (key) {
        this.done.set(key, e.data);
        if (this.done.size > 5) this.done.delete(this.done.keys().next().value!);
      }
      if (e.data.id === this.wanted) this.show(e.data);
      else if (e.data.id === this.asked) {
        this.asked = 0;
        this.renew(e.data);
      }
    };
    return worker;
  }

  private job(level: Level, boxes: Box[], sky: SkyLight, map?: Box): BakeJob {
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    const palette: number[] = [];
    const known = new Map<string, number>();
    const data = new Float32Array(boxes.length * BOX_STRIDE);
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const colorOf = (hex: string): number => {
      let color = known.get(hex);
      if (color === undefined) {
        color = Math.min(253, known.size);
        known.set(hex, color);
        const c = new THREE.Color(hex);
        palette[color * 3] = c.r;
        palette[color * 3 + 1] = c.g;
        palette[color * 3 + 2] = c.b;
      }
      return color;
    };
    if (map) {
      for (let a = 0; a < 3; a++) {
        min[a] = map.pos[a] - map.size[a] / 2;
        max[a] = map.pos[a] + map.size[a] / 2;
      }
    }
    boxes.forEach((b, i) => {
      const color = colorOf(b.color);
      q.setFromEuler(e.set(...(b.rot ?? [0, 0, 0])));
      data.set([...b.pos, b.size[0] / 2, b.size[1] / 2, b.size[2] / 2, q.x, q.y, q.z, q.w, color], i * BOX_STRIDE);
      const r = b.rot ? Math.hypot(...b.size) / 2 : 0;
      for (let a = 0; a < 3; a++) {
        min[a] = Math.min(min[a], b.pos[a] - (r || b.size[a] / 2));
        max[a] = Math.max(max[a], b.pos[a] + (r || b.size[a] / 2));
      }
    });
    min[1] = Math.max(min[1], -30) - 0.2;
    max[1] += 1.6;
    const lights = new Float32Array(this.lights.length * LIGHT_STRIDE);
    this.lights.forEach((l, i) => {
      const c = new THREE.Color(l.color).multiplyScalar(l.intensity * LAMPS);
      const p = l.pos instanceof THREE.Vector3 ? l.pos.toArray() : l.pos;
      lights.set([p[0], p[1], p[2], c.r, c.g, c.b, l.distance], i * LIGHT_STRIDE);
    });
    return {
      ...(map ? { solid: solidJob(map.solid!, colorOf) } : {}),
      id: this.next++,
      boxes: data,
      palette: new Float32Array(palette),
      lights,
      ...sunLight(sky),
      min,
      max,
      // (A great castle needs more of both, or its rooms blur together and
      // light leaks through their walls.)
      cells: (quality() === "low" ? 80_000 : 170_000) * (level.lightDetail ?? 1),
      blocks: 2_600_000 * (level.lightDetail ?? 1),
    };
  }

  // The same grid with new light in it.
  private renew(r: BakeResult): void {
    const [light, from] = [uniforms.uWorldLight.value, uniforms.uWorldFrom.value];
    light.image.data = r.light as unknown as Uint8Array<ArrayBuffer>;
    from.image.data = r.from as Uint8Array<ArrayBuffer>;
    light.needsUpdate = from.needsUpdate = true;
  }

  private show(r: BakeResult): void {
    const again = this.fade > 0; // (a cached one was there already)
    this.free();
    uniforms.uWorldLight.value = texture3d(r.light, ...r.size);
    uniforms.uWorldFrom.value = texture3d(r.from, ...r.size);
    uniforms.uWorldMin.value.set(...r.min);
    uniforms.uWorldInv.value.set(1 / (r.size[0] * r.cell), 1 / (r.size[1] * r.cell), 1 / (r.size[2] * r.cell));
    uniforms.uWorldOn.value.y = r.cell;
    this.wanted = 0;
    if (!again) this.fade = 0.001;
  }

  private free(): void {
    if (uniforms.uWorldLight.value !== EMPTY_LIGHT) uniforms.uWorldLight.value.dispose();
    if (uniforms.uWorldFrom.value !== EMPTY_FROM) uniforms.uWorldFrom.value.dispose();
    uniforms.uWorldLight.value = EMPTY_LIGHT;
    uniforms.uWorldFrom.value = EMPTY_FROM;
  }

  // Fades the lamps in once they're ready.
  update(dt: number): void {
    if (this.fade > 0 && this.fade < 1) this.fade = Math.min(1, this.fade + dt / 0.6);
    uniforms.uWorldOn.value.x = this.fade;
  }

  // Is the current level's light in place? (For tests.)
  get ready(): boolean {
    return this.fade >= 1;
  }

  // Draws something that isn't in the level (the Wardrobe's turntable), so
  // none of its light falls there.
  without(draw: () => void): void {
    const { uWorldLight: light, uWorldFrom: from, uWorldOn: on } = uniforms;
    const was = [light.value, from.value, on.value.x] as const;
    light.value = EMPTY_LIGHT;
    from.value = EMPTY_FROM;
    on.value.x = 0;
    draw();
    [light.value, from.value, on.value.x] = was;
  }

  // Leaving the game: free the graphics memory (the results are kept, so
  // coming back is instant).
  dispose(): void {
    this.begin();
    this.free();
  }
}

export const worldLight = new WorldLight();

// What of a map of other shapes stops light: the solids you can see, and the land.
function solidJob(map: SolidMap, colorOf: (hex: string) => number): NonNullable<BakeJob["solid"]> {
  const colors = map.head.palette.map(([hex]) => colorOf(hex));
  const [at, planes, bounds, grow, kind]: [number[], number[], number[], number[], number[]] = [[0], [], [], [], []];
  for (let h = 0; h < map.hulls; h++) {
    if (map.hullColor[h] === 255 || !(map.flags[h] & STOPS_SPELLS)) continue;
    // How thin it is: from each side, how far to the corner farthest from it.
    let thin = Infinity;
    for (let p = map.planeAt[h] * 4; p < map.planeAt[h + 1] * 4; p += 4) {
      const [a, b, c, d] = map.planes.subarray(p, p + 4);
      planes.push(a, b, c, d);
      let deep = 0;
      for (let i = map.cornerAt[h] * 3; i < map.cornerAt[h + 1] * 3; i += 3) deep = Math.max(deep, d - (a * map.corners[i] + b * map.corners[i + 1] + c * map.corners[i + 2]) / 200);
      thin = Math.min(thin, deep);
    }
    at.push(planes.length / 4);
    bounds.push(...map.bounds.subarray(h * 6, h * 6 + 6));
    grow.push(thin);
    kind.push(colors[map.hullColor[h]]);
  }
  const [land, landKind]: [number[], number[]] = [[], []];
  for (let t = 0; t < map.triFlags.length; t++) {
    if (map.triColor[t] === 255 || map.triFlags[t] & SMALL_THING || !(map.triFlags[t] & STOPS_SPELLS)) continue;
    for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) land.push(map.points[map.tris[t * 3 + k] * 3 + a] / 200);
    landKind.push(colors[map.triColor[t]]);
  }
  return { at: new Uint32Array(at), planes: new Float32Array(planes), bounds: new Float32Array(bounds), thin: new Float32Array(grow), kind: new Uint8Array(kind), land: new Float32Array(land), landKind: new Uint8Array(landKind) };
}
