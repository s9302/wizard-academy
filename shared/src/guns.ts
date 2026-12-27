// The gun arena ("Gunfight"): the battle royale's arenas, rounds and teams, with
// guns instead of spells. What every gun does, what each class carries and can
// do, what lies around, and the match rules anyone can change. Shared, so the
// client can show and predict them; the server (GunRoom.ts) enforces them.

import type { SpellId } from "./combat.ts";
import type { Vec3 } from "./protocol.ts";

export type GunId =
  | "m1911" | "deagle" | "magnum" | "autopistol"
  | "mp5" | "thompson" | "ppsh"
  | "m4" | "ak47" | "m16"
  | "pump" | "autoshotgun" | "doublebarrel"
  | "kar98" | "dragunov" | "barrett"
  | "m249" | "mg42" | "minigun"
  | "rpg" | "launcher" | "flamer";

export type GunKind = "Pistol" | "Submachine gun" | "Assault rifle" | "Shotgun" | "Sniper rifle" | "Machine gun" | "Launcher" | "Flamethrower";

export type GunDef = {
  name: string;
  kind: GunKind;
  damage: number; // each bullet (or pellet)
  pellets?: number; // shotguns: so many at once
  head?: number; // a headshot does this many times as much
  ms: number; // between shots
  auto?: boolean; // goes on firing while you hold the button
  burst?: number; // so many shots per click, then a pause
  mag: number;
  reserve: number; // spare rounds you start with (and the most you carry)
  reloadMs: number;
  near: number; // m: full damage up to here,
  far: number; // falling to `least` of it by here
  least: number;
  range: number; // m: it goes no farther
  hip: number; // degrees a shot can stray, from the hip
  aim: number; // and aiming down the sights
  zoom: number; // aiming brings things this much closer
  scope?: true; // through a scope
  kick: number; // degrees the view jumps up with each shot
  move: number; // how fast you walk with it
  shoots?: SpellId; // a rocket or a shell, not bullets
  weight: number; // how often it turns up on the ground
};

