// The bosses' bodies: models/monsters.py, on the joints that motion/giants.ts
// and motion/fliers.ts turn (the Basilisk: motion/basilisk.ts). Heights are from the boss's middle
// (BOSSES[kind].height above the floor); the front is -z.

import type { BossKind } from "../../../shared/src/bosses.ts";
import { type Beast, beast } from "../graphics/beast.ts";
import { model } from "../graphics/models.ts";
import { type Creature, Veil, type VeilShape } from "../motion/creature.ts";
import { Floater, LICH, MAGISTER, type Robe, WRAITH, wyrm } from "../motion/fliers.ts";
import type { Pipe } from "../../../shared/src/levels/types.ts";
import { Serpent } from "../motion/basilisk.ts";
import { type Frame, golem, tyrant } from "../motion/giants.ts";

type Body = { model: Beast; mover: Creature };

// One in a robe, trailing after it.
function robed(name: string, how: Pick<Robe, "rest" | "attacks" | "ghost">): Body {
  const veil = new Veil(model(name).extra.veil as VeilShape);
  const body = beast(name, undefined, veil);
  return { model: body, mover: new Floater(body.joints, { ...how, veil, wrist: body.joints.grip }) };
}

// thud: called when a heavy foot (or fist) comes down. pipes: the ones the
// Basilisk goes through.
export function bossBody(kind: BossKind, thud: Frame["thud"], pipes?: Pipe[]): Body {
  if (kind === "wraith") return robed(kind, WRAITH);
  if (kind === "lich") return robed(kind, LICH);
  if (kind === "magister") return robed(kind, MAGISTER);
  const body = beast(kind === "golem" ? "elder" : kind);
  if (kind === "basilisk") {
    body.body.traverse((o) => (o.frustumCulled = false)); // (it's all over the place)
    return { model: body, mover: new Serpent(body.joints, model(kind).extra.spine as { joints: number; gap: number }, pipes) };
  }
  if (kind === "wyrm") return { model: body, mover: wyrm(body.joints) };
  if (kind === "tyrant") return { model: body, mover: tyrant(body.joints, thud) };
  return { model: body, mover: golem(body.joints, 1.5, 1.15, thud) };
}
