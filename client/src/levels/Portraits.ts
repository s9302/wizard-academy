// The academy's portraits don't like being ignored: their eyes follow you
// round the room, and now and then they blink.
//
// Game-dev note: every sitter is painted four times on one big sheet (looking
// left, ahead, right, and with their eyes shut), and the vertex shader picks
// one: it knows where the camera is and where each picture hangs. So a
// hundred portraits are one draw call, and the CPU does nothing at all.
// Painting them takes a few milliseconds each, so it's done one per frame
// after the level has loaded.

import * as THREE from "three";
import { withWorldLight } from "../graphics/worldLight.ts";
import { type Gaze, portrait, SITTERS } from "./oils.ts";
import { waterTime } from "./water.ts";

const CELL = [160, 208]; // pixels
const GAP = 4;
const COLUMNS = 12; // three sitters to a row
const GAZES: Gaze[] = ["left", "ahead", "right", "shut"];
const ROWS = Math.ceil((SITTERS.length * GAZES.length) / COLUMNS);
const SHEET = [COLUMNS * (CELL[0] + GAP), ROWS * (CELL[1] + GAP)];

// Painted once per visit, whatever levels come and go.
let sheet: HTMLCanvasElement | null = null;
let painted = 0;
function paintNext(): boolean {
  if (painted >= SITTERS.length) return false;
  if (!sheet) {
    sheet = document.createElement("canvas");
    [sheet.width, sheet.height] = SHEET;
  }
  const g = sheet.getContext("2d")!;
  const [w, h] = CELL;
  const p = portrait(painted, w, h);
  GAZES.forEach((gaze, i) => {
    const cell = painted * GAZES.length + i;
    const [x, y] = [(cell % COLUMNS) * (w + GAP) + GAP / 2, Math.floor(cell / COLUMNS) * (h + GAP) + GAP / 2];
    // (A wider copy first, so blurring with distance doesn't pull in the gap.)
    g.drawImage(p.canvas, x - 2, y - 2, w + 4, h + 4);
    g.drawImage(p.canvas, x, y);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    p.eyes(g, x, y, gaze);
    g.restore();
  });
  painted++;
  return true;
}

export class Portraits {
  private at: { pos: THREE.Vector3; yaw: number; w: number; h: number; who: number; flip: boolean }[] = [];
  private texture: THREE.CanvasTexture | null = null;
  private mesh: THREE.Mesh | null = null;

  add(pos: THREE.Vector3, yaw: number, w: number, h: number, who: number, flip: boolean): void {
    this.at.push({ pos, yaw, w, h, who: who % SITTERS.length, flip });
  }

  build(parent: THREE.Object3D): void {
    if (!this.at.length) return;
    const n = this.at.length * 4;
    const [pos, normal, uv, middle, who] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 2), new Float32Array(n * 3), new Float32Array(n * 3)];
    const index: number[] = [];
    this.at.forEach((p, i) => {
      const [s, c] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], k) => {
        const j = i * 4 + k;
        pos.set([p.pos.x + (u * p.w * c) / 2, p.pos.y + (v * p.h) / 2, p.pos.z - (u * p.w * s) / 2], j * 3);
        normal.set([s, 0, c], j * 3);
        uv.set([(u + 1) / 2, (v + 1) / 2], j * 2);
        middle.set(p.pos.toArray(), j * 3);
        who.set([p.who, p.flip ? -1 : 1, (i * 0.618) % 1], j * 3); // (the last: when they blink)
      });
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("aMiddle", new THREE.BufferAttribute(middle, 3));
    g.setAttribute("aWho", new THREE.BufferAttribute(who, 3));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial());
    this.mesh.receiveShadow = true;
    this.mesh.visible = false; // until they're painted
    parent.add(this.mesh);
  }

  // Each frame.
  update(): void {
    if (!this.mesh || this.texture || paintNext()) return;
    this.texture = new THREE.CanvasTexture(sheet!);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.mesh.material = material(this.texture);
    this.mesh.visible = true;
  }
}

function material(map: THREE.Texture): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    shader.uniforms.time = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float time;\nattribute vec3 aMiddle;\nattribute vec3 aWho; // which sitter, turned round or not, when they blink")
      .replace(
        "#include <uv_vertex>",
        /* glsl */ `
        // Where you are, seen from the picture: off to its right, and out in front.
        vec3 toYou = cameraPosition - aMiddle;
        float side = dot(toYou.xz, vec2(normal.z, -normal.x)) * aWho.y;
        float front = dot(toYou.xz, normal.xz);
        float where = side / max(front, 0.3);
        float gaze = where < -0.45 ? 0.0 : where > 0.45 ? 2.0 : 1.0;
        // They only bother when you're near; otherwise they look about.
        float mood = sin(time * 0.37 + aWho.z * 40.0) + sin(time * 0.23 + aWho.z * 17.0);
        if (dot(toYou, toYou) > 320.0) gaze = mood > 1.1 ? 2.0 : mood < -1.1 ? 0.0 : 1.0;
        float beat = fract(time * 0.21 + aWho.z);
        if (beat < 0.035 || (beat > 0.07 && beat < 0.09 && aWho.z > 0.5)) gaze = 3.0;
        float cell = aWho.x * ${GAZES.length}.0 + gaze;
        vec2 corner = vec2(mod(cell, ${COLUMNS}.0), floor(cell / ${COLUMNS}.0 + 0.001));
        vec2 at = vec2(aWho.y > 0.0 ? uv.x : 1.0 - uv.x, 1.0 - uv.y);
        at = corner * vec2(${CELL[0] + GAP}.0, ${CELL[1] + GAP}.0) + ${GAP / 2}.0 + 0.5 + at * vec2(${CELL[0] - 1}.0, ${CELL[1] - 1}.0);
        vMapUv = vec2(at.x / ${SHEET[0]}.0, 1.0 - at.y / ${SHEET[1]}.0);`,
      );
  };
  m.customProgramCacheKey = () => "portraits";
  return m;
}
