// Who says what aloud. Every line somebody in the world can say is recorded
// beforehand (client/scripts/voices.ts) and kept as a small file named after
// who says it and the words, so there's no list to keep up to date: change a
// line, run the script again, and the page finds the new recording by itself.
// A line without one is only shown, as before.

// Voices that don't belong to an entry in npcs.ts.
export const HAT = "hat"; // the Sorting Hat
export const EAGLE = "eagle"; // the knocker on Ravenclaw's door
export const GARGOYLE = "gargoyle"; // at the Headmaster's stair
export const YOU = "you"; // what you pick to say to the hat

// 53 bits of a hash (cyrb53), written in base 36: enough for a few thousand lines.
export function voiceFile(who: string, line: string): string {
  const text = `${who}|${line}`;
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

// What the doors say, besides their riddles (server/src/riddles.ts).
export const DOOR_SAYS = { ask: "Answer me this, and you may come in.", wrong: "That is not it.", other: "No. Let us try another.", no: "No." };
