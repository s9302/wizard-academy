// People you can talk to (walk up and press E): teachers around the academy
// and someone waiting in each trial with a hint. Their looks use the same
// avatar as players; their lines are plain text, shown one at a time.

import type { Look } from "./unlocks.ts";

// ghost: see-through, and drifts about instead of walking.
export type Npc = { name: string; look: Look; lines: string[]; ghost?: boolean };

const L = (l: Partial<Look>): Look => ({ hat: "classic", robe: "midnight", skin: "light", hair: "short", hairColor: "brown", face: "smile", features: [], acc: "none", outfit: "robe", ...l });

export const NPCS: Record<string, Npc> = {
  // ---- The academy ----
  thistle: {
    name: "Professor Thistle",
    look: L({ hat: "tall", robe: "emerald", skin: "fair", hair: "bun", hairColor: "silver", face: "calm", acc: "spectacles", outfit: "scholar" }),
    lines: [
      "Ah, a student who actually stops to listen. Rare.",
      "The Spellbook behind me holds every spell you've earned. Arcane Bolt is honest work. Frost Shard slows. Spark Volley is rude up close.",
      "In the arena, the Wizard holds a spell, the Rogue a bow and daggers, the Knight a sword and shield. Press Esc there to choose.",
      "And do try the Wardrobe. A wizard should look like one.",
    ],
  },
  inkwell: {
    name: "Madam Inkwell",
    look: L({ hat: "starry", robe: "midnight", skin: "light", hair: "bun", hairColor: "black", face: "calm", acc: "spectacles", outfit: "scholar" }),
    lines: [
      "Shh. This is a library.",
      "Every book here was written by a wizard who thought they were very clever. Most of them were right.",
      "The Restricted Section is restricted. The grille is not a suggestion, and the chained book stays chained.",
      "If you want to know who's best at what, the Hall of Champions is next door. Loudly next door.",
    ],
  },
  vex: {
    name: "Professor Vex",
    look: L({ hat: "tall", robe: "emerald", skin: "olive", hair: "long", hairColor: "ginger", face: "smirk", acc: "none", outfit: "robe" }),
    lines: [
      "Don't touch the green one. Or the pink one. Actually, don't touch anything.",
      "A good brew takes patience. A great brew takes patience and a fire extinguisher.",
      "Health potions in the arena? Mine. You're welcome.",
    ],
  },
  bram: {
    name: "Groundskeeper Bram",
    look: L({ hat: "classic", robe: "auto", skin: "tan", hair: "curly", hairColor: "black", face: "grin", features: ["beard"], outfit: "tunic" }),
    lines: [
      "Mind the hedges, I only just trimmed 'em.",
      "The trial portals are inside the academy, in the Hall of Trials. They're the Headmaster's. Each one you clear opens a bit more of the grounds.",
      "Some of the trials ask more of you than jumping now. Keep your eyes open for glowing things, and listen to anyone you meet in there.",
      "Level up enough and you'll learn to jump twice in the air. Handy on my roof, too.",
    ],
  },
  rook: {
    name: "Captain Rook",
    look: L({ hat: "crown", robe: "crimson", skin: "brown", hair: "mohawk", hairColor: "black", face: "fierce", features: ["scar"], acc: "earrings", outfit: "battlemage" }),
    lines: [
      "Looking for a fight? The arena portal's right there.",
      "Watch the ground in there. Lava burns, the void swallows, and green pads will throw you sky-high.",
      "Blue pads are teleporters. Step on one and you're across the arena before anyone can blink.",
      "Bored of wizards? Press Esc in the arena and add monsters. Slimes, wolves, golems, and fire imps that throw fire from a distance. They hunt everyone, bots included.",
    ],
  },
  quill: {
    name: "Librarian Quill",
    look: L({ hat: "starry", robe: "ivory", skin: "deep", hair: "long", hairColor: "white", face: "calm", outfit: "archmage" }),
    lines: [
      "Shh. The Chronicle remembers everything you've done here. I just make sure nobody spills ink on it.",
      "Headmaster Vale went into the storm to find where it begins. Six trials lead after him.",
      "Two of them end in something that won't let you pass. The bridge has its golem, and the eye has its wraith.",
      "Click to cast at them. Dodge what they throw. Jump the shockwaves. You get three hearts, so don't spend them all at once.",
    ],
  },

  // ---- The rest of the castle ----
  grimble: {
    name: "Mr. Grimble, Caretaker",
    look: L({ hat: "none", robe: "auto", skin: "porcelain", hair: "long", hairColor: "silver", face: "fierce", outfit: "cloak" }),
    lines: [
      "Wiped your feet, did you? No. Of course you didn't.",
      "Eight ways through this castle that aren't on any plan, and I'll find every one of 'em. Eight! Somebody even drew a map. It's by the fountain, and it's not staying there.",
      "One's behind a book. One's behind a rug on a wall. And the fruit in the larder corridor GIGGLES, and nobody will tell me why.",
      "The kitchens? Below. The library? Above. Students? Everywhere.",
    ],
  },
  ned: {
    name: "Nearly Punctual Ned",
    look: L({ hat: "none", robe: "ivory", skin: "porcelain", hair: "ponytail", hairColor: "white", face: "calm", features: ["mustache"], outfit: "archmage" }),
    ghost: true,
    lines: [
      "Ah! A living one. Edmund, late of this castle. Very late. I missed my own funeral by three minutes.",
      "Do help yourself to the pie. I can't, and somebody ought to.",
      "Ever notice how the teachers get to the high table before anyone else? They don't come in by the doors. Look for the tapestry, at the back, and walk as if it weren't there. That's how I do it with all the walls.",
    ],
  },
  corwin: {
    name: "Sir Corwin the Nearly Brave",
    look: L({ hat: "none", robe: "ivory", skin: "porcelain", hair: "short", hairColor: "white", face: "calm", features: ["mustache"], outfit: "robe" }),
    ghost: true,
    lines: [
      "After you. No, really. I've been about to go in for two hundred and six years.",
      "They say there's a way across the pit that you can't see until you're standing on it. I find that I like to see things first.",
      "Then the flames. The trick, I'm told, is not to stop in front of them. I stopped in front of the door.",
      "And at the end you jump into the fire. On purpose! The lion says it's never dropped anyone who jumped. Only the ones who fell.",
      "Come out on the balcony when you're up there, would you? And wave. I'll feel I had a part in it.",
    ],
  },
  odette: {
    name: "The Pale Lady",
    look: L({ hat: "none", robe: "ivory", skin: "porcelain", hair: "long", hairColor: "white", face: "calm", outfit: "robe" }),
    ghost: true,
    lines: [
      "You're going up to the door. Everyone pauses here, just before.",
      "It has no keyhole, because a key can be stolen. It asks a riddle, because an answer has to be your own.",
      "Get it wrong and it will only give you a hint. Get it wrong again and it finds you another. It isn't cruel. It likes company.",
      "And if someone else answers, slip in after them. That's a kind of wit too.",
    ],
  },
  sibyl: {
    name: "Sibyl Marrow, Prefect",
    look: L({ hat: "none", robe: "emerald", skin: "olive", hair: "long", hairColor: "black", face: "smirk", acc: "earrings", outfit: "scholar" }),
    lines: [
      "Looking for the handle? Everyone does. There isn't one. There's no password either, so you can stop muttering.",
      "Stand on the ring, in front of the wall. Then do nothing at all. It'll come down and look at you.",
      "It lunges. It always lunges. It has never bitten anybody, but it does so love to see them jump. Move a foot, and it starts again.",
      "If you're one of ours, it knows you, and gets bored sooner. The rest of you get the full performance.",
      "I've watched a whole Ditchquid team fail this, one after another. Loudest people in the castle.",
    ],
  },
  baron: {
    name: "The Damp Baron",
    look: L({ hat: "none", robe: "storm", skin: "porcelain", hair: "long", hairColor: "silver", face: "fierce", features: ["beard"], outfit: "cloak" }),
    ghost: true,
    lines: [
      "They locked me in here in the winter of the great flood. The door was open by spring. I had got used to it.",
      "That dripping? That's the lake. It's right above you. And beside you. I shouldn't think about it.",
      "Something swims past their windows, in the green room. Long. It was here before the castle, and it looks in. I believe it's lonely.",
      "There's an older door in there than the one you came for. Eight stone snakes look out of the wall. Seven are stone.",
    ],
  },
  featherby: {
    name: "Professor Featherby",
    look: L({ hat: "tall", robe: "storm", skin: "fair", hair: "curly", hairColor: "white", face: "grin", features: ["mustache"], acc: "spectacles", outfit: "scholar" }),
    lines: [
      "Charms! Swish, then flick. The other way round and you'll be scraping the desk off the ceiling. I speak from experience. So does the ceiling.",
      "Everything in this castle has a charm on it somewhere. The stairs. The candles. My cushions.",
      "The wall upstairs? What wall? Oh, THAT wall. I needed the lavatory very badly once, walked up and down in front of it, and, well. It provided.",
    ],
  },
  poultice: {
    name: "Matron Poultice",
    look: L({ hat: "classic", robe: "ivory", skin: "brown", hair: "bun", hairColor: "silver", face: "calm", outfit: "robe" }),
    lines: [
      "Sit. Open. Say \"ah\". Now, where did you fall from?",
      "The stairs again. It's always the stairs. When they start to swing, stand still and hold the rail. It isn't difficult.",
      "Lie down for an hour and don't touch the screens. No, you may not have the pink one. The pink one is for Professor Vex.",
    ],
  },
  barrow: {
    name: "Barrow, Groundskeeper",
    look: L({ hat: "none", robe: "auto", skin: "tan", hair: "long", hairColor: "black", face: "grin", features: ["beard"], outfit: "tunic" }),
    lines: [
      "Alright there? Mind the willow. It thumps. Nothing personal, it was planted in a bad mood.",
      "There's a knot on its trunk, low down, on the south side. Press that and it goes quiet as a lamb. Don't ask me what's inside. I never said there was an inside.",
      "The Hushed Wood's off limits. That's official. The path starts behind the Great Hall. That's just information.",
      "The big pumpkin's called Gerald. He's not for eating.",
    ],
  },
  dumpling: {
    name: "Mrs. Dumpling, Head Cook",
    look: L({ hat: "none", robe: "auto", skin: "tan", hair: "bun", hairColor: "brown", face: "grin", features: ["blush"], outfit: "tunic" }),
    lines: [
      "You tickled the pear! Bless you, we never get visitors. Sit, sit. Eat something. You're all elbows.",
      "Every one of these tables stands right under one of the tables upstairs. We lay the feast down here, and up it goes. Don't ask me how. Professor Featherby did it, and he won't say either.",
      "There's a door in the corner there that goes up behind the teachers' table. The Headmaster used to come down it at midnight for cheese.",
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

// Lines for wandering students (chosen at random when you talk to one).
export const STUDENT_LINES = [
  "Have you tried the Spiral Spire? I fell off on the second lap. Twice.",
  "I heard Captain Rook let a golem into the arena on purpose.",
  "The fountain crystal hums at night. I'm sure of it.",
  "Professor Thistle gave me extra homework for setting the hedge on fire.",
  "Somebody said the Headmaster's still out there in the storm.",
  "If you stand on a green pad in the arena, you fly. Best day of my life.",
  "The Wardrobe has a hooded cloak now. Very mysterious. Very me.",
  "Don't tell anyone, but I'm scared of the slimes.",
  "I was on the Grand Staircase when it moved. I've missed Charms. Again.",
  "One of the portraits winked at me. I winked back. We're friends now.",
  "There's a barrel in the cellar that sounds hollow. I'm only saying.",
  "Ravenhand's door asked me a riddle, and I stood there till supper.",
  "Don't go near the big willow. It hits.",
  "I nearly got into the Snakerins dungeon. Then I sneezed.",
  "They say the Snakerins common room is under the lake, and something swims past the windows.",
  "Somebody told me there's a whole room on the second floor that isn't there.",
];
