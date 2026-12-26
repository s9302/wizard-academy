// The list of emotes: G shows it, a number does one, and it goes away again.
// Where the mouse is free for it (the academy), the wheel and a click work too.

import { EMOTE_NAMES, EMOTES, type EmoteId } from "../../../shared/src/emotes.ts";

const OPEN_MS = 6000;

export class EmoteList {
  private el: HTMLElement | null = null;
  private until = 0;
  private at = 0; // the one the mouse wheel is on
  private wheel = false;

  private build(): HTMLElement {
    const el = document.createElement("div");
    el.id = "emotes";
    el.hidden = true;
    for (const [i, e] of EMOTES.entries()) {
      const item = document.createElement("span");
      const key = document.createElement("b");
      key.textContent = String(i + 1);
      item.append(key, EMOTE_NAMES[e]);
      el.append(item);
    }
    document.getElementById("hud")!.append(el);
    return el;
  }

  toggle(now: number): void {
    this.until = this.until > now ? 0 : now + OPEN_MS;
  }

  get open(): boolean {
    return this.until > 0;
  }

  // The mouse wheel moves along the list.
  scroll(steps: number, now: number): void {
    if (!steps || !this.until) return;
    this.at = (((this.at + steps) % EMOTES.length) + EMOTES.length) % EMOTES.length;
    this.until = now + OPEN_MS;
  }

  // A click: the one the wheel is on.
  take(): EmoteId | null {
    return this.picked(this.at + 1);
  }

  close(): void {
    this.until = 0;
  }

  picked(n: number | null): EmoteId | null {
    if (n === null || !this.until) return null;
    this.until = 0;
    if (EMOTES[n - 1]) this.at = n - 1;
    return EMOTES[n - 1] ?? null;
  }

  // Is it up? (wheel: scrolling and clicking work here)
  update(now: number, playing: boolean, wheel: boolean): boolean {
    if (!playing || now >= this.until) this.until = 0;
    const { open } = this;
    if (open) this.el ??= this.build();
    if (!this.el) return false;
    if (this.el.hidden === open) this.el.hidden = !open;
    if (open && wheel) for (const [i, item] of [...this.el.querySelectorAll("span")].entries()) item.classList.toggle("on", i === this.at);
    if (wheel && !this.wheel) {
      this.wheel = true;
      const how = document.createElement("p");
      how.textContent = "Scroll and click, or press a number";
      this.el.prepend(how);
    }
    return open;
  }

  dispose(): void {
    this.el?.remove();
    this.el = null;
  }
}
