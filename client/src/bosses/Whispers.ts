// The Hollow Magister whispers to you while you fight him: as he wakes, as each
// piece of his mask falls, now and then in between, and at the end. It's in
// your head (everybody hears their own), and written faintly on the screen for
// whoever plays without sound. The words are in shared/src/voices.ts.

import { TYRANT } from "../../../shared/src/bosses.ts";
import { MAGISTER, WHISPERS } from "../../../shared/src/voices.ts";
import { voices } from "../audio/voice.ts";

const EVERY_MS = 15_000; // between two of them, at least,
const MORE_MS = 9_000; // and up to this much longer
const SHOWN_MS = 4_800;

export class Whispers {
  private readonly el = document.createElement("div");
  private next = Infinity;
  private hides = 0;
  private said = new Set<string>(); // in this fight
  private state: "sleep" | "fight" | "dead" | null = null;
  private gone = 0;

  constructor(hud: HTMLElement) {
    this.el.id = "whisper";
    hud.appendChild(this.el);
    for (const line of [WHISPERS.wakes, ...WHISPERS.breaks]) voices.prepare(MAGISTER, line);
  }

  // gone: pieces of the mask. part: of his health.
  update(state: "sleep" | "fight" | "dead", gone: number, part: number, now: number): void {
    const was = this.state;
    this.state = state;
    if (state !== was) {
      if (state === "fight") {
        this.said.clear();
        // (Come in halfway, and you've missed the start.)
        if (was === "sleep") this.say(WHISPERS.wakes, now);
        else this.next = now + EVERY_MS / 2;
      } else if (was === "fight") {
        this.say(state === "dead" ? WHISPERS.dies : WHISPERS.won, now);
        this.next = Infinity;
      }
    } else if (state === "fight" && gone > this.gone) this.say(WHISPERS.breaks[gone - 1], now);
    else if (state === "fight" && now >= this.next) {
      const lines = WHISPERS.idle[part < TYRANT.phase3 ? 2 : part < TYRANT.phase2 ? 1 : 0];
      const fresh = lines.filter((l) => !this.said.has(l));
      const from = fresh.length ? fresh : lines;
      this.say(from[Math.floor(Math.random() * from.length)], now);
    }
    this.gone = gone;
    if (this.hides && now > this.hides) {
      this.hides = 0;
      this.el.classList.remove("show");
    }
  }

  private say(line: string, now: number): void {
    this.said.add(line);
    this.next = now + EVERY_MS + Math.random() * MORE_MS;
    this.hides = now + SHOWN_MS + line.length * 25;
    this.el.textContent = line;
    this.el.classList.add("show");
    voices.tell([{ who: MAGISTER, line }]);
  }

  dispose(): void {
    voices.hush();
    this.el.remove();
  }
}
