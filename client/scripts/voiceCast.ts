// Who sounds like what. Nobody here imitates an actor: every voice is mixed
// from the stock voices that come with Kokoro (the "recipe": how much of each),
// read in British English, then made faster, slower, higher or lower.
//
//   v("george 6 lewis 4", { pace: 0.9, pitch: 0.95, fx: "ghost" })

import { HALL_STUDENTS } from "../../shared/src/hallStudents.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import { WILDS } from "../../shared/src/levels/forestLife.ts";
import { EAGLE, GARGOYLE, HAT, MAGISTER, YOU } from "../../shared/src/voices.ts";

// fx: ghost (an empty hall round them), echo, stone (two of them at once),
// bronze (it rings), whisper (all breath, right in your ear).
export type Voice = { mix: [name: string, much: number][]; pace: number; pitch: number; fx?: "ghost" | "echo" | "stone" | "bronze" | "whisper" };

// Where each stock voice is in voices.bin.
export const STOCK: Record<string, number> = {
  alloy: 0, aoede: 1, bella: 2, heart: 3, jessica: 4, kore: 5, nicole: 6, nova: 7, river: 8, sarah: 9, sky: 10,
  adam: 11, echo: 12, eric: 13, fenrir: 14, liam: 15, michael: 16, onyx: 17, puck: 18, santa: 19,
  alice: 20, emma: 21, isabella: 22, lily: 23, daniel: 24, fable: 25, george: 26, lewis: 27,
};

function v(recipe: string, more: Partial<Omit<Voice, "mix">> = {}): Voice {
  const parts = recipe.split(" ");
  const mix: Voice["mix"] = [];
  for (let i = 0; i < parts.length; i += 2) {
    if (!(parts[i] in STOCK)) throw new Error(`no voice called ${parts[i]}`);
    mix.push([parts[i], Number(parts[i + 1])]);
  }
  return { mix, pace: 1, pitch: 1, ...more };
}

