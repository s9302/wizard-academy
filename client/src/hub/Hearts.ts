// Sweethearts, as you see them (shared/src/romance.ts has the four of them, the
// server keeps the score): what you and they say, the thing they've lost, and
// the hearts. All of it is yours alone: nobody else sees who you're sweet on.

import * as THREE from "three";
import type { HeartDoMsg, Vec3 } from "../../../shared/src/protocol.ts";
import * as R from "../../../shared/src/romance.ts";
import { BYE } from "../../../shared/src/talk.ts";
import { sound } from "../audio/Sound.ts";
import { particles } from "../graphics/Particles.ts";
import { discard } from "../graphics/screen.ts";
import type { Choice } from "../npcs/Npcs.ts";
import type { Resident } from "../npcs/Residents.ts";
import { ball, build, ring, rod, type Shape } from "./Quests.ts";

const SEEN = 70; // m: from how far the hearts and the things are drawn
const { STEP } = R;

const SHAPES: Record<R.GiftKind, () => Shape[]> = {
  // A shield-shaped scale, glowing a little along its ridge.
  scale: () => [
    [new THREE.ConeGeometry(0.2, 0.42, 5), "#a8341f", [0, 0.24, 0], [1, 1, 0.3], [Math.PI, 0, 0]],
    [new THREE.ConeGeometry(0.05, 0.4, 4), "#ffb04a", [0, 0.25, 0.05], [1, 1, 0.6], [Math.PI, 0, 0], 1.1],
  ],
  compass: () => [
    [new THREE.CylinderGeometry(0.17, 0.17, 0.05, 28), "#b98a3a", [0, 0.2, 0], undefined, [1.1, 0, 0]],
    [new THREE.CylinderGeometry(0.145, 0.145, 0.055, 28), "#f6efdc", [0, 0.2, 0], undefined, [1.1, 0, 0]],
    [new THREE.BoxGeometry(0.03, 0.015, 0.22), "#c23b3b", [0, 0.215, 0.028], undefined, [1.1, 0.5, 0], 0.6],
    [ring(0.045, 0.012), "#b98a3a", [0, 0.375, -0.09]],
  ],
  medal: () => [
    [new THREE.CylinderGeometry(0.13, 0.13, 0.03, 28), "#d5dce8", [0, 0.15, 0], undefined, [Math.PI / 2, 0, 0]],
    [ring(0.12, 0.016), "#aeb8c8", [0, 0.15, 0]],
    [new THREE.BoxGeometry(0.06, 0.24, 0.012), "#2f9e5a", [-0.05, 0.36, 0], undefined, [0, 0, 0.35]],
    [new THREE.BoxGeometry(0.06, 0.24, 0.012), "#ece3cf", [0.05, 0.36, 0], undefined, [0, 0, -0.35]],
  ],
  // Six white petals round a yellow middle, open to the sky.
  flower: () => [
    [rod(0.012, 0.3), "#4f8f45", [0, 0.15, 0]],
    [ball(), "#4f8f45", [0.08, 0.1, 0], [0.09, 0.012, 0.035], [0, 0, 0.5]],
    ...[0, 1, 2, 3, 4, 5].map((i): Shape => {
      const a = (i * Math.PI) / 3;
      return [ball(), "#f2f4ff", [Math.cos(a) * 0.1, 0.33, Math.sin(a) * 0.1], [0.085, 0.018, 0.045], [0, -a, 0.35], 0.45];
    }),
    [ball(), "#ffe27a", [0, 0.33, 0], [0.045, 0.035, 0.045], undefined, 0.9],
  ],
};

