// Your mouse and camera settings: set in the pause panel (ui/controlsPanel.ts)
// and remembered in this browser.

export type Controls = {
  mouse: number; // mouse speed, 1 is normal
  invert: boolean; // moving the mouse up looks down
  third: boolean; // third-person view (V)
  distance: number; // how far back the third-person camera sits, m
  shoulder: 1 | -1; // which shoulder it looks over: 1 right, -1 left (X)
  motion: boolean; // the view bobs, leans and widens a little as you move
};

export const MOUSE_RANGE = { min: 0.2, max: 3 };
export const DISTANCE_RANGE = { min: 1.8, max: 6.5 };

const KEY = "wa.controls";
const DEFAULTS: Controls = { mouse: 1, invert: false, third: false, distance: 3.4, shoulder: 1, motion: true };

const clamp = (n: unknown, { min, max }: { min: number; max: number }, fallback: number) => (typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback);

function load(): Controls {
  // People who've asked their computer for less motion get a steady view.
  const calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const start = { ...DEFAULTS, motion: !calm };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Controls>;
    return {
      mouse: clamp(saved.mouse, MOUSE_RANGE, start.mouse),
      invert: saved.invert ?? start.invert,
      third: saved.third ?? start.third,
      distance: clamp(saved.distance, DISTANCE_RANGE, start.distance),
      shoulder: saved.shoulder === -1 ? -1 : 1,
      motion: saved.motion ?? start.motion,
    };
  } catch {
    return start; // storage blocked, or something else wrote there
  }
}

const current = load();
export const controls: Readonly<Controls> = current;

const listeners = new Set<() => void>();
// Called after any change (the pause panel keeps its sliders in step).
export function onControls(fn: () => void): void {
  listeners.add(fn);
}

export function setControls(patch: Partial<Controls>): void {
  Object.assign(current, patch);
  current.mouse = clamp(current.mouse, MOUSE_RANGE, 1);
  current.distance = clamp(current.distance, DISTANCE_RANGE, DEFAULTS.distance);
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // not remembered, but used for this visit
  }
  for (const fn of listeners) fn();
}
