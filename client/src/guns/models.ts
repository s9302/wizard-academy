// The guns, built here from simple solid shapes (their silhouettes from the
// side, given a thickness; barrels and scopes turned on a lathe) and handed to
// the same place the models from Blender live, so hands can hold them and the
// light falls on them like on everything else people hold (held.ts).
//
// A gun's grip is at the origin, up along +y through the fist; it points along
// -z. Meters.

import * as THREE from "three";
import { GUN_IDS, type GunId } from "../../../shared/src/guns.ts";
import { addModel, hasModel, type Model } from "../graphics/models.ts";
import { Pattern, type PatternId } from "../graphics/surface.ts";

// How it's held: out in both hands, at the shoulder, on top of it, or at the hip.
export type GunHold = "pistol" | "rifle" | "shoulder" | "hip";
export type GunLook = {
  hold: GunHold;
  left: [x: number, y: number, z: number]; // where the other hand goes (the middle of the fist)
  muzzle: [y: number, z: number];
  sight: number; // the height you look along, aiming
  back?: number; // aiming: this much farther from your eye than usual
};

type P = [z: number, y: number][];
type Paint = [color: string, pattern: PatternId];

const STEEL: Paint = ["#3b3e44", Pattern.Metal];
const DARK: Paint = ["#26282d", Pattern.Metal];
const BLACK: Paint = ["#1d1f23", Pattern.Plain];
const POLYMER: Paint = ["#2b2e33", Pattern.Plain];
const WOOD: Paint = ["#7d4a26", Pattern.Grain];
const DARKWOOD: Paint = ["#5a3219", Pattern.Grain];
const CHROME: Paint = ["#b9bfc8", Pattern.Metal];
const BRASS: Paint = ["#c09a45", Pattern.Metal];
const TAN: Paint = ["#8f7d5b", Pattern.Plain];
const OLIVE: Paint = ["#56603c", Pattern.Plain];
const RED: Paint = ["#a33226", Pattern.Metal];
const GLASS: Paint = ["#30506e", Pattern.Metal];

class Maker {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private sur: number[] = [];
  private parts: Model["parts"] = [];

