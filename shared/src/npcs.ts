// People you can talk to (walk up and press E): everyone who lives in the
// castle, and someone waiting in each trial with a hint. Their looks use the
// same avatar as players; their lines are plain text, shown one at a time.
// Where the castle's people are at what hour: client/src/npcs/castleLife.ts.

import { SHAPES, UNIFORMS } from "./appearance.ts";
import { HALL_STUDENTS } from "./hallStudents.ts";
import type { Look } from "./unlocks.ts";

// What somebody's busy with.
export type Doing = "eat" | "learn" | "teach" | "read" | "work" | "sleep" | "fly" | "patrol" | "rest" | "walk";

// ghost: see-through, and drifts about instead of walking. size: next to a
// grown-up. says: the first thing you hear while they're busy with that.
// at: the same, but for a place (the start of a spot's name in castleLife.ts); it goes before says.
export type Npc = { name: string; look: Look; lines: string[]; ghost?: boolean; size?: number; says?: Partial<Record<Doing, string>>; at?: Record<string, string> };

const L = (l: Partial<Look>): Look => ({ hat: "classic", robe: "midnight", skin: "light", hair: "short", hairColor: "brown", face: "smile", features: [], acc: "none", outfit: "robe", shape: "classic", ...l });
// A student: the uniform of their house, in its color, with its crest.
const WEAR = {
  crimson: { outfit: "blazer", house: "liondor" },
  frost: { outfit: "mantle", house: "ravenhand" },
  gold: { outfit: "knit", house: "simpletonpuff" },
  emerald: { outfit: "frock", house: "snakerins" },
} as const;
const S = (robe: keyof typeof WEAR, l: Partial<Look>): Look => L({ hat: "none", robe, ...WEAR[robe], ...l });

