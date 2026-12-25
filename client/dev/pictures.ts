// Every painting in the academy, side by side (dev server only):
// /dev/pictures.html?what=portraits (or fruit, tapestry...)

import * as oils from "../src/levels/oils.ts";

const ask = new URLSearchParams(location.search);
const what = ask.get("what") ?? "portraits";
const t0 = performance.now();
if (what === "portraits") {
  const [w, h] = [Number(ask.get("w") ?? 160), Number(ask.get("h") ?? 208)];
  const only = ask.get("only")?.split(",").map(Number);
  const gazes = (ask.get("gaze") ?? "ahead").split(",") as oils.Gaze[];
  for (let i = 0; i < oils.SITTERS.length; i++) {
    if (only && !only.includes(i)) continue;
    const p = oils.portrait(i, w, h);
    for (const gaze of gazes) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const g = c.getContext("2d")!;
      g.drawImage(p.canvas, 0, 0);
      p.eyes(g, 0, 0, gaze);
      document.body.appendChild(c);
    }
  }
} else document.body.appendChild((oils as unknown as Record<string, (w: number, h: number) => HTMLCanvasElement>)[what](Number(ask.get("w") ?? 512), Number(ask.get("h") ?? 640)));
(window as unknown as { ready: number }).ready = performance.now() - t0;
