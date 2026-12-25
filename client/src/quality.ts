// Graphics settings, chosen in the pause panel and remembered in this browser.
// "ultra": everything in "high", plus post-processing (bloom, ambient
// occlusion, filmic color), normal/roughness/occlusion maps made from noise,
// shadows that soften with distance and more particles.
// "high": surface detail, clouds, grass and pebbles. "low": for slower
// laptops. The game plays the same either way.

export type Quality = "ultra" | "high" | "low";
export const QUALITIES: Quality[] = ["low", "high", "ultra"];
export const QUALITY_NAMES: Record<Quality, string> = { low: "Low", high: "High", ultra: "Ultra" };

const KEY = "wa.quality";

function load(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked: use the default
  }
}
function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // not remembered, but still used for this visit
  }
}

export function getQuality(): Quality {
  const saved = load(KEY);
  if (saved === "high" || saved === "low" || saved === "ultra") return saved;
  // Phones and small screens start on low.
  return matchMedia("(pointer: coarse)").matches ? "low" : "high";
}

export function setQuality(q: Quality): void {
  save(KEY, q);
  current = q;
}

let current: Quality | null = null;
export function quality(): Quality {
  return (current ??= getQuality());
}

// At least "high" (detail, decor, clouds).
export const fancy = (): boolean => quality() !== "low";
export const ultra = (): boolean => quality() === "ultra";

// ---- Resolution of the 3D picture ----

// "auto": as sharp as the graphics card can keep smooth (graphics/Governor.ts).
export type Resolution = "auto" | "100" | "75" | "50";
export const RESOLUTIONS: Resolution[] = ["auto", "100", "75", "50"];
export const RESOLUTION_NAMES: Record<Resolution, string> = { auto: "Auto", 100: "100%", 75: "75%", 50: "50%" };
let res = load("wa.resolution") as Resolution | null;
export const resolution = (): Resolution => (res && RESOLUTIONS.includes(res) ? res : "auto");
export function setResolution(r: Resolution): void {
  save("wa.resolution", r);
  res = r;
}

// ---- The frames-per-second counter ----

let counter = load("wa.fps") === "on";
export const showFps = (): boolean => counter;
export function setShowFps(on: boolean): void {
  save("wa.fps", on ? "on" : "off");
  counter = on;
}
