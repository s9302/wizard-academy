// Errands: small things the castle's people ask of you. Somebody offers one
// while you talk to them, you find or carry something, and whoever is waiting
// for it gives you XP and something to wear (unlocks.ts). Each pays once.
//
// The server remembers how far you are (server/src/rooms/Quests.ts); what you
// see of it is in client/src/hub/Quests.ts. Everything anybody says here is
// recorded: after changing a line, see "Voices" in the README.

import type { Vec3 } from "./protocol.ts";

export type QuestId = "lanternmoss" | "popbulbs" | "chime" | "overdue" | "braid" | "shell" | "whistle" | "buttons";
export type ItemKind = "moss" | "bulb" | "chime" | "book" | "braid" | "shell" | "whistle" | "button";

export type Quest = {
  id: QuestId;
  name: string;
  from: string; // who asks: an id in npcs.ts
  to: string; // who's waiting for it: the same, or one of the forest's (forestLife.ts)
  toName: string;
  item: { kind: ItemKind; one: string; many: string };
  spots: Vec3[]; // where they lie, on the floor (none: you're handed it)
  hint: string; // while you're looking
  ask: string; // what you say to hear about it
  offer: string[];
  yes: string;
  no: string;
  start: string; // they say, when you've said yes
  waiting: string; // when you come back without it
  give: string; // you say, handing it over
  thanks: string[];
  xp: number;
};

