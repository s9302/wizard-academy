// The riddles the bronze eagle asks at Ravenclaw's door. They live on the
// server only: the page never sees an answer, so there's nothing to look up.

export type Riddle = {
  ask: string;
  answers: string[]; // any of these will do (lower case, no "a" or "the")
  hint: string; // after a wrong answer
};

export const RIDDLES: Riddle[] = [
  { ask: "I have cities but no houses, forests but no trees, and rivers without a drop of water. What am I?", answers: ["map", "atlas", "chart"], hint: "You unfold me when you're lost." },
  { ask: "The more of them you take, the more you leave behind. What are they?", answers: ["footsteps", "steps", "footprints", "tracks", "paces"], hint: "You took a good many of them on the stairs just now." },
  { ask: "I speak without a mouth and answer without ears. Call to me across the lake and I will call back. What am I?", answers: ["echo"], hint: "I only ever repeat what I've heard." },
  { ask: "I am tall when I am young and short when I am old. What am I?", answers: ["candle", "pencil", "crayon", "chalk"], hint: "Several hundred of me hang over the Great Hall." },
  { ask: "I have two hands and a face, yet I cannot clap or smile. What am I?", answers: ["clock", "watch", "pocket watch", "grandfather clock"], hint: "I'm at work on the stair tower, night and day." },
  { ask: "I can fill this whole tower and still weigh nothing at all. What am I?", answers: ["light", "darkness", "dark", "air", "sound", "silence", "sunlight", "moonlight", "shadow", "smell", "music", "smoke", "daylight"], hint: "Open the curtains and I'm there at once." },
  { ask: "What grows wetter the more it dries?", answers: ["towel", "dishcloth", "dish towel", "cloth", "mop", "tea towel", "rag"], hint: "You reach for it after a bath." },
  { ask: "I have a neck but no head, and I wear a cork for a hat. What am I?", answers: ["bottle", "potion bottle", "vial", "flask", "phial"], hint: "The Potions Classroom, down in the dungeons, has shelves full of me." },
  { ask: "The more of me there is, the less you can see. What am I?", answers: ["darkness", "dark", "fog", "mist", "night", "smoke", "gloom"], hint: "I come every evening, and nobody invites me." },
  { ask: "I have many keys, but I cannot open this door or any other. What am I?", answers: ["piano", "organ", "keyboard", "harpsichord", "accordion", "typewriter", "music", "pipe organ", "grand piano"], hint: "Press a few of me and people may dance." },
  { ask: "Say my name and I am broken. What am I?", answers: ["silence", "quiet", "the quiet", "peace and quiet"], hint: "The librarian is very fond of me." },
  { ask: "I follow you all day long, and leave you the moment the lamps go out. What am I?", answers: ["shadow", "my shadow"], hint: "I'm always lying at your feet." },
  { ask: "I have one eye, and I see nothing with it. I leave a tail of thread behind me. What am I?", answers: ["needle", "sewing needle"], hint: "Your robes were made with me." },
  { ask: "I have a bed but never sleep, and a mouth but never eat. What am I?", answers: ["river", "stream", "brook", "creek", "riverbed"], hint: "I run all day, and I'm never out of breath." },
  { ask: "I can be cracked, made, told and played. What am I?", answers: ["joke", "jokes", "prank"], hint: "A good one ends in laughter." },
  { ask: "What goes up and never comes down again?", answers: ["age", "your age", "years"], hint: "It goes up once a year, and there may be cake." },
  { ask: "It belongs to you, yet your friends use it far more than you do. What is it?", answers: ["name", "first name"], hint: "It hangs over your head in golden letters, or white ones." },
  { ask: "I have a row of teeth but I have never bitten anyone. What am I?", answers: ["comb", "saw", "zipper", "zip", "rake", "gear", "cog", "hairbrush"], hint: "Bed-haired students should meet me before breakfast." },
  { ask: "I travel the whole world and never leave my corner. What am I?", answers: ["stamp", "postage stamp"], hint: "I ride on letters." },
  { ask: "Read me forward and I am heavy. Read me backward and I am not. What word am I?", answers: ["ton"], hint: "Three letters. The last three words of the riddle hold the backward one." },
  { ask: "Which word of five letters grows shorter when you add two more?", answers: ["short"], hint: "The answer is hiding in the question." },
  { ask: "I come once in a minute, twice in a moment, and never in a thousand years. What am I?", answers: ["m", "letter m", "em"], hint: "Don't look at the clock. Look at the words." },
  { ask: "I am in June once and in November twice, but never in May. What am I?", answers: ["e", "letter e"], hint: "Spell the months out." },
  { ask: "I have leaves but I am no tree, and a spine but no bones. What am I?", answers: ["book", "tome", "spellbook", "spell book", "books", "notebook"], hint: "This tower has more of me than of anything else." },
  { ask: "What can you catch that you can never throw?", answers: ["cold", "breath", "your breath", "flu", "fever", "sneeze", "chill"], hint: "Bless you!" },
  { ask: "What must be broken before it is of any use?", answers: ["egg", "eggs", "glow stick", "seal", "coconut", "nut"], hint: "The kitchens go through hundreds of them each morning." },
  { ask: "I am lighter than a feather, yet the strongest wizard cannot hold me for ten minutes. What am I?", answers: ["breath", "air", "your breath"], hint: "You're letting go of me right now." },
  { ask: "What is always on its way, but never arrives?", answers: ["tomorrow", "future", "the future"], hint: "It's what you say about homework." },
  { ask: "What can you keep even after you have given it to somebody?", answers: ["word", "promise", "your word", "cold", "vow", "oath"], hint: "An honest wizard never breaks it." },
  { ask: "If you have me, you want to share me. Once you share me, I am gone. What am I?", answers: ["secret"], hint: "This castle is full of me." },
  { ask: "Which room has no walls, no doors and no windows?", answers: ["mushroom", "toadstool"], hint: "Look for it in the Hushed Wood, after rain." },
  { ask: "Which building in the world has the most stories?", answers: ["library", "the library"], hint: "Not storeys. Stories." },
  { ask: "What grows bigger the more you take away from it?", answers: ["hole", "pit", "ditch", "tunnel"], hint: "Badgers are experts." },
  { ask: "Where does a circle begin?", answers: ["nowhere", "it doesnt", "it does not", "anywhere", "everywhere", "it has no beginning", "no beginning", "where it ends", "at its end", "at the end", "doesnt", "never", "with c", "c", "letter c", "it never begins"], hint: "Run your finger round one, and tell me when you find it." },
  { ask: "I fly without wings and I weep without eyes. What am I?", answers: ["cloud", "clouds", "rain cloud", "storm cloud", "raincloud"], hint: "Look up." },
  { ask: "I have a head and a tail, but nothing in between. What am I?", answers: ["coin", "penny", "galleon", "gold coin", "comet"], hint: "Flip me if you can't decide." },
  { ask: "It starts with T, it ends with T, and there is T in it. What is it?", answers: ["teapot", "tea pot"], hint: "Best with a biscuit." },
  { ask: "The poor have it, the rich need it, and if you eat it you will starve. What is it?", answers: ["nothing", "nothing at all"], hint: "It's also what you'd get for no answer." },
  { ask: "You never see me, yet I slam your doors, steal your hat and whistle at your window. What am I?", answers: ["wind", "breeze", "gale", "draft", "draught", "ghost", "poltergeist"], hint: "I'm strongest up here at the top of the tower." },
  { ask: "Feed me and I live. Give me a drink and I die. What am I?", answers: ["fire", "flame", "flames", "candle"], hint: "Logs are my favorite supper." },
  { ask: "What do you call a wand with no wizard?", answers: ["stick", "twig", "a stick", "wood", "piece of wood", "branch", "fancy stick"], hint: "Dogs would be delighted with it." },
  { ask: "What walks on four legs in the morning, on two at noon, and on three in the evening?", answers: ["man", "human", "person", "people", "humans", "human being", "humanity", "us", "we", "wizard", "me", "you", "mankind"], hint: "The day is a lifetime. The third leg is a walking stick." },
  { ask: "I am full of holes, and still I hold water. What am I?", answers: ["sponge", "cloud"], hint: "I live by the bathtub." },
  { ask: "I have thirteen hearts and not one of them beats. What am I?", answers: ["cards", "deck of cards", "pack of cards", "playing cards", "deck", "suit of hearts", "card deck", "card game"], hint: "Shuffle me." },
  { ask: "What is made to go through this door, but never comes in and never goes out?", answers: ["key", "keyhole", "key hole", "lock", "nail", "handle", "hinge"], hint: "You won't find one here. That's rather the point of me." },
  { ask: "Which is heavier: a pound of phoenix feathers, or a pound of dragon scales?", answers: ["neither", "same", "the same", "equal", "they are equal", "they weigh the same", "both", "both the same", "none", "they are the same", "same weight", "theyre equal", "theyre the same", "equally heavy", "neither one", "a pound is a pound"], hint: "A pound is a pound." },
  { ask: "How many months of the year have twenty-eight days?", answers: ["all", "all of them", "twelve", "12", "every month", "every one", "every one of them", "all twelve", "all 12", "each one", "every single one"], hint: "I didn't ask how many have only twenty-eight." },
  { ask: "How can you take one from nineteen and be left with twenty?", answers: ["roman numerals", "in roman numerals", "roman", "xix", "roman numbers", "with roman numerals", "xx", "numerals"], hint: "Write it the way an old clock would." },
  { ask: "A knight rode in on Friday, stayed three nights, and left on Friday. How?", answers: ["horse", "his horse", "horse named friday", "horse was named friday", "horse is named friday", "horse called friday", "friday is a horse", "friday was his horse", "friday is his horse", "horses name", "horses name is friday", "horses name was friday", "named his horse friday", "horse is called friday", "friday is the horse"], hint: "What was the knight sitting on?" },
  { ask: "I ask no questions, and still I am answered every day. What am I?", answers: ["door", "doorbell", "bell", "knock", "knocker", "door knocker", "telephone", "phone", "door bell", "letter", "knock at the door", "letters"], hint: "Rap, rap, rap." },
  { ask: "What can you hold in your right hand, but never in your left?", answers: ["left hand", "my left hand", "left elbow", "left arm", "left wrist", "left forearm", "left fingers", "left thumb"], hint: "It's closer than you think. Try it." },
  { ask: "I lose my head every morning, and every night I get it back. What am I?", answers: ["pillow", "bed", "cushion"], hint: "I'm soft, and I know all your dreams." },
  { ask: "I have a thumb and four fingers, and no flesh or bone. What am I?", answers: ["glove", "gloves", "mitten", "gauntlet"], hint: "Useful when handling dragon eggs." },
  { ask: "Which coat goes on best when it is wet?", answers: ["paint", "coat of paint", "varnish", "coat of varnish", "lacquer", "raincoat"], hint: "The walls wear it." },
  { ask: "Which word is spelled wrong in every dictionary?", answers: ["wrong", "wrongly", "incorrectly", "the word wrong"], hint: "I've just said it." },
  { ask: "What can jump higher than this tower?", answers: ["anything", "everything", "anyone", "everyone", "anybody", "everybody", "me", "i can", "you", "frog", "toad", "all", "towers cant jump", "tower cant jump", "a tower cant jump", "it cant jump", "anything because towers cant jump", "cat", "rabbit", "flea", "grasshopper", "kangaroo"], hint: "How high can a tower jump?" },
  { ask: "What flies all day long, and never leaves its post?", answers: ["flag", "banner", "pennant", "weathervane", "weather vane", "flags"], hint: "There's one on every roof in the castle." },
  { ask: "Take away my skin and I won't cry, but you will. What am I?", answers: ["onion", "onions"], hint: "Ask the cooks why their eyes are red." },
  { ask: "I am the beginning of the end, and the end of every place. What am I?", answers: ["e", "letter e"], hint: "Look at the letters, not at the meaning." },
  { ask: "What gets sharper the more you use it?", answers: ["mind", "brain", "wit", "your mind", "your brain", "wits", "tongue", "your wits", "intellect", "intelligence", "head", "knowledge"], hint: "You're using it now, I hope." },
  { ask: "I am taken before you ever get me, and I hang on a wall when you are gone. What am I?", answers: ["portrait", "picture", "photograph", "photo", "painting", "your picture", "your portrait"], hint: "The staircase is covered with me." },
  { ask: "What has four legs, a back and two arms, but cannot stand up by itself once you knock it over?", answers: ["chair", "armchair", "throne", "arm chair", "seat"], hint: "You could do with one after all those stairs." },
  { ask: "I turn everything around, but I never move. What am I?", answers: ["mirror", "looking glass", "reflection", "glass"], hint: "You'll find yourself in me." },
];

