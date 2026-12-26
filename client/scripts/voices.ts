// Records everybody's voice: every line in voiceLines.ts, read by the voice
// voiceCast.ts gives them, into client/public/audio/voice/. Only what's missing
// is made, and recordings nobody uses any more are thrown away, so after
// changing a line:
//
//   node client/scripts/voices.ts              # what's missing (about real time)
//   node client/scripts/voices.ts --redo ron   # Ron again, after recasting him
//
// It needs a folder with the speech model (Kokoro, Apache 2.0), sherpa-onnx to
// run it and lamejs to write MP3s: VOICE_KIT, see the README. A speech
// recognizer in there listens to every line, and odd ones are read again.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { ALOUD, CAST, NOISES, SAY, STOCK, type Voice, WORDS } from "./voiceCast.ts";
import { type Spoken, voiceLines } from "./voiceLines.ts";

const KIT = process.env.VOICE_KIT ?? join(homedir(), "wizard-dev/voice");
const OUT = process.env.OUT ?? join(import.meta.dirname, "../public/audio/voice");
const RATE = 24000;
const KBPS = 40;
const SLOTS = 53; // as many voices as the model holds
const STYLE = 510 * 256; // numbers in one of them
const require = createRequire(join(KIT, "node/index.js"));
const sherpa = require("sherpa-onnx-node");
const { Mp3Encoder } = await import(join(KIT, "lame/package/dist/lamejs.js"));
const model = join(KIT, "model/kokoro-multi-lang-v1_0");

// ---- What to make ----

mkdirSync(OUT, { recursive: true });
const lines = voiceLines();
const wanted = new Set(lines.map((l) => `${l.file}.mp3`));
for (const f of process.env.OUT ? [] : readdirSync(OUT)) if (!wanted.has(f)) rmSync(join(OUT, f));
const at = process.argv.indexOf("--redo");
const redo = at > 0 ? new Set(process.argv.slice(at + 1)) : null;
const only = process.env.ONLY ? new Set(process.env.ONLY.split(",")) : null;
const todo = lines.filter((l) => (redo ? redo.has(l.who) || redo.has(l.file) : !existsSync(join(OUT, `${l.file}.mp3`))) && (!only || only.has(l.who)));
// Several at once, each its share: SHARD=1/4 ... SHARD=4/4 (one processor core each).
const [share, shares] = (process.env.SHARD ?? "1/1").split("/").map(Number);
if (shares > 1) {
  const order = lines.map((l) => l.file).sort(); // (of all of them, so it stays the same share)
  const mine = new Set(order.filter((_, i) => i % shares === share - 1));
  todo.splice(0, todo.length, ...todo.filter((l) => mine.has(l.file)));
}
console.log(`${lines.length} lines, ${todo.length} to record`);
// (The speech engine never gives all its memory back. MOST=50: stop after so many, to go on in a new process.)
if (process.env.MOST) todo.splice(Number(process.env.MOST));

// ---- How words sound ----

