// Levels are plain data shared by client and server. The client turns the
// boxes into meshes and physics colliders; the server only needs the zones
// (checkpoints, finish...) and spawn points to judge the rules.

import type { Sorting } from "../sorting.ts";
import type { Hoop, Oval } from "../ditchquid.ts";
import type { HouseId } from "../houses.ts";
import type { Vec3 } from "../protocol.ts";
import type { BossKind } from "../bosses.ts";
import type { Vigil } from "./vigil.ts";
import type { Courage } from "./courage.ts";
import type { Willow } from "./willow.ts";
import type { Ordeal } from "./ordeal.ts";
import type { SolidMap } from "./solidMap.ts";

export type Box = {
  pos: Vec3; // center
  size: Vec3; // full width, height, depth
  color: string;
  rot?: Vec3; // euler angles in radians
  // A magic barrier: only there for players who don't have this unlock yet
  // (e.g. "area:garden"). Movement is client-side, so each player's own
  // world simply leaves out the barriers they've opened.
  gate?: string;
  // A bridge or arch you can also walk under. Server-side bots plan on one
  // floor per spot, so they treat these as not there (they walk under).
  overhead?: boolean;
  // Glows (windows, crystals, lava): drawn unlit and this many times as
  // bright, so the Ultra setting's bloom makes it shine.
  glow?: number;
  // Solid but not drawn: a prop (a tree, say) stands where it is.
  invisible?: boolean;
  // Light shines through it: a pane of glass, or a fence you can't see at the
  // edge of a cliff. (Never drawn either.)
  clear?: boolean;
  // Part of an arena's tree (ArenaKit.tree). What you bump into and hide
  // behind is these blocks; what you see is a tree model on the trunk.
  part?: "trunk" | "leaves";
  // Not a block at all but a whole map of other shapes; pos and size are what
  // it all fits in. (Never drawn or bumped into as a block.)
  readonly solid?: SolidMap;
};

// Decoration the client draws; the server never looks at it. Anything solid
// about a prop is a separate (often invisible) box.
export type PropKind =
  | "model" // something made in Blender (models/): name = which one, at pos facing yaw; stretch and color as below
  | "tree" // round, leafy
  | "pine"
  | "bush"
  | "rock"
  | "flowers" // a bed of flowers, size = [width, depth]
  | "torch" // a standing torch (pos = its foot); light: also a real light on Ultra
  | "sconce" // a torch on a wall (pos = the flame), facing yaw; color = what color it burns
  | "lamp" // a lantern on a post (pos = its foot)
  | "banner" // hangs from pos (its top middle), facing yaw; size = [width, height]; name = a house's emblem, or "tapestry"
  | "portrait" // a painted witch or wizard who watches you, at pos facing yaw, size = [width, height] (name = which one)
  | "cone" // a pointed slate roof: pos = its base center, size = [radius, height]
  | "water" // animated water surface at pos, size = [width, depth]; name "underground": no sky in it
  | "fountain" // the stone fountain, water and all (pos = the middle of its foot)
  | "crystal" // a glowing, slowly spinning crystal
  | "window" // stained glass at pos facing yaw, size = [width, height]
  | "student" // an academy student wandering near pos (client-side only)
  | "npc" // someone to talk to (see `talk`)
  // The academy's upper floor:
  | "painting" // a framed painting at pos facing yaw, size = [width, height]; name = "subject|caption"
  | "armor" // a suit of armor standing on pos, facing yaw; color = its plume
  | "chandelier" // hangs from pos (the ceiling), size = [radius, chain length]
  | "candle" // a lit candle standing on pos
  | "floatingCandles" // a cloud of candles in the air: pos = its lowest middle, size = [along x, along z], scale = how high it reaches
  | "starryCeiling" // a roof (its ridge along x) bewitched to look like the night sky: pos = the middle of the ridge, size = [length, half its width], scale = its slope
  | "fire" // a log fire on pos (a fireplace's); color = what color it burns; name "bare": no logs under it
  | "cauldron" // a bubbling cauldron standing on pos; color = the brew
  | "globe" // a spinning globe on a floor stand
  | "orrery" // a brass orrery on a table
  | "phoenix" // a phoenix on its perch
  | "hoop" // a ditchquid hoop: a ring at pos facing along x, size = [radius, thickness]
  | "clock" // the great clock on a tower, telling the time; pos = its middle, on the wall, facing yaw
  | "board" // a live leaderboard at pos facing yaw, size = [width, height]; name = "xp" or "trials:1-5"

