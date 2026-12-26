// The hub's portals: a glowing whirl in each arch, a sign above it (room
// name, who's playing, your best time), and the check for walking into one.
// Decoration only; the arches themselves are level boxes.
//
// All the whirls are drawn in one call: one card per portal, and a shader
// that spins drifting noise into a vortex of the portal's color.

import * as THREE from "three";
import { lights } from "../graphics/lightPool.ts";
import { noiseTexture } from "../graphics/noiseTexture.ts";
import { particles } from "../graphics/Particles.ts";
import { StaticBatch } from "../graphics/staticBatch.ts";
import { levelMaterial, Pattern } from "../graphics/surface.ts";
import { worldLight } from "../graphics/worldLight.ts";
import { ultra } from "../quality.ts";
import { PORTAL_HEIGHT, PORTAL_STEP, PORTAL_WIDTH, inPortal, portalPoint, type Portal } from "../../../shared/src/levels/types.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { findRoom, HUB_ROOM } from "../../../shared/src/rooms.ts";
import { formatTime } from "../ParkourHud.ts";
import { Sign } from "./Sign.ts";

const LINTEL = [3.9, 1.16]; // width and height of the writing over a portal, meters
const LOW = [2.7, 0.8]; // ...and over one without an arch

type PortalView = { portal: Portal; sign: Sign };

const VORTEX = /* glsl */ `
uniform float time, boost;
uniform sampler2D uNoise;
varying vec2 vP; // meters from the middle
varying vec3 vColor;
varying float vPhase;
vec2 spin(vec2 p, float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }
float fbm(vec2 p) { return texture2D(uNoise, p / 32.0).g; }
void main() {
  vec2 size = vec2(${(PORTAL_WIDTH / 2).toFixed(2)}, ${((PORTAL_HEIGHT + 0.4) / 2).toFixed(2)});
  vec2 p = vP * vec2(1.25, 1.0); // a little taller than wide
  float r = length(p);
  float t = time + vPhase;
  // Turn faster toward the middle, so the noise winds into arms.
  float wind = 3.4 / (r + 0.55);
  float a = fbm(spin(p, wind + t * 0.35) * 1.5);
  float b = fbm(spin(p, wind * 1.3 + t * 0.6) * 3.6 + 7.0);
  float arms = smoothstep(0.42, 0.78, a * 0.7 + b * 0.38);
  float deep = smoothstep(1.7, 0.2, r); // into the tunnel
  vec3 col = vColor * mix(0.5, 0.07, deep);
  col += vColor * arms * mix(0.55, 1.5, smoothstep(0.1, 1.2, r));
  col += mix(vColor, vec3(1.0), 0.75) * pow(arms, 3.0) * 0.8;
  // A bright core, breathing.
  col += mix(vColor, vec3(1.0), 0.8) * exp(-r * r * (7.0 + 1.5 * sin(t * 1.7))) * 1.3;
  // Light licking around the frame.
  vec2 e = size - abs(vP);
  float edge = min(e.x, e.y);
  float lick = 0.16 + 0.3 * fbm(vP * 1.4 + vec2(0.0, -t * 0.7));
  float rim = 1.0 - smoothstep(0.0, lick, edge);
  col += mix(vColor, vec3(1.0), 0.45) * rim * 1.2;
  float alpha = clamp(0.8 + rim * 0.2 + arms * 0.2, 0.0, 1.0);
  gl_FragColor = vec4(col * boost, alpha);
  #include <colorspace_fragment>
}`;

export class Portals {
  private views: PortalView[] = [];
  private bestTimes: Record<string, number>;
  private counts: Record<string, number> = {};
  private time = { value: 0 };
  // Walking into a portal only counts after you've been outside all of them,
  // so arriving next to one (or standing in it while the room loads) can't
  // bounce you straight back out.
  private armed = false;

