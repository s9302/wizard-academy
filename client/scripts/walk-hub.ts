// Checks the hub's portals with the game's real physics (Rapier, no
// rendering): a bot walks from the spawn to each portal and must trigger it;
// walking at a portal from behind must not (the back wall stops you); and
// the spot where you reappear after coming back must be clear ground,
// outside every portal.
//
//   node client/scripts/walk-hub.ts [part/parts]     (2/3: only every third walk, from the second)

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { PLAYER_HALF_HEIGHT, PLAYER_RADIUS } from "../../shared/src/constants.ts";
import { MAZE_WAY } from "../../shared/src/levels/academyMaze.ts";
import { HEAD, PIPES, SEER, TRAP, UNDER_FLOOR } from "../../shared/src/levels/academyPlan.ts";
import { DOORS as CD } from "../../shared/src/levels/academyCloister.ts";
import { academy } from "../../shared/src/levels/academy.ts";
import { inPortal, type Portal, portalPoint } from "../../shared/src/levels/types.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { PlayerController } from "../src/PlayerController.ts";
import type { Input } from "../src/Input.ts";
import { addBed } from "../src/levels/landforms.ts";

await RAPIER.init();
const [part, parts] = (process.argv[2] ?? "1/1").split("/").map(Number);
const mine = (_: unknown, i: number): boolean => i % parts === part - 1;

// A world as a player sees it: with every barrier (new player), or with
// the barriers they've opened left out.
function makeWorld(open: boolean | ((gate: string) => boolean)): RAPIER.World {
  const isOpen = typeof open === "function" ? open : () => open;
  const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
  for (const box of academy.boxes) {
    if (box.gate && isOpen(box.gate)) continue;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2)
        .setTranslation(...box.pos)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
  }
  addBed(world, academy);
  world.step();
  return world;
}

const input = {
  yaw: 0,
  pitch: 0,
  forward: 1,
  strafe: 0,
  running: false,
  consumeJump: () => false,
  consumeRestart: () => false, consumeManeuver: () => false,
};
const DT = 1 / 60;
// The portals: everything opened (the Sanctum's are behind its doors).
let player = new PlayerController(makeWorld(true), academy.killY);
const portals = academy.portals!;
const pos = (): Vec3 => [player.position.x, player.position.y, player.position.z];
const touching = () => portals.find((p) => inPortal(pos(), p))?.room ?? null;

// Walk through waypoints (x, z); returns the first portal entered, if any.
function walk(waypoints: [number, number][], maxSeconds = 30): string | null {
  for (const [x, z] of waypoints) {
    for (let t = 0; t < maxSeconds; t += DT) {
      const p = player.position;
      if (Math.hypot(x - p.x, z - p.z) < 0.4) break;
      input.yaw = Math.atan2(-(x - p.x), -(z - p.z));
      player.step(DT, input as unknown as Input);
      const room = touching();
      if (room) return room;
    }
  }
  return null;
}

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const xz = (p: Vec3): [number, number] => [p[0], p[2]];

// Into the academy: round the plaza, up the path and the steps, through
// the great doors into the Hall of Trials (I to III); the Sanctum (IV to
// IX) is on through the hall's inner doors.
const HALL_Z = -39;
const toHall: [number, number][] = [[0, 12], [9, 9], [11, -6], [3, -20], [0, -24], [0, -31]];
const toSanctum: [number, number][] = [...toHall, [0, -47], [0, -54], [0, -63]];
const inAcademy = (p: Portal) => p.pos[2] < -30;
const inSanctum = (p: Portal) => p.pos[2] < -50.5 || p.room === "trial9";

