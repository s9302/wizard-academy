// The brain of a tag/infection bot. Each tick it looks at where everyone is
// and decides where to walk, and (as a chaser) whom to tag. It never cheats:
// it moves at most BOT speeds, and its tags go through the same server checks
// as a real player's (ChaseRoom.handleTag).
//
//  - Chaser: walk a path to the nearest runner; tag when close.
//  - Runner: when a chaser is near, pick a spot far from the chasers (and not
//    past them) and run there; otherwise wander.
//  - Between rounds: wander slowly.
//  - With brooms on, a chaser takes to the air after someone who's flying, high
//    up or far off, and a runner to get away.
//  - With the Knight's grapple on, a chaser yanks a runner who's a few
//    meters to 18 m away and roughly level with it (the same server checks).

import { BROOM_BOOST, BROOM_SPEED, EYE_HEIGHT, RUN_SPEED, WALK_SPEED } from "../../../shared/src/constants.ts";
import type { FlightRoom } from "../../../shared/src/flight.ts";
import type { Box } from "../../../shared/src/levels/types.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import type { Player } from "../rooms/Room.ts";
import { BotWalker, flatDist, type Vec2 } from "./BotWalker.ts";

// A bit slower than a running player, so bots are catchable and escapable.
const CHASE_SPEED = RUN_SPEED * 0.85;
const FLEE_SPEED = RUN_SPEED * 0.82;
const WANDER_SPEED = WALK_SPEED * 0.6;
const FLY_CHASE = BROOM_SPEED * BROOM_BOOST * 0.85;
const FLY_FLEE = BROOM_SPEED * BROOM_BOOST * 0.8;
const FLY_WANDER = 5;
const FAR_OFF = 14; // m: worth a broom
const HIGH_UP = 1.8; // m
const DANGER_RADIUS = 14; // a chaser closer than this makes a runner flee
const TAG_REACH = 1.7; // bots tag from a bit closer than the max, like people

export type BotView = {
  now: number;
  dt: number; // seconds since last tick
  me: Player;
  others: Player[];
  chasers: Set<number>;
  playing: boolean;
  grapple: boolean; // the room has the Knight's grapple on
  brooms: boolean; // they're on
  sky: FlightRoom; // how far you can fly
  boxes: Box[];
};

// grapple: a direction to fire the grapple in this tick (or null).
export type BotAction = { p: Vec3; ry: number; tag: number | null; grapple: Vec3 | null };

