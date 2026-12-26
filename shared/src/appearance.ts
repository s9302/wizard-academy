// How a wizard looks besides hat and robe color: skin, hair, face (an
// expression, any number of features, and one accessory) and outfit.
// Everything here is free except some outfits (see unlocks.ts). Shared so the
// server can check choices and the client can draw them.

// Light to dark, then a few that aren't human (it's a school for wizards).
export const SKINS = [
  "porcelain",
  "ivory",
  "fair",
  "rosy",
  "peach",
  "light",
  "golden",
  "tan",
  "honey",
  "olive",
  "caramel",
  "bronze",
  "brown",
  "chestnut",
  "dark",
  "mahogany",
  "deep",
  "espresso",
  "elfin",
  "sylvan",
  "frost",
  "ember",
] as const;
export type Skin = (typeof SKINS)[number];
export const SKIN_COLORS: Record<Skin, string> = {
  porcelain: "#f6dfd0",
  ivory: "#f3e3c8",
  fair: "#efcfb4",
  rosy: "#efc2b0",
  peach: "#eab894",
  light: "#e3b892",
  golden: "#dcab72",
  tan: "#d29f74",
  honey: "#c99460",
  olive: "#b8875a",
  caramel: "#a8754a",
  bronze: "#9a6a42",
  brown: "#8f5f3c",
  chestnut: "#7a4e31",
  dark: "#6b4429",
  mahogany: "#5c3a24",
  deep: "#4a2e1d",
  espresso: "#3a2316",
  elfin: "#c9d3e6",
  sylvan: "#9cc49a",
  frost: "#b9c9f0",
  ember: "#d98a6a",
};

export const HAIRS = ["short", "long", "ponytail", "bun", "spiky", "curly", "braids", "mohawk", "buzz", "slick", "undercut", "topknot", "bob", "wavy", "halfup", "pigtails", "sidebraid", "locs", "afro", "tousled", "curtains", "pixie", "crownbraid", "ringlets", "bald"] as const;
export type Hair = (typeof HAIRS)[number];
export const HAIR_NAMES: Record<Hair, string> = {
  short: "Short",
  long: "Long",
  ponytail: "Ponytail",
  bun: "Bun",
  spiky: "Spiky",
  curly: "Curly",
  braids: "Braids",
  mohawk: "Mohawk",
  buzz: "Buzz cut",
  slick: "Slicked back",
  undercut: "Undercut",
  topknot: "Topknot",
  bob: "Bob with a fringe",
  wavy: "Long waves",
  halfup: "Half up",
  pigtails: "Pigtails",
  sidebraid: "Side braid",
  locs: "Locs",
  afro: "Afro",
  tousled: "Tousled",
  curtains: "Middle part",
  pixie: "Pixie cut",
  crownbraid: "Crown braid",
  ringlets: "Ringlets",
  bald: "Bald",
};

export const HAIR_COLORS = ["black", "brown", "chestnut", "auburn", "ginger", "blonde", "silver", "white", "violet", "teal", "sandy", "copper", "platinum", "crimson", "rose", "lavender", "sapphire", "emerald"] as const;
export type HairColor = (typeof HAIR_COLORS)[number];
export const HAIR_COLOR_VALUES: Record<HairColor, string> = {
  black: "#1c1714",
  brown: "#4a3020",
  chestnut: "#6e3f22",
  auburn: "#8a3324",
  ginger: "#c2602a",
  blonde: "#e0c06a",
  silver: "#b9bcc6",
  white: "#f0eee8",
  violet: "#7a4fd0",
  teal: "#2a9a96",
  sandy: "#a98556",
  copper: "#a8512a",
  platinum: "#efe3c0",
  crimson: "#b01f34",
  rose: "#e58aa8",
  lavender: "#b9a2e6",
  sapphire: "#2f5fc4",
  emerald: "#2f8f52",
};

// The expression (one).
export const FACES = ["smile", "grin", "calm", "surprised", "wink", "fierce", "smirk", "sleepy"] as const;
export type Face = (typeof FACES)[number];
export const FACE_NAMES: Record<Face, string> = {
  smile: "Smile",
  grin: "Big grin",
  calm: "Calm",
  surprised: "Surprised",
  wink: "Wink",
  fierce: "Fierce",
  smirk: "Smirk",
  sleepy: "Sleepy",
};

// The shape of the face (client/src/graphics/faceShape.ts bends it).
export const SHAPES = ["classic", "round", "long", "square", "heart", "narrow", "button", "strong"] as const;
export type Shape = (typeof SHAPES)[number];
export const SHAPE_NAMES: Record<Shape, string> = {
  classic: "Classic",
  round: "Round",
  long: "Long",
  square: "Square jaw",
  heart: "Heart-shaped",
  narrow: "Narrow",
  button: "Button nose",
  strong: "Strong nose",
};

