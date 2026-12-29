// People in the world who aren't players: trial guides you can talk to (props
// of kind "npc"), students who wander about ("student"), and everyone who
// lives in the castle, who go by a timetable (Residents.ts). All of it runs in
// your own browser only; the server never hears about them, so they cost it
// nothing.
//
// To keep them cheap for your computer too, anyone far away stops animating
// and, further still, isn't drawn at all. Those behind a wall or behind your
// back hardly move either.

import * as THREE from "three";
import { randomAppearance } from "../../../shared/src/appearance.ts";
import type { Level } from "../../../shared/src/levels/types.ts";
import { NPCS, STUDENT_LINES } from "../../../shared/src/npcs.ts";
import { DEFAULT_LOOK, type Look, ROBES } from "../../../shared/src/unlocks.ts";
import { animateAvatar, createAvatar, disposeAvatar, emoteAvatar, fadeAvatar, hauntAvatar, isSpeaking, sayAvatar } from "../Avatar.ts";
import { YOU } from "../../../shared/src/voices.ts";
import { BYE, MORE, TOPICS } from "../../../shared/src/talk.ts";
import { sound, type Vec3 } from "../audio/Sound.ts";
import { type Heard, voices } from "../audio/voice.ts";
import { isHidden } from "../graphics/occlusion.ts";
import { wrap } from "../motion/ease.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import type { EmoteId } from "../../../shared/src/emotes.ts";
import { Residents } from "./Residents.ts";

const TALK_REACH = 2.8;
const ANIMATE_RANGE = 45;
const DRAW_RANGE = 80;
const WANDER_RADIUS = 7;
const STUDENT_SPEED = 1.3;
const STUDENT_ACCEL = 2.2; // m/s²: they set off and pull up over a step or so
const NOTICE = 5; // how close you come before they look at you

// Someone you can talk to.
// (reach: from how near, if not the usual. say: how one who isn't built like a
// person shows that they're talking. voice: whose, in scripts/voiceCast.ts.)
export type Speaker = { name: string; voice: string; avatar: THREE.Group; lines: string[]; reach?: number; say?: (line: string | null, heard: Heard | null) => void };

// Something you can say to them, and what comes of it: they answer (lines), and
// after that there's more to choose from (then), or everything there was before.
export type Choice = { text: string; lines?: string[]; act?: () => void; then?: Choice[]; mark?: "!" | "?" | "♥" };
type Talk = {
  person: Speaker;
  lines: string[];
  line: number;
  next: Choice[] | null; // to choose from after these lines (null: the usual)
  menu: Choice[] | null; // choosing now
  chosen: number;
  asleep: boolean;
  more: string[]; // the rest of what they'd tell anybody
};
type Person = Speaker & {
  home: THREE.Vector3; // feet height is home.y
  student: boolean;
  ghost: boolean;
  radius: number; // how far from home a student wanders
  target: THREE.Vector3 | null;
  waitUntil: number;
  speed: number;
  yaw: number; // the way they'd like to face
  turning: number; // how fast they're turning, rad/s
  glance: number; // how far the head is turned to look at you
  skipped: number; // how many frames they've stood still, out of sight
};

const mouth = ({ avatar: { position: p, scale } }: Speaker): Vec3 => [p.x, p.y + 0.6 * scale.y, p.z];

let seed = 1;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

export class Npcs {
  private scene: THREE.Object3D;
  private people: Person[] = [];
  private box: HTMLElement;
  private nameEl: HTMLElement;
  private lineEl: HTMLElement;
  private choicesEl: HTMLElement;
  private talking: Talk | null = null;
  errands: ((who: string, asleep: boolean) => Choice[]) | null = null; // what there is to say about those (hub/Quests.ts)
  greets: ((who: string) => string | null) | null = null; // what somebody who's fond of you says first (hub/Hearts.ts)
  readonly residents: Residents | null; // the castle's
  private now = 0; // the clock everyone's moved by, ms
  others: Speaker[] = []; // who else there is to talk to: in the forest (hub/Wilds.ts)

