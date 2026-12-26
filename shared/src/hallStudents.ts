// The rest of the school: students who keep the four tables in the Great Hall
// full from one end to the other. Each has a name, a face and a seat of their
// own; what they say is shared out between them. (npcs.ts turns them into
// people, client/src/npcs/castleLife.ts gives them their day.)

import { FACES, HAIR_COLORS, SHAPES } from "./appearance.ts";
import type { HouseId } from "./houses.ts";

// Seats: n(orth) or s(outh) side of the table, 0 at the doors, 21 by the teachers.
// They sit in twos and threes with gaps between them, the way people do. The
// gaps in the middle belong to those who come and go.
const TABLES: Record<HouseId, string> = {
  liondor: `n0 Alfie Marchbank|s0 Bronte Oakhurst|s1 Desmond Pike|n3 Fenella Craig|n6 Gideon Marsh|s6 Harriet Bellweather|n7 Idris Calloway|n13 Juno Sparrow|s13 Kit Hathersage|
    n16 Leopold Tansy|s18 Marigold Finch|n18 Nikhil Rao|n19 Orla Redfern|s20 Percival Stoat|n21 Quentin Harrow|s21 Ruby Ellery`,
  ravenhand: `n0 Ada Winterbourne|s0 Benedict Lowe|s2 Celestine Moreau|n2 Dorian Pell|n3 Esme Hollis|s4 Felix Ambrose|n9 Greta Sund|s10 Hugo Vance|n10 Ines Cardoso|
    s15 Jonah Whitlock|n15 Keiko Arden|n17 Lorcan Shaw|s18 Mirabel Stone|s19 Noor Aziz|n20 Oswin Tate|s21 Petra Lindqvist`,
  simpletonpuff: `n0 Amos Butterfield|n1 Beatrix Plum|s1 Colin Thistlewood|s5 Daisy Hobbs|n6 Edmund Barley|s6 Flora Honeycutt|n8 Gus Tolliver|s9 Hattie Crumb|
    n16 Ivo Bramble|s16 Josie Meadows|s17 Kwame Osei|n18 Lottie Figg|n20 Monty Dale|s20 Nell Appleby|s21 Otis Penhallow`,
  snakerins: `n1 Araminta Sharpe|s1 Balthazar Crowe|s2 Cressida Vane|n3 Damien Holt|n4 Elspeth Grimshaw|s4 Florian Nightshade|s12 Genevieve Locke|n12 Hadrian Moss|n13 Isadora Quince|
    s14 Jarvis Thorne|n15 Katya Morozova|s15 Leander Black|n19 Morwenna Slate|s19 Nathaniel Croft|n21 Ophelia Drake`,
};

// (Whoever's name is in here wears their hair like this; the others anyhow.)
const HERS = ["long", "ponytail", "bun", "braids", "bob", "wavy", "halfup", "pigtails", "sidebraid", "crownbraid", "ringlets", "pixie", "curly"] as const;
const HIS = ["short", "tousled", "curtains", "curly", "undercut", "spiky", "slick", "buzz", "locs", "afro", "short", "wavy"] as const;
const GIRLS = "Bronte Fenella Harriet Juno Marigold Orla Ruby Ada Celestine Esme Greta Ines Keiko Mirabel Noor Petra Beatrix Daisy Flora Hattie Josie Lottie Nell Araminta Cressida Elspeth Genevieve Isadora Katya Morwenna Ophelia".split(" ");
const SKIN = ["fair", "light", "deep", "rosy", "olive", "peach", "brown", "ivory", "honey", "dark", "tan", "porcelain", "bronze", "golden", "chestnut", "caramel"] as const;
const DARK = ["olive", "brown", "dark", "deep", "bronze", "chestnut", "caramel", "honey"];

