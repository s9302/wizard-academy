// What the still world is made of, drawn by the graphics card.
//
// Every corner of every block and prop carries where it is on its surface in
// meters (aUv) and what it's made of (aSurf: cut stone, planks, slate...). A
// few lines of shader code then draw mortar lines, plank gaps, bark or moss
// there, and bend the light along them ("bump mapping"), so one plain color
// reads as a stone wall or a wooden door.
//
// The patterns are math on those meters plus a small noise image
// (noiseTexture.ts), so they're the same size everywhere and cost no
// downloads. The other texture set (textures.ts) swaps in real tiling
// textures, picked per face.
//
// Ultra goes further ("pbr"): proper normal, roughness and occlusion maps
// (detailMaps.ts) on top of the patterns' own relief, and sky reflections.

import * as THREE from "three";
import type { Box } from "../../../shared/src/levels/types.ts";
import { DETAIL_METERS, detailMaps } from "./detailMaps.ts";
import { noiseTexture } from "./noiseTexture.ts";
import type { TexFamily } from "./textureAtlas.ts";
import { realUniforms } from "./realLook.ts";
import { textureLayer, textureUniforms } from "./textures.ts";
import { quality } from "../quality.ts";
import { withWorldLight } from "./worldLight.ts";

export const Pattern = {
  Plain: 0, // plaster, porcelain, anything smooth
  Grass: 1,
  Brick: 2, // cut stone blocks
  Wood: 3, // planks
  Sand: 4,
  Slab: 5, // floor stones
  Roof: 6, // slate shingles
  Grain: 7, // one piece of wood
  Rock: 8, // rough stone, nobody cut it
  Metal: 9,
  Cloth: 10,
  Leaf: 11,
  Bark: 12,
  Foliage: 13, // single leaves and petals, moving in the wind (uv: how much, and its turn)
  // On monsters, too (beast.ts):
  Jelly: 14, // see-through
  Shroud: 15, // torn cloth (uv: round it, and how far down)
  // On people (figure.ts):
  Skin: 20,
  Face: 21, // (uv: where on a face seen from the front, in meters)
  Eye: 22, // (uv: which way that spot of the eyeball looks)
  Hair: 23, // (uv: across and along the strands)
  Stubble: 24,
  // On monsters (beast.ts; ice in the maps, too):
  Fur: 25, // (uv's second number: 1 where it grows down a leg)
  Scales: 26,
  Bone: 27,
  Hide: 28, // wrinkled skin
  Membrane: 29, // wings (uv: across and along the fingers)
  Ice: 30,
  Slit: 31, // a cat's eye, glowing (uv: which way that spot looks)
  Basalt: 32, // black rock, still hot inside
} as const;
export type PatternId = (typeof Pattern)[keyof typeof Pattern];

export type Family = "grass" | "wood" | "stone" | "sand" | "rock" | "roof" | "hedge" | "metal" | "plain";

// The levels' palettes, by name; anything else is guessed from its color.
const KNOWN: Record<string, Family> = {
  "#6fae5c": "grass", "#6f8f4f": "grass", "#7c9a5a": "grass",
  "#4f7d45": "hedge", "#3f8a4a": "hedge",
  "#a8744f": "wood", "#7a5236": "wood", "#6b4a30": "wood", "#5a3e28": "wood", "#4e3322": "wood", "#54402f": "wood", "#4a3829": "wood",
  "#b9a27a": "sand", "#c98f5f": "sand", "#d9c79a": "sand", "#c9a46a": "sand", "#dfe8f0": "sand", // (the last is snow)
  "#a4573c": "rock", "#7f4330": "rock", "#6b5a4c": "rock", "#c2685f": "rock", "#8a5f8f": "rock", // (the last two are coral)
  "#8d8aa6": "stone", "#6c6889": "stone", "#57536f": "stone", "#a5a2bb": "stone", "#857f99": "stone", "#9c9384": "stone",
  "#9c8f7a": "stone", "#8f8a7a": "stone", "#9a7b6a": "stone",
  "#3b2a6b": "roof", "#8a6f8f": "roof",
  "#e8c547": "metal", "#c9ccd8": "metal", "#b0723a": "metal", "#2e2b38": "metal", "#b8923a": "metal",
  // Town roofs, basalt, graves, whitewash, the trials' enchanted stone, the
  // two teams' gates.
  "#a8483b": "roof", "#a87a3b": "roof", "#7a8fa8": "roof", "#6f8a6f": "roof",
  "#3a3548": "stone", "#3d3640": "stone", "#e8ecf5": "stone", "#e8e4dc": "stone",
  "#7b68b5": "stone", "#4fa3a5": "stone", "#5b3f8f": "stone", "#3d2f5c": "stone", "#7d3fbf": "stone",
  "#b8505a": "stone", "#4f6fb8": "stone",
  "#5b8f5a": "grass", "#3d5a32": "hedge",
};