  constructor(scene: THREE.Object3D, level: Level) {
    this.scene = scene;
    seed = 777;
    let studentNo = 0;
    for (const prop of level.props ?? []) {
      if (prop.kind !== "npc" && prop.kind !== "student") continue;
      const def = prop.talk ? NPCS[prop.talk] : undefined;
      const student = prop.kind === "student";
      const look: Look = def?.look ?? {
        ...DEFAULT_LOOK,
        ...randomAppearance(studentNo * 131 + 17),
        robe: ROBES[1 + (studentNo % 9)],
      };
      if (!def && look.body === "girl") look.body = "pupil";
      const name = def?.name ?? prop.name ?? "Student";
      const avatar = createAvatar(5000 + studentNo++, name, look, false, { nameTag: !student, tagColor: "#ffe58a" });
      const home = new THREE.Vector3(...prop.pos);
      avatar.position.set(home.x, home.y + 0.9, home.z);
      avatar.rotation.y = prop.yaw ?? 0;
      scene.add(avatar);
      if (def?.ghost) {
        hauntAvatar(avatar);
        fadeAvatar(avatar, 0.42);
      }
      this.people.push({
        name,
        voice: def ? prop.talk! : "crowd",
        avatar,
        home,
        lines: def?.lines ?? [STUDENT_LINES[Math.floor(rand() * STUDENT_LINES.length)]],
        radius: prop.scale ?? WANDER_RADIUS,
        student: student || !!def?.ghost, // (ghosts drift about, too)
        ghost: !!def?.ghost,
        target: null,
        waitUntil: rand() * 4000,
        speed: 0,
        yaw: prop.yaw ?? 0,
        turning: 0,
        glance: 0,
        skipped: this.people.length % 10, // (not all of them in the same frame)
      });
    }
    this.residents = level.peopled ? new Residents(scene, level) : null;
    this.box = document.getElementById("dialogue")!;
    this.nameEl = document.getElementById("dialogue-name")!;
    this.lineEl = document.getElementById("dialogue-line")!;
    this.choicesEl = document.getElementById("dialogue-choices")!;
  }

  get count(): number {
    return this.people.length + (this.residents?.people.length ?? 0);
  }

  // Who's close enough to talk to (for the "E · Talk to ..." hint), or null.
  nearest(p: THREE.Vector3): string | null {
    const person = this.closest(p);
    return person ? person.name : null;
  }

  private closest(p: THREE.Vector3): Speaker | null {
    let best: Speaker | null = null;
    let bestD = Infinity;
    for (const person of [...this.people, ...(this.residents?.people ?? []), ...this.others] as Speaker[]) {
      const d = Math.hypot(person.avatar.position.x - p.x, person.avatar.position.z - p.z);
      if (d < (person.reach ?? TALK_REACH) && d < bestD && Math.abs(person.avatar.position.y - p.y) < (person.reach ? 3 : 2)) {
        best = person;
        bestD = d;
      }
    }
    return best;
  }

  get isTalking(): boolean {
    return this.talking !== null;
  }

  // E: start talking to whoever is nearest, or show the next line.
  // Returns true if E was used up here.
  interact(p: THREE.Vector3): boolean {
    const t = this.talking;
    if (t?.menu) {
      this.pick(t.chosen);
      return true;
    }
    if (t) {
      if (t.line + 1 < t.lines.length) {
        t.line++;
        this.show();
      } else this.offer(t.next);
      sound.play("select", { volume: 0.4 });
      return true;
    }
    const person = this.closest(p);
    if (!person) return false;
    const asleep = this.residents?.asleep(person) ?? false;
    const fond = asleep ? null : (this.greets?.(person.voice) ?? null);
    const all = [...(fond ? [fond] : []), ...(this.residents?.says(person) ?? person.lines)];
    this.talking = { person, lines: all, line: 0, next: null, menu: null, chosen: 0, asleep, more: all.slice(1) };
    // (Whoever there's nothing to ask just says what they have to say.)
    if (this.usual(this.talking).length > 1) this.talking.lines = all.slice(0, 1);
    if ("target" in person) person.target = null; // stop wandering to talk
    sound.play("bookOpen", { volume: 0.5 });
    this.show();
    return true;
  }

  // ---- What you can say ----

  get choosing(): boolean {
    return !!this.talking?.menu;
  }

