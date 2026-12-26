// Charms: harmless magic for the castle (the bar at the bottom of the screen). They do nothing to
// anyone's health and don't exist in any fight: only the academy's room knows
// them (server/src/rooms/Charms.ts). You cast one at whoever you're looking
// at, players and castle people alike, or at yourself if that's nobody.

import type { HouseId } from "./houses.ts";

// Everybody's. (Unravel stays the last: Flitwick says so.)
const COMMON = ["dwindle", "loom", "holdfast", "hearthward", "updraft", "shoo", "toadstool", "glimmer", "unravel"] as const; // on 1 to 9
// Each house has two of its own, that only its members can cast: one for
// themselves, and one others get something of too. On 0.
export const HOUSE_CHARMS = {
  liondor: ["lionheart", "roar"],
  snakerins: ["shadeskin", "serpentine"],
  ravenhand: ["skywing", "paperflock"],
  simpletonpuff: ["huddle", "blossom"],
} as const satisfies Record<HouseId, readonly [string, string]>;
export const CHARMS = [...COMMON, ...Object.values(HOUSE_CHARMS).flat()] as const;
export type CharmId = (typeof CHARMS)[number];

export type Charm = {
  name: string;
  does: string;
  color: [core: string, edge: string];
  ms: number; // how long it lasts (0: over at once)
  on: "anyone" | "others" | "self";
  house?: HouseId; // only its members know it
};
export const CHARM_INFO: Record<CharmId, Charm> = {
  dwindle: { name: "Dwindle", does: "shrink", color: ["#e9d4ff", "#a05cff"], ms: 25_000, on: "anyone" },
  loom: { name: "Loom", does: "grow", color: ["#ffe2b8", "#ff8a2a"], ms: 25_000, on: "anyone" },
  holdfast: { name: "Holdfast", does: "freeze", color: ["#eefcff", "#52b8ff"], ms: 4000, on: "others" },
  hearthward: { name: "Hearthward", does: "protect yourself", color: ["#fff3cc", "#ffbf3a"], ms: 30_000, on: "self" },
  updraft: { name: "Updraft", does: "float", color: ["#f2fffb", "#5fe0c0"], ms: 5000, on: "anyone" },
  shoo: { name: "Shoo", does: "push away", color: ["#ffffff", "#9fb4d8"], ms: 0, on: "others" },
  toadstool: { name: "Toadstool", does: "become a mushroom", color: ["#ffe6b0", "#8a6be0"], ms: 12_000, on: "anyone" },
  glimmer: { name: "Glimmer", does: "a light to carry", color: ["#fffbe0", "#ffe07a"], ms: 90_000, on: "self" },
  unravel: { name: "Unravel", does: "undo charms", color: ["#e4ffd9", "#6fd64a"], ms: 0, on: "anyone" },
  lionheart: { name: "Lionheart", does: "run like the wind, with a mane of fire", color: ["#fff0b0", "#ff7a22"], ms: 25_000, on: "self", house: "liondor" },
  roar: { name: "Mighty Roar", does: "blow everyone near you away", color: ["#ffe9a8", "#e0452a"], ms: 0, on: "self", house: "liondor" },
  shadeskin: { name: "Shadeskin", does: "nobody can see you", color: ["#d8ffe6", "#1f9a52"], ms: 15_000, on: "self", house: "snakerins" },
  serpentine: { name: "Serpentine", does: "become a snake", color: ["#dcffc9", "#2fae4e"], ms: 15_000, on: "anyone", house: "snakerins" },
  skywing: { name: "Skywing", does: "leap up and glide on eagle's wings", color: ["#e8f4ff", "#3f86ff"], ms: 8000, on: "self", house: "ravenhand" },
  paperflock: { name: "Paperflock", does: "a flock of paper birds", color: ["#ffffff", "#7fa8ee"], ms: 45_000, on: "anyone", house: "ravenhand" },
  huddle: { name: "Huddle", does: "a ward with room for your friends", color: ["#fff6cf", "#f0c030"], ms: 40_000, on: "self", house: "simpletonpuff" },
  blossom: { name: "Blossom", does: "flowers grow where they walk", color: ["#fff3a8", "#ff9ac0"], ms: 45_000, on: "anyone", house: "simpletonpuff" },
};
// What's on the bar of someone in this house (none: no house yet).
export const charmsOf = (house: HouseId | undefined): CharmId[] => [...(house ? HOUSE_CHARMS[house] : []), ...COMMON];
// The ones that don't go together: the last one counts.
export const INSTEAD: readonly (readonly CharmId[])[] = [["dwindle", "loom"], ["toadstool", "serpentine"]];

export const CHARM_RANGE = 18; // m
export const CHARM_GAP_MS = 900; // at most this often
export const THAW_MS = 5000; // after being frozen, nobody can freeze you again for this long
export const CHARM_SIZE: Partial<Record<CharmId, number>> = { dwindle: 0.4, loom: 1.6 };
export const CHARM_PACE: Partial<Record<CharmId, number>> = { dwindle: 0.8, loom: 1.15 }; // how fast you go at that size
export const SHOO = { speed: 9, lift: 4, seconds: 0.35 };
export const UPDRAFT = { lift: 9, fall: 0.7 }; // m/s
export const LION_PACE = 1.4; // how much faster Lionheart makes you
export const ROAR = { reach: 7, high: 3 }; // m, all round and up or down
export const HUDDLE_REACH = 4.5; // m
export const SKYWING = { lift: 16, fall: 1.7, pace: 1.5 }; // m/s, m/s, times your usual speed
export const isCharm = (v: unknown): v is CharmId => (CHARMS as readonly unknown[]).includes(v);