export const NPCS: Record<string, Npc> = {
  // ---- The teachers, and everyone who keeps the castle running ----
  mcgonagall: {
    name: "Professor McGonagall",
    look: L({ hat: "tall", robe: "emerald", skin: "fair", hair: "bun", hairColor: "silver", face: "calm", acc: "spectacles", outfit: "scholar" }),
    at: {
      transfiguration: "Transfiguration is some of the most dangerous magic you will learn here. Sit down, and do not touch the teapots. They are nervous.",
      "staff.table": "This is the TEACHERS' lounge. The sign is quite clear. Oh, have a biscuit.",
      "staff.letters": "Eleven letters from parents, and nine of them are about the willow.",
    },
    says: {
      eat: "Do sit down. And use a fork.",
      sleep: "This is my bedroom. I am going to close my eyes, and when I open them you will be in yours.",
      patrol: "I trust you have a very good reason for being in this corridor.",
    },
    lines: [
      "Ah, a student who actually stops to listen. Rare.",
      "The Spellbook on the plaza holds every spell you've earned. Arcane Bolt is honest work. Frost Shard slows. Spark Volley is rude up close.",
      "In the arena, the Wizard holds a spell, the Rogue a bow and daggers, the Knight a sword and shield. Press Esc there to choose.",
      "And do try the Wardrobe. A wizard should look like one.",
    ],
  },
  dumbledore: {
    name: "Professor Dumbledore",
    look: L({ hat: "starry", robe: "storm", skin: "fair", hair: "long", hairColor: "white", face: "calm", features: ["beard", "mustache"], acc: "spectacles", outfit: "archmage" }),
    says: {
      eat: "Before we begin, a few words. Those were them.",
      work: "Come in, come in. I find I think best when I ought to be asleep. Lemon drop?",
      rest: "I come out here for the view. And because nobody brings me parchment to sign.",
      sleep: "Mm... socks... thick, woolen... how kind...",
    },
    lines: [
      "The Chronicle, on the plaza, remembers everything you've done here. I just make sure nobody spills tea on it.",
      "I'm minding the Headmaster's chair for a friend. Vale went into the storm to find where it begins. Six trials lead after him.",
      "Two of them end in something that won't let you pass. The bridge has its golem, and the eye has its wraith.",
      "Click to cast at them. Dodge what they throw. Jump the shockwaves. You get three hearts, so don't spend them all at once.",
    ],
  },
  snape: {
    name: "Professor Snape",
    look: L({ hat: "none", robe: "midnight", skin: "porcelain", hair: "long", hairColor: "black", face: "fierce", outfit: "cloak" }),
    says: {
      teach: "You're late. Sit down, and stop breathing on the cauldrons.",
      eat: "I am eating. Go away.",
      patrol: "Out of bed. How very predictable.",
      sleep: "I am awake. I am always awake.",
    },
    lines: [
      "Don't touch the green one. Or the pink one. In fact, don't touch anything.",
      "A good brew takes patience. A great one takes a student who is somewhere else.",
      "The health potions in the arena are mine. You may stop thanking me.",
    ],
  },
  flitwick: {
    name: "Professor Flitwick",
    look: L({ hat: "tall", robe: "storm", skin: "fair", hair: "curly", hairColor: "white", face: "grin", features: ["mustache"], acc: "spectacles", outfit: "scholar" }),
    size: 0.7,
    at: {
      choir: "And from the top! Toads, a little less feeling this time, please.",
    },
    says: {
      teach: "Wands out, everyone! Ah, a visitor. Find a seat, and mind the feathers.",
      eat: "Would you pass the potatoes? I can't quite see where they are.",
      sleep: "Mm... swish... and... flick...",
    },
    lines: [
      "Charms! Swish, then flick. The other way round and you'll be scraping the desk off the ceiling. I speak from experience. So does the ceiling.",
      "Everything in this castle has a charm on it somewhere. The stairs. The candles. My cushions.",
      "The wall upstairs? What wall? Oh, THAT wall. I needed the lavatory very badly once, walked up and down in front of it, and, well. It provided.",
    ],
  },
  sprout: {
    name: "Professor Sprout",
    look: L({ hat: "classic", robe: "emerald", skin: "tan", hair: "curly", hairColor: "silver", face: "grin", features: ["blush"], outfit: "tunic" }),
    says: {
      teach: "Gloves on! Even you. Especially you.",
      eat: "I grew those sprouts. No, no relation.",
      sleep: "Zzz... needs more dragon dung...",
    },
    lines: [
      "Mind the ferns, I only just got them to stop biting.",
      "The trial portals are inside the academy, in the Hall of Trials. Each one you clear opens a bit more of the grounds.",
      "Some of the trials ask more of you than jumping now. Keep your eyes open for glowing things, and listen to anyone you meet in there.",
      "Level up enough and you'll learn to jump twice in the air. Handy on my roof, too.",
    ],
  },
  moody: {
    name: "Mad-Eye Moody",
    look: L({ hat: "none", robe: "ember", skin: "tan", hair: "wavy", hairColor: "silver", face: "fierce", features: ["scar", "stubble"], acc: "eyepatch", outfit: "traveler" }),
    says: {
      patrol: "CONSTANT VIGILANCE! Saw you coming from behind. I see everyone coming from behind.",
      eat: "I only drink from my own flask. You should ask yourself why you don't.",
      sleep: "One eye's asleep. The other one's looking at you.",
    },
    lines: [
      "Looking for a fight? The arena portal's right there.",
      "Watch the ground in there. Lava burns, the void swallows, and green pads will throw you sky-high.",
      "Blue pads are teleporters. Step on one and you're across the arena before anyone can blink.",
      "Bored of wizards? Press Esc in the arena and add monsters. Slimes, wolves, golems, and fire imps that throw fire from a distance. They hunt everyone, bots included.",
    ],
  },
  lupin: {
    name: "Professor Lupin",
    look: L({ hat: "none", robe: "ember", skin: "fair", hair: "short", hairColor: "sandy", face: "smile", features: ["mustache", "scar"], outfit: "traveler" }),
    says: {
      teach: "Come in, come in. Wands out, books away. You'll want both hands.",
      work: "I'm only checking the locks. Something in the lounge's wardrobe has been answering back.",
      eat: "Chocolate? It helps. It nearly always helps.",
      sleep: "Hm? Is it... no. No, it isn't full. Good night.",
    },
    lines: [
      "What are you afraid of? You needn't tell me. But have a think about how it would look in roller skates.",
      "There's a boggart in the wardrobe in the teachers' lounge. Nobody has seen what it really looks like. When there's nobody there to frighten, how would you?",
      "In the arena, keep moving and keep something back. The ones who lose are the ones who throw everything at the first shadow.",
      "The dragon? She was called Mabel. She was very old, and much nicer than she looks.",
    ],
  },
  sinistra: {
    name: "Professor Sinistra",
    look: L({ hat: "starry", robe: "midnight", skin: "deep", hair: "bun", hairColor: "black", face: "calm", acc: "earrings", outfit: "gown" }),
    says: {
      teach: "Quietly, please. Find your telescope. If it's pointing at a dormitory, it's pointing the wrong way.",
      sleep: "...wake me when it's dark...",
      eat: "Good morning. Yes, I know what time it is.",
      work: "If the cloud holds off, we'll have Jupiter tonight, and all her moons.",
    },
    lines: [
      "The whole castle tells the time by a clock. I only have to look up.",
      "The moon rises over the lake and goes down behind the Great Hall. Stay up for it once. You can sleep in History.",
      "There's a steady stair at the north end of the wing. It goes all the way up here, and it stays where it is. My students keep forgetting, and arrive late by the other ones.",
    ],
  },
  trelawney: {
    name: "Professor Trelawney",
    look: L({ hat: "none", robe: "crimson", skin: "fair", hair: "curly", hairColor: "sandy", face: "surprised", acc: "spectacles", outfit: "wrap" }),
    says: {
      teach: "Broaden your minds, my dears! Look beyond! And do mind the blue cups, I'm rather attached to the blue ones.",
      rest: "I knew you would come. I didn't know when. But I knew.",
      eat: "I don't often come down among you all. It clouds the Inner Eye. Is that sherry?",
      sleep: "...the one with the power... approaches the biscuits...",
    },
    lines: [
      "You have an aura of... stairs. A great many stairs. Both behind you, and before.",
      "Give me your cup. Oh. Oh, my dear. You have... a hat. Beware of a man with a pumpkin.",
      "The crystal by my chair is a very old one. Look into it if you must. It has never been wrong, only early.",
    ],
  },
  vector: {
    name: "Professor Vector",
    look: L({ hat: "tall", robe: "crimson", skin: "olive", hair: "slick", hairColor: "black", face: "calm", outfit: "scholar" }),
    says: {
      teach: "Show your working. The universe always does.",
      eat: "Four sandwiches, three teachers. This is precisely how it starts.",
      work: "Sit, if you're quiet. I'm in the middle of a seven.",
      sleep: "...carry the one...",
    },
    lines: [
      "Nine trials, six portals, eight secrets, one of you. I make that twenty-four. Which is a day. Do get on.",
      "Sixty-four riddles on Ravenclaw's door. If you meet one a day, you'll have seen them all by the spring. If you're unlucky, by Tuesday.",
      "The Grand Staircase keeps strict time, you know. Everybody blames the stairs, and nobody counts.",
    ],
  },
  babbling: {
    name: "Professor Babbling",
    look: L({ hat: "classic", robe: "frost", skin: "bronze", hair: "braids", hairColor: "silver", face: "grin", acc: "spectacles", outfit: "scholar" }),
    says: {
      teach: "Translate the second line, somebody. SILENTLY. We all remember last week.",
      eat: "Is it Thursday? I had it as Tuesday, but I was reading it upside down.",
      work: "This one's new. Well. It's three thousand years old. New to me.",
      sleep: "...ehwaz... no... eihwaz...",
    },
    lines: [
      "These stones came out of the ground when they dug the dungeons. They were facing down. We did wonder about that afterwards.",
      "One says \"beware\". One says \"soup\". The big one says the same as the door to Ravenclaw's tower, only more rudely.",
      "The four runes in the Spiral Spire have an order. Listen to the Archivist, and don't tell him I said he was right.",
    ],
  },
  burbage: {
    name: "Professor Burbage",
    look: L({ hat: "none", robe: "gold", skin: "light", hair: "bob", hairColor: "blonde", face: "smile", features: ["blush"], acc: "earrings", outfit: "tunic" }),
    says: {
      teach: "And THIS, everyone, is a plug. No, dear, we don't know what it's plugging.",
      eat: "I brought a toaster in once. It's in the infirmary now. It's making a good recovery.",
      work: "Would you hold this? If it hums, let go.",
      sleep: "...press one... for...",
    },
    lines: [
      "Muggles manage without any of it, you know. No wands, no owls, no moving stairs. They go up a whole building in a cupboard.",
      "The telephone's quite safe. Nobody has ever answered. I leave a message every Friday.",
      "Arthur Weasley sent me the bicycle. He's asked if I've got it to fly yet. I hadn't liked to tell him.",
    ],
  },
  hooch: {
    name: "Madam Hooch",
    look: L({ hat: "none", robe: "ivory", skin: "light", hair: "spiky", hairColor: "silver", face: "fierce", acc: "goggles", outfit: "duelist", broom: "nimbus" }),
    at: {
      staff: "I'm off duty. If somebody's fallen off something, tell Poppy.",
    },
    says: {
      teach: "Eyes on the players, not on me! That's how you get a Bludger in the ear.",
      sleep: "...foul... that was a foul...",
      eat: "Eat light if you're flying after. I shan't say it twice.",
    },
    lines: [
      "Stick your hand out over your broom and say \"up\". Or press B. B is quicker.",
      "Ditchquid's played through the pitch portal. Three hoops, two teams, and no hard feelings until I blow the whistle.",
      "Off a broom you fall. On a broom you also fall, but further. Hold on.",
    ],
  },
  hagrid: {
    name: "Rubeus Hagrid",
    look: L({ hat: "none", robe: "ember", skin: "tan", hair: "curly", hairColor: "black", face: "grin", features: ["beard", "mustache"], outfit: "winter", body: "giant" }),
    size: 1.9,
    says: {
      eat: "Pull up a bench! I'd offer yeh one o' my rock cakes, but I've on'y got the one tooth-breaker left.",
      sleep: "*a snore that rattles the pumpkins*",
      walk: "Can' stop, there's summat needs feedin'. I shouldn' have said that.",
    },
    lines: [
      "Alrigh' there? Mind the willow. It thumps. Nothin' personal, it was planted in a bad mood.",
      "There's a knot on its trunk, low down, on the south side. Press that an' it goes quiet as a lamb. Don' ask me what's inside. I never said there was an inside.",
      "The Hushed Wood's off limits. Tha's official. The path starts behind the Great Hall. Tha's jus' information.",
      "The big pumpkin's called Gerald. He's not fer eatin'.",
    ],
  },
  slughorn: {
    name: "Professor Slughorn",
    look: L({ hat: "none", robe: "gold", skin: "rosy", hair: "short", hairColor: "blonde", face: "grin", features: ["mustache", "blush"], outfit: "scholar" }),
    says: {
      eat: "Come in, come in! There's always a chair for somebody who's going to be SOMEBODY. Are you?",
      work: "Every one of these photographs sends me something at Christmas. That one sends season tickets.",
      sleep: "*You could have sworn there was only an armchair here a moment ago.*",
    },
    lines: [
      "The little gold cauldron? Felix Felicis, my dear. Liquid luck. Look all you like. Lick nothing.",
      "I never forget a talented student. I do, now and then, forget the other kind.",
      "Crystallized pineapple, if you're wondering what to bring. And no, the answer to whatever Tom Ri... whatever ANYBODY asked me about, is no.",
    ],
  },
  lockhart: {
    name: "Professor Lockhart",
    look: L({ hat: "none", robe: "frost", skin: "light", hair: "wavy", hairColor: "blonde", face: "grin", features: ["blush"], outfit: "duelist" }),
    says: {
      teach: "Watch closely! I once held off nine trolls with just this wrist. The wand was elsewhere.",
      work: "Fan mail. One reads every letter. Well, one reads the adjectives.",
      rest: "Do you see how the light catches one, just here? It isn't an accident.",
      eat: "I only eat on the left side. The right is my good side.",
      sleep: "...no, no, make it out to... your sister... two L's...",
    },
    lines: [
      "Order of Merlin, Third Class, and five times winner of Witch Weekly's Most-Charming-Smile Award. But I don't talk about that.",
      "The portraits? All my own idea. They do my hair when I'm out. You'll find the curlers if you come early.",
      "A dog with three heads? In MY corridor? I'd deal with it at once, of course, only I've a chapter to finish. Do tell me what it's like.",
    ],
  },
  umbridge: {
    name: "Professor Umbridge",
    look: L({ hat: "none", robe: "crimson", skin: "rosy", hair: "curly", hairColor: "brown", face: "smile", features: ["blush"], acc: "earrings", outfit: "wrap" }),
    size: 0.9,
    says: {
      patrol: "*Hem, hem.* And WHERE is your permission to be standing here?",
      work: "Do sit. No, not on the pink one.",
      eat: "Three sugars. One must be sweet, mustn't one?",
      sleep: "*One of the kittens on the wall holds a paw to its lips.*",
    },
    lines: [
      "Things at this school are so much better than you think they are. That's an order.",
      "I'm told there is something behind the last door on this floor. I've written a decree about it. It hasn't helped.",
      "The Headmaster's gargoyle will not let me up. I've told it who I am. It LAUGHED.",
    ],
  },
  filch: {
    name: "Mr. Filch, Caretaker",
    look: L({ hat: "none", robe: "storm", skin: "porcelain", hair: "long", hairColor: "silver", face: "fierce", features: ["stubble"], outfit: "traveler" }),
    says: {
      patrol: "Student out of bed! ...Oh. You're allowed, are you? We'll see about that.",
      work: "Every one of 'em's in these drawers. Every muddy boot since 1973. The twins have got a cabinet of their own.",
      eat: "I'm watching the door. Somebody has to watch the door.",
      sleep: "Mrs. Norris... get 'em, my sweet...",
    },
    lines: [
      "Wiped your feet, did you? No. Of course you didn't.",
      "Eight ways through this castle that aren't on any plan, and I'll find every one of 'em. Eight! Somebody even drew a map. It's by the fountain, and it's not staying there.",
      "One's behind a book. One's behind a rug on a wall. And the fruit in the larder corridor GIGGLES, and nobody will tell me why.",
      "The kitchens? Below. The library? Above. Students? Everywhere.",
    ],
  },
  pince: {
    name: "Madam Pince",
    look: L({ hat: "tall", robe: "midnight", skin: "light", hair: "bun", hairColor: "black", face: "calm", acc: "spectacles", outfit: "scholar" }),
    says: {
      eat: "I have left the books alone with a prefect. I shall be quick.",
      sleep: "...overdue... all of them... overdue...",
    },
    lines: [
      "Shh. This is a library.",
      "Every book here was written by a wizard who thought they were very clever. Most of them were right.",
      "The Restricted Section is restricted. The grille is not a suggestion, and the chained book stays chained.",
      "If you want to know who's best at what, the Hall of Champions is next door. Loudly next door.",
    ],
  },
  pomfrey: {
    name: "Madam Pomfrey",
    look: L({ hat: "classic", robe: "ivory", skin: "fair", hair: "bun", hairColor: "silver", face: "calm", outfit: "robe" }),
    says: {
      eat: "I give it ten minutes before somebody chokes on a chicken leg.",
      sleep: "Hm? Who's bleeding?",
    },
    lines: [
      "Sit. Open. Say \"ah\". Now, where did you fall from?",
      "The stairs again. It's always the stairs. When they start to swing, stand still and hold the rail. It isn't difficult.",
      "Lie down for an hour and don't touch the screens. No, you may not have the pink one. The pink one is for Professor Snape.",
    ],
  },
  molly: {
    name: "Mrs. Weasley",
    look: L({ hat: "none", robe: "crimson", skin: "rosy", hair: "wavy", hairColor: "ginger", face: "grin", features: ["blush", "freckles"], outfit: "wrap" }),
    says: {
      sleep: "I'm only sitting down for a minute, dear. The bread's in.",
    },
    lines: [
      "You tickled the pear! Bless you, we never get visitors. Sit, sit. Eat something. You're all elbows.",
      "Every one of these tables stands right under one of the tables upstairs. We lay the feast down here, and up it goes. Professor Flitwick did it, and he won't say how.",
      "There's a door in the corner there that goes up behind the teachers' table. The Headmaster used to come down it at midnight for cheese.",
      "If you see Fred and George, tell them I know. They'll know what I know.",
    ],
  },
  dobby: {
    name: "Dobby",
    look: L({ hat: "none", robe: "ivory", skin: "sylvan", hair: "bald", face: "surprised", outfit: "wrap" }),
    size: 0.6,
    says: {
      sleep: "Dobby is... zzz... a free... elf...",
      rest: "Dobby has a bed! With a quilt! Dobby is lying on it AND under it!",
    },
    lines: [
      "Dobby is a free elf! Dobby has a sock!",
      "A visitor in the kitchens! Dobby must iron his hands for not hearing the pear. No? Dobby will not iron his hands!",
      "Dobby is hoping Harry Potter is eating his vegetables.",
    ],
  },
  winky: {
    name: "Winky",
    look: L({ hat: "none", robe: "frost", skin: "caramel", hair: "bald", face: "sleepy", acc: "earrings", outfit: "wrap" }),
    size: 0.6,
    says: {
      sleep: "*hic*",
    },
    lines: [
      "Winky is a good elf. Winky is scrubbing this pot since Tuesday.",
      "You is not telling anyone Winky was sitting down.",
      "Winky is sleeping in the bunk by the cupboard. Winky is not used to pillows. Winky is hugging it.",
    ],
  },
  kreacher: {
    name: "Kreacher",
    look: L({ hat: "none", robe: "storm", skin: "olive", hair: "bald", face: "fierce", outfit: "wrap" }),
    size: 0.6,
    says: {
      sleep: "...filth... zzz... on the good tapestry...",
    },
    lines: [
      "Kreacher lives to serve. Kreacher did not say who.",
      "More feet. Muddy feet, on Kreacher's clean floor, oh, if my mistress could see it.",
    ],
  },
  // ---- The ghosts ----
  binns: {
    name: "Professor Binns",
    look: L({ hat: "none", robe: "ivory", skin: "porcelain", hair: "bald", hairColor: "white", face: "sleepy", features: ["mustache"], acc: "round", outfit: "scholar" }),
    ghost: true,
    says: {
      teach: "...which brings us to the autumn of 1612, in which, once again, there was a riot...",
      rest: "I nodded off in front of this fire one evening, and got up the next morning to teach. I forgot to bring my body. Nobody has mentioned it.",
    },
    lines: [
      "Questions? In all my years nobody has ever had a question. Goodness. No. No, I'm afraid I don't take them.",
      "The goblin riots have sixty-seven parts. We are on the forty-first. We have been on the forty-first since the roof was mended.",
      "Is there anybody in the room? I never look up. It only encourages them.",
    ],
  },
  nick: {
    name: "Nearly Headless Nick",
    look: L({ hat: "none", robe: "ivory", skin: "porcelain", hair: "ponytail", hairColor: "white", face: "calm", features: ["mustache"], outfit: "archmage" }),
    ghost: true,
    lines: [
      "Ah! A living one. Sir Nicholas, late of this castle. NEARLY headless, and I'll thank you not to ask how one can be nearly.",
      "Do help yourself to the pie. I can't, and somebody ought to.",
      "Ever notice how the teachers get to the high table before anyone else? They don't all come in by the doors. Look for the tapestry, at the back, and walk as if it weren't there. That's how I do it with all the walls.",
    ],
  },
  cadogan: {
    name: "Sir Cadogan",
    look: L({ hat: "none", robe: "ivory", skin: "porcelain", hair: "short", hairColor: "white", face: "fierce", features: ["mustache"], outfit: "battlemage" }),
    ghost: true,
    lines: [
      "After you, brave companion! No, really. I've been about to charge in for two hundred and six years.",
      "They say there's a way across the pit that you can't see until you're standing on it. A true knight likes to see things first.",
      "Then the flames. The trick, I'm told, is not to stop in front of them. I stopped in front of the door.",
      "And at the end you leap into the fire. On purpose! The lion says it's never dropped anyone who jumped. Only the ones who fell.",
      "Come out on the balcony when you're up there, would you? And wave. I'll feel I had a part in it.",
    ],
  },
  greylady: {
    name: "The Grey Lady",
    look: L({ hat: "none", robe: "ivory", skin: "porcelain", hair: "long", hairColor: "white", face: "calm", outfit: "gown" }),
    ghost: true,
    lines: [
      "You're looking for Ravenclaw's door. Everyone pauses, just before it.",
      "It has no keyhole, because a key can be stolen. It asks a riddle, because an answer has to be your own.",
      "Get it wrong and it will only give you a hint. Get it wrong again and it finds you another. It isn't cruel. It likes company.",
      "And if someone else answers, slip in after them. That's a kind of wit too.",
    ],
  },
  baron: {
    name: "The Bloody Baron",
    look: L({ hat: "none", robe: "storm", skin: "porcelain", hair: "long", hairColor: "silver", face: "fierce", features: ["beard"], outfit: "cloak" }),
    ghost: true,
    lines: [
      "They locked me in a cell down here in the winter of the great flood. The door was open by spring. I had got used to it.",
      "That dripping? That's the lake. It's right above the dungeons. And beside them. I shouldn't think about it.",
      "Something swims past their windows, in the green room. Long. It was here before the castle, and it looks in. I believe it's lonely.",
      "There used to be something behind that wall, older than all of this. I can hear it at night. It goes round by the pipes now.",
    ],
  },
  myrtle: {
    name: "Moaning Myrtle",
    look: S("frost", { skin: "porcelain", hair: "pigtails", hairColor: "white", face: "sleepy", acc: "round" }),
    ghost: true,
    at: {
      "ghost.sinks": "Nobody ever comes in here. They hold their noses and walk faster. Well, YOU'VE come in. What do you want?",
    },
    lines: [
      "It was in that very cubicle. I'd gone in to cry, and I heard somebody come in, talking. Hissing, really. So I opened the door to tell them to go away. And then I died.",
      "All I remember is a pair of great big yellow eyes. If I'd looked at the floor, I'd have been late for Potions, and that's all.",
      "That tap there has never worked. There's a tiny snake scratched on the side of it. Go on, whisper to it. Everybody does what they like in here.",
      "If you die down there, you're welcome to share my toilet.",
      "It hates the pillars, you know. It can't see round them. I float down sometimes, to look. It isn't as if it can do it to me twice.",
    ],
  },
  // ---- Gryffindor ----
  harry: {
    name: "Harry Potter",
    look: S("crimson", { hair: "spiky", hairColor: "black", acc: "round", features: ["scar"] }),
    at: {
      defence: "This is the best lesson we've ever had. We get to hit things. Well. Laugh at things.",
    },
    says: {
      eat: "Treacle tart. Don't tell anyone where you found it.",
      learn: "Shh. Snape's looking for a reason.",
      fly: "Seen the Snitch? No? Me neither.",
      sleep: "...no... not the cupboard...",
    },
    lines: [
      "Hi. Yeah, that's really where it is. Everyone looks.",
      "If you want a proper view of the castle, take a broom up. Press B out here.",
      "Something's going on with the Slytherins. Ron says I say that every year.",
    ],
  },
  ron: {
    name: "Ron Weasley",
    look: S("crimson", { hair: "short", hairColor: "ginger", face: "grin", features: ["freckles"] }),
    at: {
      defence: "Mine's going to be a spider. I know it's going to be a spider. Can I go last?",
    },
    says: {
      eat: "Mmf. Thish ish brilliant. Have you tried the chicken?",
      learn: "What did he say? Did you write it down? Did Hermione?",
      sleep: "Zzz... tap-dancing... make them stop...",
      rest: "Knight to E5. Go on, it's only a bit violent.",
    },
    lines: [
      "Bloody hell, you made me jump.",
      "I was on the Grand Staircase when it moved. I've missed Charms. Again.",
      "There are spiders in the cellars. I'm not saying don't go. I'm saying I'm not going.",
    ],
  },
  hermione: {
    name: "Hermione Granger",
    look: S("crimson", { hair: "wavy", hairColor: "chestnut", face: "calm" }),
    at: {
      arithmancy: "Arithmancy's wonderful. It's like Divination, except that it works.",
      runes: "I came straight from Arithmancy. Don't ask how I fit everything in. No, really. Don't ask.",
    },
    says: {
      learn: "It's swish AND flick. Oh, do pay attention.",
      read: "I'm just checking something. I've been just checking something since lunch.",
      eat: "I can't stay, I've got to get to the library.",
      sleep: "...it's Levi-O-sa...",
    },
    lines: [
      "Honestly, am I the only person who's read the start-of-term notices?",
      "Ravenclaw's door asks you a riddle. There are sixty-four of them. I'm on fifty-one.",
      "The third trial's guardian throws boulders in a straight line. Step sideways. It's not complicated.",
    ],
  },
  neville: {
    name: "Neville Longbottom",
    look: S("crimson", { hair: "short", hairColor: "brown", face: "surprised", features: ["blush"] }),
    at: {
      defence: "Professor Lupin asked what I'm most afraid of. I looked at Professor Snape's door for quite a while.",
    },
    says: {
      learn: "I think mine's meant to be a different color.",
      work: "Look at this one! It's got teeth! Isn't it lovely?",
      eat: "Gran sent me a Howler. I'm going to eat quickly.",
      sleep: "...Trevor...",
    },
    lines: [
      "Have you seen a toad? He answers to Trevor. Well. He doesn't answer.",
      "I stood outside the lion's door for an hour, and then I just jumped. It caught me.",
      "The plants in the greenhouse don't mind if you forget things.",
    ],
  },
  ginny: {
    name: "Ginny Weasley",
    look: S("crimson", { hair: "long", hairColor: "ginger", face: "smirk", features: ["freckles"] }),
    at: {
      history: "Poke me if I start snoring. Poke Michael now.",
    },
    says: {
      fly: "Catch me if you can!",
      eat: "Pass the pumpkin juice before Ron sees it.",
      sleep: "I will hex you.",
    },
    lines: [
      "I've got six brothers. The arena doesn't scare me.",
      "The trick with the willow is to keep changing direction. Or be faster than Ron.",
      "Fred and George are up to something. That's not a warning, it's just the time of day.",
    ],
  },
  seamus: {
    name: "Seamus Finnigan",
    look: S("crimson", { hair: "buzz", hairColor: "sandy", face: "grin", features: ["freckles"] }),
    at: {
      defence: "He said nothing in here can be blown up. I'd say that's a challenge.",
    },
    says: {
      learn: "Stand back a bit. No, a bit more.",
      eat: "I'm going to turn this water into rum. Watch.",
      sleep: "Zzz... boom... zzz...",
    },
    lines: [
      "D'you smell burning? It wasn't me. It might have been me.",
      "I set the feather on fire. You're not meant to be able to set the feather on fire.",
      "If you stand on a green pad in the arena, you fly. Best day of my life.",
    ],
  },
  fred: {
    name: "Fred Weasley",
    look: S("crimson", { hair: "undercut", hairColor: "ginger", face: "grin", features: ["freckles"] }),
    says: {
      patrol: "Shh! Filch is two corridors behind. We counted.",
      fly: "Bludger! Kidding. Or am I?",
      sleep: "Definitely asleep. Both of us.",
    },
    lines: [
      "I'm George.",
      "There's a map by the fountain. We solemnly swear we've never seen it before.",
      "There's a barrel in the cellar that sounds hollow. I'm only saying.",
    ],
  },
  george: {
    name: "George Weasley",
    look: S("crimson", { hair: "undercut", hairColor: "ginger", face: "smirk", features: ["freckles"] }),
    says: {
      patrol: "You didn't see us. We didn't see you. Lovely night for it.",
      fly: "Mind your head!",
      sleep: "Definitely asleep. Him too.",
    },
    lines: [
      "I'm Fred.",
      "Fancy a toffee? No reason. Your tongue will be fine. Eventually.",
      "If you find yourself in front of a bowl of fruit, tickle the pear.",
    ],
  },
  // ---- Ravenclaw ----
  luna: {
    name: "Luna Lovegood",
    look: S("frost", { hair: "long", hairColor: "platinum", face: "surprised", acc: "earrings" }),
    at: {
      divination: "I saw a very long corridor in mine, with a door at the end. Then it was only my nose.",
      astronomy: "That one's waving. No, the one next to it.",
    },
    says: {
      eat: "I was hoping there'd be pudding.",
      work: "The pumpkins are listening. You can tell by how quiet they are.",
      learn: "My feather didn't want to go up today, so I didn't make it.",
      sleep: "*humming, fast asleep*",
    },
    lines: [
      "Hello. You've got a Wrackspurt by your left ear. Don't worry, it seems happy.",
      "The fountain crystal hums at night. I hum back. It's only polite.",
      "Somebody told me there's a whole room on the second floor that isn't there. I left my shoes in it.",
    ],
  },
  cho: {
    name: "Cho Chang",
    look: S("frost", { hair: "long", hairColor: "black", skin: "ivory" }),
    at: {
      astronomy: "You can see our tower's windows from up here. Somebody's left a candle on.",
    },
    says: {
      fly: "Keep up!",
      eat: "Early practice today. Well. Every day.",
      sleep: "Zzz...",
    },
    lines: [
      "Ravenclaw's door asked me a riddle, and I stood there till supper.",
      "The bridge up to our tower is lovely at sunset. Don't look down, though.",
      "Fancy a game of Ditchquid? We're always a Seeker short.",
    ],
  },
  padma: {
    name: "Padma Patil",
    look: S("frost", { hair: "sidebraid", hairColor: "black", skin: "bronze", face: "calm" }),
    at: {
      divination: "It's either a dog or a sheep. Parvati always gets a dog.",
    },
    says: {
      read: "Shh. Madam Pince can hear a page being dog-eared.",
      learn: "Three stirs left, one right. I think. It's gone a bit solid.",
      sleep: "Zzz...",
    },
    lines: [
      "One of the portraits winked at me. I winked back. We're friends now.",
      "The library's best corner is the one by the globe. You didn't hear it from me.",
      "Six runes, four shards, three orbs. It's all just counting, really.",
    ],
  },
  terry: {
    name: "Terry Boot",
    look: S("frost", { hair: "curly", hairColor: "brown", acc: "spectacles" }),
    at: {
      arithmancy: "I've added up my name four times. It keeps coming out as Michael.",
      astronomy: "I've been drawing Jupiter for ten minutes. It was a lamp on the wall.",
    },
    says: {
      read: "Did you know this book was written by its own bookmark?",
      learn: "Mine's bubbling. Is yours bubbling? Is it meant to be?",
      sleep: "Zzz...",
    },
    lines: [
      "Have you tried the Spiral Spire? I fell off on the second lap. Twice.",
      "The stairs in the Grand Staircase follow a pattern. I've nearly worked it out. I've nearly worked it out for a year.",
      "I heard Professor Moody let a golem into the arena on purpose.",
    ],
  },
  michael: {
    name: "Michael Corner",
    look: S("frost", { hair: "slick", hairColor: "black", face: "smirk" }),
    at: {
      history: "...zz... what? 1612. The answer's 1612.",
      astronomy: "It's freezing, it's past bedtime, and it's homework. Lovely stars, though.",
    },
    says: {
      learn: "I've got mine to hover. I can't get it to stop.",
      sleep: "Zzz...",
    },
    lines: [
      "I come out here for the quiet. It was very quiet.",
      "From the east wall you can see the whole valley. And whoever's following you.",
      "If you want to beat the hedge maze, there isn't one. Took me a week.",
    ],
  },
  // ---- Hufflepuff ----
  cedric: {
    name: "Cedric Diggory",
    look: S("gold", { hair: "wavy", hairColor: "brown", face: "smile" }),
    at: {
      transfiguration: "Mine's nearly a teapot. It's asked me to stop a couple of times.",
    },
    says: {
      fly: "Nice flying weather!",
      eat: "There's room here, if you're looking for a seat.",
      sleep: "Zzz...",
    },
    lines: [
      "Good luck in the trials. I mean it. It's more fun when everyone's got a chance.",
      "Look after whoever's behind you, and you'll be surprised who's looking after you.",
      "Our tower's open to everyone. The door's round the back. Come in and come up.",
    ],
  },
  hannah: {
    name: "Hannah Abbott",
    look: S("gold", { hair: "pigtails", hairColor: "blonde", features: ["blush"] }),
    at: {
      transfiguration: "It just looked at me. Teapots shouldn't look at you.",
      choir: "Aaaah... sorry, I'm holding a note. The toad's holding it better.",
    },
    says: {
      rest: "Sit down, the fire's lovely.",
      learn: "I'm allergic to this one. I'm allergic to most of them.",
      sleep: "Zzz...",
    },
    lines: [
      "I got sorted first. It's all been downhill since, but nicely.",
      "The Wardrobe has a hooded cloak now. Very mysterious. Very me.",
      "I took a wrong turn in the cellars and somebody gave me a sandwich.",
    ],
  },
  susan: {
    name: "Susan Bones",
    look: S("gold", { hair: "braids", hairColor: "auburn", face: "calm" }),
    at: {
      transfiguration: "Mine pours! It pours pond water, but it pours.",
      choir: "We're the altos. The toads are the basses. Nobody's allowed to say who's better.",
    },
    says: {
      rest: "We were just talking about you. Nicely!",
      learn: "Has anyone got a spare eyebrow?",
      sleep: "Zzz...",
    },
    lines: [
      "My aunt says always read the notices. There's one on the owl lectern in the Great Hall.",
      "Don't go near the big willow. It hits.",
      "Don't tell anyone, but I'm scared of the slimes.",
    ],
  },
  justin: {
    name: "Justin Finch-Fletchley",
    look: S("gold", { hair: "curly", hairColor: "sandy", face: "surprised" }),
    at: {
      transfiguration: "Mine's walked off. With the lid on.",
      muggles: "I grew up with all of this. I'm getting a D.",
    },
    says: {
      work: "It bit me. Is it supposed to bite me?",
      sleep: "Zzz...",
    },
    lines: [
      "I was down for Eton, you know. Fewer dragons there, one presumes.",
      "I tried to join the Slytherins' queue. It wasn't a queue. It was a snake.",
      "I nearly got into the Slytherin dungeon. Then I sneezed.",
    ],
  },
  ernie: {
    name: "Ernie Macmillan",
    look: S("gold", { hair: "short", hairColor: "blonde", face: "calm", features: ["blush"] }),
    at: {
      transfiguration: "A teapot is a serious responsibility.",
      muggles: "Fascinating. They put their pictures in a box, and then nobody's allowed to leave the room.",
    },
    says: {
      work: "Firm hand, that's the thing with ferns. Ow.",
      sleep: "Zzz...",
    },
    lines: [
      "I study eight hours a day. Nine, if you count worrying.",
      "They say the Slytherin common room is under the lake, and something swims past the windows.",
      "Somebody said the Headmaster's still out there in the storm. I don't hold with rumors. But he is.",
    ],
  },
  // ---- Slytherin ----
  draco: {
    name: "Draco Malfoy",
    look: S("emerald", { hair: "slick", hairColor: "platinum", skin: "porcelain", face: "smirk" }),
    says: {
      eat: "The food was better at the Manor. The company was better at the Manor.",
      learn: "Professor Snape says mine is perfect. Naturally.",
      fly: "Scared, Potter?",
      sleep: "...my father... will hear...",
    },
    lines: [
      "Do you know who my father is?",
      "The arena's for people who need the practice. I go to be seen.",
      "Potter's only fast because he's got nothing in his head to weigh him down.",
    ],
  },
  crabbe: {
    name: "Vincent Crabbe",
    look: S("emerald", { hair: "buzz", hairColor: "brown", face: "fierce" }),
    size: 1.08,
    says: {
      eat: "Mine.",
      learn: "Is this one food?",
      sleep: "Zzz... cake...",
    },
    lines: [
      "What.",
      "Draco's not here. If he is here, he's not here.",
      "We're not looking for the kitchens. Goyle's looking for the kitchens.",
    ],
  },
  goyle: {
    name: "Gregory Goyle",
    look: S("emerald", { hair: "short", hairColor: "black", face: "sleepy" }),
    size: 1.1,
    says: {
      eat: "You going to finish that?",
      learn: "I drank it. Was I not meant to drink it?",
      sleep: "Zzz... cake...",
    },
    lines: [
      "Uh.",
      "This painting keeps giggling. I don't get it.",
      "I found a cupcake floating in a corridor once. I ate it. Best day of my life, till I woke up in the cupboard.",
    ],
  },
  pansy: {
    name: "Pansy Parkinson, Prefect",
    look: S("emerald", { hair: "bob", hairColor: "black", face: "smirk", acc: "earrings" }),
    at: {
      history: "I'm not asleep. I'm not listening, either.",
    },
    says: {
      eat: "This seat's taken. They all are.",
      sleep: "If you're not Draco, get out.",
    },
    lines: [
      "Looking for the handle to our common room? Everyone does. There isn't one. There's no password either, so you can stop muttering.",
      "Stand on the ring, in front of the wall. Then do nothing at all. It'll come down and look at you.",
      "It lunges. It always lunges. It has never bitten anybody, but it does so love to see them jump. Move a foot, and it starts again.",
      "If you're one of ours, it knows you, and gets bored sooner. The rest of you get the full performance.",
      "I've watched a whole Ditchquid team fail this, one after another. Loudest people in the castle.",
    ],
  },
  blaise: {
    name: "Blaise Zabini",
    look: S("emerald", { hair: "buzz", hairColor: "black", skin: "deep", face: "calm" }),
    at: {
      history: "Best bed in the castle, this desk.",
    },
    says: {
      read: "I'm only holding the book so that nobody talks to me.",
      learn: "Wake me if it explodes.",
      sleep: "Zzz...",
    },
    lines: [
      "I'm not lost. I simply don't care where I am.",
      "The view from our windows? Fish, mostly. One of them's a good deal more than a fish.",
      "Patience gets you into our common room. Money gets you the good sofa.",
    ],
  },
  millicent: {
    name: "Millicent Bulstrode",
    look: S("emerald", { hair: "bob", hairColor: "brown", face: "fierce" }),
    at: {
      muggles: "I'm only here for the bit about cats.",
    },
    says: {
      read: "It's about cats. So what?",
      learn: "I turned mine to stone. It counts.",
      sleep: "Zzz...",
    },
    lines: [
      "Arena. You. Me. Later.",
      "I got the serpent to blink first. Ask anyone.",
      "My cat's better company than most of this castle.",
    ],
  },

  // ---- Always in the Great Hall ----
  rosalind: {
    name: "Rosalind Thackeray",
    look: S("crimson", { hair: "ringlets", hairColor: "copper", skin: "fair", face: "grin", features: ["freckles"], shape: "heart" }),
    says: {
      eat: "I'm not greedy. I'm thorough. That's my fourth pie.",
    },
    lines: [
      "I haven't left this table since Tuesday. Nobody has noticed.",
      "The ceiling's better than any window. Look up some time.",
      "If the gravy boat moves, let it. It knows where it's going.",
    ],
  },
  barnaby: {
    name: "Barnaby Quill",
    look: S("crimson", { hair: "tousled", hairColor: "brown", skin: "dark", face: "smile", shape: "square" }),
    says: {
      eat: "Pass the potatoes? No, the other potatoes. The good ones.",
    },
    lines: [
      "I'm guarding these seats. From whom? I haven't decided.",
      "I tried counting the candles. They swap places when you blink.",
      "Rosalind says one more pudding. Rosalind always says that.",
    ],
  },
  imogen: {
    name: "Imogen Farrow",
    look: S("crimson", { hair: "pixie", hairColor: "black", skin: "olive", face: "smirk", acc: "earrings", shape: "narrow" }),
    says: {
      eat: "I only came in for toast. That was breakfast. Yesterday.",
    },
    lines: [
      "I write down everyone who trips on that step. You're not in it yet.",
      "You can hear the whole castle from here, if you chew quietly.",
      "Barnaby thinks he's guarding the table. It's adorable.",
    ],
  },
  octavia: {
    name: "Octavia Wren",
    look: S("frost", { hair: "crownbraid", hairColor: "chestnut", skin: "honey", face: "calm", acc: "round", shape: "long" }),
    says: {
      eat: "I can eat and revise at once. It's all in the elbows.",
    },
    lines: [
      "The library closes. This table doesn't.",
      "I've read this page nine times. It's a good page.",
      "Ask me anything. Except what day it is.",
    ],
  },
  lucian: {
    name: "Lucian Ashby",
    look: S("frost", { hair: "curtains", hairColor: "black", skin: "ivory", face: "sleepy", shape: "narrow" }),
    says: {
      eat: "Mm? Yes. Soup. Thank you.",
    },
    lines: [
      "I'm working out how many spoons this hall has. It's never the same twice.",
      "I had a theory about the benches. Then I sat on it.",
      "Wake me if anything interesting catches fire.",
    ],
  },
  tamsin: {
    name: "Tamsin Okoro",
    look: S("frost", { hair: "locs", hairColor: "black", skin: "deep", face: "grin", features: ["mole"], shape: "button" }),
    says: {
      eat: "Riddle for you: what's round, golden and gone? My bun. Who took it?",
    },
    lines: [
      "I collect riddles. The door upstairs is sick of me.",
      "Octavia hums when she reads. Don't tell her.",
      "The owls know which table drops the most crumbs.",
    ],
  },
  wilfred: {
    name: "Wilfred Muddle",
    look: S("gold", { hair: "curly", hairColor: "sandy", skin: "rosy", face: "grin", features: ["blush", "freckles"], shape: "round" }),
    says: {
      eat: "Sit, sit! There's plenty. There's always plenty.",
    },
    lines: [
      "If you're ever hungry, sit by us. If you're ever sad, same.",
      "I knitted half of this jumper. You can tell which half.",
      "I've saved you a roll. I save everyone a roll.",
    ],
  },
  clementine: {
    name: "Clementine Marsh",
    look: S("gold", { hair: "crownbraid", hairColor: "blonde", skin: "peach", face: "smile", shape: "heart" }),
    says: {
      eat: "Try the jam. I had a word with the strawberries myself.",
    },
    lines: [
      "The flowers in my hair are real. They like the candlelight.",
      "Somebody has to keep the bench warm for the others.",
      "Wilfred gives away his rolls and then eats mine.",
    ],
  },
  jasper: {
    name: "Jasper Nettle",
    look: S("gold", { hair: "tousled", hairColor: "auburn", skin: "tan", face: "surprised", acc: "spectacles", shape: "long" }),
    says: {
      eat: "Was that fork always there? It was looking at me.",
    },
    lines: [
      "I went to my dormitory once. It was very quiet. I came back.",
      "Fourteen kinds of cheese! Fourteen! And nobody told me!",
      "Don't sit too near the end. That's where the draft lives.",
    ],
  },
  evander: {
    name: "Evander Blackwood",
    look: S("emerald", { hair: "curtains", hairColor: "platinum", skin: "bronze", face: "smirk", shape: "strong" }),
    says: {
      eat: "The trick is to arrive before the food and leave after the gossip.",
    },
    lines: [
      "Everything worth knowing gets said at dinner. So I stay.",
      "I have three secrets for sale. One of them's yours.",
      "Our table is the quietest. That should worry you.",
    ],
  },
  sabine: {
    name: "Sabine Thornbury",
    look: S("emerald", { hair: "ringlets", hairColor: "black", skin: "porcelain", face: "calm", features: ["mole"], shape: "heart" }),
    says: {
      eat: "One does not gobble. One dines.",
    },
    lines: [
      "I'm waiting for someone to say something clever. It's been hours.",
      "Stand up straight. The tapestries are watching.",
      "Evander sells secrets. I give away the wrong ones.",
    ],
  },
  magnus: {
    name: "Magnus Vole",
    look: S("emerald", { hair: "pixie", hairColor: "auburn", skin: "caramel", face: "fierce", features: ["scar"], shape: "square" }),
    says: {
      eat: "That's my chop. That one, too.",
    },
    lines: [
      "The scar? A pudding. A very hot pudding. I won.",
      "I'm in training. For what? For dessert.",
      "You can sit there. Not there. There.",
    ],
  },

  // ---- Always in their common rooms ----
  phoebe: {
    name: "Phoebe Larkspur",
    look: S("crimson", { hair: "braids", hairColor: "black", skin: "mahogany", face: "calm", acc: "round", shape: "button" }),
    says: {
      learn: "Three feet of parchment on trolls. I'm on inch four.",
      read: "Shh. Someone's about to be eaten. In the book.",
      sleep: "Zzz... inch five...",
    },
    lines: [
      "This is my table. It's got my ink on it, so that's official.",
      "The fire's best after ten, when the loud ones go up.",
      "If you can leap into a lion, you can finish an essay. That's what I tell myself.",
    ],
  },
  corwin: {
    name: "Corwin Hale",
    look: S("crimson", { hair: "undercut", hairColor: "sandy", skin: "tan", face: "grin", features: ["stubble"], shape: "strong" }),
    says: {
      read: "Somebody's written the ending on page one. Monsters.",
    },
    lines: [
      "I came for one book. The shelf had other ideas.",
      "Mind the lion. He's stone, but he's proud.",
      "Odette's telling me a ghost story. It's about homework.",
    ],
  },
  odette: {
    name: "Odette Finch",
    look: S("crimson", { hair: "pixie", hairColor: "auburn", skin: "rosy", face: "smirk", features: ["freckles"], shape: "heart" }),
    says: {
      read: "Chapter nine: the goblin did it. Oh, sorry, were you reading this?",
    },
    lines: [
      "You jumped the whole way in? I went on my backside. Still counts.",
      "Corwin's scared of the top shelf. Ask him why.",
      "Stay a while. The fire tells better stories than I do.",
    ],
  },
  isolde: {
    name: "Isolde Penrose",
    look: S("frost", { hair: "halfup", hairColor: "platinum", skin: "fair", face: "calm", shape: "narrow" }),
    says: {
      rest: "Hush. He's about to make a mistake. He just doesn't know it yet.",
      sleep: "Zzz... check...",
    },
    lines: [
      "This game started last winter. We're both winning.",
      "The bishop sulks if you leave him in the corner.",
      "Good answer at the door, was it? The old ones are the best.",
    ],
  },
  caspian: {
    name: "Caspian Rook",
    look: S("frost", { hair: "afro", hairColor: "black", skin: "espresso", face: "smirk", acc: "spectacles", shape: "square" }),
    says: {
      rest: "I'm not losing. I'm gathering information.",
      sleep: "Zzz... knight takes... pillow...",
    },
    lines: [
      "Yes, my name is Rook. Yes, everyone's made that joke.",
      "Isolde thinks four moves ahead. I think about supper.",
      "Watch the planets in the middle. One of them wobbles when it rains.",
    ],
  },
  linnea: {
    name: "Linnea Frost",
    look: S("frost", { hair: "sidebraid", hairColor: "white", skin: "porcelain", face: "sleepy", features: ["mole"], shape: "long" }),
    says: {
      learn: "If the moon's there, then Tuesday is... no. Start again.",
      read: "It's all footnotes. I love it.",
    },
    lines: [
      "I'm mapping the ceiling. Someone has to.",
      "You can see the whole lake from this window. I only look between chapters.",
      "I sleep on Thursdays.",
    ],
  },
  rufus: {
    name: "Rufus Applegarth",
    look: S("gold", { hair: "bob", hairColor: "chestnut", skin: "peach", face: "grin", features: ["blush"], shape: "round" }),
    says: {
      learn: "We're sharing the answers. It isn't cheating if it's kind.",
    },
    lines: [
      "Biscuit? They're from the kitchens. We know a fellow.",
      "Put your feet up. Everybody else has.",
      "The plant's called Gerald. Say hello, or he droops.",
    ],
  },
  maribel: {
    name: "Maribel Oakes",
    look: S("gold", { hair: "pigtails", hairColor: "black", skin: "caramel", face: "smile", shape: "classic" }),
    says: {
      learn: "Rufus has the first half. I have the second. Nobody has the middle.",
      read: "It says 'stir until it stops complaining'. Lovely.",
    },
    lines: [
      "I'm pressing flowers in my potions book. It improves both.",
      "If you lose something, look under the sofa. We all live there, really.",
      "It's always warm in here. I think the room likes us.",
    ],
  },
  tobias: {
    name: "Tobias Dell",
    look: S("gold", { hair: "buzz", hairColor: "brown", skin: "brown", face: "sleepy", features: ["stubble"], shape: "strong" }),
    says: {
      read: "Same page since lunch. It's a comfortable page.",
      sleep: "Zzz... five more minutes...",
    },
    lines: [
      "This is the good cushion. I'm not moving. Sorry.",
      "I was going to go outside. Then I sat down.",
      "Listen to that fire. That's the best lesson in the castle.",
    ],
  },
  lysander: {
    name: "Lysander Crane",
    look: S("emerald", { hair: "slick", hairColor: "auburn", skin: "ivory", face: "calm", acc: "monocle", shape: "long" }),
    says: {
      rest: "Your shadow is on my rook. Kindly remove it.",
    },
    lines: [
      "The pieces hadn't moved for a week. We're giving it another.",
      "You stood still long enough to get in. Most people fidget.",
      "Never play the snake. It doesn't blink, and it doesn't resign.",
    ],
  },
  ottoline: {
    name: "Ottoline Graves",
    look: S("emerald", { hair: "crownbraid", hairColor: "black", skin: "olive", face: "smirk", acc: "earrings", shape: "heart" }),
    says: {
      rest: "I've won. I'm just waiting for him to notice.",
    },
    lines: [
      "Something large went past the window just now. It waved.",
      "Green suits everyone, down here. It's the only light there is.",
      "If Mr. Nibbles is out of his tank, don't run. He enjoys that.",
    ],
  },
  silas: {
    name: "Silas Wyndham",
    look: S("emerald", { hair: "locs", hairColor: "silver", skin: "dark", face: "sleepy", shape: "narrow" }),
    says: {
      read: "Tides, mostly. You'd be surprised what's in a tide.",
      sleep: "Zzz... so many fish...",
    },
    lines: [
      "I count the fish. They've started counting me.",
      "It's quietest by this window. That's why I'm here. Hint.",
      "People pay for a sea view. We've got the inside of one.",
    ],
  },

  // ---- The trials ----
  pip: {
    name: "Pip",
    look: L({ hat: "classic", robe: "auto", skin: "light", hair: "spiky", hairColor: "ginger", face: "grin", outfit: "tunic" }),
    lines: [
      "Oh! Another first-year! I'm Pip. I've been stuck on this one for a week.",
      "The finish is sealed until you gather the three star orbs along the way. They float right over the path. Run through them.",
      "Miss one and you'll have to go back for it. Or press R and start over, like I've done about forty times.",
    ],
  },
  archivist: {
    name: "The Archivist",
    look: L({ hat: "tall", robe: "ivory", skin: "porcelain", hair: "long", hairColor: "silver", face: "calm", outfit: "archmage" }),
    lines: [
      "You climbed my spire. Few do. The way out is sealed by four runes.",
      "Listen. \"The sun wakes first. The moon chases it. The stars come out to watch. And the flame keeps the night.\"",
      "Step on them in that order. Get it wrong and they forget, and you begin again.",
    ],
  },
  mara: {
    name: "Old Mara",
    look: L({ hat: "classic", robe: "storm", skin: "olive", hair: "braids", hairColor: "white", face: "smile", features: ["freckles", "blush"], outfit: "cloak" }),
    lines: [
      "Still in one piece? Good. Past the rope, the bridge's guardian wakes. A golem, older than the academy.",
      "Click to throw bolts at it. Keep moving: its boulders fly straight, and you can jump its shockwave if you time it.",
      "Three hits and you'll be thrown back here to try again. It's slow. Be quicker.",
    ],
  },
  ash: {
    name: "Sentry Ash",
    look: L({ hat: "storm", robe: "midnight", skin: "dark", hair: "short", hairColor: "teal", face: "fierce", outfit: "battlemage" }),
    lines: [
      "Halt. The Storm Gate won't open for just anyone.",
      "Four storm shards are caught in the wind along the way. Bring them all to the gate and it will let you through.",
      "They glow blue. You can't miss them. Well. You can. People do.",
    ],
  },
  echo: {
    name: "The Echo",
    look: L({ hat: "starry", robe: "storm", skin: "porcelain", hair: "ponytail", hairColor: "violet", face: "surprised", outfit: "cloak" }),
    lines: [
      "...you... you... you came down the stair...",
      "Four runes guard the bottom. Mark it well: \"Flame first, to light the way. Then stars, to steer by. Then the moon, to rest. The sun comes last of all.\"",
      "...all... all... all...",
    ],
  },
  shade: {
    name: "The Headmaster's Shade",
    look: L({ hat: "crown", robe: "ivory", skin: "fair", hair: "long", hairColor: "silver", face: "calm", features: ["beard", "mustache"], acc: "monocle", outfit: "archmage" }),
    lines: [
      "You found me. Well, the part of me the storm let go of.",
      "The rest of me is held by the Storm Wraith, past the ring. Break it, and I can come home.",
      "It throws orbs, calls lightning where you stand, and its shockwave runs along the ground. Keep moving and keep casting.",
    ],
  },
};

