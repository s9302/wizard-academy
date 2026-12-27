// What players (and bots, and academy students) look like: a person with
// jointed arms and legs, a face, hair, an outfit in their robe color, a hat,
// and a floating name tag. All of it comes from their Wardrobe choices (Look).
//
// The group's origin is the capsule center, matching the networked
// position; the feet are 0.9 m below it.
//
// The parts are models (models/people.py). This file picks the ones for a look
// and pours them into one mesh (graphics/figure.ts) around a skeleton
// (motion/rig.ts); motion/avatarMotion.ts moves that.

import { HOUSES } from "../../shared/src/houses.ts";
import * as THREE from "three";
import { PLAYER_HALF_HEIGHT, PLAYER_RADIUS } from "../../shared/src/constants.ts";
import { isGun } from "../../shared/src/guns.ts";
import type { Held } from "./motion/clips.ts";
import { type Broom, EYE_COLOR_VALUES, type Feature, type Hair, HAIR_COLOR_VALUES, MAKEUP_VALUES, type Makeup, type Outfit, type Skin, SKIN_COLORS } from "../../shared/src/appearance.ts";
import { DEFAULT_LOOK, type Hat, type Look, ROBE_COLORS } from "../../shared/src/unlocks.ts";
import { bodyShape } from "./graphics/bodyShape.ts";
import { bendEyes, bendFace, growBeard, trimBeard, trimmed } from "./graphics/faceShape.ts";
import { Figure, type FigurePart, type Slot, SLOTS } from "./graphics/figure.ts";
import { hasModel, model } from "./graphics/models.ts";
import { discard } from "./graphics/screen.ts";
import { bowDraw, type Dangle, type Extras, GRIPS_AT, type Ground, Motion, type Moves, SEAT, type Stick } from "./motion/avatarMotion.ts";
import type { EmoteId } from "../../shared/src/emotes.ts";
import { EMOTE_MOVES } from "./motion/emotes.ts";
import { Eyes } from "./motion/eyes.ts";
import { Face, type Feeling } from "./motion/face.ts";
import { speak } from "./motion/speech.ts";
import type { Heard } from "./audio/voice.ts";
import { fallDown, poseOf } from "./motion/fall.ts";
import { FOREARM, HEAD_Y, HIPS_Y, type Joints, makeJoints, SHOULDER_X, SHOULDER_Y, UPPER_ARM } from "./motion/rig.ts";
import { Skirt } from "./motion/skirt.ts";
import { chiRing, disposeWeapon, heldMesh, heldParts, makeWeapon, PLAIN, setBowDraw, WAND_TIP } from "./royale/WeaponModels.ts";

const TOP = PLAYER_HALF_HEIGHT + PLAYER_RADIUS; // top of the capsule (0.9)
const FEET = -TOP;

// Spread hues out using the golden angle so neighbouring ids look different.
export function playerColor(id: number): THREE.Color {
  return new THREE.Color().setHSL(((id * 137.508) % 360) / 360, 0.55, 0.55);
}

// Admins get a gold tag with a star, so everyone knows who they are.
function makeNameTag(rawName: string, admin = false, color?: string): THREE.Sprite {
  const name = admin ? `★ ${rawName}` : rawName;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "bold 40px system-ui, sans-serif";
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(name).width) + 32;
  canvas.width = width;
  canvas.height = 64;
  ctx.font = font; // resizing the canvas resets the context
  ctx.fillStyle = admin ? "rgba(120, 90, 10, 0.85)" : color ? "rgba(40, 24, 70, 0.8)" : "rgba(0, 0, 0, 0.45)";
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 64, 16);
  ctx.fill();
  ctx.fillStyle = admin ? "#ffe58a" : (color ?? "#ffffff");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // fillText draws plain text, so a name can never inject HTML.
  ctx.fillText(name, width / 2, 34);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }));
  sprite.scale.set((width / 64) * 0.35, 0.35, 1);
  sprite.position.y = TOP + 0.95;
  return sprite;
}

// ---- What they're made of ----

const HAT_COLORS: Record<Hat, string> = {
  none: "#000000",
  classic: "#3b2a6b",
  tall: "#1f3a6b",
  starry: "#1f2a6b",
  storm: "#3a2f6b",
  tophat: "#1c1820",
  beret: "#8c2a3c",
  hood: "#5a4636",
  feathered: "#2f6b4a",
  horned: "#9aa0ae",
  crown: "#e8c547",
  tyrant: "#b8862a",
};

