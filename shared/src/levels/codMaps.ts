// The battle royale's other set of maps: nine that fans made for Call of Duty 2
// and 4, with their shapes read from the map files and everything on them made of
// this game's own stone, wood and grass. (No textures, models or sounds of the
// originals are in here.) What's in a map is in its pack (solidMap.ts); where
// people start, and what lies around, is in codMaps.json.

import type { Level } from "./types.ts";
import type { Vec3 } from "../protocol.ts";
import { solidMap } from "./solidMap.ts";
import list from "./codMaps.json" with { type: "json" };

type Entry = {
  id: string; name: string; sky: string; half: number[]; low: number; high: number; storm: number; size: string;
  spawns: number[][]; pickups: number[][]; ladders: { pos: number[]; height: number; yaw: number; width: number }[];
};

function levelOf(m: Entry): Level {
  const [hx, hz] = m.half;
  const [y0, y1] = [m.low - 12, m.high];
  const wall = (x: number, z: number, w: number, d: number) => ({ pos: [x, (y0 + y1) / 2, z] as Vec3, size: [w, y1 - y0, d] as Vec3, color: "#8a8698", clear: true });
  const sky = m.sky as "day" | "dusk" | "golden" | "night";
  return {
    id: m.id,
    name: m.name,
    pack: m.id,
    spawn: [m.spawns[0][0], m.spawns[0][1] + 1, m.spawns[0][2]],
    spawnSpread: 0.3,
    spawnPoints: m.spawns.map(([x, y, z]) => [x, y + 1, z]),
    killY: m.low - 14,
    sky: sky === "dusk" ? "#e3b7c8" : "#a9c8f5",
    skyStyle: sky,
    boxes: [
      // All of it, as one "block" (geometry.ts asks the map itself).
      { pos: [0, (y0 + y1) / 2, 0], size: [hx * 2, y1 - y0, hz * 2], color: "#8a8698", invisible: true, get solid() { return solidMap(m.id); } },
      wall(0, -hz, hx * 2, 1), wall(0, hz, hx * 2, 1), wall(-hx, 0, 1, hz * 2), wall(hx, 0, 1, hz * 2),
    ],
    pickupSpots: m.pickups.map(([x, y, z]) => [x, y + 0.9, z]),
    ladders: m.ladders.length ? m.ladders.map((l) => ({ ...l, pos: l.pos as Vec3 })) : undefined,
    arena: { size: m.size as "small" | "medium" | "large", stormRadius: m.storm, stormScale: m.storm / 46 },
  };
}

export const COD_ARENAS: Level[] = list.map(levelOf);
