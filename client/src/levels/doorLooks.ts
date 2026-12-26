// What the moving parts of the castle look like: its secret doors (Doors.ts),
// the Grand Staircase's flights (MovingStairs.ts), the stone serpent over one
// of the doors (Serpent.ts), the willow's branches (Willow.ts) and the Sorting
// Hat (SortingHat.ts). They're made
// of the same stone and wood as the rest of the level, as separate meshes that
// can move.

import * as THREE from "three";
import type { Door, MovingStair } from "../../../shared/src/levels/types.ts";
import { GlowBatch } from "../graphics/glowBatch.ts";
import { hasModel, model } from "../graphics/models.ts";
import { StaticBatch } from "../graphics/staticBatch.ts";
import { levelMaterial, Pattern } from "../graphics/surface.ts";
import { fruit } from "./oils.ts";
import { painting } from "./paintings.ts";
import { PALETTE } from "./palette.ts";
import { frameShape } from "./Props.ts";
import { neck, type SerpentParts } from "./Serpent.ts";
import type { HatParts } from "./SortingHat.ts";
import { branches } from "./Willow.ts";

export class MovingParts {
  private parent: THREE.Object3D;
  private levelId: string;
  private material: THREE.Material | null = null;

  constructor(parent: THREE.Object3D, levelId: string) {
    this.parent = parent;
    this.levelId = levelId;
  }

  private build(into: THREE.Object3D, still: StaticBatch, glow?: GlowBatch): void {
    still.build(into, (this.material ??= levelMaterial()));
    glow?.build(into);
    for (const m of into.children) m.castShadow = false; // (they're indoors, or flat against a wall)
  }

  private model(into: THREE.Object3D, name: string, at: THREE.Matrix4, color?: string): void {
    const still = new StaticBatch(this.levelId);
    const glow = new GlowBatch();
    if (!hasModel(name)) return console.warn(`no model called ${name}`);
    const colors = color ? { ...PALETTE, accent: color, glow: color } : PALETTE;
    still.model(model(name), at, colors);
    glow.model(model(name), at, colors);
    this.build(into, still, glow);
  }

  // Anything else that moves, by itself (stoneLooks.ts).
  piece = (name: string, color?: string): THREE.Object3D => {
    const group = new THREE.Group();
    this.model(group, name, new THREE.Matrix4(), color);
    return group;
  };

  // A boat on the lake (Mere.ts).
  boat = (): THREE.Object3D => {
    const group = new THREE.Group();
    this.model(group, "rowboat", new THREE.Matrix4());
    return group;
  };

  // A flight of the Grand Staircase. (They're all alike.)
  flight = (_s: MovingStair): THREE.Object3D => {
    const group = new THREE.Group();
    this.model(group, "stairFlight", new THREE.Matrix4());
    this.parent.add(group);
    return group;
  };

  // A model that bends (on bones of its own), as one mesh.
  private bending(name: string): [THREE.BufferGeometry, THREE.Material] {
    const one = new StaticBatch(this.levelId);
    one.model(model(name), new THREE.Matrix4(), PALETTE);
    const group = new THREE.Group();
    const material = (this.material ??= levelMaterial());
    one.build(group, material);
    const [near, far] = group.children as THREE.Mesh[];
    far?.geometry.dispose();
    return [near.geometry, material];
  }

  // The stone serpent: its neck, its head, its lower jaw.
  serpent = (): SerpentParts | null => {
    if (!hasModel("serpentNeck")) return null;
    const [head, jaw] = [new THREE.Group(), new THREE.Group()];
    this.model(head, "serpentHead", new THREE.Matrix4());
    this.model(jaw, "serpentJaw", new THREE.Matrix4());
    return { neck: neck(...this.bending("serpentNeck")), head, jaw };
  };

  // The Sorting Hat: all above its mouth, and its brim.
  hat = (): HatParts | null => {
    if (!hasModel("sortingHatTop")) return null;
    const [top, brim] = [new THREE.Group(), new THREE.Group()];
    this.model(top, "sortingHatTop", new THREE.Matrix4());
    this.model(brim, "sortingHatBrim", new THREE.Matrix4());
    return { top, brim };
  };

  // The Thumping Willow's branches.
  whips = (count: number): THREE.SkinnedMesh | null => {
    if (!hasModel("willowWhip")) return null;
    const mesh = branches(...this.bending("willowWhip"), count, Pattern.Foliage);
    this.parent.add(mesh);
    return mesh;
  };

  // Makes a door, and returns the part of it that moves (see pose in Doors.ts).
  door = (d: Door): THREE.Object3D => {
    const [w, h, thick] = d.size;
    const place = new THREE.Group();
    const moving = new THREE.Group();
    this.parent.add(place);
    if ("wall" in d.look) {
      // Built where it stands, so its stones line up with the wall around it.
      const block = new StaticBatch(this.levelId);
      const box = { pos: [d.pos[0], d.pos[1] + h / 2, d.pos[2]] as [number, number, number], size: (Math.abs(Math.sin(d.yaw)) > 0.7 ? [thick, h, w] : [w, h, thick]) as [number, number, number], color: d.look.wall };
      block.boxes([box], [box]);
      this.build(moving, block);
      place.add(moving);
      return moving;
    }
    place.position.set(...d.pos);
    if ("parts" in d.look) {
      for (const part of d.look.parts) {
        const piece = new THREE.Group();
        this.model(piece, part.model, new THREE.Matrix4());
        piece.position.set(...part.at);
        piece.rotation.y = part.yaw;
        moving.add(piece);
      }
      place.add(moving);
      return moving;
    }
    place.rotation.y = d.yaw;
    // (One that swings turns round its edge.)
    const side = "hinge" in d.move ? (d.move.hinge === "left" ? -w / 2 : w / 2) : 0;
    moving.position.x = side;
    place.add(moving);
    const at = new THREE.Matrix4().makeTranslation(-side, 0, 0);
    if ("model" in d.look) {
      at.scale(new THREE.Vector3(...(d.look.stretch ?? [1, 1, 1])));
      this.model(moving, d.look.model, at, d.look.color);
    } else {
      const [subject, caption = ""] = d.look.painting.split("|");
      const still = new StaticBatch(this.levelId);
      const front = thick / 2;
      still.add(frameShape(w - 0.3, h - 0.3, 1.5), new THREE.Matrix4().makeTranslation(-side, h / 2, front), { color: "#c39a3e", pattern: 9 });
      still.add(new THREE.BoxGeometry(w - 0.1, h - 0.1, thick), new THREE.Matrix4().makeTranslation(-side, h / 2, 0), { color: "#4e3322" });
      this.build(moving, still);
      const map = new THREE.CanvasTexture(subject === "fruit" ? fruit(400, Math.round((400 * h) / w)) : painting(subject, caption, d.look.color, w / h));
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const picture = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.3, h - 0.3), new THREE.MeshLambertMaterial({ map }));
      picture.position.set(-side, h / 2, front + 0.004);
      moving.add(picture);
    }
    return moving;
  };
}