// Features (any number at once).
export const FEATURES = ["beard", "mustache", "stubble", "freckles", "blush", "scar", "mole", "goatee", "longbeard", "lightning", "lines", "liner", "warpaint"] as const;
export type Feature = (typeof FEATURES)[number];
export const FEATURE_NAMES: Record<Feature, string> = {
  beard: "Beard",
  mustache: "Mustache",
  stubble: "Stubble",
  freckles: "Freckles",
  blush: "Rosy cheeks",
  scar: "Scar",
  mole: "Beauty mark",
  goatee: "Goatee",
  longbeard: "Long beard",
  lightning: "Lightning scar",
  lines: "Laugh lines",
  liner: "Eyeliner",
  warpaint: "War paint",
};
// You can only grow one of these.
export const BEARDS = ["stubble", "goatee", "beard", "longbeard"] as const satisfies readonly Feature[];

// An accessory (one, or none).
export const ACCESSORIES = ["none", "spectacles", "round", "sunglasses", "monocle", "eyepatch", "goggles", "earrings"] as const;
export type Accessory = (typeof ACCESSORIES)[number];
export const ACCESSORY_NAMES: Record<Accessory, string> = {
  none: "None",
  spectacles: "Spectacles",
  round: "Round glasses",
  sunglasses: "Sunglasses",
  monocle: "Monocle",
  eyepatch: "Eyepatch",
  goggles: "Goggles",
  earrings: "Earrings",
};

export const OUTFITS = ["robe", "tunic", "cloak", "scholar", "rogue", "druid", "monk", "battlemage", "archmage", "uniform", "gown", "wrap", "winter", "traveler", "duelist", "ranger", "gravecaller", "stargazer", "blazer", "mantle", "knit", "frock"] as const;
export type Outfit = (typeof OUTFITS)[number];
export const OUTFIT_NAMES: Record<Outfit, string> = {
  robe: "Wizard's robe",
  tunic: "Tunic and boots",
  cloak: "Hooded cloak",
  scholar: "Scholar's vest",
  rogue: "Rogue's leathers",
  druid: "Druid's leaf mantle",
  monk: "Monk's wraps",
  battlemage: "Battlemage armor",
  archmage: "Archmage regalia",
  uniform: "Academy uniform",
  gown: "Laced gown",
  wrap: "Wrapped robe",
  winter: "Winter coat and scarf",
  traveler: "Traveler's poncho",
  duelist: "Duelist's coat",
  ranger: "Ranger's cowl",
  gravecaller: "Gravecaller's rags",
  stargazer: "Stargazer's regalia",
  blazer: "Brass-button blazer",
  mantle: "Star mantle",
  knit: "Diamond slipover",
  frock: "High-collar frock coat",
};
// What students wear: the plain uniform, and each house's own.
export const UNIFORMS: readonly Outfit[] = ["uniform", "blazer", "mantle", "knit", "frock"];
// Outfits that must be unlocked first (ids in unlocks.ts).
export const LOCKED_OUTFITS: Partial<Record<Outfit, string>> = {
  rogue: "outfit:rogue",
  druid: "outfit:druid",
  monk: "outfit:monk",
  battlemage: "outfit:battlemage",
  archmage: "outfit:archmage",
  duelist: "outfit:duelist",
  ranger: "outfit:ranger",
  gravecaller: "outfit:gravecaller",
  stargazer: "outfit:stargazer",
};

// ---- The face, bit by bit ----

