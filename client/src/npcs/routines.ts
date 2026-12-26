// Where somebody is at a given moment, worked out from their timetable
// (castleLife.ts) and the ways through the castle (castleWays.ts). It's only
// arithmetic: no memory, no chance. Ask about any moment and you get the same
// answer as everybody else.

import type { Level } from "../../../shared/src/levels/types.ts";
import type { HouseId } from "../../../shared/src/houses.ts";
import { type Doing, NPCS } from "../../../shared/src/npcs.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import { castleSpots, HOUSE_DOORS, type Spot, type Stop, TIMETABLES } from "./castleLife.ts";

export const HOUR = 60_000; // ms on the clock for an hour of the day
const DAY = 24 * HOUR;
const SETTLE = 1000; // ms to sit down, or get up again
const EASE = 700; // ms to get up to speed, and to stop
const TAKE_OFF = 4000;

export type Where = {
  at: Vec3; // feet
  yaw: number; // the way they face, or go
  going: boolean;
  doing: Doing;
  sit: number; // on something this high (0: standing)
  lie: number;
  flying: boolean;
  spot: string; // where they are, or are off to
};

// A way: points on the floor, in centimeters: x, y, z, x, y, z...
export type Ways = Record<string, number[]>;
type Line = { points: Vec3[]; along: number[]; long: number };
type Trip = { from: Spot; to: Spot; stop: Stop; start: number; lines: Line[]; times: number[]; rise: number; settle: number; takes: number };
export type Routine = { trips: Trip[]; ghost: boolean; speed: number; odd: number };

// Which ways a trip is made of: one, or more with a house's door between them.
export function legs(spots: Record<string, Spot>, from: string, to: string): [string, string][] {
  const [a, b] = [spots[from].home, spots[to].home];
  if (a === b) return [[from, to]];
  const out: [string, string][] = [];
  if (a) out.push([from, `${a}<`], ...through(a, "<", ">"));
  out.push([a ? `${a}>` : from, b ? `${b}>` : to]);
  if (b) out.push(...through(b, ">", "<"), [`${b}<`, to]);
  return out;
}
// Straight through a shut door, if it's only a few steps.
function through(house: HouseId, from: string, to: string): [string, string][] {
  const { out, in: inside } = HOUSE_DOORS[house];
  const far = Math.hypot(out[0] - inside[0], out[1] - inside[1], out[2] - inside[2]);
  return far > 0.1 && far < 8 ? [[house + from, house + to]] : [];
}
export const isDoor = (a: string, b: string): boolean => /[<>]$/.test(a) && a.slice(0, -1) === b.slice(0, -1);
// The ends of a way: a spot, or a house's door from outside (>) or inside (<).
export function endOf(spots: Record<string, Spot>, id: string): Vec3 {
  return /[<>]$/.test(id) ? doorstep(id) : spots[id].at;
}
const doorstep = (id: string): Vec3 => HOUSE_DOORS[id.slice(0, -1) as HouseId][id.endsWith(">") ? "out" : "in"];
export const wayKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

function line(points: Vec3[]): Line {
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  return { points, along, long: along[along.length - 1] };
}

function findWay(ways: Ways, a: string, b: string): Vec3[] {
  if (isDoor(a, b)) return [doorstep(a), doorstep(b)];
  const flat = ways[wayKey(a, b)];
  if (!flat) throw new Error(`no way from ${a} to ${b}: run client/scripts/npc-ways.ts`);
  const points: Vec3[] = [];
  for (let i = 0; i < flat.length; i += 3) points.push([flat[i] / 100, flat[i + 1] / 100, flat[i + 2] / 100]);
  return a < b ? points : points.reverse();
}

export function makeRoutines(level: Level, ways: Ways): Map<string, Routine> {
  const spots = castleSpots(level);
  const all = new Map<string, Routine>();
  let n = 0;
  for (const [id, stops] of Object.entries(TIMETABLES)) {
    const who = NPCS[id];
    const ghost = !!who.ghost;
    const speed = ghost ? 1.6 : 2.05; // m/s: a brisk walk (the small ones scurry)
    const trips = stops.map((stop, i): Trip => {
      const last = stops[(i + stops.length - 1) % stops.length];
      const [from, to] = [spots[last.spot], spots[stop.spot]];
      if (!from || !to) throw new Error(`${id}: no such spot as ${from ? stop.spot : last.spot}`);
      const lines = last.spot === stop.spot ? [] : ghost ? [line([from.at, to.at])] : legs(spots, last.spot, stop.spot).map(([a, b]) => line(findWay(ways, a, b)));
      const times = lines.map((l) => (l.long / speed) * 1000 + EASE);
      const rise = !lines.length || ghost ? 0 : from.fly ? TAKE_OFF : SETTLE;
      const settle = !lines.length || ghost ? 0 : SETTLE;
      return { from, to, stop, start: stop.hour * HOUR, lines, times, rise, settle, takes: rise + settle + times.reduce((a, b) => a + b, 0) };
    });
    all.set(id, { trips, ghost, speed, odd: n++ * 2.4 });
  }
  return all;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const between = (a: Vec3, b: Vec3, k: number): Vec3 => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const heading = (a: Vec3, b: Vec3, or: number) => (Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.02 ? Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) : or);

