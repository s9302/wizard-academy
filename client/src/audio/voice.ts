// Everybody's voice. The recordings are made beforehand (client/scripts/voices.ts)
// and fetched when somebody opens their mouth; one that isn't there is simply
// not heard, and the words are on the screen anyway.
//
// There's one conversation at a time (tell): what you're talking about with
// somebody, the hat or a door. Music steps back for it. Besides that, people
// near you may be chatting among themselves (chat): at most two at once.

import { voiceFile } from "../../../shared/src/voices.ts";
import { type Playing, sound, type Vec3 } from "./Sound.ts";

// How loud a recording is as it goes: one number (0 to 1) for every LOUD_MS.
export const LOUD_MS = 25;
export type Heard = { ms: number; loud: Float32Array };
type Clip = { buffer: AudioBuffer; heard: Heard };

export type Said = {
  who: string;
  line: string;
  at?: Vec3 | null; // where it comes from (none: in your head)
  range?: number; // m: from how far you can hear it
  starts?: (heard: Heard | null) => void; // now it's being said (null: there's no recording)
};

const KEPT = 60; // recordings to remember
const CHATS = 2;
const CHAT_GAP_MS = 2500; // between two people starting to chat
const AGAIN_MS = 240_000; // before you hear the same thing from them again
const CHAT_RANGE = 13;
const GAP_MS = 220; // between two things said one after the other

function loudness(buffer: AudioBuffer): Heard {
  const x = buffer.getChannelData(0);
  const step = Math.round((buffer.sampleRate * LOUD_MS) / 1000);
  const loud = new Float32Array(Math.ceil(x.length / step));
  let most = 0;
  for (let i = 0; i < loud.length; i++) {
    let sum = 0;
    const end = Math.min(x.length, (i + 1) * step);
    for (let j = i * step; j < end; j += 2) sum += x[j] * x[j];
    most = Math.max(most, (loud[i] = Math.sqrt((sum * 2) / step)));
  }
  // (Half as loud as it gets is as open as a mouth gets.)
  let last = 0;
  for (let i = 0; i < loud.length; i++) {
    loud[i] = Math.min(1, loud[i] / (most * 0.5 + 1e-6));
    if (loud[i] > 0.08) last = i;
  }
  return { ms: (last + 1) * LOUD_MS, loud };
}

export class Voices {
  private clips = new Map<string, Promise<Clip | null>>();
  private talk = 0; // which conversation this is: an older one doesn't go on
  private speaking: Playing | null = null;
  private busy = false;
  private timer: number | undefined;
  private chats = new Set<Playing>();
  private starting = 0;
  private chattedAt = -Infinity;
  private heardAt = new Map<string, number>();

  private load(who: string, line: string): Promise<Clip | null> {
    const file = voiceFile(who, line);
    let clip = this.clips.get(file);
    if (clip) this.clips.delete(file); // (to the end: the oldest go first)
    else {
      clip = sound.fetch(`/audio/voice/${file}.mp3`).then((buffer) => buffer && { buffer, heard: loudness(buffer) });
      if (this.clips.size >= KEPT) this.clips.delete(this.clips.keys().next().value!);
    }
    this.clips.set(file, clip);
    return clip;
  }

  // Something you'll probably hear next.
  prepare(who: string, line: string): void {
    if (sound.ready && sound.voiceVolume > 0) void this.load(who, line);
  }

  // These things are said now, one after the other, instead of whatever was
  // being said.
  tell(all: Said[]): void {
    this.hush();
    const talk = this.talk;
    if (!sound.ready || sound.voiceVolume === 0) return all.forEach((s) => s.starts?.(null));
    for (const chat of this.chats) chat.stop(0.4);
    this.busy = true;
    const clips = all.map((s) => this.load(s.who, s.line));
    const next = async (i: number): Promise<void> => {
      if (i >= all.length) {
        this.busy = false;
        return sound.duck(false);
      }
      const clip = await clips[i];
      if (talk !== this.talk) return;
      const { at, range, starts } = all[i];
      starts?.(clip?.heard ?? null);
      if (!clip) return next(i + 1);
      sound.duck(true);
      this.speaking = sound.voice(clip.buffer, 1, at, range, () => {
        if (talk !== this.talk) return;
        this.speaking = null;
        this.timer = window.setTimeout(() => void next(i + 1), GAP_MS);
      });
      if (!this.speaking) this.hush(); // (the browser has just put the page's sound to sleep)
    };
    void next(0);
  }

  hush(): void {
    this.talk++;
    this.busy = false;
    window.clearTimeout(this.timer);
    this.speaking?.stop(0.08);
    this.speaking = null;
    sound.duck(false);
  }

  get talking(): boolean {
    return this.busy;
  }

  // Whoever is being talked to moves about.
  from(at: Vec3): void {
    this.speaking?.move(at);
  }

  // Somebody near you says something to somebody else, if there's quiet enough
  // for it. starts: they're heard, and this is where to tell where they are.
  chat(who: string, line: string, at: Vec3, now: number, starts: (heard: Heard, it: Playing) => void): boolean {
    const file = voiceFile(who, line);
    if (!sound.ready || sound.voiceVolume === 0 || this.busy || this.chats.size + this.starting >= CHATS || now - this.chattedAt < CHAT_GAP_MS || now - (this.heardAt.get(file) ?? -Infinity) < AGAIN_MS) return false;
    this.chattedAt = now;
    this.heardAt.set(file, now);
    this.starting++;
    const talk = this.talk;
    void this.load(who, line).then((clip) => {
      this.starting--;
      if (!clip || talk !== this.talk) return;
      const it = sound.voice(clip.buffer, 0.6, at, CHAT_RANGE, () => it && this.chats.delete(it));
      if (!it) return;
      this.chats.add(it);
      starts(clip.heard, it);
    });
    return true;
  }

  // Leaving: everybody stops.
  silence(): void {
    this.hush();
    for (const chat of this.chats) chat.stop(0.1);
  }
}

export const voices = new Voices();
