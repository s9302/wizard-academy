// The academy hub: free movement, plus portals to every other room. Walking
// into a portal is detected by the client (it can join any room anyway); the
// hub's jobs are putting people who come back in front of the portal they
// used, keeping the portal signs' player counts up to date, saving loadouts
// from the Spellbook and Wardrobe (only here, where they stand), the castle's
// secret doors (DoorKeeper.ts, Vigil.ts), the willow that hits (Willow.ts),
// Gryffindor's test of courage (Courage.ts), charms (Charms.ts), the forest's
// animals (Wilds.ts), errands (Quests.ts), sweethearts (Hearts.ts), and deciding for the Sorting Hat.

import type { ClientMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { saveLoadout } from "../accounts.ts";
import type { HouseId } from "../../../shared/src/houses.ts";
import { SORT_REACH, type SortAnswer, sortInto } from "../../../shared/src/sorting.ts";
import { lookOf } from "../../../shared/src/unlocks.ts";
import type { Level } from "../../../shared/src/levels/types.ts";
import { portalPoint } from "../../../shared/src/levels/types.ts";
import type { RoomInfo } from "../../../shared/src/rooms.ts";
import { PLAYER_HALF_HEIGHT, PLAYER_RADIUS } from "../../../shared/src/constants.ts";
import { CharmKeeper } from "./Charms.ts";
import { CourageKeeper } from "./Courage.ts";
import { DoorKeeper } from "./DoorKeeper.ts";
import type { EmoteId } from "../../../shared/src/emotes.ts";
import { isWild } from "../../../shared/src/levels/forestLife.ts";
import { type Player, Room } from "./Room.ts";
import { VigilKeeper } from "./Vigil.ts";
import { HeartKeeper } from "./Hearts.ts";
import { QuestKeeper } from "./Quests.ts";
import { WildKeeper } from "./Wilds.ts";
import { WillowTemper } from "./Willow.ts";

const COUNTS_INTERVAL_MS = 2000;
const SORT_MS = 2000; // the hat takes its time: at most this often per player
const LOADOUT_SAVE_MS = 400; // at most this often per player (each one is a database write)
// How far in front of its portal someone coming back appears.
const ARRIVAL_DISTANCE = 3.5;
const CAPSULE_CENTER = PLAYER_HALF_HEIGHT + PLAYER_RADIUS; // above the floor

export class HubRoom extends Room {
  // Anyone can fly about the academy on a broom (B).
  protected override allowsBrooms(): boolean {
    return true;
  }
  protected override allowsSizes(): boolean {
    return true;
  }

  private counts: () => Record<string, number>;
  private lastCounts = "";
  private nextCountsAt = 0;
  private lastSave = new Map<number, number>();
  private lastSort = new Map<number, number>();
  private doors: DoorKeeper;
  private vigil: VigilKeeper | null;
  private willow: WillowTemper | null;
  private courage: CourageKeeper | null;
  private charms = new CharmKeeper(this.players, (msg) => this.broadcast(msg));
  private wilds: WildKeeper | null;
  private quests = new QuestKeeper((player, xp, reason) => this.giveXp(player, xp, reason));
  private hearts = new HeartKeeper((player, xp, reason) => this.giveXp(player, xp, reason));

  constructor(info: RoomInfo, level: Level, counts: () => Record<string, number>) {
    super(info, level);
    this.counts = counts;
    this.doors = new DoorKeeper(level.doors ?? [], (msg) => this.broadcast(msg));
    const guarded = level.doors?.find((d) => d.id === level.vigil?.door);
    this.vigil = guarded ? new VigilKeeper(guarded, this.doors, (msg) => this.broadcast(msg)) : null;
    this.willow = level.willow ? new WillowTemper(level.willow, (msg) => this.broadcast(msg)) : null;
    this.wilds = level.wood
      ? new WildKeeper({ players: this.players, under: (id, c) => this.charms.has(id, c, Date.now()), teleport: (player, p, yaw) => this.teleport(player, p, yaw) })
      : null;
    this.courage = level.courage ? new CourageKeeper(level.courage, (msg) => this.broadcast(msg)) : null;
  }

  protected override arrivalPoint(from: string): { p: Vec3; yaw: number } | null {
    const portal = this.level.portals?.find((x) => x.room === from);
    if (!portal) return null;
    const side = (Math.random() - 0.5) * 1.5; // a little apart if several come back at once
    // On the path past the step, facing away from the portal (toward the plaza).
    return { p: portalPoint(portal, side, CAPSULE_CENTER + 0.1, ARRIVAL_DISTANCE), yaw: portal.yaw };
  }

  protected override onPlayerJoined(player: Player): void {
    player.conn.send({ t: "roomCounts", counts: this.counts() });
    this.doors.joined(player);
    this.vigil?.joined(player);
    this.charms.joined(player);
    this.quests.joined(player);
    this.hearts.joined(player);
  }

  protected override onPlayerLeft(player: Player): void {
    this.lastSave.delete(player.conn.id);
    this.lastSort.delete(player.conn.id);
    this.doors.left(player.conn.id);
    this.vigil?.left(player.conn.id);
    this.willow?.left(player.conn.id);
    this.courage?.left(player.conn.id);
    this.charms.left(player.conn.id);
    this.wilds?.left(player.conn.id);
  }

  protected override onPlayerMoved(player: Player, from: Vec3, to: Vec3, now: number): void {
    this.doors.moved(player, from, to, now);
    this.willow?.moved(player.conn.id, from, to, now);
    this.courage?.moved(player, now);
  }

  protected override emote(player: Player, e: EmoteId, now = Date.now()): void {
    super.emote(player, e, now);
    if (e === "bow") this.wilds?.bow(player, now);
  }

  protected override onMessage(player: Player, msg: ClientMsg): void {
    if (msg.t === "useDoor") return this.doors.use(player, msg.id, msg.answer);
    if (msg.t === "sort") return this.sort(player, msg.answers);
    if (msg.t === "questDo") return this.quests.hear(player, msg);
    if (msg.t === "heartDo") return this.hearts.hear(player, msg);
    if (msg.t === "charm") {
      const wild = isWild(msg.npc) ? msg.npc : null;
      if (wild && !this.wilds?.reaches(player, wild)) return;
      const hit = this.charms.cast(player, msg);
      if (hit && wild) this.wilds?.charmed(wild, msg.c, player);
      if (hit && msg.c === "roar") this.wilds?.roared(player);
      return;
    }
    if (msg.t !== "loadout") return;
    const conn = player.conn;
    const account = conn.account;
    const now = Date.now();
    if (!account || now - (this.lastSave.get(conn.id) ?? 0) < LOADOUT_SAVE_MS) return;
    this.lastSave.set(conn.id, now);
    // Checked against fresh unlocks: anything locked falls back to the default.
    // The class and arena abilities aren't part of this message: keep the
    // saved ones. A message without a house keeps yours (you can only switch).
    this.save(player, { ...msg, cls: account.loadout.cls, abil: account.loadout.abil, house: msg.house ?? account.loadout.house });
  }

  // The Sorting Hat has heard someone out: their house is saved, and everyone
  // in the academy is told.
  private sort(player: Player, answers: SortAnswer[]): void {
    const { conn, p } = player;
    const hat = this.level.sorting;
    const now = Date.now();
    if (!hat || !conn.account || now - (this.lastSort.get(conn.id) ?? 0) < SORT_MS) return;
    if (Math.hypot(p[0] - hat.pos[0], p[1] - hat.pos[1], p[2] - hat.pos[2]) > SORT_REACH) return;
    this.lastSort.set(conn.id, now);
    const house: HouseId = sortInto(answers, Math.random());
    this.save(player, { ...conn.account.loadout, house }, () => this.broadcast({ t: "sorted", id: conn.id, house }));
  }

  private save(player: Player, wanted: unknown, then?: () => void): void {
    const conn = player.conn;
    const account = conn.account!;
    saveLoadout(account.id, wanted)
      .then(({ loadout, unlocked }) => {
        account.loadout = loadout;
        account.unlocked = unlocked;
        conn.look = lookOf(loadout);
        conn.send({ t: "loadoutSaved", ...loadout });
        if (conn.room === this) this.broadcast({ t: "look", id: conn.id, look: conn.look }, conn.id);
        if (conn.room === this) then?.();
      })
      .catch((err) => console.error("saving loadout for %s failed:", account.username, err));
  }

  protected override onTick(now: number): void {
    if (this.playerCount === 0) return;
    this.charms.tick(now);
    this.wilds?.tick(now);
    this.vigil?.tick(this.players.values(), now);
    this.willow?.tick(this.players.values(), this.doors.isOpen(this.level.willow!.door, now), now);
    if (now < this.nextCountsAt) return;
    this.nextCountsAt = now + COUNTS_INTERVAL_MS;
    const counts = this.counts();
    const text = JSON.stringify(counts);
    if (text === this.lastCounts) return;
    this.lastCounts = text;
    this.broadcast({ t: "roomCounts", counts });
  }
}