// Lines for students without a name (the crowd at the Ditchquid pitch): one at random.
export const STUDENT_LINES = [
  "Have you tried the Spiral Spire? I fell off on the second lap. Twice.",
  "I heard Professor Moody let a golem into the arena on purpose.",
  "The fountain crystal hums at night. I'm sure of it.",
  "Professor McGonagall gave me extra homework for setting the hedge on fire.",
  "Somebody said the Headmaster's still out there in the storm.",
  "If you stand on a green pad in the arena, you fly. Best day of my life.",
  "The Wardrobe has a hooded cloak now. Very mysterious. Very me.",
  "Don't tell anyone, but I'm scared of the slimes.",
  "I was on the Grand Staircase when it moved. I've missed Charms. Again.",
  "One of the portraits winked at me. I winked back. We're friends now.",
  "There's a barrel in the cellar that sounds hollow. I'm only saying.",
  "Ravenclaw's door asked me a riddle, and I stood there till supper.",
  "Don't go near the big willow. It hits.",
  "I nearly got into the Slytherin dungeon. Then I sneezed.",
  "They say the Slytherin common room is under the lake, and something swims past the windows.",
  "Somebody told me there's a whole room on the second floor that isn't there.",
];

// The rest of the school, at the tables in the Great Hall.
const CLOTH = { liondor: "crimson", ravenhand: "frost", simpletonpuff: "gold", snakerins: "emerald" } as const;
for (const s of HALL_STUDENTS) NPCS[s.id] = { name: s.name, look: S(CLOTH[s.house], { ...s.look, body: s.hers ? "pupil" : undefined } as Partial<Look>), lines: s.lines, says: { sleep: "Zzz... five more minutes... zzz..." } };

