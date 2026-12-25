// Many small pictures (banners, paintings, stained glass) on one big one, so
// they can all be drawn in a single call: every separate texture would need
// a draw call of its own.

import * as THREE from "three";

const WIDTH = 2048;
const GAP = 4; // pixels between pictures, so they don't bleed into each other

type Item = { canvas: HTMLCanvasElement; w: number; h: number; matrix: THREE.Matrix4 };

export class PictureBatch {
  private items: Item[] = [];
  get count(): number {
    return this.items.length;
  }

  // A picture w x h meters; matrix places its middle, facing +z.
  add(canvas: HTMLCanvasElement, w: number, h: number, matrix: THREE.Matrix4): void {
    this.items.push({ canvas, w, h, matrix });
  }

  // Lays the pictures out in rows and returns one shape showing all of them.
  // shape: what a picture is drawn on (default: a flat card). It must have
  // uvs from 0 to 1; more attributes are kept.
  build(shape: (w: number, h: number) => THREE.BufferGeometry = (w, h) => new THREE.PlaneGeometry(w, h)): { geometry: THREE.BufferGeometry; texture: THREE.CanvasTexture } | null {
    if (!this.items.length) return null;
    const spots = new Map<HTMLCanvasElement, [number, number]>();
    let x = GAP;
    let y = GAP;
    let row = 0;
    for (const c of [...new Set(this.items.map((i) => i.canvas))].sort((a, b) => b.height - a.height)) {
      if (x + c.width + GAP > WIDTH) {
        x = GAP;
        y += row + GAP;
        row = 0;
      }
      spots.set(c, [x, y]);
      x += c.width + GAP;
      row = Math.max(row, c.height);
    }
    const height = y + row + GAP;
    const sheet = document.createElement("canvas");
    sheet.width = WIDTH;
    sheet.height = height;
    const g = sheet.getContext("2d")!;
    for (const [c, [cx, cy]] of spots) {
      // Smear its edges into the gap first, so blurring with distance doesn't
      // pull in the background.
      g.drawImage(c, cx - 2, cy - 2, c.width + 4, c.height + 4);
      g.clearRect(cx, cy, c.width, c.height);
      g.drawImage(c, cx, cy);
    }
    const parts = this.items.map(({ canvas, w, h, matrix }) => {
      const [cx, cy] = spots.get(canvas)!;
      const part = shape(w, h);
      const uv = part.getAttribute("uv");
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i) * canvas.width) / WIDTH, 1 - (cy + (1 - uv.getY(i)) * canvas.height) / height);
      return part.applyMatrix4(matrix);
    });
    const geometry = merge(parts);
    for (const p of parts) p.dispose();
    const texture = new THREE.CanvasTexture(sheet);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { geometry, texture };
  }
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const names = Object.keys(parts[0].attributes);
  const count = parts.reduce((n, p) => n + p.getAttribute("position").count, 0);
  for (const name of names) {
    const size = parts[0].getAttribute(name).itemSize;
    const data = new Float32Array(count * size);
    let at = 0;
    for (const p of parts) {
      data.set(p.getAttribute(name).array, at);
      at += p.getAttribute(name).array.length;
    }
    out.setAttribute(name, new THREE.BufferAttribute(data, size));
  }
  const index: number[] = [];
  let base = 0;
  for (const p of parts) {
    for (let i = 0; i < p.index!.count; i++) index.push(p.index!.getX(i) + base);
    base += p.getAttribute("position").count;
  }
  out.setIndex(index);
  return out;
}
