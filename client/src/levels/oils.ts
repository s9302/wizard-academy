// The academy's oil paintings: the portraits of the Grand Staircase, and a few
// pictures with something behind them.
//
// Game-dev note: they're painted by code, on canvases, from the same steps a
// painter takes: block in the big shapes, model them with soft light and
// shade, go over everything with a brush (hundreds of short strokes that pick
// up the color under them), then the sharp details, then the varnish. The
// brush is what makes it look painted rather than drawn.

type G = CanvasRenderingContext2D;
type Rand = () => number;

const TAU = Math.PI * 2;

export function seeded(seed: number): Rand {
  let s = (seed * 7919 + 13) % 2147483647;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

const hex = (c: string): [number, number, number] => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
// A color made lighter (k > 0) or darker (k < 0), and see-through.
export function tone(c: string, k: number, a = 1): string {
  const [r, g, b] = hex(c).map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgba(${r},${g},${b},${a})`;
}
const mix = (a: string, b: string, k: number): string => {
  const [p, q] = [hex(a), hex(b)];
  return `#${p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
};

// A soft-edged patch of light or shade.
function soft(g: G, x: number, y: number, rx: number, ry: number, color: string, k = 0, a = 1, turn = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(rx, ry);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, tone(color, k, a));
  grad.addColorStop(0.45, tone(color, k, a * 0.62));
  grad.addColorStop(1, tone(color, k, 0));
  g.fillStyle = grad;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
}

function shape(g: G, color: string | CanvasGradient, path: (g: G) => void): void {
  g.fillStyle = color;
  g.beginPath();
  path(g);
  g.fill();
}

// Everything painted inside a path stays inside it.
function within(g: G, path: (g: G) => void, paint: () => void): void {
  g.save();
  g.beginPath();
  path(g);
  g.clip();
  paint();
  g.restore();
}

// Goes over a painting with a brush: short strokes in the colors that are
// there already, a little lighter or darker, following `flow`.
export function brush(g: G, rand: Rand, n: number, size: number, flow: (x: number, y: number) => number, area: [number, number, number, number] = [0, 0, g.canvas.width, g.canvas.height], strength = 0.55): void {
  const { width: W, height: H } = g.canvas;
  const px = g.getImageData(0, 0, W, H).data;
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = area[0] + rand() * area[2];
    const y = area[1] + rand() * area[3];
    const at = (Math.min(H - 1, Math.floor(y)) * W + Math.min(W - 1, Math.floor(x))) * 4;
    const k = 1 + (rand() - 0.5) * 0.24;
    const a = flow(x / W, y / H) + (rand() - 0.5) * 0.7;
    const long = size * (1.2 + rand() * 2.2);
    g.strokeStyle = `rgba(${px[at] * k},${px[at + 1] * k},${px[at + 2] * k},${strength})`;
    g.lineWidth = size * (0.5 + rand() * 0.7);
    g.beginPath();
    g.moveTo(x - Math.cos(a) * long * 0.5, y - Math.sin(a) * long * 0.5);
    g.quadraticCurveTo(x + (rand() - 0.5) * size, y + (rand() - 0.5) * size, x + Math.cos(a) * long * 0.5, y + Math.sin(a) * long * 0.5);
    g.stroke();
  }
}

// Old varnish: warm, darker toward the corners, over the weave of the canvas.
export function varnish(g: G, k = 1): void {
  const { width: W, height: H } = g.canvas;
  g.fillStyle = `rgba(150,96,30,${0.09 * k})`;
  g.fillRect(0, 0, W, H);
  const v = g.createRadialGradient(W * 0.48, H * 0.42, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.58);
  v.addColorStop(0, "rgba(20,10,4,0)");
  v.addColorStop(1, `rgba(20,10,4,${0.62 * k})`);
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(255,240,210,0.035)";
  for (let y = 0; y < H; y += 2) g.fillRect(0, y, W, 1);
  g.fillStyle = "rgba(0,0,0,0.045)";
  for (let x = 0; x < W; x += 2) g.fillRect(x, 0, 1, H);
}

// ---- The people ----

type Hair = "none" | "short" | "long" | "bun" | "curls" | "wild" | "braids" | "wig" | "fringe";
type Beard = "none" | "moustache" | "goatee" | "full" | "long" | "thin" | "sideburns";
type Hat = "none" | "pointed" | "beret" | "helm" | "turban" | "tricorn" | "bonnet" | "wreath" | "scarf" | "wimple" | "hennin" | "tall" | "cap" | "straw" | "goggles" | "crown" | "scholar";
type Collar = "robe" | "ruff" | "lace" | "fur" | "armor" | "habit" | "pearls" | "chain" | "high" | "shawl";
type Back = "dark" | "drape" | "window" | "stars" | "library" | "garden" | "storm";
type Who = {
  skin: string;
  dress: string;
  hair?: Hair;
  color?: string; // the hair's
  beard?: Beard;
  hat?: Hat;
  hatColor?: string;
  collar?: Collar;
  back?: Back;
  eyes?: string;
  round?: number; // the face: > 1 rounder, < 1 longer
  old?: number; // 0 young .. 1 ancient
  brow?: number; // < 0 friendly, > 0 stern
  smile?: number; // -1 .. 1
  lips?: string;
  glasses?: boolean;
  patch?: boolean;
  nose?: number; // how big
  turn?: number; // how far the head is turned (-1 .. 1)
  bones?: boolean;
  owl?: boolean;
};

const PALE = "#ecc4a2";
const FAIR = "#dba884";
const OLIVE = "#c08a5e";
const BROWN = "#8f5a38";
const DEEP = "#5e3a26";

export const SITTERS: Who[] = [
  { skin: PALE, dress: "#2f4a8e", hair: "long", color: "#dfe0e6", beard: "long", hat: "pointed", hatColor: "#2a3f86", back: "stars", old: 0.8, glasses: true, smile: 0.5, brow: -0.3, turn: -0.3 },
  { skin: PALE, dress: "#d98a9c", hair: "curls", color: "#6a3a22", hat: "wreath", collar: "pearls", back: "garden", round: 1.22, smile: 0.7, lips: "#b8404a", turn: 0.2 },
  { skin: FAIR, dress: "#8d95a6", hair: "none", beard: "moustache", color: "#7a4a24", hat: "helm", collar: "armor", back: "storm", brow: 0.5, smile: 0.1, turn: 0.4 },
  { skin: "#f2d6c2", dress: "#8a1f2e", hair: "bun", color: "#b0482a", collar: "ruff", back: "dark", brow: 0.2, smile: -0.1, lips: "#a83238", hat: "crown", turn: -0.35, round: 0.94 },
  { skin: FAIR, dress: "#6b4a30", hair: "fringe", color: "#7a5a3a", collar: "habit", back: "library", round: 1.28, smile: 0.9, brow: -0.4, nose: 1.25, turn: 0.1 },
  { skin: OLIVE, dress: "#1f5a5e", hair: "none", color: "#1c1512", beard: "full", hat: "turban", hatColor: "#d8cdb4", collar: "robe", back: "stars", brow: 0.15, turn: 0.35 },
  { skin: "#cdb48e", dress: "#26402c", hair: "wild", color: "#8c8a86", hat: "pointed", hatColor: "#2c4a32", old: 0.9, nose: 1.5, brow: 0.45, smile: 0.3, back: "dark", collar: "shawl", turn: -0.4, round: 0.9 },
  { skin: DEEP, dress: "#6e1f34", hair: "short", color: "#17110e", collar: "chain", back: "drape", brow: 0.05, smile: 0.25, turn: -0.2 },
  { skin: PALE, dress: "#a8803a", hair: "none", hat: "scarf", hatColor: "#3a62a8", back: "dark", smile: 0.05, lips: "#b24c4c", turn: 0.55, collar: "high", brow: -0.2 },
  { skin: "#f0d2ba", dress: "#3a5c86", hair: "wig", color: "#e9e6df", collar: "lace", back: "drape", brow: 0.1, smile: 0.3, turn: -0.25, round: 1.08 },
  { skin: "#c9875c", dress: "#28324e", hair: "wild", color: "#b4501e", beard: "full", hat: "tricorn", hatColor: "#1c1a24", patch: true, back: "storm", brow: 0.4, smile: 0.45, turn: 0.25, collar: "high" },
  { skin: "#ecd0b8", dress: "#5a4a6e", hair: "short", color: "#d6d2cc", hat: "bonnet", hatColor: "#ece4d2", glasses: true, old: 1, smile: 0.4, back: "window", collar: "shawl", round: 1.1, turn: 0.15 },
  { skin: FAIR, dress: "#4a3a2c", hair: "braids", color: "#c89a4a", beard: "long", collar: "fur", back: "storm", brow: 0.5, turn: -0.15, smile: 0 },
  { skin: "#e3b887", dress: "#1f6a66", hair: "short", color: "#15110f", beard: "thin", hat: "scholar", hatColor: "#17161c", back: "library", brow: -0.1, smile: 0.2, turn: 0.3, round: 1.05 },
  { skin: "#dfe2e6", dress: "#8a93a4", hair: "none", hat: "wimple", hatColor: "#dfe3ea", back: "window", brow: -0.35, smile: -0.35, lips: "#a88088", turn: -0.45, round: 0.92, eyes: "#7a93b8" },
  { skin: PALE, dress: "#7a2a1e", hair: "short", color: "#a8662a", hat: "beret", hatColor: "#2c3a6a", owl: true, back: "library", smile: 0.8, round: 1.12, turn: 0.2, brow: -0.3 },
  { skin: BROWN, dress: "#5a2a8a", hair: "wild", color: "#1a1210", collar: "chain", back: "drape", smile: 0.55, lips: "#8e2f38", turn: -0.3, brow: -0.1, round: 1.04 },
  { skin: "#e6cdb6", dress: "#17151c", hair: "short", color: "#2a2422", beard: "sideburns", hat: "tall", hatColor: "#15131a", collar: "high", back: "dark", brow: 0.8, smile: -0.6, turn: 0.2, round: 0.86 },
  { skin: FAIR, dress: "#7a1626", hair: "long", color: "#8d8a88", beard: "goatee", hat: "beret", hatColor: "#8a1a2a", collar: "fur", back: "drape", old: 0.6, brow: 0.2, turn: -0.5 },
  { skin: "#f3dcc8", dress: "#2f6a4a", hair: "none", hat: "hennin", hatColor: "#b8923a", collar: "pearls", back: "window", smile: 0.15, lips: "#b8525a", turn: 0.45, round: 0.95, brow: -0.25 },
  { skin: OLIVE, dress: "#a83224", hair: "short", color: "#2a1a12", hat: "goggles", hatColor: "#6b4326", collar: "high", back: "storm", smile: 0.6, brow: 0.25, turn: -0.2 },
  { skin: "#d9a276", dress: "#4f6e3a", hair: "long", color: "#7a3e1c", hat: "straw", hatColor: "#d9b562", back: "garden", smile: 0.75, brow: -0.3, turn: 0.3, round: 1.08 },
  { skin: "#e6dcc4", dress: "#3a2438", bones: true, collar: "ruff", hat: "beret", hatColor: "#5a1f3a", back: "dark", turn: 0.15, smile: 1 },
  { skin: BROWN, dress: "#c08a2e", hair: "bun", color: "#8f8a86", collar: "shawl", back: "library", old: 0.7, smile: 0.35, brow: -0.05, turn: -0.35, eyes: "#5a3a1e" },
  // (Only where he's asked for by number: Professor Lockhart, in his own office.)
  { skin: "#f6d9c0", dress: "#5fb4d8", hair: "curls", color: "#e8bf5a", collar: "lace", back: "drape", smile: 1, brow: -0.35, turn: 0.2, round: 0.96, eyes: "#3a7ac8" },
];

const NEARER = 1.22;

export type Gaze = "left" | "ahead" | "right" | "shut";