const GRAPPLE_EVERY_MS = 8_500;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const far = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class ChaseBot extends BotWalker {
  private grappleAt = 0;
  private refuge: { p: Vec3; until: number } | null = null; // where it's flying to

  think(view: BotView): BotAction {
    const { me, now } = view;
    this.sync(me);

    const amChaser = view.chasers.has(me.conn.id);
    const runners = view.others.filter((p) => !view.chasers.has(p.conn.id));
    const chasers = view.others.filter((p) => view.chasers.has(p.conn.id));
    let speed = WANDER_SPEED;
    let tag: number | null = null;
    let grapple: Vec3 | null = null;
    // Through the air: where to, how fast, and is it after someone there?
    let air: { to: Vec3; speed: number; chasing: boolean } | null = null;

    if (view.playing && amChaser && runners.length) {
      const away = this.broom ? far : (a: Vec3, b: Vec3) => flatDist(a, b);
      const target = runners.reduce((a, b) => (away(me.p, a.p) < away(me.p, b.p) ? a : b));
      speed = CHASE_SPEED * this.tuning.speed;
      if (now >= this.replanAt) this.planTo([target.p[0], target.p[2]], now, 400);
      const d = Math.hypot(target.p[0] - me.p[0], target.p[1] - me.p[1], target.p[2] - me.p[2]);
      if (d <= TAG_REACH) tag = target.conn.id;
      // Grapple them in from a distance (a little randomness, like a person).
      const flat = flatDist(me.p, target.p);
      if (view.grapple && now >= this.grappleAt && flat > 3 && flat < 18 && Math.abs(target.p[1] - me.p[1]) < 3 && Math.random() < 0.15) {
        const o: Vec3 = [me.p[0], me.p[1] + EYE_HEIGHT, me.p[2]];
        const dv: Vec3 = [target.p[0] - o[0], target.p[1] - o[1], target.p[2] - o[2]];
        const l = Math.hypot(dv[0], dv[1], dv[2]) || 1;
        grapple = [dv[0] / l, dv[1] / l, dv[2] / l];
        this.grappleAt = now + GRAPPLE_EVERY_MS;
      }
      // Close and on the same level: run straight at them.
      if (this.grid.air || this.broom || target.broom || flat > FAR_OFF || target.p[1] - me.p[1] > HIGH_UP) air = { to: target.p, speed: FLY_CHASE * this.tuning.speed, chasing: true };
      if (flatDist(me.p, target.p) < 3 && Math.abs(target.p[1] - me.p[1]) < 0.5 && this.grid.clearLine([me.p[0], me.p[2]], [target.p[0], target.p[2]])) {
        this.path = [[target.p[0], target.p[2]]];
      }
    } else if (view.playing && !amChaser && chasers.length) {
      const nearest = Math.min(...chasers.map((c) => flatDist(me.p, c.p)));
      if (nearest < DANGER_RADIUS && view.brooms) air = { to: this.airSpot(me, chasers, view.sky, now), speed: FLY_FLEE, chasing: false };
      if (nearest < DANGER_RADIUS) {
        speed = FLEE_SPEED;
        if (now >= this.replanAt || !this.path.length) this.planTo(this.fleeSpot(me, chasers), now, 1200);
      } else {
        this.wander(now);
      }
    } else {
      this.wander(now);
    }

    if (!air && this.grid.air && view.brooms) air = { to: this.roam(view.sky, now), speed: FLY_WANDER, chasing: false };
    const sky = { room: view.sky, boxes: view.boxes };
    if (this.rideIf(air !== null, view.brooms ? sky : null, now)) {
      const to = air?.to ?? this.refuge?.p ?? me.p;
      return { p: this.fly(to, air?.speed ?? FLY_WANDER, now, view.dt, sky, view.brooms, air?.chasing ?? false), ry: this.ry, tag, grapple };
    }
    const p = this.step(me.p, speed, view.dt);
    return { p, ry: this.ry, tag, grapple };
  }

  // The same in the air; it keeps to it until it's there, or they are.
  private airSpot(me: Player, chasers: Player[], sky: FlightRoom, now: number): Vec3 {
    const { refuge } = this;
    if (refuge && now < refuge.until && far(me.p, refuge.p) > 3 && chasers.every((c) => far(c.p, refuge.p) > 8)) return refuge.p;
    let best: Vec3 = me.p;
    let bestScore = -Infinity;
    for (let i = 0; i < 14; i++) {
      const [x, z] = this.grid.randomSpot();
      const floor = this.grid.floorAt(x, z);
      const spot: Vec3 = [x, floor + 2 + Math.random() * Math.max(0, sky.top - floor - 2), z];
      const blocked = chasers.some((c) => far(me.p, c.p) < 12 && dot(sub(spot, me.p), sub(c.p, me.p)) > 0);
      const score = Math.min(...chasers.map((c) => far(spot, c.p))) - (blocked ? 30 : 0);
      if (score > bestScore) [bestScore, best] = [score, spot];
    }
    this.refuge = { p: best, until: now + 2500 };
    return best;
  }

  // Of a handful of random spots, the one furthest from the chasers, ignoring
  // spots that mean running past a chaser.
  private fleeSpot(me: Player, chasers: Player[]): Vec2 {
    let best: Vec2 = this.grid.randomSpot();
    let bestScore = -Infinity;
    for (let i = 0; i < 14; i++) {
      const spot = this.grid.randomSpot();
      const spot3: Vec3 = [spot[0], me.p[1], spot[1]];
      const away = Math.min(...chasers.map((c) => flatDist(spot3, c.p)));
      // Penalize spots on the far side of a chaser.
      const blocked = chasers.some((c) => {
        const toSpot = [spot[0] - me.p[0], spot[1] - me.p[2]];
        const toChaser = [c.p[0] - me.p[0], c.p[2] - me.p[2]];
        return toSpot[0] * toChaser[0] + toSpot[1] * toChaser[1] > 0 && flatDist(me.p, c.p) < 8;
      });
      const score = away - (blocked ? 30 : 0) - 0.2 * flatDist(me.p, spot3);
      if (score > bestScore) {
        bestScore = score;
        best = spot;
      }
    }
    return best;
  }

}
