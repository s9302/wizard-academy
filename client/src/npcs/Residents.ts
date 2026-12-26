// The people who live in the castle. Where each of them should be right now
// comes from their timetable (routines.ts); this puts them there and brings
// them to life: they look up when you come near, stop when you talk to them
// or stand in their way (and hurry a little afterwards, to catch up), and step
// aside for each other.

import * as THREE from "three";
import { HALL_STUDENTS } from "../../../shared/src/hallStudents.ts";
import { UNIFORMS } from "../../../shared/src/appearance.ts";
import type { Level } from "../../../shared/src/levels/types.ts";
import { PLAYER_HALF_HEIGHT, PLAYER_RADIUS } from "../../../shared/src/constants.ts";
import { segmentHitsCapsule } from "../../../shared/src/levels/geometry.ts";
import { type Npc, NPCS, onMyWay } from "../../../shared/src/npcs.ts";
import { animateAvatar, createAvatar, disguiseAvatar, disposeAvatar, fadeAvatar, feelAvatar, hauntAvatar, holdAvatar, isHeld, isSpeaking, sayAvatar, setAvatarBroom } from "../Avatar.ts";
import { isHidden } from "../graphics/occlusion.ts";
import type { Ground, Moves } from "../motion/avatarMotion.ts";
import { clamp, easing, wrap } from "../motion/ease.ts";
import { TIMETABLES } from "./castleLife.ts";
import { CASTLE_WAYS } from "./castleWays.ts";
import type { Playing, Vec3 } from "../audio/Sound.ts";
import { voices } from "../audio/voice.ts";
import type { Speaker } from "./Npcs.ts";
import { quality } from "../quality.ts";
import { makeRoutines, type Routine, type Where, whereIs } from "./routines.ts";

// Those who only fill the tables in the Great Hall. There are a lot of them, all
// in one room, so they're drawn more cheaply: no shadow from a sun that never
// reaches them, slower to update from afar, and half as many on Low.
const FILLING = new Map(HALL_STUDENTS.map((s, i) => [s.id, i]));

const FEET = 0.905;
const DRAW_RANGE = 80;
const ANIMATE_RANGE = 55;
const NOTICE = 5;
const NAME_RANGE = 8; // students' names, or a full hall would be all labels
const PATIENCE = 2500; // ms they wait for you to get out of the way

export type Resident = Speaker & {
  id: string;
  who: Npc;
  filling: boolean; // one of the many in the Great Hall
  routine: Routine;
  is: Where;
  tag: THREE.Object3D | null;
  tagRange: number;
  size: number; // as drawn now
  // Charmed (hub/Charms.ts): how big they are for now, how high they float (m),
  // and how far they've been pushed off their spot.
  growth: number;
  floats: boolean;
  lift: number;
  pushed: THREE.Vector3;
  pushing: THREE.Vector3; // ...and how much further they're still going
  behind: number; // ms late, from talking to you
  blocked: number; // ms you've been in the way
  aside: number; // m to the right, to let somebody by
  company: boolean; // someone to talk to
  before: THREE.Vector3;
  turning: number;
  glance: number;
  aloft: boolean;
  skipped: number;
  chat: { it: Playing; until: number } | null; // what you hear them say to the others
  chatted: boolean; // was talking to the others a moment ago
  said: number; // how many things they've said to them
  greeted: boolean; // has smiled at you, this time
};

// Whoever smiles anyway smiles at you when you come up to them.
const WARM = ["smile", "grin", "smirk", "wink"];
const CLOSE = 14; // from further away nobody sees a mouth move
const EARSHOT = 9; // m: close enough to make out what they say to each other
const CAROL = "La, laaa, loo, la. Ohhh, laa, la-la, looo.";

const mouth = ({ avatar: { position: p }, size }: Resident): Vec3 => [p.x, p.y + 0.6 * size, p.z];

export class Residents {
  readonly people: Resident[] = [];
  pinned: number | null = null; // for tests and pictures: always this moment (ms on the clock)
  private scene: THREE.Object3D;
  private frame = 0;

