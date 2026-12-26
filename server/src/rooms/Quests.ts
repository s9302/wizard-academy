// The castle's errands (shared/src/quests.ts): who said yes to what, what
// they've picked up, and what they get for it. All of it is in the database, so
// it's still there tomorrow.
//
// (The server doesn't know where the castle's people are, so it can't tell
// whether you're really standing in front of one when you hand something over.
// It does check that you went to where the things lie, and it pays only once.)

import type { QuestDoMsg } from "../../../shared/src/protocol.ts";
import { findQuest, TAKE_REACH } from "../../../shared/src/quests.ts";
import { acceptQuest, finishQuest, questLog, takeQuestItem } from "../accounts.ts";
import type { Player } from "./Room.ts";

const GAP_MS = 250; // at most this often per player: each one is a database write
const SLACK = 2; // m more than the client's reach, for a slow connection

export class QuestKeeper {
  private giveXp: (player: Player, xp: number, reason: string) => void;
  private last = new WeakMap<Player, number>();

  constructor(giveXp: (player: Player, xp: number, reason: string) => void) {
    this.giveXp = giveXp;
  }

  joined(player: Player): void {
    void this.tell(player);
  }

  hear(player: Player, msg: QuestDoMsg, now = Date.now()): void {
    if (!player.conn.account || now - (this.last.get(player) ?? 0) < GAP_MS) return;
    this.last.set(player, now);
    if (msg.do === "take") {
      const spot = findQuest(msg.id)!.spots[msg.i!];
      const [x, y, z] = player.p;
      if (Math.hypot(x - spot[0], y - 0.9 - spot[1], z - spot[2]) > TAKE_REACH + SLACK) return;
    }
    void this.act(player, player.conn.account.id, msg);
  }

  private async act(player: Player, account: number, { do: what, id, i }: QuestDoMsg): Promise<void> {
    try {
      const did = await (what === "accept" ? acceptQuest(account, id) : what === "take" ? takeQuestItem(account, id, i!) : finishQuest(account, id));
      // (If nothing changed, their game may be behind: tell it how things are.)
      await this.tell(player, did ? { id, did: what } : undefined);
      if (!did || what !== "finish") return;
      const quest = findQuest(id)!;
      this.giveXp(player, quest.xp, quest.name);
    } catch (err) {
      console.error("errand %s failed for account %d:", id, account, err);
    }
  }

  private async tell(player: Player, news?: { id: QuestDoMsg["id"]; did: QuestDoMsg["do"] }): Promise<void> {
    const { account } = player.conn;
    if (!account) return;
    try {
      player.conn.send({ t: "quests", log: await questLog(account.id), ...(news ? { news } : {}) });
    } catch (err) {
      console.error("reading errands failed for account %d:", account.id, err);
    }
  }
}