// Which family a color belongs to: known palette colors, else a guess from
// its hue, saturation and lightness (as you'd pick them in a paint program).
export function family(color: string): Family {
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

// What a prop of this color is made of (no boards or blocks: it's one piece).
const PROP_PATTERN: Record<Family, PatternId> = {
  grass: Pattern.Leaf, hedge: Pattern.Leaf, wood: Pattern.Grain, stone: Pattern.Rock, sand: Pattern.Sand, rock: Pattern.Rock, roof: Pattern.Roof, metal: Pattern.Metal, plain: Pattern.Plain,
};
export const propPattern = (color: string): PatternId => PROP_PATTERN[family(color)];

// The pattern for one face of a box (turn: 1 = its top, -1 = its underside,
// 0 = a side). Small things (books, chairs) are one piece of whatever they're
// made of.
export type Turn = -1 | 0 | 1;
export function facePattern(box: Box, kind: Family, turn: Turn, faceW: number, faceH: number): PatternId {
  const small = Math.min(...box.size) < 0.25 && Math.max(...box.size) < 3;
  if (kind === "metal") return Pattern.Metal;
  if (kind === "hedge") return Pattern.Leaf;
  if (kind === "rock") return Pattern.Rock;
  if (faceW * faceH < 1.5 || small) return kind === "wood" ? Pattern.Grain : kind === "stone" && !small ? Pattern.Rock : Pattern.Plain;
  switch (kind) {
    case "grass":
      return Pattern.Grass;
    case "wood":
      return Pattern.Wood;
    case "sand":
      return Pattern.Sand;
    case "roof":
      return turn > 0 ? Pattern.Roof : Pattern.Brick;
    case "stone":
      if (turn < 0 && faceW * faceH > 16) return Pattern.Plain; // a plastered ceiling
      return turn > 0 ? Pattern.Slab : Pattern.Brick;
    default:
      return Pattern.Plain;
  }
}

// Which texture a face gets in the OpenGameArt set (null: none, the plain
// color). Stone and roofs are walls on their sides; very light, unsaturated
// blocks are marble and very dark ones metal.
function textureFamily(box: Box, kind: Family, turn: Turn, faceW: number, faceH: number): TexFamily | null {
  const small = Math.min(...box.size) < 0.25 && Math.max(...box.size) < 3; // books, chairs, sticks
  if (faceW * faceH < 0.3 || small) return null;
  const up = turn > 0;
  switch (kind) {
    case "grass":
    case "hedge":
      return up || kind === "hedge" ? "grass" : "earth";
    case "wood":
      return "planks";
    case "sand":
    case "rock":
      return "sand";
    case "roof":
      return up ? "roof" : "wall";
    case "stone":
      if (turn < 0 && faceW * faceH > 16) return null;
      return up ? "floor" : "wall";
  }
  const hsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(box.color).getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.s < 0.25 && hsl.l > 0.78) return "marble";
  if (hsl.s < 0.3 && hsl.l < 0.3) return "metal";
  return null;
}
export const faceTexture = (box: Box, kind: Family, turn: Turn, w: number, h: number, levelId: string): [number, number] =>
  textureLayer(textureFamily(box, kind, turn, w, h), levelId, box.color);

// The texture for a prop's or model's pattern in the OpenGameArt set.
const PATTERN_TEXTURE: Partial<Record<PatternId, TexFamily>> = { [Pattern.Brick]: "wall", [Pattern.Wood]: "planks", [Pattern.Slab]: "floor", [Pattern.Roof]: "roof" };
export const patternTexture = (pattern: PatternId, levelId: string, color: string): [number, number] => textureLayer(PATTERN_TEXTURE[pattern] ?? null, levelId, color);

const NOISE_FUNCTIONS = /* glsl */ `
uniform sampler2D uNoise; // noiseTexture.ts
float sHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 sHash2(vec2 p) {
  return vec2(sHash(p), sHash(p + 17.31));
}
// Distance to the nearest grout line of rows h tall, each row's blocks a
// different width (w, +-40%) and offset. Sets cell.
float sBlocks(vec2 uv, float w, float h, out vec2 cell) {
  float row = floor(uv.y / h);
  float rw = w * (0.75 + 0.5 * sHash(vec2(row, 4.0)));
  float x = uv.x / rw + sHash(vec2(row, 9.0));
  cell = vec2(floor(x), row);
  vec2 f = vec2(fract(x) * rw, fract(uv.y / h) * h);
  return min(min(f.x, rw - f.x), min(f.y, h - f.y));
}
`;

