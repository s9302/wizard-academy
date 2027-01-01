// Music and sound effects.
//
// Game-dev notes:
// - Browsers only let a page make sound after the player has clicked or
//   pressed a key, so the AudioContext is created (or resumed) on the first
//   gesture. Before that, play() calls are simply dropped.
// - Sounds near you are "positional": a PannerNode places them in 3D around
//   the listener (the camera), so a bolt fired from your left is heard on the
//   left and quieter far away.
// - Recorded effects (swords, shields, footsteps) are small WAV files from
//   Kenney's CC0 packs. Magic is synthesized on the spot from oscillators and
//   filtered noise, so it costs no downloads and every cast sounds a little
//   different.
// - Battle's big noises (explosions, thunder, beasts) are recordings as well:
//   see recorded.ts. An explosion far off loses its crack and comes late.
// - Voices are recordings too, but far too many to fetch beforehand: see voice.ts.
// - Music is a pair of <audio> elements that crossfade, so tracks without a
//   perfect loop point still flow into each other.

import { MUSIC, TRACK_GAIN, type MusicMood } from "./tracks.ts";
import { synth, type SynthId } from "./synth.ts";
import { BOOMS, type BoomSize, FAR_BOOMS, FX_IDS, type FxId, LOOP_FROM, type LoopId, LOOPS } from "./recorded.ts";

export type SampleId =
  | "knifeSlice" | "knifeSlice2" | "drawKnife" | "chop" | "bookOpen" | "bookClose" | "coins" | "cloth"
  | "metalHeavy0" | "metalHeavy1" | "metalMed0" | "metalMed1" | "plateHeavy"
  | "punch0" | "punch1" | "punch2" | "punchHeavy0" | "punchHeavy1" | "wood0" | "wood1"
  | "mining0" | "mining1" | "softHeavy" | "bell" | "bell2" | "glass"
  | "stepGrass0" | "stepGrass1" | "stepGrass2" | "stepGrass3" | "stepStone0" | "stepStone1" | "stepStone2" | "stepStone3"
  | "stepWood0" | "stepWood1" | "stepWood2" | "stepWood3" | "stepMetal0" | "stepMetal1" | "stepMetal2" | "stepMetal3" | "stepGravel0" | "stepGravel1" | "stepGravel2" | "stepGravel3" | "stepSand0" | "stepSand1" | "stepSand2" | "stepSand3" | "stepSnow0" | "stepSnow1" | "stepSnow2" | "stepSnow3"
  | "click" | "select" | "confirm" | "pickup" | "error" | "tick" | "maximize";

const SAMPLES: SampleId[] = [
  "knifeSlice", "knifeSlice2", "drawKnife", "chop", "bookOpen", "bookClose", "coins", "cloth",
  "metalHeavy0", "metalHeavy1", "metalMed0", "metalMed1", "plateHeavy",
  "punch0", "punch1", "punch2", "punchHeavy0", "punchHeavy1", "wood0", "wood1",
  "mining0", "mining1", "softHeavy", "bell", "bell2", "glass",
  "stepGrass0", "stepGrass1", "stepGrass2", "stepGrass3", "stepStone0", "stepStone1", "stepStone2", "stepStone3",
  "stepWood0", "stepWood1", "stepWood2", "stepWood3", "stepMetal0", "stepMetal1", "stepMetal2", "stepMetal3", "stepGravel0", "stepGravel1", "stepGravel2", "stepGravel3", "stepSand0", "stepSand1", "stepSand2", "stepSand3", "stepSnow0", "stepSnow1", "stepSnow2", "stepSnow3",
  "click", "select", "confirm", "pickup", "error", "tick", "maximize",
];

export type Vec3 = readonly [number, number, number];
// Something that goes on for a while, and may move.
export type Playing = { move(at: Vec3): void; stop(fade: number): void };
// delay: seconds from now. reach: how far off it can be heard (m).
export type PlayOptions = { volume?: number; rate?: number; at?: Vec3 | null; delay?: number; reach?: number };

const CROSSFADE_S = 3;
const DUCKED = 0.4; // how much of the music is left while somebody talks
const HEARING_RANGE = 45; // meters; positional sounds fade out by here
const SPEED_OF_SOUND = 343; // m/s
const MOST_BOOMS = 7; // explosions at once; more is only mud

const BOOM_LEVEL = 1.25;

const loadVolume = (key: string, fallback: number): number => {
  try {
    const v = Number(localStorage.getItem(key));
    return localStorage.getItem(key) !== null && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
  } catch {
    return fallback;
  }
};
const saveVolume = (key: string, v: number) => {
  try {
    localStorage.setItem(key, String(v));
  } catch {
    // private window: the setting just lasts this visit
  }
};

class SoundSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private voiceBus!: GainNode;
  private ducked = false;
  private boomBus!: AudioNode; // explosions: several at once are squeezed, not distorted
  private booms = 0;
  private ear: [number, number, number] = [0, 0, 0];
  private starts = new Map<FxId, number>(); // where the silence an MP3 begins with ends (s)
  private buffers = new Map<SampleId | FxId, AudioBuffer>();
  private loading: Promise<void> | null = null;
  musicVolume = loadVolume("wa.music", 0.45);
  sfxVolume = loadVolume("wa.sfx", 0.8);
  voiceVolume = loadVolume("wa.voice", 0.9);

  // Music state.
  private mood: MusicMood | null = null;
  private players: HTMLAudioElement[] = [];
  private trackGains: GainNode[] = []; // one per player
  private active = -1; // index into players
  private trackIndex = new Map<MusicMood, number>();
  private fadeTimer: number | undefined;
  private loopWatch: number | undefined;

  // Call from a click / key handler.
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxVolume;
      this.sfxBus.connect(this.master);
      const squeeze = this.ctx.createDynamicsCompressor();
      squeeze.threshold.value = -8;
      squeeze.ratio.value = 8;
      squeeze.attack.value = 0.02; // (the crack gets through)
      squeeze.release.value = 0.25;
      const level = this.ctx.createGain();
      level.gain.value = BOOM_LEVEL;
      // Whatever's still too loud is rounded off.
      const round = this.ctx.createWaveShaper();
      round.curve = Float32Array.from({ length: 1025 }, (_, i) => {
        const v = i / 512 - 1;
        return Math.abs(v) < 0.5 ? v : Math.sign(v) * (0.5 + 0.45 * Math.tanh((Math.abs(v) - 0.5) / 0.45));
      });
      squeeze.connect(level).connect(round).connect(this.sfxBus);
      this.boomBus = squeeze;
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicVolume;
      this.musicBus.connect(this.master);
      this.voiceBus = this.ctx.createGain();
      this.voiceBus.gain.value = this.voiceVolume;
      this.voiceBus.connect(this.master);
      this.loading = this.loadSamples();
      for (let i = 0; i < 2; i++) {
        const a = new Audio();
        a.preload = "auto";
        a.crossOrigin = "anonymous";
        const gain = this.ctx.createGain();
        this.ctx.createMediaElementSource(a).connect(gain).connect(this.musicBus);
        this.trackGains.push(gain);
        a.volume = 0;
        this.players.push(a);
      }
      if (this.mood) this.startMood(this.mood);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === "running";
  }

  private async loadSamples(): Promise<void> {
    const ctx = this.ctx!;
    const load = async (id: SampleId | FxId, url: string) => {
      try {
        const res = await fetch(url);
        if (!res.ok) return;
        this.buffers.set(id, await ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        // a missing effect is silence, not an error
      }
    };
    await Promise.all(SAMPLES.map((id) => load(id, `/audio/sfx/${id}.wav`)));
    await Promise.all(FX_IDS.map((id) => load(id, `/audio/fx/${id}.mp3`)));
    for (const id of FX_IDS) {
      const d = this.buffers.get(id)?.getChannelData(0);
      if (d && !(id in LOOPS)) this.starts.set(id, Math.max(0, d.findIndex((v) => Math.abs(v) > 0.02)) / ctx.sampleRate);
    }
  }

  setMusicVolume(v: number): void {
    this.musicVolume = v;
    saveVolume("wa.music", v);
    if (this.ctx) this.musicBus.gain.setTargetAtTime(v * (this.ducked ? DUCKED : 1), this.ctx.currentTime, 0.05);
  }

  // Somebody's talking to you: the music steps back.
  duck(on: boolean): void {
    if (on === this.ducked) return;
    this.ducked = on;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(this.musicVolume * (on ? DUCKED : 1), this.ctx.currentTime, on ? 0.12 : 0.6);
  }

  setVoiceVolume(v: number): void {
    this.voiceVolume = v;
    saveVolume("wa.voice", v);
    if (this.ctx) this.voiceBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  setSfxVolume(v: number): void {
    this.sfxVolume = v;
    saveVolume("wa.sfx", v);
    if (this.ctx) this.sfxBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  // Where the listener (camera) is and which way it faces.
  listen(x: number, y: number, z: number, fx: number, fy: number, fz: number): void {
    this.ear = [x, y, z];
    const ctx = this.ctx;
    if (!ctx) return;
    const l = ctx.listener;
    if (l.positionX) {
      const t = ctx.currentTime;
      l.positionX.setValueAtTime(x, t);
      l.positionY.setValueAtTime(y, t);
      l.positionZ.setValueAtTime(z, t);
      l.forwardX.setValueAtTime(fx, t);
      l.forwardY.setValueAtTime(fy, t);
      l.forwardZ.setValueAtTime(fz, t);
      l.upX.setValueAtTime(0, t);
      l.upY.setValueAtTime(1, t);
      l.upZ.setValueAtTime(0, t);
    } else {
      // Older Safari.
      (l as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(x, y, z);
      (l as unknown as { setOrientation(...a: number[]): void }).setOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  // A sound file, ready to play (null: there isn't one).
  async fetch(url: string): Promise<AudioBuffer | null> {
    try {
      const res = await fetch(url);
      return res.ok && this.ctx ? await this.ctx.decodeAudioData(await res.arrayBuffer()) : null;
    } catch {
      return null;
    }
  }

  // Somebody talking (audio/voice.ts): at some place, heard up to range away.
  voice(buffer: AudioBuffer, volume: number, at: Vec3 | null | undefined, range = 18, ended?: () => void): Playing | null {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return null;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    const p = at ? ctx.createPanner() : null;
    const move = (to: Vec3) => {
      if (!p) return;
      if (p.positionX) {
        p.positionX.value = to[0];
        p.positionY.value = to[1];
        p.positionZ.value = to[2];
      } else (p as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(to[0], to[1], to[2]);
    };
    if (p) {
      p.panningModel = "equalpower";
      p.distanceModel = "linear";
      p.refDistance = 2.5;
      p.maxDistance = range;
      move(at!);
      gain.connect(p).connect(this.voiceBus);
    } else gain.connect(this.voiceBus);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    src.onended = () => {
      gain.disconnect();
      p?.disconnect();
      ended?.();
    };
    src.start();
    return {
      move,
      stop: (fade) => {
        gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
        src.stop(ctx.currentTime + fade);
      },
    };
  }

  // The node a sound should connect to: straight to the bus, or through a
  // panner at a spot in the world.
  private output(volume: number, at: Vec3 | null | undefined, reach = HEARING_RANGE, near = 2, bus: AudioNode = this.sfxBus): { node: GainNode; place: PannerNode | null; done: () => void } | null {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return null;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    if (at) {
      const p = ctx.createPanner();
      p.panningModel = "equalpower"; // HRTF sounds nicer but costs far more per voice
      p.distanceModel = "linear";
      p.refDistance = near;
      p.maxDistance = reach;
      p.rolloffFactor = 1;
      if (p.positionX) {
        p.positionX.value = at[0];
        p.positionY.value = at[1];
        p.positionZ.value = at[2];
      } else (p as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(at[0], at[1], at[2]);
      gain.connect(p).connect(bus);
      return { node: gain, place: p, done: () => p.disconnect() };
    }
    gain.connect(bus);
    return { node: gain, place: null, done: () => gain.disconnect() };
  }

  // A recorded effect. Pick one of several ids at random for variety.
  play(id: SampleId | FxId | readonly (SampleId | FxId)[], opts: PlayOptions = {}): void {
    const pick = typeof id === "string" ? id : id[Math.floor(Math.random() * id.length)];
    const buffer = this.buffers.get(pick);
    if (!buffer) return;
    const out = this.output(opts.volume ?? 1, opts.at, opts.reach);
    if (!out) return;
    const src = this.ctx!.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = (opts.rate ?? 1) * (0.94 + Math.random() * 0.12);
    src.connect(out.node);
    src.onended = out.done;
    src.start(this.ctx!.currentTime + (opts.delay ?? 0), this.starts.get(pick as FxId) ?? 0);
  }

  // Something blows up. Close by it's a crack and a thump in your chest; the
  // farther off, the duller, and it reaches you later.
  boom(size: BoomSize, opts: PlayOptions = {}): void {
    const ctx = this.ctx;
    const { takes, near, reach, volume } = BOOMS[size];
    const away = opts.at ? Math.hypot(opts.at[0] - this.ear[0], opts.at[1] - this.ear[1], opts.at[2] - this.ear[2]) : 0;
    if (!ctx || away >= reach || this.booms >= MOST_BOOMS) return;
    const far = Math.max(0, away - near) / (reach - near); // 0 .. 1
    const one = (ids: readonly FxId[], loud: number, dull: number) => {
      const id = ids[Math.floor(Math.random() * ids.length)];
      const buffer = this.buffers.get(id);
      const out = buffer && loud > 0.01 ? this.output(loud * volume * (opts.volume ?? 1), opts.at, reach, near, this.boomBus) : null;
      if (!out) return;
      const src = ctx.createBufferSource();
      src.buffer = buffer!;
      src.playbackRate.value = (opts.rate ?? 1) * (0.92 + Math.random() * 0.16);
      const muffle = ctx.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = dull;
      src.connect(muffle).connect(out.node);
      this.booms += 1;
      src.onended = () => {
        this.booms -= 1;
        out.done();
      };
      src.start(ctx.currentTime + (opts.delay ?? 0) + away / SPEED_OF_SOUND, this.starts.get(id) ?? 0);
    };
    one(takes, 1 - 0.7 * far, 500 + 17500 * (1 - far) ** 4);
    if (far > 0.2) one(FAR_BOOMS, Math.min(1, far * 1.6), 2000);
  }

  // Something that goes on until it's stopped (null: no sound yet).
  loop(id: LoopId, opts: PlayOptions & { fade?: number } = {}): Playing | null {
    const buffer = this.buffers.get(id);
    const out = buffer ? this.output(0, opts.at, opts.reach) : null;
    if (!buffer || !out) return null;
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = opts.rate ?? 1;
    src.loop = true;
    src.loopStart = LOOP_FROM;
    src.loopEnd = LOOP_FROM + LOOPS[id];
    src.connect(out.node);
    src.onended = out.done;
    out.node.gain.setTargetAtTime(opts.volume ?? 1, ctx.currentTime, (opts.fade ?? 0.3) / 3);
    src.start(0, LOOP_FROM + Math.random() * LOOPS[id]);
    return {
      move: ([x, y, z]) => {
        const p = out.place;
        if (!p) return;
        if (p.positionX) [p.positionX.value, p.positionY.value, p.positionZ.value] = [x, y, z];
        else (p as unknown as { setPosition(x: number, y: number, z: number): void }).setPosition(x, y, z);
      },
      stop: (fade) => {
        out.node.gain.cancelScheduledValues(ctx.currentTime);
        out.node.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
        src.stop(ctx.currentTime + fade);
      },
    };
  }

  // A synthesized effect (spells, whooshes, jingles).
  fx(id: SynthId, opts: PlayOptions = {}): void {
    const out = this.output(opts.volume ?? 1, opts.at, opts.reach);
    if (!out) return;
    const seconds = synth(this.ctx!, id, out.node, opts.rate ?? 1, opts.delay);
    window.setTimeout(out.done, (seconds + (opts.delay ?? 0) + 0.2) * 1000);
  }

  // ---- Music ----

  // Switch the background music to a mood (crossfades). null: silence.
  music(mood: MusicMood | null): void {
    if (mood === this.mood) return;
    this.mood = mood;
    if (!this.ctx) return; // starts on unlock()
    this.startMood(mood);
  }

  private startMood(mood: MusicMood | null): void {
    window.clearInterval(this.loopWatch);
    if (!mood) {
      this.fadeTo(null);
      return;
    }
    const tracks = MUSIC[mood];
    const i = this.trackIndex.get(mood) ?? Math.floor(Math.random() * tracks.length);
    this.trackIndex.set(mood, (i + 1) % tracks.length);
    this.fadeTo(tracks[i % tracks.length]);
    // Near the end of a track, crossfade into the next one of the same mood.
    this.loopWatch = window.setInterval(() => {
      const a = this.players[this.active];
      if (!a || !a.duration || this.mood !== mood) return;
      if (a.duration - a.currentTime < CROSSFADE_S + 0.3) this.startMood(mood);
    }, 500);
  }

  private fadeTo(src: string | null): void {
    window.clearInterval(this.fadeTimer);
    const old = this.players[this.active] ?? null;
    let next: HTMLAudioElement | null = null;
    if (src) {
      this.active = (this.active + 1) % this.players.length;
      next = this.players[this.active];
      next.src = src;
      this.trackGains[this.active].gain.value = TRACK_GAIN[src] ?? 1;
      next.currentTime = 0;
      next.volume = 0;
      void next.play().catch(() => {});
    }
    const start = performance.now();
    const oldVolume = old?.volume ?? 0;
    this.fadeTimer = window.setInterval(() => {
      const k = Math.min(1, (performance.now() - start) / (CROSSFADE_S * 1000));
      if (next) next.volume = k;
      if (old && old !== next) old.volume = oldVolume * (1 - k);
      if (k >= 1) {
        window.clearInterval(this.fadeTimer);
        if (old && old !== next) old.pause();
      }
    }, 50);
  }
}

export const sound = new SoundSystem();