export const GUNS: Record<GunId, GunDef> = {
  m1911: { name: "M1911", kind: "Pistol", damage: 26, ms: 150, mag: 8, reserve: 48, reloadMs: 1300, near: 14, far: 40, least: 0.5, range: 80, hip: 1.6, aim: 0.35, zoom: 1.2, kick: 0.9, move: 1, weight: 0 },
  deagle: { name: "Desert Eagle", kind: "Pistol", damage: 48, ms: 280, mag: 7, reserve: 35, reloadMs: 1700, near: 16, far: 45, least: 0.55, range: 90, hip: 2.2, aim: 0.3, zoom: 1.25, kick: 2.4, move: 1, weight: 1 },
  magnum: { name: ".44 Magnum", kind: "Pistol", damage: 60, ms: 420, mag: 6, reserve: 30, reloadMs: 2400, near: 18, far: 50, least: 0.6, range: 100, hip: 2, aim: 0.2, zoom: 1.3, kick: 3, move: 1, weight: 1 },
  autopistol: { name: "G18", kind: "Pistol", damage: 15, ms: 75, auto: true, mag: 20, reserve: 100, reloadMs: 1500, near: 9, far: 28, least: 0.45, range: 60, hip: 3, aim: 1.2, zoom: 1.15, kick: 0.6, move: 1, weight: 0.7 },
  mp5: { name: "MP5", kind: "Submachine gun", damage: 20, ms: 80, auto: true, mag: 30, reserve: 150, reloadMs: 1900, near: 15, far: 40, least: 0.5, range: 80, hip: 2.2, aim: 0.7, zoom: 1.25, kick: 0.45, move: 0.98, weight: 1.2 },
  thompson: { name: "Thompson", kind: "Submachine gun", damage: 23, ms: 90, auto: true, mag: 30, reserve: 150, reloadMs: 2200, near: 13, far: 36, least: 0.5, range: 80, hip: 2.6, aim: 0.9, zoom: 1.2, kick: 0.6, move: 0.96, weight: 1.2 },
  ppsh: { name: "PPSh-41", kind: "Submachine gun", damage: 16, ms: 75, auto: true, mag: 71, reserve: 142, reloadMs: 3000, near: 11, far: 32, least: 0.45, range: 70, hip: 3, aim: 1.3, zoom: 1.2, kick: 0.5, move: 0.95, weight: 1 },
  m4: { name: "M4 Carbine", kind: "Assault rifle", damage: 25, ms: 85, auto: true, mag: 30, reserve: 150, reloadMs: 2100, near: 30, far: 75, least: 0.65, range: 130, hip: 2.6, aim: 0.35, zoom: 1.4, kick: 0.55, move: 0.95, weight: 1.3 },
  ak47: { name: "AK-47", kind: "Assault rifle", damage: 33, ms: 105, auto: true, mag: 30, reserve: 120, reloadMs: 2400, near: 32, far: 80, least: 0.65, range: 130, hip: 3, aim: 0.5, zoom: 1.35, kick: 0.95, move: 0.94, weight: 1.3 },
  m16: { name: "M16", kind: "Assault rifle", damage: 31, ms: 75, burst: 3, mag: 30, reserve: 120, reloadMs: 2100, near: 38, far: 90, least: 0.7, range: 150, hip: 2.6, aim: 0.25, zoom: 1.5, kick: 0.5, move: 0.95, weight: 1.1 },
  pump: { name: "Pump Shotgun", kind: "Shotgun", damage: 13, pellets: 9, head: 1.25, ms: 850, mag: 6, reserve: 30, reloadMs: 2700, near: 7, far: 22, least: 0.25, range: 35, hip: 4, aim: 2.8, zoom: 1.15, kick: 3, move: 0.96, weight: 1.1 },
  autoshotgun: { name: "Auto Shotgun", kind: "Shotgun", damage: 9, pellets: 8, head: 1.25, ms: 300, auto: true, mag: 8, reserve: 32, reloadMs: 3000, near: 6, far: 18, least: 0.25, range: 30, hip: 5, aim: 3.8, zoom: 1.15, kick: 2, move: 0.93, weight: 0.8 },
  doublebarrel: { name: "Double Barrel", kind: "Shotgun", damage: 15, pellets: 11, head: 1.2, ms: 260, mag: 2, reserve: 24, reloadMs: 2300, near: 5, far: 15, least: 0.2, range: 26, hip: 6, aim: 4.5, zoom: 1.1, kick: 4, move: 0.98, weight: 0.9 },
  kar98: { name: "Kar98k", kind: "Sniper rifle", damage: 92, head: 2.5, ms: 1250, mag: 5, reserve: 30, reloadMs: 2700, near: 90, far: 160, least: 0.85, range: 200, hip: 5, aim: 0, zoom: 4.2, scope: true, kick: 3.4, move: 0.94, weight: 1 },
  dragunov: { name: "Dragunov", kind: "Sniper rifle", damage: 58, head: 2.2, ms: 380, mag: 10, reserve: 40, reloadMs: 2600, near: 80, far: 150, least: 0.8, range: 200, hip: 5, aim: 0.06, zoom: 3.4, scope: true, kick: 2.2, move: 0.93, weight: 0.9 },
  barrett: { name: "Barrett .50 cal", kind: "Sniper rifle", damage: 140, head: 2, ms: 1500, mag: 5, reserve: 15, reloadMs: 3400, near: 120, far: 200, least: 0.9, range: 220, hip: 8, aim: 0, zoom: 5, scope: true, kick: 5.5, move: 0.82, weight: 0.4 },
  m249: { name: "M249 SAW", kind: "Machine gun", damage: 24, ms: 80, auto: true, mag: 100, reserve: 200, reloadMs: 4800, near: 30, far: 80, least: 0.65, range: 130, hip: 3.6, aim: 0.8, zoom: 1.3, kick: 0.5, move: 0.85, weight: 0.8 },
  mg42: { name: "MG 42", kind: "Machine gun", damage: 21, ms: 75, auto: true, mag: 75, reserve: 225, reloadMs: 4400, near: 28, far: 75, least: 0.6, range: 130, hip: 4, aim: 1.1, zoom: 1.25, kick: 0.6, move: 0.84, weight: 0.8 },
  minigun: { name: "Minigun", kind: "Machine gun", damage: 23, ms: 75, auto: true, mag: 200, reserve: 0, reloadMs: 6000, near: 26, far: 70, least: 0.6, range: 120, hip: 3.2, aim: 2.2, zoom: 1.1, kick: 0.3, move: 0.7, weight: 0.3 },
  rpg: { name: "RPG-7", kind: "Launcher", damage: 60, ms: 700, mag: 1, reserve: 5, reloadMs: 2600, near: 0, far: 0, least: 1, range: 140, hip: 1.2, aim: 0.2, zoom: 1.4, kick: 3, move: 0.88, shoots: "rocket", weight: 0.6 },
  launcher: { name: "Grenade Launcher", kind: "Launcher", damage: 40, ms: 650, mag: 6, reserve: 12, reloadMs: 3600, near: 0, far: 0, least: 1, range: 90, hip: 1.5, aim: 0.4, zoom: 1.2, kick: 2.2, move: 0.9, shoots: "shell", weight: 0.6 },
  flamer: { name: "Flamethrower", kind: "Flamethrower", damage: 9, pellets: 2, head: 1, ms: 80, auto: true, mag: 80, reserve: 160, reloadMs: 3400, near: 8, far: 13, least: 0.6, range: 13, hip: 7, aim: 5, zoom: 1.05, kick: 0.08, move: 0.92, weight: 0.6 },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];