// Outfits with something round the neck: long hair goes inside it.
const COLLARS: Partial<Record<Outfit, true>> = { cloak: true, rogue: true, druid: true, archmage: true, winter: true, traveler: true, duelist: true, ranger: true, gravecaller: true, mantle: true, frock: true };
const LONG: Partial<Record<Hair, true>> = { long: true, wavy: true, halfup: true, locs: true, ringlets: true };
// Robes and gowns: the trousers under them are of the same cloth.
const ROBED: Partial<Record<Outfit, true>> = { robe: true, archmage: true, monk: true, druid: true, gown: true, wrap: true, gravecaller: true, stargazer: true };
const TUCKED = -0.17; // from there down (from the middle of the head)

type V3 = [number, number, number];
const HEAD = new THREE.Matrix4().makeTranslation(0, HEAD_Y, 0);

// Hair under a hat: whatever is above its rim is pressed into the shape of an
// egg. (The numbers come with the hat: press() in models/lib/hats.py.)
function pressed(by: number[]): (v: THREE.Vector3) => void {
  const [y, tilt, rx, ry, rz, mid, y0] = by;
  return (v) => {
    if (v.y < y - (v.z - mid) * tilt) return;
    const far = Math.hypot(v.x / rx, (v.y - y0) / ry, (v.z - mid) / rz);
    if (far > 1) v.set(v.x / far, y0 + (v.y - y0) / far, mid + (v.z - mid) / far);
  };
}

const BEARDS_LIKE: Partial<Record<Feature, Pick<FigurePart, "model" | "cut" | "strict"> & { press?: (v: THREE.Vector3) => void }>> = {
  mustache: { model: "hair_mustache" },
  beard: { model: "hair_beard" },
  goatee: { model: "hair_beard", press: trimBeard, cut: trimmed, strict: true },
  longbeard: { model: "hair_beard", press: growBeard },
};

const overArmor = (v: THREE.Vector3): void => {
  if (v.y < TUCKED) v.z *= 1 + Math.min(1, (TUCKED - v.y) / 0.05) * 0.26;
};

