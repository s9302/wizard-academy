// Gets one of the modern look's textures ready for the graphics card: fetches
// the picture, makes its smaller versions, and packs them the way graphics
// cards read directly ("block compression": 4 x 4 pixels in 8 or 16 bytes).
//
// Game-dev note: a 2048 x 2048 picture takes 16 MB on the card as it is, and 2
// like this. A map has dozens, so it's what makes them fit. Files packed like
// this beforehand would be several times as big to download as a WebP.

export type TileJob = { id: number; url: string; size: number; kind: "color" | "normal" | "raw" };
export type TileDone = { id: number; levels: Uint8Array[] } | { id: number; error: string };

// Half as wide and high: the mean of each four pixels.
function half(from: Uint8Array | Uint8ClampedArray, size: number): Uint8Array {
  const n = size >> 1;
  const to = new Uint8Array(n * n * 4);
  const row = size * 4;
  for (let y = 0, o = 0; y < n; y++) {
    for (let x = 0, i = y * 2 * row; x < n; x++, i += 8, o += 4) {
      to[o] = (from[i] + from[i + 4] + from[i + row] + from[i + row + 4] + 2) >> 2;
      to[o + 1] = (from[i + 1] + from[i + 5] + from[i + row + 1] + from[i + row + 5] + 2) >> 2;
      to[o + 2] = (from[i + 2] + from[i + 6] + from[i + row + 2] + from[i + row + 6] + 2) >> 2;
      to[o + 3] = 255;
    }
  }
  return to;
}

// BC1: two colors (5, 6 and 5 bits), and for each pixel where between them it is.
function packColor(p: Uint8Array | Uint8ClampedArray, size: number): Uint8Array {
  const blocks = Math.max(1, size >> 2);
  const out = new Uint8Array(blocks * blocks * 8);
  const row = size * 4;
  const at = new Int32Array(16);
  for (let by = 0, o = 0; by < blocks; by++) {
    for (let bx = 0; bx < blocks; bx++, o += 8) {
      let r0 = 255, g0 = 255, b0 = 255, r1 = 0, g1 = 0, b1 = 0, rs = 0, gs = 0, bs = 0;
      for (let k = 0; k < 16; k++) {
        const i = (at[k] = Math.min(size - 1, by * 4 + (k >> 2)) * row + Math.min(size - 1, bx * 4 + (k & 3)) * 4);
        const r = p[i], g = p[i + 1], b = p[i + 2];
        if (r < r0) r0 = r;
        if (r > r1) r1 = r;
        if (g < g0) g0 = g;
        if (g > g1) g1 = g;
        if (b < b0) b0 = b;
        if (b > b1) b1 = b;
        rs += r;
        gs += g;
        bs += b;
      }
      // Which corners of that box of colors to join: does red rise with green? Blue?
      let rg = 0, bg = 0;
      for (let k = 0; k < 16; k++) {
        const i = at[k];
        const g = p[i + 1] * 16 - gs;
        rg += (p[i] * 16 - rs) * g;
        bg += (p[i + 2] * 16 - bs) * g;
      }
      // (A little inside the box: most pixels aren't at its very corners.)
      const ri = (r1 - r0) >> 4, gi = (g1 - g0) >> 4, bi = (b1 - b0) >> 4;
      r0 += ri;
      r1 -= ri;
      g0 += gi;
      g1 -= gi;
      b0 += bi;
      b1 -= bi;
      if (rg < 0) [r0, r1] = [r1, r0];
      if (bg < 0) [b0, b1] = [b1, b0];
      let hi = (((r1 * 31 + 127) / 255) << 11) | (((g1 * 63 + 127) / 255) << 5) | ((b1 * 31 + 127) / 255);
      let lo = (((r0 * 31 + 127) / 255) << 11) | (((g0 * 63 + 127) / 255) << 5) | ((b0 * 31 + 127) / 255);
      if (hi < lo) {
        [hi, lo] = [lo, hi];
        [r0, r1, g0, g1, b0, b1] = [r1, r0, g1, g0, b1, b0];
      }
      out[o] = hi & 255;
      out[o + 1] = hi >> 8;
      out[o + 2] = lo & 255;
      out[o + 3] = lo >> 8;
      if (hi === lo) continue; // (all the first color)
      const dr = r1 - r0, dg = g1 - g0, db = b1 - b0;
      const k3 = 3 / (dr * dr + dg * dg + db * db || 1);
      for (let k = 0; k < 16; k++) {
        const i = at[k];
        const t = ((p[i] - r0) * dr + (p[i + 1] - g0) * dg + (p[i + 2] - b0) * db) * k3;
        const code = t > 2.5 ? 0 : t > 1.5 ? 2 : t > 0.5 ? 3 : 1;
        out[o + 4 + (k >> 2)] |= code << ((k & 3) * 2);
      }
    }
  }
  return out;
}

// BC5: red and green on their own, eight steps each between two values.
function packNormal(p: Uint8Array | Uint8ClampedArray, size: number): Uint8Array {
  const blocks = Math.max(1, size >> 2);
  const out = new Uint8Array(blocks * blocks * 16);
  const row = size * 4;
  for (let by = 0, o = 0; by < blocks; by++) {
    for (let bx = 0; bx < blocks; bx++) {
      for (let c = 0; c < 2; c++, o += 8) {
        let lo = 255, hi = 0;
        for (let k = 0; k < 16; k++) {
          const v = p[Math.min(size - 1, by * 4 + (k >> 2)) * row + Math.min(size - 1, bx * 4 + (k & 3)) * 4 + c];
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        out[o] = hi;
        out[o + 1] = lo;
        if (hi === lo) continue;
        const scale = 7 / (hi - lo);
        let bits = 0, n = 0, to = o + 2;
        for (let k = 0; k < 16; k++) {
          const v = p[Math.min(size - 1, by * 4 + (k >> 2)) * row + Math.min(size - 1, bx * 4 + (k & 3)) * 4 + c];
          const t = 7 - Math.round((v - lo) * scale); // 0: hi .. 7: lo
          bits |= (t === 0 ? 0 : t === 7 ? 1 : t + 1) << n;
          n += 3;
          while (n >= 8) {
            out[to++] = bits & 255;
            bits >>= 8;
            n -= 8;
          }
        }
      }
    }
  }
  return out;
}

self.onmessage = async (e: MessageEvent<TileJob>) => {
  const { id, url, size, kind } = e.data;
  const reply = (m: TileDone, give: Transferable[] = []) => (self as unknown as Worker).postMessage(m, give);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const image = await createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(image, 0, 0, size, size);
    image.close();
    let pixels: Uint8Array | Uint8ClampedArray = ctx.getImageData(0, 0, size, size).data;
    const levels: Uint8Array[] = [];
    for (let s = size; ; s >>= 1) {
      levels.push(kind === "raw" ? new Uint8Array(pixels) : kind === "normal" ? packNormal(pixels, s) : packColor(pixels, s));
      if (s === 1) break;
      pixels = half(pixels, s);
    }
    reply({ id, levels }, levels.map((l) => l.buffer as ArrayBuffer));
  } catch (err) {
    reply({ id, error: String(err) });
  }
};
