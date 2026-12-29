// Bosses at the end of some trials. Everyone who reaches the boss arena
// fights the same boss together; it has more health the more of you there
// are. You get three hearts; lose them all and you're back at the arena's
// entrance. Beat it and the finish opens for everyone who was there.

import type { Vec3 } from "./protocol.ts";

export type BossKind = "golem" | "wraith" | "tyrant" | "wyrm" | "lich" | "basilisk" | "magister";

// What it's drawing back for (the client shows each differently): a blow on
// the ground, a leap, something thrown out around it, something called down
// from the sky (or up from the ground), a blast of breath,
// or its eyes, about to open.
export type BossAct = "slam" | "leap" | "cast" | "call" | "breath" | "gaze" | "lance";

export type BossDef = {
  name: string;
  title: string; // shown over its health bar
  hp: number; // for one wizard; more for each extra (teamUp)
  radius: number; // its body, for your spells
  height: number; // body center above the arena floor
  speed: number;
  color: string;
  // For the class-fought bosses: a short hint for the HUD, and the tip after a loss.
  hint?: string;
  tip?: string;
  rises?: string; // what it does as the fight starts (default: "rises from its throne")
};

export const BOSSES: Record<BossKind, BossDef> = {
  golem: { name: "The Bridge Golem", title: "Guardian of the Shattered Bridge", hp: 260, radius: 1.7, height: 2.1, speed: 2.4, color: "#9a96aa" },
  wraith: { name: "The Storm Wraith", title: "Heart of the Storm", hp: 380, radius: 1.4, height: 3.6, speed: 3.6, color: "#8fe3ff" },
  // Trial VII's boss: fought with your battle royale class (BossRoom), not
  // with hearts. Its numbers are in TYRANT below.
  tyrant: { name: "The Storm Tyrant", title: "The Storm Made Flesh", hp: 2200, radius: 1.8, height: 3, speed: 3.2, color: "#ffcf5a", hint: "hide behind pillars, jump the shockwaves", tip: "Hide behind the pillars from its boulders, jump its shockwaves, and get out of the red circles." },
  // Trial VIII: a dragon that circles overhead and swoops; Trial IX: a
  // necromancer that teleports and raises the dead. Fought like the Tyrant.
  wyrm: { name: "The Frost Wyrm", title: "Wings of the Long Winter", hp: 2600, radius: 2.4, height: 2.2, speed: 0, color: "#bfeeff", hint: "pillars stop its breath; hit it when it lands", tip: "Ice pillars stop its frost breath. Get out of the circles, and when it swoops down, that's your chance up close." },
  lich: { name: "The Lich Sovereign", title: "King of the Hollow Dead", hp: 3400, radius: 1.3, height: 2.8, speed: 0, color: "#9a7bff", hint: "the dead shield it: kill them first", tip: "While its raised dead live, the Lich takes far less damage, so kill the wolves first. It blinks around, so don't stay put; jump its death rings and get out of the circles." },
  // The Chamber of Secrets: not a trial. Its numbers are in BASILISK below.
  basilisk: { name: "The Basilisk", title: "The Monster of the Chamber", hp: 2800, radius: 1.1, height: 1.7, speed: 5.2, color: "#8fe05a", rises: "slides out of the stone mouth", hint: "never look it in the eye; pillars hide you", tip: "When its eyes start to glow, look away or get behind a pillar. Get out of the circles before it bites, and hit its long body whenever its head is busy." },
  // The Warden's Vault, after its four trials. Its numbers are in MAGISTER below.
  magister: { name: "The Hollow Magister", title: "Nobody Behind the Sun", hp: 3000, radius: 1.2, height: 2.9, speed: 3, color: "#3df07a", rises: "turns his mask to you", hint: "hide from the green lance behind a pillar", tip: "When he raises his arm and the fire flares, a green lance is coming: put a pillar between you. Get out of the circles, jump the shockwaves, and get up close whenever he's winding up: he stands still for it." },
};

// How much harder a fight is against a team of n. Most bosses only have more
// health. The first-year trial (the Warden's Vault, its Magister) and the
// second-year one (the Chamber's Basilisk) also hit harder, attack more often
// and go for several of you at once, since a team shares out the attacks.
export type TeamUp = { hp: number; damage: number; pace: number; marks: number };
export function teamUp(n: number, yearTrial: boolean): TeamUp {
  const extra = Math.max(0, n - 1);
  if (!yearTrial) return { hp: 1 + 0.6 * extra, damage: 1, pace: 1, marks: 1 };
  return {
    hp: 1 + 0.85 * extra,
    damage: 1 + Math.min(0.4, 0.08 * extra),
    pace: 1 + Math.min(0.35, 0.07 * extra), // attacks per second
    marks: Math.min(4, 1 + extra), // how many it aims at in one go
  };
}
export const YEAR_BOSSES: BossKind[] = ["basilisk", "magister"];

