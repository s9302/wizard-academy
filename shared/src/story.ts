// The academy's story, told through the trials (one chapter each: three
// in the courtyard, three more through the Sanctum) and the hub. Each chapter has a few lines when you start the trial and a few
// when you clear it for the first time; clearing it is what completes the
// chapter. The hub's Chronicle board and lore tablets show the rest.

export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type Chapter = {
  id: ChapterId;
  trial: string; // room id of the trial that completes it
  title: string;
  intro: string[];
  outro: string[];
};

export const CHAPTERS: Chapter[] = [
  {
    id: 1,
    trial: "trial1",
    title: "Chapter I: The Floating Steps",
    intro: [
      "Headmaster Orrin Vale vanished on the night of the first storm, and the doors of his Sanctum have stayed shut ever since.",
      "He left three trials behind. The first asks one thing of a new student: can you keep your feet when the ground won't?",
    ],
    outro: [
      "The last stone settles under you, and somewhere out by the pumpkin patch a hedge parts with a sigh.",
      "The Triwizard Maze is open. There is a cup in the middle of it, and beside the cup a spell, left for whoever gets that far.",
    ],
  },
  {
    id: 2,
    trial: "trial2",
    title: "Chapter II: The Spiral Spire",
    intro: [
      "Vale climbed this spire every night to read the stars. His students said he was looking for something in the east.",
      "Three laps. Don't look down, and don't look back.",
    ],
    outro: [
      "From the top you can see what Vale saw: a purple storm turning slowly over the old ruins.",
      "The Observatory is open, at the very top of the Divination tower, and the Headmaster's star chart is still where he left it.",
    ],
  },
  {
    id: 3,
    trial: "trial3",
    title: "Chapter III: The Shattered Bridge",
    intro: [
      "The bridge to the Headmaster's tower broke the night he disappeared. Nobody has crossed it since.",
      "Long leaps, thin ledges, and a rope over nothing. This is the trial he built for his successor.",
    ],
    outro: [
      "The final pillar holds. Far behind you, the Sanctum's great doors grind open for the first time in years.",
      "Whatever Vale left inside is waiting for you.",
    ],
  },
  {
    id: 4,
    trial: "trial4",
    title: "Chapter IV: The Storm Gate",
    intro: [
      "Vale's letter pointed past the ruins, to where the storm begins. In the Sanctum, a doorway nobody had noticed is glowing.",
      "Beyond it, the gate stones float in the wind. Climb them, and mind the corners.",
    ],
    outro: [
      "The Storm Gate lets you through. On the far side, a stair spirals down into the dark.",
      "The storm has left its colors on your robes.",
    ],
  },
  {
    id: 5,
    trial: "trial5",
    title: "Chapter V: The Hollow Stair",
    intro: [
      "The stair goes down into the hollow at the storm's heart. Only Vale has ever come back up it.",
      "The stones get smaller the deeper you go.",
    ],
    outro: [
      "At the bottom of the hollow you find his footprints, glowing faintly, leading up toward the eye.",
      "He's close now.",
    ],
  },
  {
    id: 6,
    trial: "trial6",
    title: "Chapter VI: The Eye of the Storm",
    intro: [
      "The eye is quiet. Stones circle it like moths around a lamp, and in the middle, wild magic pours upward in a column.",
      "Somewhere past the ring, Vale is waiting. Don't keep him waiting any longer.",
    ],
    outro: [
      "Vale is sitting on the last stone, tired and grinning. \"You took your time,\" he says. Then, more quietly: \"Thank you.\"",
      "The storm will always come back, he tells you on the walk home. But now the academy has someone who knows the way through it.",
    ],
  },
  {
    id: 7,
    trial: "trial7",
    title: "Chapter VII: The Tyrant's Crown",
    intro: [
      "The storm came back sooner than Vale said it would, and this time it came back with a shape: a giant of thunder and stone, wearing the crown of the old ruins.",
      "No more running from it. Choose how you fight, sword, bow or staff, and bring friends if you have them.",
    ],
    outro: [
      "The Tyrant breaks apart into rain, and the crown rolls to a stop at your feet.",
      "Vale picks it up, turns it over, and hands it back to you. \"I think,\" he says, \"it was always meant for whoever was brave enough to take it off him.\"",
    ],
  },
  {
    id: 8,
    trial: "trial8",
    title: "Chapter VIII: The Frozen Summit",
    intro: [
      "With the Tyrant gone, winter came early. Snow fell on the academy in summer, and something enormous passed over the towers at night, blotting out the stars.",
      "Vale tracked it to the mountain's summit. \"A wyrm,\" he says. \"It sleeps up there for a hundred years, and the storm woke it. It won't come down for you. Make it.\"",
    ],
    outro: [
      "The Wyrm crashes into the snow and doesn't get up. The clouds break, and for the first time in weeks the sun is warm.",
      "Under one of its wings you find a cold, dark crystal humming with a voice that isn't yours. Vale goes very pale when he hears it.",
    ],
  },
  {
    id: 9,
    trial: "trial9",
    title: "Chapter IX: The Hollow Throne",
    intro: [
      "The voice in the crystal belongs to the Lich Sovereign, the first Headmaster, who wanted to live forever and very nearly did. The storm, the Tyrant, the Wyrm: all his.",
      "His throne is in the necropolis under the academy. He blinks from shadow to shadow and the dead rise when he calls them. This is the last trial. Bring everyone.",
    ],
    outro: [
      "The Lich's crown cracks, and with it the crystal, and with it the storm. Somewhere far above, every bell in the academy rings at once.",
      "Vale finds you on the stair, covered in dust. \"So that's it,\" he says. \"No more trials.\" He grins. \"For now.\"",
    ],
  },
];

