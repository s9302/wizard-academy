// Synthesized sound effects: spells, whooshes and little jingles, built from
// oscillators and filtered noise with Web Audio. Each returns how long it
// rings, in seconds, so the caller knows when to clean up.
//
// The recipe for most of these: a sound source (a tone, or white noise),
// a filter that shapes its color, and a gain "envelope" (fast attack, a
// decay) so it starts and stops cleanly instead of clicking.

export type SynthId =
  | "bolt" | "frost" | "spark" | "fireball" | "explosion" | "fizzle" | "arrow" | "swing" | "heavySwing"
  | "blink" | "stealth" | "fortify" | "charge" | "rumble" | "jump" | "levelUp" | "victory" | "defeat"
  | "beep" | "go" | "checkpoint" | "finish" | "sting" | "portal" | "thunder" | "ward" | "hiss" | "snap" | "slither"
  | "branch" | "thump" | "roar" | "flare" | "mumble" | "shout" | "splash" | "stroke" | "shriek" | "creak" | "crowd"
  | "falling" | "zap" | "hitMark" | "killMark"
  | "gunPistol" | "gunSmg" | "gunRifle" | "gunShotgun" | "gunSniper" | "gunHeavy" | "gunRocket" | "gunFlame" | "gunDry" | "gunReload" | "gunRing";

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

function noise(ctx: BaseAudioContext): AudioBufferSourceNode {
  let buf = noiseBuffers.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buf);
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  return src;
}

// A gain envelope: silent, up to `peak` in `attack` s, then down over `decay` s.
function env(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function tone(ctx: BaseAudioContext, out: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, len: number, peak: number, attack = 0.005): void {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + len);
  o.connect(env(ctx, out, t, peak, attack, len));
  o.start(t);
  o.stop(t + attack + len + 0.05);
}

// Filtered noise; the filter's frequency sweeps f0 -> f1.
function hiss(ctx: BaseAudioContext, out: AudioNode, type: BiquadFilterType, f0: number, f1: number, q: number, t: number, len: number, peak: number, attack = 0.01): void {
  const n = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + attack + len);
  n.connect(f).connect(env(ctx, out, t, peak, attack, len));
  n.start(t, Math.random());
  n.stop(t + attack + len + 0.05);
}

// A shot: the crack, the bang (from high to low), a thump, and its echo.
// size: 0 (a pistol) .. 1 (a cannon).
function shot(ctx: BaseAudioContext, out: AudioNode, t: number, r: number, size: number, loud: number): number {
  hiss(ctx, out, "highpass", 3200 * r, 2200 * r, 0.6, t, 0.025, 0.55 * loud, 0.001);
  hiss(ctx, out, "lowpass", (5200 - 2200 * size) * r, 260 * r, 0.8, t, 0.09 + 0.16 * size, 1.15 * loud, 0.001);
  tone(ctx, out, "sine", (170 - 60 * size) * r, 42, t, 0.08 + 0.13 * size, 0.8 * loud, 0.002);
  hiss(ctx, out, "bandpass", 900 * r, 240, 0.5, t + 0.05, 0.2 + 0.7 * size, 0.13 * loud, 0.02);
  return 0.35 + 0.8 * size;
}
// A small hard click of metal.
function click(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, peak: number): void {
  hiss(ctx, out, "bandpass", f, f * 0.7, 5, t, 0.03, peak, 0.001);
  tone(ctx, out, "triangle", f * 0.5, f * 0.35, t, 0.03, peak * 0.25, 0.001);
}

function notes(ctx: BaseAudioContext, out: AudioNode, t: number, freqs: number[], step: number, len: number, type: OscillatorType = "triangle", peak = 0.25): number {
  freqs.forEach((f, i) => tone(ctx, out, type, f, f, t + i * step, len, peak));
  return freqs.length * step + len;
}