const trapdoor = academy.teleporters!.find((t) => t.pos[0] === TRAP.x && t.pos[2] === TRAP.z)!.to;
for (const portal of portals.filter(mine)) {
  // From the spawn to the south edge of the plaza, around it (the pedestal
  // is in the middle) to the portal's path, and in.
  // (The Chamber's: from where the pipe drops you. The Vault's: from where the
  // trapdoor does.)
  const hard = portal.room === "vault";
  const deep = portal.room === "chamber" || hard;
  const { x0, x1, floor, mid, pipe } = PIPES;
  player.teleport(...(hard ? trapdoor : deep ? [x1 + 4.2, floor + 1, pipe] as Vec3 : academy.spawn));
  const route: [number, number][] = hard
    ? [xz(portalPoint(portal, 0, 0, 5)), xz(portalPoint(portal, 0, 0, -1))]
    : deep
    ? [[x1 - 1.5, pipe], [x1 - 4, mid], [-61, mid + 1.6], [x0 + 5, mid], xz(portalPoint(portal, 0, 0, -1))]
    : inSanctum(portal)
    ? [...toSanctum, xz(portalPoint(portal, 0, 0, 6)), xz(portalPoint(portal, 0, 0, -1))]
    : inAcademy(portal)
      ? [...toHall, [portal.pos[0] * 0.5, HALL_Z + 2], xz(portalPoint(portal, 0, 0, 6)), xz(portalPoint(portal, 0, 0, -1))]
      : [[0, 10], ...aroundPlaza(portal), xz(portalPoint(portal, 0, 0, 8)), xz(portalPoint(portal, 0, 0, -1))];
  const entered = walk(route);
  check(entered === portal.room, `walk into ${portal.room} from the spawn (entered: ${entered})`);

  // From behind, walking straight at it.
  player.teleport(...portalPoint(portal, 0, 1.2, -3));
  const fromBehind = walk([xz(portalPoint(portal, 0, 0, 2))], 4);
  const out = outOf(portal);
  if (!deep) check(fromBehind === null && out < -0.9, `${portal.room} can't be entered from behind (stopped ${(-out).toFixed(2)} m behind)`);

  // Where you appear when coming back (same formula as server HubRoom).
  const arrival = portalPoint(portal, 0, PLAYER_HALF_HEIGHT + PLAYER_RADIUS + 0.1, 3.5);
  player.teleport(...arrival);
  for (let t = 0; t < 1; t += DT) player.step(DT, { ...input, forward: 0 } as unknown as Input);
  const settled = pos();
  check(
    touching() === null && Math.abs(settled[1] - arrival[1]) < 0.3 && !player.fellOut,
    `${portal.room} arrival spot is clear ground (settled at y=${settled[1].toFixed(2)})`,
  );
}

// Points on a 10 m circle around the plaza, from due south to the portal's side.
function aroundPlaza(portal: Portal): [number, number][] {
  const start = Math.PI / 2;
  let delta = Math.atan2(portal.pos[2], portal.pos[0]) - start;
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  const steps = Math.ceil(Math.abs(delta) / (Math.PI / 8));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = start + (delta * i) / Math.max(steps, 1);
    return [10 * Math.cos(a), 10 * Math.sin(a)] as [number, number];
  });
}

// How far in front of the portal's centerline the player is (negative = behind).
function outOf(portal: Portal): number {
  const p = player.position;
  return -Math.sin(portal.yaw) * (p.x - portal.pos[0]) - Math.cos(portal.yaw) * (p.z - portal.pos[2]);
}

// The Chamber is sealed until you've been through the Warden's Vault.
if (part === 1) {
  const all = player;
  const chamber = portals.find((p) => p.room === "chamber")!;
  for (const [open, want] of [[false, null], [true, "chamber"]] as const) {
    player = new PlayerController(makeWorld((gate) => gate !== "area:chamber" || open), academy.killY);
    player.teleport(...portalPoint(chamber, 0, 1.2, 3.5));
    const entered = walk([xz(portalPoint(chamber, 0, 0, -1))], 4);
    check(entered === want, `the Chamber's door is ${open ? "open after" : "sealed before"} the Vault (entered: ${entered})`);
  }
  player = all;
}

