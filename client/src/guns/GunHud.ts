// What the gun arena shows on screen: your guns and rounds, grenades and special,
// the crosshair (it opens as far as your shots can stray), the scope, who
// knocked out whom, where you're being shot from, the score (Tab), the gun
// you could pick up, and the white of a flashbang. And in the Esc panel: the
// classes, and the rules of the match.

import { type GunDef, type GunId, type GunRules, GUNS, isGun, LIVES, NADES, SOLDIER_IDS, SOLDIERS, type SoldierId, SPECIALS } from "../../../shared/src/guns.ts";
import type { GunScoreMsg, KitMsg } from "../../../shared/src/protocol.ts";
import { pageTitle, roomChoice, roomSwitch } from "../ui/PausePages.ts";

const make = (tag: string, cls: string, text = ""): HTMLElement => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text; // (never innerHTML: names are in here)
  return e;
};
const FEED_MS = 6_000;
const FEED_MOST = 6;
export type Who = { name: string; color: string };

export class GunHud {
  readonly picker = make("div", "");
  readonly rules: HTMLElement[];
  private root = make("div", "");
  private crosshair = make("div", "");
  private scopeEl = make("div", "");
  private ammo = make("div", "");
  private big = make("strong", "");
  private small = make("span", "");
  private gunName = make("div", "gun-name");
  private other = make("div", "gun-other");
  private nades = make("div", "gun-extra");
  private special = make("div", "gun-extra");
  private specialFill = make("i", "");
  private specialText = make("span", "");
  private feedEl = make("div", "");
  private board = make("div", "");
  private prompt = make("div", "");
  private white = make("div", "");
  private hurts = make("div", "");
  private hurtFrom: { el: HTMLElement; x: number; z: number; until: number }[] = [];
  private flashUntil = 0;
  private flashFor = 1;
  private spread = 0;
  private set: { storm: (on: boolean) => void; regen: (on: boolean) => void; respawn: (on: boolean) => void; lives: (n: string) => void };
  private dot = document.getElementById("crosshair")!;

  constructor(hud: HTMLElement, onSoldier: (cls: SoldierId) => void, onRules: (rules: Partial<GunRules>) => void) {
    this.root.id = "gun-hud";
    this.crosshair.id = "gun-cross";
    for (const side of ["up", "down", "left", "right"]) this.crosshair.appendChild(make("i", side));
    this.scopeEl.id = "gun-scope";
    this.ammo.id = "gun-ammo";
    const line = make("div", "gun-rounds");
    line.append(this.big, this.small);
    this.special.append(this.specialFill, this.specialText);
    const extras = make("div", "gun-extras");
    extras.append(this.nades, this.special);
    this.ammo.append(this.gunName, line, this.other, extras);
    this.feedEl.id = "gun-feed";
    this.board.id = "gun-board";
    this.board.hidden = true;
    this.prompt.id = "gun-prompt";
    this.white.id = "gun-white";
    this.hurts.id = "gun-hurts";
    this.root.append(this.scopeEl, this.crosshair, this.hurts, this.white, this.ammo, this.feedEl, this.prompt, this.board);
    hud.appendChild(this.root);
    document.body.classList.add("in-guns");

    // The classes.
    this.picker.id = "class-picker";
    this.picker.onclick = (e) => e.stopPropagation();
    this.picker.appendChild(make("div", "picker-title", "Class"));
    for (const id of SOLDIER_IDS) {
      const d = SOLDIERS[id];
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.soldier = id;
      const s = SPECIALS[d.special];
      b.title = `${NADES[d.nade].name} x${d.nades}. E, ${s.name}: ${s.does}`;
      b.append(make("strong", "", d.name), make("span", "", `${d.health} health \u00b7 ${d.guns.map((g) => GUNS[g].name).join(", ")} \u00b7 ${d.blurb}`), make("span", "", `E: ${s.name}. ${s.does}`));
      b.onclick = () => onSoldier(id);
      this.picker.appendChild(b);
    }

    // The rules.
    const storm = roomSwitch("rule-storm", "Storm", "It closes in on everyone", (on) => onRules({ storm: on }));
    const regen = roomSwitch("rule-regen", "Health regeneration", "Health comes back after 5 s without being hit", (on) => onRules({ regen: on }));
    const respawn = roomSwitch("rule-respawn", "Respawning", "Off: last one standing wins", (on) => onRules({ respawn: on }));
    const lives = roomChoice("rule-lives", "Lives", "With respawning on", Object.fromEntries(LIVES.map((n) => [`n${n}`, n ? String(n) : "\u221e"])), (v) => onRules({ lives: LIVES.find((n) => `n${n}` === v)! }));
    this.set = { storm: storm.set, regen: regen.set, respawn: respawn.set, lives: lives.set };
    const grid = make("div", "switch-grid");
    grid.append(storm.button, regen.button, respawn.button, lives.box);
    this.rules = [pageTitle("Match rules"), grid];
  }

  showRules(r: GunRules): void {
    this.set.storm(r.storm);
    this.set.regen(r.regen);
    this.set.respawn(r.respawn);
    this.set.lives(`n${r.lives}`);
  }

  showSoldier(cls: SoldierId, next: SoldierId | null): void {
    for (const b of this.picker.querySelectorAll<HTMLButtonElement>("button[data-soldier]")) {
      b.classList.toggle("on", b.dataset.soldier === cls);
      b.classList.toggle("next", b.dataset.soldier === next);
    }
  }