export const isGun = (id: string | null | undefined): id is GunId => !!id && Object.hasOwn(GUNS, id);
export const HEADSHOT = 1.6; // unless the gun says otherwise

export const GUN_SWAP_MS = 450;
export const BURST_PAUSE_MS = 330;

// ---- Classes ----

export type SoldierId = "assault" | "sniper" | "bombardier" | "scout" | "heavy" | "medic" | "breacher" | "pyro";
export type NadeId = "frag" | "flashbang" | "smokenade" | "molotov";
export type SpecialId = "adrenaline" | "ghillie" | "airstrike" | "sprint" | "plating" | "fieldmedic" | "ironskin" | "firewall";

export type SoldierDef = {
  name: string;
  health: number;
  speed: number;
  guns: [GunId, GunId];
  nade: NadeId;
  nades: number;
  special: SpecialId;
  blurb: string;
};
export const SOLDIERS: Record<SoldierId, SoldierDef> = {
  assault: { name: "Assault", health: 110, speed: 1, guns: ["m4", "m1911"], nade: "frag", nades: 2, special: "adrenaline", blurb: "Good at everything, at any range." },
  sniper: { name: "Sniper", health: 90, speed: 1, guns: ["kar98", "autopistol"], nade: "smokenade", nades: 2, special: "ghillie", blurb: "One shot from far away. Weak up close." },
  bombardier: { name: "Bombardier", health: 115, speed: 0.94, guns: ["rpg", "mp5"], nade: "frag", nades: 4, special: "airstrike", blurb: "Rockets, a bag of grenades, and bombs from the sky." },
  scout: { name: "Scout", health: 90, speed: 1.15, guns: ["mp5", "deagle"], nade: "flashbang", nades: 3, special: "sprint", blurb: "The fastest. Get in, get behind them, get out." },
  heavy: { name: "Heavy Gunner", health: 160, speed: 0.92, guns: ["m249", "magnum"], nade: "frag", nades: 1, special: "plating", blurb: "Slow and hard to stop, with a hundred rounds." },
  medic: { name: "Medic", health: 105, speed: 1.02, guns: ["thompson", "m1911"], nade: "smokenade", nades: 2, special: "fieldmedic", blurb: "Heals themselves and every teammate nearby." },
  breacher: { name: "Breacher", health: 130, speed: 1.02, guns: ["pump", "deagle"], nade: "flashbang", nades: 2, special: "ironskin", blurb: "Owns every room and stairwell." },
  pyro: { name: "Pyro", health: 125, speed: 1, guns: ["flamer", "doublebarrel"], nade: "molotov", nades: 3, special: "firewall", blurb: "Sets everything on fire, near and nearer." },
};
export const SOLDIER_IDS = Object.keys(SOLDIERS) as SoldierId[];
export const isSoldier = (id: unknown): id is SoldierId => typeof id === "string" && Object.hasOwn(SOLDIERS, id);

export const SPECIALS: Record<SpecialId, { name: string; cooldownMs: number; does: string }> = {
  adrenaline: { name: "Adrenaline", cooldownMs: 22_000, does: "Heal 50 at once and run faster for 4 s." },
  ghillie: { name: "Camouflage", cooldownMs: 25_000, does: "Nobody sees you for 7 s, or until you shoot." },
  airstrike: { name: "Airstrike", cooldownMs: 32_000, does: "Six bombs fall in a line where you're looking." },
  sprint: { name: "Sprint", cooldownMs: 16_000, does: "Run 60% faster for 6 s." },
  plating: { name: "Armor Plates", cooldownMs: 24_000, does: "50 armor, which takes damage before your health." },
  fieldmedic: { name: "Field Medic", cooldownMs: 20_000, does: "Heal yourself and teammates within 9 m by 60." },
  ironskin: { name: "Riot Gear", cooldownMs: 22_000, does: "Take 40% less damage for 5 s." },
  firewall: { name: "Wall of Fire", cooldownMs: 24_000, does: "A line of fire on the ground ahead of you." },
};
export const HASTE = 1.6;
export const ADRENALINE = { heal: 50, ms: 4_000 };
export const SPRINT_MS = 6_000;
export const GHILLIE_MS = 7_000;
export const IRONSKIN_MS = 5_000;
export const MEDIC = { heal: 60, radius: 9 };
export const PLATING = 50;

// ---- Things that go off ----

