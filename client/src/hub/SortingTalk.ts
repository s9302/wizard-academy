// Under the Sorting Hat: what it asks, what you say, and what it makes of you.
// (Which answers speak for which house: shared/src/sorting.ts. The server has
// the last word.)

import { HOUSES, type HouseId } from "../../../shared/src/houses.ts";
import { ASKED, greeting, LOST_THREAD, MUTTERS, PONDERING, question, QUESTIONS, type SortAnswer, VERDICT, WHISPERED } from "../../../shared/src/sorting.ts";
import { HAT, YOU } from "../../../shared/src/voices.ts";
import { crest, el, houseCharms } from "./elements.ts";

export type SortingCalls = {
  says(...what: [who: typeof HAT | typeof YOU, line: string][]): void; // aloud, one after the other; the hat opens its mouth
  send(answers: SortAnswer[]): void;
};

const PONDERS = 5200; // ms it hums and haws (and says so)
const LOST = 6000; // ms without an answer from the server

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
    this.calls.says([HAT, greeting(this.mine)]);
  }

  // You took it off.
  stop(): void {
    window.clearTimeout(this.timer);
  }

  decided(house: HouseId): void {
    if (this.step !== "ponder" && this.step !== "lost") return;
    window.clearTimeout(this.timer);
    this.house = house;
    this.go("done"); // (what it shouts: Game.ts, for everyone in the hall)
  }

  private go(step: Step): void {
    this.step = step;
    this.redraw();
  }

  private start(): void {
    const picked = [...shuffled(QUESTIONS.map((_, i) => i)).slice(0, ASKED), WHISPERED];
    this.asked = picked.map((q) => ({ q, order: shuffled(question(q)!.choices.map((_, i) => i)) }));
    this.answers = [];
    this.mutter = "";
    this.house = null;
    this.next();
  }

  // said: what you've just picked to say to it.
  private next(said?: string): void {
    const at = this.asked[this.answers.length];
    this.calls.says(...(said ? [[YOU, said] as [typeof YOU, string]] : []), ...(at && this.mutter ? [[HAT, this.mutter] as [typeof HAT, string]] : []), [HAT, at ? question(at.q)!.ask : PONDERING]);
    if (at) return this.go("ask");
    this.go("ponder");
    this.timer = window.setTimeout(() => {
      this.calls.send(this.answers);
      this.timer = window.setTimeout(() => {
        this.go("lost");
        this.calls.says([HAT, LOST_THREAD]);
      }, LOST);
    }, PONDERS);
  }

  private answer(q: number, a: number): void {
    this.answers.push({ q, a });
    const other = MUTTERS.filter((m) => m !== this.mutter);
    this.mutter = other[Math.floor(Math.random() * other.length)];
    this.next(question(q)!.choices[a].text);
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
      el("p", b, "Your house has two charms of its own. Press 0 to choose them:");
      houseCharms(b, this.house);
      button("Take off the hat", close);
      return;
    }
    el("h2", b, "The Sorting Hat");
    if (this.step === "greet") {
      says(greeting(this.mine));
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
      says(PONDERING);
    } else {
      says(LOST_THREAD);
      button("Start again", () => this.start());
    }
  }
}