// ---- Guests, staying a while: grown-ups all, and not on the staff (romance.ts) ----
// (Last, so that nobody else's face changes: see the shapes below.)
const GUESTS: Record<string, Npc> = {
  charlie: {
    name: "Charlie Weasley",
    look: L({ hat: "none", robe: "ember", skin: "peach", hair: "tousled", hairColor: "ginger", face: "grin", features: ["stubble", "freckles"], outfit: "ranger", shape: "square" }),
    at: {
      "pumpkins": "Hagrid asked me to look at his pumpkins. I do dragons. He said it's nearly the same.",
      "lookout": "Best seat in the castle. You see the weather before it sees you.",
    },
    says: {
      sleep: "...easy, girl... that's my good sleeve...",
      walk: "Walk with me! I can't stand still, it's a habit from work.",
    },
    lines: [
      "I look after dragons, in Romania. I'm here for a rest. It's very quiet. I keep checking behind me.",
      "Seven of us at home, and I'm the one with the safe job, if you ask my mother on a good day. She has had two.",
      "I was at school here, over ten years ago. The third step still bites.",
    ],
  },
  kingsley: {
    name: "Kingsley Shacklebolt",
    look: L({ hat: "none", robe: "storm", skin: "deep", hair: "bald", hairColor: "black", face: "calm", features: ["goatee"], acc: "earrings", outfit: "traveler", shape: "strong" }),
    at: {
      "cloister": "Seven hundred years of footsteps have worn that stone. I find it restful.",
      "court": "I'm told I'm off duty. I'm only looking. It happens by itself.",
    },
    says: {
      sleep: "...minuted... and adjourned...",
      walk: "Do join me. I walk slowly on purpose.",
    },
    lines: [
      "I catch dark wizards for the Ministry. This week I'm a guest, and the most dangerous thing I've met is the marmalade.",
      "People think courage is loud. In my experience it mostly speaks in a low voice.",
      "I was offered a tour of the castle. Three staircases disagreed about it.",
    ],
  },
  hestia: {
    name: "Hestia Jones",
    look: L({ hat: "none", robe: "emerald", skin: "rosy", hair: "wavy", hairColor: "black", face: "smile", features: ["blush"], outfit: "duelist", shape: "heart" }),
    at: {
      "pitch": "I'm not racing anybody. I'm only sitting here, and winning in my head.",
      "duel": "Ooh, nice footwork! Sorry. I promised not to shout.",
      "library": "Whisper! I've already been shushed twice, and once was for my shoes.",
    },
    says: {
      sleep: "...second place... but look at the hat...",
      walk: "Come along! I know a shortcut. It's longer, but there's a window.",
    },
    lines: [
      "I guard people for a living. Mostly from doors they were told not to open.",
      "I'm from Wales. We've got more castles than umbrellas, and we need the umbrellas.",
      "The Headmaster lets me stay till the thaw. I said there isn't any snow, and he said exactly.",
    ],
  },
  rosmerta: {
    name: "Madam Rosmerta",
    look: L({ hat: "none", robe: "crimson", skin: "fair", hair: "curly", hairColor: "blonde", face: "smirk", features: ["mole"], acc: "earrings", outfit: "gown", shape: "round" }),
    at: {
      "kitchen": "Molly's showing me her crumble. I'm showing her how to throw out a troll. It's a fair swap.",
      "plaza": "Sitting down! In daylight! If my regulars could see me.",
    },
    says: {
      sleep: "...last orders, my loves...",
      walk: "Mind your backs! Oh, listen to me. I'm not even carrying a tray.",
    },
    lines: [
      "I keep the Three Broomsticks, down in the village. The roof's being mended, so I'm on holiday. My first in twenty years.",
      "You can tell everything about people by how they give back a glass.",
      "The house-elves won't let me wash up. I dried one spoon, and there were tears.",
    ],
  },
};
Object.assign(NPCS, GUESTS);

