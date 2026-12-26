// Who lives in the Forbidden Forest: what they look like, where they belong and
// what they have to say. The server moves them about (server/src/rooms/Wilds.ts),
// so everyone sees the same animals; the client draws them (client/src/hub/Wilds.ts).

import { PLACES, type PlaceId } from "./academyForest.ts";

export type WildKind = "unicorn" | "deer" | "thestral" | "hippogriff" | "centaur" | "spider" | "grawp";

// What it's doing, besides walking.
export const DOES = { nothing: 0, graze: 1, bow: 2, rear: 3, bite: 4, wave: 5 } as const;
export type Doing = (typeof DOES)[keyof typeof DOES];

export type Kind = {
  high: number; // its middle above the ground, at size 1 (m)
  wide: number; // how much room it takes: a circle this far around it (m)
  walk: number; // m/s
  run: number;
};
export const KINDS: Record<WildKind, Kind> = {
  unicorn: { high: 1.15, wide: 0.75, walk: 1.3, run: 8.5 },
  deer: { high: 1.15, wide: 0.75, walk: 1.2, run: 8 },
  thestral: { high: 1.15, wide: 0.8, walk: 1.1, run: 6 },
  hippogriff: { high: 1.15, wide: 0.85, walk: 1.2, run: 6 },
  centaur: { high: 1.15, wide: 0.75, walk: 1.5, run: 6 },
  spider: { high: 0.55, wide: 0.7, walk: 1.2, run: 5.8 },
  grawp: { high: 2.475, wide: 1.1, walk: 1.3, run: 2.2 },
};

export type Wild = {
  id: string;
  kind: WildKind;
  name: string; // (what charms, and the hint to talk to it, call it)
  model: string;
  colors: Record<string, string>;
  size: number;
  place: PlaceId;
  roam: number; // how far from the middle of it (m)
  lines?: string[]; // it talks
};

const coat = (a: string, b: string, more: Record<string, string> = {}) => ({ coat: a, coat2: b, ...more });
const WHITE = coat("#dfe3ea", "#ffffff", { mane: "#cfd6e4", mane2: "#f8fbff", horn: "#f1e6c4", hoof: "#c9a75a" });
const FOAL = coat("#d9b45e", "#f4dfa0", { mane: "#e8cf8a", mane2: "#fff2c4", horn: "#f7ecd0", hoof: "#c9a75a" });
const SPIDER = coat("#15110f", "#4a3a2e", { shell: "#241b17", eyes: "#0a0a0c" });
const RUST = coat("#1c1210", "#6a3f28", { shell: "#2b1a14", eyes: "#0a0a0c" });

const make = (kind: WildKind, place: PlaceId, name: string, model: string, size: number, colors: Record<string, string>, more: Partial<Wild> = {}): Omit<Wild, "id"> => ({ kind, place, name, model, size, colors, roam: PLACES[place].r - 1.5, ...more });