// The models for a look, and where each goes on a body standing straight.
function partsOf(look: Look): FigurePart[] {
  const outfit = `outfit_${look.outfit}`;
  const features = look.features ?? [];
  const bend = bendFace(look.shape, look.sculpt, model("eyes").extra.eye as V3);
  const parts: FigurePart[] = [
    { model: "head", at: HEAD, press: bend },
    { model: "eyes", on: "head", at: HEAD, press: bend },
    { model: "lidR", on: "lidR", at: HEAD, press: bend },
    { model: "lidL", on: "lidL", at: HEAD, press: bend },
    { model: outfit },
    ...SLOTS.map((slot) => ({ model: { openR: "hand_openR", openL: "hand_openL", gripR: "hand_gripR", gripL: "hand_gripL" }[slot], slot })),
  ];
  // (The monk's wraps leave the chest bare: a girl's go round it.)
  if (look.outfit === "monk" && look.body === "girl") parts.push({ model: outfit, wrap: { role: "main", from: 0.02, to: 0.45 } });
  const hat = look.hat !== "none" ? model(`hat_${look.hat}`) : null;
  // (A hood reaches down over the shoulders, or into a collar.)
  if (hat) parts.push({ model: hat.name, at: HEAD, press: hat.skin && look.outfit === "battlemage" ? overArmor : undefined, cut: hat.skin && COLLARS[look.outfit] ? (v) => v.y < TUCKED : undefined });
  if (look.hair !== "bald") {
    const hood = look.hat === "hood"; // all of it goes inside, and stays there
    const tucked = !hood && LONG[look.hair] && COLLARS[look.outfit];
    parts.push({ model: `hair_${look.hair}`, on: hood ? "head" : undefined, at: HEAD, press: hat?.extra.press ? pressed(hat.extra.press as number[]) : undefined, cut: tucked ? (v) => v.y < TUCKED : undefined });
  }
  for (const f of features) {
    const beard = BEARDS_LIKE[f];
    // (Cut or grown first, then bent like the face it's on.)
    if (beard) parts.push({ model: beard.model, at: HEAD, press: (v) => (beard.press?.(v), bend?.(v)), cut: beard.cut, strict: beard.strict });
  }
  if (look.acc && look.acc !== "none") parts.push({ model: `acc_${look.acc}`, on: "head", at: HEAD });
  // A house crest, sewn on the chest.
  const spot = model(outfit).extra.crest as number[];
  if (look.house && HOUSES[look.house]) {
    const out = new THREE.Vector3(spot[3], spot[4], spot[5]);
    if (out.lengthSq() < 0.5) out.set(0, 0, -1);
    const turn = new THREE.Matrix4().lookAt(out, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
    parts.push({ model: "crest", on: (model(outfit).extra.crestOn as string) ?? "chest", at: turn.setPosition(spot[0], spot[1], spot[2]) });
  }
  return parts;
}

// Eyes have a color of their own: always the same for the same person.
const EYES = ["#5a3518", "#3d2412", "#6e4a22", "#4a2c14", "#80602c", "#53703c", "#3f6a94", "#5f8794"];
const RARE_EYES: Partial<Record<Skin, string>> = { elfin: "#7a5fd0", sylvan: "#c9a23a", frost: "#4fc0ea", ember: "#e8a02a" };
function eyeColor(id: number, skin: Skin): string {
  const dark = new THREE.Color(SKIN_COLORS[skin]).getHSL({ h: 0, s: 0, l: 0 }).l < 0.42;
  const pick = Math.abs(Math.floor(Math.sin(id * 12.9898 + 4.1) * 43758.5)) % (dark ? 4 : EYES.length);
  return RARE_EYES[skin] ?? EYES[pick];
}

const dangle = (o: THREE.Object3D, rest: number, back: number, most: number, loose: number): Dangle => ({ o, rest, back, most, loose, x: rest, vx: 0, z: 0, vz: 0 });

function hung(parent: THREE.Object3D, at: V3): THREE.Group {
  const g = new THREE.Group();
  g.position.set(...at);
  parent.add(g);
  return g;
}

// ---- Status (tag / infection) ----

export type AvatarStatus = "runner" | "it" | "cursed";

const STATUS_LOOK = {
  it: { aura: "#ff4a2d", hat: "#d8332a" },
  cursed: { aura: "#7dff4a", hat: "#24361c" },
};
const CURSED_BODY = new THREE.Color("#3c5a2e");

// The parts other functions change, kept on the group's userData.
type Fell = { at: THREE.Vector3; yaw: number; speed: number; last: number }; // (speed: falling, m/s)

type AvatarParts = {
  rig: Joints;
  extras: Extras;
  motion: Motion;
  fellFrom: THREE.Quaternion[]; // the pose they died in: every joint, then the body's position
  fell: Fell | null; // and where
  figure: Figure; // the body, in one piece
  eyes: Eyes;
  face: Face;
  look: Look;
  status: AvatarStatus;
  baseColor: THREE.Color; // the robe's
};

export function setAvatarStatus(group: THREE.Group, status: AvatarStatus): void {
  const parts = group.userData.parts as AvatarParts;
  parts.status = status;
  const look = status === "runner" ? null : STATUS_LOOK[status];
  const { figure, look: worn } = parts;
  figure.glow(look?.aura ?? null);
  // The clothes: a robe's trousers are of the same cloth, a shade darker.
  const main = parts.baseColor.clone();
  if (status === "cursed") main.lerp(CURSED_BODY, 0.65);
  figure.paint("hat", look?.hat ?? HAT_COLORS[worn.hat] ?? HAT_COLORS.classic);
  figure.paint("main", main);
  figure.paint("dark", shade.copy(main).multiplyScalar(0.45));
  figure.paint("pants", ROBED[worn.outfit] ? shade.copy(main).multiplyScalar(0.62) : "#4a4252");
}
const shade = new THREE.Color();

export function robeColor(id: number, look: Look): THREE.Color {
  return look.robe === "auto" ? playerColor(id) : new THREE.Color(ROBE_COLORS[look.robe]);
}

export type AvatarOptions = { nameTag?: boolean; tagColor?: string };

export function createAvatar(id: number, name: string, look: Look, admin = false, opts: AvatarOptions = {}): THREE.Group {
  const group = new THREE.Group();

  if (opts.nameTag !== false) group.add(makeNameTag(name, admin, opts.tagColor));
  const parts = {
    rig: makeJoints(),
    extras: { gripL: new THREE.Group(), gripR: new THREE.Group(), shield: new THREE.Group(), skirt: null, dangles: [] },
    motion: new Motion(),
    fellFrom: [],
    fell: null,
    baseColor: new THREE.Color(),
    status: "runner",
  } as unknown as AvatarParts; // (setAvatarLook makes the rest)
  group.userData.parts = parts;
  group.userData.id = id;
  setAvatarLook(group, id, look);
  return group;
}

// (Re)build the body for a look: someone used the Wardrobe. Keeps any role
// colors and the weapon in hand.
export function setAvatarLook(group: THREE.Group, id: number, rawLook: Look): void {
  const look = { ...DEFAULT_LOOK, ...rawLook };
  // (Something newer than this page: it was open during an update.)
  if (!hasModel(`outfit_${look.outfit}`)) look.outfit = DEFAULT_LOOK.outfit;
  if (look.hair !== "bald" && !hasModel(`hair_${look.hair}`)) look.hair = DEFAULT_LOOK.hair;
  const parts = group.userData.parts as AvatarParts;
  const oldWeapon = group.userData.weapon as Held | null | undefined;
  // Throw away the old body (the hands go with it).
  const { gripL, gripR, shield } = parts.extras;
  const hidden = !parts.rig.body.visible;
  group.remove(parts.rig.body);
  discard(parts.rig.body);
  group.userData.weapon = undefined;
  const shape = bodyShape(look.body, look.sculpt?.buff);
  const rig = makeJoints(shape?.shoulders);
  parts.rig = rig;
  rig.body.visible = !hidden; // (still a rock, or a dragon)
  group.userData.joints = rig;
  // What they hold: a grip in each hand, pointing the way a fist holds a
  // stick (straight up when the forearm is level), and a shield's straps.
  const extras: Extras = { gripL, gripR, shield, skirt: null, dangles: [] };
  parts.extras = extras;
  for (const g of [gripL, gripR, shield]) g.clear();
  rig.handL.add(gripL);
  rig.handR.add(gripR);
  rig.chest.add(shield);
  // (Standing straight, a fist's stick points ahead, beside the palm.)
  const stick = model("hand_gripR").extra.stick as V3;
  for (const [g, side] of [[gripL, -1], [gripR, 1]] as const) {
    const thick = shape?.hand ?? 1;
    g.position.set(side * (stick[0] - SHOULDER_X) * thick, stick[1] - (SHOULDER_Y - UPPER_ARM - FOREARM), stick[2] * thick);
    g.rotation.set(-Math.PI / 2, 0, 0);
  }
  group.add(rig.body);

  // What moves by itself: a cape, the ends of a sash, hair, eyelids.
  const more: Record<string, THREE.Object3D> = { gripL, gripR };
  const onBody = (at: V3, down = 0): V3 => {
    const v = new THREE.Vector3(...at);
    shape?.apply(v, null, { arm: 0, leg: 0, head: 0, side: 1 });
    return [v.x, v.y - down, v.z];
  };
  const outfit = model(`outfit_${look.outfit}`).extra as { skirt?: V3; cape?: V3; sash?: V3 };
  if (outfit.skirt) extras.skirt = new Skirt(...outfit.skirt, shape?.skirt);
  if (outfit.cape) extras.dangles.push(dangle((more.cape = hung(rig.chest, onBody(outfit.cape))), -0.03, 0.5, 1.1, 0.5));
  if (outfit.sash) extras.dangles.push(dangle((more.sash = hung(rig.hips, onBody(outfit.sash, HIPS_Y))), 0.06, 0.5, 0.9, 0.3));
  const tail = look.hair !== "bald" ? (model(`hair_${look.hair}`).extra.tail as { at: V3; on: "head" | "chest"; rest: number; back: number; most: number; loose: number } | undefined) : undefined;
  if (tail) extras.dangles.push(dangle((more.tail = hung(rig[tail.on], tail.at)), tail.rest, tail.back, tail.most, tail.loose));
  const eye = model("eyes").extra as { eye: V3; shut: number };
  const eyes = bendEyes(look.sculpt, eye.eye);
  for (const side of [1, -1]) {
    // (Order: first it turns about its own hinge, then the hinge is tilted.)
    const lid = hung(rig.head, [side * eyes.at.x, eyes.at.y, eyes.at.z]);
    lid.rotation.order = "ZYX";
    lid.rotation.z = side * eyes.tilt;
    more[side > 0 ? "lidR" : "lidL"] = lid;
  }

  const figure = new Figure(partsOf(look), { ...rig, ...more }, extras.skirt, shape);
  rig.body.add(figure.mesh);
  parts.figure = figure;
  parts.look = look;
  parts.face = new Face(look.face);
  figure.face = parts.face.weights;
  parts.eyes = new Eyes(more.lidR, more.lidL, figure.gaze, parts.face.lids, eye.shut);
  parts.baseColor = robeColor(id, look);
  figure.paint("skin", SKIN_COLORS[look.skin]);
  figure.paint("hair", HAIR_COLOR_VALUES[look.hairColor]);
  figure.paint("trim", "#e8c547");
  figure.paint("boots", "#4a3226");
  const house = look.house && HOUSES[look.house];
  if (house) {
    figure.paint("crest", house.color);
    figure.paint("crestTrim", house.trim);
  }
  figure.iris.set(look.eyes ? EYE_COLOR_VALUES[look.eyes] : eyeColor(id, look.skin));
  figure.irisL.copy(look.eyeL ? shade.set(EYE_COLOR_VALUES[look.eyeL]) : figure.iris);
  figure.eyeAt.set(eyes.at.x, eyes.at.y, eyes.size);
  wear(figure.lipColor, look.lipColor);
  wear(figure.shadow, look.shadow);
  figure.lips.value = 1 + ((look.sculpt?.lips ?? 0) / 100) * 0.6;
  const has = (f: string) => ((look.features as string[] | undefined)?.includes(f) ? 1 : 0);
  figure.marks.set(has("blush"), has("freckles"), has("mole"), has("scar"));
  figure.marks2.set(has("lightning"), has("lines"), has("liner"), has("warpaint"));
  figure.stubble.value = has("beard") ? 0 : has("stubble");
  closeHands(parts, (oldWeapon ?? null) as Held | null);
  setAvatarStatus(group, parts.status);
  if (oldWeapon) setAvatarWeapon(group, oldWeapon);
  // Sitting on another broom than they'd choose now.
  const broom = group.userData.broom as THREE.Group | undefined;
  if (broom && broom.userData.style !== broomOf(look)) {
    group.remove(broom);
    discard(broom);
    group.userData.broom = undefined;
    setAvatarBroom(group, broom.visible);
  }
  if ((group.userData.opacity ?? 1) < 1) fadeAvatar(group, group.userData.opacity as number);
}

function wear(on: THREE.Vector4, color: Makeup | undefined): void {
  if (!color) return void on.set(0, 0, 0, 0);
  shade.set(MAKEUP_VALUES[color]);
  on.set(shade.r, shade.g, shade.b, 1);
}

// ---- Battle royale: the weapon in hand ----

// Which hands are closed (right, left) for each weapon.
const CLOSED: Partial<Record<Held, [boolean, boolean]>> = { wand: [true, false], sword: [true, false], mace: [true, false], sickle: [true, false], staff: [true, false], thorns: [true, false], holy: [true, false], shield: [false, true], bow: [true, true], daggers: [true, true], fists: [true, true] };

function closeHands(parts: AvatarParts, weapon: Held | null, both = false): void {
  const [right, left] = both || isGun(weapon) ? [true, true] : ((weapon && CLOSED[weapon]) ?? [false, false]);
  const slots: Record<Slot, boolean> = { gripR: right, openR: !right, gripL: left, openL: !left };
  for (const slot of SLOTS) parts.figure.show(slot, slots[slot]);
}

export function setAvatarWeapon(group: THREE.Group, weapon: Held | null): void {
  const parts = group.userData.parts as AvatarParts;
  const { extras } = parts;
  if (group.userData.weapon === weapon) return;
  group.userData.weapon = weapon;
  closeHands(parts, weapon);
  for (const place of [extras.gripL, extras.gripR, extras.shield]) {
    for (const child of [...place.children]) {
      place.remove(child);
      disposeWeapon(child);
    }
  }
  if (!weapon) return;
  if (weapon === "fists") return; // (their own two hands)
  const thing = weapon === "guard" ? new THREE.Group().add(chiRing(false)) : makeWeapon(weapon, undefined, undefined, group.userData.id as number);
  thing.scale.setScalar(weapon === "wand" ? 1 : 0.8);
  if (weapon === "daggers") {
    // One for each hand (the models are side by side).
    const left = new THREE.Group();
    left.scale.copy(thing.scale);
    for (const o of [...thing.children]) {
      if (o.position.x < 0) left.add(o);
      o.position.x = 0;
    }
    extras.gripL.add(left);
    extras.gripR.add(thing);
  } else if (weapon === "shield") extras.shield.add(thing);
  else {
    if (weapon === "staff") thing.position.set(0, -0.2, 0); // held above its middle
    extras.gripR.add(thing);
  }
  const opacity = group.userData.opacity as number | undefined;
  if (opacity !== undefined && opacity < 1) fadeAvatar(group, opacity);
}

// Where the tip of their wand is, in the world (null: it's not in their hand).
export function wandTip(group: THREE.Object3D): THREE.Vector3 | null {
  const parts = group.userData.parts as AvatarParts | undefined;
  if (!parts || group.userData.weapon !== "wand" || !group.visible || !parts.extras.gripR.visible) return null;
  return parts.extras.gripR.localToWorld(new THREE.Vector3(0, WAND_TIP, 0));
}

// Show a different body (Dragon Form, Rock Disguise): hides the player's own
// and puts `model` in its place; null brings them back. hideTags: hide the
// name, health bar and team ring too (a rock shouldn't have a name).
export function disguiseAvatar(group: THREE.Group, model: THREE.Object3D | null, hideTags = false): void {
  const parts = group.userData.parts as AvatarParts;
  const old = group.userData.disguise as THREE.Object3D | undefined;
  if (old) {
    group.remove(old);
    discard(old);
  }
  group.userData.disguise = model ?? undefined;
  parts.rig.body.visible = !model;
  if (model) group.add(model);
  const hide = !!model && hideTags;
  const wasHidden = !!group.userData.hideTags;
  group.userData.hideTags = hide;
  if (hide === wasHidden) return;
  for (const child of group.children) {
    if (child instanceof THREE.Sprite || child.name === "team-ring") {
      if (hide) {
        child.userData.shownBefore = child.visible;
        child.visible = false;
      } else child.visible = child.userData.shownBefore ?? true;
    }
  }
}

// ---- Dying ----

// Eliminated: crumple and fall, lie there a moment, then sink into the
// ground (Royale hides them after DEATH_SHOW_MS). Someone running forward
// goes down on their face, anyone else onto their back.
export function dieAvatar(group: THREE.Group): void {
  group.userData.diedAt = performance.now();
  const parts = group.userData.parts as AvatarParts | undefined;
  if (!parts) return;
  group.userData.fallsForward = parts.motion.forward > 3;
  // The pose they were in: the fall starts from there.
  parts.fellFrom = poseOf(parts.rig);
  parts.fell = { at: group.position.clone(), yaw: group.rotation.y, speed: 0, last: group.userData.diedAt as number };
}

// The body stays where it fell, wherever its wizard looks around from now.
// Knocked out in mid-air, it still drops to the ground.
function settle(group: THREE.Group, fell: Fell, now: number, ground: Ground | undefined): void {
  const dt = Math.max(0, Math.min(0.1, (now - fell.last) / 1000));
  fell.last = now;
  const tall = TOP * group.scale.x;
  const floor = ground?.(fell.at.x, fell.at.y - tall, fell.at.z, 0.5, 40) ?? null;
  if (floor !== null && fell.at.y > floor + tall) {
    fell.speed += 20 * dt;
    fell.at.y = Math.max(floor + tall, fell.at.y - fell.speed * dt);
  }
  group.position.copy(fell.at);
  group.rotation.y = fell.yaw;
}

export const isDead = (group: THREE.Group): boolean => group.userData.diedAt !== undefined;

export function reviveAvatar(group: THREE.Group): void {
  if (group.userData.diedAt === undefined) return;
  group.userData.diedAt = undefined;
  const parts = group.userData.parts as AvatarParts | undefined;
  parts?.motion.reset();
}

// How many times a foot has come down (for the sound of it).
export function avatarSteps(group: THREE.Group): number {
  return (group.userData.parts as AvatarParts).motion.steps;
}

// Attack with what's in hand (or cast a spell with none).
// (as: with something else than what they hold, like a knife.)
export function swingAvatar(group: THREE.Group, as?: Held): void {
  const { motion, face } = group.userData.parts as AvatarParts;
  const weapon = (group.userData.weapon as Held | null | undefined) ?? null;
  motion.attack(as ?? weapon, performance.now());
  if (!isGun(weapon) || as) face.feel(!weapon || CASTS[weapon] ? "casting" : "effort", performance.now(), 260);
}
const CASTS: Partial<Record<Held, true>> = { wand: true, staff: true, thorns: true, holy: true };

// Wave, bow, dance... until it's done, or they walk off.
export function emoteAvatar(group: THREE.Group, what: EmoteId, now = performance.now()): void {
  if (isDead(group)) return;
  const { motion, face } = group.userData.parts as AvatarParts;
  const e = EMOTE_MOVES[what];
  motion.perform(e, now);
  face.say(e.say ? speak(e.say) : null, now);
}
export const isEmoting = (group: THREE.Group, now = performance.now()): boolean => (group.userData.parts as AvatarParts).motion.emoting(now) !== null;

// They say this (null: they stop): the mouth goes along with the words.
// heard: the recording that's playing, if there is one.
export function sayAvatar(group: THREE.Group, text: string | null, now: number, heard: Heard | null = null): void {
  (group.userData.parts as AvatarParts).face.say(text ? speak(text, heard) : null, now);
}
export const isSpeaking = (group: THREE.Group, now: number): boolean => (group.userData.parts as AvatarParts).face.speaking(now);

// Something shows on their face for a while.
export function feelAvatar(group: THREE.Group, what: Feeling, ms: number, strength = 1, now = performance.now()): void {
  (group.userData.parts as AvatarParts).face.feel(what, now, ms, strength);
}

const broomOf = (look: Look): Broom => (look.broom && hasModel(`broom_${look.broom}`) ? look.broom : "school");

export const broomModel = (look: Look): string => {
  const style = broomOf(look);
  return style === "school" ? "broom" : `broom_${style}`;
};

// Where a broom's stick runs: its middle, this far along it.
function middleOf(shape: THREE.BufferGeometry, z: number): THREE.Vector3 {
  const p = shape.getAttribute("position");
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getZ(i) - z) < 0.04) box.expandByPoint(v.fromBufferAttribute(p, i));
  return box.isEmpty() ? v.set(0, 0, z) : box.getCenter(v).setZ(z);
}
export function stickOf(shape: THREE.BufferGeometry): Stick {
  return GRIPS_AT.map((z) => [middleOf(shape, z), middleOf(shape, z - 0.07).sub(middleOf(shape, z + 0.07)).normalize()]);
}

