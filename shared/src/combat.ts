// Combat numbers shared by client and server: spells, health, pickups, and
// the battle royale's shrinking storm. The server enforces all of them; the
// client uses them to draw spells and show cooldowns.

import type { Vec3, ZoneState } from "./protocol.ts";
import { type Mere, submerged } from "./levels/types.ts";

export const MAX_HEALTH = 100;
export const MAX_SHIELD = 50;

// "arrow" is the Rogue's bow: not a spell, but it flies through the same system.
// "holy" is the Cleric's Holy Light (also from a weapon, never cast directly).
export type SpellId = "bolt" | "frost" | "spark" | "fireball" | "arrow" | "holy" | "thorn" | "ember" | "hex" | "flame" | "knife"
  // The gun arena's (guns.ts says what they do when they land):
  | "rocket" | "shell" | "frag" | "flashbang" | "smokenade" | "molotov";

// Which button, and whose cooldown: the three left-click spells share one
// cooldown (you pick one in the Spellbook), so swapping can't fire faster.
export type SpellSlot = "primary" | "fireball";

export type SpellDef = {
  name: string;
  slot: SpellSlot;
  speed: number; // m/s, straight line, no gravity
  range: number; // meters before it fizzles
  radius: number; // the projectile's size, for hitting players
  damage: number; // direct hit
  cooldownMs: number;
  // Fireball: also hurts everyone within splashRadius of where it lands,
  // from splashMax at the center down to splashMin at the edge.
  splashRadius?: number;
  splashMax?: number;
  splashMin?: number;
  // Spark Volley: several projectiles, fanned out sideways by spreadDeg each.
  count?: number;
  spreadDeg?: number;
  // Frost Shard: slows whoever it hits.
  slowMs?: number;
  slowFactor?: number; // movement speed multiplier while slowed
  gravity?: number; // m/s^2 pulling it down (arrows arc)
  color: string;
};

export const SPELLS: Record<SpellId, SpellDef> = {
  // Always available. Five hits to take down a full-health wizard.
  bolt: { name: "Arcane Bolt", slot: "primary", speed: 38, range: 50, radius: 0.25, damage: 20, cooldownMs: 550, color: "#b48cff" },
  // Unlocked by Chapter I. Less damage, but the target is slowed.
  frost: {
    name: "Frost Shard",
    slot: "primary",
    speed: 42,
    range: 45,
    radius: 0.22,
    damage: 14,
    cooldownMs: 550,
    slowMs: 1500,
    slowFactor: 0.6,
    color: "#8fe3ff",
  },
  // Unlocked by Chapter II. Strong up close if all three land, weak at range.
  spark: {
    name: "Spark Volley",
    slot: "primary",
    speed: 30,
    range: 20,
    radius: 0.2,
    damage: 9,
    cooldownMs: 750,
    count: 3,
    spreadDeg: 6,
    color: "#ffe066",
  },
  // The Rogue's longbow: hits hard and far, but the arrow drops over distance.
  arrow: { name: "Arrow", slot: "primary", speed: 55, range: 90, radius: 0.15, damage: 34, cooldownMs: 900, gravity: 9, color: "#e6d3a3" },
  // The Cleric's Holy Light: weaker than a bolt, steady and straight.
  holy: { name: "Holy Light", slot: "primary", speed: 34, range: 42, radius: 0.25, damage: 15, cooldownMs: 650, color: "#ffe9a0" },
  // The Druid's Thorns: a volley of two, a little slowing.
  // The Fire Imp's bolt (monsters only): slow enough to dodge.
  ember: { name: "Imp's Fire", slot: "primary", speed: 20, range: 30, radius: 0.3, damage: 10, cooldownMs: 1800, color: "#ff7a2e" },
  // The Witch's hex and the Dragon's fire (monsters only).
  hex: { name: "Hex", slot: "primary", speed: 18, range: 26, radius: 0.3, damage: 8, cooldownMs: 2000, slowMs: 1500, slowFactor: 0.55, color: "#c05bff" },
  flame: { name: "Dragonfire", slot: "primary", speed: 22, range: 24, radius: 0.55, damage: 18, cooldownMs: 2400, color: "#ff5a1a" },
  knife: { name: "Thrown Knife", slot: "primary", speed: 40, range: 26, radius: 0.18, damage: 14, cooldownMs: 600, color: "#dfe4ee" },
  thorn: { name: "Thorns", slot: "primary", speed: 36, range: 38, radius: 0.18, damage: 9, cooldownMs: 600, count: 2, spreadDeg: 4, slowMs: 600, slowFactor: 0.8, color: "#7fd06a" },
  rocket: { name: "Rocket", slot: "primary", speed: 48, range: 140, radius: 0.15, damage: 60, cooldownMs: 700, color: "#ffb45a" },
  shell: { name: "Grenade", slot: "primary", speed: 34, range: 100, radius: 0.12, damage: 40, cooldownMs: 650, gravity: 13, color: "#ffb45a" },
  frag: { name: "Frag Grenade", slot: "primary", speed: 21, range: 90, radius: 0.12, damage: 5, cooldownMs: 900, gravity: 16, color: "#8fae6a" },
  flashbang: { name: "Flashbang", slot: "primary", speed: 21, range: 90, radius: 0.12, damage: 5, cooldownMs: 900, gravity: 16, color: "#dfe4ee" },
  smokenade: { name: "Smoke Grenade", slot: "primary", speed: 21, range: 90, radius: 0.12, damage: 5, cooldownMs: 900, gravity: 16, color: "#9aa3b8" },
  molotov: { name: "Molotov", slot: "primary", speed: 19, range: 80, radius: 0.12, damage: 10, cooldownMs: 900, gravity: 16, color: "#ff7a2e" },
  // From a Fire Tome pickup (3 charges): slower, but it explodes.
  fireball: {
    name: "Fireball",
    slot: "fireball",
    speed: 24,
    range: 45,
    radius: 0.35,
    damage: 40,
    cooldownMs: 1000,
    splashRadius: 3.5,
    splashMax: 25,
    splashMin: 8,
    color: "#ff7a2e",
  },
};

