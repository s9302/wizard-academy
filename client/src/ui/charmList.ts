// The list of charms: T shows it, with who you're aiming at, and a number
// casts one. It stays up for the next one until T again, or a while of nothing.

import { CHARM_INFO, CHARMS, type CharmId } from "../../../shared/src/charms.ts";

const OPEN_MS = 12_000;

export class CharmList {
  private el: HTMLElement | null = null;
  private title!: HTMLElement;
  private items: HTMLElement[] = [];
  private until = 0;

  private build(): HTMLElement {
    const el = document.createElement("div");
    el.id = "charms";
    el.hidden = true;
    this.title = document.createElement("p");
    el.append(this.title);
    this.items = CHARMS.map((c, i) => {
      const item = document.createElement("span");
      const key = document.createElement("b");
      key.textContent = String(i + 1);
      const what = document.createElement("i");
      what.textContent = CHARM_INFO[c].does;
      item.append(key, CHARM_INFO[c].name, what);
      el.append(item);
      return item;
    });
    document.getElementById("hud")!.append(el);
    return el;
  }

  get open(): boolean {
    return this.until > 0;
  }

  toggle(now: number): void {
    this.until = this.until > now ? 0 : now + OPEN_MS;
  }

  close(): void {
    this.until = 0;
  }

  picked(n: number | null, now: number): CharmId | null {
    if (n === null || !this.until) return null;
    this.until = now + OPEN_MS;
    return CHARMS[n - 1] ?? null;
  }

  // target: the name of whoever you're looking at (null: nobody). Is it up?
  update(now: number, playing: boolean, target: string | null): boolean {
    if (!playing || now >= this.until) this.until = 0;
    if (this.until) this.el ??= this.build();
    if (!this.el) return false;
    if (this.el.hidden === this.open) this.el.hidden = !this.open;
    if (!this.open) return false;
    const text = target ? `Charm ${target}` : "Charm yourself (look at someone to charm them)";
    if (this.title.textContent !== text) {
      this.title.textContent = text; // (textContent: it has a player's name in it)
      for (const [i, c] of CHARMS.entries()) this.items[i].classList.toggle("no", !target && CHARM_INFO[c].on === "others");
    }
    return true;
  }

  dispose(): void {
    this.el?.remove();
    this.el = null;
    this.until = 0;
  }
}