export const CAST: Record<string, Voice> = {
  // ---- The teachers, and everyone who keeps the castle running ----
  mcgonagall: v("emma 7 alice 3", { pace: 0.95, pitch: 0.93 }),
  dumbledore: v("george 6 lewis 4", { pace: 0.84, pitch: 0.93 }),
  snape: v("lewis 6 onyx 4", { pace: 0.78, pitch: 0.95 }),
  flitwick: v("fable 7 puck 3", { pace: 1.06, pitch: 1.2 }),
  sprout: v("isabella 5 bella 5", { pace: 1, pitch: 0.95 }),
  moody: v("daniel 4 santa 3 onyx 3", { pace: 1.02, pitch: 0.86 }),
  lupin: v("daniel 6 michael 4", { pace: 0.9 }),
  sinistra: v("isabella 4 kore 6", { pace: 0.88, pitch: 0.94 }),
  trelawney: v("lily 5 nicole 3 alice 2", { pace: 0.84, pitch: 1.05 }),
  vector: v("alice 6 sarah 4", { pace: 1.05, pitch: 0.97 }),
  babbling: v("emma 4 aoede 6", { pace: 1.08 }),
  burbage: v("isabella 6 heart 4", { pace: 1, pitch: 1.02 }),
  hooch: v("alice 5 alloy 5", { pace: 1.1, pitch: 0.92 }),
  hagrid: v("santa 3 daniel 4 fenrir 3", { pace: 0.94, pitch: 0.8 }),
  slughorn: v("george 5 fable 5", { pace: 0.94, pitch: 0.9 }),
  lockhart: v("fable 6 eric 4", { pace: 1.03, pitch: 1.03 }),
  umbridge: v("lily 6 emma 4", { pace: 0.9, pitch: 1.12 }),
  filch: v("lewis 5 santa 5", { pace: 0.97, pitch: 1.02 }),
  pince: v("alice 7 nicole 3", { pace: 0.92 }),
  pomfrey: v("emma 5 sarah 5", { pace: 1.05, pitch: 0.98 }),
  molly: v("isabella 5 emma 2 bella 3", { pace: 1.08, pitch: 0.97 }),
  dobby: v("fable 5 puck 5", { pace: 1.02, pitch: 1.36 }),
  winky: v("lily 6 sky 4", { pace: 0.96, pitch: 1.34 }),
  kreacher: v("lewis 5 santa 5", { pace: 0.86, pitch: 1.18 }),
  charlie: v("daniel 5 puck 5", { pace: 0.98, pitch: 0.97 }),
  kingsley: v("onyx 6 george 4", { pace: 0.86, pitch: 0.92 }),
  hestia: v("alice 4 heart 6", { pace: 1.06, pitch: 1.01 }),
  rosmerta: v("isabella 5 alloy 5", { pace: 0.98, pitch: 0.95 }),
  // ---- The ghosts ----
  binns: v("george 7 daniel 3", { pace: 0.74, pitch: 0.97, fx: "ghost" }),
  nick: v("fable 5 george 5", { pace: 0.93, fx: "ghost" }),
  cadogan: v("daniel 5 fenrir 5", { pace: 1.08, fx: "ghost" }),
  greylady: v("isabella 5 nicole 5", { pace: 0.82, fx: "ghost" }),
  baron: v("lewis 4 onyx 6", { pace: 0.8, pitch: 0.86, fx: "ghost" }),
  myrtle: v("lily 7 jessica 3", { pace: 0.92, pitch: 1.18, fx: "ghost" }),
  // ---- Gryffindor ----
  harry: v("daniel 5 liam 5", { pitch: 1.07 }),
  ron: v("fable 3 puck 4 daniel 3", { pace: 1.04, pitch: 1.05 }),
  hermione: v("emma 5 heart 5", { pace: 1.12, pitch: 1.08 }),
  neville: v("george 5 liam 5", { pace: 0.92, pitch: 1.1 }),
  ginny: v("alice 4 bella 6", { pace: 1.06, pitch: 1.07 }),
  seamus: v("fable 4 fenrir 6", { pace: 1.1, pitch: 1.09 }),
  fred: v("puck 5 lewis 5", { pace: 1.08, pitch: 1.06 }),
  george: v("puck 6 lewis 4", { pace: 1.06, pitch: 1.05 }), // (nearly the same: even their mother mixes them up)
  // ---- Ravenclaw ----
  luna: v("lily 4 nicole 2 heart 4", { pace: 0.83, pitch: 1.1 }),
  cho: v("isabella 4 sky 6", { pace: 1.02, pitch: 1.07 }),
  padma: v("emma 4 kore 6", { pace: 0.98, pitch: 1.07 }),
  terry: v("george 4 echo 6", { pace: 1.05, pitch: 1.09 }),
  michael: v("lewis 4 michael 6", { pitch: 1.06 }),
  // ---- Hufflepuff ----
  cedric: v("george 4 michael 3 daniel 3", { pace: 0.98, pitch: 1.02 }),
  hannah: v("isabella 4 jessica 6", { pace: 1.02, pitch: 1.1 }),
  susan: v("alice 4 river 6", { pitch: 1.08 }),
  justin: v("fable 8 echo 2", { pace: 1.02, pitch: 1.1 }),
  ernie: v("george 7 adam 3", { pace: 0.96, pitch: 1.08 }),
  // ---- Slytherin ----
  draco: v("fable 4 lewis 4 eric 2", { pace: 0.92, pitch: 1.09 }),
  crabbe: v("lewis 3 onyx 7", { pace: 0.86, pitch: 0.95 }),
  goyle: v("daniel 3 onyx 4 adam 3", { pace: 0.8, pitch: 0.93 }),
  pansy: v("alice 5 jessica 5", { pace: 0.98, pitch: 1.05 }),
  blaise: v("daniel 4 onyx 3 michael 3", { pace: 0.9, pitch: 1.03 }),
  millicent: v("alice 5 alloy 3 kore 2", { pace: 0.96, pitch: 0.96 }),
  // ---- The trials ----
  pip: v("fable 4 puck 6", { pace: 1.12, pitch: 1.16 }),
  archivist: v("george 8 lewis 2", { pace: 0.82, pitch: 0.9 }),
  mara: v("emma 6 kore 4", { pace: 0.88, pitch: 0.88 }),
  ash: v("daniel 6 fenrir 4", { pace: 0.96, pitch: 0.92 }),
  echo: v("lily 5 nicole 5", { pace: 0.82, fx: "echo" }),
  shade: v("lewis 5 george 5", { pace: 0.8, pitch: 0.9, fx: "ghost" }),
  // ---- What isn't a person ----
  [HAT]: v("santa 4 lewis 6", { pace: 0.92, pitch: 0.9 }),
  [EAGLE]: v("isabella 6 alice 4", { pace: 0.84, pitch: 0.96, fx: "bronze" }),
  [GARGOYLE]: v("onyx 6 lewis 4", { pace: 0.84, pitch: 0.76, fx: "stone" }),
  [MAGISTER]: v("lewis 5 nicole 3 george 2", { pace: 0.8, pitch: 0.93, fx: "whisper" }),
  [YOU]: v("heart 4 liam 3 emma 3", { pace: 1, pitch: 1.04 }),
};

// The forest's, by name.
const WOOD: Record<string, Voice> = {
  Firenze: v("daniel 4 george 3 michael 3", { pace: 0.82, pitch: 0.96 }),
  Bane: v("onyx 6 daniel 4", { pace: 0.92, pitch: 0.86 }),
  Ronan: v("lewis 6 george 4", { pace: 0.8, pitch: 0.92 }),
  Magorian: v("george 5 onyx 5", { pace: 0.86, pitch: 0.88 }),
  Grawp: v("onyx 6 santa 4", { pace: 0.8, pitch: 0.77 }),
  Aragog: v("santa 4 onyx 3 lewis 3", { pace: 0.76, pitch: 0.78, fx: "stone" }),
};
for (const w of WILDS) if (w.lines) CAST[w.id] = WOOD[w.name];

