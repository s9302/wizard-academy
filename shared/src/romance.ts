// Sweethearts: four grown-ups staying at the castle as guests, whom you can get
// to know, bring something they've lost, meet for an evening, and in the end go
// out with. One at a time, and you can part again.
//
// Only grown-ups, on both sides. Nobody who goes to school here can be in this
// list, nor anybody who teaches here, and the first thing each of them asks is
// whether you're a student: if you are, that's the end of it. (romance-check.ts
// holds the list to it.) It stays at holding hands and a kiss on the cheek.
//
// The server remembers how far you are (server/src/rooms/Hearts.ts); what you
// see of it is in client/src/hub/Hearts.ts. All of it is recorded: after
// changing a line, see "Voices" in the README.

import type { Vec3 } from "./protocol.ts";

export type SweetheartId = "charlie" | "kingsley" | "hestia" | "rosmerta";
export type GiftKind = "scale" | "compass" | "medal" | "flower";

export type Sweetheart = {
  id: SweetheartId; // in npcs.ts, too
  name: string; // what you call them
  age: number;
  hello: string; // you say, to begin with
  student: string; // they ask whether you're one
  quiz: { ask: string; right: string; wrong: string[]; yes: string; no: string };
  gift: { kind: GiftKind; one: string; at: Vec3; hint: string; give: string; thanks: string[] };
  lost: string; // they tell you what they miss
  when: string; // ...and when to come
  cheek: string; // a kiss on the cheek, and what they say
  date: { spot: string; where: string; ask: string; lines: string[]; say: string; end: string[] }; // spot: in castleLife.ts
  ask: string; // will you go out with me
  yes: string[];
  taken: string; // ...when you're going out with somebody else
  greets: string; // when you come up to them, from then on
  sweet: { say: string; lines: string[] }[]; // what couples say
  part: { sure: string; lines: string[] };
  again: string; // you've parted, and ask again
};

// How far you are with somebody. (Not in the log: you haven't met.)
export const STEP = { met: 1, found: 2, given: 3, dated: 4, together: 5, parted: 6 } as const;
export type HeartLog = Partial<Record<SweetheartId, number>>;

export const DATE_XP = 100; // for an evening out, once with each of them
export const GIFT_REACH = 2.6;

// What you say to any of them.
export const GROWN = "No, I'm a grown-up. I'm only visiting.";
export const PUPIL = "Yes, I'm a student.";
export const PUPIL_ANSWER = "Then you've got homework, and I've got manners. Off you go, and good luck with your exams.";
export const HINT = "What were you looking for, again?";
export const WHEN = "When shall we meet?";
export const CHEEK = "Can I give you a kiss on the cheek?";
export const PART = "I think we should part ways.";
export const STAY = "No. I'd miss you.";
export const PART_SURE = "Yes, I'm sure.";