// Paints sitter n on a w x h canvas, all but the eyes; eyes() adds those,
// looking wherever they should.
export function portrait(n: number, w: number, h: number): { canvas: HTMLCanvasElement; eyes: (g: G, x: number, y: number, gaze: Gaze) => void } {
  const who = SITTERS[n % SITTERS.length];
  const rand = seeded(n + 11);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  // From here on the canvas is 1 wide, and H high; a little of it is outside
  // the picture, so the sitter fills the frame.
  const H = h / w;
  const close = (to: G) => {
    to.scale(w * NEARER, w * NEARER);
    to.translate(0.5 / NEARER - 0.5, 0.6 / NEARER - 0.6);
  };
  close(g);
  const turn = who.turn ?? 0;
  const round = who.round ?? 1;
  const old = who.old ?? 0.2;
  const skin = who.skin;
  const hairColor = who.color ?? "#3a2a20";
  // The head: its middle and half its size.
  const cx = 0.5 + turn * 0.02;
  const cy = H * 0.415;
  const rx = 0.148 * Math.sqrt(round);
  const ry = 0.196 / Math.sqrt(round) + 0.004;
  const mid = cx + turn * rx * 0.34; // the line down the middle of the face

  backdrop(g, who.back ?? "dark", H, rand);
  soft(g, cx - 0.16, cy - 0.05, 0.42, 0.42, "#b98a52", 0, 0.24); // light behind the head

  if (who.owl) owl(g, 0.82, H * 0.56, 0.1);
  if (!who.bones) hairBehind(g, who, cx, cy, rx, ry, H, rand);
  hatBehind(g, who, cx, cy, rx, ry);
  clothes(g, who, cx, H, rand);

  const face = (p: G) => {
    p.moveTo(cx, cy - ry * 1.02);
    p.bezierCurveTo(cx + rx * 1.08, cy - ry * 1.02, cx + rx * 1.12, cy - ry * 0.1, cx + rx * 0.94, cy + ry * 0.34);
    p.bezierCurveTo(cx + rx * 0.8, cy + ry * 0.78, cx + rx * 0.42 + turn * 0.01, cy + ry * 1.04, mid, cy + ry * 1.05);
    p.bezierCurveTo(cx - rx * 0.42 + turn * 0.01, cy + ry * 1.04, cx - rx * 0.8, cy + ry * 0.78, cx - rx * 0.94, cy + ry * 0.34);
    p.bezierCurveTo(cx - rx * 1.12, cy - ry * 0.1, cx - rx * 1.08, cy - ry * 1.02, cx, cy - ry * 1.02);
  };
  const eyeY = cy + ry * 0.02;
  const apart = rx * 0.44;
  const eyeAt = (s: number): number => mid + s * apart * (1 - Math.abs(turn) * 0.16 * (Math.sign(turn) === s ? 1.6 : 0.2));

  if (who.bones) skull(g, cx, cy, rx, ry, mid, eyeAt, eyeY, skin);
  else {
    // Ears, neck.
    for (const s of [-1, 1]) if (s !== Math.sign(turn) || Math.abs(turn) < 0.25) shape(g, tone(skin, -0.18), (p) => p.ellipse(cx + s * rx * 1.02, cy + ry * 0.06, rx * 0.15, ry * 0.2, s * 0.15, 0, TAU));
    // The face: lit from the upper left.
    shape(g, skin, face);
    within(g, face, () => {
      const shade = mix(skin, "#4a1f16", 0.62);
      soft(g, cx + rx * 1.02, cy + ry * 0.2, rx * 0.95, ry * 1.5, shade, 0, 0.75);
      soft(g, cx - rx * 1.1, cy + ry * 0.4, rx * 0.45, ry * 1.1, shade, 0, 0.35);
      soft(g, mid, cy + ry * 1.2, rx * 1.2, ry * 0.42, shade, 0, 0.6);
      soft(g, cx, cy - ry * 1.12, rx * 1.3, ry * 0.42, shade, 0, 0.42);
      soft(g, mid - rx * 0.28, cy - ry * 0.52, rx * 0.72, ry * 0.36, skin, 0.42, 0.6);
      // Sockets, cheeks.
      for (const s of [-1, 1]) {
        soft(g, eyeAt(s), eyeY - ry * 0.03, rx * 0.4, ry * 0.19, shade, 0, 0.5);
        soft(g, eyeAt(s) + s * rx * 0.1, cy + ry * 0.34, rx * 0.36, ry * 0.2, mix(skin, "#d8463a", 0.6), 0, 0.42);
        soft(g, eyeAt(s) - rx * 0.05, cy + ry * 0.23, rx * 0.3, ry * 0.1, skin, 0.35, 0.4);
      }
      // The nose: a lit ridge, a shaded side, the wings.
      const k = who.nose ?? 1;
      const tip = cy + ry * (0.3 + 0.05 * k);
      const lean = turn * rx * 0.16 * k;
      soft(g, mid + rx * 0.13 * k + lean * 0.5, cy + ry * 0.14, rx * 0.15 * k, ry * 0.3, shade, 0, 0.55, -lean * 1.5);
      soft(g, mid - rx * 0.02 + lean * 0.5, cy + ry * 0.12, rx * 0.075 * k, ry * 0.3, skin, 0.5, 0.75, -lean * 1.5);
      soft(g, mid + lean, tip, rx * 0.17 * k, ry * 0.085 * k, skin, 0.3, 0.7);
      soft(g, mid + lean + rx * 0.03, tip + ry * 0.085 * k, rx * 0.24 * k, ry * 0.06, shade, -0.1, 0.8);
      for (const s of [-1, 1]) soft(g, mid + lean + s * rx * 0.09 * k, tip + ry * 0.06 * k, rx * 0.05 * k, ry * 0.028, "#3a140e", 0, 0.75);
      // The mouth.
      const my = cy + ry * 0.62;
      const smile = who.smile ?? 0;
      const wide = rx * (0.34 + Math.max(0, smile) * 0.1);
      const lips = who.lips ?? mix(skin, "#a83a34", 0.5);
      const mx = mid + lean * 0.5;
      const curve = -smile * ry * 0.085;
      shape(g, tone(lips, -0.18), (p) => {
        p.moveTo(mx - wide, my + curve);
        p.quadraticCurveTo(mx - wide * 0.3, my - ry * 0.075, mx, my - ry * 0.045);
        p.quadraticCurveTo(mx + wide * 0.3, my - ry * 0.075, mx + wide, my + curve);
        p.quadraticCurveTo(mx, my + ry * 0.03 - curve * 0.6, mx - wide, my + curve);
      });
      shape(g, tone(lips, 0.08), (p) => {
        p.moveTo(mx - wide * 0.92, my + curve + 0.001);
        p.quadraticCurveTo(mx, my + ry * 0.02 - curve * 0.6, mx + wide * 0.92, my + curve + 0.001);
        p.quadraticCurveTo(mx, my + ry * 0.17 - curve * 0.8, mx - wide * 0.92, my + curve + 0.001);
      });
      soft(g, mx - wide * 0.15, my + ry * 0.065 - curve * 0.5, wide * 0.4, ry * 0.03, "#ffffff", 0, 0.32);
      soft(g, mx, my + ry * 0.19, wide * 0.9, ry * 0.05, shade, 0, 0.5);
      for (const s of [-1, 1]) soft(g, mx + s * wide * 1.06, my + curve, rx * 0.07, ry * 0.05, shade, -0.2, 0.6);
      soft(g, mx, cy + ry * 0.86, rx * 0.3, ry * 0.1, skin, 0.25, 0.4);
      // Years.
      if (old > 0.4) {
        g.strokeStyle = tone(shade, -0.1, 0.4 * old);
        g.lineWidth = 0.004;
        for (let i = 0; i < 3; i++) line(g, mid - rx * 0.4, cy - ry * (0.44 + i * 0.1), mid, cy - ry * (0.5 + i * 0.1), mid + rx * 0.42, cy - ry * (0.43 + i * 0.1));
        for (const s of [-1, 1]) {
          line(g, mid + s * rx * 0.2, cy + ry * 0.38, mid + s * rx * 0.4, cy + ry * 0.48, mid + s * rx * 0.44, cy + ry * 0.7);
          line(g, eyeAt(s) - rx * 0.2, eyeY + ry * 0.14, eyeAt(s), eyeY + ry * 0.2, eyeAt(s) + rx * 0.2, eyeY + ry * 0.13);
          for (let i = -1; i < 2; i++) line(g, eyeAt(s) + s * rx * 0.28, eyeY + i * 0.006, eyeAt(s) + s * rx * 0.34, eyeY + i * 0.01, eyeAt(s) + s * rx * 0.42, eyeY + i * 0.018);
        }
      }
    });
  }

  // The brush: long strokes over the backdrop and the clothes, short ones
  // round the face.
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  brush(g, rand, 460, w * 0.034, (x, y) => (y > 0.66 ? 1.1 + (x - 0.5) * 1.8 : 2.2 + Math.sin(x * 5 + y * 3)), undefined, 0.42);
  const [px, py] = [(x: number) => (x + 0.5 / NEARER - 0.5) * NEARER * w, (y: number) => (y + 0.6 / NEARER - 0.6) * NEARER * w];
  brush(g, rand, 420, w * 0.014, (x, y) => Math.atan2(y * h - py(cy), x * w - px(cx)) + Math.PI / 2, [px(cx - rx), py(cy - ry), rx * 2 * w * NEARER, ry * 2.1 * w * NEARER], 0.38);
  g.restore();

  if (!who.bones) {
    hairInFront(g, who, cx, cy, rx, ry, mid, rand);
    brows(g, who, eyeAt, eyeY, rx, ry, rand);
    beard(g, who, cx, cy, rx, ry, mid, rand);
  }
  hatOn(g, who, cx, cy, rx, ry, turn, rand);
  g.setTransform(1, 0, 0, 1, 0, 0);
  varnish(g);

  const iris = who.eyes ?? ["#5a3a1e", "#3f5f3a", "#3a5a86", "#4a3420", "#6a5a34"][n % 5];
  const eyes = (out: G, x: number, y: number, gaze: Gaze): void => {
    out.save();
    out.translate(x, y);
    close(out);
    if (who.bones) {
      // Two sparks, deep in the sockets.
      if (gaze !== "shut")
        for (const s of [-1, 1]) {
          const px = eyeAt(s) + (gaze === "left" ? -1 : gaze === "right" ? 1 : 0) * rx * 0.12;
          soft(out, px, eyeY, rx * 0.16, rx * 0.16, "#8ff0ff", 0, 0.9);
          soft(out, px, eyeY, rx * 0.06, rx * 0.06, "#ffffff", 0, 1);
        }
      out.restore();
      return;
    }
    for (const s of [-1, 1]) {
      const ex = eyeAt(s);
      if (who.patch && s > 0) {
        shape(out, "#15121a", (p) => p.ellipse(ex, eyeY + ry * 0.02, rx * 0.27, ry * 0.17, 0, 0, TAU));
        out.strokeStyle = "#15121a";
        out.lineWidth = 0.009;
        line(out, ex - rx * 1.3, eyeY - ry * 0.36, ex - rx * 0.6, eyeY - ry * 0.22, ex, eyeY - ry * 0.06);
        line(out, ex, eyeY - ry * 0.06, ex + rx * 0.3, eyeY - ry * 0.12, ex + rx * 0.5, eyeY - ry * 0.2);
        continue;
      }
      const wide = rx * 0.235 * (Math.sign(turn) === s ? 1 - Math.abs(turn) * 0.2 : 1);
      const tall = ry * 0.078;
      const lidded = mix(skin, "#4a1f16", 0.45);
      const almond = (p: G) => {
        p.moveTo(ex - wide, eyeY + tall * 0.15);
        p.quadraticCurveTo(ex - wide * 0.1, eyeY - tall * 1.9, ex + wide, eyeY + tall * 0.05);
        p.quadraticCurveTo(ex + wide * 0.1, eyeY + tall * 1.5, ex - wide, eyeY + tall * 0.15);
      };
      if (gaze === "shut") {
        shape(out, mix(skin, "#7a3a2a", 0.22), almond);
        soft(out, ex, eyeY - tall * 0.5, wide * 0.8, tall * 0.7, skin, 0.25, 0.6);
        out.strokeStyle = tone(lidded, -0.45, 0.95);
        out.lineWidth = 0.0075;
        line(out, ex - wide, eyeY + tall * 0.2, ex, eyeY + tall * 1.45, ex + wide, eyeY + tall * 0.1);
        continue;
      }
      shape(out, "#e9dfcf", almond);
      within(out, almond, () => {
        soft(out, ex, eyeY - tall * 1.1, wide * 1.2, tall * 1.1, "#3a2018", 0, 0.7);
        const px = ex + (gaze === "left" ? -1 : gaze === "right" ? 1 : 0) * wide * 0.42;
        const r = tall * 1.18;
        shape(out, tone(iris, -0.35), (p) => p.arc(px, eyeY, r, 0, TAU));
        shape(out, tone(iris, 0.12), (p) => p.arc(px, eyeY, r * 0.76, 0, TAU));
        shape(out, "#0c0808", (p) => p.arc(px, eyeY, r * 0.44, 0, TAU));
        shape(out, "rgba(255,255,255,0.92)", (p) => p.arc(px - r * 0.34, eyeY - r * 0.36, r * 0.24, 0, TAU));
      });
      out.strokeStyle = tone(lidded, -0.6, 0.95);
      out.lineWidth = 0.0085;
      line(out, ex - wide * 1.04, eyeY + tall * 0.2, ex - wide * 0.1, eyeY - tall * 1.95, ex + wide * 1.06, eyeY + tall * 0.05);
      out.strokeStyle = tone(lidded, -0.1, 0.55);
      out.lineWidth = 0.005;
      line(out, ex - wide * 0.9, eyeY + tall * 0.3, ex, eyeY + tall * 1.6, ex + wide * 0.95, eyeY + tall * 0.2);
      line(out, ex - wide * 0.95, eyeY - tall * 0.7, ex, eyeY - tall * 2.6, ex + wide, eyeY - tall * 0.75);
    }
    if (who.glasses) {
      out.strokeStyle = "#d8b45a";
      out.lineWidth = 0.007;
      for (const s of [-1, 1]) {
        out.beginPath();
        out.ellipse(eyeAt(s), eyeY + ry * 0.05, rx * 0.33, ry * 0.17, 0, 0, TAU);
        out.stroke();
        soft(out, eyeAt(s) - rx * 0.12, eyeY - ry * 0.02, rx * 0.14, ry * 0.06, "#ffffff", 0, 0.28, -0.5);
      }
      line(out, eyeAt(-1) + rx * 0.33, eyeY + ry * 0.04, mid, eyeY - ry * 0.02, eyeAt(1) - rx * 0.33, eyeY + ry * 0.04);
    }
    out.restore();
  };
  return { canvas, eyes };
}

