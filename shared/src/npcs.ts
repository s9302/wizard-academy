// People you can talk to (walk up and press E): everyone who lives in the
// castle, and someone waiting in each trial with a hint. Their looks use the
// same avatar as players; their lines are plain text, shown one at a time.
// Where the castle's people are at what hour: client/src/npcs/castleLife.ts.

import type { Look } from "./unlocks.ts";

// What somebody's busy with.
export type Doing = "eat" | "learn" | "teach" | "read" | "work" | "sleep" | "fly" | "patrol" | "rest" | "walk";

// ghost: see-through, and drifts about instead of walking. size: next to a
// grown-up. says: the first thing you hear while they're busy with that.
export type Npc = { name: string; look: Look; lines: string[]; ghost?: boolean; size?: number; says?: Partial<Record<Doing, string>> };

const L = (l: Partial<Look>): Look => ({ hat: "classic", robe: "midnight", skin: "light", hair: "short", hairColor: "brown", face: "smile", features: [], acc: "none", outfit: "robe", ...l });
// A student, in the uniform and their house's color.
const S = (robe: Look["robe"], l: Partial<Look>): Look => L({ hat: "none", robe, outfit: "uniform", ...l });

export const NPCS: Record<string, Npc> = {
  // ---- The teachers, and everyone who keeps the castle running ----
  mcgonagall: {
    name: "Professor McGonagall",
    look: L({ hat: "tall", robe: "emerald", skin: "fair", hair: "bun", hairColor: "silver", face: "calm", acc: "spectacles", outfit: "scholar" }),
    says: {
      eat: "Do sit down. And use a fork.",
      sleep: "Hm? I was resting my eyes. Why are you not in bed?",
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
    },
    lines: [
      "Looking for a fight? The arena portal's right there.",
      "Watch the ground in there. Lava burns, the void swallows, and green pads will throw you sky-high.",
      "Blue pads are teleporters. Step on one and you're across the arena before anyone can blink.",
      "Bored of wizards? Press Esc in the arena and add monsters. Slimes, wolves, golems, and fire imps that throw fire from a distance. They hunt everyone, bots included.",
    ],
  },
  hooch: {
    name: "Madam Hooch",
    look: L({ hat: "none", robe: "ivory", skin: "light", hair: "spiky", hairColor: "silver", face: "fierce", acc: "goggles", outfit: "duelist" }),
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
    look: L({ hat: "none", robe: "ember", skin: "tan", hair: "curly", hairColor: "black", face: "grin", features: ["beard", "mustache"], outfit: "winter" }),
    size: 1.32,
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
  filch: {
    name: "Mr. Filch, Caretaker",
    look: L({ hat: "none", robe: "storm", skin: "porcelain", hair: "long", hairColor: "silver", face: "fierce", features: ["stubble"], outfit: "traveler" }),
    says: {
      patrol: "Student out of bed! ...Oh. You're allowed, are you? We'll see about that.",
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
      "You're looking for Ravenhand's door. Everyone pauses, just before it.",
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
      "There's an older door in there than the one you came for. Eight stone snakes look out of the wall. Seven are stone.",
    ],
  },
  // ---- Liondor ----
  harry: {
    name: "Harry Potter",
    look: S("crimson", { hair: "spiky", hairColor: "black", acc: "round", features: ["scar"] }),
    says: {
      eat: "Treacle tart. Don't tell anyone where you found it.",
      learn: "Shh. Snape's looking for a reason.",
      fly: "Seen the Snitch? No? Me neither.",
      sleep: "...no... not the cupboard...",
    },
    lines: [
      "Hi. Yeah, that's really where it is. Everyone looks.",
      "If you want a proper view of the castle, take a broom up. Press B out here.",
      "Something's going on with the Snakerins. Ron says I say that every year.",
    ],
  },
  ron: {
    name: "Ron Weasley",
    look: S("crimson", { hair: "short", hairColor: "ginger", face: "grin", features: ["freckles"] }),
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
    says: {
      learn: "It's swish AND flick. Oh, do pay attention.",
      read: "I'm just checking something. I've been just checking something since lunch.",
      eat: "I can't stay, I've got to get to the library.",
      sleep: "...it's Levi-O-sa...",
    },
    lines: [
      "Honestly, am I the only person who's read the start-of-term notices?",
      "Ravenhand's door asks you a riddle. There are sixty-four of them. I'm on fifty-one.",
      "The third trial's guardian throws boulders in a straight line. Step sideways. It's not complicated.",
    ],
  },
  neville: {
    name: "Neville Longbottom",
    look: S("crimson", { hair: "short", hairColor: "brown", face: "surprised", features: ["blush"] }),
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
  // ---- Ravenhand ----
  luna: {
    name: "Luna Lovegood",
    look: S("frost", { hair: "long", hairColor: "platinum", face: "surprised", acc: "earrings" }),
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
    says: {
      fly: "Keep up!",
      eat: "Early practice today. Well. Every day.",
      sleep: "Zzz...",
    },
    lines: [
      "Ravenhand's door asked me a riddle, and I stood there till supper.",
      "The bridge up to our tower is lovely at sunset. Don't look down, though.",
      "Fancy a game of Ditchquid? We're always a Seeker short.",
    ],
  },
  padma: {
    name: "Padma Patil",
    look: S("frost", { hair: "sidebraid", hairColor: "black", skin: "bronze", face: "calm" }),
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
  // ---- Simpletonpuff ----
  cedric: {
    name: "Cedric Diggory",
    look: S("gold", { hair: "wavy", hairColor: "brown", face: "smile" }),
    says: {
      fly: "Nice flying weather!",
      eat: "There's room here, if you're looking for a seat.",
      sleep: "Zzz...",
    },
    lines: [
      "Good luck in the trials. I mean it. It's more fun when everyone's got a chance.",
      "Look after whoever's behind you, and you'll be surprised who's looking after you.",
      "Our tower's open to everyone. Step on the yellow pad and come up.",
    ],
  },
  hannah: {
    name: "Hannah Abbott",
    look: S("gold", { hair: "pigtails", hairColor: "blonde", features: ["blush"] }),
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
    says: {
      work: "It bit me. Is it supposed to bite me?",
      sleep: "Zzz...",
    },
    lines: [
      "I was down for Eton, you know. Fewer dragons there, one presumes.",
      "I tried to join the Snakerins' queue. It wasn't a queue. It was a snake.",
      "I nearly got into the Snakerins dungeon. Then I sneezed.",
    ],
  },
  ernie: {
    name: "Ernie Macmillan",
    look: S("gold", { hair: "short", hairColor: "blonde", face: "calm", features: ["blush"] }),
    says: {
      work: "Firm hand, that's the thing with ferns. Ow.",
      sleep: "Zzz...",
    },
    lines: [
      "I study eight hours a day. Nine, if you count worrying.",
      "They say the Snakerins common room is under the lake, and something swims past the windows.",
      "Somebody said the Headmaster's still out there in the storm. I don't hold with rumors. But he is.",
    ],
  },
  // ---- Snakerins ----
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
  "Ravenhand's door asked me a riddle, and I stood there till supper.",
  "Don't go near the big willow. It hits.",
  "I nearly got into the Snakerins dungeon. Then I sneezed.",
  "They say the Snakerins common room is under the lake, and something swims past the windows.",
  "Somebody told me there's a whole room on the second floor that isn't there.",
];