export type Prop = {
  kind: PropKind;
  pos: Vec3;
  yaw?: number;
  scale?: number;
  color?: string;
  size?: [number, number];
  stretch?: Vec3; // "model": how much bigger it is in each direction (-1 mirrors it)
  inside?: boolean; // in a room: nobody sees it from far off, so it isn't drawn then
  light?: boolean;
  // For "npc": their name and look, and the id of their lines (shared/src/npcs.ts).
  name?: string;
  talk?: string;
  look?: string; // an outfit preset id
};

// Somebody in the stands: their feet, which way they face, and their scarf.
export type Spectator = { pos: Vec3; yaw: number; color: string; trim: string };

// Something to walk up to and press E at (hub only).
export type Station = {
  id: string;
  kind: "spellbook" | "wardrobe" | "chronicle" | "tablet" | "leaderboard" | "house" | "riddle" | "secrets" | "sorting";
  pos: Vec3; // on the floor in front of it
  label: string;
  tablet?: string; // which lore text (shared/src/story.ts TABLETS)
  house?: HouseId; // "house": which house's roll
};

// A name carved in stone. Its tablet goes on the nearest wall (signSpots.ts).
// If `unlock` is set and the player doesn't have it, it says how to get it.
// onlyLocked: it's there only until the unlock (e.g. a portal that has its own sign).
// near: for a small thing or a room's own sign: only drawn for people about
// this near, on its floor.
// width: of the tablet, in meters.
// yaw: which way it faces ((sin yaw, cos yaw), like a prop), if the nearest
// wall isn't the right one.
// stands: a stone standing on the ground, with its foot at pos.
export type Label = { pos: Vec3; title: string; subtitle?: string; color: string; unlock?: string; onlyLocked?: boolean; near?: number; width?: number; yaw?: number; stands?: boolean };

// A warm light (indoors, where the sun doesn't reach).
export type PointLightDef = { pos: Vec3; color: string; intensity: number; distance: number };

// An axis-aligned box in space, used as a trigger area.
export type Zone = { min: Vec3; max: Vec3 };

// ---- Arena features (Phase 16) ----

// A ladder against a wall. pos: the bottom middle, at the wall's face, on
// the floor; yaw: the way you face while climbing (toward the wall).
// Walk into it holding W to climb, S to go down, Space to let go.
export type Ladder = { pos: Vec3; height: number; yaw: number; width?: number };
// A teleporter pad on the floor at pos; stepping on it sends you to `to`
// (capsule center), facing yaw. Each pad goes one way: pair them up.
// hidden: there's no pad to see (a cabinet that isn't what it seems).
export type Teleporter = { pos: Vec3; to: Vec3; yaw?: number; color?: string; hidden?: boolean };
// A pool of lava or a void on the floor: pos is the middle of its surface.
// Touch it and you're out (or back to the start, outside the arena).
export type Pit = { pos: Vec3; size: [number, number]; kind: "lava" | "void" };
// A jump pad on the floor: throws you straight up at `power` m/s.
export type JumpPad = { pos: Vec3; power: number };

// A flight of stairs that swings from one side to another (the academy's
// Grand Staircase). pos: the pivot at its foot, on the floor it starts from.
// It climbs `rise` meters over `reach` meters, toward (sin yaw, cos yaw) for
// the first of its yaws, then the other, changing over every `period` seconds
// (`shift`: how far ahead of the others it is). Where it is follows from the
// server's clock alone, so everyone sees the same.
export type MovingStair = { id: string; pos: Vec3; rise: number; reach: number; yaws: [number, number]; period: number; shift: number };

// A door that doesn't open for just anyone (the academy's secret passages, and
// Ravenclaw's common room). The server keeps track of which are open, so
// everyone sees the same; the client moves them (client/src/levels/Doors.ts).
//
// One made of several pieces: each a model that stands `at` from the door's
// foot (as the world lies, not the door) and moves that far as it opens.
export type DoorPart = { model: string; at: Vec3; yaw: number; move: Vec3 };
export type Door = {
  id: string;
  pos: Vec3; // the middle of its foot
  yaw: number; // its front, the side the secret is kept from, faces (sin yaw, cos yaw)
  size: Vec3; // what's solid about it: width, height, thickness
  // What you see: a model (its foot at pos), a painting ("subject|caption"), or
  // a stretch of plain wall in this color.
  look: { model: string; color?: string; stretch?: Vec3 } | { painting: string; color?: string } | { wall: string } | { parts: DoorPart[] };
  // It swings round its left or right edge (seen from the front), by this many
  // radians (more than 0: toward you), or slides (across, up, out).
  move: { hinge: "left" | "right"; turn: number } | { slide: Vec3 };
  // How you open it from the front: answer its riddle, tell it the password, know where to push (E),
  // walk past it three times, or stand still in front of it (vigil.ts). From
  // the back, E always does.
  how: "riddle" | "use" | "pace" | "still" | "password";
  front: Vec3; // where to stand to use it, on the floor
  back: Vec3;
  ask: { front?: string; back: string }; // what E does, from either side
  seconds: number; // how long it stays open
  sound: "stone" | "wood";
};
export const DOOR_REACH = 1.9; // m, to use one