  constructor(scene: THREE.Object3D, level: Level) {
    this.scene = scene;
    const routines = makeRoutines(level, CASTLE_WAYS);
    let n = 0;
    for (const id of Object.keys(TIMETABLES)) {
      if (quality() === "low" && (FILLING.get(id) ?? 1) % 2 === 0) continue;
      const who = NPCS[id];
      const routine = routines.get(id)!;
      const pupil = UNIFORMS.includes(who.look.outfit);
      const avatar = createAvatar(6000 + n, who.name, who.look, false, { tagColor: pupil ? "#ffffff" : "#ffe58a" });
      const filling = FILLING.has(id);
      if (filling) avatar.traverse((o) => (o.castShadow = false));
      const size = who.size ?? 1;
      avatar.scale.setScalar(size);
      if (who.ghost) {
        hauntAvatar(avatar);
        fadeAvatar(avatar, 0.42);
      }
      const is = whereIs(routine, Date.now());
      avatar.position.set(is.at[0], is.at[1] + FEET * size, is.at[2]);
      avatar.rotation.y = is.yaw;
      scene.add(avatar);
      const tag = avatar.children.find((o) => (o as THREE.Sprite).isSprite) ?? null;
      tag?.scale.multiplyScalar(pupil ? 0.55 : 0.72); // (they sit close together)
      this.people.push({ id, voice: id, reach: size > 1.5 ? 2 * size : undefined, // (you needn't stand on a giant's feet)
         chat: null, filling, growth: 1, floats: false, lift: 0, pushed: new THREE.Vector3(), pushing: new THREE.Vector3(), name: who.name, avatar, lines: who.lines, who, routine, is, tag, tagRange: pupil ? NAME_RANGE : 28, size, behind: 0, blocked: 0, aside: 0, company: false, before: avatar.position.clone(), turning: 0, glance: 0, aloft: false, skipped: n++ % 10, chatted: false, said: n, greeted: false });
    }
  }

  // What someone has to say: first about what they're doing. (null: not one of us.)
  says(someone: Speaker): string[] | null {
    const p = this.people.find((r) => r === someone);
    if (!p) return null;
    const { doing, spot } = p.is;
    const here = Object.entries(p.who.at ?? {}).find(([start]) => doing !== "walk" && doing !== "sleep" && spot.startsWith(start));
    const first = here?.[1] ?? p.who.says?.[doing];
    if (doing === "sleep") return [first ?? "Zzz..."];
    if (first) return [first, ...p.lines];
    if (doing === "walk" && !p.who.ghost) {
      const going = onMyWay(spot);
      if (going) return [going, ...p.lines];
    }
    return p.lines;
  }

  asleep(someone: Speaker): boolean {
    return this.people.find((r) => r === someone)?.is.doing === "sleep";
  }

  // Has their hands free, and is standing about awake? (Anyone else: yes.)
  free(someone: Speaker): boolean {
    const p = this.people.find((r) => r === someone);
    return !p || (!p.is.going && !p.is.sit && !p.is.lie && !p.is.flying && p.is.doing !== "sleep");
  }