  private add(g: THREE.BufferGeometry, [color, pattern]: Paint): this {
    const flat = g.index ? g.toNonIndexed() : g;
    let part = this.parts.findIndex((p) => p.color === color && p.pattern === pattern);
    if (part < 0) part = this.parts.push({ color, pattern, glass: 0, glow: false, fine: false }) - 1;
    const p = flat.getAttribute("position");
    const n = flat.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      this.pos.push(x, y, z);
      this.nor.push(Math.round(n.getX(i) * 127), Math.round(n.getY(i) * 127), Math.round(n.getZ(i) * 127));
      // (Grain and scratches run along the gun.)
      this.uv.push(z, Math.abs(n.getY(i)) > 0.7 ? x : y);
      this.sur.push(n.getY(i) < -0.7 ? 170 : 255, 128, part);
    }
    return this;
  }

  // A flat shape seen from the side, `w` thick, its edges a little rounded.
  slab(paint: Paint, points: P, w: number, x = 0, round = Math.min(0.004, w / 4)): this {
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: w - 2 * round, bevelEnabled: round > 0, bevelThickness: round, bevelSize: round, bevelOffset: -round, bevelSegments: 2 });
    return this.add(g.translate(0, 0, -(w - 2 * round) / 2).rotateY(-Math.PI / 2).translate(x, 0, 0), paint);
  }
  // From z0 to z1 and y0 to y1.
  box(paint: Paint, z0: number, z1: number, y0: number, y1: number, w: number, x = 0): this {
    return this.slab(paint, [[z0, y0], [z1, y0], [z1, y1], [z0, y1]], w, x);
  }
  // Round, from z0 (radius r) to z1 (radius r1).
  rod(paint: Paint, r: number, z0: number, z1: number, y: number, x = 0, r1 = r, sides = 16): this {
    return this.add(new THREE.CylinderGeometry(r1, r, z1 - z0, sides).rotateX(Math.PI / 2).translate(x, y, (z0 + z1) / 2), paint);
  }
  // Across it, or up and down.
  pin(paint: Paint, r: number, w: number, z: number, y: number, x = 0, sides = 14): this {
    return this.add(new THREE.CylinderGeometry(r, r, w, sides).rotateZ(Math.PI / 2).translate(x, y, z), paint);
  }
  post(paint: Paint, r: number, y0: number, y1: number, z: number, x = 0): this {
    return this.add(new THREE.CylinderGeometry(r, r, y1 - y0, 12).translate(x, (y0 + y1) / 2, z), paint);
  }
  ball(paint: Paint, r: number, z: number, y: number, x = 0): this {
    return this.add(new THREE.SphereGeometry(r, 12, 9).translate(x, y, z), paint);
  }
  // The trigger and its guard, under y.
  trigger(y: number, z = -0.045, paint: Paint = DARK): this {
    this.box(paint, z - 0.045, z + 0.03, y - 0.035, y - 0.031, 0.01);
    this.box(paint, z - 0.049, z - 0.044, y - 0.035, y, 0.01);
    return this.slab(paint, [[z, y], [z + 0.006, y], [z - 0.002, y - 0.024], [z - 0.007, y - 0.022]], 0.006);
  }
  // A scope over the gun.
  scope(y: number, z0: number, z1: number, big = 0.021): this {
    const m = (z0 + z1) / 2;
    this.rod(DARK, 0.0135, z0 + 0.04, z1 - 0.04, y);
    this.rod(DARK, big, z0, z0 + 0.045, y).rod(DARK, 0.018, z1 - 0.045, z1, y);
    this.rod(GLASS, big * 0.86, z0 - 0.001, z0 + 0.002, y).rod(GLASS, 0.0155, z1 - 0.002, z1 + 0.001, y);
    this.post(DARK, 0.009, y, y + 0.028, m).pin(DARK, 0.009, 0.05, m, y);
    this.box(DARK, z0 + 0.06, z0 + 0.078, y - 0.034, y, 0.02);
    return this.box(DARK, z1 - 0.078, z1 - 0.06, y - 0.034, y, 0.02);
  }

  done(name: string): Model {
    const n = this.pos.length / 3;
    const pos = new Float32Array(this.pos);
    const box = new THREE.Box3().setFromArray(pos);
    return { name, n, pos, nor: new Int8Array(this.nor), uv: new Float32Array(this.uv), sur: new Uint8Array(this.sur), idx: Uint16Array.from({ length: n }, (_, i) => i), skin: null, moves: null, parts: this.parts, far: null, lo: box.min.toArray(), hi: box.max.toArray(), lamps: [], extra: {} };
  }
}

const GRIP: P = [[-0.018, 0.045], [0.022, 0.045], [0.04, -0.06], [0.036, -0.068], [0.002, -0.068], [-0.002, -0.06]]; // a rifle's pistol grip