function line(g: G, x0: number, y0: number, mx: number, my: number, x1: number, y1: number): void {
  g.beginPath();
  g.moveTo(x0, y0);
  g.quadraticCurveTo(mx, my, x1, y1);
  g.stroke();
}

// Strands of hair, from one line to another: many thin curves, light and dark.
function strands(g: G, rand: Rand, color: string, n: number, thick: number, path: (t: number, j: number) => [number, number, number, number, number, number]): void {
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const p = path(t, rand());
    g.strokeStyle = tone(color, (rand() - 0.55) * 0.75, 0.72);
    g.lineWidth = thick * (0.5 + rand() * 0.8);
    line(g, ...p);
  }
}

function backdrop(g: G, kind: Back, H: number, rand: Rand): void {
  const wash = (top: string, bottom: string, to = H) => {
    const v = g.createLinearGradient(0, 0, 0, to);
    v.addColorStop(0, top);
    v.addColorStop(1, bottom);
    g.fillStyle = v;
    g.fillRect(0, 0, 1, to);
  };
  switch (kind) {
    case "dark":
      wash("#3a2c1e", "#1c140e");
      soft(g, 0.2, H * 0.2, 0.7, 0.6, "#6a5232", 0, 0.5);
      break;
    case "drape": {
      wash("#4a1620", "#22090e");
      for (let i = 0; i < 7; i++) {
        const x = i * 0.16 + rand() * 0.06;
        soft(g, x, H * 0.4, 0.04, H * 0.9, "#a83a44", 0, 0.45, 0.12);
        soft(g, x + 0.06, H * 0.4, 0.05, H * 0.9, "#12040a", 0, 0.6, 0.12);
      }
      break;
    }
    case "window": {
      wash("#42382c", "#1e1812");
      // A window with hills in it.
      const [x0, x1, y0, y1] = [0.04, 0.32, H * 0.08, H * 0.52];
      const v = g.createLinearGradient(0, y0, 0, y1);
      v.addColorStop(0, "#6f9ac0");
      v.addColorStop(0.6, "#e6d2a6");
      v.addColorStop(1, "#5a7a4a");
      g.fillStyle = v;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      soft(g, x0 + 0.12, y1 - 0.09, 0.16, 0.09, "#4a6a5a", 0, 0.9);
      g.strokeStyle = "#241a12";
      g.lineWidth = 0.012;
      for (let i = 1; i < 3; i++) line(g, x0 + ((x1 - x0) * i) / 3, y0, x0 + ((x1 - x0) * i) / 3, H * 0.3, x0 + ((x1 - x0) * i) / 3, y1);
      for (let i = 1; i < 4; i++) line(g, x0, y0 + ((y1 - y0) * i) / 4, (x0 + x1) / 2, y0 + ((y1 - y0) * i) / 4, x1, y0 + ((y1 - y0) * i) / 4);
      g.lineWidth = 0.03;
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      break;
    }
    case "stars": {
      wash("#0f1638", "#2a2450");
      for (let i = 0; i < 60; i++) {
        const r = 0.002 + rand() * 0.005;
        soft(g, rand(), rand() * H, r * 2.4, r * 2.4, "#fff2c8", 0, 0.5 + rand() * 0.5);
      }
      soft(g, 0.84, H * 0.14, 0.09, 0.09, "#fff0c0", 0, 1);
      soft(g, 0.84, H * 0.14, 0.3, 0.3, "#8a90d0", 0, 0.35);
      break;
    }
    case "library": {
      wash("#33241a", "#1a110b");
      const colors = ["#7a2a22", "#2f4a3a", "#8a6a34", "#2c3a5e", "#5a3a2a", "#4a2a4a"];
      for (let row = 0; row < 4; row++) {
        const y = H * (0.02 + row * 0.2);
        for (let x = 0; x < 1; ) {
          const w = 0.022 + rand() * 0.03;
          const tall = H * (0.13 + rand() * 0.035);
          g.fillStyle = tone(colors[Math.floor(rand() * 6)], -0.25 + rand() * 0.2);
          g.fillRect(x, y + H * 0.17 - tall, w * 0.92, tall);
          g.fillStyle = "rgba(230,190,110,0.35)";
          g.fillRect(x + w * 0.1, y + H * 0.17 - tall * 0.75, w * 0.7, 0.006);
          x += w;
        }
        g.fillStyle = "#4e3322";
        g.fillRect(0, y + H * 0.17, 1, H * 0.028);
      }
      g.fillStyle = "rgba(20,10,4,0.38)";
      g.fillRect(0, 0, 1, H);
      break;
    }
    case "garden": {
      wash("#9cc0d8", "#e8dcb0", H * 0.6);
      g.fillStyle = "#5a7a46";
      g.fillRect(0, H * 0.55, 1, H * 0.45);
      soft(g, 0.12, H * 0.42, 0.26, 0.26, "#3f6a3a", 0, 1);
      soft(g, 0.93, H * 0.36, 0.24, 0.34, "#36583a", 0, 1);
      for (let i = 0; i < 70; i++) {
        const side = rand() < 0.5 ? rand() * 0.28 : 0.72 + rand() * 0.28;
        soft(g, side, H * (0.25 + rand() * 0.6), 0.016, 0.014, ["#f2b8c4", "#f0e0a0", "#ffffff", "#d86a7a"][i % 4], 0, 0.9);
      }
      break;
    }
    case "storm": {
      wash("#39475a", "#8a7a66");
      for (let i = 0; i < 14; i++) soft(g, rand(), rand() * H * 0.6, 0.12 + rand() * 0.2, 0.05 + rand() * 0.07, i % 3 ? "#262e3c" : "#b8b0a0", 0, 0.5, rand() * 0.5 - 0.25);
      g.fillStyle = "#2c2c26";
      g.beginPath();
      g.moveTo(0, H);
      g.lineTo(0, H * 0.6);
      for (let x = 0; x <= 1.01; x += 0.1) g.lineTo(x, H * (0.56 + rand() * 0.08));
      g.lineTo(1, H);
      g.fill();
    }
  }
}

function clothes(g: G, who: Who, cx: number, H: number, rand: Rand): void {
  const d = who.dress;
  const top = H * 0.655; // the neck's foot
  const wide = who.collar === "fur" || who.collar === "armor" ? 0.46 : 0.41;
  const body = (p: G) => {
    p.moveTo(cx - wide, H + 0.02);
    p.bezierCurveTo(cx - wide * 1.02, H * 0.84, cx - wide * 0.82, top + 0.07, cx - 0.12, top);
    p.lineTo(cx + 0.12, top);
    p.bezierCurveTo(cx + wide * 0.82, top + 0.07, cx + wide * 1.02, H * 0.84, cx + wide, H + 0.02);
  };
  // The neck, or its bones.
  const skin = who.bones ? tone(who.skin, -0.3) : tone(who.skin, -0.12);
  shape(g, skin, (p) => {
    p.moveTo(cx - 0.075, H * 0.5);
    p.lineTo(cx + 0.075, H * 0.5);
    p.quadraticCurveTo(cx + 0.075, top - 0.02, cx + 0.14, top + 0.03);
    p.lineTo(cx, top + 0.12);
    p.lineTo(cx - 0.14, top + 0.03);
    p.quadraticCurveTo(cx - 0.075, top - 0.02, cx - 0.075, H * 0.5);
  });
  soft(g, cx + 0.02, H * 0.575, 0.12, 0.06, "#3a1410", 0, who.bones ? 0.3 : 0.7);
  shape(g, d, body);
  within(g, body, () => {
    soft(g, cx - wide * 0.62, top + 0.16, 0.24, 0.2, d, 0.4, 0.75);
    soft(g, cx + wide * 0.85, top + 0.24, 0.3, 0.34, d, -0.75, 0.85);
    // Folds.
    for (let i = 0; i < 9; i++) {
      const x = cx - wide + ((i + 0.5) / 9) * wide * 2;
      soft(g, x + rand() * 0.03, H * 0.93, 0.014, 0.16, d, -0.6, 0.6, (x - cx) * 0.9);
      soft(g, x - 0.022, H * 0.93, 0.012, 0.15, d, 0.35, 0.5, (x - cx) * 0.9);
    }
  });
  switch (who.collar ?? "robe") {
    case "robe":
      for (const s of [-1, 1]) {
        shape(g, tone(d, s < 0 ? 0.16 : -0.2), (p) => {
          p.moveTo(cx + s * 0.1, top - 0.03);
          p.quadraticCurveTo(cx + s * 0.2, top + 0.05, cx + s * 0.09, H * 0.86);
          p.lineTo(cx, H * 0.79);
          p.quadraticCurveTo(cx + s * 0.05, top + 0.05, cx + s * 0.1, top - 0.03);
        });
      }
      g.strokeStyle = "#d8b45a";
      g.lineWidth = 0.008;
      for (const s of [-1, 1]) line(g, cx + s * 0.105, top - 0.02, cx + s * 0.055, top + 0.05, cx, H * 0.79);
      soft(g, cx, H * 0.81, 0.022, 0.022, "#f0d080", 0.2, 1);
      break;
    case "ruff": {
      // Starched pleats all round.
      const [rx, ry, y] = [0.235, 0.075, H * 0.605];
      shape(g, "#b9b2a2", (p) => p.ellipse(cx, y + 0.012, rx, ry, 0, 0, TAU));
      for (let i = 0; i < 46; i++) {
        const a = (i / 46) * TAU;
        const lit = 0.55 + 0.45 * Math.cos(a - 3.9);
        g.strokeStyle = i % 2 ? `rgba(${236 - 60 * (1 - lit)},${230 - 60 * (1 - lit)},${216 - 60 * (1 - lit)},0.95)` : "rgba(92,84,76,0.6)";
        g.lineWidth = i % 2 ? 0.016 : 0.006;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * rx * 0.34, y + Math.sin(a) * ry * 0.3);
        g.lineTo(cx + Math.cos(a) * rx * 0.99, y + Math.sin(a) * ry * 0.97);
        g.stroke();
      }
      soft(g, cx, y - 0.02, 0.12, 0.045, "#3a2a22", 0, 0.55);
      break;
    }
    case "lace":
      for (let i = 0; i < 5; i++) {
        const y = top + i * 0.05;
        const w = 0.07 + i * 0.012;
        shape(g, i % 2 ? "#f1ece0" : "#d9d2c4", (p) => {
          p.moveTo(cx - w * 0.7, y - 0.03);
          p.quadraticCurveTo(cx - w * 1.3, y + 0.04, cx - w, y + 0.055);
          for (let k = 0; k < 5; k++) p.quadraticCurveTo(cx - w + (k + 0.5) * w * 0.4, y + 0.085, cx - w + (k + 1) * w * 0.4, y + 0.052);
          p.quadraticCurveTo(cx + w * 1.3, y + 0.04, cx + w * 0.7, y - 0.03);
        });
        soft(g, cx, y + 0.02, w * 0.8, 0.02, "#8a8072", 0, 0.5);
      }
      break;
    case "fur":
      for (const s of [-1, 1]) {
        for (let i = 0; i < 240; i++) {
          const t = rand();
          const x = cx + s * (0.1 + t * 0.25 + (rand() - 0.5) * 0.1);
          const y = top - 0.02 + t * t * 0.17 + rand() * 0.09;
          g.strokeStyle = tone("#7a5a3c", (rand() - 0.4) * 0.9, 0.8);
          g.lineWidth = 0.006;
          line(g, x, y, x + s * 0.012, y + 0.012, x + s * 0.016 + (rand() - 0.5) * 0.02, y + 0.034);
        }
      }
      g.strokeStyle = "#d8b45a";
      g.lineWidth = 0.014;
      line(g, cx - 0.14, top + 0.09, cx, top + 0.19, cx + 0.14, top + 0.09);
      soft(g, cx, top + 0.15, 0.03, 0.03, "#c03a3a", 0.1, 1);
      break;
    case "armor":
      shape(g, "#aab2c0", (p) => {
        p.moveTo(cx - 0.13, top - 0.05);
        p.quadraticCurveTo(cx, top + 0.02, cx + 0.13, top - 0.05);
        p.lineTo(cx + 0.17, top + 0.07);
        p.quadraticCurveTo(cx, top + 0.17, cx - 0.17, top + 0.07);
      });
      soft(g, cx - 0.08, top + 0.03, 0.07, 0.05, "#ffffff", 0, 0.75);
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          shape(g, tone("#97a0b0", 0.12 - i * 0.14), (p) => p.ellipse(cx + s * 0.31, top + 0.16 + i * 0.07, 0.14, 0.085, s * 0.35, 0, TAU));
          soft(g, cx + s * 0.31 - 0.05, top + 0.12 + i * 0.07, 0.07, 0.03, "#ffffff", 0, 0.5, s * 0.35);
        }
      }
      break;
    case "habit":
      shape(g, tone(d, -0.28), (p) => p.ellipse(cx, top + 0.045, 0.21, 0.085, 0, 0, TAU));
      shape(g, tone(d, 0.12), (p) => p.ellipse(cx, top + 0.02, 0.18, 0.06, 0, 0, TAU));
      soft(g, cx, top + 0.02, 0.13, 0.05, "#1a0e08", 0, 0.7);
      g.strokeStyle = "#cbb88e";
      g.lineWidth = 0.012;
      line(g, cx - 0.02, top + 0.1, cx - 0.05, H * 0.9, cx - 0.03, H);
      line(g, cx + 0.02, top + 0.1, cx + 0.05, H * 0.9, cx + 0.04, H);
      break;
    case "pearls":
      shape(g, tone(who.skin, 0.06), (p) => {
        p.moveTo(cx - 0.17, top + 0.02);
        p.quadraticCurveTo(cx, top + 0.24, cx + 0.17, top + 0.02);
        p.quadraticCurveTo(cx, top - 0.05, cx - 0.17, top + 0.02);
      });
      soft(g, cx - 0.05, top + 0.05, 0.1, 0.06, who.skin, 0.4, 0.6);
      for (let i = 0; i < 15; i++) {
        const t = i / 14;
        const x = cx - 0.13 + t * 0.26;
        const y = top - 0.01 + Math.sin(t * Math.PI) * 0.085;
        shape(g, "#d8d0c4", (p) => p.arc(x, y, 0.0105, 0, TAU));
        soft(g, x - 0.004, y - 0.004, 0.006, 0.006, "#ffffff", 0, 1);
      }
      for (let i = 0; i < 12; i++) shape(g, tone(d, i % 2 ? 0.45 : 0.25), (p) => p.arc(cx - 0.18 + (i / 11) * 0.36, top + 0.03 + Math.sin((i / 11) * Math.PI) * 0.12, 0.02, 0, TAU));
      break;
    case "chain":
      for (const s of [-1, 1]) {
        shape(g, tone(d, s < 0 ? 0.2 : -0.1), (p) => {
          p.moveTo(cx + s * 0.09, top - 0.035);
          p.lineTo(cx + s * 0.19, top + 0.04);
          p.lineTo(cx + s * 0.02, top + 0.12);
        });
      }
      for (let i = 0; i < 17; i++) {
        const t = i / 16;
        soft(g, cx - 0.21 + t * 0.42, top + 0.05 + Math.sin(t * Math.PI) * 0.2, 0.015, 0.015, i % 2 ? "#ffe6a0" : "#c89a3a", 0, 1);
      }
      soft(g, cx, top + 0.27, 0.035, 0.035, "#f0c860", 0, 1);
      soft(g, cx, top + 0.27, 0.016, 0.016, "#3a7ad0", 0.2, 1);
      break;
    case "high":
      shape(g, tone(d, -0.3), (p) => {
        p.moveTo(cx - 0.105, H * 0.57);
        p.quadraticCurveTo(cx, H * 0.63, cx + 0.105, H * 0.57);
        p.lineTo(cx + 0.15, top + 0.07);
        p.quadraticCurveTo(cx, top + 0.12, cx - 0.15, top + 0.07);
      });
      shape(g, "#efe8da", (p) => {
        p.moveTo(cx - 0.1, H * 0.565);
        p.quadraticCurveTo(cx, H * 0.625, cx + 0.1, H * 0.565);
        p.lineTo(cx + 0.096, H * 0.587);
        p.quadraticCurveTo(cx, H * 0.648, cx - 0.096, H * 0.587);
      });
      for (let i = 0; i < 4; i++) soft(g, cx, top + 0.11 + i * 0.075, 0.013, 0.013, "#e8c060", 0.1, 1);
      break;
    case "shawl": {
      const c = mix(d, "#d8c8a8", 0.55);
      for (const s of [1, -1]) {
        shape(g, tone(c, s < 0 ? 0 : -0.28), (p) => {
          p.moveTo(cx + s * 0.1, top - 0.035);
          p.quadraticCurveTo(cx + s * 0.4, top + 0.06, cx + s * 0.43, H * 0.88);
          p.quadraticCurveTo(cx + s * 0.18, H * 0.86, cx - s * 0.05, H * 0.95);
          p.quadraticCurveTo(cx + s * 0.02, top + 0.12, cx + s * 0.1, top - 0.035);
        });
        for (let i = 0; i < 26; i++) {
          g.strokeStyle = tone(c, (rand() - 0.6) * 0.6, 0.5);
          g.lineWidth = 0.007;
          const t = rand();
          line(g, cx + s * (0.09 + t * 0.06), top + t * 0.03, cx + s * (0.12 + t * 0.24), top + 0.08 + t * 0.04, cx + s * (0.02 + t * 0.38), H * (0.92 - t * 0.05));
        }
      }
      soft(g, cx, H * 0.86, 0.03, 0.03, "#e8c060", 0, 1);
      soft(g, cx, H * 0.86, 0.014, 0.014, "#5a2a8a", 0.2, 1);
    }
  }
}

