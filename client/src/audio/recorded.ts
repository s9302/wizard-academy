// Recorded effects for battle: explosions, thunder, stone, beasts. Mixed from
// public domain recordings (public/audio/CREDITS.md) into small MP3s.

const FX = [
  "boom0", "boom1", "boom2", "blast0", "blast1", "far0", "far1", "burst0", "burst1", "whoosh0", "whoosh1",
  "shock", "puff", "gust", "thunder0", "thunder1", "rubble0", "rubble1", "ice0", "ice1", "shard", "thorns",
  "wolf0", "wolf1", "howl", "beastDie", "impDie", "impCry", "zombie0", "zombie1", "bones", "slime0", "slime1",
  "stoneRoar", "drake", "bossRoar0", "bossRoar1", "ghost0", "ghost1", "heart", "fire", "wind", "hum",
] as const;
export type FxId = (typeof FX)[number];
export const FX_IDS: readonly FxId[] = FX;

// The ones that go on and on, and how long one round is (s). Their files run
// on for a little past the end, so the seam is never heard.
export type LoopId = "fire" | "wind" | "hum";
export const LOOPS: Record<LoopId, number> = { fire: 6, wind: 5, hum: 4 };
export const LOOP_FROM = 0.25;

// Several takes of the same thing: one's picked at random.
export const BURSTS = ["burst0", "burst1"] as const;
export const WHOOSHES = ["whoosh0", "whoosh1"] as const;
export const THUNDER = ["thunder0", "thunder1"] as const;
export const RUBBLE = ["rubble0", "rubble1"] as const;
export const ICE = ["ice0", "ice1"] as const;
export const GHOSTS = ["ghost0", "ghost1"] as const;
export const BOSS_ROARS = ["bossRoar0", "bossRoar1"] as const;

// How big an explosion is: a fireball's, or a meteor's (which carries across
// any arena). near: full volume up to here (m); reach: silent from here on.
export type BoomSize = "boom" | "blast";
export const BOOMS: Record<BoomSize, { takes: readonly FxId[]; near: number; reach: number; volume: number }> = {
  boom: { takes: ["boom0", "boom1", "boom2"], near: 5, reach: 90, volume: 1 },
  blast: { takes: ["blast0", "blast1"], near: 9, reach: 170, volume: 1 },
};
export const FAR_BOOMS: readonly FxId[] = ["far0", "far1"];