  private usual(t: Talk): Choice[] {
    const all = this.errands?.(t.person.voice, t.asleep) ?? [];
    if (!t.asleep) {
      for (const { ask, answer } of TOPICS[t.person.voice] ?? []) all.push({ text: ask, lines: answer });
      if (t.more.length) all.push({ text: MORE, lines: t.more });
    }
    return [...all, { text: BYE }];
  }

  private offer(choices: Choice[] | null): void {
    const t = this.talking!;
    const menu = choices ?? this.usual(t);
    if (menu.length < 2) return this.stop();
    t.menu = menu;
    t.chosen = 0;
    this.choicesEl.replaceChildren(
      ...menu.map((c, i) => {
        const row = document.createElement("div");
        const key = document.createElement("b");
        key.textContent = String(i + 1);
        row.append(key, c.text);
        if (c.mark) row.dataset.mark = c.mark;
        return row;
      }),
    );
    this.choicesEl.hidden = false;
    this.box.dataset.more = "Number, or scroll and E";
    this.highlight();
  }

  private highlight(): void {
    for (const [i, row] of [...this.choicesEl.children].entries()) row.classList.toggle("on", i === this.talking!.chosen);
  }

  // number: the key you pressed; steps: how far the wheel turned; clicked: the
  // one that's lit up, please.
  choose(number: number | null, steps: number, clicked: boolean): void {
    const t = this.talking;
    if (!t?.menu) return;
    if (number) return this.pick(number - 1);
    if (clicked) return this.pick(t.chosen);
    if (!steps) return;
    t.chosen = (((t.chosen + steps) % t.menu.length) + t.menu.length) % t.menu.length;
    this.highlight();
    sound.play("click", { volume: 0.25 });
  }

  private pick(i: number): void {
    const t = this.talking!;
    const c = t.menu?.[i];
    if (!c) return;
    t.menu = null;
    this.choicesEl.hidden = true;
    sound.play("select", { volume: 0.4 });
    c.act?.();
    if (!c.lines) return this.stop();
    t.lines = c.lines;
    t.line = 0;
    t.next = c.then ?? null;
    this.show(c.text);
  }

  // You waved, bowed, cheered: whoever is nearest does the same back.
  private answer: { person: Speaker; e: EmoteId; at: number } | null = null;
  emoted(e: EmoteId, p: THREE.Vector3): void {
    if (e !== "wave" && e !== "bow" && e !== "cheer" && e !== "laugh") return;
    const near = [...this.people, ...(this.residents?.people ?? [])].filter((x) => x.avatar.visible && x.avatar.position.distanceTo(p) < 6 && Math.abs(x.avatar.position.y - p.y) < 2 && (this.residents?.free(x) ?? true));
    const person = near.sort((a, b) => a.avatar.position.distanceTo(p) - b.avatar.position.distanceTo(p))[0];
    if (person) this.answer = { person, e, at: this.now + 650 };
  }

  // said: what you've just picked to say to them.
  private show(said?: string): void {
    const t = this.talking!;
    this.nameEl.textContent = t.person.name; // textContent: plain text only
    this.lineEl.textContent = t.lines[t.line];
    const { person } = t;
    const line = t.lines[t.line];
    this.speak(person, null); // (until the recording is here)
    voices.tell([...(said ? [{ who: YOU, line: said }] : []), { who: person.voice, line, at: mouth(person), starts: (heard) => this.speak(person, line, heard) }]);
    if (t.line + 1 < t.lines.length) voices.prepare(person.voice, t.lines[t.line + 1]);
    const last = t.line === t.lines.length - 1;
    this.box.dataset.more = last && !t.next && this.usual(t).length < 2 ? "E to close" : last ? "E to answer" : "E for more";
    this.box.hidden = false;
  }

  private speak(person: Speaker, line: string | null, heard: Heard | null = null): void {
    if (person.say) person.say(line, heard);
    else sayAvatar(person.avatar, line, this.now, heard);
  }

  stop(): void {
    if (this.talking) {
      this.speak(this.talking.person, null);
      voices.hush();
    }
    this.talking = null;
    this.choicesEl.hidden = true;
    this.box.hidden = true;
  }