// Game-dev note: every texture lookup counts, on a weak graphics card most
// of all. The noise image holds four kinds of noise in its four channels, so
// each pattern gets by with two or three lookups, using several channels of each.
const SHADER_FUNCTIONS = /* glsl */ `
varying vec2 vSurfUv; // meters along the surface
varying vec4 vSurf; // pattern, texture layer + 1, meters per tile x 16, openness
varying float vSurfY; // world height (grime near the ground, moss low on walls)
uniform float uTexOn;
uniform sampler2DArray uTex;
float surfHeight = 1.0;
float surfCracks = 1.0; // how dark cracks are drawn
float surfWobble = 0.0; // how far mortar lines stray from straight, meters

${NOISE_FUNCTIONS}
// How to tint this spot (a color multiplier), and its "height" for the bump
// (surfHeight). Fine detail fades with distance (detail), so far-off walls
// don't shimmer. toEye: from here to the eye, as the eye sees it.
vec3 surfaceShade(vec3 toEye) {
  vec2 uv = vSurfUv;
  int pattern = int(vSurf.x + 0.5);
  bool basalt = pattern == 32; // (rock, but for its cracks)
  if (basalt) pattern = 8;
  float footprint = length(fwidth(uv));
  float detail = 1.0 - smoothstep(0.03, 0.2, footprint);
  vec3 tint = vec3(1.0);
  vec4 near = texture(uNoise, uv * 0.0406);
  float n = near.g; // blotches under a meter across
  float fine = mix(0.5, near.a, detail); // 10 grains a meter
  // Ground grime: a little darker and browner low down on everything.
  float low = 1.0 - smoothstep(0.0, 1.4, vSurfY);
  vec2 cell;
  if (pattern == 1) {
    // Grass: patches from yellow-green to deep green, blade speckle, bare earth.
    vec4 far = texture(uNoise, uv * 0.0109);
    tint *= mix(vec3(0.84, 0.72, 0.56), vec3(1.26, 0.9, 0.8), far.g);
    float blades = mix(0.5, texture(uNoise, uv * 0.31).a, detail);
    tint *= 0.82 + 0.36 * blades;
    float dirt = smoothstep(0.62, 0.76, far.r * 0.45 + n * 0.55);
    tint = mix(tint, vec3(1.0, 0.76, 0.56), dirt * 0.4);
    surfHeight = n * 0.6 + blades * 0.4;
  } else if (pattern == 2) {
    // Cut stone: uneven blocks, chipped edges, tones per block, hairline
    // cracks, rain streaks, moss in the mortar near the ground.
    surfWobble = (near.a - 0.5) * 0.035 * detail;
    float d = sBlocks(uv, 1.0, 0.5, cell) + surfWobble;
    float bevel = smoothstep(-footprint * 0.4, 0.06 + footprint, d);
    float mortar = 1.0 - smoothstep(0.006, 0.026, d);
    float tone = sHash(cell);
    vec4 own = texture(uNoise, uv * 0.069 + cell * 0.31); // each block its own piece
    float streaks = texture(uNoise, vec2(uv.x * 0.028, uv.y * 0.0037)).g;
    tint *= mix(vec3(0.9, 0.93, 1.03), vec3(1.08, 1.0, 0.9), tone) * (0.84 + 0.28 * fract(tone * 7.13));
    tint *= mix(0.6, 1.0, bevel) * (0.8 + 0.34 * mix(n, own.g, 0.5)) * (0.93 + 0.12 * fine) * (0.9 + 0.2 * streaks);
    float crack = own.b * step(0.74, fract(tone * 3.71)) * detail;
    tint *= 1.0 - crack * 0.4 * surfCracks;
    float moss = (0.25 + 0.75 * mortar) * low * smoothstep(0.5, 0.75, n);
    tint = mix(tint, vec3(0.5, 0.66, 0.36) * (0.8 + 0.4 * own.g), moss * 0.55);
    surfHeight = bevel * (0.8 + 0.2 * own.g) + (tone - 0.5) * 0.12 - crack * 0.3;
  } else if (pattern == 3) {
    // Planks: staggered boards with end seams, wavy grain and rings, knots,
    // a nail at each board end.
    float bh = 0.26;
    float row = floor(uv.y / bh);
    float fy = fract(uv.y / bh);
    vec2 rnd = sHash2(vec2(row, 1.0));
    float len = 1.4 + rnd.x * 1.2;
    float bx = uv.x / len + rnd.y;
    float fx = fract(bx);
    float tone = sHash(vec2(floor(bx), row));
    float seam = smoothstep(-footprint * 1.5, 0.05 + footprint * 3.0, min(fy, 1.0 - fy)) * smoothstep(-footprint * 0.4, 0.01 + footprint, min(fx, 1.0 - fx) * len);
    vec2 bp = vec2(fx * len, fy * bh);
    vec4 wood = texture(uNoise, vec2(uv.x * 0.055, uv.y * 1.2) + tone * 5.3);
    float streak = wood.g;
    float hair = mix(0.5, wood.a, detail);
    tint *= (0.8 + 0.3 * tone) * mix(0.42, 1.0, seam) * (0.72 + 0.5 * streak) * (0.9 + 0.2 * hair);
    vec2 knotAt = vec2(fract(tone * 5.7) * len, bh * (0.3 + 0.4 * fract(tone * 9.1)));
    float knot = (1.0 - smoothstep(0.02, 0.05, length((bp - knotAt) * vec2(0.6, 1.0)))) * step(0.6, fract(tone * 13.3));
    tint *= 1.0 - knot * 0.45;
    float nail = (1.0 - smoothstep(0.008, 0.014, min(length(bp - vec2(0.06, bh * 0.5)), length(bp - vec2(len - 0.06, bh * 0.5))))) * detail;
    tint = mix(tint, vec3(0.3, 0.28, 0.27), nail);
    surfHeight = seam * (0.85 + 0.15 * streak) - knot * 0.2 - nail * 0.5;
  } else if (pattern == 4) {
    // Sand / earth: wind ripples, pebbles, darker patches.
    vec4 far = texture(uNoise, uv * 0.0066 + 0.16);
    float ripple = sin(uv.x * 5.5 + uv.y * 1.2 + far.r * 11.0) * 0.5 + 0.5;
    tint *= (0.8 + 0.3 * n) * (0.94 + 0.08 * ripple) * (0.86 + 0.24 * far.g) * (0.92 + 0.16 * fine);
    // Pebbles: some cells of a jittered grid get a small stone.
    vec2 pg = uv * 3.2;
    vec2 pid = floor(pg);
    vec2 rnd = sHash2(pid);
    float pd = length(fract(pg) - 0.25 - 0.5 * rnd);
    float pebble = (1.0 - smoothstep(0.08, 0.15, pd * (0.8 + 0.5 * rnd.y))) * step(0.8, rnd.x) * detail;
    tint *= 1.0 + (rnd.y - 0.5) * 0.4 * pebble;
    surfHeight = ripple * 0.5 + n * 0.5 + pebble * 0.3;
  } else if (pattern == 5) {
    // Floor slabs: uneven sizes, worn middles, cracks, dirt in the seams.
    surfWobble = (near.a - 0.5) * 0.024 * detail;
    float d = sBlocks(uv + 0.3, 1.6, 1.25, cell) + surfWobble;
    float line = smoothstep(0.01 - footprint * 0.4, 0.045 + footprint, d);
    float tone = sHash(cell);
    vec4 own = texture(uNoise, uv * 0.05 + cell * 0.19);
    tint *= (0.84 + 0.24 * tone) * (0.8 + 0.34 * mix(own.g, n, 0.4)) * (0.94 + 0.1 * fine);
    tint *= mix(vec3(0.55, 0.5, 0.43), vec3(1.0), line);
    float crack = own.b * step(0.68, fract(tone * 7.7)) * detail;
    tint *= 1.0 - crack * 0.35 * surfCracks;
    surfHeight = line * (0.8 + 0.2 * own.g) + (tone - 0.5) * 0.1 - crack * 0.25;
  } else if (pattern == 6) {
    // Roof slates: rows overlapping, a shadow under each, weathered unevenly.
    float sh = 0.3;
    float row = floor(uv.y / sh);
    float x = uv.x / 0.34 + 0.5 * mod(row, 2.0) + (sHash(vec2(row, 3.0)) - 0.5) * 0.2;
    vec2 sc = vec2(floor(x), row);
    vec2 f = vec2(fract(x), fract(uv.y / sh));
    float tone = sHash(sc);
    float lip = 0.05 * (fract(tone * 9.7) - 0.5);
    float bottom = smoothstep(-footprint * 1.5, 0.16 + footprint * 3.0, f.y + lip);
    float sides = smoothstep(-footprint * 1.5, 0.07 + footprint * 3.0, min(f.x, 1.0 - f.x));
    tint *= (0.72 + 0.46 * tone) * mix(0.45, 1.0, bottom * sides) * (0.8 + 0.36 * n);
    tint *= 1.0 + 0.12 * (1.0 - f.y);
    float lichen = smoothstep(0.62, 0.8, near.r * 0.5 + n * 0.5);
    tint = mix(tint, vec3(1.15, 1.2, 0.95), lichen * 0.3);
    surfHeight = bottom * sides * (1.0 - 0.6 * f.y);
  } else if (pattern == 7) {
    // One piece of wood: long wavy streaks and fine hairs.
    vec4 wood = texture(uNoise, vec2(uv.x * 0.06, uv.y * 1.3) + 0.3);
    float hair = mix(0.5, wood.a, detail);
    tint *= (0.7 + 0.55 * wood.g) * (0.88 + 0.24 * hair);
    surfHeight = wood.g * 0.7 + hair * 0.3;
  } else if (pattern == 8) {
    // Rough stone: broad stains, chips, veins, moss where it's low.
    vec4 far = texture(uNoise, uv * 0.0141 + 0.22);
    float broad = far.g;
    float crack = near.b * detail;
    tint *= (0.68 + 0.36 * broad + 0.3 * n) * (0.9 + 0.18 * fine);
    tint *= mix(vec3(0.95, 0.97, 1.04), vec3(1.05, 1.0, 0.93), broad);
    tint *= 1.0 - crack * 0.4 * surfCracks;
    float moss = basalt ? 0.0 : low * smoothstep(0.52, 0.75, far.r * 0.4 + n * 0.6);
    tint = mix(tint, vec3(0.5, 0.66, 0.36), moss * 0.4);
    surfHeight = broad * 0.5 + n * 0.5 - crack * 0.35;
  } else if (pattern == 9) {
    // Metal: faint scratches and tarnish.
    float scratch = mix(0.5, texture(uNoise, vec2(uv.x * 0.3, uv.y * 4.0)).a, detail);
    tint *= (0.8 + 0.34 * n) * (0.95 + 0.1 * scratch);
    surfHeight = n * 0.15;
  } else if (pattern == 10) {
    // Cloth: a fine weave, and light wear.
    float weave = mix(0.5, 0.5 + 0.25 * (sin(uv.x * 420.0) + sin(uv.y * 420.0)), 1.0 - smoothstep(0.002, 0.008, footprint));
    tint *= (0.86 + 0.24 * n) * (0.9 + 0.2 * weave);
    surfHeight = n * 0.4 + weave * 0.05;
  } else if (pattern == 11) {
    // Leaves: small overlapping clumps, dark between them.
    surfWobble = (near.r - 0.5) * 1.6;
    vec2 lg = uv * 7.0 + surfWobble;
    vec2 li = floor(lg);
    vec2 rnd = sHash2(li);
    float ld = length(fract(lg) - 0.3 - 0.4 * rnd) * 1.35;
    float leaf = 1.0 - smoothstep(0.25, 0.75, ld);
    tint *= mix(0.5, 1.12, mix(0.6, leaf, detail)) * (0.62 + 0.7 * n) * (0.85 + 0.3 * rnd.x);
    tint *= mix(vec3(0.85, 1.0, 0.8), vec3(1.12, 1.05, 0.8), rnd.y);
    surfHeight = leaf * 0.7 + n * 0.6;
  } else if (pattern == 12) {
    // Bark: long furrows running up the trunk.
    float furrow = texture(uNoise, vec2(uv.x * 0.10, uv.y * 0.75)).g;
    float ridge = smoothstep(0.38, 0.62, furrow);
    tint *= mix(0.5, 1.12, ridge) * (0.82 + 0.3 * n);
    tint = mix(tint, vec3(0.55, 0.68, 0.4), low * 0.35 * smoothstep(0.45, 0.7, n));
    surfHeight = ridge;
  } else if (pattern == 13) {
    // A sprig: small leaves on it, a little yellower or bluer than the next.
    float turn = vSurfY - 100.0;
    vec2 lg = uv * 9.0 + (near.r - 0.5) * 1.4;
    vec2 rnd = sHash2(floor(lg));
    float leaf = 1.0 - smoothstep(0.25, 0.75, length(fract(lg) - 0.3 - 0.4 * rnd) * 1.35);
    tint = mix(vec3(0.88, 1.0, 0.86), vec3(1.18, 1.05, 0.8), turn);
    surfHeight = 0.5;
    return tint * mix(0.62, 1.14, mix(0.68, leaf, detail)) * (0.88 + 0.24 * rnd.x);
  } else if (pattern == 30) {
    // Ice: clouds and cracks deep inside, which shift as you walk past it, and
    // white rime near the ground.
    vec3 px = dFdx(-toEye), py = dFdy(-toEye);
    vec2 ux = dFdx(uv), uy = dFdy(uv);
    vec3 look = normalize(toEye);
    vec2 lean = vec2(dot(look, normalize(px * uy.y - py * ux.y + 1e-9)), dot(look, normalize(py * ux.x - px * uy.x + 1e-9)));
    lean *= sign(ux.x * uy.y - ux.y * uy.x) / max(abs(dot(look, normalize(cross(px, py)))), 0.4);
    float cloud = texture(uNoise, (uv - lean * 0.4) * 0.09).g;
    vec2 one = uv - lean * 0.12, two = uv - lean * 0.3; // (two sheets of them, one deeper, each split along its own slant)
    float crack = 0.75 * texture(uNoise, vec2(one.x * 0.30 + one.y * 0.13, one.y * 0.035)).b + 0.55 * texture(uNoise, vec2(two.x * 0.05 - two.y * 0.02, two.y * 0.24 + two.x * 0.11) + 0.4).b;
    float rime = smoothstep(0.42, 0.95, n * 0.7 + 0.75 * low - 0.1) * (0.7 + 0.5 * fine);
    tint = vec3(0.34, 0.52, 0.68) + vec3(0.50, 0.62, 0.55) * cloud + vec3(1.15, 0.62, 0.42) * crack * mix(0.4, 1.0, detail);
    tint = mix(tint, vec3(2.1, 1.25, 1.0), clamp(rime, 0.0, 1.0) * 0.75);
    surfHeight = 0.5 * n + 0.3 * rime;
    return tint;
  } else {
    tint *= (0.9 + 0.18 * n) * (0.96 + 0.06 * fine);
  }
  tint *= mix(vec3(1.0), vec3(0.88, 0.84, 0.78), low * 0.4);
  return tint;
}

float hotCrack(vec2 at) {
  return texture(uNoise, at * 0.094).b * smoothstep(0.4, 0.66, texture(uNoise, at * 0.027 + 0.22).g);
}

// The OpenGameArt set: the face's texture, leaning toward the block's own
// color (so team colors and each map's palette still show) and as bright as
// it, with the same ground grime as the patterns.
vec3 textureShade(vec3 base) {
  vec3 t = texture(uTex, vec3(vSurfUv / (vSurf.z / 16.0), vSurf.y - 1.0)).rgb;
  float m = max(base.r, max(base.g, base.b));
  float lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
  vec3 c = t * mix(vec3(1.0), base / max(m, 0.001), 0.35) * clamp(0.55 + 1.6 * lum, 0.6, 1.25);
  float low = 1.0 - smoothstep(0.0, 1.4, vSurfY);
  c *= mix(vec3(1.0), vec3(0.9, 0.86, 0.8), low * 0.35);
  surfHeight = dot(t, vec3(0.3333)) * 0.35;
  return c;
}

// Bend the normal along the pattern: its height is a few centimeters, so
// this is the real slope. Too far off to make out the shape, it fades away
// (neighboring pixels would land on wildly different slopes and sparkle).
vec3 surfacePerturb(vec3 surfPos, vec3 surfNorm, float faceDirection) {
  float keep = 1.0 - smoothstep(0.012, 0.05, length(fwidth(vSurfUv)));
  if (keep <= 0.0) return surfNorm;
  vec2 dHdxy = vec2(dFdx(surfHeight), dFdy(surfHeight)) * 0.03 * keep;
  vec3 sx = dFdx(surfPos);
  vec3 sy = dFdy(surfPos);
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
`;