const list: Omit<Wild, "id">[] = [
  make("centaur", "centaurs", "Firenze", "centaurA", 1.08, coat("#c9a15a", "#f0dca8", { skin: "#d9a57c", skin2: "#edc7a2", hair: "#efe2b6", hair2: "#fff6d8", iris: "#4f9fd8" }), {
    lines: [
      "Mars is bright tonight.",
      "You walk loudly for someone so small. The forest has known you were here since the gate.",
      "Follow the path west and you will find a pool. If you go softly, what drinks there may not run from you.",
      "I once carried one of your kind upon my back. The others still speak of it. Mostly to each other.",
    ],
  }),
  make("centaur", "centaurs", "Bane", "centaurB", 1.12, coat("#0f0d0e", "#3a3230", { skin: "#8a5a3e", skin2: "#b07c58", hair: "#0c0a0b", hair2: "#2c2626", iris: "#3a2a1c" }), {
    lines: [
      "This is our forest, human. We let you pass because you are a foal.",
      "We do not carry humans. We do not fetch for humans. We are not here to be asked where the unicorns are.",
      "The spiders took the hollow in the west, and more of the forest every year. Go there if you like. It is no concern of ours.",
    ],
  }),
  make("centaur", "centaurs", "Ronan", "centaurB", 1.1, coat("#5a2c18", "#a8613a", { skin: "#c08a62", skin2: "#dcae88", hair: "#7a2412", hair2: "#c25a2e", iris: "#5a7a3a" }), {
    lines: [
      "Good evening to you. Students, are you? And do you learn much, up at the school?",
      "Mars is bright tonight. Unusually bright.",
      "Always the innocent are the first victims. So it has been for ages past, so it is now.",
      "...No, I have not seen anything unusual. The forest hides many secrets.",
    ],
  }),
  make("centaur", "centaurs", "Magorian", "centaurA", 1.1, coat("#4a2614", "#8a5030", { skin: "#a5714c", skin2: "#c99a72", hair: "#1c1310", hair2: "#4a342a", iris: "#4a3620" }), {
    lines: [
      "You stand in the circle of the herd. Look, but touch nothing.",
      "These stones were set when the castle was a drawing. They still keep better time than your clock tower.",
      "The giant? He pulls up our trees. We have spoken to Hagrid about it. We have spoken to him many times.",
    ],
  }),
  make("unicorn", "pool", "a unicorn", "unicorn", 1.02, WHITE),
  make("unicorn", "pool", "a unicorn", "unicorn", 0.98, WHITE),
  make("unicorn", "pool", "a unicorn foal", "unicorn", 0.58, FOAL),
  make("deer", "deer", "a stag", "stag", 0.9, {}),
  make("deer", "deer", "a doe", "doe", 0.82, {}),
  make("deer", "deer", "a doe", "doe", 0.78, {}),
  make("deer", "deer", "a fawn", "doe", 0.52, {}),
  make("thestral", "thestrals", "a thestral", "thestral", 1.06, {}),
  make("thestral", "thestrals", "a thestral", "thestral", 1, {}),
  make("thestral", "thestrals", "a young thestral", "thestral", 0.7, {}),
  make("hippogriff", "paddock", "Buckbeak", "hippogriff", 1.12, {}, { roam: 5 }),
  make("grawp", "grawp", "Grawp", "grawp", 1, {}, {
    roam: 7,
    lines: ["HAGGER?", "...", "Small. SMALL ONE. Grawp not squash.", "Grawp find tree. Grawp pull tree. Good tree.", "HERMY?", "Bye-bye, small one."],
  }),
  make("spider", "spiders", "Aragog", "spider", 2.5, coat("#4a463f", "#a39c8c", { shell: "#5a554c", eyes: "#c9d2d6" }), {
    roam: 0,
    lines: [
      "Who is it? ... Hagrid? Is that you?",
      "You are not Hagrid. I am blind, but I know a small wizard when I hear one breathing.",
      "I came to this land in a traveler's pocket. Hagrid was only a boy. He fed me scraps from the table.",
      "My sons and daughters do not harm Hagrid, on my command. But I cannot deny them fresh meat, when it wanders so willingly into our midst.",
      "They don't care for light, my children. Nor for charms. That is all the kindness I have for you. Goodbye, friend of Hagrid.",
    ],
  }),
  ...Array.from({ length: 9 }, (_, i) => make("spider", "spiders", "a spider", "spider", [1.25, 0.9, 1.05, 0.75, 1.4, 1, 0.85, 1.15, 0.7][i], i % 3 === 1 ? RUST : SPIDER, { roam: i < 6 ? 13 : 24 })),
];
export const WILDS: Wild[] = list.map((w, i) => ({ id: `wild${i}`, ...w }));
export const isWild = (id: unknown): id is string => typeof id === "string" && WILDS.some((w) => w.id === id);

export const FEARS = 8; // m: how near an animal lets you come at a run
export const BITES = 4; // this many, and they have you
