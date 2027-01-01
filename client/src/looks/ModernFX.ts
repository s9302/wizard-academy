// The modern look's picture, in passes:
//
// 1. The scene, in real brightness (not yet fit for a screen), with its depths.
// 2. At half size: how much light corners and creases lose ("ambient
//    occlusion"), the small shadows right where things touch the ground, too
//    fine for the shadow map ("contact shadows"), and edges rubbed bare.
// 3. At half size: haze. Walking along each line of sight, how much sunlight
//    the dust in the air catches there: none in shade, so shafts of light show.
// 4. All of that put together.
// 5. What a camera does: it opens up in the dark and closes in the sun, blurs
//    a little when it's swung round, and what's out of focus while you aim;
//    film turns brightness into color without ever clipping; a trace of grain.
//    No bloom, no lens flare, no tint.
//
// The finished picture of pass 1 is kept for a frame: puddles mirror it
// (modernLook.ts).

import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { quality, ultra } from "../quality.ts";
import { lastFrame, modernTime } from "./modernLook.ts";

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const DEPTH = /* glsl */ `
uniform highp sampler2D uDepth;
uniform mat4 uUnproject; // the screen to where it is from the eye
uniform vec2 uNear;
float farOff(float d) { return uNear.x * uNear.y / (uNear.y - d * (uNear.y - uNear.x)); }
vec3 spotAt(vec2 uv) {
  float d = textureLod(uDepth, uv, 0.0).r;
  vec4 p = uUnproject * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float dots(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

const SHADE = /* glsl */ `
varying vec2 vUv;
uniform vec2 uTexel;
uniform mat4 uProject;
uniform vec3 uToSun; // as the eye sees it
${DEPTH}
void main() {
  float d = textureLod(uDepth, vUv, 0.0).r;
  if (d >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 p = spotAt(vUv);
  // Which way the surface faces, from its nearer neighbors on each side.
  vec3 r = spotAt(vUv + vec2(uTexel.x, 0.0)) - p, l = p - spotAt(vUv - vec2(uTexel.x, 0.0));
  vec3 u = spotAt(vUv + vec2(0.0, uTexel.y)) - p, o = p - spotAt(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(o.z) ? u : o));
  float turn = dots(gl_FragCoord.xy) * 6.2832;
  float reach = 0.75;
  float wide = min(reach * uProject[1][1] * 0.5 / max(-p.z, 0.2), 0.16);
  float dark = 0.0, bare = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float k = (float(i) + 0.5) / float(SAMPLES);
    float a = turn + float(i) * 2.39996;
    vec2 at = vUv + vec2(cos(a) * uTexel.x / uTexel.y, sin(a)) * wide * sqrt(k);
    vec3 q = spotAt(at) - p;
    float q2 = dot(q, q);
    float rise = dot(q, n);
    dark += max(0.0, rise - 0.015 + p.z * 0.0006) / (q2 + 0.02) * smoothstep(1.0, 0.4, q2 / (reach * reach));
    bare += max(0.0, -rise - 0.02) / (q2 + 0.03) * smoothstep(0.09, 0.01, q2);
  }
  float ao = clamp(1.0 - dark * 0.62 / float(SAMPLES) , 0.0, 1.0);
  // A short way toward the sun: is something right there?
  float lit = 1.0;
  float faces = dot(n, uToSun);
  if (faces > 0.05) {
    float j = dots(gl_FragCoord.yx + 7.0);
    vec3 start = p + n * (0.012 - p.z * 0.0012);
    for (int i = 0; i < 9; i++) {
      vec3 s = start + uToSun * 0.32 * (float(i) + j) / 9.0;
      vec4 c = uProject * vec4(s, 1.0);
      vec2 at = c.xy / c.w * 0.5 + 0.5;
      if (any(lessThan(at, vec2(0.0))) || any(greaterThan(at, vec2(1.0)))) break;
      float there = farOff(textureLod(uDepth, at, 0.0).r);
      float behind = -s.z - there;
      if (behind > 0.012 - p.z * 0.001 && behind < 0.22) { lit = smoothstep(0.0, 1.0, (float(i) + j) / 9.0) * 0.7; break; }
    }
    lit = mix(lit, 1.0, smoothstep(14.0, 28.0, -p.z));
  }
  gl_FragColor = vec4(ao, lit, clamp(bare * 1.3 / float(SAMPLES), 0.0, 1.0), 1.0);
}`;

// Four by four neighbors, as the noise repeats: only those at the same depth.
const SOFTEN = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrom;
uniform vec2 uTexel;
${DEPTH}
void main() {
  float here = farOff(textureLod(uDepth, vUv, 0.0).r);
  vec4 sum = vec4(0.0);
  float much = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
    vec2 at = vUv + (vec2(x, y) + 0.5) * uTexel;
    float w = max(0.02, 1.0 - abs(farOff(textureLod(uDepth, at, 0.0).r) - here) / (0.04 * here + 0.05));
    sum += textureLod(uFrom, at, 0.0) * w;
    much += w;
  }
  gl_FragColor = sum / much;
}`;