// Whoever has a girl's or a woman's build.
const HERS = `mcgonagall sprout sinistra trelawney vector babbling burbage hooch umbridge pince pomfrey molly hestia rosmerta greylady myrtle
  hermione ginny luna cho padma hannah susan pansy millicent
  rosalind imogen octavia tamsin clementine sabine phoebe odette isolde linnea maribel ottoline mara echo`;
for (const id of HERS.split(/\s+/)) {
  const { look } = NPCS[id];
  look.body = UNIFORMS.includes(look.outfit) || id === "myrtle" || id === "echo" ? "pupil" : "girl";
}

// No two faces quite alike: whoever has no shape of their own above gets one by
// their place in the list.
for (const [i, npc] of Object.values(NPCS).entries()) if (npc.look.shape === "classic") npc.look.shape = SHAPES[(i * 3) % SHAPES.length];

// What they call where they're going.
const PLACES: [string, string][] = [
  ["hall.", "the Great Hall"],
  ["high.", "the Great Hall"],
  ["potions.", "Potions, down in the dungeons"],
  ["charms.", "Charms"],
  ["defence.", "Defence Against the Dark Arts"],
  ["transfiguration.", "Transfiguration"],
  ["history.", "History of Magic"],
  ["runes.", "Ancient Runes"],
  ["arithmancy.", "Arithmancy"],
  ["muggles.", "Muggle Studies"],
  ["choir.", "choir practice"],
  ["divination.", "Divination, all the way up on the roof"],
  ["astronomy.", "the astronomers' roof"],
  ["staff.", "the teachers' lounge"],
  ["library.", "the library"],
  ["greenhouse.", "the greenhouse"],
  ["elves.", "bed. We has beds now"],
  ["pitch.", "the broom pitch"],
  ["pumpkins", "Hagrid's pumpkin patch"],
  ["duel.", "a lesson with Professor Moody"],
  ["lounge.", "the common room upstairs"],
  ["lookout.", "the east wall, for the view"],
  ["plaza.", "the plaza"],
  ["court.", "the courtyard"],
  ["infirmary", "the infirmary"],
  ["office.", "the Headmaster's office"],
  ["champions", "the Hall of Champions"],
  ["liondor.", "Gryffindor's tower"],
  ["ravenhand.", "Ravenclaw's tower"],
  ["simpletonpuff.", "Hufflepuff's tower"],
  ["snakerins.", "the dungeons"],
];
export function onMyWay(spot: string): string | null {
  const place = PLACES.find(([start]) => spot.startsWith(start))?.[1];
  return place ? `Can't stop long, I'm on my way to ${place}.` : null;
}