export const NADES: Record<NadeId, { name: string; fuseMs: number }> = {
  frag: { name: "Frag Grenade", fuseMs: 900 }, // from when it lands
  flashbang: { name: "Flashbang", fuseMs: 350 },
  smokenade: { name: "Smoke Grenade", fuseMs: 200 },
  molotov: { name: "Molotov", fuseMs: 0 },
};
export const isNade = (id: string): id is NadeId => Object.hasOwn(NADES, id);
export type BlastKind = "frag" | "rocket" | "shell" | "strike";
export const BLASTS: Record<BlastKind, { name: string; r: number; most: number; least: number }> = {
  frag: { name: "Frag Grenade", r: 6, most: 115, least: 20 },
  rocket: { name: "RPG-7", r: 4.8, most: 95, least: 20 },
  shell: { name: "Grenade Launcher", r: 4, most: 70, least: 15 },
  strike: { name: "Airstrike", r: 5.5, most: 110, least: 25 },
};
export const OWN_BLAST = 0.5; // how much of your own blast you take
export const FIRE = { r: 3.2, dps: 26, ms: 7_000 };
export const FLASH = { r: 17, ms: 3_200 };
export const NADE_LOFT = 0.16; // thrown a little above where you look
export const NADE_GAP_MS = 900;
export const KNIFE = { reach: 2.4, arcDeg: 80, damage: 65, behind: 200, ms: 750 };

// ---- What lies around ----

export type SupplyId = "medkit" | "ammo" | "plates" | "nades";
export const SUPPLIES: Record<SupplyId, { name: string; color: string; weight: number }> = {
  medkit: { name: "Medkit", color: "#ff5a6a", weight: 2.4 },
  ammo: { name: "Ammo", color: "#e8c15a", weight: 2.6 },
  plates: { name: "Armor", color: "#5ac8ff", weight: 2 },
  nades: { name: "Grenades", color: "#8fd06a", weight: 1.4 },
};
export const isSupply = (id: string): id is SupplyId => Object.hasOwn(SUPPLIES, id);
export type GunItem = { id: number; what: GunId | SupplyId; p: Vec3 };
export const TAKE_REACH = 2.2; // m: near enough to a gun on the ground to pick it up (F)

// ---- The match ----

// Anyone can change these for the room, at any time.
export type GunRules = {
  storm: boolean; // it closes in, as in the battle royale
  regen: boolean; // health comes back when you haven't been hurt for a while
  respawn: boolean; // back in after being knocked out (off: last one standing)
  lives: number; // how many times you can be knocked out before you're out for good (0: no limit)
};
export const DEFAULT_RULES: GunRules = { storm: false, regen: true, respawn: true, lives: 0 };
export const LIVES = [0, 1, 2, 3, 5, 10] as const;
export const REGEN = { afterMs: 5_000, perSecond: 22 };
export const RESPAWN_MS = 3_500;
export const SAFE_MS = 1_500; // nobody can hurt you just after you come back (until you shoot)
export const TO_WIN = { ffa: 20, teams: 40 };

// ---- Shots ----

// Where each bullet of a shot goes: the client draws the same ones the server
// counts, since both work them out from the shot's number.
export function shotDirs(gun: GunId, d: Vec3, seq: number, aiming: boolean): Vec3[] {
  const def = GUNS[gun];
  const stray = ((aiming ? def.aim : def.hip) * Math.PI) / 180;
  const random = dice(seq * 7919 + 13);
  // Two directions at right angles to the shot.
  const flat = Math.hypot(d[0], d[2]);
  const x: Vec3 = flat < 1e-4 ? [1, 0, 0] : [-d[2] / flat, 0, d[0] / flat];
  const y: Vec3 = [x[1] * d[2] - x[2] * d[1], x[2] * d[0] - x[0] * d[2], x[0] * d[1] - x[1] * d[0]];
  return Array.from({ length: def.pellets ?? 1 }, () => {
    const r = Math.tan(stray) * Math.sqrt(random());
    const a = random() * Math.PI * 2;
    const [u, v] = [Math.cos(a) * r, Math.sin(a) * r];
    const to: Vec3 = [d[0] + x[0] * u + y[0] * v, d[1] + x[1] * u + y[1] * v, d[2] + x[2] * u + y[2] * v];
    const l = Math.hypot(...to);
    return [to[0] / l, to[1] / l, to[2] / l];
  });
}

function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How much of its damage a bullet still does after flying this far.
export function falloff(gun: GunId, dist: number): number {
  const { near, far, least } = GUNS[gun];
  if (dist <= near || far <= near) return 1;
  return Math.max(least, 1 - ((1 - least) * (dist - near)) / (far - near));
}
