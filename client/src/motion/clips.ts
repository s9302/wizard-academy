// How each weapon is held, and what an attack with it looks like.
//
// A pose is a handful of numbers (angles in radians, unless noted):
//   rx ry rz  the right arm: raised forward, swept across (+: to the left),
//             out to the side
//   re        its elbow, bent
//   rw        the wrist: 0 the weapon stands at a right angle to the forearm,
//             1.5 it's in line with it
//   lx ly lz le lw  the left arm, mirrored (the same numbers look the same)
//   cx cy cz  the chest: tipped back (+), turned left (+), tipped left (+)
//   go        the whole body forward, in meters (a lunge); down: lower
//
// A clip is a few poses at moments from 0 to 1. It starts from the way the
// weapon is held and goes back to it; anything a pose doesn't mention keeps
// still. The server counts a hit the moment you click, so the wind-up is very
// short: the blow should land within about an eighth of a second.

import type { WeaponId } from "../../../shared/src/classes.ts";
import { GUN_IDS, type GunId } from "../../../shared/src/guns.ts";
import { LOOK_OF } from "../guns/models.ts";

// What can be in someone's hand: a weapon, or (in the castle) their wand.
// weapon, or (in the gun arena) a gun.
export type Held = WeaponId | "wand" | GunId;

export const CHANNELS = ["rx", "ry", "rz", "re", "rw", "lx", "ly", "lz", "le", "lw", "cx", "cy", "cz", "go", "down"] as const;
export type Channel = (typeof CHANNELS)[number];
export type Pose = Partial<Record<Channel, number>>;
// shape: how it gets to this pose. hit: speeding up all the way (a blow); out:
// fast, then settling; else gently.
export type Key = { at: number; pose: Pose; shape?: "hit" | "out" };
export type Clip = { ms: number; keys: Key[] };

// Holding it, standing and walking. run: at a full run (blended in with speed).
// swing: how much the arms still swing with the steps (0..1), right and left.
// side: how far the hips turn away (a fighter's stance), and how wide the feet are apart front to back.
export type Hold = { pose: Pose; run?: Pose; swing: [number, number]; side: number; stagger: number };

const EMPTY: Hold = { pose: {}, swing: [1, 1], side: 0, stagger: 0.03 };
// Guns: the arms bring the hand to where the gun belongs; which way it points and
// where the left hand goes is worked out from there (avatarMotion.ts).
const forGuns = <T>(each: (gun: GunId) => T): Record<GunId, T> => Object.fromEntries(GUN_IDS.map((gun) => [gun, each(gun)])) as Record<GunId, T>;
const GUN_HOLDS: Record<string, Hold> = {
  pistol: { pose: { rx: 1.2, ry: 0.32, rz: 0, re: 0.42, cy: 0.05, down: 0.01 }, run: { rx: 0.5, re: 1.2, ry: 0.3 }, swing: [0.1, 0.1], side: -0.15, stagger: 0.1 },
  rifle: { pose: { rx: 0.62, ry: 0.12, rz: 0.12, re: 1.5, cx: -0.05, down: 0.02 }, run: { rx: 0.4, ry: 0.3, re: 1.35 }, swing: [0.1, 0.1], side: -0.4, stagger: 0.14 },
  shoulder: { pose: { rx: 0.85, ry: 0.1, rz: 0.15, re: 1.55, cx: -0.04, down: 0.02 }, run: { rx: 0.6, re: 1.5 }, swing: [0.08, 0.08], side: -0.35, stagger: 0.14 },
  hip: { pose: { rx: 0.0, ry: 0.1, rz: 0.2, re: 1.25, cx: 0.03, down: 0.05 }, run: { rx: -0.05, re: 1.25 }, swing: [0.1, 0.1], side: -0.35, stagger: 0.18 },
};
const KICKS: Clip[] = [{ ms: 170, keys: [{ at: 0.22, pose: { cx: 0.045, go: -0.015 }, shape: "out" }] }];

