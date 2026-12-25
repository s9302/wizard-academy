// A floating sign: a canvas texture on a sprite (always faces the camera), with
// a title, an optional colored subtitle, and a few lines of text. Used for the
// hub's portal signs and area labels. Text is drawn with fillText, so names
// and other text can never inject HTML.

import * as THREE from "three";
import { ultra } from "../quality.ts";

const W = 512;
const H = 208;
const AHEAD = 1.6; // meters

// A sign counts as a little nearer to you than it is, so that an arch or a
// ceiling right beside it doesn't cut through it.
function signMaterial(map: THREE.Texture): THREE.SpriteMaterial {
  // (On Ultra, pure white would glow so much you couldn't read it.)
  const m = new THREE.SpriteMaterial({ map, color: ultra() ? "#e2e2e2" : "#ffffff", depthWrite: false, toneMapped: false });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "gl_Position = projectionMatrix * mvPosition;",
      `gl_Position = projectionMatrix * mvPosition;
      vec4 nearer = projectionMatrix * vec4(0.0, 0.0, min(mvPosition.z + ${AHEAD.toFixed(1)}, -0.15), 1.0);
      gl_Position.z = nearer.z / nearer.w * gl_Position.w;`,
    );
  };
  return m;
}

export type SignText = { title: string; subtitle?: string; lines?: string[]; color: string };

export class Sign {
  readonly sprite: THREE.Sprite;
  private ctx: CanvasRenderingContext2D;
  private texture: THREE.CanvasTexture;

  constructor(text: SignText, width = 5.4) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    this.ctx = canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(signMaterial(this.texture));
    this.sprite.scale.set(width, (width * H) / W, 1);
    this.draw(text);
  }

  draw({ title, subtitle = "", lines = [], color }: SignText): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(20, 14, 38, 0.78)";
    ctx.beginPath();
    ctx.roundRect(4, 4, W - 8, H - 8, 22);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // Each row: its text, its look, and how tall it is.
    const rows = [
      ...this.fit(title, "bold", 50, 1).map((r) => ({ ...r, color: "#ffffff" })),
      ...(subtitle ? this.fit(subtitle, "600", 34, 2) : []).map((r) => ({ ...r, color })),
      ...lines.flatMap((l) => this.fit(l, "", 32, 1)).map((r) => ({ ...r, color: "#e8e0f5" })),
    ];
    let y = (H - rows.reduce((sum, r) => sum + r.size * 1.16, 0)) / 2;
    for (const r of rows) {
      ctx.fillStyle = r.color;
      ctx.font = r.font;
      ctx.fillText(r.text, W / 2, y + r.size * 0.6);
      y += r.size * 1.16;
    }
    this.texture.needsUpdate = true;
  }

  // Text that keeps inside the sign: on more lines if it may, then smaller.
  private fit(text: string, weight: string, size: number, lines: number): { text: string; font: string; size: number }[] {
    const ctx = this.ctx;
    const font = (px: number) => `${weight} ${px}px system-ui, sans-serif`.trim();
    const width = (t: string) => ctx.measureText(t).width;
    const room = W - 44;
    ctx.font = font(size);
    let parts = [text];
    if (lines > 1 && width(text) > room) {
      // Split between two words, where both halves are about as long.
      const words = text.split(" ");
      const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
      halves.sort((a, b) => Math.max(...a.map(width)) - Math.max(...b.map(width)));
      parts = halves[0] ?? parts;
    }
    const fits = Math.min(1, room / Math.max(...parts.map(width)));
    const px = Math.floor(size * fits * (parts.length > 1 ? Math.min(1, 0.9 / fits) : 1));
    return parts.map((t) => ({ text: t, font: font(px), size: px }));
  }
}