// Which side of a door you're on, if you're near enough to use it.
export function atDoor(p: Vec3, d: Door, reach = DOOR_REACH): "front" | "back" | null {
  const away = (at: Vec3) => (Math.abs(p[1] - 0.9 - at[1]) < 1.4 ? Math.hypot(p[0] - at[0], p[2] - at[2]) : Infinity);
  const [front, back] = [away(d.front), away(d.back)];
  if (Math.min(front, back) > reach) return null;
  return front < back ? "front" : "back";
}

// Deep water, seen through the windows of rooms under the lake
// (client/src/levels/Lake.ts): from where to where, but for the rooms (x from,
// x to, z from, z to) in it. floor: where its light plays over a room's floor.
export type Lake = { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; room: [number, number, number, number]; floor: [[number, number, number, number], number] };

// Open water you can swim in, below the castle's cliffs. area (x from, x to, z
// from, z to): where its shores and its bed are worked out in detail
// (client/src/levels/landforms.ts); past that it's only scenery. y: its surface.
// isles: land that rises out of it; dug: where the ground is no higher than that
// (under what's been built). house: water with a roof over it.
export type Mere = {
  area: [number, number, number, number];
  y: number;
  isles: { x: number; z: number; r: number; top: number }[];
  dug: [number, number, number, number, number][];
  house: [number, number, number, number];
  boats: { pos: Vec3; yaw: number }[]; // (they bob: Mere.ts draws them)
  // An arena's water: its bed and its shores are the level's own blocks, all of
  // the area is inside the walls, and there's no land to work out.
  built?: boolean;
};

// Is this spot under water? (Give it someone's eyes, and it's whether they are.)
export function submerged(m: Mere | undefined, p: Vec3): boolean {
  return (depthAt(m, p) ?? -1) > 0;
}

// A hill of its own next to the map, joined to it (the academy: the Shrieking
// Shack's), solid like the lake's shores. area: x from, x to, z from, z to. gone: where there's a cellar
// instead (whole steps of 1.5 m from the area's corner). height: from the
// height the country has at a spot, the hill's.
export type Knoll = { area: [number, number, number, number]; gone: [number, number, number, number]; height: (x: number, z: number, y: number) => number };

// How far under water a spot is (less than 0: above it), or null: no water there.
export function depthAt(m: Mere | undefined, p: Vec3): number | null {
  if (!m || p[0] < m.area[0] || p[0] > m.area[1] || p[2] < m.area[2] || p[2] > m.area[3]) return null;
  return m.y - p[1];
}
// Swimming, rather than wading: how deep the middle of you is.
// The same for someone `size` times as tall: as deep as it feels to them.
export function depthFor(depth: number, size: number): number {
  return (depth + FEET) / size - FEET;
}
export const AFLOAT = 0.45; // m, with your head out
export const WADING = 0.36; // less than this, and your feet are on the ground
export const SWIM_FLOOR = AFLOAT + 0.9; // m under the surface: where a swimmer's feet are, head out

// One of the castle's secrets, for the Prowler's Map: you've found it once you've
// been in one of its zones. hint: what the map says until then.
export type Secret = { id: string; name: string; hint: string; zones: Zone[] };

export const TELEPORT_RADIUS = 0.9;
export const PAD_RADIUS = 1.0;
export const CLIMB_SPEED = 3.2;
const FEET = 0.9; // capsule center to feet

// Is a player (capsule center p) on the ladder?
export function onLadder(p: Vec3, l: Ladder): boolean {
  const s = Math.sin(l.yaw);
  const c = Math.cos(l.yaw);
  const dx = p[0] - l.pos[0];
  const dz = p[2] - l.pos[2];
  const out = s * dx + c * dz; // how far in front of the wall (opposite the facing)
  const side = c * dx - s * dz;
  const up = p[1] - FEET - l.pos[1];
  return Math.abs(side) < (l.width ?? 1) / 2 + 0.25 && out > -0.3 && out < 0.95 && up > -0.3 && up < l.height + 0.2;
}

