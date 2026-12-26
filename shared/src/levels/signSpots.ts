// Where a label's stone tablet goes: on the nearest flat, empty piece of wall
// (usually over the door it names), or, where a label says so, on a stone
// standing on the ground. Worked out from the level's blocks, so a sign
// follows its wall when a room changes. client/scripts/signs-check.ts tells
// you when a sign has no wall to go on.

import { segmentHitsBox } from "./geometry.ts";
import type { Vec3 } from "../protocol.ts";
import type { Box, Label } from "./types.ts";

export const TABLET_THICK = 0.14; // how far a tablet stands out from its wall, meters
const REACH = 3.6; // how far from the label its wall may be
const FLAT = 0.06; // how uneven a wall may be behind a tablet

// How far to one side and up it may be from straight behind the label, best
// first (that's where the door is).
const SHIFTS: [number, number, number][] = [];
for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) SHIFTS.push([i * 0.2, j * 0.15, Math.abs(i * 0.2) * 1.6 + Math.abs(j * 0.15) * 0.9]);
SHIFTS.sort((a, b) => a[2] - b[2]);

// pos: the middle of the tablet's back, on the wall (or, standing, the middle
// of the stone's foot); yaw: the way it faces, (sin yaw, cos yaw).
export type SignSpot = { pos: Vec3; yaw: number; standing?: boolean };

// A tablet's height for its width.
export const tabletHeight = (width: number, subtitle: boolean): number => width * (subtitle ? 0.36 : 0.25);
export const labelWidth = (l: Label): number => l.width ?? (l.stands ? 1.7 : 3);

// Does the box come within this many meters (east-west, up and down, and
// north-south) of p?
function inReach(b: Box, p: Vec3, wide: number, high: number, deep = wide): boolean {
  const all = b.rot ? Math.hypot(...b.size) : 0;
  return Math.abs(b.pos[0] - p[0]) <= wide + (all || b.size[0]) / 2 && Math.abs(b.pos[2] - p[2]) <= deep + (all || b.size[2]) / 2 && Math.abs(b.pos[1] - p[1]) <= high + (all || b.size[1]) / 2;
}

export function signSpot(label: Label, all: Box[]): SignSpot | null {
  const [x, y, z] = label.pos;
  if (label.stands) return { pos: label.pos, yaw: label.yaw ?? 0, standing: true };
  const w = labelWidth(label) + 0.24;
  const h = tabletHeight(labelWidth(label), true) + 0.2;
    const near = all.filter((b) => !b.clear && inReach(b, label.pos, REACH + 0.1 + w / 2 + 1.6, h / 2 + 1.3));
  let best: SignSpot | null = null;
  let least = Infinity;
  for (const yaw of label.yaw !== undefined ? [label.yaw] : [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)]; // out of the wall
    const [rx, rz] = [fz, -fx]; // along it
    // (Only what's behind it, not what's in front.)
    const boxes = near.filter((b) => inReach(b, [x - (fx * REACH) / 2, y, z - (fz * REACH) / 2], Math.abs(fx) > 0.5 ? REACH / 2 : 1.7 + w / 2, h / 2 + 1.3, Math.abs(fz) > 0.5 ? REACH / 2 : 1.7 + w / 2));
    // How far the wall is behind a point beside and above the label.
    const depths = new Map<string, number>();
    const depth = (s: number, u: number): number => {
      const key = `${s.toFixed(2)},${u.toFixed(2)}`;
      let d = depths.get(key);
      if (d === undefined) {
        const from: Vec3 = [x + rx * s, y + u, z + rz * s];
        const to: Vec3 = [from[0] - fx * REACH, from[1], from[2] - fz * REACH];
        d = Infinity;
        for (const b of boxes) {
          const t = segmentHitsBox(from, to, b);
          if (t !== null) d = Math.min(d, t * REACH);
        }
        depths.set(key, d);
      }
      return d;
    };
    for (const [s, u, moved] of SHIFTS) {
      if (moved >= least) break;
      const d = depth(s, u);
      if (d < 0.02 || d === Infinity || d + moved >= least) continue;
      let flat = true;
      for (let a = -3; a <= 3 && flat; a++) for (let b = -2; b <= 2 && flat; b++) flat = Math.abs(depth(s + (a / 6) * w, u + (b / 4) * h) - d) < FLAT;
      if (!flat) continue;
      least = d + moved;
      best = { pos: [x + rx * s - fx * d, y + u, z + rz * s - fz * d], yaw };
    }
  }
  return best;
}