// A broom under someone (made the first time they get on one).
export function setAvatarBroom(group: THREE.Group, on: boolean): void {
  let broom = group.userData.broom as THREE.Group | undefined;
  if (!on && !broom) return;
  if (!broom) {
    const style = broomOf((group.userData.parts as AvatarParts).look);
    const mesh = heldMesh(heldParts(PLAIN, false), { model: broomModel((group.userData.parts as AvatarParts).look) });
    broom = new THREE.Group().add(mesh);
    broom.userData.stick = stickOf(mesh.geometry);
    broom.userData.style = style;
    broom.children[0].castShadow = true;
    group.add(broom);
    group.userData.broom = broom;
  }
  broom.visible = on;
}

// Stay exactly as they are, like a statue, for a while (0: move again).
export function holdAvatar(group: THREE.Group, ms: number, now = performance.now()): void {
  group.userData.heldUntil = now + ms;
}
export const isHeld = (group: THREE.Group, now = performance.now()): boolean => now < ((group.userData.heldUntil as number | undefined) ?? 0);

const under = new THREE.Matrix4();

// Called every frame, once the group is where it should be. moves: how fast it's
// going and what it's doing (see Moves).
export function animateAvatar(group: THREE.Group, now: number, moves: Moves = {}): void {
  const parts = group.userData.parts as AvatarParts | undefined;
  if (!parts) return;
  if (isHeld(group, now) && !isDead(group)) return;
  // (What's in hand is put away to wave or dance.)
  const emote = parts.motion.emoting(now);
  const weapon = emote ? null : ((group.userData.weapon as Held | null | undefined) ?? null);
  const broom = group.userData.broom as THREE.Group | undefined;
  if (group.userData.diedAt !== undefined) {
    if (broom) broom.visible = false;
    if (parts.fell) settle(group, parts.fell, now, moves.floor);
    fallDown(parts.rig, now - group.userData.diedAt, !!group.userData.fallsForward, parts.fellFrom);
    parts.motion.limp(parts.rig, parts.extras, now);
    parts.face.update(now, "out");
    parts.eyes.update(now, 0, true);
    return;
  }
  parts.extras.stick = broom?.userData.stick as Stick | undefined;
  parts.motion.update(group, parts.rig, parts.extras, now, broom?.visible ? { ...moves, broom: true } : moves, weapon);
  if (emote) parts.face.feel(emote.feel, now, 250, emote.much);
  // (A long way down.)
  if (moves.air && !moves.broom && (moves.vy ?? 0) < -12) parts.face.feel("shock", now, 250);
  parts.face.update(now, moves.asleep ? "asleep" : null);
  parts.eyes.update(now, moves.glance ?? 0, !!moves.asleep);
  // (Both hands on the staff for a thrust, too.)
  const swing = parts.motion.attacking(now);
  closeHands(parts, weapon, parts.motion.clinging || (weapon === "staff" && swing !== null && swing > 0.03 && swing < 0.8));
  const { body } = parts.rig;
  if (broom?.visible) {
    // Under the seat, tilting with the rider.
    body.updateMatrix();
    under.multiplyMatrices(body.matrix, SEAT).decompose(broom.position, broom.quaternion, broom.scale);
  }
  if (weapon === "bow") {
    const bow = parts.extras.gripR.children[0];
    const k = parts.motion.attacking(now) ?? 1;
    const lowered = parts.motion.lowered;
    if (bow) setBowDraw(bow, bowDraw(k) * (1 - 0.65 * lowered), k >= 0.36);
  }
}

