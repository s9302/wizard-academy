// How the Call of Duty maps look: a setting of the room, for everyone in it
// (RoundRoom.setMapLook). Anyone can switch it in the Esc panel.
//
// - storybook: the game's own patterns.
// - realistic: photo textures in the game's own light (graphics/realLook.ts).
// - old: a shooter of the early 2000s. Small blurry photos with the dirt and
//   the light painted in, an overcast sky, fog close by, flat pictures for
//   plants and smoke, 800 x 600 (RetroFX.ts).
// - modern: scanned surfaces, one sun, reflections, haze (modernLook.ts,
//   ModernFX.ts), with rubble on the ground (dressing.ts).
//
// "Modern" asks a lot of a computer, so each player can have it drawn as
// "realistic" on their own screen instead.

import type { MapLook } from "../../../shared/src/protocol.ts";

export type { MapLook };

const KEY = "wa.lightLook";
let lighter = false;
try {
  lighter = localStorage.getItem(KEY) === "on";
} catch {
  // storage blocked: as it comes
}
export const lighterLook = (): boolean => lighter;
export function setLighterLook(on: boolean): void {
  lighter = on;
  try {
    localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    // not remembered, but still used for this visit
  }
}

// What shows right now: "storybook" on every other map, and until what a look
// needs has been fetched. (Set by realLook.ts.)
let shown: MapLook = "storybook";
const hears = new Set<(look: MapLook) => void>();
export const lookShown = (): MapLook => shown;
export const isOld = (): boolean => shown === "old";
export const isModern = (): boolean => shown === "modern";
export function nowShown(look: MapLook): void {
  if (look === shown) return;
  shown = look;
  for (const f of hears) f(look);
}
// Calls f whenever that changes; what it returns stops that.
export function onLook(f: (look: MapLook) => void): () => void {
  hears.add(f);
  return () => hears.delete(f);
}
