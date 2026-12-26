// Charms: harmless magic for the castle (the bar at the bottom of the screen). They do nothing to
// anyone's health and don't exist in any fight: only the academy's room knows
// them (server/src/rooms/Charms.ts). You cast one at whoever you're looking
// at, players and castle people alike, or at yourself if that's nobody.

export const CHARMS = ["dwindle", "loom", "holdfast", "hearthward", "updraft", "shoo", "toadstool", "glimmer", "unravel"] as const; // on 1 to 9
export type CharmId = (typeof CHARMS)[number];

export type Charm = {
  name: string;
  does: string;
  color: [core: string, edge: string];
  ms: number; // how long it lasts (0: over at once)
  on: "anyone" | "others" | "self";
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
};

export const CHARM_RANGE = 18; // m
export const CHARM_GAP_MS = 900; // at most this often
export const THAW_MS = 5000; // after being frozen, nobody can freeze you again for this long
export const CHARM_SIZE: Partial<Record<CharmId, number>> = { dwindle: 0.4, loom: 1.6 };
export const CHARM_PACE: Partial<Record<CharmId, number>> = { dwindle: 0.8, loom: 1.15 }; // how fast you go at that size
export const SHOO = { speed: 9, lift: 4, seconds: 0.35 };
export const UPDRAFT = { lift: 9, fall: 0.7 }; // m/s
export const isCharm = (v: unknown): v is CharmId => (CHARMS as readonly unknown[]).includes(v);
