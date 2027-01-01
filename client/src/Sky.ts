// The sky: a big dome around the camera with a color gradient (deep blue
// overhead, pale at the horizon), a sun with a soft glow, and clouds drifting
// slowly overhead. The fog uses the horizon color, so far-away things fade
// into the sky instead of into a flat wall.
//
// Game-dev note: the dome is drawn "inside out" (BackSide) and follows the
// camera, so you can never reach its edge. Its color is worked out per pixel
// by a small shader from the direction you're looking. The clouds are part of
// it: layers of noise on a flat ceiling high above, lit from the sun's side.
//
// Some maps have one hour of the day forever; on the others time passes
// (dayCycle.ts). The colors and directions in here then change a little every
// frame. Whoever needs them keeps the object itself, not a copy.

import * as THREE from "three";
import { hasDays, hourAt, isMoonlit, lightFrom, momentAt, moonPath, skyDirection, type SkyMoment, strength, sunPath } from "./dayCycle.ts";
import { SKY_LAST } from "./graphics/drawOrder.ts";
import { noiseTexture } from "./graphics/noiseTexture.ts";
import { swapLook } from "./graphics/textures.ts";
import type { MapLook } from "./looks/mapLook.ts";
import type { Level } from "../../shared/src/levels/types.ts";

export type SkyStyle = "day" | "dusk" | "golden" | "night";

type Preset = {
  top: string;
  horizon: string;
  ground: string; // below the horizon (rarely seen)
  sun: string;
  sunElevation: number; // degrees above the horizon
  sunAzimuth: number; // degrees, 0 = north (-Z), clockwise
  sunLight: string; // the directional light's color
  cloud: string;
  hemiSky: string; // light from the sky dome (Game.ts's hemisphere light)
  hemiGround: string;
  hemi: number;
  sunIntensity: number;
  stars?: boolean;
  fog: [number, number]; // near and far, meters
};

const PRESETS: Record<SkyStyle | "dawn", Preset> = {
  day: {
    top: "#2f6fd6",
    horizon: "#cfe4f7",
    ground: "#9fb6c9",
    sun: "#fff6d8",
    sunElevation: 55,
    sunAzimuth: 115,
    sunLight: "#fff4d6",
    cloud: "#ffffff",
    hemiSky: "#dfe9ff",
    hemiGround: "#4d6b3c",
    hemi: 1.6,
    sunIntensity: 2.2,
    fog: [60, 260],
  },
  dusk: {
    top: "#27306e",
    horizon: "#f5a27c",
    ground: "#6e4a5f",
    sun: "#ffc06a",
    sunElevation: 14,
    sunAzimuth: 250,
    sunLight: "#ffb987",
    cloud: "#f7c6c9",
    hemiSky: "#c9b6e8",
    hemiGround: "#4d3c5c",
    hemi: 1.3,
    sunIntensity: 2.2,
    stars: true,
    fog: [60, 260],
  },
  // Late afternoon: long shadows and warm light (the academy).
  golden: {
    top: "#3d6fc9",
    horizon: "#ffd9a6",
    ground: "#a88f7a",
    sun: "#ffe2a8",
    sunElevation: 28,
    sunAzimuth: 214, // on the academy's front, from the left
    sunLight: "#ffd9a0",
    cloud: "#fff0dc",
    hemiSky: "#d6e2ff",
    hemiGround: "#5a6b3c",
    hemi: 1.45,
    sunIntensity: 2.6,
    fog: [70, 280],
  },
  // Just before the sun is up: pink and cool. (Only passed through.)
  dawn: {
    top: "#37508f",
    horizon: "#f3b7a4",
    ground: "#7a6478",
    sun: "#ffc890",
    sunElevation: 6,
    sunAzimuth: 100,
    sunLight: "#ffc7a0",
    cloud: "#f9cdc8",
    hemiSky: "#c3c4ec",
    hemiGround: "#4a4a5c",
    hemi: 1.2,
    sunIntensity: 2.2,
    stars: true,
    fog: [55, 240],
  },
  // Moonlit: deep blue, stars, cool light.
  night: {
    top: "#060a24",
    horizon: "#28325e",
    ground: "#141a33",
    sun: "#dfe8ff",
    sunElevation: 38,
    sunAzimuth: 160,
    sunLight: "#9fb4ff",
    cloud: "#6a7399",
    hemiSky: "#6f7fc0",
    hemiGround: "#202842",
    hemi: 0.9,
    sunIntensity: 0.9,
    stars: true,
    fog: [45, 200],
  },
};

