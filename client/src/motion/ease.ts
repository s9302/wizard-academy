// Small helpers for everything that moves smoothly.

export const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
export const mix = (a: number, b: number, k: number): number => a + (b - a) * k;

// 0..1, slowly in and slowly out.
export const smooth = (k: number): number => {
  const t = clamp(k, 0, 1);
  return t * t * (3 - 2 * t);
};

// An angle, as -PI..PI.
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

// How much of the way to close this frame, for something that keeps closing in
// at `rate`: the same whether frames are long or short.
export const easing = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

// One frame of a move that sets off gently and arrives gently, however long
// the frame was: where it is then, and how fast it goes.
export const glide = (x: number, v: number, goal: number, rate: number, dt: number): [number, number] => {
  const off = x - goal;
  const push = v + off * rate;
  const k = Math.exp(-rate * dt);
  return [goal + (off + push * dt) * k, (v - push * rate * dt) * k];
};

// A value read off a line drawn through points.
export const table = (points: [number, number][]) => (at: number): number => {
  if (at <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (at <= x1) return y0 + ((y1 - y0) * (at - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
};

// Pulled back to where it belongs, going a little too far first. stiff: how
// hard it's pulled; damp: how soon it settles.
export class Spring {
  x = 0;
  v = 0;
  private stiff: number;
  private damp: number;

  constructor(stiff: number, damp: number) {
    this.stiff = stiff;
    this.damp = damp;
  }

  // (In small steps: it would shake itself apart at a low frame rate.)
  step(goal: number, dt: number): number {
    for (let left = dt; left > 1e-6; left -= 1 / 90) {
      const h = Math.min(left, 1 / 90);
      this.v += ((goal - this.x) * this.stiff - this.v * this.damp) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}
