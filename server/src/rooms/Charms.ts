// Charms in the castle: who has cast what on whom, and for how long
// (shared/src/charms.ts). The castle's own people live in everyone's browser,
// not here, so for them we only remember it and pass it on.

import { CHARM_GAP_MS, CHARM_INFO, CHARM_RANGE, CHARM_SIZE, type CharmId, SHOO, THAW_MS, UPDRAFT } from "../../../shared/src/charms.ts";
import { GRAVITY } from "../../../shared/src/constants.ts";
import type { CharmedMsg, CharmMsg, ServerMsg } from "../../../shared/src/protocol.ts";
import type { Player } from "./Room.ts";

type Subject = number | string; // a player's id, or a castle person's

export class CharmKeeper {
  private players: ReadonlyMap<number, Player>;
  private broadcast: (msg: ServerMsg) => void;
  private lasting = new Map<Subject, Map<CharmId, number>>(); // until when
  private castAt = new Map<number, number>();
  private thawed = new Map<Subject, number>(); // can be frozen again from then on

  constructor(players: ReadonlyMap<number, Player>, broadcast: (msg: ServerMsg) => void) {
    this.players = players;
    this.broadcast = broadcast;
  }

  // Is this charm on them now?
  has(who: Subject, c: CharmId, now: number): boolean {
    return (this.lasting.get(who)?.get(c) ?? 0) > now;
  }

  // (true: it hit whoever it was for.)
  cast(caster: Player, msg: CharmMsg, now = Date.now()): boolean {
    const by = caster.conn.id;
    const { c } = msg;
    const charm = CHARM_INFO[c];
    if (now - (this.castAt.get(by) ?? 0) < CHARM_GAP_MS || this.has(by, "holdfast", now)) return false;
    const on: Subject = msg.npc ?? msg.on ?? by;
    if (on === by ? charm.on === "others" : charm.on === "self") return false;
    const target = typeof on === "number" ? this.players.get(on) : undefined;
    if (typeof on === "number") {
      if (!target) return false;
      const [a, b] = [caster.p, target.p];
      if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > CHARM_RANGE + 2) return false; // (you see them a moment late)
    }
    this.castAt.set(by, now);

    const out: CharmedMsg = { t: "charmed", by, c, on, ms: charm.ms };
    // A ward stops everybody else's.
    if (on !== by && this.has(on, "hearthward", now)) return this.fail({ ...out, ms: 0, failed: "ward" });
    if (c === "holdfast" && now < (this.thawed.get(on) ?? 0)) return this.fail({ ...out, ms: 0, failed: "thawed" });

    if (c === "unravel") {
      if (this.has(on, "holdfast", now)) this.thawed.set(on, now + THAW_MS);
      this.lasting.delete(on);
    } else if (charm.ms) {
      const theirs = this.lasting.get(on) ?? new Map<CharmId, number>();
      // Being small and being big don't go together.
      if (CHARM_SIZE[c]) for (const other of Object.keys(CHARM_SIZE) as CharmId[]) theirs.delete(other);
      theirs.set(c, now + charm.ms);
      this.lasting.set(on, theirs);
      if (c === "holdfast") this.thawed.set(on, now + charm.ms + THAW_MS);
    }
    this.broadcast(out);

    // Their own game moves them; the speed check has to let it.
    if (!target) return true;
    if (c === "updraft") target.moveCheck.grantUp((UPDRAFT.lift * UPDRAFT.lift) / (2 * GRAVITY) + 1.5);
    if (c === "shoo") {
      let [x, z] = [target.p[0] - caster.p[0], target.p[2] - caster.p[2]];
      const far = Math.hypot(x, z);
      if (far < 0.01) [x, z] = [-Math.sin(caster.ry), -Math.cos(caster.ry)];
      else [x, z] = [x / far, z / far];
      target.moveCheck.grant(SHOO.speed * SHOO.seconds + 2);
      target.moveCheck.grantUp((SHOO.lift * SHOO.lift) / (2 * GRAVITY) + 1);
      target.conn.send({ t: "knock", v: [x * SHOO.speed, SHOO.lift, z * SHOO.speed], s: SHOO.seconds });
    }
    return true;
  }

  private fail(msg: CharmedMsg): boolean {
    this.broadcast(msg);
    return false;
  }

  // Somebody new should see what everyone's under.
  joined(player: Player, now = Date.now()): void {
    for (const [on, theirs] of this.lasting) {
      for (const [c, until] of theirs) {
        if (until > now) player.conn.send({ t: "charmed", by: 0, c, on, ms: until - now });
        else theirs.delete(c);
      }
      if (!theirs.size) this.lasting.delete(on);
    }
  }

  left(id: number): void {
    this.lasting.delete(id);
    this.castAt.delete(id);
    this.thawed.delete(id);
  }
}
