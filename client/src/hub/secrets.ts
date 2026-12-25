// Which of the castle's secrets you've found. Only for you to know, so it's kept
// in this browser, not on the server.

import { inZone, type Secret } from "../../../shared/src/levels/types.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";

const KEY = "secrets-found";

export class SecretsFound {
  readonly list: Secret[];
  private found: Set<string>;

  constructor(list: Secret[]) {
    this.list = list;
    let saved: unknown = [];
    try {
      saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    } catch {
      // (Not ours, or no storage in this browser: start over.)
    }
    this.found = new Set(Array.isArray(saved) ? saved.filter((v): v is string => typeof v === "string") : []);
  }

  has(id: string): boolean {
    return this.found.has(id);
  }

  get count(): { have: number; all: number } {
    return { have: this.list.filter((s) => this.found.has(s.id)).length, all: this.list.length };
  }

  // You're at p: is that a secret you didn't know yet?
  look(p: Vec3): Secret | null {
    const s = this.list.find((x) => !this.found.has(x.id) && x.zones.some((z) => inZone(p, z)));
    if (!s) return null;
    this.found.add(s.id);
    try {
      localStorage.setItem(KEY, JSON.stringify([...this.found]));
    } catch {
      // (Then it's only remembered until you leave.)
    }
    return s;
  }
}
