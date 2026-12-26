// The Wardrobe: everything about how your wizard looks. On the left you see
// them, in the middle are the parts to change, on the right the choices, each
// with a picture of you wearing it.
//
// It's built once and then kept up to date (every control knows how to show
// what's chosen), so it doesn't jump back to the top at every click and a
// slider can be dragged.

import {
  ACCESSORIES,
  ACCESSORY_NAMES,
  BEARDS,
  BODIES,
  BODY_NAMES,
  BROOM_NAMES,
  BROOMS,
  type Details,
  EYE_COLOR_VALUES,
  EYE_COLORS,
  type EyeColor,
  FACE_NAMES,
  FACES,
  type Feature,
  FEATURE_NAMES,
  FEATURES,
  HAIR_COLOR_VALUES,
  HAIR_COLORS,
  HAIR_NAMES,
  HAIRS,
  LOCKED_BROOMS,
  LOCKED_OUTFITS,
  MAKEUP_VALUES,
  MAKEUPS,
  type Makeup,
  OUTFIT_NAMES,
  OUTFITS,
  SCULPT_IDS,
  SCULPT_MAX,
  type Sculpt,
  type SculptId,
  SCULPTS,
  SHAPE_NAMES,
  SHAPES,
  SKIN_COLORS,
  SKINS,
} from "../../../shared/src/appearance.ts";
import { HAT_NAMES, HATS, type Loadout, lookOf, ROBE_COLORS, ROBE_NAMES, ROBES } from "../../../shared/src/unlocks.ts";
import { el } from "./elements.ts";
import { type Framing, type Thumb, WardrobePreview } from "./WardrobePreview.ts";

type Change = Partial<Loadout>;
type Option = { name: string; change: (l: Loadout) => Change; on: (l: Loadout) => boolean; lock?: string; color?: string };