export const QUESTS: Quest[] = [
  {
    id: "lanternmoss",
    name: "Supper for a Bramblepup",
    from: "hagrid",
    to: "hagrid",
    toName: "Hagrid",
    item: { kind: "moss", one: "a clump of lanternmoss", many: "lanternmoss" },
    spots: [[-146, 0.55, -11], [-143, 0.36, -51], [-187, 0.6, -8]],
    hint: "It glows blue in the Forbidden Forest: where the deer graze, where the thestrals stand, and by the pool.",
    ask: "You look worried. What's wrong?",
    offer: [
      "It's me bramblepup. Half hedgehog, half puppy, all prickles. Found him under the hut, an' he won' eat a thing.",
      "There's on'y one supper he'll take, an' tha's lanternmoss. Glows blue, grows in the forest. Three clumps would do him. I'd go meself, but he cries when I leave.",
    ],
    yes: "I'll fetch it.",
    no: "Not today.",
    start: "Yer a good'un! Try where the deer graze, where the thestrals stand, an' by the pool. Stay out o' the hollow in the west, mind.",
    waiting: "Three clumps o' lanternmoss, blue an' glowin'. He's lickin' the empty bowl, poor mite.",
    give: "Here's your lanternmoss.",
    thanks: ["Look at him go! His prickles have gone all soft. Tha' means he's happy.", "Here, this is fer you. Dyed it meself, with what he left in the bowl. It hardly glows at all."],
    xp: 150,
  },
  {
    id: "popbulbs",
    name: "The Great Bulb Escape",
    from: "sprout",
    to: "sprout",
    toName: "Professor Sprout",
    item: { kind: "bulb", one: "a popbulb", many: "popbulbs" },
    spots: [[-50, 0, -20], [-47, 0, 4], [-60, 0, 20], [-74, 0, 30]],
    hint: "Pink bulbs, hopping about on the west lawns between the greenhouse and the pumpkins.",
    ask: "Is something missing in here?",
    offer: ["Four popbulbs! I turned my back to fetch the watering can, and off they hopped, straight out of the door.", "They can't have gone far. They're all bounce and no sense of direction. Would you round them up?"],
    yes: "I'll catch them.",
    no: "I've got enough on my plate.",
    start: "Splendid! Look on the west lawns, all the way down to the pumpkins. Pick them up by the leaves, and don't tickle.",
    waiting: "Still some popbulbs at large. If one hums at you, hum back. It slows them down.",
    give: "Four popbulbs, and only one of them bit me.",
    thanks: ["All four, and not a bruise on them! Back in your pots, you little rascals.", "I press the old petals into dye. Take this. It smells of spring, and slightly of compost."],
    xp: 100,
  },
  {
    id: "chime",
    name: "In Tune with the Stars",
    from: "flitwick",
    to: "sinistra",
    toName: "Professor Sinistra",
    item: { kind: "chime", one: "the star chime", many: "star chimes" },
    spots: [],
    hint: "Carry the chime to Professor Sinistra. She teaches on the astronomers' roof at night, and sleeps through the morning.",
    ask: "What's that silver thing ringing on your desk?",
    offer: ["A star chime! It rings the note of whichever star is highest. I've just tuned it for Professor Sinistra.", "I'd take it up myself, but there are a great many stairs, and I have rather short legs. Would you carry it to her?"],
    yes: "I'll take it to her.",
    no: "That's a lot of stairs for me too.",
    start: "Marvelous! Hold it by the string. If it starts to play a waltz, you're standing too close to a chandelier.",
    waiting: "Has it reached Professor Sinistra yet? She'll be up on the roof once it's dark.",
    give: "Professor Flitwick sent you this chime.",
    thanks: ["Listen. That's Vega, a perfect fifth above the clock tower. He has outdone himself.", "You carried the sky up four flights of stairs. You ought to be dressed for it."],
    xp: 100,
  },
  {
    id: "overdue",
    name: "Three Books Overdue",
    from: "pince",
    to: "pince",
    toName: "Madam Pince",
    item: { kind: "book", one: "a library book", many: "library books" },
    spots: [[-18.5, 7.61, -38], [-60, 0.07, -51.5], [-36, 0, -2]],
    hint: "One was left in the common room upstairs, one in the Great Hall, and one outside in the court.",
    ask: "You're looking at me as if I'd lost a book.",
    offer: ["Somebody has. Three somebodies. Three books, borrowed in September, and seen since in places where people EAT.", "I cannot leave my desk. You have legs. Bring them back, and I may think better of students. Of one student."],
    yes: "I'll find your books.",
    no: "I was only passing through.",
    start: "The common room upstairs. The Great Hall. And one, I can hardly say it, OUTDOORS. Carry them flat.",
    waiting: "I count the gaps on the shelf every evening. There are still gaps.",
    give: "All three books. No jam on them.",
    thanks: ["Let me see. A bent corner, a biscuit crumb, and a daisy between the pages. They'll live.", "You may have this. It is the color of good paper. Do not write on it."],
    xp: 100,
  },
  {
    id: "braid",
    name: "A Present for the Herd",
    from: "luna",
    to: "wild0",
    toName: "Firenze",
    item: { kind: "braid", one: "the grass braid", many: "grass braids" },
    spots: [],
    hint: "Carry the braid to Firenze, in the centaurs' stone circle deep in the Forbidden Forest.",
    ask: "What are you making?",
    offer: ["It's a braid of sweet grass, for Firenze. I dreamed he was cold on one side.", "I'd take it to him, but the forest rearranges itself when I walk in. I think it's shy. Will you?"],
    yes: "I'll bring it to him.",
    no: "The forest and I aren't on speaking terms.",
    start: "Thank you. He'll be by the standing stones. If the trees whisper, it's rude not to nod.",
    waiting: "I don't think Firenze has it yet. My left side still feels cold for him.",
    give: "Luna made this for you.",
    thanks: ["Sweet grass, cut at dawn, and braided by someone who was thinking of the weather. She sees more than most of your kind.", "Tell her I am warm on both sides. And wear this. It is the sky as it was when I first saw your castle."],
    xp: 150,
  },
  {
    id: "shell",
    name: "The Whispering Shell",
    from: "slughorn",
    to: "slughorn",
    toName: "Professor Slughorn",
    item: { kind: "shell", one: "the whispering shell", many: "whispering shells" },
    spots: [[136, -15.54, 22]],
    hint: "It lies on the little island in the lake. Swim there from the boathouse, or take your broom.",
    ask: "You seem to be missing something for your shelf.",
    offer: ["How sharp you are! There's a gap, just there, the size of a whispering shell. They repeat the last secret they were told.", "One washed up on the island in the lake. I'm not built for swimming, dear friend. I'm built for armchairs."],
    yes: "I'll get you that shell.",
    no: "I'm built for armchairs too.",
    start: "Capital! Down past the boathouse, and out across the water. And do try not to tell it anything you'd mind me hearing.",
    waiting: "No shell yet? The gap on my shelf is looking at me.",
    give: "One whispering shell, slightly damp.",
    thanks: ["Hush, let me listen. Ha! Somebody on that island dislikes the soup.", "A collector always pays his debts. The best tailor by the sea made this, and she owes me a favor."],
    xp: 150,
  },
  {
    id: "whistle",
    name: "Blown Away",
    from: "hooch",
    to: "hooch",
    toName: "Madam Hooch",
    item: { kind: "whistle", one: "the silver whistle", many: "silver whistles" },
    spots: [[0, 33, -54]],
    hint: "It's on the very top of the castle's great roof. Get on your broom (B) and fly up.",
    ask: "Why aren't you using your whistle?",
    offer: ["This is my spare. A gust took the good one clean out of my hand, up and over the castle.", "I saw it flash on the very top of the great roof. Any flier worth their bristles could fetch it. Are you one?"],
    yes: "Watch me.",
    no: "I'd rather keep my feet on the ground.",
    start: "That's the spirit! Straight up from the plaza, and mind the crosswind by the towers. Knees in!",
    waiting: "Top of the great roof, right in the middle. It won't come down by itself.",
    give: "Is this your whistle?",
    thanks: ["Ha! Not a dent in it. And you've got moss on your knees, so I know you landed properly.", "My old team's color. I don't hand it out to people who fall off."],
    xp: 120,
  },
  {
    id: "buttons",
    name: "Three Odd Buttons",
    from: "dobby",
    to: "dobby",
    toName: "Dobby",
    item: { kind: "button", one: "an odd button", many: "odd buttons" },
    spots: [[-43.6, -6.6, -54], [-9, 7.63, -53], [1, 7.63, -53]],
    hint: "One rolled down the larder corridor outside the kitchens. Two are upstairs, in the corridor of portraits.",
    ask: "Is that a waistcoat you're sewing?",
    offer: ["Dobby is making a waistcoat! Dobby's first! But Dobby's three best buttons rolled out of his pocket, and no two are the same.", "One went down the larder corridor. Two went upstairs, past all the portraits. Will the kind visitor look?"],
    yes: "I'll look for them.",
    no: "I've lost a few buttons myself.",
    start: "Oh, thank you! They is big and round and shiny. Dobby will hold the waistcoat shut until then!",
    waiting: "Dobby is still holding his waistcoat shut. Dobby is stirring the soup with his foot.",
    give: "Three buttons, none of them alike.",
    thanks: ["They is perfect! One is too big and one is too small, and one is the wrong color entirely!", "Dobby had cloth left over. Dobby sewed this for the kind visitor. Both sleeves is on the outside!"],
    xp: 100,
  },
];

export const WHERE = "Remind me, what do you need?"; // you say, to whoever is waiting

export const QUEST_IDS = QUESTS.map((q) => q.id);
export const findQuest = (id: unknown): Quest | undefined => QUESTS.find((q) => q.id === id);
export const TAKE_REACH = 2.6; // m: how near you have to be to pick something up

// How far somebody is with each errand they've said yes to. got: which of its
// things they have (bit i: spots[i]).
export type QuestLog = Partial<Record<QuestId, { got: number; done: boolean }>>;

export const gotAll = (q: Quest, got: number): boolean => q.spots.every((_, i) => got & (1 << i));
export const doneQuests = (log: QuestLog): QuestId[] => QUEST_IDS.filter((id) => log[id]?.done);
