// What a level is drawn from. Whoever builds a piece of the level (blocks,
// props, ladders...) adds its shapes to these, and Game.ts turns each into a
// few big meshes at the end.

import type { Object3D, Vector3 } from "three";
import type { Prop } from "../../../shared/src/levels/types.ts";
import { Flames } from "../graphics/Flames.ts";
import { ClearBatch } from "../graphics/clearGlass.ts";
import { GlowBatch } from "../graphics/glowBatch.ts";
import { StaticBatch } from "../graphics/staticBatch.ts";

export type LevelParts = {
  still: StaticBatch; // solid, lit things that never move
  glow: GlowBatch; // things that shine on their own and never move
  clear: ClearBatch; // glass you can see through
  flames: Flames;
  // Separate things only drawn when you're within `reach` meters of them (and
  // no more than `floor` meters above or below).
  small: { obj: Object3D; pos: Vector3; reach: number; floor?: number }[];
  props: Prop[]; // more props than the level lists: what dress.ts puts in place of plain blocks
};

export const levelParts = (levelId: string): LevelParts => ({ still: new StaticBatch(levelId), glow: new GlowBatch(), clear: new ClearBatch(), flames: new Flames(), small: [], props: [] });