// Ultra: relief, roughness and occlusion, worked out in the surface's own
// frame (meters along it), so nothing depends on the screen's pixel grid.
const PBR_FUNCTIONS = /* glsl */ `
uniform sampler2DArray uDetail; // detailMaps.ts
float pbrRough = 1.0;
float pbrMetal = 0.0;
float pbrAO = 1.0;
vec2 pbrSlope = vec2(0.0);

// The patterns' big shapes as a height in meters: mortar, seams.
float reliefAt(int pattern, vec2 uv) {
  vec2 cell;
  if (pattern == 2) return 0.024 * smoothstep(0.0, 0.07, sBlocks(uv, 1.0, 0.5, cell) + surfWobble);
  if (pattern == 3) {
    float row = floor(uv.y / 0.26);
    float fy = fract(uv.y / 0.26);
    vec2 rnd = sHash2(vec2(row, 1.0));
    float len = 1.4 + rnd.x * 1.2;
    float fx = fract(uv.x / len + rnd.y);
    return 0.01 * smoothstep(0.0, 0.08, min(fy, 1.0 - fy)) * smoothstep(0.0, 0.015, min(fx, 1.0 - fx) * len);
  }
  if (pattern == 5) return 0.014 * smoothstep(0.0, 0.05, sBlocks(uv + 0.3, 1.6, 1.25, cell) + surfWobble);
  if (pattern == 6) {
    // Each row of slates lifts toward its lower edge, over the row below.
    float row = floor(uv.y / 0.3);
    float fx = fract(uv.x / 0.34 + 0.5 * mod(row, 2.0) + (sHash(vec2(row, 3.0)) - 0.5) * 0.2);
    float fy = fract(uv.y / 0.3);
    return 0.03 * smoothstep(0.0, 0.1, fy) * (1.0 - 0.7 * fy) * smoothstep(0.0, 0.06, min(fx, 1.0 - fx));
  }
  if (pattern == 8) return 0.05 * texture(uNoise, uv * 0.0406).g;
  if (pattern == 11) {
    vec2 lg = uv * 7.0 + surfWobble;
    float ld = length(fract(lg) - 0.3 - 0.4 * sHash2(floor(lg))) * 1.35;
    return 0.035 * (1.0 - smoothstep(0.25, 0.75, ld)) + 0.05 * texture(uNoise, uv * 0.0406).g;
  }
  if (pattern == 12) return 0.03 * smoothstep(0.38, 0.62, texture(uNoise, vec2(uv.x * 0.10, uv.y * 0.75)).g);
  return 0.0;
}

// Two sizes of the same maps, the second turned, so the tiling doesn't show.
void addDetail(int pattern, vec2 uv, float strength) {
  // Which of the maps suits it (metal: plaster's, but fainter and shinier).
  int map = pattern < 7 ? pattern : pattern == 7 || pattern == 12 ? 3 : pattern == 8 ? 2 : pattern == 11 ? 1 : 0;
  if (pattern == 9 || pattern == 10 || pattern == 13 || pattern == 30) strength *= 0.3;
  float layer = float(map);
  vec4 a = texture(uDetail, vec3(uv / ${DETAIL_METERS.toFixed(1)}, layer));
  bool grained = map == 3; // wood grain only runs one way
  vec2 turned = grained ? uv : vec2(0.8 * uv.x - 0.6 * uv.y, 0.6 * uv.x + 0.8 * uv.y);
  vec4 b = texture(uDetail, vec3(turned / ${(DETAIL_METERS * 3.7).toFixed(1)}, layer));
  vec2 nb = b.xy * 2.0 - 1.0;
  if (!grained) nb = vec2(0.8 * nb.x + 0.6 * nb.y, -0.6 * nb.x + 0.8 * nb.y);
  pbrSlope += ((a.xy * 2.0 - 1.0) + nb * 0.6) * strength;
  pbrRough = clamp(a.z + (b.z - 0.7) * 0.4, 0.3, 1.0);
  if (pattern == 9) {
    pbrRough = 0.3 + 0.3 * texture(uNoise, uv * 0.0406).g;
    pbrMetal = 0.85;
  } else if (pattern == 10) pbrRough = 0.95;
  else if (pattern == 30) pbrRough = 0.14 + 0.2 * texture(uNoise, uv * 0.0406).g;
  pbrAO *= mix(1.0, a.w * mix(1.0, b.w, 0.5), strength);
}

// n leaned by pbrSlope, given which way the surface's u and v run.
vec3 leanNormal(vec3 n, vec3 t, vec3 b) {
  return normalize(n + t * pbrSlope.x + b * pbrSlope.y);
}
`;