// A colored glow for a while (a Knight fortifying).
export function glowAvatar(group: THREE.Group, color: string, ms: number): void {
  const parts = group.userData.parts as AvatarParts;
  setEmissive(parts, color);
  window.clearTimeout(group.userData.glowTimer);
  group.userData.glowTimer = window.setTimeout(() => setEmissive(parts, "#000000"), ms);
}

// Frosted (hit by Frost Shard): a pale blue tint for a moment.
export function chillAvatar(group: THREE.Group, ms: number): void {
  const parts = group.userData.parts as AvatarParts;
  setEmissive(parts, "#3a8fb0");
  window.clearTimeout(group.userData.chillTimer);
  group.userData.chillTimer = window.setTimeout(() => setEmissive(parts, "#000000"), ms);
}

// See-through (1: solid again): yourself, while nobody else sees you.
export function fadeAvatar(group: THREE.Group, opacity: number): void {
  const { rig } = group.userData.parts as AvatarParts;
  group.userData.opacity = opacity;
  rig.body.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name === "aura") return;
    for (const m of [o.material].flat() as THREE.Material[]) {
      if (m.transparent !== opacity < 1) m.needsUpdate = true;
      m.transparent = opacity < 1;
      m.opacity = opacity;
    }
  });
}

// Pale and faintly shining: a ghost.
export function hauntAvatar(group: THREE.Group): void {
  const parts = group.userData.parts as AvatarParts;
  parts.figure.mesh.material.color.set("#a9c4e8");
  setEmissive(parts, "#34507a");
}

