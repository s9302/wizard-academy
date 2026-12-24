// Surface detail for level blocks, drawn by the GPU instead of textures.
//
// Every block face gets two extra vertex attributes: where on the face each
// corner is, in meters (aFace = u, v, width, height), and which pattern to
// draw (aPattern: bricks, planks, grass...). A few lines of shader code then
// draw mortar lines, plank gaps, grass speckle and a darker bevel along each
// face's edges, and bend the lighting along those lines ("bump mapping"), so
// a flat-colored box reads as a stone wall or a wooden ramp.
//
// No image files: the patterns are math on those meter coordinates, so they
// are the same size on every block and cost no downloads. The other texture
// set (textures.ts) swaps in real tiling textures, picked per face (aTex).
//
// Ultra goes further ("pbr"): proper normal, roughness and occlusion maps
// (detailMaps.ts) on top of the patterns' own relief, and sky reflections.

import * as THREE from "three";
import type { Box } from "../../../shared/src/levels/types.ts";
import { DETAIL_METERS, detailMaps } from "./detailMaps.ts";
import type { TexFamily } from "./textureAtlas.ts";
import { textureLayer, textureUniforms } from "./textures.ts";

export const Pattern = { Plain: 0, Grass: 1, Brick: 2, Wood: 3, Sand: 4, Slab: 5, Roof: 6 } as const;
type PatternId = (typeof Pattern)[keyof typeof Pattern];

type Family = "grass" | "wood" | "stone" | "sand" | "roof" | "plain";

// The levels' palettes, by name; anything else is guessed from its color.
const KNOWN: Record<string, Family> = {
  "#6fae5c": "grass", "#4f7d45": "grass", "#6f8f4f": "grass", "#7c9a5a": "grass", "#3f8a4a": "grass",
  "#a8744f": "wood", "#7a5236": "wood", "#6b4a30": "wood", "#5a3e28": "wood",
  "#b9a27a": "sand", "#c98f5f": "sand", "#d9c79a": "sand", "#a4573c": "sand", "#7f4330": "sand",
  "#8d8aa6": "stone", "#6c6889": "stone", "#57536f": "stone", "#a5a2bb": "stone", "#9c9384": "stone",
  "#9c8f7a": "stone", "#8f8a7a": "stone", "#9a7b6a": "stone",
  "#3b2a6b": "roof", "#8a6f8f": "roof",
};

// Which family a color belongs to: known palette colors, else a guess from
// its hue, saturation and lightness (as you'd pick them in a paint program).
function family(color: string): Family {
  const known = KNOWN[color.toLowerCase()];
  if (known) return known;
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(color).getHSL(hsl, THREE.SRGBColorSpace);
  const h = hsl.h * 360;
  if (h >= 75 && h <= 160 && hsl.s > 0.25 && hsl.l < 0.55) return "grass";
  if (h >= 15 && h <= 35 && hsl.s > 0.35 && hsl.l < 0.4) return "wood";
  if (hsl.s < 0.3 && hsl.l > 0.3 && hsl.l < 0.75) return "stone";
  return "plain";
}

// The pattern for one face of a box. Small things (books, chairs) stay plain.
function facePattern(box: Box, kind: Family, up: boolean, faceW: number, faceH: number): PatternId {
  const small = Math.min(...box.size) < 0.25 && Math.max(...box.size) < 3;
  if (faceW * faceH < 1.5 || small) return Pattern.Plain;
  switch (kind) {
    case "grass":
      return Pattern.Grass;
    case "wood":
      return Pattern.Wood;
    case "sand":
      return Pattern.Sand;
    case "roof":
      return up ? Pattern.Roof : Pattern.Brick;
    case "stone":
      return up ? Pattern.Slab : Pattern.Brick;
    default:
      return Pattern.Plain;
  }
}