export const SPELL_IDS = Object.keys(SPELLS) as SpellId[];

// Where a projectile is t seconds after launch from o along unit vector d
// (straight, or arcing if it has gravity). Shared so client and server agree.
export function projectileAt(spell: SpellId, o: Vec3, d: Vec3, t: number): Vec3 {
  const def = SPELLS[spell];
  const drop = 0.5 * (def.gravity ?? 0) * t * t;
  return [o[0] + d[0] * def.speed * t, o[1] + d[1] * def.speed * t - drop, o[2] + d[2] * def.speed * t];
}

// ---- Under water ----
//
// Blades, staffs and fists work anywhere, and so does magic that isn't fire.
// Fire goes out the moment it touches water. An arrow, a knife or a thorn is
// stopped by it within a few meters, so diving is a way out from under a bow.

const WATER_REACH: Partial<Record<SpellId, number>> = { fireball: 0, flame: 0, ember: 0, arrow: 4.5, knife: 6, thorn: 12 };
export const isFire = (spell: SpellId): boolean => WATER_REACH[spell] === 0;

// How far it gets through water (m), or null: water doesn't bother it.
export const waterReach = (spell: SpellId): number | null => WATER_REACH[spell] ?? null;

// How many seconds after launch water stops it, or null: it doesn't. Shared, so
// the client's flight ends where the server's does.
export function drownsAt(spell: SpellId, o: Vec3, d: Vec3, mere: Mere | undefined): number | null {
  const reach = WATER_REACH[spell];
  if (!mere || reach === undefined) return null;
  const { speed, range } = SPELLS[spell];
  const dt = 0.01;
  let wet = 0;
  for (let t = 0; t < range / speed; t += dt) {
    if (!submerged(mere, projectileAt(spell, o, d, t))) continue;
    if (wet >= reach) return t;
    wet += speed * dt;
  }
  return null;
}

// The direction of each projectile a cast makes (Spark Volley fans out
// sideways around the aim; everything else is one projectile straight ahead).
export function castDirections(spell: SpellId, d: Vec3): Vec3[] {
  const def = SPELLS[spell];
  const count = def.count ?? 1;
  const out: Vec3[] = [];
  for (let k = 0; k < count; k++) {
    const a = ((k - (count - 1) / 2) * (def.spreadDeg ?? 0) * Math.PI) / 180;
    // Rotate around the vertical axis.
    out.push([d[0] * Math.cos(a) + d[2] * Math.sin(a), d[1], -d[0] * Math.sin(a) + d[2] * Math.cos(a)]);
  }
  return out;
}

