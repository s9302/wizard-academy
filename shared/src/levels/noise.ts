// Smooth steps and random hills, the same on every computer: the country round a
// map (client/src/levels/landforms.ts) and the Forbidden Forest are made of them.

export const ramp = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Smooth random hills, -1..1 (Perlin's gradient noise).
export function bumps(x: number, z: number): number {
  const [i, k] = [Math.floor(x), Math.floor(z)];
  const [u, v] = [x - i, z - k];
  const slope = (a: number, b: number): number => {
    let h = (Math.imul(i + a, 374761393) + Math.imul(k + b, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const turn = (((h ^ (h >>> 16)) >>> 0) / 4294967296) * Math.PI * 2;
    return Math.cos(turn) * (u - a) + Math.sin(turn) * (v - b);
  };
  const [s, t] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)];
  const top = slope(0, 0) + (slope(1, 0) - slope(0, 0)) * s;
  return (top + (slope(0, 1) + (slope(1, 1) - slope(0, 1)) * s - top) * t) * 1.5;
}
export function rolling(x: number, z: number, octaves: number): number {
  let [sum, size, k] = [0, 1, 1];
  for (let i = 0; i < octaves; i++) {
    sum += bumps(x * k + i * 17.3, z * k - i * 9.1) * size;
    size *= 0.5;
    k *= 2.03;
  }
  return sum;
}
