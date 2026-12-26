// Names carved in stone: a tablet on a wall over a door, a stone standing by
// a path, or the lintel over a portal. The stone itself is part of the level
// (parts.still), so it's lit and patterned like the walls. The letters are a
// thin see-through picture laid on it: a groove, dark on the side the light
// comes over and bright on the other. Text is drawn with fillText, so names
// and other text can never inject HTML.

import * as THREE from "three";
import { TABLET_THICK, type SignSpot } from "../../../shared/src/levels/signSpots.ts";
import type { StaticBatch } from "../graphics/staticBatch.ts";
import { Pattern } from "../graphics/surface.ts";

const STONE = "#b3aa9c";
const FONT = "Cinzel";
const PIXELS = 190; // per meter of stone...
const WIDEST = 768; // ...up to this many

export type SignText = { title: string; subtitle?: string; lines?: string[]; color: string };
type Row = { text: string; font: string; size: number; color: string; gap: number };

// The carver's alphabet. Signs drawn before it's here are drawn again.
let ready = false;
const waiting = new Set<Sign>();
let loading: Promise<void> | null = null;
export function loadLettering(): Promise<void> {
  return (loading ??= new FontFace(FONT, "url(/fonts/cinzel.woff2)", { weight: "600 800" })
    .load()
    .then((f) => void document.fonts.add(f))
    .catch(() => {}) // (the next best serif will do)
    .then(() => {
      ready = true;
      for (const s of waiting) s.redraw();
      waiting.clear();
    }));
}

// A slab w x h with nicked corners, its back at z = 0.
function slab(w: number, h: number, thick: number): THREE.BufferGeometry {
  const bevel = 0.03;
  const [x, y] = [w / 2 - bevel, h / 2 - bevel];
  const r = Math.min(0.11, h * 0.16);
  const s = new THREE.Shape();
  s.moveTo(-x + r, -y).lineTo(x - r, -y).absarc(x, -y, r, Math.PI, Math.PI / 2, true);
  s.lineTo(x, y - r).absarc(x, y, r, -Math.PI / 2, -Math.PI, true);
  s.lineTo(-x + r, y).absarc(-x, y, r, 0, -Math.PI / 2, true);
  s.lineTo(-x, -y + r).absarc(-x, -y, r, Math.PI / 2, 0, true);
  return new THREE.ExtrudeGeometry(s, { depth: thick - bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 5 });
}

export class Sign {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  private canvas = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  private text: SignText;
  private size: [number, number];
  private stale = true;