// Which texture a face gets in the OpenGameArt set (null: none, the plain
// color). Stone and roofs are walls on their sides; very light, unsaturated
// blocks are marble and very dark ones metal.
function textureFamily(box: Box, kind: Family, up: boolean, faceW: number, faceH: number): TexFamily | null {
  const small = Math.min(...box.size) < 0.25 && Math.max(...box.size) < 3; // books, chairs, sticks
  if (faceW * faceH < 0.3 || small) return null;
  switch (kind) {
    case "grass":
      return up ? "grass" : "earth";
    case "wood":
      return "planks";
    case "sand":
      return "sand";
    case "roof":
      return up ? "roof" : "wall";
    case "stone":
      return up ? "floor" : "wall";
  }
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(box.color).getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.s < 0.25 && hsl.l > 0.78) return "marble";
  if (hsl.s < 0.3 && hsl.l < 0.3) return "metal";
  return null;
}

// Adds aFace and aPattern to a BoxGeometry made for `box` (before it's moved
// into place). BoxGeometry's faces come in the order +x, -x, +y, -y, +z, -z,
// four corners each, with uv running 0..1 across every face.
export function addSurfaceAttributes(geometry: THREE.BufferGeometry, box: Box, levelId: string): void {
  const [w, h, d] = box.size;
  const uv = geometry.getAttribute("uv");
  const count = uv.count;
  const face = new Float32Array(count * 4);
  const pattern = new Float32Array(count);
  const tex = new Float32Array(count * 2);
  const kind = family(box.color);
  const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const perFace = count / 6;
  for (let i = 0; i < count; i++) {
    const f = Math.floor(i / perFace);
    const [fw, fh] = dims[f];
    face.set([uv.getX(i) * fw, uv.getY(i) * fh, fw, fh], i * 4);
    pattern[i] = facePattern(box, kind, f === 2, fw, fh);
    tex.set(textureLayer(textureFamily(box, kind, f === 2, fw, fh), levelId, box.color), i * 2);
  }
  geometry.setAttribute("aFace", new THREE.BufferAttribute(face, 4));
  geometry.setAttribute("aPattern", new THREE.BufferAttribute(pattern, 1));
  geometry.setAttribute("aTex", new THREE.BufferAttribute(tex, 2));
}

const NOISE_FUNCTIONS = /* glsl */ `
float sHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 sHash2(vec2 p) {
  return vec2(sHash(p), sHash(p + 17.31));
}
float sNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), u.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Four octaves of noise (0..1), for weathering and patches.
float sFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * sNoise(p);
    p = p * 2.03 + 7.1;
    a *= 0.5;
  }
  return v / 0.9375;
}
// Distance to the nearest grout line of rows h tall, each row's blocks a
// different width (w, +-40%) and offset, edges wobbled by noise. Sets cell.
float sBlocks(vec2 uv, float w, float h, float wobble, out vec2 cell) {
  float row = floor(uv.y / h);
  float rw = w * (0.75 + 0.5 * sHash(vec2(row, 4.0)));
  float x = uv.x / rw + sHash(vec2(row, 9.0));
  cell = vec2(floor(x), row);
  float bw = rw;
  vec2 f = vec2(fract(x) * bw, fract(uv.y / h) * h);
  float d = min(min(f.x, bw - f.x), min(f.y, h - f.y));
  return d + (sNoise(uv * 9.0) - 0.5) * wobble;
}
`;