const PBR_LEVEL_FUNCTIONS = /* glsl */ `
void surfacePbr() {
  vec2 uv = vSurfUv;
  int pattern = int(vSurf.x + 0.5);
  if (pattern == 32) pattern = 8;
  float footprint = length(fwidth(uv));
  if (uTexOn > 0.5 && vSurf.y > 0.5) {
    // The OpenGameArt textures: read brightness as height.
    float px = 1.5 / 256.0;
    float layer = vSurf.y - 1.0;
    vec2 tuv = uv / (vSurf.z / 16.0);
    vec3 w = vec3(0.3333);
    float h = dot(texture(uTex, vec3(tuv, layer)).rgb, w);
    float hu = dot(texture(uTex, vec3(tuv + vec2(px, 0.0), layer)).rgb, w);
    float hv = dot(texture(uTex, vec3(tuv + vec2(0.0, px), layer)).rgb, w);
    addDetail(pattern, uv, 0.35);
    pbrSlope -= clamp(vec2(hu - h, hv - h) * 2.2, -0.6, 0.6);
    pbrAO *= mix(0.7, 1.0, smoothstep(0.0, 0.35, h));
    return;
  }
  float keep = 1.0 - smoothstep(0.04, 0.3, footprint);
  bool shaped = pattern == 2 || pattern == 3 || pattern == 5 || pattern == 6 || pattern == 8 || pattern == 11 || pattern == 12;
  if (shaped && keep > 0.0) {
    float eps = max(0.004, footprint * 0.5);
    float h = reliefAt(pattern, uv);
    float hu = reliefAt(pattern, uv + vec2(eps, 0.0));
    float hv = reliefAt(pattern, uv + vec2(0.0, eps));
    pbrSlope = -clamp(vec2(hu - h, hv - h) / eps, -1.2, 1.2) * keep;
    // Seams see less of the sky.
    float deep = pattern == 2 ? 0.024 : pattern == 5 ? 0.014 : pattern == 3 ? 0.01 : 0.03;
    if (pattern != 6) pbrAO *= mix(1.0, mix(0.5, 1.0, clamp(h / deep, 0.0, 1.0)), keep);
  }
  addDetail(pattern, uv, 1.0);
  if (pattern == 2 || pattern == 5) {
    // Stones aren't laid perfectly level.
    vec2 cell = vec2(0.0);
    if (pattern == 2) sBlocks(uv, 1.0, 0.5, cell);
    else sBlocks(uv + 0.3, 1.6, 1.25, cell);
    pbrSlope += (sHash2(cell + 21.0) - 0.5) * (pattern == 2 ? 0.14 : 0.05) * keep;
    pbrRough = clamp(pbrRough + (sHash(cell + 31.0) - 0.5) * 0.2, 0.3, 1.0);
  }
}

vec3 surfacePbrNormal(vec3 n) {
  vec3 px = dFdx(-vViewPosition);
  vec3 py = dFdy(-vViewPosition);
  vec2 ux = dFdx(vSurfUv);
  vec2 uy = dFdy(vSurfUv);
  float det = ux.x * uy.y - ux.y * uy.x;
  if (abs(det) < 1e-12) return n;
  return leanNormal(n, normalize((px * uy.y - py * ux.y) / det), normalize((py * ux.x - px * uy.x) / det));
}
`;