// Everybody else: half a British voice, half another, and a little of their
// own in how high and how fast. No two get the same.
const HERS = new Set(["rosalind", "imogen", "octavia", "tamsin", "clementine", "sabine", "phoebe", "odette", "isolde", "linnea", "maribel", "ottoline", ...HALL_STUDENTS.filter((s) => s.hers).map((s) => s.id)]);
const GIRLS = [["emma", "isabella", "alice", "lily"], ["heart", "bella", "sarah", "sky", "nova", "aoede", "kore", "river", "jessica", "alloy"]];
const BOYS = [["fable", "george", "daniel", "lewis"], ["puck", "michael", "liam", "echo", "fenrir", "eric", "adam"]];
let [girls, boys] = [0, 0];
for (const id of [...Object.keys(NPCS), "crowd"]) {
  if (CAST[id]) continue;
  const [list, i] = HERS.has(id) ? [GIRLS, girls++] : [BOYS, boys++];
  const much = 4 + (i % 3);
  CAST[id] = v(`${list[0][i % 4]} ${much} ${list[1][(i * 3 + Math.floor(i / 20)) % list[1].length]} ${10 - much}`, { pace: 0.95 + ((i * 7) % 5) * 0.035, pitch: 1.02 + ((i * 5) % 7) * 0.018 });
}

// What's read instead of what's written.
export const SAY: [RegExp, string][] = [
  [/\b1612\b/g, "sixteen twelve"],
  [/\b1973\b/g, "nineteen seventy-three"],
  [/\bE5\b/g, "E five"],
  [/Levi-O-sa/g, "Leviosa"],
  // (Hagrid.)
  [/\bCan' /g, "Caan "],
  [/\bDon' /g, "Doan "],
  [/\bwon' /g, "woan "],
  [/\b([Jj])us'/g, "$1uss"],
  [/\bo' /g, "of "],
];
// Words that aren't in the reader's dictionary, the way they sound (in its own
// spelling: Q is the o in "go", A in "say", I in "my", W in "now"). Endings
// ('s, -s, -ed, -ing) are worked out from the word without them.
export const WORDS: Record<string, string> = {
  spellbook: "spˈɛlbˌʊk", teleporter: "tˈɛlɪpˌɔːtə", arithmancy: "əɹˈɪθmənsi", ehwaz: "ˈAwaz", eihwaz: "ˈIwaz", ditchquid: "dˈɪʧkwɪd", leviosa: "lˌɛviˈQsɑː",
  weasley: "wˈiːzli", gerald: "ʤˈɛɹəld", felix: "fˈiːlɪks", felicis: "fəlˈiːsɪs", ri: "ɹˈɪ", norris: "nˈɒɹɪs", flitwick: "flˈɪtwɪk", kreacher: "kɹˈiːʧə",
  hermione: "hɜːmˈIəni", trevor: "tɹˈɛvə", wrackspurt: "ɹˈakspɜːt", hagrid: "hˈaɡɹɪd", pince: "pˈɪns", mcgonagall: "məɡˈɒnəɡəl", cedric: "sˈɛdɹɪk",
  rosalind: "ɹˈɒzəlɪnd", octavia: "ɒktˈAviə", wilfred: "wˈɪlfɹɪd", evander: "ɪvˈandə", odette: "Qdˈɛt", corwin: "kˈɔːwɪn", rufus: "ɹˈuːfəs",
  hagger: "hˈaɡə", hermy: "hˈɜːmi", grawp: "ɡɹˈɔːp",
  norberta: "nɔːbˈɜːtə", kingsley: "kˈɪŋzli", hestia: "hˈɛstiə", rosmerta: "ɹɒzmˈɜːtə",
  shh: "ʃʃː", mmf: "ˈʌmf", thish: "ðˈɪʃ", aaaah: "ˈɑːː", "d'you": "ʤuː", "there'd": "ðˈɛːd", wetter: "wˈɛtə", heavier: "hˈɛviə",
  buckbeak: "bˈʌkbiːk", firenze: "fɪɹˈɛnzA", sinistra: "sˈɪnɪstɹə", thestral: "θˈɛstɹəl", lanternmoss: "lˈantənmɒs", bramblepup: "bɹˈambəlpʌp", popbulb: "pˈɒpbʌlb",
  "good'un": "ɡˈʊdən", "yeh'd": "jˈAd", glowin: "ɡlˈQɪn", lickin: "lˈɪkɪn", tha: "ðˈa", woan: "wˈQn",
  alrigh: "ɔːlɹˈI", nothin: "nˈʌθɪn", eatin: "ˈiːtɪn", feedin: "fˈiːdɪn", shouldn: "ʃˈʊdn", "tha's": "ðˈas", "on'y": "ˈQni", caan: "kˈɑːn", doan: "dˈQn", juss: "ʤˈʌs",
};
// Whole lines that aren't words.
export const NOISES: Record<string, string> = {
  "*a snore that rattles the pumpkins*": "<snore> <snore>",
  "*humming, fast asleep*": "<hum>",
  "*hic*": "Hic!",
  "...": "Hmm?",
};
// Stage directions that are said aloud.
export const ALOUD = /\*Hem, hem\.\*/;