// Standing on a round pad?
export function onPad(p: Vec3, pos: Vec3, radius: number): boolean {
  const feet = p[1] - FEET - pos[1];
  return Math.hypot(p[0] - pos[0], p[2] - pos[2]) < radius && feet > -0.3 && feet < 0.6;
}

// Touching a pit? (A little inside its edge, so brushing the lip is safe.)
export function inPit(p: Vec3, pit: Pit): boolean {
  const feet = p[1] - FEET - pit.pos[1];
  return Math.abs(p[0] - pit.pos[0]) < pit.size[0] / 2 - 0.25 && Math.abs(p[2] - pit.pos[2]) < pit.size[1] / 2 - 0.25 && feet < 0.2 && feet > -3;
}

export type Checkpoint = {
  zone: Zone;
  respawn: Vec3; // where you reappear after falling (capsule center)
  marker: Vec3; // where the checkpoint crystal floats (client decoration)
};

// Something a trial asks of you besides reaching the finish (Phase 16).
// All of a course's tasks must be done before its finish counts.
export type Task =
  // Fly through every one of these glowing orbs (any order).
  | { id: string; kind: "orbs"; label: string; points: Vec3[]; color?: string }
  // Step on these rune plates (pos = plate center, on the floor) in `order`
  // (indexes into points); a wrong one resets the sequence.
  | { id: string; kind: "runes"; label: string; points: Vec3[]; symbols: string[]; order: number[] }
  // Beat this boss (shared/src/bosses.ts) in its arena.
  | { id: string; kind: "boss"; label: string; boss: BossKind; arena: Zone; home: Vec3 };

export type Course = {
  start: Zone; // leaving this starts the timer; walking back in resets it
  checkpoints: Checkpoint[]; // must be reached in order
  finish: Zone;
  tasks?: Task[];
};

// A doorway to another room (hub only). Walking into the opening takes you
// there; the client detects it, since any room is open to join anyway.
export type Portal = {
  room: string; // room id it leads to (shared/src/rooms.ts)
  pos: Vec3; // center of the opening, at floor level
  yaw: number; // the way its front faces, radians (same convention as spawnYaw)
  color: string;
  signY?: number; // it has no arch to carry its name: the middle of the tablet on the wall over it
};

// Opening size, shared by the level geometry, the visuals and inPortal().
export const PORTAL_WIDTH = 3.6;
export const PORTAL_HEIGHT = 4.6;
export const PORTAL_STEP = 0.3; // the stone step in front of and under the opening

// The mouth of a pipe in a wall: the middle of its lower edge, on the floor,
// and the way it faces ((sin yaw, cos yaw), like a prop).
export type Pipe = { pos: Vec3; yaw: number };

export type Level = {
  id: string; // also the room name
  name: string;
  spawn: Vec3; // capsule center; players spread out around it
  spawnSpread: number; // random offset radius, meters
  spawnYaw?: number; // direction you face on joining, radians (0 = north, -Z)
  spawnPoints?: Vec3[]; // if set, players spawn at a random one of these instead
  peopled?: boolean; // the castle's people live here, by a timetable (client/src/npcs/castleLife.ts)
  killY: number; // falling below this height means you fell off
  sky: string; // fallback color
  skyStyle?: "day" | "dusk" | "golden" | "night"; // the sky dome preset (client/src/Sky.ts); default day
  // Big, tall levels (the academy): how much finer to work out their light
  // (1: as usual), and from how far toward the sun things still cast shadows (m).
  lightDetail?: number;
  shadowReach?: number;
  clearAir?: number; // how many times farther than usual you see through its haze
  boxes: Box[];
  pack?: string; // its shapes come in a file of this name (solidMap.ts): fetch it before building the level
  course?: Course; // parkour levels only
  portals?: Portal[]; // the hub only
  pickupSpots?: Vec3[]; // battle royale: where pickups appear
  stations?: Station[]; // the hub only
  labels?: Label[];
  lights?: PointLightDef[];
  props?: Prop[];
  ladders?: Ladder[];
  teleporters?: Teleporter[];
  pits?: Pit[];
  jumpPads?: JumpPad[];
  movingStairs?: MovingStair[];
  willow?: Willow; // the tree that hits (willow.ts)
  doors?: Door[];
  vigil?: Vigil; // the stone serpent over one of them
  lake?: Lake;
  mere?: Mere;
  knoll?: Knoll;
  haunted?: { house: Zone; calls: Vec3 }; // it creaks in there, and now and then you hear it from outside
  wood?: Wood; // a forest you can walk into (the academy)
  secrets?: Secret[];
  sorting?: Sorting; // the hat that picks your house (sorting.ts)
  ordeal?: Ordeal; // what's under the trapdoor (ordeal.ts)
  courage?: Courage; // Gryffindor's test (courage.ts)
  // Battle royale arenas: size class, and the storm's starting radius and
  // how much to scale its stages (1 = the medium arena).
  arena?: { size: "small" | "medium" | "large"; stormRadius: number; stormScale: number };
  // A boss room (Trial VII): where the boss starts. pipes: ways through the
  // walls for the Basilisk. exit: where the portal home opens once it has
  // fallen, if not where it started.
  bossFight?: { boss: BossKind; home: Vec3; pipes?: Pipe[]; exit?: Vec3; arena?: Zone }; // arena: as far as it goes (left out: anywhere)
  vault?: true; // five rooms with a door between each (vaultRules.ts)
  // Capture the flag: each team's flag stand (red, blue) and where it spawns.
  ctf?: { flags: [Vec3, Vec3]; spawns: [Vec3[], Vec3[]] };
  // Ditchquid: the hoops, each team's spawns, where the ball starts, and
  // the oval it can't leave (ditchquid.ts).
  ditchquid?: { hoops: Hoop[]; spawns: [Vec3[], Vec3[]]; ball: Vec3; bounds: Oval };
  crowd?: Spectator[]; // people watching (client/src/levels/Crowd.ts draws them)
  // Made for flying: no ground, only clouds. Everyone starts on a broom, whatever
  // the room's setting says. low: fall this far (your middle) and the clouds have
  // you; top: as high as a broom goes.
  air?: { low: number; top: number };
  noBots?: boolean; // a parkour map: bots can't get around it, so they aren't allowed
};