export const SWEETHEARTS: Sweetheart[] = [
  {
    id: "charlie", name: "Charlie", age: 29,
    hello: "I'd like to get to know you.",
    student: "Would you? That's a nicer welcome than I get from dragons. You're not one of the students, are you?",
    quiz: {
      ask: "Then tell me this. A dragon looks you straight in the eye. What do you do?",
      right: "I hold still, and let her decide.",
      wrong: ["I run for it.", "I tell her a joke."],
      yes: "That's exactly it. Most people take ten years and an eyebrow to learn that. I'd like to know you better.",
      no: "Ha! You'd be toast. Good company, but toast. Have another think.",
    },
    gift: {
      kind: "scale", one: "the warm dragon scale", at: [-49, 0, -70],
      hint: "It's still warm, and it fell out of Charlie's pocket at the edge of the forest, behind the Great Hall.",
      give: "Is this scale yours? It's still warm.",
      thanks: ["Norberta's first scale! I've carried it for years. I turned out every pocket I own.", "You went all the way to the trees for that? Come and watch the evening with me. The benches on the east wall, after supper."],
    },
    lost: "I've lost a dragon's scale, a warm one. I had it at the edge of the forest, behind the Great Hall. If you're ever out that way...",
    when: "The benches on the east wall, once supper's over. Look for the one with the singed sleeves.",
    cheek: "Ha! Now I'm the one who's warm. And I work with fire.",
    date: {
      spot: "lookout.s.1", where: "on the east wall, after supper",
      ask: "Is this seat taken?",
      lines: ["I kept it for you. Look, the lake's gone all gold. In Romania I'd be shoveling something by now.", "Out there it's only me, the mountains and the dragons. I never minded. Tonight I think I'd mind."],
      say: "I'm glad you're here instead.",
      end: ["So am I. Here, take my hand. Mind the burns. They're old, and they make good stories.", "Same bench tomorrow? I'll bring the blanket. It's fireproof."],
    },
    ask: "Charlie, will you go out with me?",
    yes: ["I've stood in front of a Horntail and been calmer than this. Yes. Yes, I will."],
    taken: "You've got somebody already, and they're lucky. Be good to them. I'll still save you a seat.",
    greets: "There you are! I was just telling a gargoyle about you.",
    sweet: [
      { say: "How are the dragons?", lines: ["Jealous. I wrote to them about you. One of them ate the letter, and I'm choosing to take that well."] },
      { say: "I brought you some tea.", lines: ["You remembered the honey! Sit down. We'll share the cup, and I'll do the dragon voices."] },
    ],
    part: { sure: "Oh. Are you sure?", lines: ["All right. It was good, and I'm not sorry for a minute of it. You know where the bench is, if you want a friend."] },
    again: "I've missed you. Shall we try again?",
  },
  {
    id: "kingsley", name: "Kingsley", age: 36,
    hello: "I'd like to get to know you.",
    student: "Then you're braver than most of my colleagues. One question first, and I always ask it. Are you a student here?",
    quiz: {
      ask: "Good. Then another. The whole room has gone quiet, and everybody's looking at you. What do you do?",
      right: "I take a breath, and say what's true.",
      wrong: ["I start to sing.", "I look at somebody else, too."],
      yes: "Yes. It's the hardest spell there is, and it needs no wand. I'd be glad to talk with you again.",
      no: "I have tried it. It buys you four seconds. Try once more.",
    },
    gift: {
      kind: "compass", one: "the brass compass", at: [55, 7.6, -16.6],
      hint: "Kingsley put it down on the covered bridge upstairs, on the way to the Cloister, to look at the view.",
      give: "I found your compass on the bridge.",
      thanks: ["My grandmother's. It doesn't point north. It points to wherever you're welcome.", "How curious. It's pointing at you. Would you walk with me this evening? I'll be in the Cloister, looking out over the lake."],
    },
    lost: "My brass compass. I put it down on the covered bridge upstairs to admire the view. The view is still there. The compass is not with me.",
    when: "After supper, in the Cloister, where you can see the lake. I'll be there. I'm never late.",
    cheek: "You may. There. I shall be smiling in meetings for a week.",
    date: {
      spot: "cloister.lake", where: "in the Cloister, by the lake, after supper",
      ask: "I came, as you see.",
      lines: ["And the evening is better for it. Listen. No owls, no memos, nobody running. Only water.", "All day long I'm the calm one. It's a rare thing, to stand beside somebody and simply be calm."],
      say: "You don't have to be anybody's rock tonight.",
      end: ["No. I don't, do I? Then I'll just hold your hand, if I may.", "Thank you. I'd forgotten that an evening could be this long, and this short."],
    },
    ask: "Kingsley, will you go out with me?",
    yes: ["I had prepared a very dignified answer. It's gone. Yes. With all my heart, yes."],
    taken: "You've given your word to somebody. Keep it. I would think less of us both otherwise.",
    greets: "Good. The day has just improved.",
    sweet: [
      { say: "How was your day?", lines: ["Long. Two meetings and an enchanted teapot. Then I thought of you, and the teapot seemed quite reasonable."] },
      { say: "You look very handsome today.", lines: ["I have faced dark wizards without blinking. Now look at me. I've blinked."] },
    ],
    part: { sure: "I hear you. Are you certain?", lines: ["Then I'll thank you for being honest, and for the evenings. My good opinion of you stays exactly where it is."] },
    again: "I've missed you. Shall we try again?",
  },
  {
    id: "hestia", name: "Hestia", age: 31,
    hello: "I'd like to get to know you.",
    student: "Me? Oh! I've gone pink, haven't I? Wait, I have to ask. You're not at school here, are you?",
    quiz: {
      ask: "Phew. All right, quick! It's pouring, your broom's broken, and we're miles from anywhere. What do we do?",
      right: "We walk, and jump in every puddle.",
      wrong: ["I complain until it stops.", "You walk. I'll wait here."],
      yes: "Every single one! Oh, I like you. Do come and find me again.",
      no: "Hmm. I'd give that three out of ten, and two are for honesty. Go on, try again!",
    },
    gift: {
      kind: "medal", one: "the broom race medal", at: [8, 0, -90],
      hint: "Hestia lost it at the castle's own broom pitch, on the grass near the whistle.",
      give: "Did you lose a medal? It says second place.",
      thanks: ["My medal! Second place, Holyhead, in a hailstorm. The girl who won had a hat.", "You're a treasure. Come to the library's gallery after supper? You can see every lamp from up there. We'll have to whisper."],
    },
    lost: "My medal! It came off somewhere on the broom pitch, near the whistle. I went looking and got distracted by a cloud.",
    when: "After supper, up on the library's gallery. Quiet shoes! I'll try to find some, too.",
    cheek: "Oh! Do the other one as well, or I'll be lopsided.",
    date: {
      spot: "library.gallery", where: "up on the library's gallery, after supper",
      ask: "I've come to whisper.",
      lines: ["Shh! Madam Pince can hear a smile. Look down there. All those little lamps, like a town at night.", "I used to pick one, and make up who lived there. That one's ours. It's got a red door, and far too many cats."],
      say: "How many cats is too many?",
      end: ["Seven. We've got eight. Oh, you're holding my hand. No, don't stop. I was only reporting it.", "This is my favorite evening in ages. I'm going to be useless tomorrow."],
    },
    ask: "Hestia, will you go out with me?",
    yes: ["Yes! Sorry, that was loud. Yes. I said it quietly in my head first, about a week ago."],
    taken: "But you're with somebody! No, no. Off you go, and take them some flowers.",
    greets: "It's you! I was hoping it would be you.",
    sweet: [
      { say: "How are our cats?", lines: ["All nine are well. Yes, nine. There's been a development."] },
      { say: "Tell me something nice.", lines: ["When you walk in, I forget what I was saying. It's terribly inconvenient. I love it."] },
    ],
    part: { sure: "Oh. Oh dear. Are you sure?", lines: ["Right. I'll be brave about it. You keep the red door, and I'll keep the cats. And we'll still wave, won't we?"] },
    again: "I've missed you. Shall we try again?",
  },
  {
    id: "rosmerta", name: "Rosmerta", age: 38,
    hello: "I'd like to get to know you.",
    student: "Smooth! I've heard that one over many a counter, love, but seldom so nicely. You're not a student, are you? I don't serve those.",
    quiz: {
      ask: "Then here's how I judge a person. The inn's full, and I've dropped a whole tray. What do you do?",
      right: "I fetch a broom, and help you sweep.",
      wrong: ["I clap.", "I order another one."],
      yes: "Well now. Twenty years behind a bar, and I could count those on one hand. Come and see me again.",
      no: "And you'd be wearing the next tray. Have another go, love.",
    },
    gift: {
      kind: "flower", one: "the moonflower", at: [17, 0, -13],
      hint: "It opens its white petals in the grass of the great court, on the east side, not far from the castle wall.",
      give: "I found this moonflower. I thought of you.",
      thanks: ["For me? People bring me empty glasses, love. Nobody brings me flowers.", "It's going in my hair, and that's that. Come and sit with me by the fountain tonight. For once somebody else can do the washing up."],
    },
    lost: "There's a moonflower in the great court, they say, on the east side. I used to have one on every table. I never have the time to look.",
    when: "By the fountain, after supper. I'll be the one not carrying anything.",
    cheek: "Cheeky! And quite right, too. That's better than any tip.",
    date: {
      spot: "plaza.bench3.1", where: "on a bench by the fountain, after supper",
      ask: "Good evening. Is the bar open?",
      lines: ["Closed! I'm only a woman on a bench tonight. Sit down before I start wiping something.", "Everybody tells me their troubles, you know. They never ask for mine. What a silly thing to say. It's the fountain's fault."],
      say: "I'm asking. And I've got all evening.",
      end: ["Then give me your hand, and I'll begin at the beginning. There was a goat, and it wasn't my goat.", "Look at that, the stars are out. I've talked right through the sunset. You're a dangerous listener."],
    },
    ask: "Rosmerta, will you go out with me?",
    yes: ["I've turned down three wizards and a very polite troll. But you, love? Yes. Gladly."],
    taken: "Now then. You've got a sweetheart waiting. Off with you, and be kind to them.",
    greets: "There's my favorite face. Come here, love.",
    sweet: [
      { say: "How's business?", lines: ["Roaring! And I spent the whole evening looking at the door, in case it was you."] },
      { say: "Let me do the dishes.", lines: ["Say that again, slowly. That's the most romantic thing anybody has ever said to me."] },
    ],
    part: { sure: "Are you sure, love?", lines: ["Then we'll leave it there, and no hard words. There's always a warm seat at my fire. You just won't get the good cushion."] },
    again: "I've missed you. Shall we try again?",
  },
];

export const SWEETHEART_IDS = SWEETHEARTS.map((s) => s.id);
export const findSweetheart = (id: unknown): Sweetheart | undefined => SWEETHEARTS.find((s) => s.id === id);
export const partnerIn = (log: HeartLog): Sweetheart | undefined => SWEETHEARTS.find((s) => log[s.id] === STEP.together);

// What you can do, and from which step to which it takes you.
export const HEART_DEEDS = {
  meet: [0, STEP.met],
  take: [STEP.met, STEP.found],
  give: [STEP.found, STEP.given],
  date: [STEP.given, STEP.dated],
  together: [STEP.dated, STEP.together],
  part: [STEP.together, STEP.parted],
  again: [STEP.parted, STEP.together],
} as const;
export type HeartDeed = keyof typeof HEART_DEEDS;
export const isHeartDeed = (v: unknown): v is HeartDeed => typeof v === "string" && Object.hasOwn(HEART_DEEDS, v);