const MAKE: Record<GunId, (m: Maker) => unknown> = {
  m1911: (m) =>
    m.box(CHROME, -0.165, 0.045, 0.058, 0.09, 0.027).box(STEEL, -0.16, 0.045, 0.036, 0.057, 0.025).slab(DARKWOOD, [[-0.014, 0.036], [0.034, 0.036], [0.05, -0.07], [0.006, -0.07]], 0.031)
      .rod(DARK, 0.008, -0.171, -0.16, 0.074).box(DARK, -0.155, -0.148, 0.09, 0.096, 0.004).box(DARK, 0.034, 0.041, 0.09, 0.097, 0.014).slab(DARK, [[0.045, 0.06], [0.062, 0.076], [0.058, 0.084], [0.044, 0.075]], 0.01).trigger(0.036),
  deagle: (m) =>
    m.slab(CHROME, [[-0.21, 0.05], [0.05, 0.05], [0.05, 0.098], [-0.2, 0.098], [-0.21, 0.09]], 0.034).box(CHROME, -0.15, 0.05, 0.034, 0.05, 0.028).slab(BLACK, [[-0.018, 0.036], [0.04, 0.036], [0.056, -0.078], [0.004, -0.078]], 0.036)
      .rod(DARK, 0.0105, -0.214, -0.2, 0.076).box(DARK, -0.19, -0.182, 0.098, 0.106, 0.005).box(DARK, 0.036, 0.045, 0.098, 0.107, 0.018).box(DARK, -0.04, 0.0, 0.066, 0.09, 0.036).trigger(0.036),
  magnum: (m) =>
    m.rod(CHROME, 0.013, -0.24, -0.045, 0.083).box(CHROME, -0.235, -0.05, 0.05, 0.07, 0.016).slab(CHROME, [[-0.05, 0.034], [0.04, 0.03], [0.045, 0.08], [0.03, 0.1], [-0.05, 0.1]], 0.024).rod(CHROME, 0.026, -0.04, 0.012, 0.07, 0, 0.026, 8)
      .slab(DARKWOOD, [[-0.008, 0.034], [0.044, 0.05], [0.05, 0.01], [0.072, -0.07], [0.022, -0.076], [0.004, 0]], 0.032).box(RED, -0.232, -0.218, 0.096, 0.108, 0.004).slab(CHROME, [[0.03, 0.08], [0.06, 0.1], [0.055, 0.108], [0.028, 0.095]], 0.009).trigger(0.034, -0.045, CHROME),
  autopistol: (m) =>
    m.box(DARK, -0.15, 0.045, 0.056, 0.088, 0.028).box(POLYMER, -0.145, 0.045, 0.034, 0.056, 0.027).slab(POLYMER, [[-0.016, 0.036], [0.034, 0.036], [0.052, -0.07], [0.006, -0.07]], 0.03).box(BLACK, 0.012, 0.05, -0.13, -0.07, 0.022)
      .rod(STEEL, 0.008, -0.175, -0.15, 0.074).box(DARK, -0.14, -0.134, 0.088, 0.094, 0.004).box(DARK, 0.034, 0.041, 0.088, 0.095, 0.014).trigger(0.034),
  mp5: (m) =>
    m.box(DARK, -0.24, 0.12, 0.05, 0.1, 0.036).slab(POLYMER, GRIP, 0.03).box(POLYMER, -0.05, 0.05, 0.03, 0.052, 0.034).rod(POLYMER, 0.024, -0.36, -0.2, 0.066, 0, 0.026).rod(STEEL, 0.009, -0.42, -0.35, 0.075).rod(DARK, 0.014, -0.44, -0.41, 0.075)
      .slab(BLACK, [[-0.15, 0.05], [-0.105, 0.05], [-0.115, -0.05], [-0.15, -0.14], [-0.185, -0.13], [-0.155, -0.04]], 0.024).slab(POLYMER, [[0.12, 0.052], [0.3, 0.02], [0.31, -0.045], [0.33, -0.045], [0.33, 0.1], [0.12, 0.092]], 0.028)
      .rod(DARK, 0.011, -0.33, -0.27, 0.112).pin(DARK, 0.014, 0.008, -0.34, 0.112).box(DARK, 0.06, 0.09, 0.1, 0.122, 0.02).trigger(0.032),
  thompson: (m) =>
    m.box(STEEL, -0.25, 0.1, 0.045, 0.098, 0.04).slab(WOOD, GRIP, 0.032).rod(STEEL, 0.012, -0.46, -0.25, 0.075).rod(DARK, 0.017, -0.5, -0.45, 0.075).slab(WOOD, [[-0.4, 0.05], [-0.25, 0.05], [-0.25, 0.022], [-0.4, 0.03]], 0.036)
      .slab(WOOD, [[-0.33, 0.03], [-0.29, 0.03], [-0.285, -0.055], [-0.32, -0.055]], 0.03).pin(DARK, 0.062, 0.045, -0.14, -0.01, 0, 24).pin(STEEL, 0.02, 0.05, -0.14, -0.01).slab(WOOD, [[0.1, 0.07], [0.35, 0.03], [0.35, -0.08], [0.1, 0.03]], 0.036)
      .box(DARK, 0.05, 0.08, 0.098, 0.115, 0.02).box(DARK, -0.44, -0.43, 0.085, 0.115, 0.005).trigger(0.045),
  ppsh: (m) =>
    m.box(STEEL, -0.12, 0.12, 0.052, 0.095, 0.038).rod(STEEL, 0.021, -0.42, -0.12, 0.076).slab(STEEL, [[-0.45, 0.06], [-0.42, 0.055], [-0.42, 0.1], [-0.46, 0.09]], 0.036).pin(DARK, 0.07, 0.05, -0.14, -0.02, 0, 24).pin(STEEL, 0.02, 0.056, -0.14, -0.02)
      .slab(WOOD, [[-0.08, 0.055], [0.1, 0.055], [0.16, 0.06], [0.36, 0.04], [0.36, -0.08], [0.12, -0.02], [0.03, -0.03], [-0.01, 0.02], [-0.08, 0.025]], 0.04).box(DARK, -0.38, -0.37, 0.095, 0.115, 0.005).box(DARK, -0.02, 0.0, 0.095, 0.112, 0.02).trigger(0.028),
  m4: (m) =>
    m.box(POLYMER, -0.14, 0.11, 0.045, 0.1, 0.034).slab(POLYMER, GRIP, 0.03).slab(STEEL, [[-0.13, 0.05], [-0.065, 0.05], [-0.075, -0.05], [-0.095, -0.12], [-0.15, -0.105], [-0.135, -0.04]], 0.024).rod(BLACK, 0.026, -0.36, -0.14, 0.078, 0, 0.03)
      .box(DARK, -0.35, -0.16, 0.1, 0.112, 0.018).rod(STEEL, 0.0085, -0.5, -0.36, 0.078).rod(DARK, 0.012, -0.55, -0.5, 0.078).slab(DARK, [[-0.42, 0.08], [-0.385, 0.08], [-0.395, 0.135], [-0.405, 0.135]], 0.008).rod(DARK, 0.014, 0.11, 0.2, 0.08)
      .slab(POLYMER, [[0.15, 0.1], [0.32, 0.105], [0.32, -0.035], [0.29, -0.035], [0.25, 0.035], [0.15, 0.055]], 0.032).box(DARK, 0.03, 0.09, 0.1, 0.112, 0.018).box(DARK, 0.055, 0.075, 0.112, 0.14, 0.018).trigger(0.045),
  ak47: (m) =>
    m.box(STEEL, -0.16, 0.12, 0.045, 0.088, 0.036).slab(DARK, [[-0.13, 0.088], [0.12, 0.088], [0.11, 0.106], [-0.12, 0.108]], 0.032).slab(WOOD, GRIP, 0.03).slab(DARK, [[-0.14, 0.05], [-0.075, 0.05], [-0.085, -0.03], [-0.13, -0.13], [-0.19, -0.105], [-0.15, -0.02]], 0.024)
      .slab(WOOD, [[-0.33, 0.05], [-0.16, 0.042], [-0.16, 0.078], [-0.33, 0.082]], 0.042).rod(WOOD, 0.018, -0.32, -0.17, 0.103).rod(STEEL, 0.009, -0.52, -0.32, 0.075).rod(STEEL, 0.009, -0.36, -0.31, 0.103).rod(DARK, 0.013, -0.555, -0.51, 0.075)
      .slab(DARK, [[-0.49, 0.08], [-0.465, 0.08], [-0.47, 0.132], [-0.482, 0.132]], 0.008).slab(WOOD, [[0.12, 0.085], [0.36, 0.055], [0.36, -0.07], [0.33, -0.07], [0.12, 0.045]], 0.034).box(DARK, -0.16, -0.12, 0.106, 0.13, 0.016).trigger(0.045),
  m16: (m) =>
    m.box(BLACK, -0.14, 0.11, 0.045, 0.1, 0.034).slab(BLACK, GRIP, 0.03).slab(STEEL, [[-0.13, 0.05], [-0.065, 0.05], [-0.072, -0.07], [-0.13, -0.07]], 0.024).slab(BLACK, [[-0.44, 0.052], [-0.14, 0.045], [-0.14, 0.112], [-0.44, 0.1]], 0.044).rod(STEEL, 0.0085, -0.66, -0.44, 0.078)
      .rod(DARK, 0.012, -0.7, -0.66, 0.078).slab(DARK, [[-0.52, 0.08], [-0.46, 0.08], [-0.49, 0.15], [-0.5, 0.15]], 0.008).slab(BLACK, [[0.11, 0.1], [0.38, 0.09], [0.38, -0.05], [0.35, -0.05], [0.11, 0.045]], 0.032).slab(BLACK, [[-0.09, 0.1], [-0.07, 0.1], [-0.05, 0.135], [0.05, 0.135], [0.06, 0.1], [0.08, 0.1], [0.075, 0.155], [-0.06, 0.15]], 0.016).trigger(0.045),
  pump: (m) =>
    m.box(DARK, -0.14, 0.1, 0.045, 0.1, 0.036).rod(STEEL, 0.0125, -0.62, -0.14, 0.086).rod(STEEL, 0.013, -0.56, -0.14, 0.056).rod(WOOD, 0.027, -0.4, -0.22, 0.058, 0, 0.027, 12).ball(BRASS, 0.006, -0.61, 0.103)
      .slab(WOOD, [[0.08, 0.1], [0.13, 0.085], [0.38, 0.055], [0.38, -0.075], [0.16, -0.01], [0.06, -0.045], [0.0, -0.045], [-0.01, 0.0], [0.0, 0.05], [0.08, 0.05]], 0.036).box(BLACK, 0.378, 0.395, -0.075, 0.055, 0.036).trigger(0.045),
  autoshotgun: (m) =>
    m.box(POLYMER, -0.2, 0.12, 0.045, 0.108, 0.042).slab(POLYMER, GRIP, 0.03).pin(DARK, 0.075, 0.06, -0.13, -0.035, 0, 24).pin(STEEL, 0.02, 0.066, -0.13, -0.035).box(POLYMER, -0.42, -0.2, 0.05, 0.1, 0.044).rod(STEEL, 0.013, -0.52, -0.42, 0.08).rod(DARK, 0.018, -0.56, -0.51, 0.08)
      .slab(POLYMER, [[0.12, 0.1], [0.33, 0.1], [0.33, -0.05], [0.3, -0.05], [0.26, 0.04], [0.12, 0.05]], 0.034).box(DARK, -0.4, 0.05, 0.108, 0.118, 0.018).box(DARK, -0.4, -0.39, 0.118, 0.14, 0.006).box(DARK, 0.02, 0.035, 0.118, 0.14, 0.018).trigger(0.045),
  doublebarrel: (m) =>
    m.rod(STEEL, 0.0125, -0.46, -0.05, 0.08, -0.013).rod(STEEL, 0.0125, -0.46, -0.05, 0.08, 0.013).box(STEEL, -0.45, -0.06, 0.088, 0.094, 0.008).slab(BRASS, [[-0.07, 0.045], [0.05, 0.04], [0.05, 0.085], [0.02, 0.1], [-0.07, 0.095]], 0.042)
      .slab(WOOD, [[-0.27, 0.068], [-0.07, 0.068], [-0.07, 0.04], [-0.24, 0.045]], 0.042).slab(WOOD, [[0.04, 0.09], [0.12, 0.07], [0.34, 0.045], [0.34, -0.085], [0.13, -0.02], [0.04, -0.04], [0, -0.04], [-0.005, 0], [0.01, 0.045]], 0.036).ball(BRASS, 0.005, -0.45, 0.098).trigger(0.042),
  kar98: (m) =>
    m.slab(WOOD, [[-0.5, 0.05], [0.04, 0.036], [0.1, 0.05], [0.4, 0.035], [0.4, -0.085], [0.14, -0.01], [0.05, -0.05], [0.0, -0.045], [-0.01, 0.0], [-0.08, 0.02], [-0.5, 0.03], [-0.5, 0.04]], 0.04).slab(WOOD, [[-0.5, 0.045], [0.0, 0.045], [0.0, 0.075], [-0.5, 0.068]], 0.038)
      .rod(STEEL, 0.0095, -0.7, -0.1, 0.082).rod(STEEL, 0.015, -0.14, 0.08, 0.082).rod(CHROME, 0.007, 0.03, 0.12, 0.084).pin(CHROME, 0.006, 0.05, 0.05, 0.075, 0.03).ball(CHROME, 0.011, 0.05, 0.075, 0.058).scope(0.128, -0.16, 0.1).box(DARK, 0.395, 0.405, -0.085, 0.035, 0.04).trigger(0.02),
  dragunov: (m) =>
    m.box(DARK, -0.2, 0.11, 0.045, 0.1, 0.036).slab(DARKWOOD, GRIP, 0.03).slab(DARKWOOD, [[-0.4, 0.05], [-0.2, 0.045], [-0.2, 0.108], [-0.4, 0.1]], 0.042).rod(STEEL, 0.009, -0.7, -0.4, 0.078).rod(DARK, 0.013, -0.77, -0.69, 0.078).slab(DARK, [[-0.13, 0.05], [-0.065, 0.05], [-0.075, -0.05], [-0.14, -0.045]], 0.026)
      .slab(DARKWOOD, [[0.1, 0.095], [0.38, 0.075], [0.38, 0.055], [0.16, 0.06], [0.1, 0.06]], 0.034).slab(DARKWOOD, [[0.35, 0.06], [0.38, 0.06], [0.38, -0.07], [0.35, -0.07]], 0.034).slab(DARKWOOD, [[0.035, -0.06], [0.08, -0.03], [0.36, -0.045], [0.36, -0.07], [0.06, -0.066]], 0.032).scope(0.142, -0.13, 0.13).trigger(0.045),
  barrett: (m) =>
    m.slab(TAN, [[-0.3, 0.04], [0.32, 0.035], [0.32, 0.105], [-0.3, 0.115]], 0.05).slab(BLACK, GRIP, 0.032).box(BLACK, -0.18, -0.06, -0.06, 0.042, 0.036).rod(STEEL, 0.014, -0.86, -0.3, 0.08).rod(STEEL, 0.019, -0.5, -0.3, 0.08).slab(DARK, [[-0.98, 0.066], [-0.86, 0.055], [-0.86, 0.105], [-0.98, 0.094]], 0.055)
      .box(BLACK, 0.32, 0.345, -0.05, 0.11, 0.045).post(DARK, 0.007, -0.14, 0.05, -0.29, 0.045).post(DARK, 0.007, -0.14, 0.05, -0.29, -0.045).slab(TAN, [[0.2, 0.036], [0.28, 0.036], [0.26, -0.05], [0.22, -0.05]], 0.03).scope(0.165, -0.2, 0.14, 0.027).box(DARK, -0.16, 0.1, 0.112, 0.13, 0.022).trigger(0.042),
  m249: (m) =>
    m.box(DARK, -0.22, 0.13, 0.045, 0.108, 0.05).slab(DARK, [[-0.18, 0.108], [0.08, 0.108], [0.06, 0.128], [-0.16, 0.128]], 0.046).slab(POLYMER, GRIP, 0.032).box(OLIVE, -0.19, -0.05, -0.1, 0.03, 0.09, -0.012).slab(POLYMER, [[-0.42, 0.05], [-0.22, 0.045], [-0.22, 0.09], [-0.42, 0.085]], 0.05).rod(STEEL, 0.012, -0.6, -0.22, 0.1)
      .rod(DARK, 0.016, -0.65, -0.6, 0.1).slab(BRASS, [[-0.17, 0.04], [-0.07, 0.04], [-0.07, 0.1], [-0.17, 0.1]], 0.012, -0.034).slab(POLYMER, [[0.13, 0.1], [0.37, 0.085], [0.37, -0.06], [0.33, -0.06], [0.28, 0.02], [0.13, 0.045]], 0.036).post(DARK, 0.006, -0.12, 0.06, -0.41, 0.04).post(DARK, 0.006, -0.12, 0.06, -0.41, -0.04)
      .box(DARK, -0.56, -0.55, 0.11, 0.145, 0.006).box(DARK, 0.0, 0.015, 0.128, 0.146, 0.02).trigger(0.045),
  mg42: (m) =>
    m.box(STEEL, -0.2, 0.16, 0.045, 0.108, 0.044).slab(BLACK, GRIP, 0.032).rod(STEEL, 0.027, -0.62, -0.2, 0.08, 0, 0.03, 8).rod(DARK, 0.018, -0.7, -0.62, 0.08, 0, 0.012).pin(OLIVE, 0.058, 0.075, -0.14, 0.03, -0.055, 20).pin(DARK, 0.018, 0.08, -0.14, 0.03, -0.055).slab(WOOD, [[0.16, 0.1], [0.26, 0.085], [0.38, 0.1], [0.38, -0.05], [0.25, 0.035], [0.16, 0.045]], 0.036)
      .post(DARK, 0.006, -0.12, 0.05, -0.54, 0.045).post(DARK, 0.006, -0.12, 0.05, -0.54, -0.045).box(DARK, -0.56, -0.55, 0.105, 0.14, 0.006).box(DARK, -0.03, -0.01, 0.108, 0.14, 0.016).trigger(0.045),
  minigun: (m) => {
    m.rod(DARK, 0.055, -0.2, 0.1, 0.04).box(STEEL, 0.1, 0.22, -0.02, 0.09, 0.09).rod(DARK, 0.058, -0.26, -0.24, 0.04).rod(DARK, 0.058, -0.56, -0.54, 0.04).slab(BLACK, [[-0.02, -0.01], [0.02, -0.01], [0.025, -0.08], [-0.015, -0.08]], 0.03).box(DARK, -0.12, 0.05, 0.15, 0.17, 0.024).box(DARK, -0.12, -0.105, 0.08, 0.16, 0.02).box(DARK, 0.035, 0.05, 0.08, 0.16, 0.02);
    for (let i = 0; i < 6; i++) m.rod(STEEL, 0.0115, -0.62, -0.2, 0.04 + 0.038 * Math.sin((i * Math.PI) / 3), 0.038 * Math.cos((i * Math.PI) / 3), 0.0115, 10);
    m.box(OLIVE, -0.12, 0.08, -0.1, 0.02, 0.09, -0.1);
  },
  rpg: (m) =>
    m.rod(OLIVE, 0.022, -0.36, 0.42, 0.12).rod(WOOD, 0.03, -0.12, 0.2, 0.12).rod(OLIVE, 0.022, 0.42, 0.56, 0.12, 0, 0.05).slab(DARKWOOD, [[-0.02, 0.095], [0.02, 0.095], [0.03, -0.06], [-0.005, -0.06]], 0.03).slab(DARKWOOD, [[-0.19, 0.095], [-0.155, 0.095], [-0.145, -0.03], [-0.18, -0.03]], 0.03).rod(DARK, 0.016, -0.46, -0.36, 0.12)
      .rod(OLIVE, 0.042, -0.56, -0.46, 0.12, 0, 0.022).rod(OLIVE, 0.008, -0.74, -0.56, 0.12, 0, 0.042).rod(BRASS, 0.004, -0.76, -0.735, 0.12, 0, 0.008).box(DARK, -0.25, -0.24, 0.14, 0.2, 0.006).box(DARK, 0.02, 0.03, 0.14, 0.2, 0.014).trigger(0.095, -0.03),
  launcher: (m) =>
    m.rod(DARK, 0.066, -0.22, -0.08, 0.062, 0, 0.066, 18).rod(STEEL, 0.026, -0.44, -0.22, 0.095).rod(DARK, 0.031, -0.46, -0.43, 0.095).box(POLYMER, -0.08, 0.09, 0.045, 0.108, 0.036).slab(POLYMER, GRIP, 0.032).slab(BLACK, [[-0.37, 0.07], [-0.33, 0.07], [-0.325, -0.045], [-0.36, -0.045]], 0.03)
      .rod(DARK, 0.013, 0.09, 0.24, 0.085).slab(BLACK, [[0.22, 0.11], [0.34, 0.11], [0.34, -0.03], [0.31, -0.03], [0.22, 0.05]], 0.036).box(DARK, -0.42, -0.41, 0.12, 0.155, 0.006).box(DARK, 0.0, 0.015, 0.108, 0.155, 0.016).trigger(0.045),
  flamer: (m) =>
    m.rod(STEEL, 0.02, -0.4, 0.06, 0.07).rod(DARK, 0.03, -0.56, -0.4, 0.07).rod(BRASS, 0.012, -0.58, -0.36, 0.028).slab(BLACK, GRIP, 0.032).box(DARK, -0.06, 0.12, 0.045, 0.1, 0.04).rod(RED, 0.042, -0.22, -0.09, 0.005).ball(RED, 0.042, -0.22, 0.005).ball(RED, 0.042, -0.09, 0.005).box(DARK, -0.25, -0.24, 0.09, 0.15, 0.006).box(DARK, 0.05, 0.065, 0.1, 0.15, 0.016)
      .slab(BLACK, [[-0.3, 0.055], [-0.265, 0.055], [-0.255, -0.05], [-0.29, -0.05]], 0.03).slab(BLACK, [[0.12, 0.09], [0.34, 0.08], [0.34, -0.04], [0.31, -0.04], [0.12, 0.05]], 0.034).trigger(0.045),
};

