// The stone serpent over Slytherin's door, and its patience. Someone who stands
// still in front of the wall gets looked at; if they're still standing still
// when it's done, the wall opens. Whoever moves starts again. It looks at one
// person at a time: whoever has waited longest.
//
// (Where you are is up to your own game, within what the server believes, so
// a modified client could stand still better than you. Behind the wall is only
// scenery.)

import type { HouseId } from "../../../shared/src/houses.ts";
import type { ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { FAMILIAR_MS, ROOM, SETTLE_MS, STILL, SULKS_MS, VIGIL_MS } from "../../../shared/src/levels/vigil.ts";
import { atDoor, type Door } from "../../../shared/src/levels/types.ts";
import type { DoorKeeper } from "./DoorKeeper.ts";
import type { Player } from "./Room.ts";

const HOUSE: HouseId = "snakerins"; // it knows them

export class VigilKeeper {
  private door: Door;
  private doors: DoorKeeper;
  private broadcast: (msg: ServerMsg) => void;
  private waiting = new Map<number, { p: Vec3; since: number; known: boolean }>(); // who stands still, where, since when; is it their house
  private seen: { by: number; p: Vec3; from: number; until: number } | null = null; // who's being looked at

  constructor(door: Door, doors: DoorKeeper, broadcast: (msg: ServerMsg) => void) {
    this.door = door;
    this.doors = doors;
    this.broadcast = broadcast;
  }

  // Someone arrived: is it busy with somebody?
  joined(player: Player): void {
    if (this.seen) player.conn.send({ t: "vigil", ...this.seen });
  }

  left(id: number, now = Date.now()): void {
    this.waiting.delete(id);
    if (this.seen?.by === id) this.lose(now);
  }

  tick(players: Iterable<Player>, now: number): void {
    if (this.doors.isOpen(this.door.id, now)) {
      this.waiting.clear();
      return;
    }
    const here = new Set<number>();
    for (const player of players) {
      const id = player.conn.id;
      if (player.broom || atDoor(player.p, this.door, ROOM) !== "front") continue;
      here.add(id);
      const w = this.waiting.get(id);
      if (w) w.known = player.conn.account?.loadout.house === HOUSE;
      if (w && Math.hypot(player.p[0] - w.p[0], player.p[1] - w.p[1], player.p[2] - w.p[2]) <= STILL) continue;
      // They moved. If it was looking at them, it's offended.
      const caught = this.seen?.by === id;
      this.waiting.set(id, { p: [...player.p], since: caught ? now + SULKS_MS : Math.max(now, w?.since ?? 0), known: false });
      if (caught) this.lose(now);
    }
    for (const id of this.waiting.keys()) {
      if (here.has(id)) continue;
      this.waiting.delete(id);
      if (this.seen?.by === id) this.lose(now);
    }
    if (this.seen) {
      if (now < this.seen.until) return;
      const { by } = this.seen;
      this.seen = null;
      this.waiting.clear();
      this.doors.grant(this.door.id, by, now);
      return;
    }
    // Who's next?
    let next: [number, { p: Vec3; since: number; known: boolean }] | null = null;
    for (const entry of this.waiting) if (now - entry[1].since >= SETTLE_MS && (!next || entry[1].since < next[1].since)) next = entry;
    if (!next) return;
    const [by, { p, known }] = next;
    this.seen = { by, p, from: now, until: now + (known ? FAMILIAR_MS : VIGIL_MS) };
    this.broadcast({ t: "vigil", ...this.seen });
  }

  private lose(now: number): void {
    const s = this.seen!;
    this.seen = null;
    this.broadcast({ t: "vigil", by: s.by, p: s.p, from: now, until: 0 });
  }
}
