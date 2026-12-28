// Brooms in the arenas (tag, infection and the battle royale, when somebody has
// turned them on: BroomsMsg in protocol.ts): how far you can fly. You stay
// between the map's outer walls and not far over its highest roof, so nobody
// can hide in the sky. The client keeps you in; the server checks.

import type { RoomMode } from "./rooms.ts";
import type { Level } from "./levels/types.ts";
import type { Vec3 } from "./protocol.ts";

export const BROOM_MODES: RoomMode[] = ["tag", "infection", "royale", "guns"];

const EDGE = 2.9; // m in from the end of the ground (the walls stand 2 m in)
const OVER = 7; // m over the highest roof
const LOWEST_TOP = 14; // m

// bottom: a broom won't dive any lower (over clouds, where there's no ground to stop it).
export type FlightRoom = { min: [x: number, z: number]; max: [x: number, z: number]; top: number; bottom: number };
const OVER_CLOUDS = 3; // m

const rooms = new Map<string, FlightRoom>();
export function flightRoom(level: Level): FlightRoom {
  const known = rooms.get(level.id);
  if (known) return known;
  const room: FlightRoom = { min: [Infinity, Infinity], max: [-Infinity, -Infinity], top: LOWEST_TOP, bottom: -Infinity };
  for (const { pos, size, rot } of level.boxes) {
    if (rot) continue; // (ramps: they lead up to something that counts)
    room.min = [Math.min(room.min[0], pos[0] - size[0] / 2 + EDGE), Math.min(room.min[1], pos[2] - size[2] / 2 + EDGE)];
    room.max = [Math.max(room.max[0], pos[0] + size[0] / 2 - EDGE), Math.max(room.max[1], pos[2] + size[2] / 2 - EDGE)];
    room.top = Math.max(room.top, pos[1] + size[1] / 2 + OVER);
  }
  if (level.air) [room.bottom, room.top] = [level.air.low + OVER_CLOUDS, level.air.top];
  rooms.set(level.id, room);
  return room;
}

// How far out of it a flier (capsule center p) is, in meters (0: not at all).
export function outOfSky(p: Vec3, r: FlightRoom): number {
  return Math.max(0, r.min[0] - p[0], p[0] - r.max[0], r.min[1] - p[2], p[2] - r.max[1], p[1] - r.top);
}

// The part of a step (d, from p) that doesn't lead out of it.
export function keepIn(p: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, r: FlightRoom): void {
  if (d.x > 0) d.x = Math.min(d.x, Math.max(0, r.max[0] - p.x));
  else d.x = Math.max(d.x, Math.min(0, r.min[0] - p.x));
  if (d.z > 0) d.z = Math.min(d.z, Math.max(0, r.max[1] - p.z));
  else d.z = Math.max(d.z, Math.min(0, r.min[1] - p.z));
  if (d.y > 0) d.y = Math.min(d.y, Math.max(0, r.top - p.y));
  else d.y = Math.max(d.y, Math.min(0, r.bottom - p.y));
}
