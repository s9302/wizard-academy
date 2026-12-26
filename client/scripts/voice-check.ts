// Is there a recording of everything anybody can say, and does everybody have
// a voice of their own?   node client/scripts/voice-check.ts
// (Something missing: node client/scripts/voices.ts, see the README.)

import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { CAST } from "./voiceCast.ts";
import { voiceLines } from "./voiceLines.ts";

const dir = join(import.meta.dirname, "../public/audio/voice");
const lines = voiceLines();
const files = new Set(readdirSync(dir));
const wrong: string[] = [];
for (const l of lines) {
  if (!CAST[l.who]) wrong.push(`${l.who} has no voice`);
  if (!files.has(`${l.file}.mp3`)) wrong.push(`not recorded: ${l.who}: ${l.line}`);
  // (40 kbit/s: 5000 bytes a second. Nobody says 25 letters in one, or takes a second for each.)
  else {
    const seconds = statSync(join(dir, `${l.file}.mp3`)).size / 5000;
    if (seconds < 0.25 || seconds < l.line.length / 25 || seconds > 7 + l.line.length / 4) wrong.push(`${seconds.toFixed(1)} s is odd for ${l.who}: ${l.line}`);
  }
}
const wanted = new Set(lines.map((l) => `${l.file}.mp3`));
for (const f of files) if (!wanted.has(f)) wrong.push(`nobody says ${f}`);
const voices = new Map<string, string>();
for (const [who, v] of Object.entries(CAST)) {
  const same = voices.get(JSON.stringify(v));
  if (same) wrong.push(`${who} sounds exactly like ${same}`);
  voices.set(JSON.stringify(v), who);
}
console.log(wrong.join("\n"));
console.log(`${wrong.length ? "FAIL" : "ok"}: ${lines.length} lines, ${files.size} recordings, ${voices.size} voices, ${wrong.length} wrong`);
process.exit(wrong.length ? 1 : 0);