// The Call of Duty maps' photo textures (realLook.ts): their own colors, a
// little lighter and darker over the meters so the tiling doesn't show, and
// their heights as relief.
const REAL_FUNCTIONS = /* glsl */ `
uniform sampler2DArray uReal;
uniform float uRealOn;
varying vec2 vRealUv;
varying vec4 vReal;
float realHeight = 0.5;
bool isReal() { return uRealOn > 0.5 && vReal.x > 0.5; }
vec4 realAt(vec2 uv) { return texture(uReal, vec3(uv, floor(vReal.x - 0.5))); }
vec4 realShade(vec4 base) {
  vec4 t = realAt(vRealUv);
  realHeight = t.a;
  // (Its tone is squared: the light the map's makers painted on.)
  float tone = vReal.z / 200.0;
  vec3 c = vReal.y > 128.0 ? t.rgb * 2.0 * base.rgb : t.rgb * tone * tone * REAL_GAIN;
  if (uRealOn < 1.5) c *= 0.8 + 0.4 * texture(uNoise, vRealUv * 0.083).g;
  #ifdef SOFT_GROUND
  // Its high spots (blades of grass, pebbles) are the last to go.
  float much = vReal.w / 255.0;
  base.a = smoothstep(0.3, 0.7, much + (t.a - 0.5) * 0.9 * (1.0 - abs(2.0 * much - 1.0)));
  #endif
  if (uRealOn > 1.5) return vec4(c, base.a); // (the old look: what there is of light and dirt is in the picture)
  return vec4(c * mix(0.72, 1.06, t.a), base.a);
}
vec3 realNormal(vec3 at, vec3 n) {
  if (uRealOn > 1.5) return n;
  float keep = 1.0 - smoothstep(0.004, 0.03, length(fwidth(vRealUv)));
  if (keep <= 0.0) return n;
  const float step1 = 1.0 / 512.0;
  float h = realHeight;
  vec2 lean = -vec2(realAt(vRealUv + vec2(step1, 0.0)).a - h, realAt(vRealUv + vec2(0.0, step1)).a - h) * 3.0 * keep;
  vec3 px = dFdx(at);
  vec3 py = dFdy(at);
  vec2 ux = dFdx(vRealUv);
  vec2 uy = dFdy(vRealUv);
  float det = ux.x * uy.y - ux.y * uy.x;
  if (abs(det) < 1e-12) return n;
  vec3 t = normalize((px * uy.y - py * ux.y) / det);
  vec3 b = normalize((py * ux.x - px * uy.x) / det);
  return normalize(n + t * clamp(lean.x, -1.0, 1.0) + b * clamp(lean.y, -1.0, 1.0));
}
`.replace("REAL_GAIN", "1.35");