const SECTIONS: { id: string; name: string; view: Framing; build: (w: Wardrobe) => void }[] = [
  {
    id: "body",
    name: "Body",
    view: "body",
    build: (w) => {
      w.cards("Body type", "body", BODIES.map((v) => ({ name: BODY_NAMES[v], change: () => ({ body: v === "boy" ? undefined : v }), on: (l) => (l.body ?? "boy") === v })));
      w.sliders("Build", ["buff"]);
      w.note("All clothes, hair and faces go with every body. It only changes how you look: big muscles don't hit any harder.");
    },
  },
  {
    id: "outfit",
    name: "Outfit",
    view: "body",
    build: (w) => {
      w.colors("Color", ROBES.map((v) => ({ name: ROBE_NAMES[v], color: v === "auto" ? "conic-gradient(#e86f6f, #e8d46f, #6fe8a8, #6f8fe8, #c86fe8, #e86f6f)" : ROBE_COLORS[v], change: () => ({ robe: v }), on: (l) => l.robe === v, lock: `robe:${v}` })));
      w.cards("Clothes", "body", OUTFITS.map((v) => ({ name: OUTFIT_NAMES[v], change: () => ({ outfit: v }), on: (l) => l.outfit === v, lock: LOCKED_OUTFITS[v] })));
    },
  },
  {
    id: "hat",
    name: "Hat",
    view: "body",
    build: (w) => w.cards("Hat", "head", HATS.map((v) => ({ name: HAT_NAMES[v], change: () => ({ hat: v }), on: (l) => l.hat === v, lock: `hat:${v}` }))),
  },
  {
    id: "hair",
    name: "Hair",
    view: "face",
    build: (w) => {
      w.colors("Color", HAIR_COLORS.map((v) => ({ name: title(v), color: HAIR_COLOR_VALUES[v], change: () => ({ hairColor: v }), on: (l) => l.hairColor === v })));
      // (Without the hat: you'd hardly see any of it.)
      w.cards("Style", "hair", HAIRS.map((v) => ({ name: HAIR_NAMES[v], change: () => ({ hair: v }), on: (l) => l.hair === v })), { hat: "none" });
    },
  },
  {
    id: "beard",
    name: "Facial hair",
    view: "face",
    build: (w) => {
      const beard = (l: Loadout) => l.features.find((f) => (BEARDS as readonly Feature[]).includes(f));
      const others = (l: Loadout) => l.features.filter((f) => !(BEARDS as readonly Feature[]).includes(f));
      w.cards("Beard", "face", [
        { name: "None", change: (l) => ({ features: others(l) }), on: (l) => !beard(l) },
        ...BEARDS.map((v): Option => ({ name: FEATURE_NAMES[v], change: (l) => ({ features: [...others(l), v] }), on: (l) => beard(l) === v })),
      ]);
      w.cards("Mustache", "face", [
        { name: "None", change: (l) => ({ features: l.features.filter((f) => f !== "mustache") }), on: (l) => !l.features.includes("mustache") },
        { name: "Mustache", change: (l) => ({ features: [...l.features.filter((f) => f !== "mustache"), "mustache"] }), on: (l) => l.features.includes("mustache") },
      ]);
    },
  },
  {
    id: "face",
    name: "Skin & face",
    view: "face",
    build: (w) => {
      w.colors("Skin", SKINS.map((v) => ({ name: title(v), color: SKIN_COLORS[v], change: () => ({ skin: v }), on: (l) => l.skin === v })));
      w.sliders("Fine-tune", ["jaw", "cheeks", "chin", "chinWide"]);
      w.cards("Start from", "face", SHAPES.map((v) => ({ name: SHAPE_NAMES[v], change: () => ({ shape: v }), on: (l) => l.shape === v })));
    },
  },
  {
    id: "eyes",
    name: "Eyes & brows",
    view: "face",
    build: (w) => {
      const eyes = (part: "eyes" | "eyeL", none: string): Option[] => [
        { name: none, change: () => ({ [part]: undefined }), on: (l) => !l[part] },
        ...EYE_COLORS.map((v: EyeColor): Option => ({ name: title(v), color: EYE_COLOR_VALUES[v], change: () => ({ [part]: v }), on: (l) => l[part] === v })),
      ];
      w.colors("Eye color", eyes("eyes", "Natural"));
      w.colors("Left eye", eyes("eyeL", "Same as the right"));
      w.sliders("Eyes", ["eyeSize", "eyeApart", "eyeHigh", "eyeTilt"]);
      w.sliders("Brows", ["browThick", "browHigh", "browTilt"]);
    },
  },
  {
    id: "nose",
    name: "Nose & ears",
    view: "face",
    build: (w) => {
      w.sliders("Nose", ["nose", "noseWide", "noseTip", "noseBridge"]);
      w.sliders("Ears", ["ears", "earPoint"]);
    },
  },
  {
    id: "mouth",
    name: "Mouth",
    view: "face",
    build: (w) => {
      w.sliders("Shape", ["mouthWide", "mouthHigh", "lips"]);
      w.cards("Expression", "face", FACES.map((v) => ({ name: FACE_NAMES[v], change: () => ({ face: v }), on: (l) => l.face === v })));
    },
  },
  {
    id: "marks",
    name: "Makeup & marks",
    view: "face",
    build: (w) => {
      const makeup = (part: "lipColor" | "shadow"): Option[] => [
        { name: "None", change: () => ({ [part]: undefined }), on: (l) => !l[part] },
        ...MAKEUPS.map((v: Makeup): Option => ({ name: title(v), color: MAKEUP_VALUES[v], change: () => ({ [part]: v }), on: (l) => l[part] === v })),
      ];
      w.colors("Lip color", makeup("lipColor"));
      w.colors("Eye shadow", makeup("shadow"));
      const marks = FEATURES.filter((f) => f !== "mustache" && !(BEARDS as readonly Feature[]).includes(f));
      w.cards("Marks (as many as you like)", "face", marks.map((v) => ({ name: FEATURE_NAMES[v], change: (l) => ({ features: l.features.includes(v) ? l.features.filter((f) => f !== v) : [...l.features, v] }), on: (l) => l.features.includes(v) })), undefined, true);
    },
  },
  {
    id: "acc",
    name: "Accessories",
    view: "face",
    build: (w) => w.cards("Accessory", "face", ACCESSORIES.map((v) => ({ name: ACCESSORY_NAMES[v], change: () => ({ acc: v }), on: (l) => l.acc === v }))),
  },
  {
    id: "broom",
    name: "Broom",
    view: "broom",
    build: (w) => {
      w.cards("Broom", "broom", BROOMS.map((v) => ({ name: BROOM_NAMES[v], change: () => ({ broom: v === "school" ? undefined : v }), on: (l) => (l.broom ?? "school") === v, lock: LOCKED_BROOMS[v] })));
      w.note("They all fly at the same speed. Press B outside to get on.");
    },
  },
];