  // still: what the level's stone goes in. Without it, these portals appear
  // while you play: too late for their light to be part of the level's
  // (worldLight.ts), so they borrow real lights, and bring their own stone.
  constructor(scene: THREE.Object3D, portals: Portal[], bestTimes: Record<string, number>, still?: StaticBatch) {
    this.bestTimes = bestTimes;
    const stone = still ?? new StaticBatch("academy");
    const at: number[] = [];
    const color: number[] = [];
    for (const portal of portals) {
      const c = new THREE.Color(portal.color);
      const [x, y, z] = portalPoint(portal, 0, PORTAL_STEP + PORTAL_HEIGHT / 2, -0.25);
      at.push(x, y, z, portal.yaw);
      color.push(c.r, c.g, c.b);
      const lamp = new THREE.Vector3(...portalPoint(portal, 0, PORTAL_STEP + 2, 1.2));
      if (!still) lights.add({ pos: lamp, color: c, intensity: 9, distance: 9 });
      else worldLight.add({ pos: lamp, color: c, intensity: 9, distance: 10 });
      // The lintel with its name, over the arch's keystone, on two short legs;
      // the numbers on it change.
      const [w, h] = portal.signY ? LOW : LINTEL;
      const spot = { pos: portalPoint(portal, 0, portal.signY ?? PORTAL_STEP + PORTAL_HEIGHT + 0.86 + h / 2, portal.signY ? -0.4 : -0.02), yaw: portal.yaw + Math.PI };
      const sign = new Sign(stone, spot, { title: "", color: portal.color }, w, h, 0.46);
      if (!portal.signY) for (const side of [-1.62, 1.62]) stone.add(new THREE.BoxGeometry(0.42, 0.9, 0.36), new THREE.Matrix4().makeRotationY(spot.yaw).setPosition(...portalPoint(portal, side, PORTAL_STEP + PORTAL_HEIGHT + 0.42, 0.2)), { color: "#b3aa9c", pattern: Pattern.Rock });
      scene.add(sign.mesh);
      const view = { portal, sign };
      this.views.push(view);
      this.drawSign(view);
    }
    if (!still) stone.build(scene, levelMaterial());
    const g = new THREE.InstancedBufferGeometry();
    const card = new THREE.PlaneGeometry(PORTAL_WIDTH, PORTAL_HEIGHT + 0.4);
    g.index = card.index;
    g.setAttribute("position", card.getAttribute("position"));
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4));
    g.setAttribute("aColor", new THREE.InstancedBufferAttribute(new Float32Array(color), 3));
    g.instanceCount = portals.length;
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { time: this.time, boost: { value: ultra() ? 1.5 : 1 }, uNoise: { value: noiseTexture() } },
        vertexShader: /* glsl */ `
          attribute vec4 aAt; // where, and which way it faces
          attribute vec3 aColor;
          varying vec2 vP;
          varying vec3 vColor;
          varying float vPhase;
          void main() {
            vP = position.xy;
            vColor = aColor;
            vPhase = aAt.x * 1.7 + aAt.z;
            vec3 w = aAt.xyz + vec3(cos(aAt.w) * position.x, position.y, -sin(aAt.w) * position.x);
            gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          }`,
        fragmentShader: VORTEX,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        toneMapped: false,
      }),
    );
    mesh.name = "portals";
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  private drawSign(view: PortalView): void {
    const room = findRoom(view.portal.room);
    // "Trial I: The Floating Steps" -> a title and a subtitle.
    const [title, subtitle] = (room?.name ?? view.portal.room).split(": ");
    const count = this.counts[view.portal.room] ?? 0;
    // A trial's way home (see Game.showExitPortal).
    if (view.portal.room === HUB_ROOM) return view.sign.draw({ title: "The Academy", subtitle: "Back to", lines: ["Walk through to return"], color: view.portal.color });
    const lines = [count === 1 ? "1 wizard playing" : `${count} wizards playing`];
    if (room?.mode === "parkour") {
      const best = this.bestTimes[room.id];
      lines[0] = `${count} playing · ${best ? `Your best ${formatTime(best)}` : "Not cleared yet"}`;
    }
    view.sign.draw({ title, subtitle, lines, color: view.portal.color });
  }

  setCounts(counts: Record<string, number>): void {
    this.counts = counts;
    for (const view of this.views) this.drawSign(view);
  }

  // The room whose portal the player just walked into, or null.
  enteredPortal(p: Vec3): string | null {
    const inside = this.views.find((view) => inPortal(p, view.portal));
    if (!inside) {
      this.armed = true;
      return null;
    }
    if (!this.armed) return null;
    this.armed = false;
    return inside.portal.room;
  }

  // Swirl, and sparks drifting up out of the openings.
  private lastSpark = 0;
  update(time: number): void {
    this.time.value = time;
    if (time - this.lastSpark < 1 / 20) return;
    this.lastSpark = time;
    for (const { portal } of this.views) {
      const p = portalPoint(portal, (Math.random() - 0.5) * PORTAL_WIDTH * 0.8, PORTAL_STEP + Math.random() * PORTAL_HEIGHT * 0.6, 0.1);
      particles.emit({ at: p, count: 1, color: portal.color, color2: "#ffffff", speed: 0.3, up: 0.9, life: 1.4, size: 0.1 });
    }
  }
}
