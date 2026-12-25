// The colors a level's models are built in, by role: a model says "trim",
// and the academy's trim is pale lavender stone. A map can bring its own.

export type Palette = Record<string, string>;

export const PALETTE: Palette = {
  wall: "#857f99",
  trim: "#bcb6c6",
  stone: "#9b97ad",
  dark: "#605b77",
  roof: "#3b2a6b",
  wood: "#7a5236",
  darkwood: "#4e3322",
  iron: "#2e2b38",
  gold: "#e8c547",
  glass: "#f2d98a",
  leaf: "#3f8a4a",
  bark: "#6b4a30",
  accent: "#8c2a3c",
};