const SHADER_FUNCTIONS = /* glsl */ `
varying vec4 vFace;
varying float vPattern;
varying float vSurfY; // world height (grime near the ground, moss low on walls)
varying vec2 vTex; // texture layer (-1: none) and meters per tile
uniform float uTexOn;
uniform sampler2DArray uTex;
float surfHeight = 1.0;
float surfCracks = 1.0; // how dark cracks are drawn

${NOISE_FUNCTIONS}
// How to tint this spot (a color multiplier), and its "height" for the bump
// (surfHeight). Fine detail fades with distance (detail), so far-off walls
// don't shimmer.
vec3 surfaceShade() {
  vec2 uv = vFace.xy;
  vec2 size = vFace.zw;
  int pattern = int(vPattern + 0.5);
  vec2 e = min(uv, size - uv);
  float edge = min(e.x, e.y);
  float footprint = length(fwidth(uv));
  float detail = 1.0 - smoothstep(0.03, 0.2, footprint);
  vec3 tint = vec3(mix(0.8, 1.0, smoothstep(0.0, 0.09, edge))); // a bevel at every block edge
  float n = sFbm(uv * 1.3);
  float fine = mix(0.5, sNoise(uv * 23.0), detail);
  surfHeight = smoothstep(0.0, 0.05, edge);
  // Ground grime: a little darker and browner low down on everything.
  float low = 1.0 - smoothstep(0.0, 1.4, vSurfY);
  vec2 cell;
  if (pattern == 1) {
    // Grass: patches from yellow-green to deep green, blade speckle, bare earth.
    float meadow = sFbm(uv * 0.35);
    tint *= mix(vec3(0.82, 0.9, 0.7), vec3(1.08, 1.06, 0.95), meadow);
    tint *= 0.9 + 0.2 * mix(0.5, sHash(floor(uv * 34.0)), detail);
    float dirt = smoothstep(0.62, 0.72, sFbm(uv * 0.6 + 11.0));
    tint = mix(tint, vec3(0.95, 0.78, 0.6), dirt * 0.45);
    surfHeight = n * 0.6 + fine * 0.4;
  } else if (pattern == 2) {
    // Cut stone: uneven blocks, chipped edges, rounded bevels, tones per
    // block, hairline cracks, moss in the mortar near the ground.
    float d = sBlocks(uv, 1.0, 0.5, 0.025 * detail, cell);
    float bevel = smoothstep(0.0, 0.07, d);
    float mortar = 1.0 - smoothstep(0.008, 0.03, d);
    float tone = sHash(cell);
    tint *= mix(vec3(0.92, 0.94, 1.02), vec3(1.06, 1.0, 0.92), tone) * (0.86 + 0.24 * sHash(cell + 3.0));
    tint *= mix(0.62, 1.0, bevel) * (0.88 + 0.18 * n) * (0.94 + 0.08 * fine);
    float crack = (1.0 - smoothstep(0.0, 0.02, abs(sNoise(uv * 3.0 + cell * 5.0) - 0.5))) * step(0.72, sHash(cell + 7.0)) * detail;
    tint *= 1.0 - crack * 0.35 * surfCracks;
    float moss = mortar * (0.35 + 0.65 * low) * smoothstep(0.45, 0.7, sFbm(uv * 1.7 + 3.0));
    tint = mix(tint, tint * vec3(0.72, 1.05, 0.62), moss);
    tint *= 1.0 - low * 0.12 * (1.0 - smoothstep(0.0, 0.5, uv.y));
    surfHeight = bevel * (0.85 + 0.15 * n) - crack * 0.3;
  } else if (pattern == 3) {
    // Planks: staggered boards with end seams, wavy grain and rings, knots,
    // a nail at each board end.
    float bh = 0.26;
    float row = floor(uv.y / bh);
    float fy = fract(uv.y / bh);
    float len = 1.4 + sHash(vec2(row, 1.0)) * 1.2;
    float bx = uv.x / len + sHash(vec2(row, 2.0));
    float fx = fract(bx);
    float board = floor(bx);
    float seam = smoothstep(0.0, 0.05, min(fy, 1.0 - fy)) * smoothstep(0.0, 0.01, min(fx, 1.0 - fx) * len);
    vec2 bp = vec2(fx * len, fy * bh);
    float warp = sNoise(vec2(bp.x * 0.8, board * 3.1 + row)) * 6.0;
    float grain = sin((bp.y * 90.0 + warp + sin(bp.x * 3.0 + row) * 1.5));
    float rings = sin(length(vec2(bp.x * 0.15, bp.y * 2.5) - vec2(0.2, 0.15 + sHash(vec2(board, row)) * 0.3)) * 60.0 + warp);
    tint *= (0.86 + 0.24 * sHash(vec2(board, row))) * mix(0.55, 1.0, seam);
    tint *= 0.94 + 0.06 * mix(0.0, grain * 0.6 + rings * 0.4, detail);
    vec2 knotAt = vec2(sHash(vec2(board, row + 5.0)) * len, bh * (0.3 + 0.4 * sHash(vec2(row, board))));
    float knot = (1.0 - smoothstep(0.02, 0.05, length((bp - knotAt) * vec2(0.6, 1.0)))) * step(0.6, sHash(vec2(board + 2.0, row)));
    tint *= 1.0 - knot * 0.45;
    float nail = (1.0 - smoothstep(0.008, 0.014, min(length(bp - vec2(0.06, bh * 0.5)), length(bp - vec2(len - 0.06, bh * 0.5))))) * detail;
    tint = mix(tint, vec3(0.35, 0.33, 0.32), nail);
    surfHeight = seam - knot * 0.2 - nail * 0.5;
  } else if (pattern == 4) {
    // Sand / earth: wind ripples, pebbles, darker patches.
    float ripple = sin(uv.x * 5.5 + uv.y * 1.2 + sFbm(uv * 0.5) * 6.0) * 0.5 + 0.5;
    tint *= (0.86 + 0.18 * n) * (0.95 + 0.06 * ripple);
    // Pebbles: a few cells of a jittered grid get a small filled stone at their point.
    vec2 pg = uv * 3.2;
    vec2 pi = floor(pg);
    vec2 pid = pi;
    float pd = 8.0;
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        float d = length(o + sHash2(pi + o) * 0.8 + 0.1 - fract(pg));
        if (d < pd) {
          pd = d;
          pid = pi + o;
        }
      }
    }
    float pebble = (1.0 - smoothstep(0.1, 0.17, pd * (0.8 + 0.5 * sHash(pid + 5.0)))) * step(0.8, sHash(pid)) * detail;
    tint *= 1.0 + (sHash(pid + 2.0) - 0.5) * 0.4 * pebble;
    tint *= 0.95 + 0.1 * mix(0.5, sHash(floor(uv * 45.0)), detail);
    surfHeight = ripple * 0.5 + n * 0.5 + pebble * 0.3;
  } else if (pattern == 5) {
    // Floor slabs: uneven sizes, worn middles, cracks, dirt in the seams.
    float d = sBlocks(uv + 0.3, 1.6, 1.25, 0.02 * detail, cell);
    float line = smoothstep(0.012, 0.05, d);
    float worn = sFbm(uv * 0.8 + cell);
    tint *= (0.88 + 0.16 * sHash(cell)) * (0.88 + 0.18 * worn) * (0.95 + 0.07 * fine);
    tint *= mix(vec3(0.62, 0.58, 0.52), vec3(1.0), line);
    float crack = (1.0 - smoothstep(0.0, 0.018, abs(sNoise(uv * 2.2 + cell * 3.0) - 0.5))) * step(0.65, sHash(cell + 11.0)) * detail;
    tint *= 1.0 - crack * 0.3 * surfCracks;
    surfHeight = line * (0.8 + 0.2 * worn) - crack * 0.25;
  } else if (pattern == 6) {
    // Roof shingles: rows overlapping, rounded bottoms, a shadow under each.
    float sh = 0.3;
    float row = floor(uv.y / sh);
    float x = uv.x / 0.42 + 0.5 * mod(row, 2.0);
    vec2 sc = vec2(floor(x), row);
    vec2 f = vec2(fract(x), fract(uv.y / sh));
    float roundness = length(vec2((f.x - 0.5) * 1.6, f.y * 1.1));
    float bottom = smoothstep(0.0, 0.25, f.y);
    float sides = smoothstep(0.0, 0.06, min(f.x, 1.0 - f.x));
    tint *= (0.82 + 0.26 * sHash(sc)) * mix(0.55, 1.0, bottom * sides) * (0.9 + 0.12 * n);
    tint *= 1.0 - 0.15 * smoothstep(0.75, 0.95, roundness) * detail;
    surfHeight = bottom * sides;
  } else {
    tint *= (0.93 + 0.1 * n) * (0.97 + 0.04 * fine);
  }
  tint *= mix(vec3(1.0), vec3(0.9, 0.86, 0.8), low * 0.35);
  return tint;
}

// The OpenGameArt set: the face's texture, leaning toward the block's own
// color (so team colors and each map's palette still show) and as bright as
// it, with the same edge bevel and ground grime as the patterns.
vec3 textureShade(vec3 base) {
  vec3 t = texture(uTex, vec3(vFace.xy / vTex.y, vTex.x)).rgb;
  float m = max(base.r, max(base.g, base.b));
  float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
  vec3 c = t * mix(vec3(1.0), base / max(m, 0.001), 0.35) * clamp(0.55 + 1.6 * lum, 0.6, 1.25);
  vec2 e = min(vFace.xy, vFace.zw - vFace.xy);
  c *= mix(0.85, 1.0, smoothstep(0.0, 0.06, min(e.x, e.y)));
  float low = 1.0 - smoothstep(0.0, 1.4, vSurfY);
  c *= mix(vec3(1.0), vec3(0.9, 0.86, 0.8), low * 0.35);
  surfHeight = dot(t, vec3(0.3333)) * 0.35;
  return c;
}

// Bend the normal along the pattern (three.js's bump-map math).
vec3 surfacePerturb(vec3 surfPos, vec3 surfNorm, float faceDirection) {
  vec2 dHdxy = vec2(dFdx(surfHeight), dFdy(surfHeight)) * 0.7;
  vec3 sx = normalize(dFdx(surfPos));
  vec3 sy = normalize(dFdy(surfPos));
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;

// Ultra: relief, roughness and occlusion, worked out in the face's own frame
// (meters along it), so nothing depends on the screen's pixel grid.
const PBR_FUNCTIONS = /* glsl */ `
uniform sampler2DArray uDetail; // detailMaps.ts
float pbrRough = 1.0;
float pbrAO = 1.0;
vec2 pbrSlope = vec2(0.0);

