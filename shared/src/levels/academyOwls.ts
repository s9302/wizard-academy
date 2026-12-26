// The Owlery, at the top of the castle's north-west tower: one tall drafty
// room, straw on the floor and owls all the way up. (Slytherins lived here for
// a while. They found it bright, and moved down to the dungeons.)

import type { Furnisher } from "./furnish.ts";
import type { Label, Prop } from "./types.ts";

export const OWLERY = { name: "The Owlery", color: "#7a6a4a", motto: "Mind your hat" };

// at: a spot in the tower's room (u across, w from the arch wall to the back);
// its size, floor and ceiling; and the yaws toward its walls.
type Room = { at: (u: number, w: number) => [number, number]; U: number; W: number; floor: number; top: number; toBack: number; toFront: number; toOuter: number; toInner: number };

export function owlery(kit: Furnisher, props: Prop[], labels: Label[], r: Room): void {
  const F = r.floor;
  const put = (name: string, u: number, y: number, w: number, yaw: number, k = 1) => {
    const [x, z] = r.at(u, w);
    kit.in(name, x, y, z, yaw, { scale: k });
  };
  // Pigeonholes (for owls) up the walls, three high.
  for (let level = 0; level < 3; level++) {
    const y = F + 0.5 + level * 3.1;
    for (const w of [2.6, 5.5, 8.4]) {
      put("owlNest", 0.02, y, w, r.toOuter);
      if (level) put("owlNest", r.U - 0.02, y, w, r.toInner);
    }
    for (const u of level ? [2.6, 5, 7.4] : [2.6, 7.4]) put("owlNest", u, y, r.W - 0.02, r.toFront);
  }
  // Perches across the room, higher and higher, and who sits on them.
  const owls = ["owlTawny", "owlSnowy", "owlBarn", "owlAsleep"];
  let n = 0;
  for (const [w, y] of [[3, 3.2], [5.6, 4.6], [8.2, 3.7], [4.2, 6.7], [7, 7.7], [9.4, 6.3]]) {
    const [x, z] = r.at(r.U / 2, w);
    kit.boxes.push({ pos: [x, F + y, z], size: [r.U, 0.14, 0.14], color: "#4e3322" });
    for (const u of [1.7, 3.6, 5.2, 7.3, 8.6]) {
      if ((n * 7) % 5 !== 2) put(owls[n % 4], u + ((n * 13) % 7) * 0.08, F + y + 0.07, w, (n % 3 ? r.toFront : r.toBack) + ((n * 5) % 9) * 0.14 - 0.5, 0.92 + (n % 4) * 0.06);
      n++;
    }
  }
  // A stand by the arch, a desk for letters, straw, sacks of feed.
  for (const [u, w, who] of [[2.2, 1.7, 1], [7.9, 2, 0]] as const) {
    put("owlStand", u, F, w, r.toFront);
    put(owls[who], u, F + 1.42, w, r.toFront + 0.3);
    const [x, z] = r.at(u, w);
    kit.solid([x, F + 0.7, z], [0.4, 1.4, 0.4]);
  }
  {
    const [x, z] = r.at(8.7, 5.4);
    kit.table(x, F, z, 1.3, 2, 0.85);
    kit.in("deskSet", x, F + 0.85, z, r.toInner, { scale: 0.7, color: "#c9ccd8" });
    props.push({ kind: "candle", pos: [x, F + 0.85, z + 0.75], scale: 1.1 });
    const [cx, cz] = r.at(7.5, 5.4);
    kit.chair(cx, F, cz, r.toOuter, OWLERY.color);
    const [sx, sz] = r.at(8.9, 9.7);
    kit.in("larderSacks", sx, F, sz, r.toInner);
    kit.solid([sx, F + 0.4, sz], [1.2, 0.8, 1.2]);
  }
  for (const [u, w, k] of [[2.4, 4.4, 1.1], [5.4, 7.6, 1.4], [3.2, 9.2, 1], [6.4, 3.4, 0.8]]) put("straw", u, F, w, u * 3, k);
  const [lx, lz] = r.at(r.U / 2, 1.5);
  labels.push({ pos: [lx, F + 4.7, lz], title: OWLERY.name, subtitle: "Post goes at dawn. It bites.", color: "#c9b27a", near: 9, width: 2.4 });
  for (const [u, w] of [[0.09, 1.1], [r.U - 0.09, 8.6]]) {
    const [x, z] = r.at(u, w);
    props.push({ kind: "sconce", pos: [x, F + 2.3, z], yaw: u < 1 ? r.toOuter : r.toInner, light: false });
  }
}
