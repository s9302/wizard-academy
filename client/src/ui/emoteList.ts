// The list of emotes: G shows it, a number does one, and it goes away again.

import { EMOTE_NAMES, EMOTES, type EmoteId } from "../../../shared/src/emotes.ts";

const OPEN_MS = 6000;

export class EmoteList {
  private el: HTMLElement | null = null;
  private until = 0;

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

  close(): void {
    this.until = 0;
  }

  picked(n: number | null): EmoteId | null {
    if (n === null || !this.until) return null;
    this.until = 0;
    return EMOTES[n - 1] ?? null;
  }

  // Is it up?
  update(now: number, playing: boolean): boolean {
    if (!playing) this.until = 0;
    const open = this.until > now;
    if (open) this.el ??= this.build();
    if (this.el && this.el.hidden === open) this.el.hidden = !open;
    return open;
  }

  dispose(): void {
    this.el?.remove();
    this.el = null;
  }
}