const LINES = [
  "Is this seat taken? It is now. Budge up.",
  "I've had nothing but toast for three days. It's an experiment.",
  "My pudding just refilled itself. I only blinked.",
  "One of the candles dripped on my essay. I'm calling it a seal.",
  "Somebody at the far end keeps humming. I think it's the pie.",
  "I sat down for a minute at breakfast. What day is it?",
  "The benches get longer when more people come. Nobody ever sees it happen.",
  "I'm saving this seat. I've forgotten who for.",
  "If an owl lands in your soup, you have to finish the soup. It's tradition.",
  "They say the kitchens are right under our feet. That explains the warm floor.",
  "I heard the house-elves have got a room of their own now. With socks in it.",
  "Professor Flitwick needs three cushions to see over that table. I've counted.",
  "It rained on the ceiling yesterday. I still put my hood up.",
  "I swapped my homework for a sausage. No regrets.",
  "Never sit where the bench wobbles. That's where the custard goes.",
  "My gran sent a howler. It was mostly about vests.",
  "You look like you've been in the forest. There's a leaf in your hair.",
  "Shh. I'm nearly at the end of the chapter.",
  "I've got Potions next. This might be my last meal.",
  "Try the pumpkin juice. No, the OTHER jug. That one bites.",
  "They moved the staircase again. I came in through a window.",
  "Which fork is for the peas? Which fork is for anything?",
  "Madam Pince threw me out of the library for breathing. So I read here.",
  "That suit of armor in the hall winked at me. I've been here ever since.",
  "I can do a spell that butters toast. It also butters the table.",
  "Have you been sorted yet? The hat told me I had cold ears.",
  "We're playing a game: whoever looks up at the ceiling first, loses. You lost.",
  "I counted the stars up there. Two of them are new.",
];
const OWN: Record<HouseId, string[]> = {
  liondor: ["We jumped into the fire to get to bed last night. As you do.", "Fred and George sold me this biscuit. I'm not going to eat it.", "Harry's practicing again. If we lose to Slytherin I'm moving to Hufflepuff.", "I dared him to touch the willow. He's in the infirmary."],
  ravenhand: ["Our door asked me what comes after everything. I was late for supper.", "Luna says there's something living in the gravy. She's usually right.", "I'm revising. For next year.", "I worked out how many beans are in that bowl. Ask me. Please ask me."],
  simpletonpuff: ["We're the closest to the kitchens. That's all I'll say.", "Have some of mine. There's plenty. There's always plenty.", "Cedric showed me how to fly without screaming. I still scream.", "Our common room smells of bread. I may never leave school."],
  snakerins: ["Draco says his father built this table. His father did not build this table.", "You have to stand very still at our door. I once stood there for an hour. It was a coat rack.", "The squid tapped on my window again. I think it wants toast.", "We're not plotting. This is just how we sit."],
};

export type HallStudent = { id: string; name: string; house: HouseId; seat: string; hers: boolean; look: { hair: string; hairColor: string; skin: string; face: string; features: string[]; acc: string; shape: string }; lines: string[] };

const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length];
export const HALL_STUDENTS: HallStudent[] = [];
for (const [house, table] of Object.entries(TABLES) as [HouseId, string][]) {
  for (const [k, entry] of table.split("|").entries()) {
    const i = HALL_STUDENTS.length;
    const [seat, ...rest] = entry.trim().split(" ");
    const name = rest.join(" ");
    const skin = pick(SKIN, i * 7 + 3);
    const hers = GIRLS.includes(rest[0]);
    HALL_STUDENTS.push({
      id: `${house}.${seat}`,
      name,
      house,
      seat: `hall.${house}.${seat}`,
      hers,
      look: {
        hair: pick<string>(hers ? HERS : HIS, i * 5 + k),
        hairColor: DARK.includes(skin) ? pick(["black", "brown", "black", "chestnut"], i) : pick(HAIR_COLORS.filter((c) => ["black", "brown", "chestnut", "auburn", "ginger", "blonde", "sandy", "copper"].includes(c)), i * 3 + k),
        skin,
        face: pick(FACES.filter((f) => f !== "wink" && f !== "fierce"), i * 5 + 1),
        features: i % 5 === 1 && !DARK.includes(skin) ? ["freckles"] : i % 7 === 3 ? ["blush"] : i % 11 === 4 ? ["mole"] : [],
        acc: i % 6 === 2 ? "round" : i % 9 === 5 ? "spectacles" : "none",
        shape: pick(SHAPES, i * 3 + 1),
      },
      lines: [pick(OWN[house], k), pick(LINES, i * 5), pick(LINES, i * 5 + 13)].sort((a, b) => ((a.length + i) % 7) - ((b.length + i) % 7)),
    });
  }
}
