// Bits of page that the hub's window is made of.

import { CHARM_INFO, HOUSE_CHARMS } from "../../../shared/src/charms.ts";
import type { House, HouseId } from "../../../shared/src/houses.ts";
import { drawEmblem } from "../levels/paintings.ts";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, parent: HTMLElement, text = "", className = ""): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text) node.textContent = text; // never innerHTML
  if (className) node.className = className;
  parent.appendChild(node);
  return node;
}

// The two charms only this house knows.
export function houseCharms(parent: HTMLElement, id: HouseId): void {
  const list = el("ul", parent, "", "house-charms");
  for (const c of HOUSE_CHARMS[id]) {
    const li = el("li", list);
    el("b", li, CHARM_INFO[c].name);
    li.append(`: ${CHARM_INFO[c].does}`);
  }
}

// A house's shield.
export function crest(parent: HTMLElement, h: House): void {
  const canvas = el("canvas", parent, "", "house-crest");
  canvas.width = canvas.height = 120;
  const g = canvas.getContext("2d")!;
  g.fillStyle = h.color;
  g.beginPath();
  g.moveTo(14, 8);
  g.lineTo(106, 8);
  g.lineTo(106, 60);
  g.quadraticCurveTo(106, 96, 60, 112);
  g.quadraticCurveTo(14, 96, 14, 60);
  g.closePath();
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = h.trim;
  g.stroke();
  drawEmblem(g, h.emblem, 60, 54, 64, h.trim);
}
