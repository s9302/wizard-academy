// The Warden's Vault, deep under the castle, the hard way on from under the trapdoor (academyUnder.ts), and what opens the Chamber
// of Secrets: five rooms in a row (vaultRules.ts says what's asked of you in
// each), of old brown stone, copper gone green, and lamps the color of embers.
// The doors themselves, the birds and the vials are the client's (Vault.ts).

import { FALL_RESPAWN_Y } from "../constants.ts";
import type { Vec3 } from "../protocol.ts";
import { Furnisher } from "./furnish.ts";
import { Mason } from "./mason.ts";
import type { Box, Label, Level, PointLightDef, Prop } from "./types.ts";
import { BOARD_AT, DOOR_HIGH, DOOR_WIDE, SQUARE_M, THRONE, VAULT_DOORS, VAULT_ENTRY, VAULT_ROOMS } from "./vaultRules.ts";

const [S, N, E, W] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const WALL = "#6e6259";
const DARK = "#3f3a40";
const FLOOR = "#57505a";
const COPPER = "#4c9a86"; // gone green
const EMBER = "#ff9a4a";
const TEAL = "#6fe0c8";

function wardensVault(): Level {
  const boxes: Box[] = [];
  const props: Prop[] = [];
  const lights: PointLightDef[] = [];
  const labels: Label[] = [];
  const m = new Mason(boxes);
  const kit = new Furnisher(boxes, props);
  const light = (x: number, y: number, z: number, color: string, intensity: number, distance: number) => lights.push({ pos: [x, y, z], color, intensity, distance });
  const lamp = (x: number, y: number, z: number, yaw: number, color = EMBER) => props.push({ kind: "sconce", pos: [x + Math.sin(yaw) * 0.12, y, z + Math.cos(yaw) * 0.12], yaw, light: false, color });
  const floors = [FLOOR, "#4f5a58", "#4a444e", "#574c5c", "#4b4148"];

  // ---- The shell of each room ----
  VAULT_ROOMS.forEach(({ area: [x0, x1, z0, z1], high }, i) => {
    m.box(x0 - 1, x1 + 1, -0.6, 0, z0 - 1, z1 + (i ? 0 : 1), floors[i]);
    m.box(x0 - 1, x1 + 1, high, high + 0.8, z0 - 1, z1 + 1, DARK, { overhead: true });
    m.wallZ(x0 - 1, x0, z0, z1, 0, high, WALL);
    m.wallZ(x1, x1 + 1, z0, z1, 0, high, WALL);
  });
  m.wallX(62, 63, -10, 10, 0, 9, WALL);
  m.wallX(-65, -64, -19, 19, 0, 14, WALL);
  // The walls between them, each as wide and as high as the bigger of its two rooms.
  VAULT_DOORS.forEach((z, i) => {
    const [a, b] = [VAULT_ROOMS[i], VAULT_ROOMS[i + 1]];
    const wide = Math.max(a.area[1], b.area[1]) + 1;
    const high = Math.max(a.high, b.high);
    const half = DOOR_WIDE / 2;
    m.box(-wide, -half, 0, high, z - 0.5, z + 0.5, WALL);
    m.box(half, wide, 0, high, z - 0.5, z + 0.5, WALL);
    m.box(-half, half, DOOR_HIGH, high, z - 0.5, z + 0.5, WALL, { overhead: true });
    for (const s of [1, -1]) kit.in("doorway3", 0, 0, z + s * 0.12, s > 0 ? S : N, { stretch: [DOOR_WIDE / 3, DOOR_HIGH / 3.4, 1.4], color: COPPER });
  });

  // ---- The briar hall ----
  for (const [x, z] of [[-4.2, 54.5], [4.2, 54.5], [-7.4, 51], [7.4, 51]]) {
    m.box(x - 1.1, x + 1.1, 0, 1.3, z - 0.55, z + 0.55, "#7d7066"); // stone troughs, to duck behind
    props.push({ kind: "bush", pos: [x - 0.5, 1.2, z], scale: 0.55 }, { kind: "bush", pos: [x + 0.55, 1.2, z], scale: 0.5 });
  }
  for (const [x, z, yaw] of [[-9, 58, E], [9, 58, W], [-9, 49.5, E], [9, 49.5, W]]) lamp(x, 3, z, yaw);
  light(0, 5.5, 57, "#ffc890", 36, 15);
  light(0, 5, 48, "#a8e0a0", 36, 15);
  labels.push({ pos: [0, 5.6, 45.2], yaw: S, title: "The Briar Hall", subtitle: "Its hearts glow when it's angry", color: "#9fe08a", near: 20, width: 3 });

  // ---- The aviary ----
  for (const [x, z, h] of [[-5.6, 36, 1.1], [5.6, 28, 1.1], [5.8, 34.4, 2], [-5.8, 26, 2], [0, 31.5, 1.1]]) m.box(x - 1.1, x + 1.1, 0, h, z - 1.1, z + 1.1, "#7b7069");
  for (const z of [38.5, 31.5, 24.5]) for (const s of [-1, 1]) {
    kit.in("pierLow", s * 8.5, 0, z, 0, { stretch: [1, 13 / 5, 1] });
    kit.solid([s * 8.5, 6.5, z], [0.9, 13, 0.9]);
  }
  for (const z of [35, 28]) for (const [x, yaw] of [[-9, E], [9, W]]) lamp(x, 3.2, z, yaw);
  for (const z of [37, 26]) light(0, 8, z, "#ffd8a0", 56, 18);
  light(0, 3, 31.5, TEAL, 10, 10);
  labels.push({ pos: [0, 5.6, 21.2], yaw: S, title: "The Aviary", subtitle: "Forty-six birds, one key", color: "#ffcf8a", near: 24, width: 3 });

  // ---- The board ----
  {
    const half = SQUARE_M * 4;
    const [cx, cz] = BOARD_AT;
    m.box(cx - half - 0.4, cx + half + 0.4, 0, 0.012, cz - half - 0.4, cz + half + 0.4, COPPER);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const [x, z] = [cx + (i - 3.5) * SQUARE_M, cz + (j - 3.5) * SQUARE_M];
      m.box(x - SQUARE_M / 2, x + SQUARE_M / 2, 0, 0.024, z - SQUARE_M / 2, z + SQUARE_M / 2, (i + j) % 2 ? "#cdbf9f" : "#4a3a36");
    }
    // Your own side lost long ago: what's left of it is cover.
    for (const [x, z, piece] of [[-7.5, 8, "Rook"], [7.5, 8, "Rook"], [-4.5, 1, "Pawn"], [4.5, 1, "Pawn"]] as const) {
      kit.in(`chess${piece}`, x, 0, z, N, { color: "#3f3034" });
      kit.solid([x, 1.1, z], [1.1, 2.2, 1.1]);
    }
    for (const [x, z, a] of [[-13.6, 15, 0], [13.4, -10, 2], [13.6, 12, 4], [-13.4, -8, 1]]) {
      kit.in("shackRubble1", x, 0, z, a, { scale: 1.5 });
      kit.in("shackRubble2", x + 0.4, 0, z - 0.3, a + 1, { scale: 1.2 });
    }
    for (const z of [12, 3, -6]) for (const [x, yaw] of [[-15, E], [15, W]]) lamp(x, 3.4, z, yaw);
    for (const x of [-8, 8]) for (const z of [11, -5]) light(x, 7, z, "#ffd9b0", 56, 19);
    labels.push({ pos: [0, 5.6, -11.8], yaw: S, title: "The Ivory Board", subtitle: "They don't take turns", color: "#efe2c4", near: 34, width: 3 });
  }

  // ---- The vials ----
  kit.table(0, 0, -20.6, 6.6, 0.9, 0.92);
  kit.in("lectern", 4.6, 0, -17.4, W);
  kit.solid([4.6, 0.6, -17.4], [0.7, 1.2, 0.8]);
  for (const s of [-1, 1]) {
    kit.in("potionShelf", s * 6.7, 0, -20, s > 0 ? W : E);
    kit.solid([s * 6.75, 1.8, -20], [0.5, 3.6, 2.8]);
    lamp(s * 7, 2.7, -16, s > 0 ? W : E, "#c89aff");
    lamp(s * 7, 2.7, -24, s > 0 ? W : E, "#c89aff");
  }
  light(0, 4.2, -19, "#e0c0ff", 31, 11);
  light(0, 3, -24.5, "#7fc8ff", 17, 8);
  labels.push({ pos: [3.9, 4, -25.2], yaw: S, title: "Five Vials", subtitle: "Think first. Drink second.", color: "#cfa8ff", near: 14, width: 2.6 });

  // ---- The throne room ----
  for (const z of [-36, -46, -56]) for (const s of [-1, 1]) {
    m.box(s * 9 - 1.1, s * 9 + 1.1, 0, 14, z - 1.1, z + 1.1, "#76695f");
    m.box(s * 9 - 1.4, s * 9 + 1.4, 0, 0.7, z - 1.4, z + 1.4, COPPER);
    for (const [dx, yaw] of [[1.1, E], [-1.1, W]] as const) lamp(s * 9 + dx, 3.4, z, yaw);
  }
  m.box(-4, 4, 0, 0.3, -63.9, -59, "#7d7066");
  m.box(-3, 3, 0.3, 0.6, -63.9, -60, "#7d7066");
  kit.in("throne", 0, 0.6, -62.6, S, { scale: 1.9, color: "#8a3a1a" });
  kit.solid([0, 2, -62.8], [1.6, 2.8, 1.4]);
  // Behind it, a sun of copper with nothing in the middle.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    boxes.push({ pos: [Math.cos(a) * 3.4, 7.6 + Math.sin(a) * 3.4, -63.8], size: [i % 2 ? 1.5 : 2.4, 0.42, 0.3], color: i % 2 ? COPPER : "#c8743a", rot: [0, 0, a] });
  }
  for (const s of [-1, 1]) for (const z of [-31, -61]) props.push({ kind: "torch", pos: [s * 15, 0, z], light: false });
  for (const z of [-33, -45, -57]) for (const x of [-12, 0, 12]) light(x, 6.5, z, x ? "#ff9a5a" : "#ffd0a0", x ? 44 : 60, 20);

  const at = (x: number, z: number): Vec3 => [x, 0.9, z];
  return {
    id: "vault",
    name: "The Warden's Vault",
    spawn: VAULT_ENTRY[0],
    spawnSpread: 0.5,
    spawnPoints: [[0, 1, 60], [-2, 1, 60], [2, 1, 60], [-4, 1, 60.4], [4, 1, 60.4], [-6, 1, 60], [6, 1, 60]],
    killY: FALL_RESPAWN_Y,
    sky: "#140f14",
    skyStyle: "night",
    boxes,
    props,
    lights,
    labels,
    pickupSpots: [at(-7.5, 60.6), at(7.6, 40), at(-7.6, 22), at(-13, 17), at(13, 17), at(-13, -11.4), at(-5.6, -25), at(-15.6, -36), at(15.6, -36), at(-15.6, -56), at(15.6, -56)],
    arena: { size: "medium", stormRadius: 90, stormScale: 2 },
    bossFight: { boss: "magister", home: [0, 2.9, -54], exit: [0, 0, -45], arena: THRONE },
    vault: true,
  };
}

export const vault = wardensVault();