  kit(k: KitMsg, mag: number): void {
    const gun = k.guns[k.slot];
    const def = GUNS[gun.id];
    this.gunName.textContent = `${def.name} \u00b7 ${def.kind}`;
    this.big.textContent = String(mag);
    this.big.className = mag <= Math.ceil(def.mag * 0.25) ? "low" : "";
    this.small.textContent = ` / ${gun.reserve}`;
    const o = k.guns[1 - k.slot];
    this.other.textContent = `${2 - k.slot}: ${GUNS[o.id].name} ${o.mag} / ${o.reserve}`;
    this.nades.textContent = `G: ${NADES[SOLDIERS[k.cls].nade].name} \u00d7${k.nades}`;
    this.nades.classList.toggle("empty", k.nades === 0);
  }

  // left: how much of the wait for E is still to go, 0..1.
  cooling(cls: SoldierId, left: number): void {
    const s = SPECIALS[SOLDIERS[cls].special];
    this.specialText.textContent = `E: ${s.name}`;
    this.specialFill.style.width = `${left * 100}%`;
    this.special.classList.toggle("empty", left > 0);
  }

  // stray: degrees; fov: up and down, degrees.
  aim(def: GunDef, aiming: number, fov: number, acting: boolean, firstPerson: boolean): void {
    const scoped = !!def.scope && aiming > 0.85 && acting;
    this.scopeEl.classList.toggle("on", scoped);
    const stray = def.hip + (def.aim - def.hip) * aiming;
    const want = (Math.tan((stray * Math.PI) / 180) / Math.tan((fov * Math.PI) / 360)) * (window.innerHeight / 2);
    this.spread += (want - this.spread) * 0.3;
    this.crosshair.style.setProperty("--gap", `${Math.round(this.spread + 3)}px`);
    this.crosshair.hidden = scoped || !acting || (firstPerson && aiming > 0.6 && !def.pellets);
    this.dot.style.visibility = scoped ? "hidden" : "";
  }
  shot(): void {
    this.spread += 7;
  }

  feed(by: Who | null, how: string, who: Who, head: boolean, mine: boolean): void {
    const line = make("div", mine ? "mine" : "");
    const name = (w: Who) => {
      const e = make("b", "", w.name);
      e.style.color = w.color;
      return e;
    };
    if (by) line.append(name(by));
    line.append(make("span", "", ` ${how}${head ? " (headshot)" : ""} `), name(who));
    this.feedEl.appendChild(line);
    while (this.feedEl.children.length > FEED_MOST) this.feedEl.firstChild!.remove();
    window.setTimeout(() => line.remove(), FEED_MS);
  }

  // Someone (or something) at x, z hurt you.
  hurt(x: number, z: number): void {
    const el = make("i", "");
    this.hurts.appendChild(el);
    this.hurtFrom.push({ el, x, z, until: performance.now() + 1200 });
    if (this.hurtFrom.length > 8) this.hurtFrom.shift()!.el.remove();
  }

  flashed(ms: number): void {
    this.flashFor = ms;
    this.flashUntil = performance.now() + ms;
  }

  canTake(what: string | null): void {
    this.prompt.textContent = isGun(what) ? `F: take the ${GUNS[what as GunId].name}` : "";
  }

  score(msg: GunScoreMsg, who: (id: number) => (Who & { team: 0 | 1 | null; alive: boolean }) | null, me: number): void {
    this.board.replaceChildren();
    const rows = Object.entries(msg.score).flatMap(([id, s]) => {
      const w = who(Number(id));
      return w ? [{ id: Number(id), s, w }] : [];
    });
    rows.sort((a, b) => (a.w.team ?? 0) - (b.w.team ?? 0) || b.s[0] - a.s[0] || a.s[1] - b.s[1]);
    const limited = rows.some((r) => r.s[2] >= 0);
    const table = document.createElement("table");
    const row = (tag: string, cells: string[], cls = "") => {
      const tr = document.createElement("tr");
      tr.className = cls;
      for (const c of cells) tr.appendChild(make(tag, "", c));
      table.appendChild(tr);
      return tr;
    };
    row("th", ["", "Knocked out", "Deaths", ...(limited ? ["Lives left"] : [])]);
    for (const { id, s, w } of rows) row("td", [w.name, String(s[0]), String(s[1]), ...(limited ? [s[2] < 0 ? "\u221e" : String(s[2])] : [])], `${id === me ? "me" : ""}${w.alive ? "" : " out"}`).firstElementChild!.setAttribute("style", `color: ${w.color}`);
    this.board.append(table);
  }
  showBoard(on: boolean): void {
    this.board.hidden = !on;
  }

  update(x: number, z: number, yaw: number): void {
    const now = performance.now();
    const left = this.flashUntil - now;
    this.white.style.opacity = left <= 0 ? "0" : String(Math.min(1, (left / this.flashFor) * 1.7));
    this.hurtFrom = this.hurtFrom.filter((h) => {
      const k = (h.until - now) / 1200;
      if (k <= 0) {
        h.el.remove();
        return false;
      }
      const turn = -Math.atan2(-(h.x - x), -(h.z - z)) + yaw;
      h.el.style.transform = `rotate(${turn}rad)`;
      h.el.style.opacity = String(k);
      return true;
    });
  }

  dispose(): void {
    this.root.remove();
    this.dot.style.visibility = "";
    document.body.classList.remove("in-guns");
  }
}
