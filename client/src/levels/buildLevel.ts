// Turns level data (shared/src/levels) into shapes to draw and matching
// Rapier colliders. Every piece is a box with a color; what it looks like
// (stone, planks, grass) comes from graphics/surface.ts. Magic barriers
// (gates) are see-through, and left out entirely once the player has the
// unlock that opens them.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { labelWidth, signSpot, tabletHeight } from "../../../shared/src/levels/signSpots.ts";
import type { Box, Level } from "../../../shared/src/levels/types.ts";
import { requirementText, UNLOCKS } from "../../../shared/src/unlocks.ts";
import { Sign } from "./Sign.ts";
import { crystalMaterial, crystalShape } from "../graphics/crystal.ts";
import { magic, place } from "../graphics/magic.ts";
import { Pattern } from "../graphics/surface.ts";
import { worldLight } from "../graphics/worldLight.ts";
import { dress } from "./dress.ts";
import { isFire } from "./Features.ts";
import { addBed } from "./landforms.ts";
import { addMap } from "./mapSolid.ts";
import type { LevelParts } from "./parts.ts";
import { plant } from "./plants.ts";

// Where a box sits and how it's turned.
function boxMatrix(box: Box): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  return new THREE.Matrix4().compose(new THREE.Vector3(...box.pos), q, new THREE.Vector3(1, 1, 1));
}

function addCollider(world: RAPIER.World, box: Box): void {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2)
      .setTranslation(...box.pos)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
  );
}

// A magic barrier: see-through, its own mesh.
function addBarrier(parent: THREE.Object3D, box: Box, look: "barrier" | "edge" = "barrier"): void {
  const mesh = magic(look, { color: box.color, size: 1 }, new THREE.BoxGeometry(...box.size));
  mesh.applyMatrix4(boxMatrix(box));
  parent.add(mesh);
  place(mesh);
}

// The light a glowing block sheds: one lamp for something small, a row of
// them for a long pool or strip.
function shine(box: Box): void {
  const [w, h, d] = box.size;
  const sides = [w, h, d].sort((a, b) => b - a);
  const area = Math.min(9, sides[0] * sides[1]);
  if (area < 0.06) return;
  const m = boxMatrix(box);
  const nx = Math.min(5, Math.ceil(w / 5));
  const nz = Math.min(5, Math.ceil(d / 5));
  for (let i = 0; i < nx; i++) {
    for (let k = 0; k < nz; k++) {
      worldLight.add({
        pos: new THREE.Vector3(((i + 0.5) / nx - 0.5) * w, 0, ((k + 0.5) / nz - 0.5) * d).applyMatrix4(m),
        color: box.color,
        intensity: 1.1 * (box.glow ?? 1) * Math.sqrt(area),
        distance: 3.5 + 2.5 * Math.sqrt(area),
      });
    }
  }
}

const plate = (): THREE.BufferGeometry =>
  new THREE.LatheGeometry([[1.02, 0], [1.02, 0.025], [0.985, 0.06], [0.93, 0.066], [0.9, 0.045], [0, 0.045]].map(([r, y]) => new THREE.Vector2(r, y)), 40);

const MARKER_IDLE = new THREE.Color("#b48cff");
const MARKER_REACHED = new THREE.Color("#7dffb0");

// Floating crystals over each checkpoint. Decoration only (no colliders):
// they light up when the server says you reached that checkpoint.
export class CheckpointMarkers {
  private crystals: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private baseY: number[] = [];

  constructor(scene: THREE.Object3D, level: Level) {
    for (const checkpoint of level.course?.checkpoints ?? []) {
      const crystal = new THREE.Mesh(crystalShape(), crystalMaterial(MARKER_IDLE));
      crystal.position.set(...checkpoint.marker);
      crystal.scale.setScalar(0.72);
      crystal.castShadow = true;
      scene.add(crystal);
      this.crystals.push(crystal);
      this.baseY.push(crystal.position.y);
    }
  }

  // Light up the first `reached` crystals.
  setReached(reached: number): void {
    this.crystals.forEach((crystal, i) => crystal.material.uniforms.color.value.copy(i < reached ? MARKER_REACHED : MARKER_IDLE));
  }