// The patterns' big shapes as a height in meters: mortar, seams, bevels.
float reliefAt(int pattern, vec2 uv, vec2 size, float detail) {
  vec2 e = min(uv, size - uv);
  float h = 0.014 * smoothstep(0.0, 0.05, min(e.x, e.y));
  vec2 cell;
  if (pattern == 2) {
    h += 0.024 * smoothstep(0.0, 0.07, sBlocks(uv, 1.0, 0.5, 0.025 * detail, cell));
  } else if (pattern == 3) {
    float row = floor(uv.y / 0.26);
    float fy = fract(uv.y / 0.26);
    float len = 1.4 + sHash(vec2(row, 1.0)) * 1.2;
    float fx = fract(uv.x / len + sHash(vec2(row, 2.0)));
    h += 0.01 * smoothstep(0.0, 0.08, min(fy, 1.0 - fy)) * smoothstep(0.0, 0.015, min(fx, 1.0 - fx) * len);
  } else if (pattern == 5) {
    h += 0.014 * smoothstep(0.0, 0.05, sBlocks(uv + 0.3, 1.6, 1.25, 0.02 * detail, cell));
  } else if (pattern == 6) {
    // Each shingle row lifts toward its lower edge, over the row below.
    float row = floor(uv.y / 0.3);
    float fx = fract(uv.x / 0.42 + 0.5 * mod(row, 2.0));
    float fy = fract(uv.y / 0.3);
    h += 0.03 * smoothstep(0.0, 0.12, fy) * (1.0 - 0.7 * fy) * smoothstep(0.0, 0.06, min(fx, 1.0 - fx));
  }
  return h;
}

