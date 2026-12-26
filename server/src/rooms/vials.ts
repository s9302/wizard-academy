// The Warden's Vault's five vials: what's in each, and clues that are all true
// and leave exactly one of them to be the way through the cold fire. Made up
// anew each time.

import { VIAL_COLORS, type VialColor } from "../../../shared/src/levels/vaultRules.ts";

export type Brew = "pass" | "heal" | "water" | "venom";
export type Riddle = { brews: Brew[]; vials: VialColor[]; clues: string[] };
type Clue = { text: string; holds: (b: Brew[]) => boolean };

const BREWS: Brew[] = ["pass", "heal", "water", "venom", "venom"];

// Every different way to set them out.
export const WAYS: Brew[][] = (() => {
  const out = new Map<string, Brew[]>();
  const go = (sofar: Brew[], left: Brew[]): void => {
    if (!left.length) out.set(sofar.join(), sofar);
    left.forEach((b, i) => go([...sofar, b], left.filter((_, j) => j !== i)));
  };
  go([], BREWS);
  return [...out.values()];
})();

const shuffled = <T>(list: readonly T[]): T[] => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const passes = (ways: Brew[][]) => new Set(ways.map((w) => w.indexOf("pass"))).size;

// Everything that could be said about them.
function sayings(vials: VialColor[]): Clue[] {
  const next = (b: Brew[], x: Brew, y: Brew) => b.some((v, i) => v === x && (b[i - 1] === y || b[i + 1] === y));
  const at = (b: Brew[], x: Brew) => b.indexOf(x);
  const end = (i: number) => i === 0 || i === 4;
  const clues: Clue[] = [
    { text: "The two venoms stand side by side.", holds: (b) => next(b, "venom", "venom") },
    { text: "The two venoms don't touch each other.", holds: (b) => !next(b, "venom", "venom") },
    { text: "Venom stands at both ends of the row.", holds: (b) => b[0] === "venom" && b[4] === "venom" },
    { text: "Neither end of the row will take you through the fire.", holds: (b) => !end(at(b, "pass")) },
    { text: "The way through stands at one end of the row.", holds: (b) => end(at(b, "pass")) },
    { text: "The healing draught stands right beside the way through.", holds: (b) => next(b, "heal", "pass") },
    { text: "The healing draught and the way through are not neighbors.", holds: (b) => !next(b, "heal", "pass") },
    { text: "The plain water stands right beside the way through.", holds: (b) => next(b, "water", "pass") },
    { text: "The way through has venom on at least one side.", holds: (b) => next(b, "pass", "venom") },
    { text: "No venom touches the way through.", holds: (b) => !next(b, "pass", "venom") },
    { text: "The way through is somewhere left of the healing draught.", holds: (b) => at(b, "pass") < at(b, "heal") },
    { text: "The way through is somewhere right of the healing draught.", holds: (b) => at(b, "pass") > at(b, "heal") },
    { text: "The plain water is somewhere left of the healing draught.", holds: (b) => at(b, "water") < at(b, "heal") },
    { text: "The plain water is somewhere right of the healing draught.", holds: (b) => at(b, "water") > at(b, "heal") },
  ];
  vials.forEach((color, i) => {
    clues.push(
      { text: `The ${color} vial is venom.`, holds: (b) => b[i] === "venom" },
      { text: `The ${color} vial won't hurt you.`, holds: (b) => b[i] !== "venom" },
      { text: `The ${color} vial won't take you through the fire.`, holds: (b) => b[i] !== "pass" },
      { text: `The ${color} vial is only water.`, holds: (b) => b[i] === "water" },
    );
    vials.slice(i + 1).forEach((other, k) => {
      const j = i + 1 + k;
      clues.push({ text: `Of the ${color} and the ${other} vial, exactly one is venom.`, holds: (b) => (b[i] === "venom") !== (b[j] === "venom") });
    });
  });
  return clues;
}

export function riddle(): Riddle {
  const vials = shuffled(Object.keys(VIAL_COLORS) as VialColor[]);
  const brews = shuffled(BREWS);
  // (None that gives it away all by itself.)
  const said = shuffled(sayings(vials)).filter((c) => c.holds(brews) && passes(WAYS.filter(c.holds)) > 1);
  let ways = WAYS;
  let clues: Clue[] = [];
  for (const c of said) {
    const left = ways.filter(c.holds);
    if (left.length === ways.length) continue;
    clues.push(c);
    ways = left;
    if (passes(ways) === 1) break;
  }
  // Leave out what isn't needed.
  for (const c of [...clues]) {
    const rest = clues.filter((o) => o !== c);
    if (passes(WAYS.filter((w) => rest.every((o) => o.holds(w)))) === 1) clues = rest;
  }
  return { brews, vials, clues: shuffled(clues).map((c) => c.text) };
}
