// Day and night. On maps with a day sky the sun rises, crosses the sky and
// sets, and then the moon does the same: once around takes 24 minutes, so an
// hour there is a minute here.
//
// Nobody has to send the time of day around: it's worked out from the server's
// clock, which every player's game already follows (ServerClock.ts). So the
// sun sets for everyone at the same moment, in every room.
//
// Game-dev note: there is only ever one light with shadows. While the sun is
// down it plays the moon. It changes over when both are at the horizon and it
// gives no light at all, so you never see it jump.

import * as THREE from "three";
import type { SkyTime } from "../../shared/src/protocol.ts";
import type { Level } from "../../shared/src/levels/types.ts";

export const DAY_MS = 24 * 60_000;
export const SUNRISE = 5.5;
export const SUNSET = 20.5;
const LOWEST = 9; // degrees: the light never comes in flatter, or shadows would have no end

// Maps with a mood of their own (dusk, moonlight) keep it.
export const hasDays = (level: Level): boolean => level.skyStyle === undefined || level.skyStyle === "day" || level.skyStyle === "golden";

export const hourAt = (ms: number): number => ((((ms % DAY_MS) + DAY_MS) % DAY_MS) / DAY_MS) * 24;

// The hour a room's setting holds the sky at (the sun, or the moon, at its
// highest: short shadows, and as light as it gets). null: it isn't held.
export const heldHour = (time: SkyTime): number | null => (time === "day" ? 13 : time === "night" ? 1 : null);

// What the sky looks like at some hours; in between, a mix.
export type SkyMoment = "night" | "dawn" | "golden" | "day" | "dusk";
const MOMENTS: [number, SkyMoment][] = [
  [4.2, "night"],
  [5.6, "dawn"],
  [7.2, "golden"],
  [9.5, "day"],
  [16, "day"],
  [18.4, "golden"],
  [20.2, "dusk"],
  [21.8, "night"],
];

export function momentAt(hour: number): { from: SkyMoment; to: SkyMoment; k: number } {
  const next = MOMENTS.findIndex(([h]) => h > hour);
  if (next <= 0) return { from: "night", to: "night", k: 0 };
  const [[h0, from], [h1, to]] = [MOMENTS[next - 1], MOMENTS[next]];
  return { from, to, k: THREE.MathUtils.smoothstep(hour, h0, h1) };
}

// A direction in the sky: degrees above the horizon, and clockwise from north (-Z).
export function skyDirection(out: THREE.Vector3, elevation: number, azimuth: number): THREE.Vector3 {
  const [el, az] = [THREE.MathUtils.degToRad(elevation), THREE.MathUtils.degToRad(azimuth)];
  return out.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

// Up in the east, highest in the south, down in the west; the other half of
// the time, under the ground.
type Path = { elevation: number; azimuth: number };
function path(hour: number, rise: number, set: number, highest: number): Path {
  const up = (set - rise + 24) % 24;
  const since = (hour - rise + 24) % 24;
  if (since < up) return { elevation: highest * Math.sin((since / up) * Math.PI), azimuth: 95 + 170 * (since / up) };
  const k = (since - up) / (24 - up);
  return { elevation: -highest * Math.sin(k * Math.PI), azimuth: 265 + 190 * k };
}
export const sunPath = (hour: number): Path => path(hour, SUNRISE, SUNSET, 56);
export const moonPath = (hour: number): Path => path(hour, SUNSET, SUNRISE, 42);
export const isMoonlit = (hour: number): boolean => hour < SUNRISE || hour >= SUNSET;

// How much of its light something so high up gives.
export const strength = (elevation: number): number => THREE.MathUtils.smoothstep(elevation, 0, 11);
export const lightFrom = (out: THREE.Vector3, p: Path): THREE.Vector3 => skyDirection(out, Math.max(LOWEST, p.elevation), p.azimuth);