// Two sizes of the same maps, the second turned, so the tiling doesn't show.
void addDetail(int pattern, vec2 uv, float strength) {
  float layer = float(pattern);
  vec4 a = texture(uDetail, vec3(uv / ${DETAIL_METERS.toFixed(1)}, layer));
  bool grained = pattern == 3; // wood grain only runs one way
  vec2 turned = grained ? uv : vec2(0.8 * uv.x - 0.6 * uv.y, 0.6 * uv.x + 0.8 * uv.y);
  vec4 b = texture(uDetail, vec3(turned / ${(DETAIL_METERS * 3.7).toFixed(1)}, layer));
  vec2 nb = b.xy * 2.0 - 1.0;
  if (!grained) nb = vec2(0.8 * nb.x + 0.6 * nb.y, -0.6 * nb.x + 0.8 * nb.y);
  pbrSlope += ((a.xy * 2.0 - 1.0) + nb * 0.6) * strength;
  pbrRough = clamp(a.z + (b.z - 0.7) * 0.4, 0.3, 1.0);
  pbrAO *= mix(1.0, a.w * mix(1.0, b.w, 0.5), strength);
}

// n leaned by pbrSlope, given which way the face's u and v run.
vec3 leanNormal(vec3 n, vec3 t, vec3 b) {
  return normalize(n + t * pbrSlope.x + b * pbrSlope.y);
}
`;

const PBR_LEVEL_FUNCTIONS = /* glsl */ `
void surfacePbr() {
  vec2 uv = vFace.xy;
  int pattern = int(vPattern + 0.5);
  float footprint = length(fwidth(uv));
  if (uTexOn > 0.5 && vTex.x > -0.5) {
    // The OpenGameArt textures: read brightness as height.
    float px = 1.5 / 256.0;
    vec2 tuv = uv / vTex.y;
    vec3 w = vec3(0.3333);
    float h = dot(texture(uTex, vec3(tuv, vTex.x)).rgb, w);
    float hu = dot(texture(uTex, vec3(tuv + vec2(px, 0.0), vTex.x)).rgb, w);
    float hv = dot(texture(uTex, vec3(tuv + vec2(0.0, px), vTex.x)).rgb, w);
    addDetail(pattern, uv, 0.35);
    pbrSlope -= clamp(vec2(hu - h, hv - h) * 2.2, -0.6, 0.6);
    pbrAO *= mix(0.7, 1.0, smoothstep(0.0, 0.35, h));
    return;
  }
  float near = 1.0 - smoothstep(0.03, 0.2, footprint);
  float keep = 1.0 - smoothstep(0.04, 0.3, footprint);
  float eps = max(0.004, footprint * 0.5);
  float h = reliefAt(pattern, uv, vFace.zw, near);
  float hu = reliefAt(pattern, uv + vec2(eps, 0.0), vFace.zw, near);
  float hv = reliefAt(pattern, uv + vec2(0.0, eps), vFace.zw, near);
  pbrSlope = -clamp(vec2(hu - h, hv - h) / eps, -1.2, 1.2) * keep;
  addDetail(pattern, uv, 1.0);
  // Seams see less of the sky; and stones aren't laid perfectly level.
  float deep = pattern == 2 ? 0.038 : pattern == 5 ? 0.028 : pattern == 3 ? 0.024 : 0.014;
  if (pattern != 6) pbrAO *= mix(1.0, mix(0.5, 1.0, clamp(h / deep, 0.0, 1.0)), keep);
  vec2 cell = vec2(0.0);
  if (pattern == 2) sBlocks(uv, 1.0, 0.5, 0.0, cell);
  else if (pattern == 5) sBlocks(uv + 0.3, 1.6, 1.25, 0.0, cell);
  if (pattern == 2 || pattern == 5) {
    pbrSlope += (sHash2(cell + 21.0) - 0.5) * (pattern == 2 ? 0.14 : 0.05) * keep;
    pbrRough = clamp(pbrRough + (sHash(cell + 31.0) - 0.5) * 0.2, 0.3, 1.0);
  }
}