const DOME_RADIUS = 450;
const TURN_MS = 500; // the light moves this often (each time, all shadows are drawn anew)
const MOON = "#e4ebff";

type Mood = {
  top: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  cloud: THREE.Color;
  sun: THREE.Color; // its disc
  sunLight: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemi: number;
  sunIntensity: number;
  cover: number; // how thin a cloud may be (lower: more clouds)
  stars: number;
  near: number; // the fog's
  far: number;
  haze: number; // how far off the land outside fades
  pictures: THREE.Vector3; // which of the OpenGameArt skies: day, morning, night
};

const COLORS = ["top", "horizon", "ground", "cloud", "sun", "sunLight", "hemiSky", "hemiGround"] as const;
const NUMBERS = ["hemi", "sunIntensity", "cover", "stars", "near", "far", "haze"] as const;

function moodOf(style: SkyStyle | "dawn"): Mood {
  const p = PRESETS[style];
  const low = p.sunElevation < 20;
  return {
    ...(Object.fromEntries(COLORS.map((k) => [k, new THREE.Color(p[k])])) as Record<(typeof COLORS)[number], THREE.Color>),
    hemi: p.hemi,
    sunIntensity: p.sunIntensity,
    cover: p.stars ? 0.5 : 0.56,
    stars: p.stars ? (low ? 0.45 : 1) : 0,
    near: p.fog[0],
    far: p.fog[1],
    haze: p.stars && !low ? 230 : 300,
    pictures: new THREE.Vector3(+(style === "day"), +(style !== "day" && style !== "night"), +(style === "night")),
  };
}

export class Sky {
  // Where the light with the shadows comes from (the sun, or the moon), and
  // what it is.
  readonly sunDirection = new THREE.Vector3();
  readonly light = { toSun: this.sunDirection, sun: new THREE.Color(), sunIntensity: 0, hemi: new THREE.Color(), ground: new THREE.Color(), hemiIntensity: 0 };
  readonly mood: Mood; // right now
  readonly horizon: THREE.Color;
  // The glow in the sky, for what fades into it: where it is, and its color.
  readonly glowDirection = new THREE.Vector3();
  readonly glow = new THREE.Color();
  readonly daylight = { value: 1 }; // 1 by day, less in the dark: for things that light themselves (water)
  readonly haze = { value: 300 };
  readonly moves: boolean; // does time pass here, or can someone change it?
  turned = true; // did the light move this frame?
  jumped = false; // ...from the sun to the moon or back, or to another hour altogether?
  hour = 12;
  look: MapLook = "storybook"; // the old and the modern look have a sky of their own (looks/mapLook.ts)
  private lookWas: MapLook = "storybook";
  pinned: number | null; // always this hour (the room's day or night setting; tests and pictures)
  private own: Mood | null; // a map with a mood of its own: what it is when no hour is pinned
  private moments: Record<SkyMoment, Mood> | null = null;
  private moonlit = false;
  private step = NaN;
  private was: number | null = null; // pinned, last time
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private fog: THREE.Fog;
  private clearAir = 1;
  private time = { value: Math.random() * 500 };
  private ownSun = new THREE.Vector3();
  private toSun = new THREE.Vector3();
  private toMoon = new THREE.Vector3(0, -1, 0);
  private sunGlow = new THREE.Color();
  private moonGlow = new THREE.Color(0, 0, 0);
  private moonUp = { value: 0 };
  private cloudLit = new THREE.Vector2();
  private cover = { value: 0 };
  private starlight = { value: 0 };
  private flat = { value: 0 }; // 1: clouds with hardly any shape to them
  private clouds: boolean;