const title = (s: string): string => s[0].toUpperCase() + s.slice(1);
let lastSection = "body"; // (where you were when you closed it)

export class Wardrobe {
  private readonly preview: WardrobePreview;
  private readonly options: HTMLElement;
  private readonly tabs = new Map<string, HTMLButtonElement>();
  private readonly views = new Map<Framing, HTMLButtonElement>();
  private readonly undoButton: HTMLButtonElement;
  private readonly locked: (id: string) => string | null;
  private readonly onChange: (loadout: Loadout) => void;
  private now: Loadout;
  private readonly before: Loadout[] = []; // to undo
  private sliding = false;
  private syncs: ((l: Loadout) => void)[] = []; // what the open section has to show
  private pictures: ((l: Loadout) => Thumb)[] = [];
  private pictureTimer: number | undefined;

  constructor(parent: HTMLElement, id: number, loadout: Loadout, locked: (id: string) => string | null, change: (loadout: Loadout) => void) {
    this.now = loadout;
    this.locked = locked;
    this.onChange = change;
    this.preview = new WardrobePreview(id, lookOf(loadout));
    const root = el("div", parent, "", "wardrobe");
    const stage = el("div", root, "", "wardrobe-stage");
    stage.appendChild(this.preview.canvas);
    const top = el("div", stage, "", "wardrobe-bar top");
    for (const [view, name] of [["body", "Full body"], ["face", "Face"], ["broom", "On a broom"]] as const) {
      this.views.set(view, button(top, name, () => this.look(view)));
    }
    const bottom = el("div", stage, "", "wardrobe-bar bottom");
    this.undoButton = button(bottom, "Undo", () => this.undo());
    button(bottom, "Surprise me", () => this.surprise()).title = "A whole new look, at random";
    const nav = el("nav", root, "", "wardrobe-nav");
    nav.setAttribute("aria-label", "What to change");
    for (const s of SECTIONS) this.tabs.set(s.id, button(nav, s.name, () => this.open(s.id)));
    this.options = el("div", root, "", "wardrobe-options");
    this.open(lastSection);
  }

  // What's worn now (the server may have turned something down).
  show(loadout: Loadout): void {
    if (this.sliding || JSON.stringify(loadout) === JSON.stringify(this.now)) {
      for (const sync of this.syncs) sync(this.now); // (something may have been unlocked)
      return;
    }
    this.now = loadout;
    this.refresh();
  }

  dispose(): void {
    window.clearTimeout(this.pictureTimer);
    this.preview.dispose();
  }

  private open(id: string): void {
    const section = SECTIONS.find((s) => s.id === id)!;
    lastSection = id;
    for (const [k, tab] of this.tabs) press(tab, k === id);
    this.tabs.get(id)!.scrollIntoView({ block: "nearest", inline: "nearest" });
    this.syncs = [];
    this.pictures = [];
    this.options.replaceChildren();
    this.options.scrollTop = 0;
    el("h2", this.options, section.name);
    section.build(this);
    this.look(section.view);
    this.refresh();
    this.draw();
  }