  // width, height: of the part with writing on it, in meters.
  constructor(still: StaticBatch, spot: SignSpot, text: SignText, width: number, height: number, thick = TABLET_THICK) {
    this.text = text;
    this.size = [width, height];
    const at = new THREE.Matrix4().makeRotationY(spot.yaw).setPosition(...spot.pos);
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number) => still.add(g, at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)), { color: STONE, pattern: Pattern.Rock, flat: true });
    let y = 0;
    let out = thick;
    if (spot.standing) {
      // Held between two short piers with pointed caps, clear of the grass.
      y = 0.42 + height / 2;
      out = 0.08;
      put(slab(width + 0.1, height + 0.14, 0.16), 0, y, -0.08);
      const tall = y + height / 2 + 0.16;
      for (const side of [-1, 1]) {
        const x = side * (width / 2 + 0.17);
        put(new THREE.BoxGeometry(0.3, tall + 0.3, 0.32), x, tall / 2 - 0.15, 0);
        put(new THREE.BoxGeometry(0.4, 0.3 + 0.2, 0.42), x, -0.05, 0);
        put(new THREE.BoxGeometry(0.4, 0.08, 0.42), x, tall + 0.04, 0);
        put(new THREE.ConeGeometry(0.25, 0.2, 4, 1).rotateY(Math.PI / 4), x, tall + 0.18, 0);
      }
    } else put(slab(width + 0.2, height + 0.16, thick), 0, 0, 0);
    this.canvas.width = this.canvas.height = 1; // (drawn when someone first sees it)
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshLambertMaterial({ map: this.texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    );
    this.mesh.applyMatrix4(at.multiply(new THREE.Matrix4().makeTranslation(0, y, out + 0.004)));
    this.mesh.receiveShadow = true;
    this.mesh.onBeforeRender = () => {
      if (this.stale) this.carve();
    };
    if (!ready) {
      waiting.add(this);
      void loadLettering();
    }
  }

  draw(text: SignText): void {
    if (JSON.stringify(text) === JSON.stringify(this.text)) return;
    this.text = text;
    this.redraw();
  }

  redraw(): void {
    this.stale = true;
  }

  private carve(): void {
    this.stale = false;
    const [w, h] = this.size;
    const W = Math.min(WIDEST, Math.round(w * PIXELS));
    const H = Math.round((W * h) / w);
    if (this.canvas.width !== W) {
      this.texture.dispose(); // (a texture can't change size)
      this.canvas.width = W;
      this.canvas.height = H;
    }
    const g = this.canvas.getContext("2d")!;
    g.clearRect(0, 0, W, H);
    const rows = this.rows(g, W, H);
    const k = W / 512;

    // Everything that's cut: a line round the edge, and the words.
    const cut = (to: CanvasRenderingContext2D, dx: number, dy: number, paint: (r: Row | null) => string) => {
      const m = 9 * k;
      const r = 15 * k;
      to.save();
      to.translate(dx, dy);
      to.strokeStyle = paint(null);
      to.lineWidth = 2.6 * k;
      to.beginPath();
      to.arc(m, m, r, Math.PI / 2, 0, true);
      to.arc(W - m, m, r, Math.PI, Math.PI / 2, true);
      to.arc(W - m, H - m, r, -Math.PI / 2, Math.PI, true);
      to.arc(m, H - m, r, 0, -Math.PI / 2, true);
      to.closePath();
      to.stroke();
      to.textAlign = "center";
      to.textBaseline = "alphabetic";
      let y = (H - rows.reduce((sum, row, i) => sum + row.size + (i ? row.gap : 0), 0)) / 2;
      rows.forEach((row, i) => {
        y += row.size + (i ? row.gap : 0);
        to.font = row.font;
        to.fillStyle = paint(row);
        to.fillText(row.text, W / 2, y);
      });
      to.restore();
    };
    const layer = (): CanvasRenderingContext2D => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      return c.getContext("2d")!;
    };
    const deep = 2.2 * k;
    // The far edge of each groove catches the light.
    cut(g, deep * 0.8, deep * 0.8, () => "rgba(255, 246, 228, 0.75)");
    // The groove, with what's left of the paint in it...
    const groove = layer();
    cut(groove, 0, 0, (r) => r?.color ?? "#4a4038");
    // ...and the near side of it in shadow.
    const shadow = layer();
    cut(shadow, 0, 0, () => "#0d0906");
    shadow.globalCompositeOperation = "destination-out";
    cut(shadow, deep, deep, () => "#000");
    groove.globalCompositeOperation = "source-atop";
    groove.globalAlpha = 0.8;
    groove.drawImage(shadow.canvas, 0, 0);
    g.drawImage(groove.canvas, 0, 0);
    this.texture.needsUpdate = true;
  }

  // What to write, and how big: as big as there's room for.
  private rows(g: CanvasRenderingContext2D, W: number, H: number): Row[] {
    const { title, subtitle, lines = [], color } = this.text;
    const paint = new THREE.Color(color).lerp(new THREE.Color("#120b07"), 0.8);
    const tint = `#${paint.getHexString()}`;
    const tall = H / W > 0.5; // (a standing stone has room for a second line)
    const font = (weight: number, px: number) => `${weight} ${px}px ${FONT}, Georgia, "Times New Roman", serif`;
    const room = W * 0.87;
    // (Capitals are 0.7 as tall as the font's size: a row's `size` is that.)
    const fit = (text: string, weight: number, big: number, most: number, small: number, ink: string): Row[] => {
      const width = (t: string) => g.measureText(t).width;
      g.font = font(weight, 100);
      let parts = [text];
      if (most > 1 && (width(text) * big) / 100 > room) {
        // Split between two words, where both halves are about as long.
        const words = text.split(" ");
        const halves = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
        halves.sort((a, b) => Math.max(...a.map(width)) - Math.max(...b.map(width)));
        const two = halves[0];
        if (two && room / Math.max(...two.map(width)) > (room / width(text)) * 1.15) parts = two;
      }
      const px = Math.min(parts.length > 1 ? big * small : big, (room / Math.max(...parts.map(width))) * 100);
      return parts.map((t, i) => ({ text: t, font: font(weight, px), size: px * 0.7, color: ink, gap: i ? px * 0.32 : 0 }));
    };
    const unit = tall ? H * 0.72 : H;
    const rows = fit(title, 800, unit * (lines.length ? 0.42 : subtitle ? 0.46 : 0.66), tall ? 2 : 1, 0.8, "#231a13");
    const add = (more: Row[], gap: number) => {
      more[0].gap = gap;
      rows.push(...more);
    };
    if (subtitle) add(fit(subtitle, 700, unit * (lines.length ? 0.27 : 0.3), 2, 0.82, tint), unit * 0.11);
    if (lines.length && rows.length > 2) rows.splice(1, 2, ...fit(subtitle!, 700, unit * 0.27, 1, 1, tint).map((r) => ({ ...r, gap: unit * 0.11 })));
    for (const l of lines) add(fit(l, 700, unit * 0.2, 1, 1, "#3a2e25"), unit * 0.1);
    // (Never more than there's room for.)
    const all = rows.reduce((sum, r, i) => sum + r.size + (i ? r.gap : 0), 0);
    const k = Math.min(1, (H * 0.76) / all);
    return k === 1 ? rows : rows.map((r) => ({ ...r, size: r.size * k, gap: r.gap * k, font: r.font.replace(/[\d.]+px/, (px) => `${parseFloat(px) * k}px`) }));
  }
}
