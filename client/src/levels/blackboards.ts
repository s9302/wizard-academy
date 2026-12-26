// What's written on the classrooms' blackboards, in chalk.

type Chalk = CanvasRenderingContext2D;
type Board = { title: string; lines: string[]; last?: string; draw: (g: Chalk) => void }; // draw: in a square of 100 x 100

const line = (g: Chalk, ...p: number[]) => {
  g.beginPath();
  for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.stroke();
};
const ring = (g: Chalk, x: number, y: number, r: number, from = 0, to = Math.PI * 2) => {
  g.beginPath();
  g.arc(x, y, r, from, to);
  g.stroke();
};
const arrow = (g: Chalk, x0: number, y0: number, x1: number, y1: number) => {
  const a = Math.atan2(y1 - y0, x1 - x0);
  line(g, x0, y0, x1, y1);
  line(g, x1 - 8 * Math.cos(a - 0.5), y1 - 8 * Math.sin(a - 0.5), x1, y1, x1 - 8 * Math.cos(a + 0.5), y1 - 8 * Math.sin(a + 0.5));
};

const BOARDS: Record<string, Board> = {
  charms: {
    title: "Making things float",
    lines: ["1. Swish. THEN flick.", "2. NOT the other way round.", "3. Say it clearly. \"Leviosa\", not \"Levio-SAR\".", "4. Eyebrows: keep them back."],
    last: "The ceiling is not a desk.",
    draw: (g) => {
      // The way the wand goes, and a feather.
      g.beginPath();
      g.moveTo(6, 40);
      g.bezierCurveTo(24, 78, 50, 78, 62, 40);
      g.stroke();
      arrow(g, 62, 40, 84, 66);
      g.beginPath();
      g.moveTo(30, 30);
      g.quadraticCurveTo(52, 2, 80, 8);
      g.quadraticCurveTo(66, 30, 30, 30);
      g.stroke();
      line(g, 22, 34, 80, 8);
    },
  },
  potions: {
    title: "Today: Draught of Swiftness",
    lines: ["1. Three sprigs of windleaf. Chop, don't tear.", "2. Stir x7, then ONCE the other way.", "3. The feather goes in LAST. Not first.", "4. Simmer until it hums a low C."],
    last: "NO EXPLODING.",
    draw: (g) => {
      // A cauldron on its feet, and what comes out of it.
      ring(g, 50, 54, 32, 0, Math.PI);
      line(g, 12, 54, 88, 54);
      line(g, 28, 78, 22, 92);
      line(g, 72, 78, 78, 92);
      for (const [x, y, r] of [[36, 42, 5], [52, 32, 7], [66, 40, 4], [46, 14, 4], [62, 12, 6]]) ring(g, x, y, r);
    },
  },
  defence: {
    title: "Today: the Boggart",
    lines: ["It turns into whatever you fear most.", "What finishes it is LAUGHTER.", "1. Picture the thing. 2. Make it silly.", "3. Wand up: \"Riddikulus!\""],
    last: "Homework: be less afraid. (Two pages.)",
    draw: (g) => {
      // A spider on roller skates.
      ring(g, 50, 44, 17);
      ring(g, 50, 24, 9);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const y = 34 + i * 7;
        line(g, 50 + s * 15, y, 50 + s * (32 + i * 2), y - 12 + i * 6, 50 + s * (38 + i * 1.5), 78);
      }
      for (const x of [11, 17, 83, 89]) ring(g, x, 83, 3.4);
      ring(g, 46, 22, 1.6);
      ring(g, 54, 22, 1.6);
    },
  },
  transfiguration: {
    title: "Tortoise into teapot",
    lines: ["Tortoise + intention = teapot", "Common faults: it still has legs;", "the spout breathes; willow-pattern shell.", "If it asks for lettuce, start again."],
    last: "You WILL turn it back afterwards.",
    draw: (g) => {
      ring(g, 26, 34, 18, Math.PI, 0);
      line(g, 6, 34, 48, 34);
      ring(g, 52, 31, 5);
      for (const x of [14, 36]) line(g, x, 34, x - 2, 44);
      arrow(g, 34, 52, 52, 62);
      ring(g, 70, 76, 16);
      line(g, 86, 74, 97, 64);
      ring(g, 53, 76, 8, Math.PI / 2, -Math.PI / 2);
      line(g, 62, 61, 78, 61);
      ring(g, 70, 57, 3);
    },
  },
  history: {
    title: "The Goblin Riots, part 41 of 67",
    lines: ["1612: a riot. 1613: a quieter riot.", "1614: a committee. 1615: riots about it.", "Urg the Unclean, Bodrod the Bearded,", "and Eargit the Ugly (no relation)."],
    last: "The exam covers ALL of it.",
    draw: (g) => {
      // The years, and how much riot there was in each.
      line(g, 8, 8, 8, 88, 96, 88);
      line(g, 8, 74, 22, 40, 34, 66, 46, 60, 58, 22, 70, 50, 82, 14, 94, 30);
      ring(g, 82, 14, 4);
    },
  },
  runes: {
    title: "Read from the stone",
    lines: ["The first row says \"beware\".", "The second row says of what.", "The third row is a recipe for soup.", "Nobody knows how they're connected."],
    last: "Whisper, if you must read it.",
    draw: (g) => {
      const R = [[0, 0, 0, 40, 16, 32], [0, 40, 0, 0, 14, 10, 0, 20], [8, 0, 8, 40], [0, 0, 16, 40], [14, 0, 0, 20, 14, 40], [0, 40, 0, 0, 16, 14, 16, 40]];
      R.forEach((p, i) => {
        const [x, y] = [8 + (i % 3) * 30, 2 + Math.floor(i / 3) * 50];
        line(g, ...p.map((v, k) => v + (k % 2 ? y : x)));
      });
      line(g, 60, 12, 76, 0);
      line(g, 60, 0, 76, 12);
      line(g, 38, 40, 54, 0);
    },
  },
  arithmancy: {
    title: "Your name, in numbers",
    lines: ["A=1  B=2 ... I=9, then begin again.", "Add them up. Add THOSE up.", "Seven is the most magical number.", "Eight is only seven, showing off."],
    last: "If you get 13, check it. Then sit down.",
    draw: (g) => {
      // A square whose rows, columns and diagonals all come to fifteen.
      g.font = "bold 24px Georgia, serif";
      [2, 7, 6, 9, 5, 1, 4, 3, 8].forEach((n, i) => g.fillText(String(n), 14 + (i % 3) * 30, 6 + Math.floor(i / 3) * 30));
      for (const k of [0, 30, 60, 90]) {
        line(g, 5 + k, 2, 5 + k, 92);
        line(g, 5, 2 + k, 95, 2 + k);
      }
    },
  },
  muggles: {
    title: "How do they manage?",
    lines: ["Eckeltricity: comes out of the wall.", "Do NOT look for it in the wall.", "The plug: three legs, no face.", "Post: one man, no owl. Brave."],
    last: "The rubber duck: function STILL unknown.",
    draw: (g) => {
      g.strokeRect(6, 12, 34, 38);
      for (const [x, y] of [[23, 20], [14, 36], [32, 36]]) g.strokeRect(x - 2, y, 4, 7);
      // The duck.
      ring(g, 70, 46, 9);
      g.beginPath();
      g.moveTo(63, 53);
      g.quadraticCurveTo(50, 54, 44, 62);
      g.quadraticCurveTo(50, 84, 70, 82);
      g.quadraticCurveTo(90, 80, 78, 52);
      g.stroke();
      line(g, 78, 43, 88, 46, 78, 49);
      ring(g, 72, 43, 1.4);
    },
  },
};

