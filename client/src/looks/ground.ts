// What a Call of Duty map is made of at a spot: for how a footstep sounds,
// what flies off where a bullet lands, and what lies about there.

import type { SolidMap } from "../../../shared/src/levels/solidMap.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";

export type Stuff = "stone" | "plaster" | "brick" | "wood" | "metal" | "dirt" | "sand" | "grass" | "gravel" | "snow" | "cloth" | "glass";

const KINDS: [RegExp, Stuff][] = [
  [/^brick/, "brick"],
  [/^plaster|^paint(Peel)?$/, "plaster"],
  [/^(boards|beam|planks|painted|doorWood|bark|roofWood)/, "wood"],
  [/^(rust|iron|tin|shutter|treadPlate|metal|ribs)/, "metal"],
  [/^(dust|dirt|mud|earth$)/, "dirt"],
  [/^sand/, "sand"],
  [/^(grass|earthGreen|leaves|hay)/, "grass"],
  [/^(gravel|stones|debris|rubble)/, "gravel"],
  [/^snow/, "snow"],
  [/^(sack|cloth|carpet)/, "cloth"],
  [/^glass/, "glass"],
];
export function stuffOf(photo: string | undefined): Stuff {
  const name = photo?.replace("*", "") ?? "";
  for (const [is, stuff] of KINDS) if (is.test(name)) return stuff;
  return "stone";
}

// The first thing between two points: where, which way it faces (roughly), and
// what it's made of.
export type Touch = { at: Vec3; t: number; stuff: Stuff; color: string };
export function touch(map: SolidMap, from: Vec3, to: Vec3): Touch | null {
  const t = map.hit(from, to);
  if (t === null) return null;
  const at: Vec3 = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t];
  const p = map.head.palette[map.touchedColor];
  return { at, t, stuff: stuffOf(p?.[3]), color: p?.[0] ?? "#8a8480" };
}

// Which way the surface faces where a line from `from` along `dir` first
// touches something: from two more lines right next to it.
export function facing(map: SolidMap, from: Vec3, dir: Vec3, reach: number): Vec3 | null {
  const l = Math.hypot(...dir) || 1;
  const d = dir.map((v) => v / l) as Vec3;
  const side = Math.abs(d[1]) < 0.9 ? [-d[2], 0, d[0]] : [1, 0, 0];
  const sl = Math.hypot(...side);
  const s = side.map((v) => (v / sl) * 0.03) as Vec3;
  const u = [(d[1] * s[2] - d[2] * s[1]), (d[2] * s[0] - d[0] * s[2]), (d[0] * s[1] - d[1] * s[0])] as Vec3;
  const spot = (o: Vec3): Vec3 | null => {
    const a: Vec3 = [from[0] + o[0], from[1] + o[1], from[2] + o[2]];
    const t = map.hit(a, [a[0] + d[0] * reach, a[1] + d[1] * reach, a[2] + d[2] * reach]);
    return t === null ? null : [a[0] + d[0] * reach * t, a[1] + d[1] * reach * t, a[2] + d[2] * reach * t];
  };
  const [p, q, r] = [spot([0, 0, 0]), spot(s), spot(u)];
  if (!p || !q || !r) return null;
  const [a, b] = [[q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]];
  const n: Vec3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nl = Math.hypot(...n);
  if (nl < 1e-9) return null;
  const k = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] > 0 ? -1 : 1) / nl;
  return [n[0] * k, n[1] * k, n[2] * k];
}