export function synth(ctx: BaseAudioContext, id: SynthId, out: AudioNode, rate = 1, delay = 0): number {
  const t = ctx.currentTime + 0.005 + delay;
  const r = rate * (0.95 + Math.random() * 0.1); // a little variety per play
  switch (id) {
    case "gunPistol": return shot(ctx, out, t, r * 1.15, 0.15, 0.55);
    case "gunSmg": return shot(ctx, out, t, r * 1.25, 0.08, 0.45);
    case "gunRifle": return shot(ctx, out, t, r, 0.3, 0.55);
    case "gunHeavy": return shot(ctx, out, t, r * 0.85, 0.35, 0.55);
    case "gunShotgun":
      hiss(ctx, out, "lowpass", 2600, 300, 0.7, t + 0.012, 0.22, 0.6, 0.002);
      return shot(ctx, out, t, r * 0.8, 0.65, 0.75);
    case "gunSniper": return shot(ctx, out, t, r * 0.9, 0.95, 0.8);
    case "gunRocket":
      hiss(ctx, out, "bandpass", 500 * r, 1600 * r, 0.8, t, 0.7, 0.8, 0.03);
      tone(ctx, out, "sine", 130 * r, 50, t, 0.25, 0.6);
      return 0.9;
    case "gunFlame":
      hiss(ctx, out, "bandpass", 420 * r, 620 * r, 0.6, t, 0.24, 0.55, 0.05);
      return 0.35;
    case "gunDry":
      click(ctx, out, t, 2600 * r, 0.5);
      return 0.1;
    case "gunReload": // out, in, and the bolt
      click(ctx, out, t + 0.12 / rate, 1500, 0.5);
      click(ctx, out, t + 0.95 / rate, 1100, 0.7);
      click(ctx, out, t + 1.35 / rate, 2100, 0.6);
      click(ctx, out, t + 1.45 / rate, 1500, 0.6);
      return 1.6 / rate;
    case "gunRing": // your ears, after a flashbang
      tone(ctx, out, "sine", 4300, 4200, t, 2.4, 0.16, 0.02);
      tone(ctx, out, "sine", 5150, 5100, t, 1.7, 0.08, 0.02);
      return 2.6;
    case "bolt": // arcane zap
      tone(ctx, out, "sawtooth", 1400 * r, 260 * r, t, 0.22, 0.12);
      tone(ctx, out, "sine", 900 * r, 420 * r, t, 0.28, 0.3);
      hiss(ctx, out, "bandpass", 6000, 2500, 2, t, 0.2, 0.25);
      return 0.35;
    case "frost": // crystal chimes and a cold hiss
      for (const [f, d] of [[2093, 0], [2637, 0.03], [3136, 0.06], [4186, 0.09]] as const) tone(ctx, out, "sine", f * r, f * r, t + d, 0.35, 0.12);
      hiss(ctx, out, "highpass", 5000, 8000, 0.7, t, 0.3, 0.2);
      return 0.5;
    case "spark": // crackling burst
      for (let i = 0; i < 5; i++) hiss(ctx, out, "bandpass", 3000 + Math.random() * 3000, 1500, 6, t + i * 0.035 + Math.random() * 0.01, 0.04, 0.5, 0.002);
      tone(ctx, out, "square", 180 * r, 90 * r, t, 0.18, 0.06);
      return 0.3;
    case "fireball": // a roaring whoosh
      hiss(ctx, out, "lowpass", 300, 2200, 1.5, t, 0.45, 0.7, 0.06);
      tone(ctx, out, "sawtooth", 70 * r, 140 * r, t, 0.4, 0.12, 0.05);
      return 0.55;
    case "explosion":
      hiss(ctx, out, "lowpass", 2400, 90, 0.8, t, 0.9, 1.0, 0.004);
      tone(ctx, out, "sine", 110 * r, 38, t, 0.6, 0.8, 0.004);
      return 1.0;
    case "falling": { // something burning comes down on you, for 1 s: louder and lower until it lands
      const k = 1 / rate; // (this one has to end on time: no variety in how long it is)
      hiss(ctx, out, "bandpass", 1900, 320, 1.1, t, 0.08, 0.9, 0.94 * k);
      hiss(ctx, out, "lowpass", 260, 1100, 0.8, t, 0.08, 0.8, 0.94 * k);
      tone(ctx, out, "sine", 1250, 330, t, 0.08, 0.1, 0.94 * k);
      return 1.1 * k;
    }
    case "zap": // lightning into a wall
      for (let i = 0; i < 4; i++) hiss(ctx, out, "bandpass", (2400 + Math.random() * 3600) * r, 1200, 5, t + i * 0.03 + Math.random() * 0.012, 0.035, 0.6, 0.002);
      tone(ctx, out, "sawtooth", 620 * r, 70, t, 0.16, 0.14, 0.002);
      return 0.3;
    case "hitMark": // your shot landed
      hiss(ctx, out, "bandpass", 3600 * r, 2600, 3, t, 0.035, 0.5, 0.002);
      tone(ctx, out, "triangle", 1500 * r, 1100 * r, t, 0.05, 0.22, 0.002);
      return 0.12;
    case "killMark": // and finished it
      tone(ctx, out, "triangle", 980 * r, 980 * r, t, 0.1, 0.25, 0.002);
      tone(ctx, out, "triangle", 1470 * r, 1470 * r, t + 0.07, 0.22, 0.25, 0.002);
      return 0.35;
    case "fizzle": // a small spell hitting a wall
      hiss(ctx, out, "bandpass", 2600 * r, 900, 3, t, 0.14, 0.45, 0.003);
      return 0.2;
    case "arrow": // bowstring twang, then the arrow's whistle
      tone(ctx, out, "triangle", 220 * r, 150 * r, t, 0.12, 0.35, 0.002);
      hiss(ctx, out, "bandpass", 1800, 3500, 8, t + 0.02, 0.22, 0.25, 0.03);
      return 0.3;
    case "swing": // blade through air
      hiss(ctx, out, "bandpass", 500 * r, 2400 * r, 3, t, 0.18, 0.55, 0.05);
      return 0.25;
    case "heavySwing":
      hiss(ctx, out, "bandpass", 250 * r, 1100 * r, 2.5, t, 0.26, 0.7, 0.07);
      return 0.35;
    case "blink": // reversed whoosh and a rising chirp
      hiss(ctx, out, "bandpass", 400, 5000, 2, t, 0.25, 0.45, 0.15);
      tone(ctx, out, "sine", 400 * r, 1800 * r, t, 0.3, 0.2, 0.05);
      return 0.45;
    case "stealth": // shimmer falling away
      for (let i = 0; i < 6; i++) tone(ctx, out, "sine", (2400 - i * 260) * r, (2400 - i * 260) * r, t + i * 0.05, 0.25, 0.08);
      hiss(ctx, out, "highpass", 6000, 2000, 0.7, t, 0.5, 0.15, 0.05);
      return 0.65;
    case "fortify": // a deep, armored swell
      tone(ctx, out, "square", 110 * r, 110 * r, t, 0.6, 0.08, 0.12);
      tone(ctx, out, "sawtooth", 165 * r, 165 * r, t, 0.6, 0.06, 0.12);
      tone(ctx, out, "sine", 880 * r, 880 * r, t + 0.1, 0.5, 0.12);
      return 0.8;
    case "charge": // a rising roar
      hiss(ctx, out, "lowpass", 200, 1800, 1.2, t, 0.5, 0.7, 0.15);
      tone(ctx, out, "sawtooth", 80 * r, 170 * r, t, 0.5, 0.15, 0.1);
      return 0.7;
    case "rumble": // stone rising from the ground
      hiss(ctx, out, "lowpass", 160, 70, 1, t, 0.7, 0.9, 0.05);
      tone(ctx, out, "sine", 55, 45, t, 0.6, 0.5, 0.05);
      return 0.8;
    case "hiss": // a very large snake, very close
      hiss(ctx, out, "highpass", 2600 * r, 5200 * r, 0.7, t, 1.1, 0.5, 0.12);
      hiss(ctx, out, "bandpass", 1500 * r, 900 * r, 1.4, t, 0.9, 0.4, 0.2);
      tone(ctx, out, "sawtooth", 74 * r, 52 * r, t, 0.9, 0.09, 0.2);
      return 1.4;
    case "snap": // stone jaws
      hiss(ctx, out, "highpass", 3400, 1800, 0.7, t, 0.12, 0.6, 0.02);
      tone(ctx, out, "square", 210 * r, 70, t + 0.13, 0.09, 0.5, 0.002);
      hiss(ctx, out, "lowpass", 2400, 200, 1, t + 0.13, 0.22, 0.9, 0.002);
      return 0.5;
    case "slither": // stone scales over stone
      for (let i = 0; i < 7; i++) hiss(ctx, out, "bandpass", (420 + 160 * Math.sin(i * 2.1)) * r, 260 * r, 2.2, t + i * 0.17, 0.16, 0.5, 0.05);
      hiss(ctx, out, "lowpass", 180, 90, 1, t, 1.2, 0.7, 0.2);
      return 1.6;
    case "branch": // a big branch comes down through the air, leaves and all
      hiss(ctx, out, "bandpass", 260 * r, 1100 * r, 0.8, t, 0.12, 0.6, 0.24);
      hiss(ctx, out, "highpass", 3000, 5200, 0.5, t, 0.2, 0.12, 0.2);
      return 0.5;
    case "thump": // and hits the lawn
      tone(ctx, out, "sine", 110 * r, 34, t, 0.42, 0.95, 0.004);
      hiss(ctx, out, "lowpass", 900, 90, 0.8, t, 0.28, 0.9, 0.004);
      hiss(ctx, out, "highpass", 2600, 4200, 0.5, t + 0.05, 0.5, 0.1, 0.05); // its leaves settle
      return 0.8;
    case "splash": // into the lake: a slap, the water closing over it, drops falling back
      tone(ctx, out, "sine", 190 * r, 55, t, 0.2, 0.5, 0.004);
      hiss(ctx, out, "lowpass", 2600 * r, 320, 0.7, t, 0.55, 0.8, 0.008);
      hiss(ctx, out, "bandpass", 3200 * r, 1500, 0.8, t + 0.09, 0.7, 0.2, 0.08);
      for (let i = 0; i < 5; i++) tone(ctx, out, "sine", (500 + Math.random() * 700) * r, 1500 * r, t + 0.28 + i * 0.1 + Math.random() * 0.06, 0.05, 0.05);
      return 1.1;
    case "stroke": // an arm through the water
      hiss(ctx, out, "bandpass", 420 * r, 950 * r, 0.9, t, 0.26, 0.5, 0.12);
      for (let i = 0; i < 2; i++) tone(ctx, out, "sine", (380 + Math.random() * 300) * r, 900 * r, t + 0.16 + i * 0.09, 0.05, 0.05);
      return 0.45;
    case "jump":
      hiss(ctx, out, "bandpass", 700, 1500, 1, t, 0.1, 0.12, 0.02);
      return 0.15;
    case "levelUp": // C E G C, and a sparkle
      notes(ctx, out, t, [523, 659, 784, 1047], 0.09, 0.4, "triangle", 0.3);
      tone(ctx, out, "sine", 2093, 2093, t + 0.36, 0.6, 0.12);
      return 1.0;
    case "victory": // a small fanfare
      notes(ctx, out, t, [392, 523, 659, 784], 0.12, 0.3, "sawtooth", 0.08);
      notes(ctx, out, t, [392, 523, 659, 784], 0.12, 0.3, "triangle", 0.2);
      for (const f of [523, 659, 784, 1047]) tone(ctx, out, "triangle", f, f, t + 0.5, 1.2, 0.12, 0.03);
      return 1.8;
    case "defeat":
      notes(ctx, out, t, [392, 349, 311, 262], 0.22, 0.5, "triangle", 0.22);
      return 1.4;
    case "beep":
      tone(ctx, out, "square", 660, 660, t, 0.12, 0.12);
      return 0.2;
    case "go":
      tone(ctx, out, "square", 990, 990, t, 0.4, 0.14);
      tone(ctx, out, "triangle", 1320, 1320, t, 0.4, 0.14);
      return 0.5;
    case "checkpoint":
      notes(ctx, out, t, [880, 1319], 0.08, 0.3, "sine", 0.3);
      return 0.5;
    case "finish":
      notes(ctx, out, t, [659, 784, 988, 1319, 1568], 0.08, 0.5, "triangle", 0.25);
      return 1.0;
    case "sting": // you're It / cursed
      tone(ctx, out, "sawtooth", 233, 220, t, 0.5, 0.12, 0.01);
      tone(ctx, out, "sawtooth", 247, 233, t, 0.5, 0.12, 0.01);
      hiss(ctx, out, "lowpass", 1200, 200, 1, t, 0.4, 0.3, 0.005);
      return 0.6;
    case "portal": // a swirl up through the arch
      hiss(ctx, out, "bandpass", 300, 4000, 4, t, 0.7, 0.5, 0.2);
      tone(ctx, out, "sine", 300, 1200, t, 0.8, 0.15, 0.2);
      tone(ctx, out, "sine", 450, 1800, t, 0.8, 0.1, 0.2);
      return 1.0;
    case "thunder": // storm damage
      hiss(ctx, out, "lowpass", 900, 120, 1, t, 0.5, 0.5, 0.01);
      return 0.6;
    case "roar": // a lion the size of a house
      for (const [f, peak] of [[62, 0.3], [71, 0.22], [93, 0.16]]) {
        tone(ctx, out, "sawtooth", f * 1.25 * r, f * 0.62 * r, t, 1.7, peak, 0.22);
        tone(ctx, out, "square", f * 1.9 * r, f * 0.9 * r, t + 0.05, 1.3, peak * 0.22, 0.25);
      }
      hiss(ctx, out, "bandpass", 420, 170, 1.6, t, 1.8, 1.0, 0.2);
      hiss(ctx, out, "lowpass", 1500, 220, 0.8, t + 0.1, 1.5, 0.35, 0.25);
      return 2.2;
    case "shriek": // somebody, or something, in an old house at night
      for (const [k, peak] of [[1, 0.2], [1.5, 0.08], [2.01, 0.07]]) {
        tone(ctx, out, "sawtooth", 210 * k * r, 540 * k * r, t, 0.7, peak * 0.6, 0.3);
        tone(ctx, out, "triangle", 560 * k * r, 330 * k * r, t + 0.55, 1.7, peak, 0.25);
      }
      hiss(ctx, out, "bandpass", 700 * r, 1500 * r, 5, t, 0.9, 0.35, 0.35);
      hiss(ctx, out, "bandpass", 1500 * r, 620 * r, 4, t + 0.7, 1.6, 0.4, 0.25);
      return 2.6;
    case "crowd": // a stadium on its feet
      hiss(ctx, out, "bandpass", 620 * r, 950 * r, 1.1, t, 3.2, 0.5, 0.35);
      hiss(ctx, out, "bandpass", 1350 * r, 1000 * r, 1.6, t + 0.1, 2.6, 0.3, 0.5);
      for (let i = 0; i < 14; i++) {
        const f = (190 + 260 * Math.abs(Math.sin(i * 4.7))) * r;
        tone(ctx, out, "sawtooth", f, f * (i % 3 ? 1.25 : 0.85), t + i * 0.09, 0.9 + (i % 4) * 0.3, 0.022, 0.2);
      }
      return 3.6;
    case "creak": // old boards
      for (let i = 0; i < 9; i++) {
        const f = (74 + 9 * i + 26 * Math.sin(i * 1.9)) * r;
        tone(ctx, out, "sawtooth", f, f * 1.12, t + i * (0.075 - i * 0.003), 0.06, 0.12, 0.008);
        hiss(ctx, out, "bandpass", f * 7, f * 9, 9, t + i * (0.075 - i * 0.003), 0.06, 0.4, 0.008);
      }
      return 0.9;
    case "mumble": // an old hat, thinking aloud
      for (let i = 0; i < 6; i++) {
        const f = (92 + 34 * Math.abs(Math.sin(i * 2.3 + r * 9))) * r;
        tone(ctx, out, "triangle", f, f * 0.86, t + i * 0.15, 0.15, 0.3, 0.03);
        hiss(ctx, out, "bandpass", 420 + 190 * Math.sin(i * 1.7), 360, 5, t + i * 0.15, 0.13, 0.22, 0.03);
      }
      return 1.2;
    case "shout": // ...and making up its mind
      for (const [f, at, long] of [[165, 0, 0.22], [196, 0.24, 0.75]]) {
        tone(ctx, out, "sawtooth", f * r, f * 0.88 * r, t + at, long, 0.2, 0.03);
        tone(ctx, out, "square", f * 2.01 * r, f * 1.8 * r, t + at, long, 0.05, 0.03);
        hiss(ctx, out, "bandpass", 900, 620, 3, t + at, long, 0.6, 0.03);
      }
      return 1.2;
    case "flare": // fire leaps up
      hiss(ctx, out, "lowpass", 260, 2100, 0.9, t, 0.55, 0.75, 0.12);
      hiss(ctx, out, "bandpass", 900, 300, 1, t + 0.25, 0.7, 0.3, 0.1);
      return 1.1;
    case "ward": // picked up a shield
      notes(ctx, out, t, [784, 1175, 1568], 0.05, 0.35, "sine", 0.22);
      return 0.5;
  }
}