// Sliders on top of the face's shape: -100..100, 0 is how the shape has it.
// (client/src/graphics/faceShape.ts says what each one bends.) Names: what it
// is, and what it's like all the way to the left and to the right.
export const SCULPTS = {
  jaw: ["Jaw", "Slim", "Wide"],
  cheeks: ["Cheeks", "Hollow", "Full"],
  chin: ["Chin length", "Short", "Long"],
  chinWide: ["Chin width", "Pointed", "Broad"],
  ears: ["Ear size", "Small", "Large"],
  earPoint: ["Ear tips", "Rounded", "Pointed"],
  eyeSize: ["Eye size", "Small", "Large"],
  eyeApart: ["Eye spacing", "Close", "Wide"],
  eyeHigh: ["Eye height", "Low", "High"],
  eyeTilt: ["Eye tilt", "Droopy", "Upturned"],
  browThick: ["Brow thickness", "Thin", "Bushy"],
  browHigh: ["Brow height", "Low", "High"],
  browTilt: ["Brow angle", "Gentle", "Stern"],
  nose: ["Nose length", "Short", "Long"],
  noseWide: ["Nose width", "Narrow", "Wide"],
  noseTip: ["Nose tip", "Down", "Up"],
  noseBridge: ["Nose bridge", "Scooped", "Arched"],
  mouthWide: ["Mouth width", "Narrow", "Wide"],
  mouthHigh: ["Mouth height", "Low", "High"],
  lips: ["Lips", "Thin", "Full"],
  buff: ["Buffness", "Skinny", "Buff"], // (the one that's for the body: graphics/bodyShape.ts)
} as const satisfies Record<string, readonly [string, string, string]>;
export type SculptId = keyof typeof SCULPTS;
export const SCULPT_IDS = Object.keys(SCULPTS) as SculptId[];
export const SCULPT_MAX = 100;
// Only what isn't 0.
export type Sculpt = Partial<Record<SculptId, number>>;

// Eyes. (No choice: a color that suits the skin, always the same for the same
// person.)
export const EYE_COLOR_VALUES = {
  brown: "#5a3518",
  hazel: "#80602c",
  amber: "#b8781e",
  olive: "#5c6a2c",
  green: "#3f8a4c",
  emerald: "#1fa866",
  teal: "#2a9a96",
  blue: "#3f6a94",
  sky: "#4fa6e0",
  ice: "#a9d4ea",
  gray: "#7d8894",
  violet: "#7a5fd0",
  rose: "#d0608c",
  crimson: "#b8202c",
  gold: "#e0b02a",
  black: "#17120f",
} as const;
export type EyeColor = keyof typeof EYE_COLOR_VALUES;
export const EYE_COLORS = Object.keys(EYE_COLOR_VALUES) as EyeColor[];

// Makeup: on the lips, and over the eyes.
export const MAKEUP_VALUES = {
  rose: "#c2566a",
  red: "#a81426",
  coral: "#d8644a",
  plum: "#6a1f48",
  berry: "#8a2050",
  brown: "#6e3a28",
  gold: "#d0a02c",
  silver: "#b4bccc",
  blue: "#2f56b8",
  teal: "#1c8a86",
  green: "#2c8a4a",
  violet: "#6a3cc0",
  black: "#1a1418",
} as const;
export type Makeup = keyof typeof MAKEUP_VALUES;
export const MAKEUPS = Object.keys(MAKEUP_VALUES) as Makeup[];

// What you fly on. They all fly the same; some have to be unlocked.
export const BROOMS = ["school", "cleansweep", "besom", "willow", "nimbus", "firebolt", "storm", "wyrmfrost"] as const;
export type Broom = (typeof BROOMS)[number];
export const BROOM_NAMES: Record<Broom, string> = {
  school: "School broom",
  cleansweep: "Cleansweep Seven",
  besom: "Hedge witch's besom",
  willow: "Blossoming willow",
  nimbus: "Nimbus 2000",
  firebolt: "Firebolt",
  storm: "Stormrider",
  wyrmfrost: "Wyrmfrost",
};
export const LOCKED_BROOMS: Partial<Record<Broom, string>> = {
  firebolt: "broom:firebolt",
  storm: "broom:storm",
  wyrmfrost: "broom:wyrmfrost",
};

// The body under the clothes (client/src/graphics/bodyShape.ts bends it). Only
// how it looks: everyone's as tall, as fast and as easy to hit.
export const BODIES = ["boy", "girl"] as const;
export type Body = (typeof BODIES)[number];
export const BODY_NAMES: Record<Body, string> = { boy: "Boy", girl: "Girl" };
// Nobody can choose these: a giant is Hagrid, and a pupil one of the castle's schoolgirls.
export type Build = Body | "giant" | "pupil";

// What's left out is as it always was (so looks saved before there was a
// choice stay the same). eyeL: the left eye, if it has a color of its own.
export type Details = { body?: Build; sculpt?: Sculpt; eyes?: EyeColor; eyeL?: EyeColor; lipColor?: Makeup; shadow?: Makeup; broom?: Broom };
const DETAILS = ["body", "sculpt", "eyes", "eyeL", "lipColor", "shadow", "broom"] as const satisfies readonly (keyof Details)[];

export type Appearance = { skin: Skin; hair: Hair; hairColor: HairColor; face: Face; features: Feature[]; acc: Accessory; outfit: Outfit; shape: Shape } & Details;
export const DEFAULT_APPEARANCE: Appearance = { skin: "light", hair: "short", hairColor: "brown", face: "smile", features: [], acc: "none", outfit: "robe", shape: "classic" };

