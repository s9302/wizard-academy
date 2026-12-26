// Fetches the maps that aren't built of blocks (shared/src/levels/solidMap.ts).
// They're a few MB each, so only when one may be played next.

import type { Level } from "../../../shared/src/levels/types.ts";
import { keepMap, mapRead, SolidMap } from "../../../shared/src/levels/solidMap.ts";

const FILES = import.meta.glob<string>("../../../shared/src/levels/packs/*.pack", { query: "?url", import: "default", eager: true });
const under = new Map<string, Promise<void>>();

export const levelHere = (level: Level): boolean => !level.pack || mapRead(level.pack);

// Resolves once the level can be built. (Asking again after a failure tries again.)
export function fetchLevel(level: Level): Promise<void> {
  const id = level.pack;
  if (!id || mapRead(id)) return Promise.resolve();
  let job = under.get(id);
  if (!job) {
    job = (async () => {
      const url = FILES[`../../../shared/src/levels/packs/${id}.pack`];
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error(`map ${id}: ${res.status}`);
      const data = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      keepMap(id, new SolidMap(data, true));
    })().finally(() => under.delete(id));
    under.set(id, job);
  }
  return job;
}
