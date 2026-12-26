// The animals of the Forbidden Forest, as you see them. The server says where
// they are ten times a second (server/src/rooms/Wilds.ts); they're shown a moment
// in the past, on a smooth path through those places (motion/Track.ts), and move
// their own legs (motion/forest.ts). How high they stand isn't sent: that's
// wherever the forest's floor is.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { CREATURE_DELAY_MS } from "../../../shared/src/constants.ts";
import { DOES, KINDS, type Wild, WILDS } from "../../../shared/src/levels/forestLife.ts";
import { segmentHitsCapsule } from "../../../shared/src/levels/geometry.ts";
import type { StungMsg, WildsMsg } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { beast, type Beast } from "../graphics/beast.ts";
import { redden, stomp } from "../graphics/creatureFx.ts";
import { discard } from "../graphics/screen.ts";
import type { Forest } from "../levels/Forest.ts";
import type { Creature } from "../motion/creature.ts";
import { clamp, easing, wrap } from "../motion/ease.ts";
import { Horse, moverFor } from "../motion/forest.ts";
import { Track } from "../motion/Track.ts";
import type { Speaker } from "../npcs/Npcs.ts";
import type { Charmable } from "./Charms.ts";

const DRAWN = 78; // m: beyond that the mist has them
const MOVES = 48; // m: and from here on they only slide along
const QUIET_MS = 1500; // nothing heard for this long: they aren't there anymore

type View = {
  def: Wild;
  root: THREE.Group; // at its middle
  model: Beast;
  mover: Creature;
  track: Track<number>;
  does: number; // what the server says it does
  landAt: number; // when Grawp's wave gets to the top
  growth: number; // charmed bigger or smaller: so much now,
  wants: number; // and in the end
  held: number; // frozen until then (performance.now())
  floats: number;
  up: number; // how far it has floated up (m)
  mask: THREE.Object3D | null; // what it has been turned into
  speaks: Speaker | null;
  talkUntil: number;
  body: RAPIER.Collider | null; // you can't walk through the big ones
};

export class Wilds {
  readonly speakers: Speaker[] = [];
  private views: View[];
  private heard = -Infinity;
  private now = 0;
  private last = 0;
  private forest: Forest;
  private scene: THREE.Object3D;
  private world: RAPIER.World;
  private shown = true; // (at first, so their shaders are made with everything else's)

