// Trees and bushes of the old and the modern look, as pictures of real ones.
//
// old: one flat picture each, that always turns to face you.
// modern: several pictures through each other, lit as if it were round, moving
// in the wind, with grass and weeds on the ground between them.

import * as THREE from "three";
import { NOWHERE, type SolidMap } from "../../../shared/src/levels/solidMap.ts";
import { wind } from "../graphics/surface.ts";
import { withWorldLight } from "../graphics/worldLight.ts";
import { quality } from "../quality.ts";
import { dice } from "./chance.ts";
import { touch } from "./ground.ts";

const loaded = new Map<string, Promise<THREE.Texture>>();
function picture(url: string, old: boolean): Promise<THREE.Texture> {
  let t = loaded.get(url);
  if (!t) {
    t = new THREE.TextureLoader().loadAsync(url).then((tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false;
      tex.anisotropy = old ? 1 : 8;
      tex.userData.shared = true; // (screen.ts)
      return tex;
    });
    loaded.set(url, t);
    t.catch(() => loaded.delete(url));
  }
  return t;
}

// Which pictures (4 x 2 in one), and how large the whole tile is for a plant of scale 1 (m).
const LOOKS = { tree: { tiles: [0], size: 7.4 }, pine: { tiles: [1], size: 9.5 }, bush: { tiles: [2, 3], size: 2.3 } } as const;

type Card = { x: number; y: number; z: number; size: number; tile: number; yaw: number; tone: number; stiff: number };

function material(map: THREE.Texture, old: boolean): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map, alphaTest: old ? 0.5 : 0.42, side: THREE.DoubleSide, alphaToCoverage: !old && quality() !== "low" });
  m.onBeforeCompile = (shader) => {
    withWorldLight(shader);
    shader.uniforms.uWind = wind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", /* glsl */ `#include <common>
        attribute vec4 aAt; // where its foot is, and how large it is
        attribute vec4 aHow; // picture, turn, tone, how little it sways
        uniform float uWind;
        varying float vTone;`)
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = (vec2(mod(aHow.x, 4.0), floor(aHow.x / 4.0)) + vec2(uv.x, 1.0 - uv.y)) * vec2(0.25, 0.5);\nvTone = aHow.z;")
      .replace("#include <beginnormal_vertex>", /* glsl */ `
        float turn = aHow.y;
        ${old ? "vec3 to = cameraPosition - aAt.xyz; turn = atan(to.x, to.z);" : ""}
        vec2 cs = vec2(cos(turn), sin(turn));
        vec3 spot = vec3(position.x * cs.x + position.z * cs.y, position.y, position.z * cs.x - position.x * cs.y);
        vec3 objectNormal = normalize(vec3(spot.x, 0.35 + spot.y * 0.5, spot.z) + ${old ? "vec3(0.0, 1.0, 0.0)" : "vec3(0.0, 0.25, 0.0)"});`)
      .replace("#include <begin_vertex>", /* glsl */ `
        vec3 transformed = aAt.xyz + spot * aAt.w;
        ${old ? "" : `float gust = sin(uWind * 1.1 + aAt.x * 0.3 + aAt.z * 0.2) * 0.6 + sin(uWind * 2.7 + aAt.x) * 0.4;
        transformed.xz += gust * position.y * position.y * (1.0 - aHow.w) * 0.09 * aAt.w * vec2(0.8, 0.5);`}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vTone;")
      .replace("#include <map_fragment>", `#include <map_fragment>
diffuseColor.rgb *= vTone${old ? "" : " * vec3(0.9, 0.86, 0.62)"};`)
      // (The back of a leaf is lit, too: light comes through it.)
      .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;\nfloat faceDirection = 1.0;");
  };
  m.customProgramCacheKey = () => `cards1-${old}`;
  return m;
}

export class PlantCards {
  readonly root = new THREE.Group();
  private blocks: { mesh: THREE.Mesh; x: number; z: number; reach: number }[] = [];
  private old: boolean;

  static async make(map: SolidMap, seed: string, old: boolean): Promise<PlantCards> {
    const tex = await picture(old ? "/textures/old/old-plants.webp" : "/textures/modern/plants.webp", old);
    return new PlantCards(map, seed, old, tex);
  }