function setEmissive(parts: AvatarParts, color: string): void {
  parts.figure.mesh.material.emissive.set(color);
}

// ---- Battle royale: a health bar over the head, and a flash when hit ----

const BAR_W = 128;
const BAR_H = 20;

// hp and shield are 0..1 of their maximums. Drawn on a small canvas (it only
// changes when someone is hit, so redrawing is cheap).
export function setAvatarHealth(group: THREE.Group, hp: number, shield: number): void {
  let bar = group.userData.healthBar as THREE.Sprite | undefined;
  if (!bar) {
    const canvas = document.createElement("canvas");
    canvas.width = BAR_W;
    canvas.height = BAR_H;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }));
    bar.scale.set(0.9, (0.9 * BAR_H) / BAR_W, 1);
    bar.position.y = TOP + 1.28;
    group.add(bar);
    group.userData.healthBar = bar;
  }
  const texture = bar.material.map as THREE.CanvasTexture;
  const ctx = (texture.image as HTMLCanvasElement).getContext("2d")!;
  ctx.clearRect(0, 0, BAR_W, BAR_H);
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, 0, BAR_W, BAR_H);
  ctx.fillStyle = hp > 0.5 ? "#6ee36e" : hp > 0.25 ? "#ffd04a" : "#ff5a4a";
  ctx.fillRect(3, 3, (BAR_W - 6) * hp, BAR_H - 6);
  if (shield > 0) {
    ctx.fillStyle = "#5ac8ff";
    ctx.fillRect(3, BAR_H - 7, (BAR_W - 6) * shield, 4);
  }
  texture.needsUpdate = true;
  if (group.userData.hideTags) bar.userData.shownBefore = true;
  else bar.visible = true;
}

export function hideAvatarHealth(group: THREE.Group): void {
  const bar = group.userData.healthBar as THREE.Sprite | undefined;
  if (bar) bar.visible = false;
}

// Glow red for a moment (hit by a spell).
export function flashAvatar(group: THREE.Group): void {
  const parts = group.userData.parts as AvatarParts;
  setEmissive(parts, "#ff3030");
  window.clearTimeout(group.userData.flashTimer);
  group.userData.flashTimer = window.setTimeout(() => setEmissive(parts, "#000000"), 140);
  parts.motion.flinch();
  parts.face.feel("hurt", performance.now(), 380);
}

export function disposeAvatar(group: THREE.Group): void {
  window.clearTimeout(group.userData.flashTimer);
  window.clearTimeout(group.userData.chillTimer);
  window.clearTimeout(group.userData.glowTimer);
  discard(group);
}

// Feet height below the group's origin (for things standing on the ground).
export const AVATAR_FEET = FEET;