vec3 surfacePbrNormal(vec3 n) {
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec2 ux = dFdx(vFace.xy);
  vec2 uy = dFdy(vFace.xy);
  float det = ux.x * uy.y - ux.y * uy.x;
  if (abs(det) < 1e-12) return n;
  return leanNormal(n, normalize((px * uy.y - py * ux.y) / det), normalize((py * ux.x - px * uy.x) / det));
}
`;

// The parts of three.js's Standard shader the maps feed into. The sky's
// reflection (scene.environment) is used for shine only: its soft light
// already comes from the hemisphere light.
const applyPbr = (fragment: string, compute: string, normal: string) =>
  fragment
    .replace("#include <roughnessmap_fragment>", `${compute}\nfloat roughnessFactor = pbrRough;`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nnormal = ${normal};`)
    .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n#ifdef USE_ENVMAP\niblIrradiance = vec3(0.0);\n#endif")
    .replace(
      "#include <aomap_fragment>",
      "#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= pbrAO;\nreflectedLight.indirectSpecular *= pbrAO * pbrAO;\nreflectedLight.directDiffuse *= mix(1.0, pbrAO, 0.35);",
    );

// Teach a Lambert or Standard material to draw the patterns (procedural:
// false on low quality, where only the OpenGameArt textures are drawn).
// relief: "none", "bump" (cheap), or "pbr" (Ultra; Standard materials only).
export function withSurfaceDetail<T extends THREE.MeshLambertMaterial | THREE.MeshStandardMaterial>(material: T, relief: "none" | "bump" | "pbr", procedural = true): T {
  const pbr = relief === "pbr";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTexOn = textureUniforms.uTexOn;
    shader.uniforms.uTex = textureUniforms.uTex;
    if (pbr) shader.uniforms.uDetail = { value: detailMaps() };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec4 aFace;\nattribute float aPattern;\nattribute vec2 aTex;\nvarying vec4 vFace;\nvarying float vPattern;\nvarying float vSurfY;\nvarying vec2 vTex;",
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFace = aFace;\nvPattern = aPattern;\nvTex = aTex;\nvSurfY = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + SHADER_FUNCTIONS + (pbr ? PBR_FUNCTIONS : ""))
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>${pbr ? "\nsurfCracks = 0.35;" : ""}\nif (uTexOn > 0.5 && vTex.x > -0.5) diffuseColor.rgb = textureShade(diffuseColor.rgb);${procedural ? "\nelse diffuseColor.rgb *= surfaceShade();" : ""}`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        relief === "bump" ? "#include <normal_fragment_maps>\nnormal = surfacePerturb(-vViewPosition, normal, faceDirection);" : "#include <normal_fragment_maps>",
      );
    if (pbr) {
      // After three's own declarations, for vViewPosition.
      shader.fragmentShader = applyPbr(shader.fragmentShader, "surfacePbr();", "surfacePbrNormal(normal)").replace("void main() {", PBR_LEVEL_FUNCTIONS + "\nvoid main() {");
    }
  };
  material.customProgramCacheKey = () => `surface4-${relief}-${procedural}`;
  return material;
}

const FAMILY_PATTERN: Record<Family, PatternId> = { grass: Pattern.Grass, wood: Pattern.Wood, stone: Pattern.Brick, sand: Pattern.Sand, roof: Pattern.Roof, plain: Pattern.Plain };

// The same maps for props (trees, rocks, lamps...), which have no face
// coordinates: laid on along whichever world axis each facet mostly faces.
export function withPropDetail(material: THREE.MeshStandardMaterial, color: string): THREE.MeshStandardMaterial {
  const pattern = FAMILY_PATTERN[family(color)];
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uDetail = { value: detailMaps() };
    shader.uniforms.uPattern = { value: pattern };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPropPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPropPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = applyPbr(
      shader.fragmentShader.replace("#include <common>", `#include <common>\n${NOISE_FUNCTIONS}\n${PBR_FUNCTIONS}\nvarying vec3 vPropPos;\nuniform int uPattern;\nvec3 propT;\nvec3 propB;`),
      /* glsl */ `
      vec3 facet = abs(cross(dFdx(vPropPos), dFdy(vPropPos)));
      vec2 propUv;
      if (facet.y > facet.x && facet.y > facet.z) { propUv = vPropPos.xz; propT = vec3(1.0, 0.0, 0.0); propB = vec3(0.0, 0.0, 1.0); }
      else if (facet.x > facet.z) { propUv = vPropPos.yz; propT = vec3(0.0, 1.0, 0.0); propB = vec3(0.0, 0.0, 1.0); }
      else { propUv = vPropPos.yx; propT = vec3(0.0, 1.0, 0.0); propB = vec3(1.0, 0.0, 0.0); }
      addDetail(uPattern, propUv, 0.8);
      diffuseColor.rgb *= 0.86 + 0.24 * sFbm(propUv * 2.5);`,
      "leanNormal(normal, (viewMatrix * vec4(propT, 0.0)).xyz, (viewMatrix * vec4(propB, 0.0)).xyz)",
    );
  };
  material.customProgramCacheKey = () => "prop1";
  return material;
}
