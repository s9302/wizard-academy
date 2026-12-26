// Under the Sorting Hat: what it asks, what you say, and what it makes of you.
// (Which answers speak for which house: shared/src/sorting.ts. The server has
// the last word.)

import { HOUSES, type HouseId } from "../../../shared/src/houses.ts";
import { ASKED, question, QUESTIONS, type SortAnswer, WHISPERED } from "../../../shared/src/sorting.ts";
import { crest, el } from "./elements.ts";

export type SortingCalls = {
  says(text: string): void; // the hat opens its mouth
  send(answers: SortAnswer[]): void;
};

const PONDERS = 2600; // ms it hums and haws
const LOST = 6000; // ms without an answer from the server
const MUTTERS = ["Hmm. Interesting.", "Oh, I see. Yes.", "Plenty in here. A bit of dust, too.", "Well, well. I didn't expect that.", "Ha! That's what your sort always says.", "Now that tells me something."];
const VERDICT: Record<HouseId, string> = {
  liondor: "There's nerve in here, and not much of a brake on it.",
  snakerins: "You know what you want, and you've already worked out how to get it.",
  ravenhand: "A good mind, and it never sits still. I know just the tower.",
  simpletonpuff: "A true heart, and you share your food. They'll be glad of you.",
};

function shuffled<T>(list: T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

type Step = "greet" | "ask" | "ponder" | "lost" | "done";

export class SortingTalk {
  private calls: SortingCalls;
  private redraw: () => void;
  private step: Step = "greet";
  private mine: HouseId | undefined; // before it started
  private asked: { q: number; order: number[] }[] = []; // the questions, and how their answers are laid out
  private answers: SortAnswer[] = [];
  private mutter = "";
  private house: HouseId | null = null;
  private timer: number | undefined;

  constructor(calls: SortingCalls, redraw: () => void) {
    this.calls = calls;
    this.redraw = redraw;
  }

  begin(mine: HouseId | undefined): void {
    this.stop();
    this.mine = mine;
    this.step = "greet";
    this.calls.says(this.greeting);
  }

  // You took it off.
  stop(): void {
    window.clearTimeout(this.timer);
  }

  decided(house: HouseId): void {
    if (this.step !== "ponder" && this.step !== "lost") return;
    window.clearTimeout(this.timer);
    this.house = house;
    this.go("done");
  }

  private go(step: Step): void {
    this.step = step;
    this.redraw();
  }

  private get greeting(): string {
    return this.mine ? `Back again? I put you down as ${HOUSES[this.mine].name}. I'm never wrong, but I'm happy to look twice.` : "Ah, a new head. Put me on, and let's see what you keep in there.";
  }

  private start(): void {
    const picked = [...shuffled(QUESTIONS.map((_, i) => i)).slice(0, ASKED), WHISPERED];
    this.asked = picked.map((q) => ({ q, order: shuffled(question(q)!.choices.map((_, i) => i)) }));
    this.answers = [];
    this.mutter = "";
    this.house = null;
    this.next();
  }

  private next(): void {
    const at = this.asked[this.answers.length];
    this.calls.says(at ? question(at.q)!.ask : "Hmmmmm");
    if (at) return this.go("ask");
    this.go("ponder");
    this.timer = window.setTimeout(() => {
      this.calls.send(this.answers);
      this.timer = window.setTimeout(() => this.go("lost"), LOST);
    }, PONDERS);
  }

  private answer(q: number, a: number): void {
    this.answers.push({ q, a });
    const other = MUTTERS.filter((m) => m !== this.mutter);
    this.mutter = other[Math.floor(Math.random() * other.length)];
    this.next();
  }

  render(b: HTMLElement, close: () => void): void {
    const button = (text: string, press: () => void, look = "") => {
      const it = el("button", b, text, look);
      it.type = "button";
      it.onclick = press;
      return it;
    };
    const says = (text: string) => el("p", b, `\u201c${text}\u201d`, "riddle");
    if (this.step === "done" && this.house) {
      const h = HOUSES[this.house];
      crest(b, h);
      el("h2", b, `${h.name.toUpperCase()}!`, "sorted").style.color = h.color;
      says(VERDICT[this.house]);
      el("p", b, this.mine === this.house ? "The same as before. The hat looks smug." : `You're in ${h.name} now. Its crest is on your robe, and its table is waiting.`);
      button("Take off the hat", close);
      return;
    }
    el("h2", b, "The Sorting Hat");
    if (this.step === "greet") {
      says(this.greeting);
      el("p", b, "It asks a few questions, then it shouts out your house. There are no wrong answers.", "panel-hint");
      button("Put on the hat", () => this.start());
    } else if (this.step === "ask") {
      const at = this.asked[this.answers.length];
      const { ask, choices } = question(at.q)!;
      el("p", b, this.mutter || "It slides down over your eyes. A small voice speaks in your ear.", "panel-hint");
      says(ask);
      for (const a of at.order) button(choices[a].text, () => this.answer(at.q, a), "sort-answer");
      el("p", b, `${this.answers.length + 1} of ${this.asked.length}`, "panel-hint");
    } else if (this.step === "ponder") {
      says("Hmm\u2026 yes\u2026 no\u2026 oh, but then\u2026 better be\u2026");
    } else {
      says("Bother. I've lost my thread. Shall we start again?");
      button("Start again", () => this.start());
    }
  }
}