  private constructor(map: SolidMap, seed: string, old: boolean, tex: THREE.Texture) {
    this.old = old;
    const rnd = dice(seed + "plants");
    const big: Card[] = [];
    const small: Card[] = [];
    for (const [kind, x, y, z, scale] of map.head.plants) {
      const { tiles, size } = LOOKS[kind];
      const tile = tiles[Math.floor(rnd() * tiles.length)];
      const [whole, tone] = [size * scale * (0.9 + rnd() * 0.2), 0.8 + rnd() * 0.35];
      if (kind !== "bush" || old) {
        big.push({ x, y: y - 0.08, z, size: whole, tile, yaw: rnd() * 6.28, tone, stiff: 0.75 });
        continue;
      }
      // (A bush is several of them growing into each other, so there's no seam down the middle.)
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + rnd();
        const far = whole * (0.12 + rnd() * 0.1);
        const [bx, bz] = [x + Math.cos(a) * far, z + Math.sin(a) * far];
        const g = map.floor(bx, bz, y + 0.5) ?? y;
        const own = whole * (0.62 + rnd() * 0.24);
        big.push({ x: bx, y: Math.min(g, y + 0.3) - own * 0.1, z: bz, size: own, tile: tiles[Math.floor(rnd() * tiles.length)], yaw: rnd() * 6.28, tone: tone * (0.85 + rnd() * 0.3), stiff: 0.3 });
      }
    }
    // Grass and weeds where there's soil.
    const { cols, rows, x: x0, z: z0 } = map.head.nav;
    const soil = map.head.palette.map(([, , , photo]) => (/^(grass|earthGreen)/.test(photo ?? "") ? 2 : /^(dust|dirt|mud|earth|stones|cobbleGrass|gravel)/.test(photo ?? "") ? 1 : 0));
    const most = old ? 260 : quality() === "low" ? 900 : 4200;
    const tries = old ? 5000 : 26000;
    for (let i = 0; i < tries && small.length < most; i++) {
      const [c, r] = [Math.floor(rnd() * cols), Math.floor(rnd() * rows)];
      const f = map.navFloor[r * cols + c];
      if (f === NOWHERE) continue;
      const [x, y, z] = [x0 + (c + rnd()) * 0.5, f / 200, z0 + (r + rnd()) * 0.5];
      if (!touch(map, [x, y + 0.3, z], [x, y - 0.4, z])) continue;
      const much = soil[map.touchedColor] ?? 0;
      const patch = 0.5 + 0.5 * Math.sin(x * 0.35 + 1.3) * Math.sin(z * 0.31 + x * 0.1);
      if (!much || rnd() > (much === 2 ? 0.25 + 0.75 * patch : 0.16 * patch * patch)) continue;
      const g = map.floor(x, z, y + 0.3);
      if (g === null) continue;
      const pickOf = rnd();
      const tile = much === 2 ? (pickOf < 0.72 ? 4 : pickOf < 0.84 ? 6 : pickOf < 0.93 ? 5 : 7) : pickOf < 0.55 ? 6 : pickOf < 0.8 ? 4 : 5;
      small.push({ x, y: g - 0.03, z, size: (tile === 5 ? 0.34 : 0.3) * (0.7 + rnd() * 0.8), tile, yaw: rnd() * 6.28, tone: 0.75 + rnd() * 0.45, stiff: 0 });
    }
    const m = material(tex, old);
    this.lay(big, m, old ? 1 : 3, Infinity);
    this.lay(small, m, old ? 1 : 2, old ? 30 : 34);
  }

  // turns: how many pictures through each other.
  private lay(cards: Card[], m: THREE.Material, turns: number, reach: number): void {
    const blocks = new Map<string, Card[]>();
    const wide = reach === Infinity ? 48 : 16;
    for (const c of cards) {
      const key = `${Math.floor(c.x / wide)},${Math.floor(c.z / wide)}`;
      let b = blocks.get(key);
      if (!b) blocks.set(key, (b = []));
      b.push(c);
    }
    const shape = new THREE.PlaneGeometry(1, 1, 1, turns > 1 ? 3 : 1).translate(0, 0.5, 0);
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let t = 0; t < turns; t++) {
      const a = (t / turns) * Math.PI;
      const p = shape.getAttribute("position");
      const first = pos.length / 3;
      for (let i = 0; i < p.count; i++) {
        // (Each leans and sits a little differently, so you don't see a star.)
        const lean = turns > 2 ? (t % 2 ? 0.12 : -0.12) * p.getY(i) : 0;
        pos.push(p.getX(i) * Math.cos(a) + lean * Math.sin(a), p.getY(i), -p.getX(i) * Math.sin(a) + lean * Math.cos(a));
        uv.push(t % 2 ? 1 - shape.getAttribute("uv").getX(i) : shape.getAttribute("uv").getX(i), shape.getAttribute("uv").getY(i));
      }
      for (const i of shape.index!.array) idx.push(first + i);
    }
    for (const list of blocks.values()) {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(pos, 3)); // (worked out in the shader)
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.setAttribute("aAt", new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((c) => [c.x, c.y, c.z, c.size])), 4));
      g.setAttribute("aHow", new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap((c) => [c.tile, c.yaw, c.tone, c.stiff])), 4));
      g.instanceCount = list.length;
      const box = new THREE.Box3();
      const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
      for (const c of list) box.union(new THREE.Box3(a.set(c.x - c.size / 2, c.y, c.z - c.size / 2).clone(), b.set(c.x + c.size / 2, c.y + c.size, c.z + c.size / 2).clone()));
      g.boundingBox = box;
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(g, m);
      mesh.name = "plant cards";
      mesh.receiveShadow = !this.old;
      mesh.matrixAutoUpdate = false;
      this.root.add(mesh);
      const mid = box.getCenter(new THREE.Vector3());
      this.blocks.push({ mesh, x: mid.x, z: mid.z, reach });
    }
    shape.dispose();
  }

  update(eye: THREE.Vector3): void {
    for (const b of this.blocks) b.mesh.visible = Math.hypot(eye.x - b.x, eye.z - b.z) < b.reach;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const { mesh } of this.blocks) mesh.geometry.dispose();
    (this.blocks[0]?.mesh.material as THREE.Material | undefined)?.dispose();
    this.blocks = [];
  }
}
