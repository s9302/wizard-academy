// The door to Slytherin's common room: a blank wall, with a stone serpent over
// it. It doesn't want a password. It comes down, looks you in the eye, and
// waits for you to flinch: stand still long enough and the wall opens.
//
// The server says who is being looked at, since when, and until when
// (server/src/rooms/Vigil.ts). What the serpent does in between follows from
// the clock (client/src/levels/Serpent.ts), so everyone sees the same.

import type { Vec3 } from "../protocol.ts";

// door: the id of the door it guards. hole: where it comes out of the wall.
// yaw: the way it looks when it does. lamps: scales of glass in the wall that
// light up one by one while you wait.
export type Vigil = { door: string; hole: Vec3; yaw: number; lamps: Vec3[] };

export const SETTLE_MS = 700; // stand still for this long, and it notices
export const VIGIL_MS = 13_000; // and then for this long
export const FAMILIAR_MS = 6500; // it knows its own house: they wait half as long
export const STILL = 0.12; // m you may shift and still be standing still
export const ROOM = 2.6; // m from the door's front (the ring on the floor): as far as the wall itself
export const SULKS_MS = 1200; // after you've moved, before it looks at you again

// When it lunges at you, to see if you jump: as shares of the wait.
export const lunges = (ms: number): number[] => (ms > 9000 ? [0.4, 0.74] : [0.55]);
