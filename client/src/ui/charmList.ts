// The bar of charms along the bottom of the screen in the academy. The mouse
// wheel (or a number) chooses one; left click casts it at whoever you're
// looking at, right click on yourself.

import { CHARM_INFO, CHARMS, type CharmId } from "../../../shared/src/charms.ts";

const AWAKE_MS = 5000; // it dims when you haven't used it for this long

// Static drawings only: safe to put in innerHTML.
const svg = (body: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS: Record<CharmId, string> = {
  dwindle: svg('<path d="M4 4l6 6M10 5.5V10H5.5M20 20l-6-6M14 18.5V14h4.5M20 4l-6 6M14 5.5V10h4.5M4 20l6-6M10 18.5V14H5.5"/>'),
  loom: svg('<path d="M10 10L4 4M4 8.5V4h4.5M14 14l6 6M20 15.5V20h-4.5M14 10l6-6M20 8.5V4h-4.5M10 14l-6 6M4 15.5V20h4.5"/>'),
  holdfast: svg('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 4L12 6.5 14.5 4M9.5 20l2.5-2.5 2.5 2.5"/>'),
  hearthward: svg('<path d="M12 2.5l8 3v6c0 5-3.4 8.8-8 10.5-4.6-1.7-8-5.5-8-10.5v-6z" fill="currentColor" fill-opacity="0.25"/>'),
  updraft: svg('<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5M4 18c2.7-2 5.3 2 8 0s5.3-2 8 0M7 21.5h10"/>'),
  shoo: svg('<path d="M3 7h9M3 12h15M3 17h9M14.5 8l4 4-4 4M21.5 5v14"/>'),
  toadstool: svg('<path d="M3 12.5C3 7 7 3.5 12 3.5s9 3.5 9 9z" fill="currentColor" fill-opacity="0.3"/><path d="M9.5 12.5c0 3-.5 5-1.5 8h8c-1-3-1.5-5-1.5-8"/><circle cx="9" cy="8.5" r="1.1"/><circle cx="14.5" cy="7.5" r="1.1"/>'),
  glimmer: svg('<circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity="0.4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>'),
  unravel: svg('<path d="M4 9h10.5a5.5 5.5 0 010 11H9M8 4.5L3.5 9 8 13.5"/>'),
};

let chosen = 0; // (kept when you leave the academy and come back)

export class CharmList {
  private el: HTMLElement | null = null;
  private title!: HTMLElement;
  private hint!: HTMLElement;
  private slots: HTMLElement[] = [];
  private shown = ""; // what the text says now
  private awakeUntil = 0;

  private build(): HTMLElement {
    const el = document.createElement("div");
    el.id = "charms";
    this.title = document.createElement("p");
    this.hint = document.createElement("p");
    this.hint.className = "how";
    const row = document.createElement("div");
    this.slots = CHARMS.map((c, i) => {
      const slot = document.createElement("span");
      slot.style.setProperty("--charm", CHARM_INFO[c].color[1]);
      slot.innerHTML = ICONS[c];
      const key = document.createElement("b");
      key.textContent = String(i + 1);
      slot.append(key);
      row.append(slot);
      return slot;
    });
    el.append(this.title, this.hint, row);
    document.getElementById("hud")!.append(el);
    return el;
  }

  get chosen(): CharmId {
    return CHARMS[chosen];
  }

  // A number (1 to 9), or steps of the mouse wheel. Did it change?
  choose(n: number | null, steps: number, now: number): boolean {
    const was = chosen;
    if (n !== null && CHARMS[n - 1]) chosen = n - 1;
    else if (steps) chosen = (((chosen + steps) % CHARMS.length) + CHARMS.length) % CHARMS.length;
    else return false;
    this.wake(now);
    return chosen !== was;
  }

  wake(now: number): void {
    this.awakeUntil = now + AWAKE_MS;
  }

  // It can't be cast like that: the line that says how jumps.
  refuse(now: number): void {
    this.wake(now);
    this.hint?.animate?.([{ transform: "none" }, { transform: "translateX(-6px)", color: "#ffb4a8" }, { transform: "translateX(6px)", color: "#ffb4a8" }, { transform: "none" }], { duration: 260 });
  }

  // target: the name of whoever you're looking at (null: nobody).
  update(now: number, playing: boolean, target: string | null): void {
    if (playing) this.el ??= this.build();
    if (!this.el) return;
    this.el.hidden = !playing;
    if (!playing) return;
    this.el.classList.toggle("idle", now > this.awakeUntil && target === null);
    const { name, does, on } = CHARM_INFO[this.chosen];
    const them = target ? `Left click: ${target}` : "Look at someone";
    const how = on === "self" ? "Click to cast" : on === "others" ? them : `${them} \u00b7 Right click: yourself`;
    const text = `${chosen}|${how}`;
    if (text === this.shown) return;
    this.shown = text;
    this.title.textContent = `${name}: ${does}`;
    this.hint.textContent = how; // (textContent: it has a player's name in it)
    for (const [i, slot] of this.slots.entries()) slot.classList.toggle("on", i === chosen);
  }

  dispose(): void {
    this.el?.remove();
    this.el = null;
    this.shown = "";
  }
}
