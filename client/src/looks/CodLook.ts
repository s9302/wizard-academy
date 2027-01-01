// Everything about the old and the modern look that isn't the walls
// themselves (those: graphics/realLook.ts): the sky and the sun, how the
// picture is finished, plants, what lies about, holes and puffs. Game.ts owns
// one and tells it about maps and frames; dev/level.ts does too.

import * as THREE from "three";
import type { SolidMap } from "../../../shared/src/levels/solidMap.ts";
import { PostFX } from "../graphics/PostFX.ts";
import { ultra } from "../quality.ts";
import type { Sky } from "../Sky.ts";
import { Dressing } from "./dressing.ts";
import { impactsOn, updateImpacts } from "./impacts.ts";
import { lookShown, type MapLook, onLook } from "./mapLook.ts";
import { ModernFX } from "./ModernFX.ts";
import { OldSprites } from "./oldSprites.ts";
import { PlantCards } from "./plantCards.ts";
import { OLD_HEIGHT, OLD_WIDTH, oldFrame, RetroFX } from "./RetroFX.ts";

export type Stage = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  changed: () => void; // another look shows: fit the window, mirror the sky
};

export class CodLook {
  fx: PostFX | ModernFX | RetroFX | null = null; // null: the picture goes straight to the screen
  aim = 0; // down a gun's sights: 0..1
  private s: Stage;
  private look: MapLook = "storybook";
  private map: SolidMap | null = null;
  private id = "";
  private sky: Sky | null = null;
  private root: THREE.Object3D | null = null;
  private dressing: Dressing | null = null;
  private plants: PlantCards | null = null;
  private sprites: OldSprites | null = null;
  private turn = 0;
  private stop: () => void;

  constructor(s: Stage) {
    this.s = s;
    this.finish();
    this.stop = onLook((look) => this.show(look));
  }

  // Another map (null: not one of the Call of Duty ones).
  setLevel(map: SolidMap | null, id: string, sky: Sky, root: THREE.Object3D): void {
    this.clear();
    [this.map, this.id, this.sky, this.root] = [map, id, sky, root];
    sky.look = map ? this.look : "storybook";
    this.fill();
  }

  private finish(): void {
    const { renderer, scene, camera, sun, hemi } = this.s;
    this.fx?.dispose();
    this.fx = this.look === "modern" ? new ModernFX(renderer, scene, camera, sun, hemi) : this.look === "old" ? new RetroFX(renderer, scene, camera) : ultra() ? new PostFX(renderer, scene, camera) : null;
  }

  private show(look: MapLook): void {
    if (look === this.look) return;
    this.look = look;
    this.clear();
    this.finish();
    if (this.sky) this.sky.look = look;
    // (Then, light was painted onto the map once and for all: nothing casts a shadow.)
    this.s.sun.castShadow = look !== "old";
    this.fill();
    this.s.changed();
  }

  private clear(): void {
    this.turn++;
    for (const it of [this.dressing, this.plants, this.sprites]) it?.dispose();
    this.dressing = this.plants = this.sprites = null;
    impactsOn(null, this.s.scene);
  }

  // What belongs to this look on this map, when its pictures are here.
  async fill(): Promise<void> {
    const { map, id, root, look } = this;
    this.root?.traverse((o) => {
      if (!o.name.startsWith("outskirts")) return;
      o.visible = look !== "old"; // (the fog hides it: it's not drawn at all)
      const dull = ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms?.uDull;
      if (dull) dull.value = look === "modern" && map ? 1 : 0;
    });
    if (!map || !root || (look !== "old" && look !== "modern")) return;
    this.clear();
    const mine = this.turn;
    impactsOn(map, this.s.scene);
    if (look === "old") this.sprites = new OldSprites(this.s.scene);
    const add = async (job: Promise<Dressing | PlantCards>, keep: (it: never) => void): Promise<void> => {
      try {
        const it = await job;
        if (mine !== this.turn) return it.dispose();
        keep(it as never);
        root.add(it.root);
      } catch (e) {
        console.warn(e); // (it does without)
      }
    };
    await Promise.all([
      add(PlantCards.make(map, id, look === "old"), (it: PlantCards) => (this.plants = it)),
      look === "modern" ? add(Dressing.make(map, id), (it: Dressing) => (this.dressing = it)) : null,
    ]);
  }

  // Fits the picture into the window.
  resize(w: number, h: number, ratio: number): void {
    const { renderer, camera } = this.s;
    const style = renderer.domElement.style;
    if (this.look === "old") {
      renderer.setPixelRatio(1);
      renderer.setSize(OLD_WIDTH, OLD_HEIGHT, false);
      const f = oldFrame(w, h);
      Object.assign(style, { position: "absolute", left: `${f.left}px`, top: `${f.top}px`, width: `${f.width}px`, height: `${f.height}px` });
      camera.aspect = OLD_WIDTH / OLD_HEIGHT;
    } else {
      Object.assign(style, { position: "", left: "", top: "" });
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h);
      camera.aspect = w / h;
      this.fx?.setPixelRatio(ratio);
      this.fx?.setSize(w, h);
    }
    document.body.classList.toggle("old-look", this.look === "old");
    camera.updateProjectionMatrix();
  }

  compile(): Promise<unknown> {
    return this.fx ? this.fx.compile() : this.s.renderer.compileAsync(this.s.scene, this.s.camera);
  }

  // Somewhere else all at once.
  cut(): void {
    if (this.fx instanceof ModernFX) this.fx.cut();
  }

  // feet: where everyone stands, for the old look's round shadows.
  update(dt: number, feet: () => [number, number, number, number, number][]): void {
    const eye = this.s.camera.position;
    this.dressing?.update(eye);
    this.plants?.update(eye);
    this.sprites?.update(dt, this.sky?.daylight.value ?? 1, feet());
    updateImpacts(dt);
  }

  render(dt: number, steady = false): void {
    if (this.fx instanceof ModernFX) {
      this.fx.aim = this.aim;
      this.fx.render(dt, steady);
    } else if (this.fx) this.fx.render(dt);
    else this.s.renderer.render(this.s.scene, this.s.camera);
  }

  get shown(): MapLook {
    return lookShown();
  }

  dispose(): void {
    this.stop();
    this.clear();
    this.fx?.dispose();
    this.fx = null;
    Object.assign(this.s.renderer.domElement.style, { position: "", left: "", top: "" });
    document.body.classList.remove("old-look");
  }
}