  // Slow spin and bob, so they read as magical things rather than geometry.
  update(time: number): void {
    this.crystals.forEach((crystal, i) => {
      crystal.rotation.y = time * 0.8 + i;
      crystal.position.y = this.baseY[i] + Math.sin(time * 2 + i) * 0.12;
    });
  }
}

// unlocked: what this player has opened (barriers they've earned are left out).
export function buildLevel(parent: THREE.Object3D, world: RAPIER.World, level: Level, parts: LevelParts, unlocked = new Set<string>()): CheckpointMarkers {
  addBed(world, level);
  const solid: Box[] = [];
  const here = level.boxes.filter((b) => !(b.gate && unlocked.has(b.gate))); // opened barriers aren't there at all
  const map = here.find((b) => b.solid)?.solid;
  if (map) {
    addMap(world, map);
    parts.still.map(map);
    parts.still.plants = true;
    for (const [kind, x, y, z, scale] of map.head.plants) plant(parts, kind, x, y - 0.05, z, scale, kind === "bush" ? undefined : "#3f7a3c");
    parts.still.plants = false;
    for (const [x, y, z, color, intensity, distance] of map.head.lights) worldLight.add({ pos: [x, y, z], color, intensity, distance });
  }
  for (const box of here) {
    if (box.solid) continue;
    addCollider(world, box);
    if ((map || level.air) && box.clear) addBarrier(parent, { ...box, color: "#8fb4ff" }, "edge"); // (the edge of the map: seen from close by)
    if (box.invisible || box.clear) continue;
    if (box.gate) addBarrier(parent, box);
    else if (box.glow) {
      if (!isFire(box)) parts.glow.add(new THREE.BoxGeometry(...box.size), boxMatrix(box), box.color, box.glow); // (Features.ts makes those)
      shine(box);
    } else if (box.part === "trunk") {
      // An arena's tree: as tall as its blocks (4.95 m at scale 1), which are
      // what you bump into.
      const s = box.size[1] / 2.4;
      plant(parts, "tree", box.pos[0], box.pos[1] - box.size[1] / 2, box.pos[2], 0.8 * s, "#3f8a4a");
    } else if (!box.part) solid.push(box);
  }
  // The academy was built in detail, block by block; everywhere else, plain
  // blocks are dressed up by a set of rules.
  if (map) parts.still.boxes(solid, solid);
  else if (level.id === "academy") parts.still.boxes(solid, here.filter((b) => !b.clear));
  else {
    const { plain, solid: filled } = dress(level, solid, here, parts);
    parts.still.boxes(plain, filled);
  }
  for (const label of level.labels ?? []) {
    const locked = label.unlock && !unlocked.has(label.unlock);
    if (label.onlyLocked && !locked) continue;
    const requires = UNLOCKS.find((u) => u.id === label.unlock)?.requires;
    const spot = signSpot(label, here);
    if (!spot) continue; // (signs-check.ts finds these)
    const subtitle = locked && requires ? requirementText(requires) : label.subtitle;
    const width = labelWidth(label);
    const height = spot.standing ? width * 0.5 : tabletHeight(width, !!subtitle);
    const { mesh } = new Sign(parts.still, spot, { title: label.title, subtitle, color: locked ? "#9a93b0" : label.color }, width, height);
    parent.add(mesh);
    if (spot.standing) addCollider(world, { pos: [spot.pos[0], spot.pos[1] + 0.8, spot.pos[2]], size: [width + 0.7, 1.6, 0.36], rot: [0, spot.yaw, 0], color: "" });
    // (Letters are too small to see from farther off; the stone stays.)
    parts.small.push({ obj: mesh, pos: mesh.position, reach: Math.max(18, width * 14, (label.near ?? 0) * 1.5) });
  }
  for (const l of level.lights ?? []) worldLight.add(l);
  // Stone plates for the runes (trials/Trial.ts lights them up).
  for (const task of level.course?.tasks ?? []) {
    if (task.kind === "runes") for (const p of task.points) parts.still.add(plate(), new THREE.Matrix4().makeTranslation(...p), { color: "#57506a", pattern: Pattern.Rock });
  }
  return new CheckpointMarkers(parent, level);
}