  private look(view: Framing): void {
    this.preview.look(view);
    for (const [k, b] of this.views) press(b, k === view);
  }

  // ---- Changing something ----

  private change(change: Change, undoable = true): void {
    if (undoable) this.remember();
    this.set({ ...this.now, ...change });
  }

  private remember(): void {
    this.before.push(this.now);
    if (this.before.length > 100) this.before.shift();
  }

  private set(loadout: Loadout): void {
    this.now = loadout;
    this.onChange(loadout);
    this.refresh();
  }

  private undo(): void {
    const last = this.before.pop();
    if (last) this.set(last);
  }

  // Only of what's unlocked. Faces stay within reason: most sliders near the
  // middle.
  private surprise(): void {
    const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
    const free = <T extends string>(list: readonly T[], lock: (v: T) => string | undefined) => pick(list.filter((v) => !lock(v) || !this.locked(lock(v)!)));
    const chance = (k: number) => Math.random() < k;
    const sculpt: Sculpt = {};
    for (const id of SCULPT_IDS) {
      const v = Math.round((Math.random() + Math.random() + Math.random() - 1.5) * 9) * 10;
      if (v && chance(0.7)) sculpt[id] = Math.max(-SCULPT_MAX, Math.min(SCULPT_MAX, v));
    }
    const marks = FEATURES.filter((f) => f !== "mustache" && !(BEARDS as readonly Feature[]).includes(f));
    const details: Details = {
      sculpt,
      eyes: chance(0.8) ? pick(EYE_COLORS) : undefined,
      eyeL: chance(0.06) ? pick(EYE_COLORS) : undefined,
      lipColor: chance(0.2) ? pick(MAKEUPS) : undefined,
      shadow: chance(0.2) ? pick(MAKEUPS) : undefined,
      broom: free(BROOMS, (v) => LOCKED_BROOMS[v]),
    };
    this.change({
      ...details,
      body: chance(0.5) ? "girl" : undefined,
      skin: pick(chance(0.9) ? SKINS.slice(0, 18) : SKINS),
      hair: pick(HAIRS),
      hairColor: pick(HAIR_COLORS),
      face: pick(FACES),
      shape: pick(SHAPES),
      features: [...marks.filter(() => chance(0.1)), ...(chance(0.25) ? [pick(BEARDS)] : []), ...(chance(0.12) ? (["mustache"] as const) : [])],
      acc: chance(0.3) ? pick(ACCESSORIES) : "none",
      outfit: free(OUTFITS, (v) => LOCKED_OUTFITS[v]),
      hat: chance(0.4) ? "none" : free(HATS, (v) => `hat:${v}`),
      robe: free(ROBES, (v) => `robe:${v}`),
    });
  }

  private refresh(): void {
    this.preview.setLook(lookOf(this.now));
    this.undoButton.disabled = !this.before.length;
    for (const sync of this.syncs) sync(this.now);
    // The small pictures wait until you're done for a moment.
    window.clearTimeout(this.pictureTimer);
    this.pictureTimer = window.setTimeout(() => this.draw(), 350);
  }

  private draw(): void {
    window.clearTimeout(this.pictureTimer);
    this.preview.picture(this.pictures.map((p) => p(this.now)));
  }

  // ---- What sections are made of ----

  private group(name: string): { box: HTMLElement; header: HTMLElement; chosen: HTMLElement } {
    const box = el("section", this.options, "", "wardrobe-group");
    const header = el("header", box);
    el("b", header, name);
    return { box, header, chosen: el("span", header) };
  }

  note(text: string): void {
    el("p", this.options, text, "panel-hint").style.marginTop = "14px";
  }