// Lore tablets in the hub areas the chapters unlock (see levels/academy.ts).
export const TABLETS: Record<string, { title: string; lines: string[] }> = {
  notices: {
    title: "Start-of-term notices",
    lines: [
      "First: welcome. If you have no house yet, the hat on the stool beside me will find you one. Second: the stairs in the Grand Staircase like to move. If yours sets off while you're on it, hold on and enjoy the view.",
      "Third: there is nothing on the second floor of the east range, in the long wall opposite the windows. Nothing at all. Would whoever keeps walking past it please stop.",
      "Fourth: Mr. Filch, our caretaker, has asked me to say that the fruit in the larder corridor is not to be tickled. Fifth: tuck in!",
    ],
  },
  staffroom: {
    title: "The teachers' notices",
    lines: [
      "WHOEVER is borrowing my good cauldron: I know who you are, I know what you made in it, and it was adequate. (S.S.)",
      "Biscuit rota. Monday: Filius. Tuesday: Pomona. Wednesday: NOT Hagrid. We have only just had the table mended.",
      "Would Professor Binns kindly use the door. It isn't that we mind the wall. It's that he comes through it while people are eating.",
      "The wardrobe stays SHUT until Thursday's lesson. It has already been Minerva's exam results, and nobody enjoyed it. (R.L.)",
    ],
  },
  quarters: {
    title: "The house rules",
    lines: [
      "Quiet after eleven. Before three in the afternoon, quiet for Professor Sinistra, who has been up all night looking at things so that you don't have to.",
      "The bathroom is NOT for growing gillyweed. Pomona, this means you.",
      "Whoever is charming the snoring into opera: it is very good. Please stop. (M. McG.)",
      "Students may knock. Students may not count to three and run. Alastor does not find it funny, and he is quicker than you.",
    ],
  },
  boggart: {
    title: "The rattling wardrobe",
    lines: [
      "Something inside goes quiet when you come near. Then it knocks. Twice, politely.",
      "You're nearly sure that it's only trying to work out what you're most afraid of. The door bulges. It has had an idea.",
      "A note is pinned to it: \"Third-years only, one at a time, and think of something FUNNY. Prof. R. J. Lupin.\"",
    ],
  },
  mirror: {
    title: "The tall old mirror",
    lines: [
      "Words run round the frame: \"wonk uoy tahw ton, tnaw uoy tahw wohs I\". It takes you a moment.",
      "It's you in there, all right. But you've finished all nine trials, everyone you like is standing behind you, and your hat fits.",
      "Someone has scratched into the wood, low down, about where you'd sit: \"Go to dinner. It will still be here tomorrow. That's the trouble with it. (A.D.)\"",
    ],
  },
  filch: {
    title: "Drawer 19: confiscated this week",
    lines: [
      "Item: one Fanged Frisbee. Item: nine Dungbombs (used). Item: a blank bit of old parchment that insulted me. Item: a tooth.",
      "Item: a note in the Headmaster's own hand, dropped on MY clean floor: \"Minerva, the gargoyle will let you up. It's sherbet lemon again. A.D.\" Filed under Litter.",
      "Requests to bring back hanging by the thumbs: 212. Replies: 0.",
    ],
  },
  trophies: {
    title: "The shields along the wall",
    lines: [
      "Quidditch: a small brass plate says SEEKER, J. POTTER. Someone polishes that one more than the others.",
      "Special Award for Services to the School: T. M. RIDDLE. It's very clean, and it's turned to face the wall.",
      "Medal for Magical Merit. Best Kept Cauldron, 1894. And in the corner, for the losing side of a duel at midnight that nobody turned up to: nothing at all.",
    ],
  },
  duelling: {
    title: "The rules of the Duelling Club",
    lines: [
      "One: wands at the ready. Two: BOW. (You too, Mr. Malfoy.) Three: on the count of three, disarm your opponent. Only disarm.",
      "Four: whoever conjures a snake takes it home.",
      "Beneath, in a different, much more elegant hand: \"First demonstration went exactly as I planned. G. Lockhart.\" And beneath that, very small: \"He bounced. S.S.\"",
    ],
  },
  decrees: {
    title: "By order of the High Inquisitor",
    lines: [
      "Decree 24: all clubs, teams, groups and gatherings of three or more are hereby disbanded. Decree 26: teachers may not tell students anything that isn't about lessons.",
      "Decree 31: boys and girls are to stay eight inches apart. A ruler hangs beneath it, on a pink ribbon.",
      "One of the kittens has turned its back. The one next to it is telling it something.",
    ],
  },
  lockhart: {
    title: "A little quiz, to see how well you've read my books",
    lines: [
      "1. What is Gilderoy Lockhart's favourite colour? 2. What is Gilderoy Lockhart's secret ambition?",
      "54. When is Gilderoy Lockhart's birthday, and what would his ideal gift be?",
      "One paper has full marks, and small hearts round the edges. Somebody has crossed out the hearts since.",
    ],
  },
  felix: {
    title: "The little golden cauldron",
    lines: [
      "It looks like melted sunshine. Drops leap out of it like goldfish, and not one ever lands on the table.",
      "\"Felix Felicis,\" says the card. \"Liquid luck. Desperately tricky to make, disastrous to get wrong. ONE spoonful, twelve hours. The spoon is counted. H.S.\"",
      "You feel luckier only for having looked. It's possibly the pineapple.",
    ],
  },
  headmaster: {
    title: "On the Headmaster's desk",
    lines: [
      "A dish of sherbet lemons, half empty. A knitting pattern. A letter to a Mr. Flamel, about something being \"quite safe, behind seven of us and a dog\".",
      "A list, in thin slanting writing: \"Socks. One can never have enough socks.\"",
      "All the old Headmasters on the walls are fast asleep. One opens an eye, sees you looking, and snores louder.",
    ],
  },
  pensieve: {
    title: "The Pensieve",
    lines: [
      "Something that's neither water nor light goes slowly round in the stone basin. You lean in.",
      "For a moment you're standing in this same room, years ago. A boy with very untidy hair is asking a hat a question. The hat is taking its time.",
      "Then you're back, and your nose is dry. It never was water.",
    ],
  },
  flasks: {
    title: "The parchment by the flasks",
    lines: [
      "Seven stand in a row, and you're the one who chooses: one walks you through black fire, and one walks you back through purple. Two are only nettle wine. Three are poison.",
      "The two at the ends are twins: whatever one holds, so does the other. The two of wine stand side by side, and like it so.",
      "The one that takes you on has poison on its left hand and on its right. The way back stands in the very middle. And all the wine is to the right of it.",
    ],
  },
  crystal: {
    title: "The crystal ball",
    lines: [
      "Fog. More fog. A shape, in the fog! It's your own nose, upside down.",
      "Wait. There is something after all: a tall door, a long fall, and somebody running very fast with something following. It may be Trial VII. It may be a Tuesday.",
      "It clears for a moment, and you see it quite plainly: you, walking down a great many stairs.",
    ],
  },
  garden: {
    title: "A note beside the Triwizard Cup",
    lines: [
      "Frost Shard: a splinter of winter. It stings less than a bolt, but whoever it hits moves like they're wading through snow.",
      "Plant it where your rival is going, not where they are. (O.V.)",
    ],
  },
  prophecy: {
    title: "The register of prophecies",
    lines: [
      "Shelf 2, ball 14: \"The one with the hat approaches.\" (Everybody here has a hat. S. T.)",
      "Shelf 4, ball 9: \"A stair shall move, and a student shall be late.\" Fulfilled daily.",
      "Shelf 5, ball 3: cracked. It says your name, quite clearly, and then only \"oh dear\".",
    ],
  },
  observatory: {
    title: "The Headmaster's star chart",
    lines: [
      "The storm over the ruins is wild magic, the same kind the academy was built to tame. It grows every year.",
      "Spark Volley: three little sparks, fanned out. Useless at range. At close quarters, rude.",
    ],
  },
  sanctum: {
    title: "A letter on the Headmaster's desk",
    lines: [
      "If you are reading this, you crossed my bridge. Good. I went into the storm to find where it begins, and I have not come back.",
      "The ruins are where you practise. The storm will test you there, and the other students will test you harder.",
      "Look after the academy until I return. The crown on the stand is yours. Wear it badly. (Orrin Vale)",
    ],
  },
  library: {
    title: "A book chained to a lectern",
    lines: [
      "Whoever built this academy wrote its first rules in this book, and the first rule is crossed out so hard the page is torn: \"A Headmaster serves for one lifetime.\"",
      "In the margin, in a careful, very old hand: \"Why only one?\"",
      "Madam Pince has added a note underneath: \"Return this book to the Restricted Section. That means you.\"",
    ],
  },
  goblet: {
    title: "The Goblet of Fire",
    lines: [
      "A big, roughly hewn wooden cup. You wouldn't look at it twice, if it weren't full to the brim with dancing blue flames.",
      "You write your name on a scrap of parchment and drop it in. The flames turn red, spit sparks, and hand it back, slightly singed. On it, in somebody else's writing: \"Nice try.\"",
      "The gold line on the floor is an Age Line. It gives a long white beard to anybody who cheats. Fred and George Weasley say it was worth it.",
    ],
  },
  egg: {
    title: "The golden egg",
    lines: [
      "You undo the clasp. The WAILING! You shut it again. By the door, a suit of armor has put its hands over its helmet.",
      "The card says: \"First Task. Taken from under a Hungarian Horntail by H. Potter, on a broom. The dragon is well. The broom is well. The stands are not.\"",
      "Underneath, in pencil: \"Try it in the bath. C. Diggory.\"",
    ],
  },
  journal: {
    title: "Vale's journal, left open in the library",
    lines: [
      "Day 41. The storm grows louder at night. Thorne said the first Headmaster heard it too, before he stopped coming down to dinner.",
      "Day 43. I have had his portrait's face scratched out. The students said its eyes followed them. They were right.",
      "Day 44. If I don't come back, the Hall of Champions will tell you who's ready to finish what I started. Be on that board.",
    ],
  },
};

// Which chapters a player has completed: a chapter is done once its trial
// has a best time.
export function chaptersDone(bestTimes: Record<string, number>): ChapterId[] {
  return CHAPTERS.filter((c) => bestTimes[c.trial] !== undefined).map((c) => c.id);
}

export function chapterForTrial(roomId: string): Chapter | undefined {
  return CHAPTERS.find((c) => c.trial === roomId);
}
