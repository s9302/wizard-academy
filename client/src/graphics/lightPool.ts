// The few real (moving, flashing) lights: spells in flight, blasts, flames
// flickering near you.
//
// Game-dev note: every real light costs every pixel, so there's a fixed
// handful of them, lent to whichever sources matter most from where you're
// standing. A fixed number also means three.js never has to rebuild its
// shaders because a light came or went. Lamps that just stand there aren't
// here: they're worked out ahead of time (worldLight.ts).

import * as THREE from "three";
import { quality } from "../quality.ts";

export type Glow = {
  pos: THREE.Vector3; // follows whatever you point it at
  color: THREE.Color;
  intensity: number;
  distance: number;
  flicker: number; // 0: steady; 1: like a torch
  flash: boolean; // fades to nothing by `until`
  born: number;
  until: number; // performance.now()
};

const SIZE = { low: 1, high: 3, ultra: 6 };

export class LightPool {
  private slots: { light: THREE.PointLight; glow: Glow | null; level: number }[] = [];
  private glows = new Set<Glow>();
  private frustum = new THREE.Frustum();
  private view = new THREE.Matrix4();
  private sphere = new THREE.Sphere();

  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (let i = 0; i < SIZE[quality()]; i++) {
      const light = new THREE.PointLight("#ffffff", 0, 10, 1.8);
      scene.add(light);
      this.slots.push({ light, glow: null, level: 0 });
    }
  }

  add(g: Omit<Partial<Glow>, "color"> & { pos: THREE.Vector3; color: THREE.ColorRepresentation; ms?: number }): Glow {
    const now = performance.now();
    const glow: Glow = {
      pos: g.pos,
      color: new THREE.Color(g.color),
      intensity: g.intensity ?? 10,
      distance: g.distance ?? 9,
      flicker: g.flicker ?? 0,
      flash: g.flash ?? false,
      born: now,
      until: g.ms ? now + g.ms : Infinity,
    };
    this.glows.add(glow);
    return glow;
  }

  remove(glow: Glow | null | undefined): void {
    if (glow) this.glows.delete(glow);
  }

  update(camera: THREE.Camera, dt: number): void {
    const now = performance.now();
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // What matters most right now: bright, near, and in view.
    const best: { glow: Glow; score: number }[] = [];
    for (const g of this.glows) {
      if (now >= g.until) {
        this.glows.delete(g);
        continue;
      }
      this.sphere.set(g.pos, g.distance);
      if (!this.frustum.intersectsSphere(this.sphere)) continue;
      const d = camera.position.distanceTo(g.pos) / g.distance;
      const lit = this.slots.some((s) => s.glow === g) ? 1.3 : 1; // don't swap back and forth
      best.push({ glow: g, score: (this.strength(g, now) * lit) / (1 + d * d) });
    }
    best.sort((a, b) => b.score - a.score);
    const chosen = new Set(best.slice(0, this.slots.length).map((b) => b.glow));
    for (const s of this.slots) {
      if (s.glow && chosen.has(s.glow)) chosen.delete(s.glow);
      else {
        // On its way out: fade quickly, then free the light.
        s.level = Math.max(0, s.level - dt * 8);
        if (s.level === 0 || !s.glow || !this.glows.has(s.glow)) s.glow = null;
      }
    }
    const waiting = [...chosen];
    for (const s of this.slots) {
      if (!s.glow && waiting.length) {
        s.glow = waiting.shift()!;
        s.level = s.glow.flash ? 1 : 0;
      }
      const g = s.glow;
      if (!g) {
        s.light.intensity = 0;
        continue;
      }
      if (this.glows.has(g)) s.level = Math.min(1, s.level + dt * 8);
      s.light.position.copy(g.pos);
      s.light.color.copy(g.color);
      s.light.distance = g.distance;
      s.light.intensity = this.strength(g, now) * s.level;
    }
  }

  private strength(g: Glow, now: number): number {
    let k = g.intensity;
    if (g.flash) k *= Math.max(0, 1 - (now - g.born) / (g.until - g.born)) ** 2;
    if (g.flicker) {
      const t = now / 1000 + g.born;
      k *= 1 + g.flicker * (Math.sin(t * 13) * 0.12 + Math.sin(t * 7.3 + 1.7) * 0.16 + Math.sin(t * 23.1) * 0.06);
    }
    return k;
  }

  // Forget every light (the level's gone).
  clear(): void {
    this.glows.clear();
  }

  dispose(): void {
    for (const s of this.slots) this.scene.remove(s.light);
    this.clear();
  }
}

// One pool per game (set by Game.ts), so any module can add a light.
let shared: LightPool | null = null;
export const lights = {
  set(p: LightPool | null): void {
    shared = p;
  },
  add: (g: Parameters<LightPool["add"]>[0]): Glow | null => shared?.add(g) ?? null,
  remove: (g: Glow | null | undefined): void => shared?.remove(g),
  // A burst of light that fades away.
  flash(at: THREE.Vector3 | readonly [number, number, number], color: THREE.ColorRepresentation, intensity: number, distance: number, ms: number): void {
    const pos = at instanceof THREE.Vector3 ? at.clone() : new THREE.Vector3(...at);
    shared?.add({ pos, color, intensity, distance, ms, flash: true });
  },
};