function hairBehind(g: G, who: Who, cx: number, cy: number, rx: number, ry: number, H: number, rand: Rand): void {
  const c = who.color ?? "#3a2a20";
  switch (who.hair) {
    case "long":
      shape(g, tone(c, -0.45), (p) => {
        p.moveTo(cx, cy - ry * 1.12);
        p.bezierCurveTo(cx + rx * 1.7, cy - ry * 1.05, cx + rx * 1.4, cy + ry * 0.7, cx + rx * 1.62, H * 0.76);
        p.lineTo(cx - rx * 1.62, H * 0.76);
        p.bezierCurveTo(cx - rx * 1.4, cy + ry * 0.7, cx - rx * 1.7, cy - ry * 1.05, cx, cy - ry * 1.12);
      });
      for (const s of [-1, 1]) strands(g, rand, c, 46, 0.011, (t, j) => [cx + s * rx * (0.2 + t * 0.9), cy - ry * (1.12 - t * 0.35), cx + s * rx * (1.1 + t * 0.4 + j * 0.15), cy + ry * (j * 0.4), cx + s * rx * (0.95 + t * 0.65 + j * 0.1), H * (0.7 + j * 0.07)]);
      break;
    case "wild":
      for (let i = 0; i < 150; i++) {
        const a = -Math.PI * 1.22 + rand() * Math.PI * 1.44;
        const r = 1.05 + rand() * 0.5;
        g.strokeStyle = tone(c, (rand() - 0.6) * 0.8, 0.8);
        g.lineWidth = 0.012;
        const [dx, dy] = [Math.cos(a) * rx, Math.sin(a) * ry];
        line(g, cx + dx * 0.8, cy + dy * 0.8, cx + dx * r + (rand() - 0.5) * 0.08, cy + dy * r, cx + dx * (r + 0.1) + (rand() - 0.5) * 0.1, cy + dy * (r + 0.05) + 0.03);
      }
      break;
    case "curls":
      for (let i = 0; i < 90; i++) {
        const a = -Math.PI * 1.35 + rand() * Math.PI * 1.7;
        const r = 1 + rand() * 0.42;
        const [x, y] = [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r];
        g.strokeStyle = tone(c, (rand() - 0.6) * 0.8, 0.85);
        g.lineWidth = 0.011;
        g.beginPath();
        g.arc(x, y, 0.014 + rand() * 0.014, rand() * TAU, rand() * TAU + 4);
        g.stroke();
      }
      break;
    case "wig":
      shape(g, tone(c, -0.3), (p) => p.ellipse(cx, cy - ry * 0.25, rx * 1.35, ry * 1.08, 0, 0, TAU));
      for (const s of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const y = cy + ry * (0.05 + k * 0.3);
          shape(g, tone(c, s < 0 ? 0.1 : -0.22), (p) => p.ellipse(cx + s * rx * 1.26, y, rx * 0.34, ry * 0.15, 0, 0, TAU));
          soft(g, cx + s * rx * 1.2 - 0.01, y - ry * 0.05, rx * 0.22, ry * 0.05, "#ffffff", 0, 0.7);
          soft(g, cx + s * rx * 1.26, y + ry * 0.11, rx * 0.3, ry * 0.05, "#4a443c", 0, 0.5);
        }
      }
      break;
    case "braids":
      for (const s of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const y = cy + ry * 0.3 + i * 0.042;
          shape(g, tone(c, (i % 2 ? 0.12 : -0.16) + (s > 0 ? -0.15 : 0)), (p) => p.ellipse(cx + s * (rx * 1.12 + i * 0.006), y, 0.032, 0.029, s * (i % 2 ? 0.6 : -0.6), 0, TAU));
        }
      }
      break;
    case "bun":
      shape(g, tone(c, -0.35), (p) => p.ellipse(cx, cy - ry * 0.2, rx * 1.16, ry * 0.98, 0, 0, TAU));
      if (!who.hat || who.hat === "none" || who.hat === "crown") {
        shape(g, tone(c, -0.15), (p) => p.arc(cx + rx * 0.25, cy - ry * 1.22, rx * 0.48, 0, TAU));
        strands(g, rand, c, 22, 0.008, (t) => [cx - rx * 0.15 + t * rx * 0.2, cy - ry * 1.1, cx + rx * (-0.2 + t * 0.9), cy - ry * (1.62 - t * 0.1), cx + rx * (0.45 + t * 0.2), cy - ry * (1.05 + t * 0.1)]);
      }
      break;
    default:
  }
}

function hairInFront(g: G, who: Who, cx: number, cy: number, rx: number, ry: number, mid: number, rand: Rand): void {
  const c = who.color ?? "#3a2a20";
  switch (who.hair) {
    case "short":
    case "bun":
    case "wild":
    case "curls":
    case "long":
    case "braids":
    case "wig": {
      const part = mid - rx * 0.2;
      const lift = who.hair === "wig" ? 1.32 : who.hair === "short" ? 1.12 : 1.16;
      // A cap of it, its edge along the hairline.
      const cap = (p: G) => {
        p.moveTo(cx - rx * 1.06, cy + ry * (who.hair === "short" ? 0.08 : 0.2));
        p.bezierCurveTo(cx - rx * 1.3, cy - ry * 0.9, cx - rx * 0.7, cy - ry * lift, cx, cy - ry * lift);
        p.bezierCurveTo(cx + rx * 0.7, cy - ry * lift, cx + rx * 1.3, cy - ry * 0.9, cx + rx * 1.06, cy + ry * (who.hair === "short" ? 0.08 : 0.2));
        p.bezierCurveTo(cx + rx * 0.98, cy - ry * 0.4, cx + rx * 0.7, cy - ry * 0.66, part + rx * 0.1, cy - ry * 0.72);
        p.bezierCurveTo(cx - rx * 0.7, cy - ry * 0.62, cx - rx * 0.96, cy - ry * 0.4, cx - rx * 1.06, cy + ry * 0.1);
      };
      shape(g, tone(c, -0.2), cap);
      within(g, cap, () => {
        soft(g, cx - rx * 0.45, cy - ry * 0.9, rx * 0.6, ry * 0.22, c, 0.4, 0.8, -0.3);
        for (const s of [-1, 1])
          strands(g, rand, c, 40, 0.008, (t, j) => [part, cy - ry * (0.72 + t * (lift - 0.75)), part + s * rx * (0.7 + t * 0.35), cy - ry * (0.78 + t * 0.3), cx + s * rx * (0.98 + t * 0.16), cy + ry * (0.1 - t * 0.35 + j * 0.1)]);
      });
      break;
    }
    case "fringe":
      // A monk's: only round the sides.
      for (const s of [-1, 1]) strands(g, rand, c, 34, 0.012, (t, j) => [cx + s * rx * (0.84 + t * 0.2), cy - ry * (0.5 - t * 0.2), cx + s * rx * (1.12 + j * 0.1), cy - ry * 0.2, cx + s * rx * (1.02 + j * 0.12), cy + ry * (0.02 + j * 0.16)]);
      soft(g, cx - rx * 0.3, cy - ry * 0.86, rx * 0.4, ry * 0.12, "#ffffff", 0, 0.45);
      break;
    default:
  }
}

function brows(g: G, who: Who, eyeAt: (s: number) => number, eyeY: number, rx: number, ry: number, rand: Rand): void {
  const c = who.color && who.hair !== "wig" ? tone(who.color, -0.35, 0.8) : "rgba(60,40,28,0.75)";
  const stern = who.brow ?? 0;
  const bushy = 0.006 + 0.005 * (who.old ?? 0.2);
  g.lineCap = "round";
  for (const s of [-1, 1]) {
    const x = eyeAt(s);
    g.strokeStyle = c;
    for (let i = 0; i < 16; i++) {
      const t = i / 15 - 0.5; // from the nose outward
      const px = x + s * t * rx * 0.56;
      const py = eyeY - ry * (0.22 + (0.09 - t * t * 0.3) + t * stern * 0.16);
      g.lineWidth = bushy * (1.1 - Math.abs(t));
      line(g, px, py + rand() * 0.004, px + s * 0.008, py - 0.003, px + s * 0.017, py + 0.001 - (rand() - 0.3) * 0.006);
    }
  }
}

