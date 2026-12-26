// Reads the maps that aren't built of blocks (shared/src/levels/solidMap.ts)
// from the disk, each when it's first needed.

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { readMapsWith, SolidMap } from "../../shared/src/levels/solidMap.ts";

readMapsWith((id) => {
  const bytes = gunzipSync(readFileSync(new URL(`../../shared/src/levels/packs/${id}.pack`, import.meta.url)));
  return new SolidMap(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, false);
});