export const HOLDS: Record<Held | "none", Hold> = {
  ...forGuns((gun) => GUN_HOLDS[LOOK_OF[gun].hold]),
  none: EMPTY,
  // Down at their side, pointing ahead of their feet.
  wand: { pose: { rx: 0.06, ry: 0.04, rz: 0.17, re: 0.42, rw: 0.7, lx: 0, le: 0.2, lz: 0.17 }, run: { rx: -0.05, rz: 0.2, re: 1.3, rw: 0.5, le: 1.2 }, swing: [0.7, 1], side: 0, stagger: 0.03 },
  sword: { pose: { rx: 0.18, ry: 0.1, rz: 0.2, re: 1.25, rw: 0.15, lx: 0.12, le: 0.75, lz: 0.16 }, run: { rx: -0.1, rz: 0.3, re: 1.15, rw: -0.2 }, swing: [0.3, 0.8], side: -0.35, stagger: 0.13 },
  mace: { pose: { rx: 0.2, ry: 0.05, rz: 0.22, re: 1.3, rw: 0.05, lx: 0.12, le: 0.75, lz: 0.16 }, run: { rx: -0.1, rz: 0.3, re: 1.2, rw: -0.2 }, swing: [0.3, 0.8], side: -0.35, stagger: 0.13 },
  sickle: { pose: { rx: 0.3, ry: 0.15, rz: 0.15, re: 1.35, rw: 0.2, lx: 0.3, le: 1.0, lz: 0.14 }, run: { rx: 0, rz: 0.25, re: 1.3 }, swing: [0.35, 0.7], side: -0.3, stagger: 0.12 },
  staff: { pose: { rx: 0.42, ry: 0.05, rz: 0.18, re: 1.12, rw: 0, lx: 0.1, le: 0.45, lz: 0.12 }, run: { rx: 0.1, rz: 0.25, re: 1.15, rw: 0.35 }, swing: [0.25, 0.9], side: -0.15, stagger: 0.08 },
  daggers: { pose: { rx: 0.35, ry: 0.15, rz: 0.12, re: 1.5, rw: 0.75, lx: 0.55, ly: 0.2, lz: 0.1, le: 1.45, lw: 0.75, cx: -0.08, down: 0.05 }, run: { rx: -0.05, re: 1.4, rw: 0.9, lx: -0.05, le: 1.4, lw: 0.9 }, swing: [0.5, 0.5], side: -0.3, stagger: 0.15 },
  fists: { pose: { rx: 0.55, ry: 0.35, rz: 0.05, re: 2.05, lx: 0.95, ly: 0.2, lz: 0.02, le: 1.75, cx: -0.06, down: 0.05 }, run: { rx: 0.05, ry: 0.1, re: 1.6, lx: 0.05, ly: 0.1, le: 1.6 }, swing: [0.5, 0.5], side: -0.45, stagger: 0.17 },
  guard: { pose: { rx: 0.75, ry: 0.45, rz: 0.02, re: 1.75, rw: 0.35, lx: 1.0, ly: 0.35, lz: 0, le: 1.7, cx: -0.05, down: 0.06 }, swing: [0.15, 0.15], side: -0.35, stagger: 0.18 },
  shield: { pose: { lx: 0.95, ly: 0.35, lz: 0.05, le: 1.25, rx: -0.1, rz: 0.22, re: 0.95, cx: -0.08, down: 0.05 }, run: { lx: 0.7, le: 1.3 }, swing: [0.7, 0.15], side: 0.3, stagger: 0.15 },
  // Side on to what they're aiming at (so the arm goes out the other way to point at it).
  bow: { pose: { rx: 1.5, ry: -0.58, rz: 0, re: 0.06, cy: 0.6 }, run: { rx: 0.7, ry: 0.1, re: 0.7, cy: 0.15 }, swing: [0.08, 0.05], side: 0.75, stagger: 0.12 },
  spell: { pose: { rx: 0.5, ry: 0.12, rz: 0.12, re: 1.1, lx: 0.2, le: 0.85, lz: 0.18 }, run: { rx: 0.1, re: 1.35 }, swing: [0.3, 0.8], side: -0.2, stagger: 0.08 },
  holy: { pose: { rx: 0.6, ry: 0.25, rz: 0.08, re: 1.15, lx: 0.2, le: 0.8, lz: 0.16 }, run: { rx: 0.15, re: 1.35 }, swing: [0.3, 0.8], side: -0.2, stagger: 0.08 },
  thorns: { pose: { rx: 0.5, ry: 0.12, rz: 0.12, re: 1.1, rw: 0.35, lx: 0.2, le: 0.85, lz: 0.18 }, run: { rx: 0.1, re: 1.35 }, swing: [0.3, 0.8], side: -0.2, stagger: 0.08 },
};