// The model's dictionary has 190,000, but it silently skips any that isn't in
// there. This fills in those we use.
const DICT = new Map(readFileSync(join(model, "lexicon-gb-en.txt"), "utf8").split("\n").map((l) => [l.slice(0, l.indexOf(" ")), l.slice(l.indexOf(" ") + 1).replace(/ /g, "")] as const));
const extra = new Map(Object.entries(WORDS));
function sounds(word: string): string | null {
  const known = extra.get(word) ?? DICT.get(word);
  if (known) return known;
  const without = (...tries: [RegExp, string][]) => {
    for (const [end, to] of tries) if (end.test(word)) { const s = word.length > 2 && sounds(word.replace(end, to)); if (s) return s; }
    return null;
  };
  const s = without([/'s$/, ""], [/ies$/, "y"], [/s$/, ""], [/es$/, ""]);
  if (s) return s + (/[szʃʒʧʤ]$/.test(s) ? "ɪz" : /[ptkfθ]$/.test(s) ? "s" : "z");
  const ed = without([/ied$/, "y"], [/ed$/, "e"], [/ed$/, ""], [/(.)\1ed$/, "$1"]);
  if (ed) return ed + (/[td]$/.test(ed) ? "ɪd" : /[pkfθsʃʧ]$/.test(ed) ? "t" : "d");
  const ing = without([/ing$/, ""], [/ing$/, "e"], [/(.)\1ing$/, "$1"]);
  return ing && `${ing}ɪŋ`;
}
const wordsOf = (text: string) => text.replace(/<\w+>/g, " ").toLowerCase().match(/[\p{L}\d']+/gu) ?? [];
for (const l of lines) {
  for (const word of script(l.line).flatMap(wordsOf)) {
    if (DICT.has(word)) continue;
    const s = sounds(word);
    if (!s) throw new Error(`How do you say "${word}"? Add it to WORDS in voiceCast.ts. (${l.who}: ${l.line})`);
    extra.set(word, s);
  }
}
const words = join(KIT, `words-${process.pid}.txt`);
writeFileSync(words, [...extra].map(([w, s]) => `${w} ${[...s].join(" ")}\n`).join(""));
process.on("exit", () => rmSync(words, { force: true }));

// ---- The voices ----

const bin = readFileSync(join(model, "voices.bin"));
const stock = new Float32Array(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length));
function blend(voice: Voice, into: Float32Array): void {
  const sum = voice.mix.reduce((n, [, much]) => n + much, 0);
  for (const [name, much] of voice.mix) for (let i = 0, from = STOCK[name] * STYLE; i < STYLE; i++) into[i] += (stock[from + i] * much) / sum;
}
// The model reads its voices from one file; this puts ours in it.
function reader(who: string[]): any {
  const styles = new Float32Array(stock);
  who.forEach((id, n) => blend(CAST[id], styles.subarray(n * STYLE, (n + 1) * STYLE).fill(0)));
  const file = join(KIT, `cast-${process.pid}.bin`);
  writeFileSync(file, Buffer.from(styles.buffer));
  const p = (f: string) => join(model, f);
  const tts = new sherpa.OfflineTts({
    model: { kokoro: { model: p("model.onnx"), voices: file, tokens: p("tokens.txt"), lexicon: `${words},${p("lexicon-gb-en.txt")}` }, numThreads: shares > 1 ? 1 : 4, provider: "cpu", debug: false },
    maxNumSentences: 1,
  });
  rmSync(file);
  return tts;
}

// ---- What they read ----

function script(line: string): string[] {
  let text = NOISES[line] ?? line.replace(ALOUD, "Hem, hem.").replace(/\*[^*]*\*/g, "");
  text = text.replace(/[‘’]/g, "'").replace(/["“”]/g, "").replace(/…/g, "...").replace(/\bz{2,}\b\.*/gi, " <snore> ");
  for (const [from, to] of SAY) text = text.replace(from, to);
  text = text.replace(/\b[A-Z][A-Z']+\b/g, (w) => w[0] + w.slice(1).toLowerCase()).replace(/^[\s.]+/, "");
  text = text.replace(/(?<![\p{L}])'(?!em\b)|'(?![\p{L}])/gu, "").replace(/-/g, " ");
  return text.split(/(<\w+>)/).map((s) => s.trim()).filter((s) => /[\p{L}\d]/u.test(s));
}

// ---- Sound ----

const quiet = (s: number) => new Float32Array(Math.round(s * RATE));
function join_(parts: Float32Array[]): Float32Array {
  const out = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) (out.set(p, i), (i += p.length));
  return out;
}
// Played faster by this much: higher, and shorter. (A sinc over 24 samples.)
function resample(x: Float32Array, by: number): Float32Array {
  if (Math.abs(by - 1) < 0.004) return x;
  const cut = Math.min(1, 1 / by) * 0.96;
  return Float32Array.from({ length: Math.floor(x.length / by) }, (_, n) => {
    const c = n * by;
    let sum = 0;
    for (let i = Math.ceil(c - 12); i <= c + 12; i++) {
      if (i < 0 || i >= x.length) continue;
      const d = i - c;
      const a = Math.PI * d * cut;
      sum += x[i] * cut * (Math.abs(a) < 1e-6 ? 1 : Math.sin(a) / a) * (0.5 + 0.5 * Math.cos((Math.PI * d) / 12.5));
    }
    return sum;
  });
}
function trim(x: Float32Array): Float32Array {
  let [a, b] = [0, x.length];
  while (a < b && Math.abs(x[a]) < 0.008) a++;
  while (b > a && Math.abs(x[b - 1]) < 0.008) b--;
  return x.slice(Math.max(0, a - 0.03 * RATE), Math.min(x.length, b + 0.08 * RATE));
}
// In and out through the nose: hiss with a rattle on it.
function snore(pitch: number): Float32Array {
  const out = quiet(2.3);
  let [low, mid] = [0, 0];
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const inn = t < 1.05;
    const k = inn ? Math.sin((t / 1.05) * Math.PI) : t > 1.3 && t < 2.2 ? Math.sin(((t - 1.3) / 0.9) * Math.PI) : 0;
    low += (Math.random() * 2 - 1 - low) * (inn ? 0.11 : 0.2);
    mid += (low - mid) * 0.05;
    const beat = (t * (inn ? 27 + 5 * Math.sin(t * 5) : 0) * pitch) % 1;
    out[i] = (low - mid) * k * (inn ? 0.25 + 1.9 * Math.exp(-beat * 5) : 0.45);
  }
  return out;
}
function hum(): Float32Array {
  const out = quiet(4.2);
  let phase = 0;
  const tune = [392, 440, 494, 440, 392, 330, 392];
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    const n = Math.min(6, Math.floor(t / 0.6));
    const into = t - n * 0.6;
    phase += (tune[n] * (1 + 0.006 * Math.sin(t * 33)) * 2 * Math.PI) / RATE;
    out[i] = (Math.sin(phase) + 0.3 * Math.sin(phase * 2) + 0.08 * Math.sin(phase * 3)) * 0.25 * Math.min(1, into * 14, (0.6 - into) * 9);
  }
  return out;
}
function delayed(x: Float32Array, taps: [s: number, much: number][], tail: number): Float32Array {
  const out = join_([x, quiet(tail)]);
  for (const [s, much] of taps) for (let i = 0, d = Math.round(s * RATE); i < x.length && i + d < out.length; i++) out[i + d] += x[i] * much;
  return out;
}
function hall(x: Float32Array, much: number): Float32Array {
  const dry = join_([x, quiet(1.1)]);
  const wet = new Float32Array(dry.length);
  for (const [s, back] of [[0.0437, 0.8], [0.0511, 0.79], [0.0593, 0.77], [0.0677, 0.75]]) {
    const d = Math.round(s * RATE);
    const line = new Float32Array(d);
    let soft = 0;
    for (let i = 0; i < dry.length; i++) {
      const o = line[i % d];
      soft += (o - soft) * 0.45;
      line[i % d] = dry[i] + soft * back;
      wet[i] += o * 0.25;
    }
  }
  const end = dry.length - 0.25 * RATE;
  return dry.map((v, i) => (v + wet[i] * much) * (i > end ? (dry.length - i) / (dry.length - end) : 1));
}
// The same words with the voice taken out: the shape of the mouth (linear
// prediction, frame by frame) put on breath instead of on a hum.
function breath(x: Float32Array): Float32Array {
  const [size, hop, order] = [600, 300, 26];
  const out = new Float32Array(x.length + size);
  const win = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const sharp = x.map((v, i) => v - 0.9 * (x[i - 1] ?? 0)); // (the highs count as much as the lows)
  for (let at = 0; at < x.length; at += hop) {
    const f = win.map((w, i) => w * (sharp[at + i] ?? 0));
    const r = Array.from({ length: order + 1 }, (_, k) => f.reduce((sum, v, i) => (i >= k ? sum + v * f[i - k] : sum), 0));
    if (r[0] < 1e-6) continue;
    r[0] *= 1.0005;
    // Levinson-Durbin.
    let a = [1];
    let err = r[0];
    for (let n = 1; n <= order; n++) {
      const k = -a.reduce((sum, v, i) => sum + v * r[n - i], 0) / err;
      a = Array.from({ length: n + 1 }, (_, i) => (a[i] ?? 0) + k * (a[n - i] ?? 0));
      err *= 1 - k * k;
    }
    const gain = Math.sqrt(Math.max(0, err) / size) * 1.6;
    const y = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      let v = (Math.random() * 2 - 1) * 1.73 * gain;
      for (let k = 1; k <= order && k <= i; k++) v -= a[k] * y[i - k];
      y[i] = v;
    }
    for (let i = 0; i < size; i++) out[at + i] += y[i] * win[i];
  }
  // (Half the sharpness back, so it isn't all hiss.)
  let last = 0;
  return out.map((v) => (last = v + 0.55 * last));
}
const FX: Record<NonNullable<Voice["fx"]>, (x: Float32Array) => Float32Array> = {
  ghost: (x) => hall(x, 0.55),
  echo: (x) => delayed(x, [[0.27, 0.42], [0.54, 0.22], [0.81, 0.1]], 0.9),
  stone: (x) => {
    const deep = resample(x, 0.965); // (longer, so it lags: line up the start only)
    return hall(x.map((v, i) => v * 0.75 + (deep[Math.round(i / 0.965)] ?? 0) * 0.45), 0.2);
  },
  // (A little of the voice is left, far down.)
  whisper: (x) => hall(join_([level(breath(x), 0.12)]).map((v, i) => v + (x[i] ?? 0) * 0.12), 0.3),
  bronze: (x) => hall(delayed(x, [[0.0031, 0.4], [0.0062, 0.22], [0.0093, 0.12]], 0.05), 0.3),
};
// All of them about as loud: by the loudest half of it, and no peaks above 0.89.
function level(x: Float32Array, want: number): Float32Array {
  const w = Math.round(0.05 * RATE);
  const loud: number[] = [];
  for (let i = 0; i + w <= x.length; i += w) loud.push(x.subarray(i, i + w).reduce((n, v) => n + v * v, 0) / w);
  loud.sort((a, b) => b - a);
  const top = loud.slice(0, Math.max(1, loud.length >> 1));
  const gain = want / Math.sqrt(top.reduce((n, v) => n + v, 0) / top.length + 1e-9);
  return x.map((v) => {
    const y = v * gain;
    const a = Math.abs(y);
    return a < 0.6 ? y : Math.sign(y) * (0.6 + 0.29 * Math.tanh((a - 0.6) / 0.29));
  });
}
function mp3(x: Float32Array): Buffer {
  const enc = new Mp3Encoder(1, RATE, KBPS);
  const pcm = Int16Array.from(x, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767))));
  const out: Uint8Array[] = [];
  for (let i = 0; i < pcm.length; i += 1152) out.push(enc.encodeBuffer(pcm.subarray(i, i + 1152)));
  out.push(enc.flush());
  return Buffer.concat(out.map((b) => Buffer.from(b)));
}