// A point relative to a portal: `side` meters to its right (as seen walking
// in), `up` above its floor, `out` in front of it. yaw 0 faces -Z, like the
// camera, so front = (-sin yaw, -cos yaw) and right = (cos yaw, -sin yaw).
export function portalPoint(portal: Portal, side: number, up: number, out: number): Vec3 {
  const s = Math.sin(portal.yaw);
  const c = Math.cos(portal.yaw);
  return [portal.pos[0] + c * side - s * out, portal.pos[1] + up, portal.pos[2] - s * side - c * out];
}

// Is a player (capsule center) inside the portal's opening? A thin slab just
// behind the front face; the back wall stops anyone walking in from behind.
export function inPortal(p: Vec3, portal: Portal): boolean {
  const dx = p[0] - portal.pos[0];
  const dz = p[2] - portal.pos[2];
  const s = Math.sin(portal.yaw);
  const c = Math.cos(portal.yaw);
  const out = -s * dx - c * dz;
  const side = c * dx - s * dz;
  const up = p[1] - portal.pos[1];
  return Math.abs(side) < PORTAL_WIDTH / 2 - 0.2 && out > -0.6 && out < 0.35 && up > 0 && up < PORTAL_HEIGHT;
}

export function inZone(p: Vec3, zone: Zone): boolean {
  return (
    p[0] >= zone.min[0] && p[0] <= zone.max[0] &&
    p[1] >= zone.min[1] && p[1] <= zone.max[1] &&
    p[2] >= zone.min[2] && p[2] <= zone.max[2]
  );
}

// Positions arrive 20 times a second, so a fast player can be on one side of
// a thin zone in one update and past it in the next. Check a few points along
// the way, not just the endpoints.
export function segmentTouchesZone(from: Vec3, to: Vec3, zone: Zone, steps = 6): boolean {
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p: Vec3 = [
      from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t,
      from[2] + (to[2] - from[2]) * t,
    ];
    if (inZone(p, zone)) return true;
  }
  return false;
}

// ---- The Forbidden Forest ----

// It isn't built of blocks: a piece of land, and what grows on it
// (academyForest.ts). client/src/levels/landforms.ts makes it solid.
export type WoodTree = { model: string; x: number; y: number; z: number; yaw: number; s: number; r: number; tone: number }; // y: where its trunk meets the ground; r: how thick it is (m); tone: 0..1, its shade of green
export type Wood = {
  area: [x0: number, x1: number, z0: number, z1: number];
  height: (x: number, z: number) => number; // how high the ground is
  path: (x: number, z: number) => number; // how far it is to the middle of the nearest path (m)
  gloom: (x: number, z: number) => number; // how dark it is under the trees, 0..1
  trees: WoodTree[];
  growth: WoodTree[]; // ferns and bushes: nothing you'd bump into
  solids: { pos: Vec3; size: Vec3; yaw: number }[]; // logs, stones, and the fence at the far side nobody sees
  pool: { x: number; y: number; z: number; r: number };
};