  // The dome and clouds go into `parent` (the level's group, so they go when
  // the level does); the fog is set on the scene. now: the server's clock.
  // held: in a room where day and night can be switched, what `pinned` starts at.
  constructor(parent: THREE.Object3D, scene: THREE.Scene, level: Level, clouds: boolean, now: number, held?: number | null) {
    const style = level.skyStyle ?? "day";
    this.own = hasDays(level) ? null : moodOf(style);
    this.moves = !this.own || held !== undefined;
    this.pinned = held ?? null;
    this.clouds = clouds;
    const p = PRESETS[style];
    const mood = (this.mood = moodOf(style));
    this.horizon = mood.horizon;
    if (this.moves) {
      // (At night the "sun" in the list is the moon: the real one goes down
      // the color it was at dusk.)
      const dusk = moodOf("dusk");
      const night = { ...moodOf("night"), sun: dusk.sun, sunLight: dusk.sunLight, sunIntensity: dusk.sunIntensity };
      this.moments = { night, dawn: moodOf("dawn"), golden: moodOf("golden"), day: moodOf("day"), dusk };
    }
    if (this.own) skyDirection(this.ownSun, p.sunElevation, p.sunAzimuth);

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(DOME_RADIUS, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: mood.top },
          horizon: { value: mood.horizon },
          ground: { value: mood.ground },
          sunColor: { value: mood.sun },
          sunDir: { value: this.toSun },
          sunGlow: { value: this.sunGlow },
          moonColor: { value: new THREE.Color(MOON) },
          moonDir: { value: this.toMoon },
          moonGlow: { value: this.moonGlow },
          moonUp: this.moonUp,
          cloudColor: { value: mood.cloud },
          cloudLit: { value: this.cloudLit },
          cloudCover: this.cover,
          starlight: this.starlight,
          flatSky: this.flat,
          time: this.time,
          uNoise: { value: noiseTexture() },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 top, horizon, ground, sunColor, sunDir, moonColor, moonDir, cloudColor;
          uniform vec2 cloudLit;
          uniform vec3 sunGlow, moonGlow;
          uniform float cloudCover, starlight, moonUp, time, flatSky;
          uniform sampler2D uNoise;
          varying vec3 vDir;
          // Stars: space cut into cells, a few of which hold one.
          float stars(vec3 d) {
            vec3 p = d * 95.0;
            vec3 c = floor(p);
            vec3 h = fract(c * vec3(0.1031, 0.1030, 0.0973));
            h += dot(h, h.yxz + 33.33);
            h = fract((h.xxy + h.yxx) * h.zyx);
            if (h.x < 0.982) return 0.0;
            vec3 at = normalize(c + 0.35 + 0.3 * h.yzx) * 95.0;
            float size = 0.05 + 0.1 * h.y;
            float twinkle = 0.75 + 0.25 * sin(time * (1.0 + 3.0 * h.z) + h.y * 40.0);
            return (1.0 - smoothstep(size * 0.3, size + fwidth(p.y), length(p - at))) * (0.35 + 0.65 * h.z) * twinkle;
          }
          // How thick the clouds are at a spot on their ceiling.
          float clouds(vec2 p) {
            vec2 wind = vec2(time * 0.0016, time * 0.0006);
            float big = texture2D(uNoise, p * 0.045 + wind).g;
            float small = texture2D(uNoise, p * 0.17 + wind * 1.7 + big * 0.05).g;
            float fine = texture2D(uNoise, p * 0.55 + wind * 2.6).g;
            return big * 0.62 + small * 0.27 + fine * 0.11;
          }
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            // Pale near the horizon, deep blue overhead; a soft band below.
            vec3 sky = h > 0.0 ? mix(horizon, top, pow(h, 0.55)) : mix(horizon, ground, pow(min(-h * 4.0, 1.0), 0.7));
            float s = max(dot(d, sunDir), 0.0);
            float m = max(dot(d, moonDir), 0.0);
            // The glow around the sun and the moon, and their discs.
            sky += sunGlow * (pow(s, 6.0) * 0.18 + pow(s, 64.0) * 0.35) + moonGlow * (pow(m, 6.0) * 0.12 + pow(m, 90.0) * 0.3);
            sky = mix(sky, sunColor * 1.15, smoothstep(0.9993, 0.9997, s) * smoothstep(-0.02, 0.0, h));
            float moon = smoothstep(0.99925, 0.9994, m) * smoothstep(-0.02, 0.01, h) * moonUp;
            if (starlight > 0.0 && h > 0.0) sky += vec3(0.95, 0.93, 1.0) * stars(d) * starlight * min(1.0, h * 3.0) * (1.0 - moon);
            if (moon > 0.0) {
              // Its gray seas.
              vec3 off = (d - moonDir) * 26.0;
              float seas = smoothstep(0.42, 0.68, texture2D(uNoise, vec2(dot(off, normalize(vec3(moonDir.z, 0.0, -moonDir.x))), off.y) * 0.35 + 0.37).g);
              sky = mix(sky, moonColor * (1.12 - 0.34 * seas), moon);
            }
            if (cloudCover > 0.0 && h > 0.015) {
              vec2 p = d.xz / (h + 0.12);
              float thick = clouds(p);
              float cover = smoothstep(cloudCover - 0.08, cloudCover + 0.14, thick);
              if (cover > 0.0) {
                // Less cloud toward the sun means this side is lit.
                float toward = clouds(p + cloudLit);
                float lit = clamp(0.62 + (thick - toward) * 3.2 - smoothstep(cloudCover, cloudCover + 0.3, thick) * 0.3, 0.0, 1.0);
                vec3 shade = mix(mix(top, horizon, 0.62) * 0.8, cloudColor * 1.04, lit);
                shade += (sunGlow * pow(s, 12.0) + moonGlow * pow(m, 16.0) * 0.6) * (1.0 - cover * 0.6) * 0.5; // glowing edges by the sun
                sky = mix(sky, shade, cover * smoothstep(0.015, 0.16, h) * mix(0.94, 0.5 * smoothstep(0.05, 0.5, h), flatSky));
              }
            }
            gl_FragColor = vec4(sky, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    );
    this.dome.renderOrder = SKY_LAST;
    this.dome.frustumCulled = false;
    parent.add(this.dome);
    scene.background = null;
    scene.fog = this.fog = new THREE.Fog(this.horizon, mood.near, mood.far);
    this.clearAir = level.clearAir ?? 1;
    this.pass(now);

    // The OpenGameArt look: Kenney's sky panoramas (with their own clouds),
    // and a sun flare and a moon.
    swapLook([this.dome], (a) => {
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(DOME_RADIUS, 48, 24),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          fog: false,
          uniforms: { day: { value: a.sky.day }, morning: { value: a.sky.morning }, night: { value: a.sky.night }, share: { value: mood.pictures } },
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }`,
          fragmentShader: /* glsl */ `
            uniform sampler2D day, morning, night;
            uniform vec3 share;
            varying vec2 vUv;
            void main() {
              gl_FragColor = vec4(texture2D(day, vUv).rgb * share.x + texture2D(morning, vUv).rgb * share.y + texture2D(night, vUv).rgb * share.z, 1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
        }),
      );
      sphere.renderOrder = SKY_LAST;
      sphere.frustumCulled = false;
      const orb = (map: THREE.Texture, blending: THREE.Blending, size: number): THREE.Sprite => {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending, depthWrite: false, fog: false, toneMapped: false }));
        sprite.scale.setScalar(DOME_RADIUS * size);
        sprite.renderOrder = -1;
        sprite.frustumCulled = false;
        return sprite;
      };
      const sun = orb(a.sun, THREE.AdditiveBlending, 0.3);
      const moon = orb(a.moon, THREE.NormalBlending, 0.13);
      parent.add(sphere, sun, moon);
      this.oga = { sphere, sun, moon };
      return [sphere, sun, moon];
    });
  }

  private oga: { sphere: THREE.Mesh; sun: THREE.Sprite; moon: THREE.Sprite } | null = null;

  // Is this a map's own sky, that doesn't change?
  private get still(): boolean {
    return !!this.own && this.pinned === null;
  }

  private keepOwn(own: Mood): void {
    const { mood, light } = this;
    this.step = NaN; // (the next hour that's pinned turns the light)
    for (const c of COLORS) mood[c].copy(own[c]);
    for (const n of NUMBERS) mood[n] = own[n];
    mood.pictures.copy(own.pictures);
    this.sunDirection.copy(this.ownSun);
    this.toSun.copy(this.ownSun);
    this.toMoon.set(0, -1, 0);
    this.glowDirection.copy(this.ownSun);
    this.sunGlow.copy(mood.sun);
    this.glow.copy(mood.sun);
    this.moonGlow.set(0, 0, 0);
    this.moonUp.value = 0;
    this.daylight.value = 1;
    this.cloudLit.set(this.toSun.x, this.toSun.z).setLength(0.22);
    light.sun.copy(mood.sunLight);
    light.sunIntensity = mood.sunIntensity;
  }

  // The sky at this moment (ms on the server's clock).
  private pass(now: number): void {
    const { mood, light } = this;
    this.turned = this.jumped = this.pinned !== this.was || this.look !== this.lookWas;
    this.lookWas = this.look;
    this.was = this.pinned;
    if (this.still) this.keepOwn(this.own!);
    else if (this.moments) {
      const hour = (this.hour = this.pinned ?? hourAt(now));
      const { from, to, k } = momentAt(hour);
      const [a, b] = [this.moments[from], this.moments[to]];
      for (const c of COLORS) mood[c].copy(a[c]).lerp(b[c], k);
      for (const n of NUMBERS) mood[n] = a[n] + (b[n] - a[n]) * k;
      mood.pictures.copy(a.pictures).lerp(b.pictures, k);

      const [sun, moon] = [sunPath(hour), moonPath(hour)];
      skyDirection(this.toSun, sun.elevation, sun.azimuth);
      skyDirection(this.toMoon, moon.elevation, moon.azimuth);
      // The sky still glows for a while where the sun went down.
      const [sunGlow, moonGlow] = [THREE.MathUtils.smoothstep(sun.elevation, -14, 0), THREE.MathUtils.smoothstep(moon.elevation, 14, 26)];
      this.sunGlow.copy(mood.sun).multiplyScalar(sunGlow);
      this.moonGlow.set(PRESETS.night.sun).multiplyScalar(moonGlow);
      this.moonUp.value = THREE.MathUtils.smoothstep(moon.elevation, 0, 9);
      this.glowDirection.copy(sunGlow > 0 ? this.toSun : this.toMoon);
      this.glow.copy(sunGlow > 0 ? this.sunGlow : this.moonGlow);
      // Clouds are lit from the sun's side, then from nowhere, then the moon's.
      const [s, m] = [THREE.MathUtils.smoothstep(sun.elevation, -14, 4), THREE.MathUtils.smoothstep(moon.elevation, 14, 26)];
      const [sl, ml] = [Math.hypot(this.toSun.x, this.toSun.z), Math.hypot(this.toMoon.x, this.toMoon.z)];
      this.cloudLit.set((this.toSun.x / sl) * s + (this.toMoon.x / ml) * m, (this.toSun.z / sl) * s + (this.toMoon.z / ml) * m).multiplyScalar(0.22);

      // The light itself moves in small steps.
      const step = this.pinned ?? Math.floor(now / TURN_MS);
      if (step !== this.step) {
        this.step = step;
        const at = this.pinned ?? hourAt(step * TURN_MS);
        const moonlit = isMoonlit(at);
        this.turned = true;
        this.jumped ||= moonlit !== this.moonlit;
        this.moonlit = moonlit;
        lightFrom(this.sunDirection, moonlit ? moonPath(at) : sunPath(at));
      }
      light.sun.copy(mood.sunLight);
      light.sunIntensity = mood.sunIntensity * strength(sun.elevation);
      if (this.moonlit) {
        light.sun.set(PRESETS.night.sunLight);
        light.sunIntensity = PRESETS.night.sunIntensity * strength(moon.elevation);
      }
      this.daylight.value = Math.min(1, 0.3 + 0.7 * Math.max(0, (mood.hemi - PRESETS.night.hemi) / (PRESETS.dusk.hemi - PRESETS.night.hemi)));
    }
    light.hemi.copy(mood.hemiSky);
    light.ground.copy(mood.hemiGround);
    light.hemiIntensity = mood.hemi;
    this.haze.value = mood.haze;
    this.cover.value = this.clouds ? mood.cover : 0;
    this.starlight.value = this.clouds ? mood.stars : 0;
    this.flat.value = 0;
    if (this.look === "old") this.overcast();
    else if (this.look === "modern") this.natural();
    this.fog.color.copy(mood.horizon);
    this.fog.near = mood.near * this.clearAir;
    this.fog.far = mood.far * this.clearAir;
  }

  // (On such a map it's always night, and the light is the moon.)
  private get alwaysNight(): boolean {
    return this.still && this.mood.pictures.z > 0;
  }

  // The old look: one flat grey lid of cloud, and fog that hides how little is
  // drawn. (At night, the same with the light turned down.)
  private overcast(): void {
    const { mood, light } = this;
    const k = this.alwaysNight ? 0.4 : Math.min(1, 0.34 + 0.66 * this.daylight.value ** 1.5);
    mood.horizon.set("#a8a18f").multiplyScalar(k);
    mood.top.set("#918d83").multiplyScalar(k);
    mood.ground.copy(mood.horizon); // (seen from up high, the map fades into it)
    mood.cloud.set("#b3ada0").multiplyScalar(k);
    for (const c of [this.sunGlow, this.moonGlow, this.glow]) c.setRGB(0, 0, 0);
    this.moonUp.value = this.starlight.value = 0;
    this.cover.value = 0.4;
    this.flat.value = 1;
    light.sun.set("#e9e2cf");
    light.sunIntensity = 1.9 * k;
    light.hemi.set("#cbc9c0");
    light.ground.set("#8c8270");
    light.hemiIntensity = 2.75 * k;
    [mood.near, mood.far] = [5, 72];
  }

  // The modern look: one sun, as much brighter than the sky as the real one is
  // through thin haze, and colors nobody has turned up.
  private natural(): void {
    const { mood, light } = this;
    const grey = (c: THREE.Color, k: number): THREE.Color => {
      const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
      return c.setRGB(c.r + (l - c.r) * k, c.g + (l - c.g) * k, c.b + (l - c.b) * k);
    };
    const { smoothstep } = THREE.MathUtils;
    const night = this.alwaysNight ? 1 : 1 - smoothstep(this.daylight.value, 0.2, 0.55);
    const day = smoothstep(this.daylight.value, 0.3, 1);
    const high = smoothstep(this.sunDirection.y, 0.08, 0.5); // (a low sun is warmer, and so is the haze)
    const other = new THREE.Color();
    // By day: what a sky really is, pale at the edge and blue overhead. By night, what it was, duller.
    const real = (c: THREE.Color, low: string, noon: string, k: number): void => {
      grey(c, 0.6).multiplyScalar(0.7);
      c.lerp(other.set(low).lerp(new THREE.Color(noon), high).multiplyScalar(k), 1 - night);
    };
    const bright = 0.5 + 0.5 * day;
    real(mood.top, "#7f8fa6", "#5b80ae", bright);
    real(mood.horizon, "#cfbfa9", "#c2cbd1", bright);
    real(mood.ground, "#857a6c", "#98948a", bright);
    real(mood.cloud, "#e2d3c0", "#f2f2ef", bright);
    real(light.sun, "#ffc894", "#fff1e0", 1);
    real(light.hemi, "#aab3c0", "#b9c8da", 1);
    real(light.ground, "#776c5e", "#8d8474", 1);
    for (const c of [this.sunGlow, this.glow]) grey(c, 0.7).multiplyScalar(1.2);
    this.starlight.value *= night;
    light.sunIntensity = THREE.MathUtils.lerp(1.75 * (2.1 + 0.6 * high), light.sunIntensity, night);
    light.hemiIntensity = THREE.MathUtils.lerp(0.95, light.hemiIntensity * 0.62, night);
    // (The haze is worked out properly, ModernFX.ts.)
    [mood.near, mood.far] = [180, 900];
  }

  // The sky as a reflection map (Ultra): what shiny surfaces mirror. The
  // caller disposes it.
  reflection(generator: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(this.dome.geometry, this.dome.material));
    return generator.fromScene(scene, 0, 1, DOME_RADIUS * 2);
  }

  // now: the server's clock.
  update(camera: THREE.Camera, dt: number, now: number): void {
    if (this.moves) this.pass(now);
    this.dome.position.copy(camera.position);
    if (this.oga) {
      const { sphere, sun, moon } = this.oga;
      sphere.position.copy(camera.position);
      // (On a map where it's always night, the light is the moon.)
      const night = this.still && this.mood.pictures.z > 0;
      const [toSun, toMoon] = [this.toSun, night ? this.toSun : this.toMoon];
      sun.position.copy(camera.position).addScaledVector(toSun, DOME_RADIUS * 0.85);
      moon.position.copy(camera.position).addScaledVector(toMoon, DOME_RADIUS * 0.85);
      sun.material.color.copy(night ? BLACK : this.sunGlow);
      moon.material.opacity = night ? 1 : this.moonUp.value;
    }
    this.time.value += dt;
  }
}

const BLACK = new THREE.Color(0, 0, 0);