  update(now: number, dt: number, player: THREE.Vector3, clock: number, talkingTo: Speaker | null, ground?: Ground, playerSize = 1): void {
    const time = this.pinned ?? clock;
    this.frame++;
    for (const [i, p] of this.people.entries()) {
      const a = p.avatar;
      const mine = talkingTo === p;
      const near = a.position.distanceTo(player);

      // ---- Charmed ----
      const wasSize = p.size;
      p.size += ((p.who.size ?? 1) * p.growth - p.size) * easing(9, dt);
      a.scale.setScalar(p.size);
      if (isHeld(a, now)) {
        // Time stands still for them; they catch up afterwards.
        p.behind += dt * 1000;
        p.chat?.it.stop(0.1);
        p.chat = null;
        a.position.y += FEET * (p.size - wasSize);
        p.before.copy(a.position);
        a.visible = near < DRAW_RANGE;
        continue;
      }
      p.lift += ((p.floats ? 1.5 + 0.12 * Math.sin(now * 0.002) : 0) - p.lift) * easing(p.floats ? 2.2 : 4, dt);
      const slides = easing(9, dt);
      p.pushed.addScaledVector(p.pushing, slides);
      p.pushing.multiplyScalar(1 - slides);
      if (p.pushing.lengthSq() < 0.01) p.pushed.multiplyScalar(1 - easing(1.4, dt)); // (they walk back)

      // ---- When they are ----
      if (mine) p.behind += dt * 1000;
      else if (p.is.going && !p.who.ghost && !p.is.flying && this.inTheWay(p, player, playerSize) && p.blocked < PATIENCE) {
        p.blocked += dt * 1000;
        p.behind += dt * 1000;
      } else if (p.behind > 0) {
        const there = whereIs(p.routine, time);
        // (Sitting where they'd be sitting anyway: nobody can tell they're late.)
        if (!p.is.going && !there.going && there.spot === p.is.spot && there.doing === p.is.doing && !there.flying && !p.who.ghost) p.behind = 0;
        else p.behind = Math.max(0, p.behind - dt * 550);
      }
      if (near > 3) p.blocked = 0;
      const is = (p.is = whereIs(p.routine, time - p.behind));

      // ---- Where ----
      const right = is.going && !p.who.ghost && near < 40 ? this.stepAside(p) : 0;
      p.aside += (right - p.aside) * easing(4, dt);
      let y = is.at[1] + FEET * p.size;
      if (is.lie) y = is.at[1] + is.lie + 0.17 * p.size;
      else if (p.who.ghost) y += 0.25 + 0.09 * Math.sin(now * 0.0011 + p.routine.odd);
      a.position.set(is.at[0] + Math.cos(is.yaw) * p.aside + p.pushed.x, y + p.lift, is.at[2] - Math.sin(is.yaw) * p.aside + p.pushed.z);
      const vx = (a.position.x - p.before.x) / Math.max(dt, 1e-3);
      const vy = (a.position.y - p.before.y) / Math.max(dt, 1e-3);
      const vz = (a.position.z - p.before.z) / Math.max(dt, 1e-3);
      const jumped = p.before.distanceToSquared(a.position) > 1.5;
      p.before.copy(a.position);

      a.visible = near < DRAW_RANGE;
      if (is.flying !== p.aloft) setAvatarBroom(a, (p.aloft = is.flying));
      if (near > ANIMATE_RANGE) {
        a.rotation.y = is.yaw;
        continue;
      }
      if (p.tag) {
        p.tag.visible = near < p.tagRange && !is.lie;
        p.tag.position.y = (p.who.look.hat === "none" ? 1.3 : 1.72) - (is.sit ? 0.34 : 0); // (over the hat)
      }

      // ---- Which way they face ----
      const settled = !is.going && !is.sit && !is.lie && !is.flying;
      const asleep = is.doing === "sleep";
      const toYou = Math.atan2(-(player.x - a.position.x), -(player.z - a.position.z));
      const noticing = !asleep && !is.flying && (mine || near < NOTICE) && Math.abs(player.y - a.position.y) < 2.5;
      let yaw = is.yaw;
      if (mine && !is.sit && !is.lie && !asleep) yaw = toYou;
      else if (settled && noticing) {
        const away = wrap(toYou - yaw);
        if (Math.abs(away) > 0.9) yaw = toYou - Math.sign(away) * 0.45;
      }
      if (is.lie || jumped) {
        a.rotation.y = yaw;
        p.turning = 0;
      } else {
        const quick = is.flying ? 2 : 1;
        p.turning += (clamp(wrap(yaw - a.rotation.y) * 5.5 * quick, -4.5 * quick, 4.5 * quick) - p.turning) * easing(10, dt);
        a.rotation.y = wrap(a.rotation.y + p.turning * dt);
      }
      const look = wrap(toYou - a.rotation.y);
      const glance = noticing && Math.abs(look) < 1.7 ? clamp(look, -1.1, 1.1) : 0;
      p.glance += (glance - p.glance) * easing(5, dt);

      // ---- What they do ----
      // Out of sight they hardly move, and far away not every frame.
      const every = isHidden(a) ? 10 : near > 34 ? (p.filling ? 5 : 3) : near > 20 ? (p.filling ? 4 : 2) : p.filling && near > 9 ? 2 : 1;
      if (++p.skipped < every) continue;
      p.skipped = 0;
      if ((this.frame + i) % 60 < every) p.company = this.people.some((o) => o !== p && o.is.doing === is.doing && !o.is.going && o.avatar.position.distanceToSquared(a.position) < 7);
      const moves: Moves = p.who.ghost ? { vx: 0, vy: 0, vz: 0 } : jumped ? { vx: 0, vy: 0, vz: 0 } : { vx, vy, vz };
      moves.glance = p.glance;
      // (Now and then, and not all of them at once.)
      const beat = Math.floor(now / 5200 + p.routine.odd * 3.7) % 4;
      const chats = !is.going && ((is.doing === "teach" && beat !== 2) || (p.company && (is.doing === "rest" || is.doing === "eat") && beat === 0));
      const sings = !is.going && is.doing === "learn" && is.spot.startsWith("choir.");
      const talks = !mine && (chats || sings);
      if (p.chat) {
        // (Heard: they finish what they're saying.)
        if (now > p.chat.until || mine) p.chat = null;
        else p.chat.it.move(mouth(p));
      } else if (near < CLOSE && talks && (!p.chatted || (sings && !isSpeaking(a, now)))) {
        const line = sings ? CAROL : p.lines[p.said++ % p.lines.length];
        sayAvatar(a, line, now);
        if (!sings && !talkingTo && near < EARSHOT && Math.abs(player.y - a.position.y) < 2.5 && !isHidden(a)) {
          voices.chat(p.voice, line, mouth(p), now, (heard, it) => {
            const from = performance.now();
            p.chat = { it, until: from + heard.ms };
            sayAvatar(a, line, from, heard);
          });
        }
      } else if (p.chatted && !talks && !mine) sayAvatar(a, null, now);
      p.chatted = talks;
      moves.talk = mine ? !asleep && isSpeaking(a, now) : p.chat ? isSpeaking(a, now) : talks && (near >= CLOSE || isSpeaking(a, now));
      if (near > NOTICE + 2) p.greeted = false;
      else if (noticing && near < 3.5 && !p.greeted && !p.who.ghost) {
        p.greeted = true;
        if (WARM.includes(p.who.look.face)) feelAvatar(a, "joy", 1300, 0.55, now);
      }
      if (p.lift > 0.25) moves.air = true;
      if (is.sit) moves.sit = is.sit;
      if (is.lie) moves.lie = true;
      if (asleep) moves.asleep = true;
      if (is.doing === "eat" && is.sit) moves.busy = "eat";
      else if (is.doing === "read") moves.busy = "read";
      else if (is.doing === "learn" && is.sit && beat < 2) moves.busy = beat ? "read" : "work";
      else if (is.doing === "work" && beat !== 3) moves.busy = "work";
      if (is.going && !is.flying && p.lift < 0.05 && ground && near < 18 && Math.abs(vy) > 0.15) moves.floor = ground;
      animateAvatar(a, now, moves);
    }
  }