function beard(g: G, who: Who, cx: number, cy: number, rx: number, ry: number, mid: number, rand: Rand): void {
  const c = who.color ?? "#3a2a20";
  const kind = who.beard ?? "none";
  if (kind === "none") return;
  const mouth = cy + ry * 0.6;
  if (kind === "full" || kind === "long") {
    const down = kind === "long" ? ry * 2.3 : ry * 1.34;
    shape(g, tone(c, -0.42), (p) => {
      p.moveTo(cx - rx * 0.98, cy + ry * 0.12);
      p.quadraticCurveTo(cx - rx * 0.6, cy + ry * 0.42, mid - rx * 0.42, mouth - ry * 0.04);
      p.lineTo(mid + rx * 0.42, mouth - ry * 0.04);
      p.quadraticCurveTo(cx + rx * 0.6, cy + ry * 0.42, cx + rx * 0.98, cy + ry * 0.12);
      p.bezierCurveTo(cx + rx * 1.08, cy + ry * 0.9, cx + rx * 0.7, cy + down * 0.8, mid, cy + down);
      p.bezierCurveTo(cx - rx * 0.7, cy + down * 0.8, cx - rx * 1.08, cy + ry * 0.9, cx - rx * 0.98, cy + ry * 0.12);
    });
    strands(g, rand, c, 150, 0.0095, (t, j) => {
      const s = t * 2 - 1;
      const from = Math.abs(s) < 0.42 ? mouth + ry * 0.16 : cy + ry * (0.62 - Math.abs(s) * 0.4);
      return [cx + s * rx * 0.96, from, cx + s * rx * (1.02 - j * 0.12), cy + ry * (0.7 + j * 0.4), mid + s * rx * (0.62 - j * 0.3), cy + down * (0.98 - Math.abs(s) * 0.36 - j * 0.16)];
    });
  }
  if (kind === "goatee") strands(g, rand, c, 40, 0.008, (t, j) => [mid + (t - 0.5) * rx * 0.62, mouth + ry * 0.2, mid + (t - 0.5) * rx * 0.55, cy + ry, mid + (t - 0.5) * rx * 0.2, cy + ry * (1.16 + j * 0.16)]);
  if (kind === "thin") {
    strands(g, rand, c, 16, 0.006, (t, j) => [mid + (t - 0.5) * rx * 0.2, cy + ry * 0.86, mid + (t - 0.5) * rx * 0.2, cy + ry * 1.2, mid + (t - 0.5) * rx * 0.1, cy + ry * (1.36 + j * 0.16)]);
    for (const s of [-1, 1]) strands(g, rand, c, 8, 0.005, (t, j) => [mid + s * rx * 0.08, mouth - ry * 0.1, mid + s * rx * 0.36, mouth - ry * 0.08, mid + s * rx * (0.42 + j * 0.04), mouth + ry * (0.26 + t * 0.1)]);
    return;
  }
  if (kind === "sideburns") {
    for (const s of [-1, 1]) strands(g, rand, c, 36, 0.009, (t, j) => [cx + s * rx * (0.92 + t * 0.08), cy - ry * 0.1, cx + s * rx * (0.98 - t * 0.12), cy + ry * 0.3, cx + s * rx * (0.62 + j * 0.24), cy + ry * (0.5 + j * 0.2)]);
    return;
  }
  // The moustache.
  const wide = kind === "moustache" ? 0.72 : 0.46;
  for (const s of [-1, 1]) strands(g, rand, c, 34, 0.0085, (t, j) => [mid + s * rx * 0.02, mouth - ry * (0.13 - t * 0.09), mid + s * rx * wide * 0.5, mouth - ry * (0.15 - t * 0.12), mid + s * rx * wide * (0.8 + j * 0.24), mouth + ry * ((kind === "moustache" ? -0.1 : 0.08) + t * 0.06 + j * 0.05)]);
}

function hatBehind(g: G, who: Who, cx: number, cy: number, rx: number, ry: number): void {
  const c = who.hatColor ?? "#2a2238";
  switch (who.hat) {
    case "wimple":
      shape(g, tone(c, -0.2), (p) => {
        p.moveTo(cx, cy - ry * 1.28);
        p.bezierCurveTo(cx + rx * 1.9, cy - ry * 1.2, cx + rx * 1.5, cy + ry * 0.8, cx + rx * 2.1, cy + ry * 1.9);
        p.lineTo(cx - rx * 2.1, cy + ry * 1.9);
        p.bezierCurveTo(cx - rx * 1.5, cy + ry * 0.8, cx - rx * 1.9, cy - ry * 1.2, cx, cy - ry * 1.28);
      });
      break;
    case "hennin":
      // A tall cone leaning back, a veil from its tip.
      shape(g, "rgba(236,230,214,0.42)", (p) => {
        p.moveTo(cx - rx * 1.4, cy - ry * 2.05);
        p.bezierCurveTo(cx - rx * 2.6, cy - ry, cx - rx * 2.2, cy + ry, cx - rx * 2.3, cy + ry * 1.7);
        p.lineTo(cx - rx * 0.9, cy + ry * 1.4);
        p.quadraticCurveTo(cx - rx * 1.5, cy, cx - rx * 1.2, cy - ry * 1.9);
      });
      break;
    case "straw":
      shape(g, tone(c, -0.35), (p) => p.ellipse(cx, cy - ry * 0.72, rx * 2.15, ry * 0.62, -0.06, 0, TAU));
      break;
    case "bonnet":
      for (let i = 0; i < 13; i++) {
        const a = Math.PI * (0.92 + (i / 12) * 1.16);
        shape(g, tone(c, i < 5 ? -0.06 : -0.22 - i * 0.012), (p) => p.arc(cx + Math.cos(a) * rx * 1.34, cy - ry * 0.12 + Math.sin(a) * ry * 1.2, rx * 0.27, 0, TAU));
      }
      break;
    default:
  }
}

