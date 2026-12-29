// Every line there's a voice for: who says it, and what. (For voices.ts, which
// records them, and voice-check.ts, which sees that none are missing.)

import { HOUSE_IDS } from "../../shared/src/houses.ts";
import { WILDS } from "../../shared/src/levels/forestLife.ts";
import { NPCS, onMyWay, STUDENT_LINES } from "../../shared/src/npcs.ts";
import { QUESTS, WHERE } from "../../shared/src/quests.ts";
import { CHEEK, GROWN, HINT, PART, PART_SURE, PUPIL, PUPIL_ANSWER, SWEETHEARTS, WHEN } from "../../shared/src/romance.ts";
import { MORE, TOPICS } from "../../shared/src/talk.ts";
import { greeting, LOST_THREAD, MUTTERS, PONDERING, QUESTIONS, shouted, VERDICT, WHISPER } from "../../shared/src/sorting.ts";
import { DOOR_SAYS, EAGLE, GARGOYLE, HAT, MAGISTER, voiceFile, WHISPERS, YOU } from "../../shared/src/voices.ts";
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

  // What you can ask them, and what they answer.
  add(YOU, MORE);
  for (const topics of Object.values(TOPICS)) for (const { ask } of topics) add(YOU, ask);
  for (const [id, topics] of Object.entries(TOPICS)) for (const { answer } of topics) for (const line of answer) add(id, line);
  add(YOU, WHERE);
  for (const q of QUESTS) {
    for (const line of [q.ask, q.yes, q.give]) add(YOU, line); // (after BYE and "no" the talk is over)
    for (const line of [...q.offer, q.start, q.waiting]) add(q.from, line);
    for (const line of q.thanks) add(q.to, line);
  }

  // Sweethearts. (STAY ends the talk, so it's never heard.)
  for (const line of [GROWN, PUPIL, HINT, WHEN, CHEEK, PART, PART_SURE]) add(YOU, line);
  for (const s of SWEETHEARTS) {
    for (const line of [s.hello, s.quiz.right, ...s.quiz.wrong, s.gift.give, s.date.ask, s.date.say, s.ask, s.again, ...s.sweet.map((x) => x.say)]) add(YOU, line);
    for (const line of [s.student, PUPIL_ANSWER, s.quiz.ask, s.quiz.yes, s.quiz.no, ...s.gift.thanks, s.lost, s.when, ...s.date.lines, ...s.date.end, ...s.yes, s.taken, s.greets, ...s.sweet.flatMap((x) => x.lines), s.cheek, s.part.sure, ...s.part.lines]) add(s.id, line);
  }

  for (const line of [greeting(undefined), ...HOUSE_IDS.map(greeting), ...MUTTERS, PONDERING, LOST_THREAD, ...Object.values(VERDICT), ...HOUSE_IDS.map(shouted)]) add(HAT, line);
  for (const q of [...QUESTIONS, WHISPER]) {
    add(HAT, q.ask);
    for (const c of q.choices) add(YOU, c.text);
  }
  for (const r of RIDDLES) for (const line of [r.ask, r.hint]) add(EAGLE, line);
  for (const line of [DOOR_SAYS.ask, DOOR_SAYS.wrong, DOOR_SAYS.other]) add(EAGLE, line);
  for (const line of [PASSWORD.ask, PASSWORD.hint, DOOR_SAYS.no]) add(GARGOYLE, line);
  for (const line of [WHISPERS.wakes, ...WHISPERS.breaks, ...WHISPERS.idle.flat(), WHISPERS.won, WHISPERS.dies]) add(MAGISTER, line);
  return [...all.values()];
}