// Writes a board on a canvas W x H.
export function chalkBoard(g: Chalk, what: string, W: number, H: number, rand: () => number): void {
  const b = BOARDS[what];
  if (!b) throw new Error(`no blackboard called ${what}`);
  g.fillStyle = "#1f3a2c";
  g.fillRect(0, 0, W, H);
  // Yesterday's lesson, wiped with a sleeve.
  g.fillStyle = "rgba(255,255,255,0.035)";
  for (let i = 0; i < 50; i++) g.fillRect(rand() * W * 0.9, rand() * H, W * (0.06 + rand() * 0.14), H * (0.015 + rand() * 0.03));
  g.fillStyle = g.strokeStyle = "rgba(240,240,230,0.88)";
  g.lineCap = g.lineJoin = "round";
  g.textBaseline = "top";
  const s = H / 256;
  g.font = `italic bold ${25 * s}px Georgia, serif`;
  g.fillText(b.title, 20 * s, 15 * s);
  g.lineWidth = 2 * s;
  line(g, 20 * s, 48 * s, 20 * s + Math.min(W * 0.6, g.measureText(b.title).width), 46 * s);
  g.font = `${17.5 * s}px Georgia, serif`;
  b.lines.forEach((t, i) => g.fillText(t, 24 * s, (62 + i * 32) * s));
  if (b.last) {
    g.font = `italic ${17.5 * s}px Georgia, serif`;
    g.fillStyle = "rgba(255,226,150,0.9)";
    g.fillText(b.last, 24 * s, H - 40 * s);
    g.fillStyle = "rgba(240,240,230,0.88)";
  }
  g.save();
  g.translate(W - 122 * s, H * 0.34);
  g.scale(s, s);
  g.lineWidth = 2.2;
  b.draw(g);
  g.restore();
}
