// Gryffindor's test of courage, the server's part: the fire at the bottom of the
// pit throws people about faster than anyone can walk, so whoever it catches
// may move as they like for as long as that takes. And when someone leapt,
// everyone hears the lion. (The rest: shared/src/levels/courage.ts.)

import { caught, type Courage, footing, type From, inRoom, RIDE } from "../../../shared/src/levels/courage.ts";
import type { ServerMsg } from "../../../shared/src/protocol.ts";
import type { Player } from "./Room.ts";

const SPARE_MS = 900; // for a slow connection
const ROAR_MS = 4000; // the lion needs a moment between two roars

type Stood = From | "room"; // room: they're through already, and only hopped back in

export class CourageKeeper {
  private c: Courage;
  private stood = new Map<number, Stood>(); // where each player last had their feet on the ground
  private riding = new Map<number, number>(); // the fire has them, until then
  private leapt = new Set<number>();
  private roaredAt = -Infinity;
  private broadcast: (msg: ServerMsg) => void;

  constructor(c: Courage, broadcast: (msg: ServerMsg) => void) {
    this.c = c;
    this.broadcast = broadcast;
  }

  left(id: number): void {
    this.stood.delete(id);
    this.riding.delete(id);
    this.leapt.delete(id);
  }

  moved(player: Player, now = Date.now()): void {
    const id = player.conn.id;
    if (inRoom(player.p, this.c)) this.stood.set(id, "room");
    else if (!player.air && !player.broom) this.stood.set(id, footing(player.p, this.c));
    if (now < (this.riding.get(id) ?? 0) || !caught(player.p, this.c)) return;
    const stood = this.stood.get(id) ?? "fall";
    const until = now + RIDE[stood === "fall" ? "fall" : "leap"] * 1000 + SPARE_MS;
    this.riding.set(id, until);
    player.moveCheck.freeUntil = until;
    if (stood !== "leap" || now - this.roaredAt < ROAR_MS) return;
    this.roaredAt = now;
    this.broadcast({ t: "leap", id });
    if (this.leapt.has(id)) return;
    this.leapt.add(id);
    this.broadcast({ t: "announce", text: `${player.conn.name} leapt into the fire, and Gryffindor's lion let them in.` });
  }
}