const HAZE = /* glsl */ `
varying vec2 vUv;
uniform mat4 uToWorld;
uniform vec3 uEye;
uniform vec3 uSunWay;
uniform vec3 uSun;
uniform vec3 uSky;
uniform float uThick;
uniform float uGround;
uniform mat4 uShadowView;
uniform float uShadowOn;
uniform float uFrame;
#ifdef COMPARES
uniform highp sampler2DShadow uShadow;
float sunAt(vec3 p) {
  vec4 s = uShadowView * vec4(p, 1.0);
  s.xyz /= s.w;
  if (any(lessThan(s.xyz, vec3(0.0))) || any(greaterThan(s.xyz, vec3(1.0)))) return 1.0;
  return texture(uShadow, s.xyz);
}
#else
uniform highp sampler2D uShadow;
float sunAt(vec3 p) {
  vec4 s = uShadowView * vec4(p, 1.0);
  s.xyz /= s.w;
  if (any(lessThan(s.xyz, vec3(0.0))) || any(greaterThan(s.xyz, vec3(1.0)))) return 1.0;
  return step(s.z, textureLod(uShadow, s.xy, 0.0).r);
}
#endif
${DEPTH}
void main() {
  vec3 p = spotAt(vUv);
  float far = length(p);
  vec3 way = (uToWorld * vec4(p / far, 0.0)).xyz;
  far = min(far, 160.0);
  float near = min(far, 46.0); // (no farther than the shadow map reaches)
  float j = fract(dots(gl_FragCoord.xy) + uFrame * 0.61803);
  float toward = dot(way, uSunWay);
  // Dust throws most light on forward: it glows when you look toward the sun.
  float glow = 0.35 + 0.65 * pow(1.0 + 0.36 - 1.2 * toward, -1.5) * 0.64;
  vec3 sum = vec3(0.0);
  float left = 1.0;
  float was = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float k = (float(i) + j) / float(STEPS);
    float at = near * k * k;
    float width = at - was;
    was = at;
    vec3 q = uEye + way * at;
    float thick = uThick * exp(-max(q.y - uGround, 0.0) * 0.09);
    float through = exp(-thick * width);
    vec3 light = uSun * (uShadowOn > 0.5 ? sunAt(q) : 1.0) * glow + uSky;
    sum += left * (1.0 - through) * light;
    left *= through;
  }
  // The rest of the way: as if half of it were in the sun.
  float rest = far - was;
  float mid = uEye.y + way.y * (was + rest * 0.5);
  float through = exp(-uThick * exp(-max(mid - uGround, 0.0) * 0.09) * rest);
  sum += left * (1.0 - through) * (uSun * 0.6 * glow + uSky);
  left *= through;
  gl_FragColor = vec4(sum, left);
}`;

