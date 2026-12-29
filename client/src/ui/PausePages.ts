// The Esc panel in tag, infection and the battle royale, in three pages: the
// menu everyone knows, the game's settings, and the map. The menu is whatever is
// in the panel already; it's out of sight while one of the others is up.

export type PageId = "menu" | "settings" | "map";
const NAMES: Record<PageId, string> = { menu: "Menu", settings: "Settings", map: "Map" };

export class PausePages {
  readonly settings = document.createElement("div");
  readonly map = document.createElement("div");
  readonly top = document.createElement("div"); // on every page: the tabs (and what's put under them)
  private panel = document.querySelector<HTMLElement>("#overlay .panel")!;
  private tabs = new Map<PageId, HTMLButtonElement>();

  constructor() {
    this.top.id = "pause-top";
    const bar = document.createElement("div");
    bar.id = "pause-tabs";
    for (const id of Object.keys(NAMES) as PageId[]) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.page = id;
      b.textContent = NAMES[id];
      b.onclick = () => this.show(id);
      this.tabs.set(id, b);
      bar.appendChild(b);
    }
    this.top.appendChild(bar);
    this.settings.id = "page-settings";
    this.map.id = "page-map";
    for (const e of [this.top, this.settings, this.map]) {
      e.classList.add("pause-page");
      e.onclick = (ev) => ev.stopPropagation(); // not "click to resume"
    }
    this.panel.prepend(this.top);
    this.panel.append(this.settings, this.map);
    this.panel.classList.add("paged");
    document.addEventListener("pointerlockchange", this.onLock);
    this.show("menu");
  }

  show(page: PageId): void {
    this.panel.dataset.page = page;
    this.settings.hidden = page !== "settings";
    this.map.hidden = page !== "map";
    for (const [id, b] of this.tabs) b.classList.toggle("on", id === page);
    this.panel.scrollTop = 0;
  }

  // Under everything on both pages: the way back (the menu says "Click to resume").
  addBack(): void {
    for (const page of [this.settings, this.map]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pause-back";
      b.textContent = "Back to the game";
      b.onclick = () => document.getElementById("overlay")!.click(); // (main.ts takes it from there)
      page.appendChild(b);
    }
  }

  // Back in the game: next time it opens on the menu.
  private onLock = (): void => {
    if (document.pointerLockElement) this.show("menu");
  };

  dispose(): void {
    document.removeEventListener("pointerlockchange", this.onLock);
    this.panel.classList.remove("paged");
    delete this.panel.dataset.page;
    for (const e of [this.top, this.settings, this.map]) e.remove();
  }
}

// A title over part of a page.
export function pageTitle(text: string): HTMLElement {
  const e = document.createElement("div");
  e.className = "page-title";
  e.textContent = text;
  return e;
}

// A setting of the room, on or off for everyone. `set` shows what it is now.
export function roomSwitch(id: string, name: string, hint: string, onClick: (on: boolean) => void): { button: HTMLButtonElement; set: (on: boolean) => void } {
  const button = document.createElement("button");
  button.type = "button";
  button.id = id;
  button.className = "room-switch";
  const words = document.createElement("span");
  const title = document.createElement("strong");
  title.textContent = name;
  const small = document.createElement("small");
  small.textContent = hint;
  words.append(title, small);
  const state = document.createElement("span");
  state.className = "switch-state";
  button.append(words, state);
  let now = false;
  const set = (on: boolean): void => {
    now = on;
    state.textContent = on ? "ON" : "OFF";
    button.classList.toggle("on", on);
  };
  button.onclick = () => onClick(!now);
  set(false);
  return { button, set };
}

// A setting of the room with more than two answers: a button for each.
// (start: the answer to show before the room says otherwise; the first by default.)
export function roomChoice<T extends string>(id: string, name: string, hint: string, names: Record<T, string>, onClick: (value: T) => void, start?: T): { box: HTMLElement; set: (value: T) => void } {
  const box = document.createElement("div");
  box.id = id;
  box.className = "room-switch";
  const words = document.createElement("span");
  const title = document.createElement("strong");
  title.textContent = name;
  const small = document.createElement("small");
  small.textContent = hint;
  words.append(title, small);
  const row = document.createElement("span");
  row.className = "choice-row";
  const values = Object.keys(names) as T[];
  const buttons = values.map((value) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.value = value;
    b.textContent = names[value];
    b.onclick = () => onClick(value);
    return b;
  });
  row.append(...buttons);
  box.append(words, row);
  const set = (value: T): void => {
    for (const b of buttons) b.classList.toggle("on", b.dataset.value === value);
    box.classList.toggle("on", value !== values[0]);
  };
  set(start ?? values[0]);
  return { box, set };
}