function hatOn(g: G, who: Who, cx: number, cy: number, rx: number, ry: number, turn: number, rand: Rand): void {
  const c = who.hatColor ?? "#2a2238";
  const brim = cy - ry * 0.66;
  const folds = (n: number, x0: number, y0: number, x1: number, y1: number, k = 0.5) => {
    for (let i = 0; i < n; i++) {
      const t = rand();
      const [x, y] = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * rand()];
      soft(g, x, y, 0.05 + rand() * 0.05, 0.012, c, rand() < 0.5 ? k : -k, 0.5, (rand() - 0.5) * 1.4);
    }
  };
  switch (who.hat) {
    case "pointed": {
      const tip: [number, number] = [cx + rx * (turn > 0 ? -0.7 : 0.8), Math.max(0.03, cy - ry * 2.02)];
      const cone = (p: G) => {
        p.moveTo(cx - rx * 1.12, brim);
        p.bezierCurveTo(cx - rx * 0.8, brim - ry * 0.9, tip[0] - rx * 0.5, tip[1] + ry * 0.25, tip[0], tip[1]);
        p.bezierCurveTo(tip[0] + rx * 0.05, tip[1] + ry * 0.4, cx + rx * 0.9, brim - ry * 0.8, cx + rx * 1.12, brim);
      };
      shape(g, c, cone);
      within(g, cone, () => {
        soft(g, cx - rx * 0.5, brim - ry * 0.5, rx * 0.5, ry * 0.8, c, 0.45, 0.75, 0.3);
        soft(g, cx + rx * 0.9, brim - ry * 0.4, rx * 0.6, ry * 1, c, -0.8, 0.8);
        folds(14, cx - rx * 0.9, brim - ry * 1.1, cx + rx * 0.9, brim, 0.35);
        if (who.back === "stars") for (let i = 0; i < 9; i++) soft(g, cx - rx * 0.7 + rand() * rx * 1.4, brim - rand() * ry * 0.95, 0.011, 0.011, "#ffe9a0", 0, 1);
      });
      shape(g, tone(c, -0.25), (p) => p.ellipse(cx, brim + ry * 0.02, rx * 1.82, ry * 0.2, turn * 0.08, 0, TAU));
      shape(g, tone(c, 0.12), (p) => p.ellipse(cx, brim - ry * 0.03, rx * 1.8, ry * 0.17, turn * 0.08, 0, TAU));
      soft(g, cx - rx * 0.9, brim - ry * 0.06, rx * 0.8, ry * 0.08, c, 0.5, 0.7);
      shape(g, "#b8923a", (p) => {
        p.moveTo(cx - rx * 1.09, brim - ry * 0.05);
        p.quadraticCurveTo(cx, brim + ry * 0.12, cx + rx * 1.09, brim - ry * 0.05);
        p.lineTo(cx + rx * 1.0, brim - ry * 0.2);
        p.quadraticCurveTo(cx, brim - ry * 0.02, cx - rx * 1.0, brim - ry * 0.2);
      });
      break;
    }
    case "beret": {
      const lean = turn > 0 ? -1 : 1;
      const cap = (p: G) => p.ellipse(cx + lean * rx * 0.22, cy - ry * 0.98, rx * 1.4, ry * 0.42, lean * 0.2, 0, TAU);
      shape(g, c, cap);
      within(g, cap, () => {
        soft(g, cx - rx * 0.4, cy - ry * 1.16, rx * 0.8, ry * 0.2, c, 0.5, 0.8);
        soft(g, cx + rx * 0.7, cy - ry * 0.8, rx * 0.9, ry * 0.24, c, -0.75, 0.8);
        folds(10, cx - rx, cy - ry * 1.2, cx + rx, cy - ry * 0.75, 0.3);
      });
      shape(g, tone(c, -0.4), (p) => {
        p.moveTo(cx - rx * 1.06, brim - ry * 0.02);
        p.quadraticCurveTo(cx, brim - ry * 0.24, cx + rx * 1.06, brim - ry * 0.02);
        p.lineTo(cx + rx * 1.05, brim - ry * 0.15);
        p.quadraticCurveTo(cx, brim - ry * 0.42, cx - rx * 1.05, brim - ry * 0.15);
      });
      // A feather.
      const fx = cx + lean * rx * 0.8;
      strands(g, rand, "#e8e2d0", 26, 0.007, (t, j) => [fx + lean * t * rx * 0.55, cy - ry * (1.0 + t * 0.62), fx + lean * (t * rx * 0.6 + 0.02), cy - ry * (1.12 + t * 0.6), fx + lean * (t * rx * 0.75 + (j - 0.3) * 0.09), cy - ry * (1.02 + t * 0.6)]);
      break;
    }
    case "helm": {
      const steel = "#98a2b4";
      const dome = (p: G) => {
        p.moveTo(cx - rx * 1.2, cy + ry * 0.2);
        p.bezierCurveTo(cx - rx * 1.4, cy - ry * 1.5, cx + rx * 1.4, cy - ry * 1.5, cx + rx * 1.2, cy + ry * 0.2);
        p.lineTo(cx + rx * 0.94, cy + ry * 0.55);
        p.quadraticCurveTo(cx + rx * 0.98, cy - ry * 0.42, cx, cy - ry * 0.46);
        p.quadraticCurveTo(cx - rx * 0.98, cy - ry * 0.42, cx - rx * 0.94, cy + ry * 0.55);
      };
      strands(g, rand, "#b02a34", 60, 0.013, (t, j) => [cx + (t - 0.5) * 0.03, cy - ry * 1.18, cx + rx * (0.5 + t * 0.6), cy - ry * (1.9 - j * 0.2), cx + rx * (1.1 + t * 0.7), cy - ry * (1.2 - t * 0.6 - j * 0.2)]);
      shape(g, steel, dome);
      within(g, dome, () => {
        soft(g, cx - rx * 0.55, cy - ry * 0.85, rx * 0.4, ry * 0.45, "#ffffff", 0, 0.9, 0.4);
        soft(g, cx + rx * 1.1, cy - ry * 0.3, rx * 0.8, ry * 1.2, "#1c222e", 0, 0.8);
        soft(g, cx, cy - ry * 0.52, rx * 1.1, ry * 0.12, "#1c222e", 0, 0.6);
      });
      g.strokeStyle = "#5a6272";
      g.lineWidth = 0.008;
      line(g, cx, cy - ry * 1.18, cx - rx * 0.05, cy - ry * 0.8, cx, cy - ry * 0.46);
      // The visor, pushed up.
      shape(g, "#7f899c", (p) => {
        p.moveTo(cx - rx * 1.12, cy - ry * 0.5);
        p.quadraticCurveTo(cx, cy - ry * 1.02, cx + rx * 1.12, cy - ry * 0.5);
        p.lineTo(cx + rx * 1.04, cy - ry * 0.72);
        p.quadraticCurveTo(cx, cy - ry * 1.32, cx - rx * 1.04, cy - ry * 0.72);
      });
      for (let i = -3; i < 4; i++) soft(g, cx + i * rx * 0.24, cy - ry * (0.93 - Math.abs(i) * 0.055), 0.008, 0.016, "#0c1018", 0, 1);
      break;
    }
    case "turban": {
      const wrap = (p: G) => p.ellipse(cx, cy - ry * 0.92, rx * 1.36, ry * 0.5, 0, 0, TAU);
      shape(g, c, wrap);
      within(g, wrap, () => {
        soft(g, cx + rx * 0.9, cy - ry * 0.7, rx * 1, ry * 0.5, c, -0.75, 0.75);
        for (let i = 0; i < 11; i++) {
          const y = cy - ry * (1.36 - i * 0.085);
          g.strokeStyle = tone(c, i % 2 ? -0.42 : 0.4, 0.7);
          g.lineWidth = 0.011;
          line(g, cx - rx * 1.4, y + ry * 0.16, cx - rx * 0.1, y - ry * 0.2 * (i % 3 ? 1 : -0.6), cx + rx * 1.4, y + ry * 0.05);
        }
      });
      soft(g, cx - rx * 0.05, cy - ry * 0.95, 0.03, 0.036, "#e8c060", 0, 1);
      soft(g, cx - rx * 0.05, cy - ry * 0.95, 0.016, 0.02, "#b8303a", 0.1, 1);
      strands(g, rand, "#f0ead8", 16, 0.006, (t, j) => [cx - rx * 0.05, cy - ry * 1.05, cx + rx * (t - 0.4) * 0.3, cy - ry * 1.4, cx + rx * (t - 0.3) * 0.7, cy - ry * (1.6 + j * 0.1)]);
      break;
    }
    case "tricorn": {
      shape(g, tone(c, -0.3), (p) => {
        p.moveTo(cx - rx * 1.95, brim - ry * 0.12);
        p.quadraticCurveTo(cx - rx * 0.9, cy - ry * 1.62, cx, cy - ry * 1.3);
        p.quadraticCurveTo(cx + rx * 0.9, cy - ry * 1.62, cx + rx * 1.95, brim - ry * 0.12);
        p.quadraticCurveTo(cx, brim + ry * 0.34, cx - rx * 1.95, brim - ry * 0.12);
      });
      soft(g, cx - rx * 0.7, cy - ry * 1.12, rx * 0.8, ry * 0.2, "#6a6a80", 0, 0.7, -0.35);
      g.strokeStyle = "#cda24a";
      g.lineWidth = 0.013;
      line(g, cx - rx * 1.93, brim - ry * 0.14, cx - rx * 0.9, cy - ry * 1.6, cx, cy - ry * 1.29);
      line(g, cx, cy - ry * 1.29, cx + rx * 0.9, cy - ry * 1.6, cx + rx * 1.93, brim - ry * 0.14);
      break;
    }
    case "bonnet": {
      const cap = (p: G) => {
        p.moveTo(cx - rx * 1.16, cy + ry * 0.24);
        p.bezierCurveTo(cx - rx * 1.36, cy - ry * 1.3, cx + rx * 1.36, cy - ry * 1.3, cx + rx * 1.16, cy + ry * 0.24);
        p.quadraticCurveTo(cx + rx * 0.92, cy - ry * 0.62, cx, cy - ry * 0.68);
        p.quadraticCurveTo(cx - rx * 0.92, cy - ry * 0.62, cx - rx * 1.16, cy + ry * 0.24);
      };
      shape(g, c, cap);
      within(g, cap, () => {
        soft(g, cx + rx * 1.05, cy - ry * 0.4, rx * 0.7, ry, "#5a5040", 0, 0.6);
        folds(16, cx - rx * 1.1, cy - ry * 1.1, cx + rx * 1.1, cy - ry * 0.6, 0.4);
      });
      g.strokeStyle = "#7a90b8";
      g.lineWidth = 0.014;
      line(g, cx - rx * 1.12, cy - ry * 0.35, cx, cy - ry * 1.12, cx + rx * 1.12, cy - ry * 0.35);
      break;
    }
    case "wreath":
      for (let i = 0; i < 30; i++) {
        const a = Math.PI * (1.06 + (i / 29) * 0.88);
        const [x, y] = [cx + Math.cos(a) * rx * 1.12, cy - ry * 0.16 + Math.sin(a) * ry * 0.92];
        soft(g, x + 0.012, y + 0.01, 0.026, 0.014, "#3a5a30", 0, 1, a);
        if (i % 2) {
          const f = ["#f6e2e6", "#e2788a", "#f4d888"][i % 3];
          for (let k = 0; k < 5; k++) soft(g, x + Math.cos((k / 5) * TAU) * 0.012, y + Math.sin((k / 5) * TAU) * 0.012, 0.012, 0.012, f, 0, 1);
          soft(g, x, y, 0.007, 0.007, "#c88a2a", 0, 1);
        }
      }
      break;
    case "scarf": {
      // Wound round the head, one end hanging down behind; a pearl.
      const wrap = (p: G) => {
        p.moveTo(cx - rx * 1.12, cy + ry * 0.02);
        p.bezierCurveTo(cx - rx * 1.32, cy - ry * 1.34, cx + rx * 1.32, cy - ry * 1.4, cx + rx * 1.14, cy - ry * 0.05);
        p.quadraticCurveTo(cx + rx * 0.8, cy - ry * 0.6, cx, cy - ry * 0.6);
        p.quadraticCurveTo(cx - rx * 0.84, cy - ry * 0.56, cx - rx * 1.12, cy + ry * 0.02);
      };
      shape(g, "#d8b85a", (p) => {
        p.moveTo(cx - rx * 0.6, cy - ry * 1.16);
        p.quadraticCurveTo(cx - rx * 1.7, cy - ry * 1.3, cx - rx * 1.5, cy + ry * 1.1);
        p.lineTo(cx - rx * 1.08, cy + ry * 1.0);
        p.quadraticCurveTo(cx - rx * 1.2, cy - ry * 0.4, cx - rx * 0.6, cy - ry * 1.16);
      });
      for (let i = 0; i < 5; i++) soft(g, cx - rx * 1.32, cy - ry * (0.7 - i * 0.36), 0.012, 0.05, i % 2 ? "#8a6a24" : "#fff0b0", 0, 0.6, 0.1);
      shape(g, c, wrap);
      within(g, wrap, () => {
        soft(g, cx - rx * 0.4, cy - ry * 0.98, rx * 0.6, ry * 0.24, c, 0.55, 0.8, -0.2);
        soft(g, cx + rx * 1.05, cy - ry * 0.6, rx * 0.7, ry * 0.7, c, -0.8, 0.8);
        folds(12, cx - rx, cy - ry * 1.1, cx + rx, cy - ry * 0.6, 0.45);
      });
      soft(g, cx - rx * 1.0, cy + ry * 0.36, 0.017, 0.021, "#e8e4dc", 0, 1);
      soft(g, cx - rx * 1.02, cy + ry * 0.33, 0.007, 0.007, "#ffffff", 0, 1);
      break;
    }
    case "wimple": {
      g.save();
      g.beginPath();
      g.rect(0, 0, 1, 2);
      g.ellipse(cx + turn * 0.012, cy + ry * 0.06, rx * 0.9, ry * 0.92, 0, 0, TAU, true);
      g.clip("evenodd");
      const veil = (p: G) => {
        p.moveTo(cx, cy - ry * 1.22);
        p.bezierCurveTo(cx + rx * 1.5, cy - ry * 1.2, cx + rx * 1.2, cy + ry * 0.7, cx + rx * 1.3, cy + ry * 1.5);
        p.lineTo(cx - rx * 1.3, cy + ry * 1.5);
        p.bezierCurveTo(cx - rx * 1.2, cy + ry * 0.7, cx - rx * 1.5, cy - ry * 1.2, cx, cy - ry * 1.22);
      };
      shape(g, c, veil);
      within(g, veil, () => {
        soft(g, cx + rx * 1.1, cy + ry * 0.2, rx * 0.8, ry * 1.6, "#4a5264", 0, 0.7);
        for (let i = 0; i < 9; i++) soft(g, cx - rx * 1.1 + i * rx * 0.28, cy + ry * 1.2, 0.01, 0.12, "#5a6274", 0, 0.5, (i - 4) * 0.08);
      });
      g.restore();
      break;
    }
    case "hennin": {
      const cone = (p: G) => {
        p.moveTo(cx - rx * 1.08, cy - ry * 0.2);
        p.lineTo(cx - rx * 1.5, cy - ry * 2.08);
        p.lineTo(cx - rx * 1.22, cy - ry * 2.1);
        p.quadraticCurveTo(cx + rx * 0.5, cy - ry * 1.3, cx + rx * 0.98, cy - ry * 0.4);
        p.quadraticCurveTo(cx, cy - ry * 0.86, cx - rx * 1.08, cy - ry * 0.2);
      };
      shape(g, c, cone);
      within(g, cone, () => {
        soft(g, cx - rx * 0.9, cy - ry * 1.1, rx * 0.3, ry * 1.2, c, 0.55, 0.8, -0.3);
        soft(g, cx + rx * 0.7, cy - ry * 0.9, rx * 0.6, ry * 0.9, c, -0.8, 0.8, -0.6);
        for (let i = 0; i < 30; i++) soft(g, cx - rx * 1.4 + rand() * rx * 2.2, cy - ry * (0.4 + rand() * 1.6), 0.006, 0.006, "#fff0b8", 0, 0.8);
      });
      g.strokeStyle = "#1a1420";
      g.lineWidth = 0.03;
      line(g, cx - rx * 1.07, cy - ry * 0.2, cx, cy - ry * 0.86, cx + rx * 0.97, cy - ry * 0.4);
      break;
    }
    case "tall": {
      const y0 = Math.max(0.02, cy - ry * 1.95);
      const pipe = (p: G) => {
        p.moveTo(cx - rx * 1.05, brim);
        p.quadraticCurveTo(cx - rx * 0.94, brim - ry * 0.6, cx - rx * 1.08, y0);
        p.quadraticCurveTo(cx, y0 - ry * 0.12, cx + rx * 1.08, y0);
        p.quadraticCurveTo(cx + rx * 0.94, brim - ry * 0.6, cx + rx * 1.05, brim);
      };
      shape(g, c, pipe);
      within(g, pipe, () => {
        soft(g, cx - rx * 0.6, brim - ry * 0.6, rx * 0.2, ry * 0.9, "#6a6878", 0, 0.8);
        soft(g, cx + rx * 0.75, brim - ry * 0.6, rx * 0.1, ry * 0.9, "#4a4858", 0, 0.6);
      });
      shape(g, "#5a1a22", (p) => p.rect(cx - rx * 1.02, brim - ry * 0.27, rx * 2.04, ry * 0.18));
      shape(g, tone(c, 0.06), (p) => p.ellipse(cx, brim, rx * 1.55, ry * 0.14, 0, 0, TAU));
      soft(g, cx - rx * 0.8, brim - ry * 0.03, rx * 0.5, ry * 0.05, "#7a7888", 0, 0.7);
      break;
    }
    case "scholar": {
      shape(g, c, (p) => {
        p.moveTo(cx - rx * 1.08, brim + ry * 0.06);
        p.quadraticCurveTo(cx, brim - ry * 0.12, cx + rx * 1.08, brim + ry * 0.06);
        p.lineTo(cx + rx * 1.0, cy - ry * 1.34);
        p.quadraticCurveTo(cx, cy - ry * 1.5, cx - rx * 1.0, cy - ry * 1.34);
      });
      soft(g, cx - rx * 0.6, cy - ry * 1.05, rx * 0.25, ry * 0.4, "#6a6a80", 0, 0.7);
      for (const s of [-1, 1]) {
        shape(g, tone(c, 0.12), (p) => p.ellipse(cx + s * rx * 1.45, brim - ry * 0.12, rx * 0.5, ry * 0.12, s * -0.12, 0, TAU));
      }
      soft(g, cx, cy - ry * 0.98, 0.016, 0.02, "#4ab08a", 0.2, 1);
      break;
    }
    case "straw": {
      const crown = (p: G) => p.ellipse(cx, cy - ry * 1.0, rx * 1.02, ry * 0.44, 0, 0, TAU);
      shape(g, c, crown);
      shape(g, tone(c, 0.05), (p) => {
        p.moveTo(cx - rx * 2.15, cy - ry * 0.68);
        p.quadraticCurveTo(cx, cy - ry * 1.36, cx + rx * 2.15, cy - ry * 0.78);
        p.quadraticCurveTo(cx, cy - ry * 0.42, cx - rx * 2.15, cy - ry * 0.68);
      });
      for (let i = 0; i < 80; i++) {
        const t = rand() * 2 - 1;
        const y = cy - ry * (0.8 + (1 - t * t) * (rand() - 0.4) * 0.4);
        g.strokeStyle = tone(c, (rand() - 0.5) * 0.9, 0.55);
        g.lineWidth = 0.005;
        line(g, cx + t * rx * 1.9, y, cx + t * rx * 1.95 + 0.01, y - 0.004, cx + t * rx * 2 + 0.03, y + 0.004);
      }
      soft(g, cx, cy - ry * 0.55, rx * 1.1, ry * 0.12, "#2a1a08", 0, 0.65);
      shape(g, "#a83a4a", (p) => {
        p.moveTo(cx - rx * 1.0, cy - ry * 0.99);
        p.quadraticCurveTo(cx, cy - ry * 1.22, cx + rx * 1.0, cy - ry * 1.02);
        p.lineTo(cx + rx * 0.98, cy - ry * 1.13);
        p.quadraticCurveTo(cx, cy - ry * 1.36, cx - rx * 0.98, cy - ry * 1.1);
      });
      break;
    }
    case "goggles": {
      const cap = (p: G) => {
        p.moveTo(cx - rx * 1.1, cy + ry * 0.32);
        p.bezierCurveTo(cx - rx * 1.34, cy - ry * 1.34, cx + rx * 1.34, cy - ry * 1.34, cx + rx * 1.1, cy + ry * 0.32);
        p.quadraticCurveTo(cx + rx * 0.9, cy - ry * 0.56, cx, cy - ry * 0.62);
        p.quadraticCurveTo(cx - rx * 0.9, cy - ry * 0.56, cx - rx * 1.1, cy + ry * 0.32);
      };
      shape(g, c, cap);
      within(g, cap, () => {
        soft(g, cx - rx * 0.5, cy - ry * 0.95, rx * 0.5, ry * 0.24, c, 0.5, 0.8, -0.3);
        soft(g, cx + rx * 1.05, cy - ry * 0.4, rx * 0.6, ry, c, -0.8, 0.8);
      });
      g.strokeStyle = "#2a1a10";
      g.lineWidth = 0.02;
      line(g, cx - rx * 1.14, cy - ry * 0.5, cx, cy - ry * 0.92, cx + rx * 1.14, cy - ry * 0.5);
      for (const s of [-1, 1]) {
        shape(g, "#c8963a", (p) => p.ellipse(cx + s * rx * 0.42, cy - ry * 0.8, rx * 0.36, ry * 0.19, s * 0.12, 0, TAU));
        shape(g, "#33505e", (p) => p.ellipse(cx + s * rx * 0.42, cy - ry * 0.8, rx * 0.27, ry * 0.135, s * 0.12, 0, TAU));
        soft(g, cx + s * rx * 0.42 - 0.014, cy - ry * 0.84, rx * 0.13, ry * 0.05, "#ffffff", 0, 0.85, -0.4);
      }
      break;
    }
    case "crown":
      shape(g, "#d8ac48", (p) => {
        p.moveTo(cx - rx * 0.86, cy - ry * 0.98);
        for (let i = 0; i <= 6; i++) p.lineTo(cx - rx * 0.92 + (i * rx * 1.84) / 6, cy - ry * (i % 2 ? 1.2 : 1.42) + Math.abs(i - 3) * 0.008);
        p.lineTo(cx + rx * 0.86, cy - ry * 0.98);
        p.quadraticCurveTo(cx, cy - ry * 1.12, cx - rx * 0.86, cy - ry * 0.98);
      });
      for (let i = 0; i <= 6; i += 2) soft(g, cx - rx * 0.92 + (i * rx * 1.84) / 6, cy - ry * 1.42 + Math.abs(i - 3) * 0.008, 0.013, 0.013, "#f4f0e8", 0, 1);
      for (let i = 0; i < 5; i++) soft(g, cx - rx * 0.66 + i * rx * 0.33, cy - ry * (1.12 - Math.abs(i - 2) * 0.02), 0.011, 0.013, i % 2 ? "#b02a3a" : "#2a5ab0", 0.15, 1);
      break;
    default:
  }
}

