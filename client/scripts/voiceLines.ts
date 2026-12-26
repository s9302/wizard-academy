// Every line there's a voice for: who says it, and what. (For voices.ts, which
// records them, and voice-check.ts, which sees that none are missing.)

import { HOUSE_IDS } from "../../shared/src/houses.ts";
import { WILDS } from "../../shared/src/levels/forestLife.ts";
import { NPCS, onMyWay, STUDENT_LINES } from "../../shared/src/npcs.ts";
import { greeting, LOST_THREAD, MUTTERS, PONDERING, QUESTIONS, shouted, VERDICT, WHISPER } from "../../shared/src/sorting.ts";
import { DOOR_SAYS, EAGLE, GARGOYLE, HAT, voiceFile, YOU } from "../../shared/src/voices.ts";
import { PASSWORD, RIDDLES } from "../../server/src/riddles.ts";
import { TIMETABLES } from "../src/npcs/castleLife.ts";
import { NOISES } from "./voiceCast.ts";

export type Spoken = { who: string; line: string; file: string; asleep: boolean };

export function voiceLines(): Spoken[] {
  const all = new Map<string, Spoken>();
  const add = (who: string, line: string, asleep = false) => {
    if (/^\*[^*]*\*$/.test(line) && !NOISES[line]) return; // (something you see, not something they say)
    const file = voiceFile(who, line);
    const same = all.get(file);
    if (same && (same.who !== who || same.line !== line)) throw new Error(`two lines called ${file}: ${same.line} / ${line}`);
    all.set(file, { who, line, file, asleep });
  };
  for (const [id, npc] of Object.entries(NPCS)) {
    for (const line of [...npc.lines, ...Object.values(npc.at ?? {})]) add(id, line);
    for (const [doing, line] of Object.entries(npc.says ?? {})) add(id, line, doing === "sleep");
    if (npc.ghost) continue;
    const day = TIMETABLES[id] ?? [];
    if (new Set(day.map((s) => s.spot)).size > 1 && !npc.says?.walk) for (const s of day) add(id, onMyWay(s.spot) ?? npc.lines[0]);
    if (day.some((s) => s.doing === "sleep") && !npc.says?.sleep) add(id, "Zzz...", true);
  }
  STUDENT_LINES.forEach((line) => add("crowd", line));
  for (const w of WILDS) for (const line of w.lines ?? []) add(w.id, line);

  for (const line of [greeting(undefined), ...HOUSE_IDS.map(greeting), ...MUTTERS, PONDERING, LOST_THREAD, ...Object.values(VERDICT), ...HOUSE_IDS.map(shouted)]) add(HAT, line);
  for (const q of [...QUESTIONS, WHISPER]) {
    add(HAT, q.ask);
    for (const c of q.choices) add(YOU, c.text);
  }
  for (const r of RIDDLES) for (const line of [r.ask, r.hint]) add(EAGLE, line);
  for (const line of [DOOR_SAYS.ask, DOOR_SAYS.wrong, DOOR_SAYS.other]) add(EAGLE, line);
  for (const line of [PASSWORD.ask, PASSWORD.hint, DOOR_SAYS.no]) add(GARGOYLE, line);
  return [...all.values()];
}