const TOGETHER = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uShade;
uniform sampler2D uHaze;
${DEPTH}
void main() {
  vec3 c = textureLod(uScene, vUv, 0.0).rgb;
  // (One pixel that isn't a number would spoil the exposure of the whole picture.)
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  float d = textureLod(uDepth, vUv, 0.0).r;
  vec4 s = texture(uShade, vUv);
  if (d < 0.99999 && farOff(d) > 0.3) {
    c *= mix(1.0, s.r, 0.85) * mix(0.55, 1.0, s.g);
    c *= 1.0 + s.b * 0.5; // (an edge rubbed bare is paler)
  }
  // (Far hills lose their color to the air.)
  if (d < 0.99999) c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), 0.75 * smoothstep(70.0, 190.0, farOff(d)));
  vec4 h = texture(uHaze, vUv);
  gl_FragColor = vec4(c * h.a + h.rgb, 1.0);
}`;

// How bright the picture is on the whole, easing from what it was.
const METER = /* glsl */ `
uniform sampler2D uScene;
uniform sampler2D uWas;
uniform float uEase;
void main() {
  float sum = 0.0, much = 0.0;
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
    vec2 at = (vec2(x, y) + 0.5) / 8.0;
    float w = 1.3 - length(at - 0.5) * 1.4;
    sum += log2(max(dot(textureLod(uScene, at, 0.0).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.004)) * w;
    much += w;
  }
  float now = sum / much;
  float was = textureLod(uWas, vec2(0.5), 0.0).r;
  gl_FragColor = vec4(uEase >= 1.0 ? now : mix(was, now, uEase), 0.0, 0.0, 1.0);
}`;

const CAMERA = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uMeter;
uniform mat4 uMoved; // this frame's screen to the last one's
uniform float uAim;
uniform float uGrain;
uniform vec2 uSize;
uniform float uBlur;
${DEPTH}
#define saturate(a) clamp(a, 0.0, 1.0)
#include <tonemapping_pars_fragment>
float blurAt(float z, float focus) {
  // (What you hold is right in front of the eye: soft, but not gone.)
  return z < 0.45 ? 0.45 * smoothstep(0.45, 0.2, z) : min(1.0, abs(z - focus) / z * smoothstep(0.5, 3.0, abs(z - focus)) * 1.1);
}
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  float d = textureLod(uDepth, vUv, 0.0).r;
  float z = farOff(d);
  vec3 c = textureLod(uScene, vUv, 0.0).rgb;
  if (z > 0.3 && uBlur > 0.0) {
    vec4 was = uMoved * vec4(vec3(vUv, d) * 2.0 - 1.0, 1.0);
    vec2 went = (vUv - (was.xy / was.w * 0.5 + 0.5)) * uBlur;
    float swept = length(went * uSize / uSize.y);
    went *= min(1.0, 0.018 / max(swept, 1e-5));
    if (swept > 0.0012) {
      float j = dots(gl_FragCoord.xy) - 0.5;
      float n = 1.0;
      for (int i = 0; i < 6; i++) {
        vec2 at = vUv + went * ((float(i) + 0.5 + j) / 6.0 - 0.5);
        if (farOff(textureLod(uDepth, at, 0.0).r) < 0.3) continue;
        c += textureLod(uScene, at, 0.0).rgb;
        n += 1.0;
      }
      c /= n;
    }
  }
  if (uAim > 0.02) {
    float focus = clamp(farOff(textureLod(uDepth, vec2(0.5), 0.0).r), 3.0, 60.0);
    float own = blurAt(z, focus) * uAim;
    float wide = 0.0085;
    vec3 sum = c;
    float n = 1.0;
    for (int i = 0; i < 20; i++) {
      float a = float(i) * 2.39996 + dots(gl_FragCoord.xy) * 6.2832;
      float r = sqrt((float(i) + 0.5) / 20.0);
      vec2 at = vUv + vec2(cos(a) * uSize.y / uSize.x, sin(a)) * r * wide * max(own, 0.02);
      float there = blurAt(farOff(textureLod(uDepth, at, 0.0).r), focus) * uAim;
      float w = smoothstep(0.0, 0.3, there + 0.02); // (sharp things don't smear into what's behind)
      sum += textureLod(uScene, at, 0.0).rgb * w;
      n += w;
    }
    c = mix(c, sum / n, smoothstep(0.02, 0.12, own));
  }
  // Exposed for the middle of what's there, within a stop and a bit.
  float key = clamp(-2.35 - textureLod(uMeter, vec2(0.5), 0.0).r, -1.0, 1.9);
  c *= exp2(key * 0.72 + 0.12);
  c = AgXToneMapping(c);
  // (That curve is soft: a touch of contrast back, no more color than there was.)
  c = pow(c, vec3(1.16)) * 1.1;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 0.95);
  c *= 1.0 - 0.14 * smoothstep(0.35, 0.95, length((vUv - 0.5) * vec2(1.1, 1.0)) * 1.4);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  c += (rnd(gl_FragCoord.xy + uGrain) - 0.5) * 0.022 * (1.0 - 0.6 * l);
  gl_FragColor = vec4(c, 1.0);
}`;

type Uniforms = Record<string, { value: unknown }>;

