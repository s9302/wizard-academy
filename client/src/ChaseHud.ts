// On-screen info for tag and infection: round state and timer, your role,
// banners when you're tagged, and the results panel at the end of a round.
// Like the parkour HUD, it only shows what the server decided.

import { PICKUPS, type PowerupKind } from "../../shared/src/combat.ts";
import type { RoundState } from "../../shared/src/protocol.ts";
import type { RoomMode } from "../../shared/src/rooms.ts";
import { BotControls } from "./BotControls.ts";
import { PausePages, pageTitle, roomSwitch } from "./ui/PausePages.ts";
import { LEVELS } from "../../shared/src/levels/index.ts";
import type { ServerClock } from "./ServerClock.ts";

function el(tag: string, id: string, parent: HTMLElement): HTMLElement {
  const node = document.createElement(tag);
  node.id = id;
  parent.appendChild(node);
  return node;
}

const clockText = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export class ChaseHud {
  private clock: ServerClock;
  private mode: RoomMode;
  private nameEl: HTMLElement; // the game and the map
  private timerEl: HTMLElement;
  private roleEl: HTMLElement;
  private bannerEl: HTMLElement;
  private resultsEl: HTMLElement;
  private bots: BotControls;
  private state: RoundState = "waiting";
  private endsAt: number | null = null;
  private chaser = false;
  private chaserCount = 0;
  private total = 0;
  private bannerTimer: number | undefined;
  private extras: HTMLElement; // in the pause panel: Respawn
  private mapBox: HTMLElement;
  private onMap: (map: string) => void;
  private pages = new PausePages();
  private grapple = false;
  private showGrapple: (on: boolean) => void;
  private showPowerups: (on: boolean) => void;
  private pocketEl: HTMLElement;

  // onBots: ask the server to add or remove a bot.
  // onMap: pick the next round's map; onUnstuck: back to a spawn point (also R).
  constructor(
    hud: HTMLElement,
    clock: ServerClock,
    mode: RoomMode,
    roomName: string,
    onBots: (action: "add" | "remove") => void,
    extra: { onMap: (map: string) => void; onUnstuck: () => void; onGrapple: (on: boolean) => void; onPowerups: (on: boolean) => void; switches: HTMLElement[] },
  ) {
    this.clock = clock;
    this.mode = mode;
    this.onMap = extra.onMap;
    this.extras = document.createElement("div");
    this.extras.id = "chase-extras";
    this.extras.onclick = (e) => e.stopPropagation();
    const respawn = document.createElement("button");
    respawn.type = "button";
    respawn.className = "secondary";
    respawn.textContent = "Respawn (R): stuck? back to a spawn point";
    respawn.onclick = () => extra.onUnstuck();
    this.mapBox = document.createElement("div");
    this.mapBox.id = "chase-maps";
    // Settings of the room, on or off for everyone.
    const grapple = roomSwitch("grapple-button", "Knight's grapple", "E pulls someone to you", extra.onGrapple);
    const powerups = roomSwitch("powerups-button", "Powerups", "Walk into one, F to use it", extra.onPowerups);
    this.showGrapple = grapple.set;
    this.showPowerups = powerups.set;
    this.setPowerups(true);
    const switches = document.createElement("div");
    switches.className = "switch-grid";
    switches.append(...extra.switches, powerups.button, grapple.button);
    this.pages.settings.append(pageTitle("This room"), switches, pageTitle("Bots"), document.getElementById("bot-controls")!);
    this.pages.map.append(this.mapBox);
    this.pages.addBack();
    this.extras.append(respawn);
    document.querySelector("#overlay .panel")!.appendChild(this.extras);

    // Bot controls live in the pause panel (press Esc), where the mouse is free.
    this.bots = new BotControls(onBots);
    const panel = el("div", "run", hud); // same look as the parkour panel
    this.nameEl = el("div", "run-name", panel);
    this.nameEl.textContent = roomName;
    this.timerEl = el("div", "run-timer", panel);
    this.roleEl = el("div", "run-progress", panel);
    this.bannerEl = el("div", "banner", hud);
    this.resultsEl = el("div", "results", hud);
    this.resultsEl.hidden = true;
    this.pocketEl = el("div", "chase-pocket", hud);
    this.pocketEl.hidden = true;
  }

  setPowerups(on: boolean): void {
    this.showPowerups(on);
  }

  // The powerup in your pocket, if any.
  powerup(kind: PowerupKind | null): void {
    this.pocketEl.hidden = !kind;
    if (!kind) return;
    const def = PICKUPS[kind];
    this.pocketEl.replaceChildren();
    const dot = document.createElement("span");
    dot.className = "pocket-dot";
    dot.style.background = def.color;
    const text = document.createElement("span");
    text.textContent = `F · ${def.name}`;
    const detail = document.createElement("small");
    detail.textContent = def.description ?? "";
    this.pocketEl.append(dot, text, detail);
  }

  cloaked(on: boolean): void {
    document.body.classList.toggle("stealthed", on); // the same dark edges as the arena's Vanish
  }

  // The map picker: one button per map; the next round's is highlighted.
  maps(list: string[], current: string, next: string): void {
    const here = LEVELS[current]?.name.replace(/ \(.*\)$/, "");
    if (here) this.nameEl.textContent = `${this.mode === "tag" ? "Tag" : "Infection"}: ${here}`;
    this.mapBox.replaceChildren();
    const title = document.createElement("div");
    title.className = "page-title";
    title.textContent = next === current ? "Map" : `Map (next round: ${LEVELS[next]?.name ?? next})`;
    this.mapBox.appendChild(title);
    // The Call of Duty maps (the ones in a file of their own) under a title of their own.
    const cod = document.createElement("div");
    cod.className = "page-title";
    cod.textContent = "Call of Duty maps";
    for (const id of [...list].sort((a, b) => Number(!!LEVELS[a]?.pack) - Number(!!LEVELS[b]?.pack))) {
      if (LEVELS[id]?.pack && !cod.parentElement) this.mapBox.appendChild(cod);
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.map = id;
      b.className = id === next ? "on" : "";
      b.textContent = `${LEVELS[id]?.name ?? id}${id === current ? " (now)" : ""}`;
      b.onclick = () => this.onMap(id);
      this.mapBox.appendChild(b);
    }
  }

  setGrapple(on: boolean): void {
    this.grapple = on;
    this.showGrapple(on);
  }

  get grappleOn(): boolean {
    return this.grapple;
  }

  dispose(): void {
    // (The bot buttons belong to the panel: the battle royale uses them too.)
    const bots = document.getElementById("bot-controls")!;
    document.querySelector("#overlay .panel")!.appendChild(bots);
    this.pages.dispose();
    this.extras.remove();
    this.cloaked(false);
  }

  get isChaser(): boolean {
    return this.chaser;
  }

  get playing(): boolean {
    return this.state === "playing";
  }

  round(state: RoundState, endsAt: number | null): void {
    this.state = state;
    this.endsAt = endsAt;
    if (state !== "ended") this.resultsEl.hidden = true;
    if (state === "countdown") this.banner("Get ready!", 1500);
    if (state === "playing") this.banner(this.chaser ? this.chaserBanner() : "Run!", 2500);
    this.updateRole();
  }

  // ids = current chasers; total = players in the room including you.
  chasers(ids: number[], myId: number, total: number): void {
    const wasChaser = this.chaser;
    this.chaser = ids.includes(myId);
    document.body.classList.toggle("role-it", this.chaser && this.mode === "tag");
    document.body.classList.toggle("role-cursed", this.chaser && this.mode === "infection");
    if (this.state === "playing" && this.chaser && !wasChaser) this.banner(this.chaserBanner(), 2500);
    if (this.state === "playing" && !this.chaser && wasChaser && this.mode === "tag") this.banner("Tagged! Now run!", 2000);
    this.chaserCount = ids.length;
    this.total = total;
    this.updateRole();
  }

  botCount(count: number, max: number): void {
    this.bots.update(count, max);
  }

  result(title: string, lines: string[]): void {
    this.resultsEl.replaceChildren();
    const h = document.createElement("h2");
    h.textContent = title; // textContent, never innerHTML: contains player names
    this.resultsEl.appendChild(h);
    for (const line of lines) {
      const div = document.createElement("div");
      div.textContent = line;
      this.resultsEl.appendChild(div);
    }
    this.resultsEl.hidden = false;
  }

  private chaserBanner(): string {
    return this.mode === "tag" ? "You're It! Tag someone (click)" : "You carry the curse! Touch them (click)";
  }

  private updateRole(): void {
    const { chaserCount, total } = this;
    if (this.state === "waiting") {
      this.roleEl.textContent = "Waiting for 2+ players \u00b7 Esc to add bots";
      return;
    }
    if (this.state !== "playing") {
      this.roleEl.textContent = this.state === "countdown" ? "Round starting" : "Round over";
      return;
    }
    if (this.mode === "tag") {
      this.roleEl.textContent = this.chaser ? "You're It! Click to tag" : "Don't get tagged";
    } else {
      const survivors = total - chaserCount;
      const role = this.chaser ? "You're cursed: click to spread it" : "Survive!";
      this.roleEl.textContent = chaserCount ? `${role} · ${survivors} survivor${survivors === 1 ? "" : "s"} left` : role;
    }
  }

  update(): void {
    const left = this.endsAt === null ? 0 : this.endsAt - this.clock.now();
    switch (this.state) {
      case "waiting":
        this.timerEl.textContent = "—";
        break;
      case "countdown":
        this.timerEl.textContent = `Starting in ${Math.max(1, Math.ceil(left / 1000))}`;
        break;
      case "playing":
        this.timerEl.textContent = clockText(left);
        break;
      case "ended":
        this.timerEl.textContent = `Next round in ${Math.max(1, Math.ceil(left / 1000))}`;
        break;
    }
  }

  private banner(text: string, ms: number): void {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add("show");
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.bannerEl.classList.remove("show"), ms);
  }
}
