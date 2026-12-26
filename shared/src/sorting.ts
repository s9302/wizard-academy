// The Sorting Hat, on its stool before the high table: it asks you a few things
// and says which house is yours. The page picks the questions and sends what
// you answered; the server works out the house (server/src/rooms/HubRoom.ts).

import { HOUSE_IDS, HOUSES, type HouseId } from "./houses.ts";
import type { Vec3 } from "./protocol.ts";

export type Sorting = { pos: Vec3; yaw: number; seat: number }; // the stool's place on the floor, the way the hat looks, how high the seat is

export type SortAnswer = { q: number; a: number }; // which question, which of its answers
type Choice = { text: string; for: Partial<Record<HouseId, number>> }; // how much it speaks for each house
export type Question = { ask: string; choices: Choice[] };

export const SORT_REACH = 5; // m: this close to the stool, or it can't hear you
export const ASKED = 4; // questions, and then its last one

// Every answer speaks for one house, and a little for another.
const four = (ask: string, liondor: string, snakerins: string, ravenhand: string, simpletonpuff: string): Question => ({
  ask,
  choices: [
    { text: liondor, for: { liondor: 3, simpletonpuff: 1 } },
    { text: snakerins, for: { snakerins: 3, liondor: 1 } },
    { text: ravenhand, for: { ravenhand: 3, snakerins: 1 } },
    { text: simpletonpuff, for: { simpletonpuff: 3, ravenhand: 1 } },
  ],
});

export const QUESTIONS: Question[] = [
  four("A door you have never seen before stands open at the end of the corridor. It is well past midnight.", "In I go. Doors are for going through.", "I find out who else knows about it first.", "I look for writing on the frame. There is always writing.", "I fetch a friend. It's no fun alone."),
  four("Your cauldron is about to boil over, and the teacher's back is turned.", "Grab it with both hands!", "Slide it quietly toward the next table.", "Work out which ingredient I got wrong.", "Warn everyone, then fetch the mop."),
  four("Which of these would you hate most to be called?", "A coward.", "A nobody.", "A fool.", "Unkind."),
  four("There is one slice of treacle tart left on the plate.", "I dare somebody to race me for it.", "It was mine before you had finished that sentence.", "I'd like to know why there is always exactly one.", "We cut it into very small pieces."),
  four("A troll has got into the dungeons.", "Which way are the dungeons?", "Good. Nobody is watching the trophy room.", "Trolls are slow and hate bright light. I have a plan.", "Has anybody counted the first-years?"),
  four("You find a book that hums when you touch it.", "Open it. What's the worst it can do?", "Keep it. It might be worth something.", "Read about it in three other books, then read it.", "Take it back to the librarian. It sounds lonely."),
  four("What do you see when you look into an enchanted mirror?", "Myself, on the back of a dragon.", "Myself, in the Headmaster's chair.", "The answer to a question nobody has asked yet.", "Everyone I love, around one table."),
  four("Your best friend has broken a rule, and you have been asked about it.", "I say it was me.", "I say nothing. It will come in useful.", "I ask whether it was a sensible rule.", "I go with them while they own up."),
  four("How do you win at wizard chess?", "Attack, and sort out the rest later.", "I let them think that they are winning.", "I saw it nine moves ago.", "Slowly. And I apologize to the pawns."),
  four("Pick something to take with you into the Hushed Wood.", "A sword.", "A cloak nobody can see me under.", "A map, and something to write with.", "Sandwiches. Enough for everybody."),
];

// Always the last thing it asks. You're allowed to beg.
export const WHISPER: Question = {
  ask: "Hmm. Difficult. Very difficult. Is there anything you would like to whisper to me before I decide?",
  choices: [
    { text: "Not Slytherin. Please, not Slytherin.", for: { snakerins: -20 } },
    { text: "Put me where they'll need somebody brave.", for: { liondor: 2 } },
    { text: "Put me where I'll become great.", for: { snakerins: 2 } },
    { text: "Somewhere with a good library.", for: { ravenhand: 2 } },
    { text: "Anywhere near the kitchens.", for: { simpletonpuff: 2 } },
    { text: "No. You're the hat.", for: {} },
  ],
};
export const WHISPERED = QUESTIONS.length; // its number, in a SortAnswer
export const question = (q: number): Question | undefined => (q === WHISPERED ? WHISPER : QUESTIONS[q]);

// Are these answers to what the hat asks: so many different questions, then the last one?
export function isSorting(v: unknown): v is SortAnswer[] {
  if (!Array.isArray(v) || v.length !== ASKED + 1) return false;
  const real = v.every((x) => x !== null && typeof x === "object" && Number.isInteger(x.q) && Number.isInteger(x.a) && x.q >= 0 && !!question(x.q)?.choices[x.a >= 0 ? x.a : -1]);
  return real && v[ASKED].q === WHISPERED && new Set(v.map((x) => x.q)).size === v.length;
}

// The house these answers speak for. Two just as much? Then it's the hat's own
// choice (random: 0..1).
export function sortInto(answers: SortAnswer[], random: number): HouseId {
  const score = Object.fromEntries(HOUSE_IDS.map((h) => [h, 0])) as Record<HouseId, number>;
  for (const { q, a } of answers) for (const [h, n] of Object.entries(question(q)!.choices[a].for)) score[h as HouseId] += n;
  const most = Math.max(...HOUSE_IDS.map((h) => score[h]));
  const best = HOUSE_IDS.filter((h) => score[h] === most);
  return best[Math.min(best.length - 1, Math.floor(random * best.length))];
}

// What else it has to say.
export const greeting = (mine: HouseId | undefined): string =>
  mine ? `Back again? I put you down as ${HOUSES[mine].name}. I'm never wrong, but I'm happy to look twice.` : "Ah, a new head. Put me on, and let's see what you keep in there.";
export const MUTTERS = ["Hmm. Interesting.", "Oh, I see. Yes.", "Plenty in here. A bit of dust, too.", "Well, well. I didn't expect that.", "Ha! That's what your sort always says.", "Now that tells me something."];
export const PONDERING = "Hmm\u2026 yes\u2026 no\u2026 oh, but then\u2026 better be\u2026";
export const LOST_THREAD = "Bother. I've lost my thread. Shall we start again?";
export const VERDICT: Record<HouseId, string> = {
  liondor: "There's nerve in here, and not much of a brake on it.",
  snakerins: "You know what you want, and you've already worked out how to get it.",
  ravenhand: "A good mind, and it never sits still. I know just the tower.",
  simpletonpuff: "A true heart, and you share your food. They'll be glad of you.",
};
export const shouted = (house: HouseId): string => `${HOUSES[house].name.toUpperCase()}!`;