// The spawn itself must not be inside a portal.
player.teleport(...academy.spawn);
check(touching() === null, "spawn is outside every portal");

// ---- Story areas and stations ----
// Routes from the spawn: the maze is out of the west gate, the observatory on
// top of the Divination tower; the sanctum is through the academy doors and on
// through the Hall of Trials' inner doors.
const upEast: [number, number][] = [...toHall, [4, -33], [4.4, -30.2], [17.7, -30.2], [17.7, -33.3], [13, -33.5], [13, -48.4]];
const upWest: [number, number][] = [...toHall, [-4, -33], [-4.4, -30.2], [-17.7, -30.2], [-17.7, -33.3], [-13, -33.5], [-13, -48.4]];
const wing: [number, number][] = [...toHall, [0, -39], [24, -39], [42, -39], [55.6, -39]];
const up = (sides: number): [number, number][] => [[55.6, -64], ...Array.from({ length: sides + 1 }, (_, i): [number, number] => [57.6 + (i % 4 < 2 ? -2.2 : 2.2), -69.4 + (i % 4 === 1 || i % 4 === 2 ? -2.2 : 2.2)]), [55.6, -64]];
// Up into the Divination tower, and up a flight of its stairs.
const seer: [number, number][] = [...wing, ...up(12), [55.6, -46], [60.4, -43], [60.4, -38.8]];
const flight: [number, number][] = [[SEER.stair.x, -39.1], [SEER.stair.x, SEER.stair.z1 + 0.8], [58.6, -28.1]];
// Down (or up) the library's turret, from its door and back to it.
const down = (sides: number): [number, number][] => [...Array.from({ length: sides + 1 }, (_, i): [number, number] => { const c = (4 - (i % 4)) % 4; return [-4.4 + (c < 2 ? -2.2 : 2.2), -84 + (c === 1 || c === 2 ? -2.2 : 2.2)]; })];
const stations = new Map(academy.stations!.map((st) => [st.id, st]));
const routes: Record<string, [number, number][]> = {
  spellbook: [[0, 12]],
  wardrobe: [[0, 12]],
  chronicle: [[0, 12], [-9, 9], [-11, -2]],
  map: [[0, 12], [9, 9], [11, -2]],
  // Through the Hourglass Hall, and up the Great Hall between the tables.
  notices: [...toHall, [0, -39], [-26, -43.5], [-34, -43.5], [-37, -51.5], [-60, -51.5], [-80, -51.5]],
  sorting: [...toHall, [0, -39], [-26, -43.5], [-34, -43.5], [-37, -51.5], [-60, -51.5], [-80, -51.5]],
  garden: [[0, 12], [-9, 9], [-9.5, -4], [-9.5, -16], [-49.6, -15.6], [-51.6, 4], ...MAZE_WAY],
  observatory: [...seer, ...flight, [60, -28.2], [60, -33.4], [58.6, -35.4], [58.6, -39], ...flight, [59.6, -33.4]],
  sanctum: [...toHall, [0, -47], [0, -56], [-6.5, -56]],
  // Upstairs: round the open door, up the east or west flight, through the
  // Study Hall or the Common Room and through the inner wall's upper doorways.
  goblet: [...upEast, [20, -48.4], [20, -53], [19, -57]],
  egg: [...upEast, [20, -48.4], [20, -53], [19, -57], [15, -60]],
  journal: [...upWest, [-20, -48.4], [-20, -53], [-18, -57], [-17.6, -69.4]],
  champions: [...upEast, [20, -48.4], [20, -53], [0, -53], [0, -57], [3.6, -67], [3.6, -73]],
  // The Schoolroom Wing: through the Grand Staircase, along the corridor, and up the stair at its end.
  staffroom: [...wing, [55.6, -46.5], [59.3, -46.5], [60.6, -49.5]],
  quarters: [...wing, [55.6, -64], [55.4, -67.2], [55.4, -71.6], [55.4, -75], [62, -76]],
  boggart: [...wing, [55.6, -46.5], [59.3, -46.5]],
  mirror: [...wing, ...up(8), [55.6, -59.1], [59.4, -59.1], [59.8, -62.4], [66, -62.4]],
  crystal: seer,
  prophecy: [...seer, ...flight, [61.6, -28], [61.6, -33.4]],
  library: [...upWest, [-20, -48.4], [-20, -53], [-18, -57], [-17.6, -64.5], [-18.4, -77.6], [-11.5, -77.6], [-10, -81.8], ...down(4), [-12.2, -81.8], [-12.2, -78.2]],
};
// The Cloister's are checked from just inside their room's door: walk-castle.ts
// and walk-stone.ts walk there, past the gargoyle and the dog.
const L1 = 7.6;
const starts: Record<string, Vec3> = {
  filch: [47.4, 0, CD.filch],
  trophies: [47.4, 0, 17.3],
  duel: [59, 0, 25.4],
  decrees: [47.6, L1, 10.6],
  lockhart: [47.4, L1, 18.6],
  slug: [CD.slughorn, L1, 25],
  headmaster: [HEAD.x + 2.9, HEAD.floor, HEAD.z - 1],
  pensieve: [HEAD.x + 2.9, HEAD.floor, HEAD.z - 1],
  flasks: [46, UNDER_FLOOR, 1.6],
};
Object.assign(routes, Object.fromEntries(Object.keys(starts).map((id) => [id, []])), { pensieve: [[HEAD.x, -1.4]], trophies: [[47.3, 13.7], [43.4, 13.9]] });
const AREAS: Record<string, string> = { garden: "area:garden", observatory: "area:observatory", sanctum: "area:sanctum" };