// The Storm Tyrant (Trial VII). It walks after the nearest fighter and gets
// meaner as it's hurt: phase 2 below 66% health, phase 3 below 33%.
export const TYRANT = {
  // Damage to a fighter (before class defense, shields and Fortify).
  damage: { slam: 28, rock: 20, leap: 38, orb: 14, frost: 14, lightning: 24, meteor: 30, ice: 26, venom: 18, lance: 46 },
  phase2: 0.66,
  phase3: 0.33,
  leapRadius: 4.5, // the marked circle it lands in
  leapDelayMs: 1400,
  meteorRadius: 3.2,
  meteorDelayMs: 1600,
  wolves: 2, // per summon, at most 4 at once
};

// The Basilisk (the Chamber of Secrets). It slithers after you with twenty
// meters of body behind it. Now and then its eyes start to glow, and then
// they open: anyone who can see them, and is facing them, is hurt. From
// phase 2 it slips into one of the pipes and comes out of another. In phase 3
// Fawkes claws its eyes out: no more gaze, but it's faster.
export const BASILISK = {
  gazeWarnMs: 1700, // its eyes glow: look away!
  gazeMs: 1300, // they're open
  gazeDamage: 42,
  gazeCos: 0.5, // facing it: within 60 degrees
  gazeRange: 60,
  long: 19.5, // from its neck to the tip of its tail
  segments: 8, // of its body, for your spells: one every so often behind its head
  every: 2.2,
  thick: 0.9,
  eyes: 1.2, // above its middle
};

// The Hollow Magister (the Warden's Vault). He drifts about his throne room,
// slips away in a puff of green fire, and now and then throws the lance: fast,
// straight, and it hurts. From phase 2 he calls ivory knights.
export const MAGISTER = { lanceMs: 1300, lanceSpeed: 27, keep: 9, knights: 2, summonMs: 22_000 };
// His mask comes off piece by piece: one goes when his health is below each of
// these (the last as phase 3 starts). Behind it there's only the fire.
// For a while the Hollow Magister is easier: he has less health, his hits do
// less, and knocked-out fighters come back during his fight. Until this time
// (UTC); after it passes, remove this and the checks that use it.
export const MAGISTER_EASY_UNTIL = Date.parse("2026-12-29T04:05:00Z");
export const magisterEasy = (now = Date.now()): boolean => now < MAGISTER_EASY_UNTIL;
export const MAGISTER_EASY = 0.6; // his health and his hits, times this
export const MASK_BREAKS = [0.84, TYRANT.phase2, 0.55, 0.44, TYRANT.phase3];
export const maskGone = (part: number): number => MASK_BREAKS.filter((at) => part < at).length;

// Where a boss is k (0..1) of the way through a leap that goes this high (the
// Tyrant jumps; the Wyrm swoops).
export const LEAP_HIGH: Partial<Record<BossKind, number>> = { tyrant: 9, wyrm: 3, basilisk: 1.1 };
export const leapPoint = (from: Vec3, to: Vec3, k: number, high: number): Vec3 => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + Math.sin(k * Math.PI) * high, from[2] + (to[2] - from[2]) * k];

// In the battle royale's hit tests the boss is one more body to hit; its id
// is in the monster range, so clients treat a hit on it like a monster's.
export const BOSS_BODY_ID = 999_000_000;

export const BOSS_HEARTS = 3;
export const PLAYER_BOLT_DAMAGE = 18;
export const PLAYER_BOLT_COOLDOWN_MS = 420;

// Projectiles the boss throws: they fly straight at `speed` from o along d.
export type BossShot = { id: number; o: Vec3; d: Vec3; speed: number; radius: number; kind: "rock" | "orb" | "frost" | "venom" | "lance"; time: number };
export const bossShotAt = (s: BossShot, t: number): Vec3 => [s.o[0] + s.d[0] * s.speed * t, s.o[1] + s.d[1] * s.speed * t, s.o[2] + s.d[2] * s.speed * t];
export const SHOT_RANGE = 45;

// A shockwave: a ring spreading along the floor from o. Jump over it.
export const WAVE_SPEED = 9;
export const WAVE_RANGE = 15;
export const WAVE_WIDTH = 0.8;
export const WAVE_HEIGHT = 0.6; // your feet must be at least this high to clear it

// A lightning strike: a marked circle, then a bolt from the sky.
export const STRIKE_DELAY_MS = 1300;
export const STRIKE_RADIUS = 2.4;
// What a marked circle is (lightning by default; the Tyrant also leaps and calls meteors).
export type StrikeKind = "lightning" | "leap" | "meteor" | "ice" | "venom"; // venom: the Basilisk's, up through the floor; ice: the Frost Wyrm's spikes, out of the ground