export class ModernFX {
  aim = 0; // down the sights: 0..1
  haze = 1; // how thick the air is
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private pictures: THREE.WebGLRenderTarget[]; // this frame's and the last one's, in turn
  private turn = 0;
  private small: THREE.WebGLRenderTarget[];
  private whole: THREE.WebGLRenderTarget;
  private meters: THREE.WebGLRenderTarget[];
  private quad = new FullScreenQuad();
  private shade: THREE.ShaderMaterial;
  private soften: THREE.ShaderMaterial;
  private air: THREE.ShaderMaterial;
  private together: THREE.ShaderMaterial;
  private meter: THREE.ShaderMaterial;
  private film: THREE.ShaderMaterial;
  private unproject = { value: new THREE.Matrix4() };
  private near = { value: new THREE.Vector2(0.1, 600) };
  private depth = { value: null as THREE.Texture | null };
  private view = new THREE.Matrix4();
  private viewWas = new THREE.Matrix4();
  private frames = 0; // since the last picture was of use
  private metered = 0; // frames since the exposure started anew (not when only the size changes)
  private w = 1;
  private h = 1;
  private ratio = 1;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.sun = sun;
    this.hemi = hemi;
    const low = quality() === "low";
    const picture = (samples: number): THREE.WebGLRenderTarget => {
      const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples });
      t.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
      return t;
    };
    this.pictures = [picture(low ? 0 : 4), picture(low ? 0 : 4)];
    const plain = (w = 1, h = 1): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    this.small = [plain(), plain(), plain(), plain()];
    this.whole = plain();
    this.meters = [plain(), plain()];
    for (const m of this.meters) m.texture.minFilter = m.texture.magFilter = THREE.NearestFilter;
    const shared = { uDepth: this.depth, uUnproject: this.unproject, uNear: this.near };
    const make = (name: string, fragmentShader: string, uniforms: Uniforms, defines: Record<string, string | number> = {}): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ name, vertexShader: VERTEX, fragmentShader, uniforms: { ...shared, ...uniforms }, defines, depthTest: false, depthWrite: false, toneMapped: false });
    this.shade = make("modern shade", SHADE, { uTexel: { value: new THREE.Vector2() }, uProject: { value: camera.projectionMatrix }, uToSun: { value: new THREE.Vector3() } }, { SAMPLES: ultra() ? 16 : low ? 6 : 10 });
    this.soften = make("modern soften", SOFTEN, { uFrom: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.air = make(
      "modern haze", HAZE,
      { uToWorld: { value: camera.matrixWorld }, uEye: { value: camera.position }, uSunWay: { value: new THREE.Vector3() }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uThick: { value: 0.01 }, uGround: { value: 0 }, uShadow: { value: null }, uShadowView: { value: sun.shadow.matrix }, uShadowOn: { value: 0 }, uFrame: { value: 0 } },
      { STEPS: ultra() ? 24 : low ? 8 : 14, ...(ultra() ? {} : { COMPARES: "" }) },
    );
    this.together = make("modern together", TOGETHER, { uScene: { value: null }, uShade: { value: null }, uHaze: { value: null } });
    this.meter = make("modern meter", METER, { uScene: { value: null }, uWas: { value: null }, uEase: { value: 1 } });
    this.film = make("modern camera", CAMERA, { uScene: { value: null }, uMeter: { value: null }, uMoved: { value: new THREE.Matrix4() }, uAim: { value: 0 }, uGrain: { value: 0 }, uSize: { value: new THREE.Vector2() }, uBlur: { value: 0 }, toneMappingExposure: { value: 1 } });
  }

  setSize(w: number, h: number): void {
    [this.w, this.h] = [w, h];
    this.fit();
  }
  setPixelRatio(r: number): void {
    this.ratio = r;
    this.fit();
  }
  private fit(): void {
    const [w, h] = [Math.max(2, Math.floor(this.w * this.ratio)), Math.max(2, Math.floor(this.h * this.ratio))];
    if (this.whole.width === w && this.whole.height === h) return;
    for (const t of [...this.pictures, this.whole]) t.setSize(w, h);
    // (three.js leaves a depth texture at its old size until its picture is
    // drawn. But puddles look at the last picture before that, and then the old
    // size sticks: that picture can't be drawn anymore, and every other frame
    // is blank. So its size is set here.)
    for (const t of this.pictures) Object.assign(t.depthTexture!.image, { width: w, height: h });
    const [sw, sh] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    for (const t of this.small) t.setSize(sw, sh);
    for (const m of [this.shade, this.soften]) (m.uniforms.uTexel.value as THREE.Vector2).set(1 / sw, 1 / sh);
    (this.film.uniforms.uSize.value as THREE.Vector2).set(w, h);
    this.frames = 0;
  }

  async compile(): Promise<void> {
    this.renderer.setRenderTarget(this.pictures[0]);
    const done = this.renderer.compileAsync(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    await done;
  }

  // Somewhere else all at once: the last picture says nothing about this one.
  cut(): void {
    this.frames = this.metered = 0;
  }

  private pass(material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(to);
    this.quad.render(this.renderer);
  }

  render(dt: number, steady = false): void {
    const { renderer, camera, sun, hemi } = this;
    const now = this.pictures[this.turn];
    const was = this.pictures[1 - this.turn];
    const auto = renderer.autoClear;
    renderer.autoClear = true;
    modernTime.value = (performance.now() / 1000) % 3600;
    lastFrame.uLast.value = was.texture;
    lastFrame.uLastDepth.value = was.depthTexture!;
    lastFrame.uLastView.value.copy(this.viewWas);
    lastFrame.uLastOn.value = this.frames > 0 ? 1 : 0;
    lastFrame.uLastNear.value.set(camera.near, camera.far);
    renderer.setRenderTarget(now);
    renderer.render(this.scene, camera);
    renderer.autoClear = false;

    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.unproject.value.copy(camera.projectionMatrixInverse);
    this.near.value.set(camera.near, camera.far);
    this.depth.value = now.depthTexture;
    const way = (this.air.uniforms.uSunWay.value as THREE.Vector3).subVectors(sun.position, sun.target.position).normalize();
    (this.shade.uniforms.uToSun.value as THREE.Vector3).copy(way).transformDirection(camera.matrixWorldInverse);
    const [raw, shade, airRaw, air] = this.small;
    this.pass(this.shade, raw);
    this.soften.uniforms.uFrom.value = raw.texture;
    this.pass(this.soften, shade);

    const a = this.air.uniforms;
    (a.uSun.value as THREE.Color).copy(sun.color).multiplyScalar(sun.intensity * 0.17);
    (a.uSky.value as THREE.Color).copy(hemi.color).multiplyScalar(hemi.intensity * 0.27);
    a.uThick.value = 0.0062 * this.haze;
    const map = sun.shadow.map?.depthTexture;
    a.uShadow.value = map ?? null;
    a.uShadowOn.value = map && sun.castShadow ? 1 : 0;
    a.uFrame.value = steady ? 0 : this.frames % 8;
    if (map) this.pass(this.air, airRaw);
    else {
      renderer.setRenderTarget(airRaw);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
    }
    this.soften.uniforms.uFrom.value = airRaw.texture;
    this.pass(this.soften, air);

    const t = this.together.uniforms;
    t.uScene.value = now.texture;
    t.uShade.value = shade.texture;
    t.uHaze.value = air.texture;
    this.pass(this.together, this.whole);

    const m = this.meter.uniforms;
    m.uScene.value = this.whole.texture;
    m.uWas.value = this.meters[1 - this.turn].texture;
    m.uEase.value = this.metered < 2 ? 1 : 1 - Math.exp(-dt * 1.6);
    this.pass(this.meter, this.meters[this.turn]);

    const f = this.film.uniforms;
    f.uScene.value = this.whole.texture;
    f.uMeter.value = this.meters[this.turn].texture;
    (f.uMoved.value as THREE.Matrix4).copy(this.view).invert().premultiply(this.viewWas);
    f.uAim.value = this.aim;
    f.uGrain.value = steady ? 1 : Math.random() * 100;
    // (A shutter open for a 180th of a second or so, however long the frame was.)
    f.uBlur.value = this.frames > 0 && !steady && dt > 0 ? Math.min(1, 0.0065 / dt) : 0;
    this.pass(this.film, null);

    renderer.autoClear = auto;
    this.viewWas.copy(this.view);
    this.turn = 1 - this.turn;
    this.frames++;
    this.metered++;
  }

  dispose(): void {
    for (const t of [...this.pictures, ...this.small, this.whole, ...this.meters]) {
      t.depthTexture?.dispose();
      t.dispose();
    }
    for (const m of [this.shade, this.soften, this.air, this.together, this.meter, this.film]) m.dispose();
    this.quad.dispose();
    lastFrame.uLastOn.value = 0;
  }
}