function reaches(id: string): number {
  const st = stations.get(id)!;
  const from = starts[id];
  player.teleport(...(from ? [from[0], from[1] + 1, from[2]] as Vec3 : academy.spawn));
  walk([...routes[id], [st.pos[0], st.pos[2]]]);
  const p = player.position;
  return Math.hypot(p.x - st.pos[0], p.z - st.pos[2]) + Math.max(0, Math.abs(p.y - 0.9 - st.pos[1]) - 0.3);
}

// Chapters IV-V not done yet: the barriers stop you walking into Trials V
// and VI (everything else open).
player = new PlayerController(makeWorld((g) => g !== "area:trial5" && g !== "area:trial6"), academy.killY);
for (const room of ["trial5", "trial6"].filter(mine)) {
  const portal = academy.portals!.find((p) => p.room === room)!;
  player.teleport(...academy.spawn);
  const entered = walk([...toSanctum, xz(portalPoint(portal, 0, 0, 6)), xz(portalPoint(portal, 0, 0, -1))]);
  check(entered === null, `locked: the barrier keeps you out of ${room} (entered: ${entered})`);
}

// A new player: plaza stations yes, story areas no. (The house rolls are
// in the common rooms: walk-castle.ts, walk-lion.ts and fly-houses.ts go there.)
player = new PlayerController(makeWorld(false), academy.killY);
for (const id of [...stations.keys()].filter((id) => !id.startsWith("house:")).filter(mine)) {
  const miss = reaches(id);
  if (AREAS[id]) check(miss > 2.5, `locked: ${id} can't be reached (stopped ${miss.toFixed(1)} m away)`);
  else check(miss < 2.2, `${id} station can be reached (${miss.toFixed(2)} m)`);
}
// Everything opened.
player = new PlayerController(makeWorld(true), academy.killY);
for (const id of Object.keys(AREAS).filter(mine)) {
  const miss = reaches(id);
  check(miss < 2.2, `unlocked: ${id} tablet can be reached (${miss.toFixed(2)} m)`);
}

console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
