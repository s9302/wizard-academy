// Who's sweet on whom (shared/src/romance.ts): how far each player is with the
// castle's four guests. It's in the database, and only you are told of it.
//
// (As with errands, the server doesn't know where the castle's people are. It
// does check the order of things, that you went to where the gift lay, and that
// you go out with one of them at a time.)

import type { HeartDoMsg } from "../../../shared/src/protocol.ts";
import { DATE_XP, findSweetheart, GIFT_REACH } from "../../../shared/src/romance.ts";
import { heartLog, heartStep } from "../accounts.ts";
import type { Player } from "./Room.ts";

const GAP_MS = 250; // at most this often per player: each one is a database write
const SLACK = 2; // m more than the client's reach, for a slow connection

export class HeartKeeper {
  private giveXp: (player: Player, xp: number, reason: string) => void;
  private last = new WeakMap<Player, number>();

  constructor(giveXp: (player: Player, xp: number, reason: string) => void) {
    this.giveXp = giveXp;
  }

  joined(player: Player): void {
    void this.tell(player);
  }

  hear(player: Player, msg: HeartDoMsg, now = Date.now()): void {
    if (!player.conn.account || now - (this.last.get(player) ?? 0) < GAP_MS) return;
    this.last.set(player, now);
    if (msg.do === "take") {
      const [x, y, z] = findSweetheart(msg.who)!.gift.at;
      const { p } = player;
      if (Math.hypot(p[0] - x, p[1] - 0.9 - y, p[2] - z) > GIFT_REACH + SLACK) return;
    }
    void this.act(player, player.conn.account.id, msg);
  }

  private async act(player: Player, account: number, { do: what, who }: HeartDoMsg): Promise<void> {
    try {
      const did = await heartStep(account, who, what);
      await this.tell(player, did ? { who, did: what } : undefined);
      if (did && what === "date") this.giveXp(player, DATE_XP, `An evening with ${findSweetheart(who)!.name}`);
    } catch (err) {
      console.error("%s with %s failed for account %d:", what, who, account, err);
    }
  }

  private async tell(player: Player, news?: { who: HeartDoMsg["who"]; did: HeartDoMsg["do"] }): Promise<void> {
    const { account } = player.conn;
    if (!account) return;
    try {
      player.conn.send({ t: "sweethearts", log: await heartLog(account.id), ...(news ? { news } : {}) });
    } catch (err) {
      console.error("reading hearts failed for account %d:", account.id, err);
    }
  }
}