// Only the details, and only those there are.
export function detailsOf(a: Details): Details {
  return Object.fromEntries(DETAILS.filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
}

const RANDOM_FEATURES: readonly Feature[] = FEATURES.slice(0, 7); // (as many as there were: another number, and everyone would look different)

// A random look (bots, academy students), from a seed so it stays the same.
export function randomAppearance(seed: number): Appearance {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(r() * list.length)];
  const a: Appearance = {
    skin: pick(SKINS.slice(0, 18)),
    hair: pick(HAIRS),
    hairColor: pick(HAIR_COLORS.slice(0, 8)),
    face: pick(FACES),
    features: RANDOM_FEATURES.filter(() => r() < 0.15),
    acc: r() < 0.25 ? pick(ACCESSORIES.slice(1)) : "none",
    outfit: pick(["robe", "robe", "tunic", "cloak", "scholar", "uniform", "uniform", "gown", "wrap", "winter", "traveler", ...UNIFORMS.slice(1)] as const),
    shape: pick(SHAPES),
  };
  // (Last, so everyone keeps the face they had.)
  const hairy = a.features.some((f) => f === "beard" || f === "mustache" || f === "stubble");
  if (r() < 0.6 && !hairy) a.body = "girl";
  return a;
}

// Keep valid choices; anything else falls back to the default. Locked
// outfits need their unlock.
export function sanitizeAppearance(raw: Record<string, unknown>, unlocked: Set<string>): Appearance {
  const one = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
    typeof value === "string" && (options as readonly string[]).includes(value) ? (value as T) : fallback;
  let outfit = one(raw.outfit, OUTFITS, DEFAULT_APPEARANCE.outfit);
  const needs = LOCKED_OUTFITS[outfit];
  if (needs && !unlocked.has(needs)) outfit = DEFAULT_APPEARANCE.outfit;
  // Saved before faces had features and accessories: "bearded", "freckled"
  // and "spectacled" were faces of their own.
  const features = Array.isArray(raw.features) ? FEATURES.filter((f) => (raw.features as unknown[]).includes(f)) : [];
  let acc = one(raw.acc, ACCESSORIES, DEFAULT_APPEARANCE.acc);
  if (raw.face === "bearded" && !features.includes("beard")) features.push("beard");
  if (raw.face === "freckled" && !features.includes("freckles")) features.push("freckles");
  if (raw.face === "spectacled" && acc === "none") acc = "spectacles";
  const beard = BEARDS.filter((f) => features.includes(f)).at(-1);
  return {
    skin: one(raw.skin, SKINS, DEFAULT_APPEARANCE.skin),
    hair: one(raw.hair, HAIRS, DEFAULT_APPEARANCE.hair),
    hairColor: one(raw.hairColor, HAIR_COLORS, DEFAULT_APPEARANCE.hairColor),
    face: one(raw.face, FACES, DEFAULT_APPEARANCE.face),
    features: features.filter((f) => f === beard || !(BEARDS as readonly Feature[]).includes(f)),
    acc,
    outfit,
    shape: one(raw.shape, SHAPES, DEFAULT_APPEARANCE.shape),
    ...sanitizeDetails(raw, unlocked),
  };
}

function sanitizeDetails(raw: Record<string, unknown>, unlocked: Set<string>): Details {
  const some = <T extends string>(value: unknown, options: readonly T[]): T | undefined =>
    typeof value === "string" && (options as readonly string[]).includes(value) ? (value as T) : undefined;
  const sculpt: Sculpt = {};
  if (typeof raw.sculpt === "object" && raw.sculpt !== null) {
    for (const id of SCULPT_IDS) {
      const v = (raw.sculpt as Record<string, unknown>)[id];
      if (typeof v !== "number" || !Number.isFinite(v)) continue;
      const n = Math.round(Math.max(-SCULPT_MAX, Math.min(SCULPT_MAX, v)));
      if (n) sculpt[id] = n;
    }
  }
  const broom = some(raw.broom, BROOMS);
  const needs = broom && LOCKED_BROOMS[broom];
  const body = some(raw.body, BODIES);
  return detailsOf({
    body: body === "boy" ? undefined : body,
    sculpt: Object.keys(sculpt).length ? sculpt : undefined,
    eyes: some(raw.eyes, EYE_COLORS),
    eyeL: some(raw.eyeL, EYE_COLORS),
    lipColor: some(raw.lipColor, MAKEUPS),
    shadow: some(raw.shadow, MAKEUPS),
    broom: broom === "school" || (needs && !unlocked.has(needs)) ? undefined : broom,
  });
}