function heartPicture(full: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const g = canvas.getContext("2d")!;
  g.beginPath();
  g.moveTo(48, 84);
  g.bezierCurveTo(8, 56, 6, 34, 14, 22);
  g.bezierCurveTo(24, 8, 42, 12, 48, 30);
  g.bezierCurveTo(54, 12, 72, 8, 82, 22);
  g.bezierCurveTo(90, 34, 88, 56, 48, 84);
  g.lineJoin = "round";
  g.lineWidth = 12;
  g.strokeStyle = "#3a0f1e";
  g.stroke();
  g.fillStyle = full ? "#ff5f8f" : "rgba(58, 15, 30, 0.55)";
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = full ? "#ffb3c8" : "#ff9dbb";
  g.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export type HeartCalls = {
  send(msg: HeartDoMsg): void;
  who(id: string): Resident | null;
  feed(text: string): void;
};

// In the Chronicle: how things stand, and what comes next.
export function nextStep(s: R.Sweetheart, step: number, partner?: R.Sweetheart): string {
  if (step === STEP.together) return "You're going out together.";
  if (step === STEP.parted) return "You parted as friends.";
  if (step === STEP.dated) return partner ? "You're good friends." : "You had a lovely evening. You could ask to go out together.";
  if (step === STEP.given) return `Would like to spend an evening with you, ${s.date.where}.`;
  if (step === STEP.found) return `You have ${s.gift.one}. Bring it back.`;
  if (step === STEP.met) return s.gift.hint;
  return "You haven't got to know each other yet.";
}

type Floating = { sprite: THREE.Sprite; born: number; from: THREE.Vector3; sway: number };

export class Hearts {
  log: R.HeartLog = {};
  private scene: THREE.Object3D;
  private calls: HeartCalls;
  private heard = false;
  private readonly full = heartPicture(true);
  private readonly hollow = heartPicture(false);
  private signs: { s: R.Sweetheart; sprite: THREE.Sprite }[];
  private things: { s: R.Sweetheart; body: THREE.Group }[] = [];
  private floating: Floating[] = [];
  private sparkAt = 0;
  private takenAt = -Infinity;

  constructor(scene: THREE.Object3D, calls: HeartCalls) {
    this.scene = scene;
    this.calls = calls;
    this.signs = R.SWEETHEARTS.map((s) => {
      const sprite = this.sprite(this.hollow, 0.42);
      sprite.visible = false;
      return { s, sprite };
    });
  }

  private sprite(map: THREE.Texture, size: number): THREE.Sprite {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
    sprite.scale.setScalar(size);
    this.scene.add(sprite);
    return sprite;
  }

  private step(s: R.Sweetheart): number {
    return this.log[s.id] ?? 0;
  }

  hear(log: R.HeartLog): void {
    this.log = log;
    this.heard = true;
    this.things = this.things.filter((t) => {
      if (this.step(t.s) === STEP.met) return true;
      this.scene.remove(t.body);
      discard(t.body);
      return false;
    });
    for (const s of R.SWEETHEARTS) {
      if (this.step(s) !== STEP.met || this.things.some((t) => t.s === s)) continue;
      const body = build(SHAPES[s.gift.kind]());
      body.position.set(...s.gift.at);
      this.scene.add(body);
      this.things.push({ s, body });
    }
  }

  news(who: R.SweetheartId, did: R.HeartDeed): void {
    const s = R.findSweetheart(who)!;
    if (did === "take") {
      sound.play("pickup", { volume: 0.7 });
      this.calls.feed(`You pick up ${s.gift.one}. Take it to ${s.name}!`);
      return;
    }
    if (did === "part") return this.calls.feed(`You and ${s.name} have parted ways.`);
    const together = did === "together" || did === "again";
    this.shower(who, together ? 16 : 6);
    sound.fx(together ? "victory" : "checkpoint", { volume: 0.5 });
    if (did === "meet") this.calls.feed(`${s.name} likes you. Find ${s.gift.one}: ${s.gift.hint}`);
    if (did === "give") this.calls.feed(`${s.name} would like to meet you ${s.date.where}.`);
    if (did === "date") this.calls.feed(`A lovely evening with ${s.name}.`);
    if (together) this.calls.feed(`You and ${s.name} are going out together!`);
  }

  // Hearts rising round somebody.
  private shower(who: string, count: number): void {
    const p = this.calls.who(who)?.avatar.position;
    if (!p) return;
    for (let i = 0; i < count; i++) {
      const sprite = this.sprite(this.full, 0);
      this.floating.push({ sprite, born: performance.now() + i * 90, from: new THREE.Vector3(p.x + (Math.random() - 0.5) * 1.1, p.y + 0.3 + Math.random() * 0.5, p.z + (Math.random() - 0.5) * 1.1), sway: Math.random() * 6 });
    }
  }

  prompt(p: Vec3): { label: string; act: () => void } | null {
    for (const { s } of this.things) {
      const [x, y, z] = s.gift.at;
      if (Math.hypot(p[0] - x, p[1] - 0.9 - y, p[2] - z) > R.GIFT_REACH) continue;
      return {
        label: `Pick up ${s.gift.one}`,
        act: () => {
          const now = performance.now();
          if (now - this.takenAt < 400) return;
          this.takenAt = now;
          this.calls.send({ t: "heartDo", do: "take", who: s.id });
        },
      };
    }
    return null;
  }

  // ---- What there is to say ----

  greets(who: string): string | null {
    const partner = R.partnerIn(this.log);
    return partner?.id === who ? partner.greets : null;
  }

  // Where they wanted to meet you, and not still on the way?
  private waiting(s: R.Sweetheart): boolean {
    const is = this.calls.who(s.id)?.is;
    return !!is && is.spot === s.date.spot && !is.going;
  }

  choices(who: string, asleep: boolean): Choice[] {
    const s = this.heard && !asleep ? R.findSweetheart(who) : undefined;
    if (!s) return [];
    const step = this.step(s);
    const go = (deed: R.HeartDeed) => () => this.calls.send({ t: "heartDo", do: deed, who: s.id });
    const mark = "♥" as const;
    const partner = R.partnerIn(this.log);
    const taken = !!partner && partner !== s;
    if (step === 0) {
      const { quiz } = s;
      // (The right answer isn't always in the same place.)
      const quizzing: Choice[] = [{ text: quiz.right, lines: [quiz.yes, s.lost], act: go("meet") }, ...quiz.wrong.map((text) => ({ text, lines: [quiz.no] }))];
      const by = (R.SWEETHEARTS.indexOf(s) + 1) % quizzing.length;
      return [{
        text: s.hello, mark, lines: [s.student],
        then: [
          { text: R.GROWN, lines: [quiz.ask], then: [...quizzing.slice(by), ...quizzing.slice(0, by)] },
          { text: R.PUPIL, lines: [R.PUPIL_ANSWER] },
        ],
      }];
    }
    if (step === STEP.met) return [{ text: R.HINT, mark, lines: [s.lost] }];
    if (step === STEP.found) return [{ text: s.gift.give, mark, lines: s.gift.thanks, act: go("give") }];
    if (step === STEP.given) {
      if (!this.waiting(s)) return [{ text: R.WHEN, mark, lines: [s.when] }];
      if (taken) return [{ text: s.date.ask, mark, lines: [s.taken] }];
      return [{ text: s.date.ask, mark, lines: s.date.lines, then: [{ text: s.date.say, mark, lines: s.date.end, act: go("date") }, { text: BYE }] }];
    }
    if (step === STEP.together) {
      return [
        ...s.sweet.map(({ say, lines }): Choice => ({ text: say, mark, lines })),
        { text: R.CHEEK, mark, lines: [s.cheek], act: () => this.shower(s.id, 5) },
        { text: R.PART, lines: [s.part.sure], then: [{ text: R.STAY }, { text: R.PART_SURE, lines: s.part.lines, act: go("part") }] },
      ];
    }
    const [text, deed] = step === STEP.parted ? ([s.again, "again"] as const) : ([s.ask, "together"] as const);
    return [taken ? { text, mark, lines: [s.taken] } : { text, mark, lines: s.yes, act: go(deed) }];
  }

  // ---- Every frame ----

  update(now: number, you: THREE.Vector3): void {
    const partner = R.partnerIn(this.log);
    for (const { s, sprite } of this.signs) {
      const step = this.step(s);
      const who = this.calls.who(s.id);
      const at = who?.avatar.position;
      // Full: your sweetheart, or somebody waiting for you. Hollow: might like
      // you. (Not while you're going out with somebody else.)
      const waits = step === STEP.found || (step === STEP.given && this.waiting(s));
      const full = partner === s || (!partner && waits);
      const on = this.heard && !!who && !!at && who.is.doing !== "sleep" && who.avatar.visible && at.distanceTo(you) < SEEN && (partner ? partner === s || step === STEP.found : true);
      sprite.visible = on;
      if (!on) continue;
      sprite.material.map = full ? this.full : this.hollow;
      const beat = full ? 1 + 0.12 * Math.max(0, Math.sin(now * 0.005)) ** 4 : 1;
      sprite.scale.setScalar(0.42 * beat);
      sprite.position.set(at!.x, at!.y + 0.95 + 1.15 * who!.avatar.scale.y + 0.04 * Math.sin(now * 0.003), at!.z);
    }
    const spark = now - this.sparkAt > 260;
    if (spark) this.sparkAt = now;
    for (const { s, body } of this.things) {
      const [x, y, z] = s.gift.at;
      body.visible = Math.hypot(you.x - x, you.y - y, you.z - z) < SEEN;
      if (!body.visible) continue;
      body.position.y = y + 0.12 + 0.05 * Math.sin(now * 0.002);
      body.rotation.y = now * 0.0008;
      if (spark) particles.emit({ at: [x, y + 0.35, z], count: 1, color: "#ffd0de", color2: "#ff7fa5", size: 0.1, spread: 0.35, up: 0.5, gravity: -0.1, life: 1.4 });
    }
    const clock = performance.now();
    this.floating = this.floating.filter(({ sprite, born, from, sway }) => {
      const t = (clock - born) / 2200;
      if (t < 0) return true;
      if (t >= 1) {
        this.scene.remove(sprite);
        sprite.material.dispose();
        return false;
      }
      sprite.position.set(from.x + 0.12 * Math.sin(sway + t * 7), from.y + t * 1.5, from.z);
      sprite.scale.setScalar(0.26 * Math.min(1, t * 6));
      sprite.material.opacity = Math.min(1, (1 - t) * 2);
      return true;
    });
  }

  dispose(): void {
    for (const { body } of this.things) {
      this.scene.remove(body);
      discard(body);
    }
    for (const { sprite } of [...this.signs, ...this.floating]) {
      this.scene.remove(sprite);
      sprite.material.dispose();
    }
    this.full.dispose();
    this.hollow.dispose();
    this.things = [];
    this.signs = [];
    this.floating = [];
  }
}
