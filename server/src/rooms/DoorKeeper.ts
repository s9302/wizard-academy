// The academy's secret doors: who may open one, which are open, and the
// eagle's riddles. (Moving them, and what they look like, is up to the
// client: client/src/levels/Doors.ts.)

import { atDoor, type Door } from "../../../shared/src/levels/types.ts";
import type { ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { isAnswer, PASSWORD, RIDDLES } from "../riddles.ts";
import type { Player } from "./Room.ts";

const THINK_MS = 500; // at least this long between two tries at a door
const REACH = 2.8; // m; a bit more than the client's, for a slow connection
// "Pace" doors: walk past this many times, with no more than this between.
const PASSES = 3;
const PACE_MS = 15_000;
const PACE_NEAR = 4.5; // m to either side that count as walking past

type Asked = { door: string; riddle: number; wrong: number };
type Paced = { times: number; side: number; at: number };

export class DoorKeeper {
  private doors: Door[];
  private open = new Map<string, number>(); // until when (ms)
  private asked = new Map<number, Asked>(); // by player
  private seen = new Map<number, number[]>(); // the last riddles they got
  private triedAt = new Map<number, number>();
  private paced = new Map<string, Paced>();
  private broadcast: (msg: ServerMsg) => void;

  constructor(doors: Door[], broadcast: (msg: ServerMsg) => void) {
    this.doors = doors;
    this.broadcast = broadcast;
  }

  isOpen(id: string, now = Date.now()): boolean {
    return (this.open.get(id) ?? 0) > now;
  }

  // Someone arrived: tell them what's open.
  joined(player: Player, now = Date.now()): void {
    for (const [id, until] of this.open) if (until > now) player.conn.send({ t: "door", id, until });
  }

  left(id: number): void {
    this.asked.delete(id);
    this.seen.delete(id);
    this.triedAt.delete(id);
    for (const key of this.paced.keys()) if (key.startsWith(`${id}:`)) this.paced.delete(key);
  }

  // Someone tries a door (or answers its riddle).
  use(player: Player, id: string, answer: string | undefined, now = Date.now()): void {
    const door = this.doors.find((d) => d.id === id);
    const who = player.conn.id;
    if (!door || now - (this.triedAt.get(who) ?? 0) < THINK_MS) return;
    const side = atDoor(player.p, door, REACH);
    if (!side) return;
    this.triedAt.set(who, now);
    if (side === "back" || door.how === "use") return this.unlock(door, who, now);
    if (door.how === "riddle") this.riddle(player, door, answer, now);
    if (door.how === "password") {
      if (answer !== undefined && isAnswer(PASSWORD, answer)) this.unlock(door, who, now);
      else player.conn.send({ t: "riddle", id: door.id, text: PASSWORD.ask, ...(answer === undefined ? {} : { wrong: true, hint: PASSWORD.hint }) });
    }
  }

  private riddle(player: Player, door: Door, answer: string | undefined, now: number): void {
    const who = player.conn.id;
    const asked = this.asked.get(who);
    if (answer === undefined || !asked || asked.door !== door.id) return this.ask(player, door, false);
    const riddle = RIDDLES[asked.riddle];
    if (isAnswer(riddle, answer)) {
      this.asked.delete(who);
      return this.unlock(door, who, now);
    }
    // Wrong: a hint, and after that another riddle.
    if (++asked.wrong > 1) return this.ask(player, door, true);
    player.conn.send({ t: "riddle", id: door.id, text: riddle.ask, wrong: true, hint: riddle.hint });
  }

  // A riddle they haven't had lately.
  private ask(player: Player, door: Door, wrong: boolean): void {
    const who = player.conn.id;
    const seen = this.seen.get(who) ?? [];
    let riddle = 0;
    do riddle = Math.floor(Math.random() * RIDDLES.length);
    while (seen.includes(riddle));
    this.seen.set(who, [...seen, riddle].slice(-Math.floor(RIDDLES.length / 2)));
    this.asked.set(who, { door: door.id, riddle, wrong: 0 });
    player.conn.send({ t: "riddle", id: door.id, text: RIDDLES[riddle].ask, ...(wrong ? { wrong: true } : {}) });
  }

  // Somebody else decides about this one (Vigil.ts), and says it may open.
  grant(id: string, by: number, now = Date.now()): void {
    const door = this.doors.find((d) => d.id === id);
    if (door) this.unlock(door, by, now);
  }

  private unlock(door: Door, by: number, now: number): void {
    const until = now + door.seconds * 1000;
    this.open.set(door.id, until);
    this.broadcast({ t: "door", id: door.id, until, by });
  }

  // Someone walked from one place to another: past a wall that isn't what it
  // seems?
  moved(player: Player, from: Vec3, to: Vec3, now = Date.now()): void {
    for (const door of this.doors) {
      if (door.how !== "pace" || Math.abs(to[1] - 0.9 - door.front[1]) > 1.5) continue;
      const [c, s] = [Math.cos(door.yaw), Math.sin(door.yaw)];
      const across = (p: Vec3) => (p[0] - door.pos[0]) * c - (p[2] - door.pos[2]) * s;
      const out = (to[0] - door.pos[0]) * s + (to[2] - door.pos[2]) * c;
      if (out < 0 || out > 5) continue; // (not in the corridor in front of it)
      const side = across(to) > 0 ? 1 : -1;
      if (side === (across(from) > 0 ? 1 : -1) || Math.abs(across(to)) > PACE_NEAR) continue; // still on the same side of it
      const key = `${player.conn.id}:${door.id}`;
      const p = this.paced.get(key);
      if (!p || now - p.at > PACE_MS) this.paced.set(key, { times: 1, side, at: now });
      else if (side !== p.side) {
        Object.assign(p, { times: p.times + 1, side, at: now });
        if (p.times < PASSES) continue;
        this.paced.delete(key);
        this.unlock(door, player.conn.id, now);
      }
    }
  }
}