// Slashes go back and forth: the first from the right, the next from the left.
const slash = (ms: number, big: number): Clip[] => [
  {
    ms,
    keys: [
      { at: 0.1, pose: { rx: 1.75, ry: -1.05 * big, rz: 0.1, re: 1.35, rw: 0.1, cy: -0.5 * big, cx: 0.06, lx: 0.6, le: 0.9, go: -0.02 }, shape: "out" },
      { at: 0.26, pose: { rx: 1.3, ry: 0.75, rz: 0, re: 0.2, rw: 1.15, cy: 0.5 * big, cx: -0.14, lx: -0.35, le: 1.0, go: 0.12, down: 0.05 }, shape: "hit" },
      { at: 0.42, pose: { rx: 0.95, ry: 1.15, re: 0.55, rw: 1.0, cy: 0.62 * big, cx: -0.12, lx: -0.45, go: 0.12, down: 0.05 }, shape: "out" },
    ],
  },
  {
    ms,
    keys: [
      { at: 0.1, pose: { rx: 1.25, ry: 1.25, re: 1.5, rw: 0.3, cy: 0.5 * big, lx: 0.1, le: 1.1, go: -0.01 }, shape: "out" },
      { at: 0.27, pose: { rx: 1.45, ry: -0.6, rz: 0.1, re: 0.18, rw: 1.15, cy: -0.45 * big, cx: -0.08, lx: 0.5, go: 0.1, down: 0.04 }, shape: "hit" },
      { at: 0.43, pose: { rx: 1.35, ry: -1.0, re: 0.5, rw: 0.9, cy: -0.55 * big, cx: -0.05, lx: 0.6, go: 0.1, down: 0.04 }, shape: "out" },
    ],
  },
];

const cast = (ms: number): Clip[] => [
  {
    ms,
    keys: [
      { at: 0.11, pose: { rx: 0.1, ry: -0.25, re: 1.95, cy: -0.35, cx: 0.05, lx: 0.7, ly: 0.1, le: 0.7 }, shape: "out" },
      { at: 0.28, pose: { rx: 1.42, ry: 0.12, rz: 0, re: 0.12, rw: 0.25, cy: 0.38, cx: -0.12, lx: -0.3, le: 1.1, go: 0.07 }, shape: "hit" },
      { at: 0.5, pose: { rx: 1.35, ry: 0.12, re: 0.22, rw: 0.2, cy: 0.3, cx: -0.08, lx: -0.25, go: 0.06 }, shape: "out" },
    ],
  },
];

// A wand: up over the shoulder and flicked at them; the next one swept across.
const flick = (ms: number): Clip[] => [
  {
    ms,
    keys: [
      { at: 0.13, pose: { rx: 1.75, ry: -0.35, rz: 0.12, re: 1.6, rw: 0.35, cy: -0.28, cx: 0.06, lx: 0.35, le: 0.6 }, shape: "out" },
      { at: 0.29, pose: { rx: 1.42, ry: 0.12, rz: 0, re: 0.14, rw: 1.45, cy: 0.32, cx: -0.1, lx: -0.25, le: 0.7, go: 0.06 }, shape: "hit" },
      { at: 0.56, pose: { rx: 1.38, ry: 0.12, re: 0.2, rw: 1.4, cy: 0.28, cx: -0.07, lx: -0.2, go: 0.05 }, shape: "out" },
    ],
  },
  {
    ms,
    keys: [
      { at: 0.13, pose: { rx: 1.15, ry: 1.0, rz: 0, re: 1.5, rw: 0.8, cy: 0.35, lx: 0.1, le: 0.6 }, shape: "out" },
      { at: 0.29, pose: { rx: 1.45, ry: -0.05, rz: 0.05, re: 0.12, rw: 1.45, cy: -0.12, cx: -0.08, lx: 0.2, go: 0.05 }, shape: "hit" },
      { at: 0.56, pose: { rx: 1.4, ry: -0.1, re: 0.2, rw: 1.4, cy: -0.12, cx: -0.05, go: 0.04 }, shape: "out" },
    ],
  },
];

const stab = (ms: number, wrist: number): Clip[] => [
  {
    ms,
    keys: [
      { at: 0.14, pose: { rx: -0.25, ry: -0.1, re: 2.1, rw: wrist * 0.8, cy: -0.4, lx: 0.9, le: 1.5 }, shape: "out" },
      { at: 0.4, pose: { rx: 1.42, ry: 0.22, rz: 0, re: 0.1, rw: wrist, cy: 0.45, cx: -0.12, lx: 0.2, le: 1.9, go: 0.12, down: 0.03 }, shape: "hit" },
      { at: 0.55, pose: { rx: 1.35, ry: 0.22, re: 0.25, rw: wrist, cy: 0.4, cx: -0.1, go: 0.1, down: 0.03 }, shape: "out" },
    ],
  },
  {
    ms,
    keys: [
      { at: 0.14, pose: { lx: -0.2, ly: -0.1, le: 2.1, lw: wrist * 0.8, cy: 0.4, rx: 0.6, re: 1.8 }, shape: "out" },
      { at: 0.4, pose: { lx: 1.42, ly: 0.22, lz: 0, le: 0.1, lw: wrist, cy: -0.45, cx: -0.12, rx: 0.3, re: 2.0, go: 0.12, down: 0.03 }, shape: "hit" },
      { at: 0.55, pose: { lx: 1.35, ly: 0.22, le: 0.25, lw: wrist, cy: -0.4, cx: -0.1, go: 0.1, down: 0.03 }, shape: "out" },
    ],
  },
];