// Words that don't matter in an answer: "It's a map!" is as good as "map".
const FILLER = new Set(["a", "an", "the", "its", "it", "is", "are", "my", "i", "am", "think", "answer", "your", "you", "maybe", "of", "course", "um", "well", "must", "be", "was", "they", "theyre", "some", "that", "thats", "im"]);

const words = (text: string): string[] =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['\u2019`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
const bare = (list: string[]): string => list.filter((w) => !FILLER.has(w)).join(" ");
const single = (text: string): string => text.replace(/(?<=\w{3})s\b/g, "");

// The stone gargoyle at the Headmaster's stair only wants the password. He
// changes it now and then, but it's always something from the sweet shop.
export const PASSWORD: Riddle = {
  ask: "Password?",
  answers: ["sherbet lemon", "lemon drop", "lemon sherbet", "cockroach cluster", "acid pop", "fizzing whizzbee", "toffee eclair", "chocolate frog", "pumpkin pasty", "treacle tart", "sugar quill", "bertie botts every flavour beans", "every flavour beans", "pepper imp", "peppermint toad", "ice mouse", "blood lollipop", "liquorice wand", "cauldron cake", "canary cream"],
  hint: "The Headmaster has a very sweet tooth. And Mr. Filch writes everything down.",
};

// Is that the answer? Forgiving about small words, plurals and punctuation, but
// not about a list of guesses.
export function isAnswer(riddle: Riddle, text: string): boolean {
  const said = words(text);
  if (!said.length || said.length > 9) return false;
  const all = said.join(" ");
  const core = bare(said);
  return riddle.answers.some((a) => {
    const want = words(a).join(" ");
    if (want === all || want === core || bare(words(a)) === core && core !== "") return true;
    if (single(want) === single(core) && core !== "") return true;
    // "the letter m", "a big old map": the answer with a few words round it.
    return want.length > 2 && core.split(" ").length <= 4 && ` ${single(core)} `.includes(` ${single(want)} `);
  });
}
