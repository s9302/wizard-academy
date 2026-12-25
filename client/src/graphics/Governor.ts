// Keeps the game smooth by drawing fewer pixels when the graphics card can't
// keep up, and more again when it can. (Text and menus stay sharp: they're
// not part of the 3D picture.)
//
// It watches how long frames take. If they're slow it lowers the resolution
// a step and looks again. If that didn't help, the pixels weren't the
// problem (a busy processor, a battery saver holding the screen to 30), so
// it puts them back and leaves it alone for a while.

const WINDOW = 40; // frames averaged at a time
const SLOW_MS = 20.5; // slower than about 49 a second: act
const FAST_MS = 17.6; // about 57 a second or better: room to spare
const LOWEST = 0.5;

export class Governor {
  scale = 1; // share of full resolution, per side
  private sum = 0;
  private n = 0;
  private slow = 0; // slow windows in a row
  private fast = 0;
  private patience = 6; // fast windows to wait before trying more pixels
  private rest = 2; // windows to ignore (just started or just changed)
  private trial: { was: number; ms: number } | null = null; // did the last step down help?
  private raised = false;
  private apply: () => void;

  constructor(apply: () => void) {
    this.apply = apply;
  }

  frame(ms: number): void {
    if (ms > 250) return; // the tab was hidden, or a one-off hitch
    this.sum += ms;
    if (++this.n < WINDOW) return;
    const average = this.sum / this.n;
    this.sum = this.n = 0;
    if (this.rest > 0) {
      this.rest--;
      return;
    }
    if (this.trial) {
      const { was, ms: before } = this.trial;
      this.trial = null;
      if (average > before * 0.95 && average > SLOW_MS) {
        this.set(was);
        this.rest = 30; // about half a minute
        return;
      }
    }
    if (average > SLOW_MS) {
      this.fast = 0;
      if (++this.slow < 2 || this.scale <= LOWEST) return;
      this.slow = 0;
      this.trial = { was: this.scale, ms: average };
      if (this.raised) this.patience = Math.min(60, this.patience * 2); // going up was a mistake: wait longer next time
      this.raised = false;
      // A big step when it's far off, a small one when it's close.
      this.set(Math.max(LOWEST, this.scale * (average > 33 ? 0.72 : 0.86)));
    } else {
      this.slow = 0;
      if (average > FAST_MS || this.scale >= 1) {
        this.fast = 0;
        return;
      }
      if (++this.fast < this.patience) return;
      this.fast = 0;
      this.raised = true;
      this.set(Math.min(1, this.scale * 1.12));
    }
  }
  private set(scale: number): void {
    if (scale === this.scale) return;
    this.scale = scale;
    this.rest = 1;
    this.apply();
  }
}

// ---- What's drawing the game ----

let card: string | null = null;

// The graphics card's name as the browser gives it, shortened.
export function graphicsCard(): string {
  if (card !== null) return card;
  card = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return (card = "none");
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    // "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)"
    card = name
      .replace(/^ANGLE \([^,]*, (.*), [^,]*\)$/, "$1")
      .replace(/ \(0x[0-9a-f]+\)| Direct3D.*$| vs_\d.*$|, or similar$/gi, "")
      .trim();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    // no name to show
  }
  return card;
}

// Is the browser drawing on the processor instead of a graphics card?
export const softwareDrawn = (): boolean => /swiftshader|llvmpipe|softpipe|software|basic render|^none$/i.test(graphicsCard());
