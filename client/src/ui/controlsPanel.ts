// The mouse and camera settings in the pause panel. Everything takes effect
// at once and is remembered (controls.ts).

import { controls, DISTANCE_RANGE, MOUSE_RANGE, onControls, setControls } from "../controls.ts";

function slider(box: HTMLElement, name: string, title: string, range: { min: number; max: number }, step: number, get: () => number, set: (n: number) => void, show: (n: number) => string): () => void {
  const label = document.createElement("label");
  label.title = title;
  const input = document.createElement("input");
  input.type = "range";
  input.min = String(range.min);
  input.max = String(range.max);
  input.step = String(step);
  const value = document.createElement("output");
  label.append(`${name} `, input, value);
  box.append(label);
  input.addEventListener("input", () => set(Number(input.value)));
  return () => {
    input.value = String(get());
    value.textContent = show(get());
  };
}

function toggle(box: HTMLElement, title: string, text: () => string, flip: () => void): () => void {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "link";
  button.title = title;
  box.append(button);
  button.addEventListener("click", flip);
  return () => (button.textContent = text());
}

export function setupControlsPanel(box: HTMLElement): void {
  // Missing a slider by a hair shouldn't resume the game (the panel's click).
  box.addEventListener("click", (e) => e.stopPropagation());
  const sliders = document.createElement("div");
  const toggles = document.createElement("div");
  box.append(sliders, toggles);
  const refresh = [
    slider(sliders, "Mouse speed", "How far the view turns when you move the mouse.", MOUSE_RANGE, 0.05, () => controls.mouse, (mouse) => setControls({ mouse }), (n) => `${n.toFixed(2)}x`),
    slider(sliders, "Camera distance", "Third person: how far back the camera sits. In the trials, tag and infection the mouse wheel does this too.", DISTANCE_RANGE, 0.1, () => controls.distance, (distance) => setControls({ distance }), (n) => `${n.toFixed(1)} m`),
    toggle(toggles, "First person looks through your eyes; third person over your shoulder. V switches while you play.", () => `View: ${controls.third ? "Third person" : "First person"}`, () => setControls({ third: !controls.third })),
    toggle(toggles, "Third person: which shoulder the camera looks over. X switches while you play.", () => `Shoulder: ${controls.shoulder === 1 ? "Right" : "Left"}`, () => setControls({ shoulder: controls.shoulder === 1 ? -1 : 1 })),
    toggle(toggles, "Inverted: moving the mouse up looks down, like a plane.", () => `Up and down: ${controls.invert ? "Inverted" : "Normal"}`, () => setControls({ invert: !controls.invert })),
    toggle(toggles, "The view bobs, leans and widens a little as you move. Turn it off if it makes you queasy.", () => `Camera motion: ${controls.motion ? "On" : "Off"}`, () => setControls({ motion: !controls.motion })),
  ];
  const show = () => refresh.forEach((fn) => fn());
  onControls(show);
  show();
}