function pointAt(l: Line, s: number): Vec3 {
  if (s <= 0) return l.points[0];
  if (s >= l.long) return l.points[l.points.length - 1];
  let i = 1;
  while (l.along[i] < s) i++;
  return between(l.points[i - 1], l.points[i], (s - l.along[i - 1]) / Math.max(1e-6, l.along[i] - l.along[i - 1]));
}
// Corners are cut a little, the way people walk.
function onLine(l: Line, s: number): Vec3 {
  const r = Math.min(0.4, s, l.long - s);
  if (r < 0.02) return pointAt(l, s);
  const [a, b, c] = [pointAt(l, s - r), pointAt(l, s), pointAt(l, s + r)];
  return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
}
// How far along after t ms, if it takes `takes`: gently off, gently to a stop.
function progress(t: number, takes: number, long: number): number {
  const top = long / (takes - EASE); // m/ms
  if (t < EASE) return (top * t * t) / (2 * EASE);
  if (t > takes - EASE) return long - (top * (takes - t) ** 2) / (2 * EASE);
  return top * (t - EASE / 2);
}

// Round and round over the broom pitch.
function overThePitch(s: number, odd: number): Vec3 {
  const w = s * 0.36 + odd;
  return [-5 + 19 * Math.sin(w), 6.2 + 2.2 * Math.sin(w * 1.7 + odd * 2), -95.6 + 7 * Math.sin(2 * w + odd * 0.7)];
}

// now: ms on the server's clock.
export function whereIs(r: Routine, now: number): Where {
  const t = ((now % DAY) + DAY) % DAY;
  let i = r.trips.length - 1;
  let since = Infinity;
  for (const [k, trip] of r.trips.entries()) {
    const ago = (t - trip.start + DAY) % DAY;
    if (ago < since) [i, since] = [k, ago];
  }
  const trip = r.trips[i];
  const { from, to, stop } = trip;
  const out: Where = { at: to.at, yaw: to.yaw, going: false, doing: stop.doing, sit: 0, lie: 0, flying: false, spot: stop.spot };
  if (since < trip.takes) {
    out.doing = "walk";
    out.going = true;
    if (since < trip.rise) {
      // Up, and off whatever they sat on.
      const start = trip.lines[0].points[0];
      if (from.fly) {
        const k = smooth(since / trip.rise);
        const air = overThePitch((now - since) / 1000, r.odd);
        out.at = between(air, start, k);
        out.flying = since < trip.rise * 0.9;
        out.yaw = heading(air, start, from.yaw);
        return out;
      }
      const k = smooth(since / trip.rise);
      out.at = between(from.at, start, k);
      out.yaw = heading(from.at, start, from.yaw);
      if (since < trip.rise * 0.3) {
        out.sit = from.sit ?? 0;
        out.yaw = from.yaw;
      }
      out.going = false;
      return out;
    }
    let left = since - trip.rise;
    for (const [n, l] of trip.lines.entries()) {
      if (left < trip.times[n]) {
        const s = progress(left, trip.times[n], l.long);
        out.at = onLine(l, s);
        out.yaw = heading(onLine(l, Math.max(0, s - 0.15)), onLine(l, Math.min(l.long, s + 0.25)), to.yaw);
        return out;
      }
      left -= trip.times[n];
    }
    // There: turn round, and sit down.
    const last = trip.lines[trip.lines.length - 1];
    const end = last.points[last.points.length - 1];
    out.at = between(end, to.at, smooth(left / trip.settle));
    out.going = false;
    out.yaw = to.yaw;
    if (left > trip.settle * 0.45) out.sit = to.sit ?? 0;
    return out;
  }
  out.sit = to.sit ?? 0;
  out.lie = to.lie ?? 0;
  if (r.ghost) {
    // Never quite still.
    const s = now / 1000;
    const k = smooth((since - trip.takes) / 5000) * smooth(((r.trips[(i + 1) % r.trips.length].start - t + DAY) % DAY) / 5000);
    out.at = [to.at[0] + k * 1.1 * Math.sin(s * 0.21 + r.odd), to.at[1], to.at[2] + k * 0.9 * Math.sin(s * 0.16 + r.odd * 2)];
  }
  if (to.fly) {
    const s = now / 1000;
    const k = smooth((since - trip.takes) / TAKE_OFF);
    const spot = (time: number) => between(to.at, overThePitch(time, r.odd), k);
    out.at = spot(s);
    out.yaw = heading(out.at, spot(s + 0.3), to.yaw);
    out.flying = true;
  }
  return out;
}