// ---- Does it say what it should? ----

const ear = join(KIT, "ear");
const listener = existsSync(ear)
  ? new sherpa.OfflineRecognizer({ featConfig: { sampleRate: 16000, featureDim: 80 }, modelConfig: { transducer: { encoder: join(ear, "encoder.int8.onnx"), decoder: join(ear, "decoder.int8.onnx"), joiner: join(ear, "joiner.int8.onnx") }, tokens: join(ear, "tokens.txt"), modelType: "nemo_transducer", numThreads: shares > 1 ? 1 : 4, provider: "cpu" } })
  : null;
function heard(x: Float32Array): string {
  const s = listener.createStream();
  s.acceptWaveform({ samples: join_([quiet(0.3), x, quiet(0.3)]), sampleRate: RATE });
  listener.decode(s);
  return listener.getResult(s).text.trim();
}
// How many letters are off, for each there is. (Letters, not words: names are
// spelled a dozen ways.)
const letters = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
function off(want: string, got: string): number {
  const [a, b] = [letters(want), letters(got)];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] / Math.max(1, a.length);
}

// ---- Go ----

function record(tts: any, sid: number, l: Spoken): { sound: Float32Array; off: number; got: string; text: string } {
  const voice = CAST[l.who];
  let best: ReturnType<typeof record> | null = null;
  for (const nudge of [1, 0.93, 1.06, 0.87]) {
    const parts: Float32Array[] = [];
    const words: string[] = [];
    for (const piece of script(l.line)) {
      if (parts.length) parts.push(quiet(0.25));
      if (piece === "<snore>") parts.push(level(snore(voice.pitch), 0.07));
      else if (piece === "<hum>") parts.push(hum());
      else {
        const made = tts.generate({ text: piece, sid, speed: (voice.pace * (l.asleep ? 0.86 : 1) * nudge) / voice.pitch, enableExternalBuffer: false });
        parts.push(level(trim(resample(made.samples, voice.pitch)), 0.13));
        words.push(piece);
      }
    }
    const plain = join_(parts);
    const text = words.join(" ");
    const got = listener && text ? heard(plain) : text;
    const it = { sound: plain, off: off(text, got), got, text };
    if (!best || it.off < best.off - 0.02) best = it;
    if (best.off < 0.12) break;
  }
  const { fx } = voice;
  return { ...best!, sound: level(fx ? FX[fx](best!.sound) : best!.sound, l.asleep ? 0.085 : 0.13) };
}

const who = [...new Set(todo.map((l) => l.who))];
const doubtful: string[] = [];
let [seconds, bytes, done] = [0, 0, 0];
const started = Date.now();
for (let i = 0; i < who.length; i += SLOTS) {
  const some = who.slice(i, i + SLOTS);
  const tts = reader(some);
  for (const l of todo.filter((t) => some.includes(t.who))) {
    const r = record(tts, some.indexOf(l.who), l);
    const file = mp3(r.sound);
    writeFileSync(join(OUT, `${l.file}.mp3`), file);
    seconds += r.sound.length / RATE;
    bytes += file.length;
    if (r.off >= 0.12) doubtful.push(`${r.off.toFixed(2)} ${l.file} ${l.who}: ${r.text}  ->  ${r.got}`);
    if (++done % 25 === 0) console.log(`${done}/${todo.length}, ${Math.round(seconds)} s of sound in ${Math.round((Date.now() - started) / 1000)} s`);
  }
}
console.log(`${done} recorded: ${(seconds / 60).toFixed(1)} minutes, ${(bytes / 1e6).toFixed(1)} MB`);
if (doubtful.length) console.log(`Heard as something else (${doubtful.length}):\n${doubtful.sort().reverse().join("\n")}`);