export const LOOK_OF: Record<GunId, GunLook> = {
  m1911: { hold: "pistol", left: [-0.02, -0.02, 0.0], muzzle: [0.074, -0.17], sight: 0.096 },
  deagle: { hold: "pistol", left: [-0.02, -0.02, 0.0], muzzle: [0.076, -0.21], sight: 0.107 },
  magnum: { hold: "pistol", left: [-0.02, -0.02, 0.01], muzzle: [0.083, -0.24], sight: 0.108 },
  autopistol: { hold: "pistol", left: [-0.02, -0.02, 0.0], muzzle: [0.074, -0.175], sight: 0.095 },
  mp5: { hold: "rifle", left: [0, 0.03, -0.28], muzzle: [0.075, -0.44], sight: 0.125 },
  thompson: { hold: "rifle", left: [0, -0.005, -0.305], muzzle: [0.075, -0.5], sight: 0.118 },
  ppsh: { hold: "rifle", left: [0, 0.04, -0.28], muzzle: [0.076, -0.45], sight: 0.115 },
  m4: { hold: "rifle", left: [0, 0.04, -0.27], muzzle: [0.078, -0.55], sight: 0.136 },
  ak47: { hold: "rifle", left: [0, 0.035, -0.26], muzzle: [0.075, -0.55], sight: 0.132 },
  m16: { hold: "rifle", left: [0, 0.035, -0.3], muzzle: [0.078, -0.7], sight: 0.152 },
  pump: { hold: "rifle", left: [0, 0.03, -0.31], muzzle: [0.086, -0.62], sight: 0.112 },
  autoshotgun: { hold: "rifle", left: [0, 0.03, -0.31], muzzle: [0.08, -0.56], sight: 0.14 },
  doublebarrel: { hold: "rifle", left: [0, 0.03, -0.2], muzzle: [0.08, -0.46], sight: 0.105 },
  kar98: { hold: "rifle", left: [0, 0.02, -0.3], muzzle: [0.082, -0.7], sight: 0.128 },
  dragunov: { hold: "rifle", left: [0, 0.03, -0.3], muzzle: [0.078, -0.77], sight: 0.142 },
  barrett: { hold: "rifle", left: [0, 0.02, -0.25], muzzle: [0.08, -0.98], sight: 0.165 },
  m249: { hold: "rifle", left: [0, 0.03, -0.32], muzzle: [0.1, -0.65], sight: 0.146 },
  mg42: { hold: "rifle", left: [0, 0.04, -0.3], muzzle: [0.08, -0.7], sight: 0.141 },
  minigun: { hold: "hip", left: [0, 0.16, -0.05], muzzle: [0.04, -0.62], sight: 0.24, back: 0.2 },
  rpg: { hold: "shoulder", left: [0, 0.03, -0.165], muzzle: [0.12, -0.76], sight: 0.195 },
  launcher: { hold: "rifle", left: [0, 0.01, -0.345], muzzle: [0.095, -0.46], sight: 0.155 },
  flamer: { hold: "rifle", left: [0, 0, -0.275], muzzle: [0.07, -0.58], sight: 0.15 },
};

export const gunModel = (gun: GunId): string => `gun_${gun}`;

// Ready to be held. (Once; it takes a few milliseconds for all of them.)
export function makeGuns(): void {
  for (const gun of GUN_IDS) {
    const name = gunModel(gun);
    if (hasModel(name)) continue;
    const m = new Maker();
    MAKE[gun](m);
    addModel(m.done(name));
  }
}