function owl(g: G, x: number, y: number, r: number): void {
  shape(g, "#7a5a3c", (p) => p.ellipse(x, y, r * 0.8, r * 1.25, 0, 0, TAU));
  shape(g, "#d8c4a0", (p) => p.ellipse(x, y + r * 0.25, r * 0.5, r * 0.8, 0, 0, TAU));
  for (let i = 0; i < 16; i++) soft(g, x + ((i % 4) - 1.5) * r * 0.24, y + r * (0 + Math.floor(i / 4) * 0.22), r * 0.08, r * 0.06, "#5a3e28", 0, 0.9);
  for (const s of [-1, 1]) {
    shape(g, "#e6d6b4", (p) => p.arc(x + s * r * 0.33, y - r * 0.62, r * 0.36, 0, TAU));
    shape(g, "#e8a83a", (p) => p.arc(x + s * r * 0.31, y - r * 0.62, r * 0.19, 0, TAU));
    shape(g, "#0c0808", (p) => p.arc(x + s * r * 0.29, y - r * 0.62, r * 0.11, 0, TAU));
    shape(g, "#6a4a30", (p) => {
      p.moveTo(x + s * r * 0.3, y - r * 1.05);
      p.lineTo(x + s * r * 0.75, y - r * 1.42);
      p.lineTo(x + s * r * 0.72, y - r * 0.85);
    });
  }
  shape(g, "#3a2a1a", (p) => {
    p.moveTo(x - r * 0.08, y - r * 0.55);
    p.lineTo(x + r * 0.08, y - r * 0.55);
    p.lineTo(x, y - r * 0.3);
  });
}

function skull(g: G, cx: number, cy: number, rx: number, ry: number, mid: number, eyeAt: (s: number) => number, eyeY: number, bone: string): void {
  const head = (p: G) => {
    p.moveTo(cx - rx * 0.5, cy + ry * 1.0);
    p.bezierCurveTo(cx - rx * 0.6, cy + ry * 0.5, cx - rx * 1.16, cy + ry * 0.4, cx - rx * 1.1, cy - ry * 0.3);
    p.bezierCurveTo(cx - rx * 1.05, cy - ry * 1.2, cx + rx * 1.05, cy - ry * 1.2, cx + rx * 1.1, cy - ry * 0.3);
    p.bezierCurveTo(cx + rx * 1.16, cy + ry * 0.4, cx + rx * 0.6, cy + ry * 0.5, cx + rx * 0.5, cy + ry * 1.0);
    p.quadraticCurveTo(mid, cy + ry * 1.14, cx - rx * 0.5, cy + ry * 1.0);
  };
  shape(g, bone, head);
  within(g, head, () => {
    soft(g, cx + rx * 1.0, cy + ry * 0.1, rx * 0.9, ry * 1.5, "#4a3a26", 0, 0.75);
    soft(g, mid - rx * 0.3, cy - ry * 0.55, rx * 0.6, ry * 0.32, "#ffffff", 0, 0.5);
    soft(g, cx, cy - ry * 1.05, rx * 1.2, ry * 0.36, "#4a3a26", 0, 0.5);
    for (const s of [-1, 1]) {
      shape(g, "#1a120c", (p) => p.ellipse(eyeAt(s), eyeY, rx * 0.31, ry * 0.2, s * 0.12, 0, TAU));
      soft(g, eyeAt(s) + s * rx * 0.24, cy + ry * 0.46, rx * 0.2, ry * 0.2, "#3a2a1a", 0, 0.7);
    }
    shape(g, "#1a120c", (p) => {
      p.moveTo(mid, cy + ry * 0.2);
      p.lineTo(mid + rx * 0.12, cy + ry * 0.4);
      p.lineTo(mid, cy + ry * 0.37);
      p.lineTo(mid - rx * 0.12, cy + ry * 0.4);
    });
    g.strokeStyle = "#2a1e14";
    g.lineWidth = 0.007;
    line(g, mid - rx * 0.46, cy + ry * 0.62, mid, cy + ry * 0.8, mid + rx * 0.46, cy + ry * 0.62);
    for (let i = -4; i < 5; i++) line(g, mid + i * rx * 0.1, cy + ry * (0.58 + 0.1 * (1 - (i / 4) ** 2)), mid + i * rx * 0.1, cy + ry * 0.7, mid + i * rx * 0.1, cy + ry * (0.72 + 0.12 * (1 - (i / 4) ** 2)));
  });
}

// ---- Still life with a pear ----
// (What's behind it: the kitchens.)
export function fruit(w: number, h: number): HTMLCanvasElement {
  const rand = seeded(77);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.scale(w, w);
  const H = h / w;
  backdrop(g, "dark", H, rand);
  soft(g, 0.3, H * 0.3, 0.7, 0.6, "#8a6a3a", 0, 0.5);
  // The table, with a cloth.
  const table = H * 0.72;
  g.fillStyle = "#3f2415";
  g.fillRect(0, table, 1, H - table);
  shape(g, "#d8cfbd", (p) => {
    p.moveTo(0.06, table + 0.03);
    p.lineTo(0.94, table + 0.02);
    p.lineTo(0.88, H * 0.93);
    p.quadraticCurveTo(0.7, H * 0.86, 0.52, H * 0.95);
    p.quadraticCurveTo(0.34, H * 0.87, 0.12, H * 0.94);
  });
  for (let i = 0; i < 12; i++) soft(g, 0.1 + i * 0.07, H * 0.85, 0.014, 0.13, i % 2 ? "#7a6e5c" : "#fffaf0", 0, 0.55, (i - 6) * 0.05);
  soft(g, 0.55, table + 0.09, 0.42, 0.05, "#1a0e06", 0, 0.75);
  const ball = (x: number, y: number, r: number, c: string, squash = 1) => {
    shape(g, tone(c, -0.12), (p) => p.ellipse(x, y, r, r * squash, 0, 0, TAU));
    within(g, (p) => p.ellipse(x, y, r, r * squash, 0, 0, TAU), () => {
      soft(g, x + r * 0.7, y + r * 0.6, r * 1.3, r * 1.3, c, -0.85, 0.9);
      soft(g, x - r * 0.35, y - r * 0.4, r * 0.8, r * 0.7, c, 0.42, 0.9);
      soft(g, x - r * 0.42, y - r * 0.5, r * 0.22, r * 0.16, "#ffffff", 0, 0.9, -0.6);
    });
  };
  // The fruit behind, the bowl, the fruit in front.
  ball(0.34, H * 0.5, 0.115, "#b8322c", 0.95);
  ball(0.67, H * 0.49, 0.12, "#8f3a2c", 0.95);
  ball(0.79, H * 0.555, 0.09, "#d8862a");
  for (let i = 0; i < 26; i++) {
    const [r, c] = [Math.floor(i / 5), i % 5];
    ball(0.2 + c * 0.036 + (r % 2) * 0.018 + rand() * 0.008, H * 0.56 + r * 0.036 + Math.abs(c - 2) * 0.008, 0.027, rand() < 0.5 ? "#4a2a5a" : "#5e3468");
  }
  // The pear: a waist, a stalk, a leaf. It has a knowing look about it.
  const [px, py] = [0.51, H * 0.47];
  const pear = (p: G) => {
    p.moveTo(px + 0.005, py - 0.225);
    p.bezierCurveTo(px + 0.075, py - 0.225, px + 0.062, py - 0.09, px + 0.12, py - 0.01);
    p.bezierCurveTo(px + 0.19, py + 0.1, px + 0.1, py + 0.2, px, py + 0.2);
    p.bezierCurveTo(px - 0.1, py + 0.2, px - 0.19, py + 0.1, px - 0.12, py - 0.01);
    p.bezierCurveTo(px - 0.062, py - 0.09, px - 0.065, py - 0.225, px + 0.005, py - 0.225);
  };
  shape(g, "#9fae3a", pear);
  within(g, pear, () => {
    soft(g, px + 0.14, py + 0.08, 0.16, 0.26, "#3f4a14", 0, 0.9);
    soft(g, px - 0.06, py + 0.02, 0.11, 0.15, "#e6e27a", 0, 0.9);
    soft(g, px - 0.02, py - 0.14, 0.045, 0.09, "#e0dc74", 0, 0.8);
    soft(g, px + 0.05, py + 0.06, 0.09, 0.1, "#c8642a", 0, 0.45);
    for (let i = 0; i < 70; i++) soft(g, px - 0.15 + rand() * 0.3, py - 0.2 + rand() * 0.4, 0.005, 0.005, "#6a5a1e", 0, 0.7);
    soft(g, px - 0.075, py - 0.005, 0.022, 0.034, "#ffffff", 0, 0.85, 0.3);
  });
  g.lineCap = "round";
  g.strokeStyle = "#4a3018";
  g.lineWidth = 0.014;
  line(g, px + 0.003, py - 0.22, px + 0.004, py - 0.27, px + 0.03, py - 0.3);
  shape(g, "#4f7a30", (p) => {
    p.moveTo(px + 0.02, py - 0.275);
    p.quadraticCurveTo(px + 0.09, py - 0.36, px + 0.17, py - 0.3);
    p.quadraticCurveTo(px + 0.1, py - 0.25, px + 0.02, py - 0.275);
  });
  soft(g, px + 0.08, py - 0.31, 0.05, 0.014, "#a8c860", 0, 0.8, 0.1);
  // A silver bowl.
  const bowl = (p: G) => {
    p.moveTo(0.14, H * 0.615);
    p.quadraticCurveTo(0.5, H * 0.68, 0.88, H * 0.605);
    p.bezierCurveTo(0.84, H * 0.76, 0.62, H * 0.775, 0.52, H * 0.775);
    p.bezierCurveTo(0.4, H * 0.775, 0.2, H * 0.765, 0.14, H * 0.615);
  };
  shape(g, "#8d9096", bowl);
  within(g, bowl, () => {
    soft(g, 0.3, H * 0.68, 0.16, 0.05, "#ffffff", 0, 0.9, 0.3);
    soft(g, 0.76, H * 0.7, 0.24, 0.12, "#1e2026", 0, 0.9);
    soft(g, 0.5, H * 0.76, 0.34, 0.05, "#24262c", 0, 0.8);
    soft(g, 0.5, H * 0.67, 0.1, 0.035, "#9fae3a", 0, 0.5);
    soft(g, 0.62, H * 0.665, 0.07, 0.03, "#b8322c", 0, 0.5);
    for (let i = 0; i < 15; i++) soft(g, 0.17 + i * 0.047, H * (0.646 + 0.022 * Math.sin((i / 14) * Math.PI)), 0.015, 0.008, i % 2 ? "#ffffff" : "#3a3c44", 0, 0.8);
  });
  g.strokeStyle = "#d8dade";
  g.lineWidth = 0.012;
  line(g, 0.14, H * 0.615, 0.5, H * 0.68, 0.88, H * 0.605);
  shape(g, "#6d7076", (p) => p.ellipse(0.52, H * 0.785, 0.13, 0.022, 0, 0, TAU));
  // A lemon, half peeled, and a knife.
  ball(0.24, H * 0.785, 0.066, "#e0c43a", 0.82);
  g.strokeStyle = "#f0dc7a";
  g.lineWidth = 0.022;
  line(g, 0.29, H * 0.79, 0.42, H * 0.84, 0.36, H * 0.89);
  g.strokeStyle = "#c8ccd4";
  g.lineWidth = 0.013;
  line(g, 0.66, H * 0.83, 0.74, H * 0.835, 0.84, H * 0.86);
  g.strokeStyle = "#3a2416";
  g.lineWidth = 0.02;
  line(g, 0.84, H * 0.86, 0.88, H * 0.87, 0.93, H * 0.885);
  g.setTransform(1, 0, 0, 1, 0, 0);
  brush(g, rand, 900, w * 0.02, (x, y) => (y > 0.72 ? 0.05 : Math.atan2(y - 0.52, x - 0.5) + Math.PI / 2), undefined, 0.34);
  varnish(g, 0.9);
  return canvas;
}