// Seconds, for leaves in the wind.
export const wind = { value: 0 };

// Whether a material shows the Call of Duty maps' photo textures: no, yes, or
// yes and thinning out at its edges.
export type Photos = false | true | "soft";

// Teach a Lambert or Standard material to draw the patterns (procedural:
// false on low quality, where only the OpenGameArt textures are drawn).
// photos: for the Call of Duty maps, which have photo textures as well.
// relief: "none", "bump" (cheap), or "pbr" (Ultra; Standard materials only).
export function withSurfaceDetail<T extends THREE.MeshLambertMaterial | THREE.MeshStandardMaterial>(material: T, relief: "none" | "bump" | "pbr", procedural = true, photos: Photos = false): T {
  const pbr = relief === "pbr";
  material.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    shader.uniforms.uTexOn = textureUniforms.uTexOn;
    shader.uniforms.uTex = textureUniforms.uTex;
    shader.uniforms.uNoise = { value: noiseTexture() };
    shader.uniforms.uWind = wind;
    if (pbr) shader.uniforms.uDetail = { value: detailMaps() };
    if (photos) {
      Object.assign(shader.uniforms, realUniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 aRealUv; // (the third: meters above the ground)\nattribute vec4 aReal;\nvarying vec2 vRealUv;\nvarying vec4 vReal;\nuniform float uRealOn;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRealUv = aRealUv.xy;\nvReal = aReal;" + (photos === "soft" ? "" : "\nif (uRealOn > 0.5 && (aReal.w > 1.5 ? uRealOn > 1.5 : aReal.w > 0.5)) transformed = vec3(0.0); // (soft ground is there instead, or other plants)"));
    }
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aUv;\nattribute vec4 aSurf;\nvarying vec2 vSurfUv;\nvarying vec4 vSurf;\nvarying float vSurfY;\nuniform float uWind;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vSurfUv = aUv;
        vSurf = aSurf;
        // (One of many, thicket.ts: each stands somewhere else.)
        #ifdef USE_INSTANCING
        vec3 where = position + instanceMatrix[3].xyz;
        vSurfY = (instanceMatrix * vec4(transformed, 1.0)).y;
        #else
        vec3 where = position;
        vSurfY = (modelMatrix * vec4(transformed, 1.0)).y;
        #endif
        if (abs(aSurf.x - 13.0) < 0.5) {
          vSurfUv = vec2(position.x + position.z * 0.8, position.y + position.z * 0.35);
          vSurfY = 100.0 + fract(aUv.y * 0.37);
          // Leaves sway in slow gusts, each a little out of step, and flutter.
          float slow = sin(uWind * 0.9 + (where.x + where.z) * 0.11) * 0.5 + 0.6;
          transformed.xz += aUv.x * slow * vec2(0.075, 0.05) * (0.6 + 0.4 * sin(uWind * 1.7 + where.y * 0.6 + where.x * 0.5));
          transformed += aUv.x * 0.022 * sin(uWind * vec3(4.1, 5.3, 4.7) + aUv.y * vec3(3.0, 7.0, 5.0));
        }`,
      );
    let f = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uWind;\n" + SHADER_FUNCTIONS + (pbr ? PBR_FUNCTIONS : "") + (photos === "soft" ? "#define SOFT_GROUND\n" : "") + (photos ? REAL_FUNCTIONS : ""))
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>\ndiffuseColor.rgb = clamp(diffuseColor.rgb, 0.0, 2.0); // (it can be off at a triangle's very edge)${pbr ? "\nsurfCracks = 0.35;" : ""}\n${photos ? "if (isReal()) diffuseColor = realShade(diffuseColor);\nelse " : ""}if (uTexOn > 0.5 && vSurf.y > 0.5) diffuseColor.rgb = textureShade(diffuseColor.rgb);${procedural ? "\nelse diffuseColor.rgb *= surfaceShade(vViewPosition);" : ""}`,
      );
    // How open to the sky each corner is (nooks modeled into a shape).
    let shade = "float open = vSurf.w / 255.0;\nreflectedLight.indirectDiffuse *= open;\nreflectedLight.directDiffuse *= mix(1.0, open, 0.4);";
    const ice = `
      if (abs(vSurf.x - 30.0) < 0.5) {
        // Ice is lit from inside, and mirrors the sky.
        vec3 view = normalize(vViewPosition);
        float edge = 1.0 - max(dot(view, normal), 0.0);
        float up = dot(reflect(-view, normal), viewMatrix[1].xyz);
        totalEmissiveRadiance += (vec3(0.045, 0.105, 0.150) * (0.3 + 1.3 * pow(edge, 1.6)) + vec3(0.07, 0.10, 0.13) * smoothstep(0.1, 0.8, up)) * (0.25 + 0.75 * worldSpot.sky);
        #if NUM_DIR_LIGHTS > 0
        totalEmissiveRadiance += directionalLights[0].color * worldSpot.sun * 0.55 * pow(max(dot(normal, normalize(view + directionalLights[0].direction)), 0.0), 90.0);
        #endif
      }`;
    const basalt = `
      if (abs(vSurf.x - 32.0) < 0.5) {
        // Its cracks glow, most of all near the lava. (By where they are in the
        // world, from three sides: by the pattern's own coordinates, a corner
        // would have the same cracks on both sides of it, like a face.)
        vec3 at = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 side = pow(abs(normal * mat3(viewMatrix)), vec3(4.0));
        float hot = (side.x * hotCrack(at.zy + 17.0) + side.y * hotCrack(at.xz + 5.0) + side.z * hotCrack(at.xy)) / (side.x + side.y + side.z);
        totalEmissiveRadiance += vec3(1.7, 0.40, 0.06) * hot * (0.22 + 1.2 * exp(-max(vSurfY, 0.0) * 0.5)) * (0.8 + 0.2 * sin(uWind * 0.9 + at.x * 0.7));
      }`;
    if (relief !== "none") shade += ice + basalt;
    if (relief === "bump") {
      f = f.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${photos ? "if (isReal()) normal = realNormal(-vViewPosition, normal);\nelse " : ""}normal = surfacePerturb(-vViewPosition, normal, faceDirection);`);
      // Metal mirrors what's around it, which High doesn't work out: it gets
      // the idea of it instead, bright sky over a dark horizon.
      shade += `
      if (abs(vSurf.x - 9.0) < 0.5) {
        vec3 view = normalize(vViewPosition);
        float up = dot(reflect(-view, normal), viewMatrix[1].xyz);
        float shine = mix(0.5, 1.35, smoothstep(-0.12, 0.3, up)) + 0.75 * smoothstep(0.55, 0.95, up) + 0.25 * smoothstep(-0.3, -0.9, up);
        reflectedLight.directDiffuse *= shine;
        reflectedLight.indirectDiffuse *= shine;
      }`;
    }
    if (pbr) {
      // The parts of three.js's Standard shader the maps feed into. The sky's
      // reflection (scene.environment) is used for shine only: its soft light
      // already comes from the hemisphere light.
      f = f
        .replace("#include <roughnessmap_fragment>", `${photos ? "if (isReal()) pbrRough = 0.9;\nelse " : ""}surfacePbr();\nfloat roughnessFactor = pbrRough;`)
        .replace("#include <metalnessmap_fragment>", "float metalnessFactor = pbrMetal;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${photos ? "if (isReal()) normal = realNormal(-vViewPosition, normal);\nelse " : ""}normal = surfacePbrNormal(normal);`)
        .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n#ifdef USE_ENVMAP\niblIrradiance = vec3(0.0);\n#endif")
        .replace("void main() {", PBR_LEVEL_FUNCTIONS + "\nvoid main() {");
      shade = "float open = pbrAO * vSurf.w / 255.0;\nreflectedLight.indirectDiffuse *= open;\nreflectedLight.indirectSpecular *= open * open;\nreflectedLight.directDiffuse *= mix(1.0, open, 0.35);" + ice + basalt;
    }
    shader.fragmentShader = f.replace("#include <aomap_fragment>", "#include <aomap_fragment>\n" + shade);
  };
  material.customProgramCacheKey = () => `surface16-${relief}-${procedural}-${photos}`;
  return material;
}

// The one material everything still in a level is drawn with. photos: it's one
// of the Call of Duty maps.
export function levelMaterial(photos: Photos = false): THREE.Material {
  const base = { vertexColors: true, ...(photos === "soft" ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 } : {}) };
  switch (quality()) {
    case "ultra":
      return withSurfaceDetail(new THREE.MeshStandardMaterial({ ...base, metalness: 0 }), "pbr", true, photos);
    case "high":
      return withSurfaceDetail(new THREE.MeshLambertMaterial(base), "bump", true, photos);
    case "low":
      return withSurfaceDetail(new THREE.MeshLambertMaterial(base), "none", false, photos); // the OpenGameArt textures only
  }
}