  // ---- Charms ----

  hold(p: Resident, ms: number, now: number): void {
    holdAvatar(p.avatar, ms, now);
  }
  disguise(p: Resident, model: THREE.Object3D | null): void {
    disguiseAvatar(p.avatar, model);
  }

  // Who's near there, awake and on their feet?
  near(at: THREE.Vector3, reach: number, high: number): string[] {
    const here = (p: Resident) => Math.hypot(p.avatar.position.x - at.x, p.avatar.position.z - at.z) < reach && Math.abs(p.avatar.position.y - at.y) < high;
    return this.people.filter((p) => p.avatar.visible && here(p) && !p.is.sit && !p.is.lie && !p.is.flying && !p.who.ghost).map((p) => p.id);
  }

  // The first of them this ray passes through (slack: or nearly), and how far off.
  whoAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number, slack: number): { who: Resident; far: number } | null {
    const to = from.clone().addScaledVector(dir, range).toArray();
    let best: { who: Resident; far: number } | null = null;
    for (const p of this.people) {
      if (!p.avatar.visible || p.avatar.position.distanceTo(from) > range + 2) continue;
      const t = segmentHitsCapsule(from.toArray(), to, p.avatar.position.toArray(), PLAYER_HALF_HEIGHT * p.size, PLAYER_RADIUS * p.size, slack);
      if (t !== null && (!best || t * range < best.far)) best = { who: p, far: t * range };
    }
    return best;
  }

  // Are you standing right in front of them?
  private inTheWay(p: Resident, player: THREE.Vector3, size: number): boolean {
    const a = p.avatar.position;
    const [dx, dz] = [player.x - a.x, player.z - a.z];
    const d = Math.hypot(dx, dz);
    if (d > 0.4 + PLAYER_RADIUS * (p.size + size) || Math.abs(player.y - a.y) > 1.5) return false;
    return d < 0.3 || (-Math.sin(p.is.yaw) * dx - Math.cos(p.is.yaw) * dz) / d > 0.5;
  }

  // Someone coming the other way, or standing about: keep right.
  private stepAside(p: Resident): number {
    const a = p.avatar.position;
    const [fx, fz] = [-Math.sin(p.is.yaw), -Math.cos(p.is.yaw)];
    for (const o of this.people) {
      if (o === p || o.is.sit || o.is.lie || o.who.ghost) continue;
      const [dx, dz] = [o.avatar.position.x - a.x, o.avatar.position.z - a.z];
      if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4 || Math.abs(o.avatar.position.y - a.y) > 1.2) continue;
      const ahead = dx * fx + dz * fz;
      if (ahead < -0.4 || ahead > 2.4 || Math.abs(dx * fz - dz * fx) > 0.8) continue;
      if (o.is.going && Math.cos(o.is.yaw - p.is.yaw) > 0.3) continue; // (the same way: they're walking together)
      return 0.32;
    }
    return 0;
  }

  dispose(): void {
    for (const p of this.people) {
      this.scene.remove(p.avatar);
      disposeAvatar(p.avatar);
    }
    this.people.length = 0;
  }
}