// ---- The tapestry behind the high table ----
// A stag and a unicorn under an oak, on a ground full of flowers. (Hung with
// `bannerMaterial` in Props.ts, so it stirs. There's a draft behind it.)
export function tapestry(w: number, h: number): HTMLCanvasElement {
  const rand = seeded(5);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.scale(w, w);
  const H = h / w;
  const GOLD = "#c9a24a";
  g.fillStyle = "#5a1c26";
  g.fillRect(0, 0, 1, H);
  soft(g, 0.5, H * 0.45, 0.7, 0.7, "#8a3038", 0, 0.6);
  // Flowers all over.
  const flower = (x: number, y: number, r: number, c: string) => {
    g.strokeStyle = "#7f9a5a";
    g.lineWidth = r * 0.3;
    line(g, x, y, x + r * 0.4, y + r * 1.5, x - r * 0.2, y + r * 2.8);
    soft(g, x - r * 0.8, y + r * 1.9, r * 0.9, r * 0.4, "#6f8f4e", 0, 1, 0.5);
    soft(g, x + r * 0.9, y + r * 1.6, r * 0.9, r * 0.4, "#6f8f4e", 0, 1, -0.5);
    for (let k = 0; k < 5; k++) shape(g, c, (p) => p.arc(x + Math.cos((k / 5) * TAU) * r * 0.62, y + Math.sin((k / 5) * TAU) * r * 0.62, r * 0.48, 0, TAU));
    shape(g, GOLD, (p) => p.arc(x, y, r * 0.34, 0, TAU));
  };
  for (let row = 0; row < 15; row++)
    for (let col = 0; col < 13; col++) flower(0.09 + (col + (row % 2) / 2) * 0.069 + rand() * 0.02, H * 0.09 + row * H * 0.06 + rand() * 0.02, 0.009 + rand() * 0.006, ["#e8d9c0", "#d08a8a", "#8aa6c4", "#e0b860"][Math.floor(rand() * 4)]);
  // The hill they stand on, and the oak.
  shape(g, "#33502f", (p) => p.ellipse(0.5, H * 0.95, 0.42, H * 0.2, 0, 0, TAU));
  for (let i = 0; i < 90; i++) {
    const a = rand() * Math.PI;
    const r = rand();
    soft(g, 0.5 + Math.cos(a) * 0.4 * r, H * 0.95 - Math.sin(a) * H * 0.19 * r, 0.014, 0.008, rand() < 0.5 ? "#6f8f4e" : "#22381f", 0, 0.9, rand());
  }
  shape(g, "#5a3a22", (p) => {
    p.moveTo(0.44, H * 0.8);
    p.quadraticCurveTo(0.475, H * 0.6, 0.46, H * 0.42);
    p.lineTo(0.54, H * 0.42);
    p.quadraticCurveTo(0.525, H * 0.6, 0.57, H * 0.8);
  });
  g.strokeStyle = "#5a3a22";
  g.lineWidth = 0.026;
  for (const [x, y] of [[0.3, 0.33], [0.7, 0.32], [0.4, 0.22], [0.61, 0.21]]) line(g, 0.5, H * 0.5, 0.5 + (x - 0.5) * 0.4, H * 0.42, x, H * y);
  for (let i = 0; i < 230; i++) {
    const a = rand() * TAU;
    const r = Math.sqrt(rand());
    const [x, y] = [0.5 + Math.cos(a) * 0.27 * r, H * 0.29 + Math.sin(a) * H * 0.155 * r];
    shape(g, ["#3f6a38", "#5a8a48", "#2f5230", "#7fa050"][Math.floor(rand() * 4)], (p) => p.ellipse(x, y, 0.02, 0.012, rand() * 3, 0, TAU));
    if (i % 16 === 0) shape(g, GOLD, (p) => p.ellipse(x, y, 0.009, 0.013, 0, 0, TAU));
  }
  // A beast on each side. (Drawn facing right; s = -1 turns it round.)
  const beast = (x: number, y: number, k: number, s: number, coat: string, horn: "antlers" | "horn") => {
    g.save();
    g.translate(x, y);
    g.scale(k * s, k);
    const dark = tone(coat, -0.45);
    g.strokeStyle = dark;
    g.lineWidth = 0.075;
    for (const [a, b, c, d] of [[-0.3, 0.1, -0.36, 0.62], [0.24, 0.12, 0.3, 0.6]]) line(g, a, b, (a + c) / 2 - 0.05, (b + d) / 2, c, d);
    shape(g, coat, (p) => {
      p.moveTo(-0.46, -0.12);
      p.bezierCurveTo(-0.3, -0.26, 0.1, -0.16, 0.24, -0.24);
      p.bezierCurveTo(0.34, -0.36, 0.36, -0.52, 0.42, -0.64);
      p.lineTo(0.66, -0.56);
      p.quadraticCurveTo(0.7, -0.5, 0.62, -0.47);
      p.lineTo(0.52, -0.46);
      p.bezierCurveTo(0.48, -0.26, 0.46, -0.06, 0.32, 0.1);
      p.bezierCurveTo(0.1, 0.2, -0.16, 0.12, -0.24, 0.14);
      p.bezierCurveTo(-0.42, 0.18, -0.54, 0.04, -0.46, -0.12);
    });
    g.strokeStyle = coat;
    g.lineWidth = 0.075;
    line(g, -0.38, 0.06, -0.52, 0.3, -0.44, 0.62);
    line(g, 0.28, 0.02, 0.42, 0.2, 0.52, 0.42);
    shape(g, coat, (p) => p.ellipse(0.41, -0.66, 0.035, 0.08, -0.5, 0, TAU));
    shape(g, "#1a100c", (p) => p.arc(0.52, -0.56, 0.016, 0, TAU));
    g.strokeStyle = horn === "horn" ? "#f0e2b8" : "#d8c090";
    g.lineWidth = 0.028;
    if (horn === "horn") {
      line(g, 0.5, -0.62, 0.62, -0.84, 0.74, -1.04);
      g.strokeStyle = GOLD;
      g.lineWidth = 0.05;
      for (let i = 0; i < 6; i++) line(g, 0.34 - i * 0.035, -0.6 + i * 0.075, 0.2 - i * 0.03, -0.56 + i * 0.08, 0.2 - i * 0.04, -0.46 + i * 0.08); // its mane
      line(g, -0.48, -0.08, -0.72, 0.05, -0.62, 0.36);
      g.fillStyle = GOLD;
      g.fillRect(0.3, -0.36, 0.17, 0.045);
    } else {
      for (const t of [-1, 1]) {
        line(g, 0.45, -0.66, 0.4 + t * 0.12, -0.9, 0.46 + t * 0.2, -1.1);
        for (const [a, b] of [[0.07, -0.82], [0.12, -0.94]]) line(g, 0.42 + t * a, b, 0.5 + t * a, b - 0.06, 0.52 + t * a * 0.8, b - 0.15);
      }
      shape(g, "#f0e2d0", (p) => p.ellipse(-0.48, -0.02, 0.035, 0.07, 0.3, 0, TAU));
    }
    g.restore();
  };
  beast(0.255, H * 0.72, 0.27, 1, "#a8683a", "antlers");
  beast(0.745, H * 0.72, 0.27, -1, "#efe6d6", "horn");
  // Moon, sun, stars.
  shape(g, "#e8dcb8", (p) => {
    p.arc(0.19, H * 0.2, 0.05, 0.6, 5.2);
    p.arc(0.21, H * 0.195, 0.04, 5.0, 0.8, true);
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    g.strokeStyle = GOLD;
    g.lineWidth = 0.008;
    line(g, 0.81 + Math.cos(a) * 0.045, H * 0.2 + Math.sin(a) * 0.045, 0.81 + Math.cos(a + 0.1) * 0.06, H * 0.2 + Math.sin(a + 0.1) * 0.06, 0.81 + Math.cos(a) * (i % 2 ? 0.07 : 0.085), H * 0.2 + Math.sin(a) * (i % 2 ? 0.07 : 0.085));
  }
  shape(g, "#e8c060", (p) => p.arc(0.81, H * 0.2, 0.042, 0, TAU));
  // The border: blue, with oak leaves winding along it, between gold lines.
  const edge = 0.075;
  g.fillStyle = "#1f3450";
  for (const [x, y, wide, high] of [[0, 0, 1, edge], [0, H - edge, 1, edge], [0, 0, edge, H], [1 - edge, 0, edge, H]]) g.fillRect(x, y, wide, high);
  g.strokeStyle = GOLD;
  g.lineWidth = 0.01;
  g.strokeRect(0.006, 0.006, 0.988, H - 0.012);
  g.strokeRect(edge, edge, 1 - 2 * edge, H - 2 * edge);
  const leaf = (x: number, y: number, a: number, i: number) => {
    soft(g, x, y, 0.024, 0.013, i % 2 ? "#7f9a5a" : "#b8a050", 0, 1, a);
    if (i % 3 === 0) shape(g, "#c04a48", (p) => p.arc(x + Math.cos(a + 1.5) * 0.017, y + Math.sin(a + 1.5) * 0.017, 0.007, 0, TAU));
  };
  for (let i = 0; i < 26; i++) for (const y of [edge / 2, H - edge / 2]) leaf(0.03 + i * 0.0378, y + Math.sin(i * 1.3) * 0.012, i % 2 ? 0.7 : -0.7, i);
  for (let i = 1; i < Math.round(H * 25); i++) for (const x of [edge / 2, 1 - edge / 2]) leaf(x + Math.sin(i * 1.3) * 0.012, 0.03 + i * 0.039, i % 2 ? 0.9 : -0.6, i + 1);
  // It's woven: every pixel is a stitch, and stitches run in rows.
  g.setTransform(1, 0, 0, 1, 0, 0);
  const px = g.getImageData(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 4;
      const k = (y % 3 === 2 ? 0.76 : 1) * ((x + Math.floor(y / 3)) % 4 === 0 ? 0.86 : 1) * (0.93 + rand() * 0.14);
      for (let c = 0; c < 3; c++) px.data[at + c] = Math.min(255, px.data[at + c] * k);
    }
  }
  g.putImageData(px, 0, 0);
  // Folds.
  for (let i = 0; i < 7; i++) {
    const f = g.createLinearGradient((w * i) / 7, 0, (w * (i + 1)) / 7, 0);
    f.addColorStop(0, "rgba(0,0,0,0.2)");
    f.addColorStop(0.5, "rgba(255,240,210,0.07)");
    f.addColorStop(1, "rgba(0,0,0,0.2)");
    g.fillStyle = f;
    g.fillRect((w * i) / 7, 0, w / 7, h);
  }
  return canvas;
}
