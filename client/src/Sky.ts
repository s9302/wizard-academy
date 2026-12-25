// The sky: a big dome around the camera with a color gradient (deep blue
// overhead, pale at the horizon), a sun with a soft glow, and clouds drifting
// slowly overhead. The fog uses the horizon color, so far-away things fade
// into the sky instead of into a flat wall.
//
// Game-dev note: the dome is drawn "inside out" (BackSide) and follows the
// camera, so you can never reach its edge. Its color is worked out per pixel
// by a small shader from the direction you're looking. The clouds are part of
// it: layers of noise on a flat ceiling high above, lit from the sun's side.

import * as THREE from "three";
import { SKY_LAST } from "./graphics/drawOrder.ts";
import { noiseTexture } from "./graphics/noiseTexture.ts";
import { swapLook } from "./graphics/textures.ts";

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

const PRESETS: Record<SkyStyle, Preset> = {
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

export class Sky {
  readonly sunDirection: THREE.Vector3;
  readonly sunColor: THREE.Color;
  readonly horizon: THREE.Color;
  readonly preset: Preset;
  private dome: THREE.Mesh;
  private time = { value: Math.random() * 500 };

  // The dome and clouds go into `parent` (the level's group, so they go when
  // the level does); the fog is set on the scene.
  constructor(parent: THREE.Object3D, scene: THREE.Scene, style: SkyStyle, clouds: boolean) {
    const p = PRESETS[style];
    const el = THREE.MathUtils.degToRad(p.sunElevation);
    const az = THREE.MathUtils.degToRad(p.sunAzimuth);
    this.sunDirection = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    this.sunColor = new THREE.Color(p.sunLight);
    this.horizon = new THREE.Color(p.horizon);
    this.preset = p;

    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(DOME_RADIUS, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(p.top) },
          horizon: { value: new THREE.Color(p.horizon) },
          ground: { value: new THREE.Color(p.ground) },
          sunColor: { value: new THREE.Color(p.sun) },
          sunDir: { value: this.sunDirection },
          cloudColor: { value: new THREE.Color(p.cloud) },
          cloudCover: { value: clouds ? (p.stars ? 0.5 : 0.56) : 0 },
          starlight: { value: clouds && p.stars ? (p.sunElevation < 20 ? 0.45 : 1) : 0 },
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
          uniform vec3 top, horizon, ground, sunColor, sunDir, cloudColor;
          uniform float cloudCover, starlight, time;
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
            float s = max(dot(d, normalize(sunDir)), 0.0);
            sky += sunColor * (pow(s, 6.0) * 0.18 + pow(s, 64.0) * 0.35); // glow around the sun
            sky = mix(sky, sunColor * 1.15, smoothstep(0.9993, 0.9997, s)); // the sun's disc
            if (starlight > 0.0 && h > 0.0) sky += vec3(0.95, 0.93, 1.0) * stars(d) * starlight * min(1.0, h * 3.0);
            if (cloudCover > 0.0 && h > 0.015) {
              vec2 p = d.xz / (h + 0.12);
              float thick = clouds(p);
              float cover = smoothstep(cloudCover - 0.08, cloudCover + 0.14, thick);
              if (cover > 0.0) {
                // Less cloud toward the sun means this side is lit.
                float toward = clouds(p + normalize(sunDir.xz + 1e-4) * 0.22);
                float lit = clamp(0.62 + (thick - toward) * 3.2 - smoothstep(cloudCover, cloudCover + 0.3, thick) * 0.3, 0.0, 1.0);
                vec3 shade = mix(mix(top, horizon, 0.62) * 0.8, cloudColor * 1.04, lit);
                shade += sunColor * pow(s, 12.0) * (1.0 - cover * 0.6) * 0.5; // glowing edges by the sun
                sky = mix(sky, shade, cover * smoothstep(0.015, 0.16, h) * 0.94);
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
    scene.fog = new THREE.Fog(this.horizon, p.fog[0], p.fog[1]);

    // The OpenGameArt look: Kenney's sky panorama (with its own clouds), and
    // a sun flare, or the moon at night, where the light comes from.
    swapLook([this.dome], (a) => {
      const kind = style === "night" ? "night" : style === "day" ? "day" : "morning";
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(DOME_RADIUS, 48, 24),
        new THREE.MeshBasicMaterial({ map: a.sky[kind], side: THREE.BackSide, depthWrite: false, fog: false }),
      );
      sphere.renderOrder = SKY_LAST;
      sphere.frustumCulled = false;
      const night = style === "night";
      const orb = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: night ? a.moon : a.sun,
          blending: night ? THREE.NormalBlending : THREE.AdditiveBlending,
          color: night ? "#ffffff" : p.sun,
          depthWrite: false,
          fog: false,
          toneMapped: false,
        }),
      );
      orb.scale.setScalar(DOME_RADIUS * (night ? 0.13 : 0.3));
      orb.renderOrder = -1;
      orb.frustumCulled = false;
      parent.add(sphere, orb);
      this.oga = { sphere, orb };
      return [sphere, orb];
    });
  }

  private oga: { sphere: THREE.Mesh; orb: THREE.Sprite } | null = null;

  // The sky as a reflection map (Ultra): what shiny surfaces mirror. The
  // caller disposes it.
  reflection(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(this.dome.geometry, this.dome.material));
    const generator = new THREE.PMREMGenerator(renderer);
    const target = generator.fromScene(scene, 0, 1, DOME_RADIUS * 2);
    generator.dispose();
    return target;
  }

  update(camera: THREE.Camera, dt: number): void {
    this.dome.position.copy(camera.position);
    if (this.oga) {
      this.oga.sphere.position.copy(camera.position);
      this.oga.orb.position.copy(camera.position).addScaledVector(this.sunDirection, DOME_RADIUS * 0.85);
    }
    this.time.value += dt;
  }
}