  // Pictures to choose from. seen: what else is different in them.
  cards(name: string, of: Thumb["of"], options: Option[], seen: Change = {}, many = false): void {
    const { box, chosen } = this.group(name);
    const grid = el("div", box, "", of === "broom" ? "look-cards big" : "look-cards");
    const all = options.map((o) => {
      const card = button(grid, "", () => (many || !o.on(this.now)) && this.change(o.change(this.now)), "look-card");
      const canvas = el("canvas", card);
      [canvas.width, canvas.height] = of === "broom" ? [400, 180] : of === "body" ? [220, 280] : [220, 220];
      el("span", card, o.name);
      const lock = el("small", card);
      this.pictures.push((l) => ({ canvas, of, look: lookOf({ ...l, ...(of === "face" ? { hat: "none" } : {}), ...(many && o.on(l) ? {} : o.change(l)), ...seen }) }));
      return { o, card, lock };
    });
    this.syncs.push((l) => {
      for (const { o, card, lock } of all) {
        const why = o.lock ? this.locked(o.lock) : null;
        card.disabled = !!why;
        lock.textContent = why ?? "";
        lock.hidden = !why;
        press(card, o.on(l));
      }
      chosen.textContent = many ? "" : (options.find((o) => o.on(l))?.name ?? "");
    });
  }

  colors(name: string, options: Option[]): void {
    const { box, chosen } = this.group(name);
    const row = el("div", box, "", "look-colors");
    const all = options.map((o) => {
      const dot = button(row, "", () => !o.on(this.now) && this.change(o.change(this.now)), o.color ? "" : "none");
      if (o.color) dot.style.background = o.color;
      return { o, dot };
    });
    this.syncs.push((l) => {
      for (const { o, dot } of all) {
        const why = o.lock ? this.locked(o.lock) : null;
        dot.disabled = !!why;
        dot.title = why ? `${o.name}: ${why}` : o.name;
        dot.setAttribute("aria-label", dot.title);
        press(dot, o.on(l));
      }
      chosen.textContent = options.find((o) => o.on(l))?.name ?? "";
    });
  }

  sliders(name: string, ids: SculptId[]): void {
    const { box, header } = this.group(name);
    const without = (l: Loadout, gone: SculptId[]): Sculpt => Object.fromEntries(Object.entries(l.sculpt ?? {}).filter(([k]) => !gone.includes(k as SculptId)));
    const reset = button(header, "Reset", () => this.change({ sculpt: without(this.now, ids) }));
    const grid = el("div", box, "", "look-sliders");
    const all = ids.map((id) => {
      const [label, low, high] = SCULPTS[id];
      const row = el("label", grid, "", "look-slider");
      el("span", row, label);
      const value = el("output", row);
      const input = el("input", row);
      input.type = "range";
      [input.min, input.max, input.step] = [`${-SCULPT_MAX}`, `${SCULPT_MAX}`, "5"];
      input.title = "Double-click for the middle";
      el("small", row, low);
      el("small", row, high);
      const to = (v: number) => this.change({ sculpt: { ...without(this.now, [id]), ...(v ? { [id]: v } : {}) } }, false);
      input.oninput = () => {
        // (One drag is one thing to undo.)
        if (!this.sliding) this.remember();
        this.sliding = true;
        to(input.valueAsNumber);
      };
      input.onchange = () => (this.sliding = false);
      input.ondblclick = () => this.now.sculpt?.[id] && (this.remember(), to(0));
      return { id, input, value };
    });
    this.syncs.push((l) => {
      for (const { id, input, value } of all) {
        const v = l.sculpt?.[id] ?? 0;
        if (input.valueAsNumber !== v) input.value = `${v}`;
        value.textContent = v > 0 ? `+${v}` : `${v}`;
      }
      reset.disabled = !ids.some((id) => l.sculpt?.[id]);
    });
  }
}

function button(parent: HTMLElement, text: string, click: () => void, className = ""): HTMLButtonElement {
  const b = el("button", parent, text, className);
  b.type = "button";
  b.onclick = click;
  return b;
}

function press(b: HTMLButtonElement, on: boolean): void {
  b.classList.toggle("on", on);
  b.setAttribute("aria-pressed", String(on));
}