export const CLIPS: Record<Held | "none", Clip[]> = {
  ...forGuns(() => KICKS),
  wand: flick(520),
  none: cast(440),
  sword: slash(560, 1),
  sickle: slash(480, 0.8),
  mace: [
    {
      ms: 640,
      keys: [
        { at: 0.13, pose: { rx: 2.75, ry: -0.1, rz: 0.1, re: 1.35, rw: -0.1, cx: 0.2, cy: -0.25, lx: 0.7, le: 0.8, go: -0.03 }, shape: "out" },
        { at: 0.29, pose: { rx: 0.95, ry: 0.25, rz: 0, re: 0.25, rw: 0.95, cx: -0.38, cy: 0.25, lx: -0.4, le: 0.9, go: 0.13, down: 0.09 }, shape: "hit" },
        { at: 0.48, pose: { rx: 0.7, ry: 0.35, re: 0.4, rw: 0.9, cx: -0.36, cy: 0.25, lx: -0.45, go: 0.12, down: 0.09 }, shape: "out" },
      ],
    },
  ],
  staff: [
    {
      ms: 520,
      keys: [
        { at: 0.13, pose: { rx: 0.05, ry: -0.15, re: 1.85, rw: 1.15, cy: -0.5, cx: 0.04, lx: 1.0, ly: 0.5, le: 0.9, go: -0.03 }, shape: "out" },
        { at: 0.28, pose: { rx: 1.38, ry: 0.15, rz: 0, re: 0.12, rw: 1.4, cy: 0.42, cx: -0.14, lx: 0.5, ly: 0.7, le: 1.3, go: 0.15, down: 0.05 }, shape: "hit" },
        { at: 0.46, pose: { rx: 1.3, ry: 0.15, re: 0.25, rw: 1.4, cy: 0.36, cx: -0.12, lx: 0.5, ly: 0.7, le: 1.3, go: 0.13, down: 0.05 }, shape: "out" },
      ],
    },
  ],
  daggers: stab(330, 1.35),
  fists: stab(270, 0),
  guard: stab(360, 0.2),
  shield: [
    {
      ms: 460,
      keys: [
        { at: 0.13, pose: { lx: 0.6, ly: 0.5, le: 1.7, cy: 0.35, go: -0.04 }, shape: "out" },
        { at: 0.3, pose: { lx: 1.4, ly: 0.15, le: 0.45, cy: -0.4, cx: -0.12, rx: -0.4, re: 1.2, go: 0.2, down: 0.05 }, shape: "hit" },
        { at: 0.5, pose: { lx: 1.35, ly: 0.18, le: 0.6, cy: -0.32, cx: -0.1, go: 0.18, down: 0.05 }, shape: "out" },
      ],
    },
  ],
  // The arrow's gone: the bow kicks, then the next one is drawn (see avatarMotion).
  bow: [
    {
      ms: 900,
      keys: [
        { at: 0.05, pose: { rx: 1.56, re: 0.02, cy: 0.52, cx: 0.04 }, shape: "out" },
        { at: 0.2, pose: { rx: 1.42, re: 0.1, cy: 0.55, cx: 0.01 } },
      ],
    },
  ],
  spell: cast(440),
  holy: cast(480),
  thorns: cast(440),
};

const shapes = {
  hit: (k: number) => k * k * (1.6 - 0.6 * k),
  out: (k: number) => 1 - (1 - k) ** 3,
  soft: (k: number) => k * k * (3 - 2 * k),
};

// A channel's value partway through a clip. base: its value while just holding
// the weapon; start: what it was when the attack began.
export function sample(clip: Clip, ch: Channel, k: number, base: number, start: number): number {
  let at = 0;
  let from = start;
  for (const key of clip.keys) {
    const v = key.pose[ch];
    if (v === undefined) continue;
    if (k < key.at) return from + (v - from) * shapes[key.shape ?? "soft"]((k - at) / (key.at - at));
    at = key.at;
    from = v;
  }
  return at >= 1 ? base : from + (base - from) * shapes.soft(Math.min(1, (k - at) / (1 - at)));
}