// The server accepts a cast's starting point if it is this close to where it
// thinks your eyes are (positions arrive 20 times a second, so it lags a bit).
export const CAST_ORIGIN_SLACK = 1.5;

// ---- Pickups ----

// Tomes, draughts and wards work the moment you walk into them. Powerups
// (held: true) go in your pocket instead: you carry one at a time, and F
// uses it, once.
export type PowerupKind = "haste" | "quadjump" | "cloak" | "fury";
export type PickupKind = "tome" | "potion" | "ward" | PowerupKind;

export const PICKUPS: Record<PickupKind, { name: string; color: string; weight: number; held?: true; description?: string }> = {
  // Weights: healing is rare (about 1 in 7 pickups), so health matters.
  tome: { name: "Fire Tome", color: "#ff7a2e", weight: 4 }, // +3 fireball charges
  potion: { name: "Healing Draught", color: "#ff5a8a", weight: 1.5 }, // +40 health
  ward: { name: "Ward", color: "#5ac8ff", weight: 1.5 }, // +50 shield (absorbs damage first)
  haste: { name: "Haste Charm", color: "#ffe14a", weight: 1, held: true, description: "Run 60% faster for 8 s." },
  quadjump: { name: "Cloud Boots", color: "#dff3ff", weight: 1, held: true, description: "Jump four times before you land, for 15 s." },
  cloak: { name: "Shadow Cloak", color: "#9a6cff", weight: 0.8, held: true, description: "Invisible for 6 s, or until you attack." },
  fury: { name: "Fury Rune", color: "#ff3b3b", weight: 0.8, held: true, description: "Everything you do hits 50% harder for 8 s." },
};
export const isPowerup = (kind: PickupKind): kind is PowerupKind => !!PICKUPS[kind].held;
export const POWERUPS = {
  haste: { ms: 8_000, speed: 1.6 },
  quadjump: { ms: 15_000, jumps: 4 }, // jumps in a row, the first from the ground
  cloak: { ms: 6_000 },
  fury: { ms: 8_000, damage: 1.5 },
};
export const TOME_CHARGES = 3;
export const MAX_FIREBALL_CHARGES = 6;
export const POTION_HEAL = 40;
export const WARD_SHIELD = 50;
export const PICKUP_REACH = 1.4; // meters, flat distance
// Pickups are scarce: a round starts with only some spots filled
// (PICKUP_START_FRACTION), and a taken one takes a while to come back.
export const PICKUP_RESPAWN_MS = 50_000;
export const PICKUP_START_FRACTION = 0.5;

// ---- The storm (battle royale zone) ----
//
// The safe circle shrinks in stages. Each stage waits (holdMs) with the next
// circle shown on the ground, then shrinks to it over shrinkMs. Outside the
// circle you take dps damage per second. About 3.5 minutes in all.

export type StormStage = { holdMs: number; shrinkMs: number; radius: number; dps: number };

export const STORM_START_RADIUS = 46; // covers the whole arena
export const STORM_STAGES: StormStage[] = [
  { holdMs: 40_000, shrinkMs: 25_000, radius: 26, dps: 5 },
  { holdMs: 30_000, shrinkMs: 25_000, radius: 14, dps: 8 },
  { holdMs: 25_000, shrinkMs: 20_000, radius: 6, dps: 12 },
  { holdMs: 20_000, shrinkMs: 20_000, radius: 0, dps: 20 },
];
// After the last stage the storm covers everything; this ends it for sure.
export const STORM_FINAL_DPS = 30;

// The safe circle [x, z, radius] at a given server time.
export function stormCircle(zone: ZoneState, now: number): [number, number, number] {
  const span = zone.endsAt - zone.shrinkAt;
  const t = span <= 0 ? (now >= zone.endsAt ? 1 : 0) : Math.min(1, Math.max(0, (now - zone.shrinkAt) / span));
  return [0, 1, 2].map((k) => zone.from[k] + (zone.to[k] - zone.from[k]) * t) as [number, number, number];
}