  // clock: the server's, ms (the castle's people live by it). ground: for their feet, on stairs.
  update(time: number, dt: number, player: THREE.Vector3, clock = Date.now(), ground?: Ground, playerSize = 1): void {
    const now = (this.now = time * 1000);
    if (this.answer && now > this.answer.at) {
      emoteAvatar(this.answer.person.avatar, this.answer.e, now);
      this.answer = null;
    }
    // Walked off mid-conversation.
    if (this.talking && this.talking.person.avatar.position.distanceTo(player) > (this.talking.person.reach ?? TALK_REACH) + 2.5) this.stop();
    if (this.talking) voices.from(mouth(this.talking.person));
    this.residents?.update(now, dt, player, clock, this.talking?.person ?? null, ground, playerSize);
    for (const person of this.people) {
      const a = person.avatar;
      const d = a.position.distanceTo(player);
      a.visible = d < DRAW_RANGE;
      if (d > ANIMATE_RANGE) continue;
      const talkingToMe = this.talking?.person === person;
      const toYou = Math.atan2(-(player.x - a.position.x), -(player.z - a.position.z));
      let pace = 0;
      if (person.student && !talkingToMe) {
        if (!person.target && now >= person.waitUntil) {
          const ang = rand() * Math.PI * 2;
          const r = rand() * person.radius;
          person.target = new THREE.Vector3(person.home.x + Math.cos(ang) * r, person.home.y, person.home.z + Math.sin(ang) * r);
        }
        if (person.target) {
          const dx = person.target.x - a.position.x;
          const dz = person.target.z - a.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.15) {
            person.target = null;
            person.waitUntil = now + 2000 + rand() * 6000;
          } else {
            // They walk the way they face, so they turn around first and
            // curve onto their way instead of sliding, and slow down to stop.
            person.yaw = Math.atan2(-dx, -dz);
            const off = Math.abs(wrap(person.yaw - a.rotation.y));
            pace = off > 1.2 ? 0 : Math.min(STUDENT_SPEED * Math.cos(Math.min(1.4, off)), Math.sqrt(2 * STUDENT_ACCEL * Math.max(0, dist - 0.1)) + 0.12);
          }
        }
      }
      const most = STUDENT_ACCEL * dt;
      person.speed += Math.max(-most, Math.min(most, pace - person.speed));
      const [vx, vz] = [-Math.sin(a.rotation.y) * person.speed, -Math.cos(a.rotation.y) * person.speed];
      a.position.x += vx * dt;
      a.position.z += vz * dt;
      // When you come close they look at you, and turn if that's too far for
      // a neck (or if you're talking).
      const noticing = talkingToMe || d < NOTICE;
      const walking = person.speed > 0.1 || pace > 0;
      if (!walking && noticing) {
        const away = wrap(toYou - person.yaw);
        if (talkingToMe) person.yaw = toYou;
        else if (Math.abs(away) > 0.9) person.yaw = toYou - Math.sign(away) * 0.45;
      }
      // Turning speeds up and slows down too (a spring that doesn't swing past).
      const k = 1 - Math.exp(-dt * 9);
      person.turning += (Math.max(-3.4, Math.min(3.4, wrap(person.yaw - a.rotation.y) * 4.5)) - person.turning) * k;
      a.rotation.y = wrap(a.rotation.y + person.turning * dt);
      const look = wrap(toYou - a.rotation.y);
      const glance = noticing && Math.abs(look) < 1.7 ? Math.max(-1.1, Math.min(1.1, look)) : 0;
      person.glance += (glance - person.glance) * (1 - Math.exp(-dt * 5));
      // (A ghost glides, a little off the floor.)
      if (person.ghost) a.position.y = person.home.y + 1.15 + 0.09 * Math.sin(time * 1.1 + person.home.x);
      // Somebody you can't see needn't move every finger: just now and then, so
      // they aren't caught standing on one leg when you come round the corner.
      if (isHidden(a) && ++person.skipped < 10) continue;
      person.skipped = 0;
      const talk = talkingToMe && isSpeaking(a, now);
      animateAvatar(a, now, person.ghost ? { vx: 0, vy: 0, vz: 0, glance: person.glance, talk } : { vx, vy: 0, vz, glance: person.glance, talk });
    }
  }

  dispose(): void {
    this.stop();
    voices.silence();
    for (const person of this.people) {
      this.scene.remove(person.avatar);
      disposeAvatar(person.avatar);
    }
    this.people = [];
    this.residents?.dispose();
  }
}