  constructor(scene: THREE.Object3D, world: RAPIER.World, forest: Forest) {
    this.scene = scene;
    this.world = world;
    this.forest = forest;
    this.views = WILDS.map((def) => {
      const model = beast(def.model, undefined, undefined, def.colors);
      const root = new THREE.Group();
      root.add(model.body);
      root.name = def.id;
      scene.add(root);
      const solid = def.kind === "grawp" || def.kind === "centaur" || def.kind === "hippogriff" || def.roam === 0;
      const v: View = {
        def, root, model, mover: moverFor(def.kind, model.joints, (x, z, hard) => stomp(root, KINDS.grawp.high, x, z, hard * 1.3, 1.5)),
        track: new Track(), does: 0, landAt: Infinity, growth: 1, wants: 1, held: 0, floats: 0, up: 0, mask: null, speaks: null, talkUntil: 0,
        body: solid ? world.createCollider(RAPIER.ColliderDesc.cylinder(KINDS[def.kind].high * def.size, Math.min(1.5, KINDS[def.kind].wide * def.size * 0.75)).setTranslation(0, -200, 0), world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())) : null,
      };
      if (def.lines) {
        v.speaks = { name: def.name, voice: def.id, avatar: root, lines: def.lines, reach: 2.6 + KINDS[def.kind].wide * def.size, say: (line, heard) => (v.talkUntil = line ? this.now + (heard?.ms ?? 900 + line.length * 45) : 0) };
        this.speakers.push(v.speaks);
      }
      return v;
    });
  }

  // The server's news. now: when it was heard.
  hear(msg: WildsMsg): void {
    const now = performance.now();
    const fresh = now - this.heard > QUIET_MS;
    this.heard = now;
    for (const [i, [x, z, yaw, does]] of msg.at.entries()) {
      const v = this.views[i];
      if (!v) continue;
      if (fresh) v.track.clear();
      v.track.push(msg.time, [x, 0, z], yaw, does);
      if (does !== v.does) this.turnsTo(v, does, now);
    }
  }

  // What it starts to do is shown at once (see motion/creature.ts).
  private turnsTo(v: View, does: number, now: number): void {
    const { kind, size } = v.def;
    const at = v.root.position.toArray() as [number, number, number];
    v.does = does;
    if (v.mover instanceof Horse) {
      const { mood } = v.mover;
      mood.graze = does === DOES.graze ? 1 : 0;
      mood.bow = does === DOES.bow ? 1 : 0;
      mood.rear = does === DOES.rear ? 1 : 0;
      if (does === DOES.rear) sound.fx("roar", { at, volume: 0.7, rate: 2.3 });
    } else if (kind === "spider") {
      if (does === DOES.rear) {
        v.mover.draw("bite", 480, now);
        sound.fx("hiss", { at, volume: 0.55, rate: 2 / Math.sqrt(size) });
      } else if (does === DOES.bite) {
        v.mover.land(now);
        sound.fx("snap", { at, volume: 0.45, rate: 1.7 });
      }
    } else if (does === DOES.wave) {
      v.mover.draw("wave", 700, now);
      v.landAt = now + 720;
      sound.fx("mumble", { at, volume: 0.9, rate: 0.42 });
    }
  }

  // You were bitten, thrown or bowed to: what to call it.
  news({ by, n }: StungMsg): string {
    const name = WILDS.find((w) => w.id === by)?.name ?? "Something";
    if (n < 0) return `${name} bows back. You may come closer.`;
    if (n === 0) return `${name} rears up and throws you back. Nobody told you to bow first? (G)`;
    return [
      "A spider bites you. It isn't alone.",
      "Another bite! They don't like light, and a charm sends one running.",
      "Your legs are going numb. One more and they have you: run!",
      "Everything turns white and sticky... You wake up at the edge of the forest, wrapped in silk. Hagrid must have come by.",
    ][Math.min(3, n - 1)];
  }

  // Every frame. serverNow: the server's clock; you: your middle.
  update(serverNow: number, you: THREE.Vector3, eye: THREE.Vector3): void {
    const now = (this.now = performance.now());
    const dt = clamp((now - this.last) / 1000, 0, 0.1);
    this.last = now;
    const here = now - this.heard < QUIET_MS;
    if (!here) {
      if (this.shown) for (const v of this.views) this.hide(v);
      this.shown = false;
      return;
    }
    this.shown = true;
    for (const v of this.views) this.move(v, serverNow, now, dt, you, eye);
  }

  private hide(v: View): void {
    v.root.visible = false;
    v.root.position.y = -200;
    v.body?.parent()?.setTranslation({ x: 0, y: -200, z: 0 }, false);
  }

  private move(v: View, serverNow: number, now: number, dt: number, you: THREE.Vector3, eye: THREE.Vector3): void {
    const pose = v.track.pose(serverNow - CREATURE_DELAY_MS);
    if (!pose) return this.hide(v);
    const { def, root, mover } = v;
    const { x, z } = pose;
    const floor = this.forest.heightAt(x, z) ?? 0;
    v.growth += (v.wants - v.growth) * easing(5, dt);
    v.up += ((now < v.floats ? 1.6 : 0) - v.up) * easing(1.8, dt);
    const size = def.size * v.growth;
    const high = KINDS[def.kind].high * size;
    root.position.set(x, floor + high + v.up, z);
    root.rotation.y = pose.yaw;
    root.scale.setScalar(size);
    const away = root.position.distanceTo(eye);
    root.visible = away < DRAWN;
    this.stand(v, you, high);
    if (away > MOVES || now < v.held) return;

    if (now > v.landAt) {
      v.landAt = Infinity;
      mover.land(now);
    }
    if (mover instanceof Horse) {
      const { mood } = mover;
      const near = Math.hypot(you.x - x, you.z - z);
      const look = wrap(Math.atan2(-(you.x - x), -(you.z - z)) - pose.yaw);
      mood.look = near < 9 && v.does !== DOES.graze && Math.abs(look) < 2 ? clamp(look, -1.25, 1.25) : 0;
      mood.talk = now < v.talkUntil ? 1 : 0;
    }
    // It moves in its own size: a foal takes as many steps as a mare's shadow
    // twice as long, so everything it's told is in its own meters.
    const k = 1 / size;
    const slope = Math.hypot(pose.vx, pose.vz) > 0.2 ? ((this.forest.heightAt(x + pose.vx * 0.2, z + pose.vz * 0.2) ?? floor) - floor) / 0.2 : 0;
    mover.update({
      now, dt, x: x * k, y: root.position.y * k, z: z * k, yaw: pose.yaw, vx: pose.vx * k, vy: slope * k, vz: pose.vz * k,
      ground: v.up > 0.05 ? undefined : (gx, _y, gz) => {
        const h = this.forest.heightAt(gx * size, gz * size);
        return h === null ? null : h * k;
      },
    });
    if (def.kind === "spider") redden(v.model.mats, mover.act.up * 0.45, Infinity);
  }

  // The big ones are in your way. (Should one end up right where you are, it
  // isn't solid until you're out of it.)
  private stand(v: View, you: THREE.Vector3, high: number): void {
    const { body, root } = v;
    const holder = body?.parent();
    if (!body || !holder) return;
    const { x, y, z } = root.position;
    const near = Math.hypot(you.x - x, you.z - z);
    body.setEnabled(near < 30 && (near > body.radius() + 0.36 || you.y > y + high + 0.9));
    holder.setNextKinematicTranslation({ x, y: y - v.up, z });
  }

  // ---- Charms ----

  // The first of them this ray passes through, and how far off.
  whoAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number, slack: number): { who: Wild; far: number } | null {
    const to = from.clone().addScaledVector(dir, range).toArray();
    let best: { who: Wild; far: number } | null = null;
    for (const v of this.views) {
      if (!v.root.visible || !this.shown || v.root.position.distanceTo(from) > range + 4) continue;
      const { high, wide } = KINDS[v.def.kind];
      const s = v.def.size * v.growth;
      const t = segmentHitsCapsule(from.toArray(), to, v.root.position.toArray(), Math.max(0, high - wide) * s, wide * s, slack);
      if (t !== null && (!best || t * range < best.far)) best = { who: v.def, far: t * range };
    }
    return best;
  }

  charmable(id: number | string): Charmable | null {
    const v = this.views.find((x) => x.def.id === id);
    if (!v) return null;
    return {
      name: v.def.name,
      body: () => v.root,
      at: () => v.root.position,
      resize: (size) => (v.wants = size),
      hold: (ms) => (v.held = ms ? performance.now() + ms : 0),
      float: (ms) => (v.floats = ms ? performance.now() + ms : 0),
      shove: () => {}, // (the server moves them)
      disguise: (model) => {
        if (v.mask) {
          v.root.remove(v.mask);
          discard(v.mask);
        }
        v.mask = model;
        v.model.body.visible = !model;
        if (!model) return;
        model.position.y -= KINDS[v.def.kind].high - 0.9; // (made for someone whose middle is 0.9 m up)
        v.root.add(model);
      },
      feel: () => {},
    };
  }

  dispose(): void {
    for (const v of this.views) {
      this.scene.remove(v.root);
      discard(v.root);
      const holder = v.body?.parent();
      if (holder) this.world.removeRigidBody(holder);
    }
    this.views = [];
  }
}
