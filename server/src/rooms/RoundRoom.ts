// Shared base for modes played in rounds (tag, infection, battle royale): the
// round cycle, server-side bots, and paying XP at the end of a round.
//
// Round cycle:  waiting (need 2+ players) -> countdown (everyone is moved to
// a spawn point) -> playing -> ended (results shown) -> countdown ...
//
// Rooms with a ready vote (the battle royale, the boss fight) also wait, in
// "waiting" and after the results, until most real players (more than half)
// have voted to start.
//
// Subclasses say what happens when play starts, when a round is over, who
// won, and what bots do.

import type { Level } from "../../../shared/src/levels/types.ts";
import { BOT_LEVEL_NAMES, BOT_TUNING, type BotTuning } from "../../../shared/src/botTuning.ts";
import { PACE_NAMES, PACE_SPEED, type PlayerPace } from "../../../shared/src/paces.ts";
import type { BotLevel, ClientMsg, MapLook, RoundState, SkyTime } from "../../../shared/src/protocol.ts";
import type { RoomInfo } from "../../../shared/src/rooms.ts";
import { NavGrid } from "../bots/NavGrid.ts";
import { BotPeer } from "../Connection.ts";
import { XP } from "../xp.ts";
import { BROOM_MODES, flightRoom, outOfSky } from "../../../shared/src/flight.ts";
import { BROOM_BOOST, BROOM_SPEED, RUN_SPEED } from "../../../shared/src/constants.ts";
import type { Vec3 } from "../../../shared/src/protocol.ts";
import type { Player } from "./Room.ts";
import { Room } from "./Room.ts";

// Testing only: ROUND_TIME_SCALE=0.1 makes rounds 10x shorter.
export const SCALE = Math.min(1, Math.max(0.02, Number(process.env.ROUND_TIME_SCALE ?? 1)));
const LOOK_NAMES: Record<MapLook, string> = { storybook: "Storybook", realistic: "Realistic", old: "Old-school", modern: "Modern" };
const COUNTDOWN_MS = 5_000 * SCALE;
const RESULTS_MS = 8_000 * SCALE; // see resultsMs()
const MIN_PLAYERS = 2;
// Testing only: ROUND_READY=off starts rounds without the ready vote.
const READY_OFF = process.env.ROUND_READY === "off";

const MAX_BOTS = 6;
const BOT_NAMES = ["Bot Ash", "Bot Briar", "Bot Cinder", "Bot Dusk", "Bot Ember", "Bot Fennel", "Bot Gale", "Bot Hazel", "Bot Ivy", "Bot Jasper"];

// Bots' walking maps take a moment to build; share one per level.
const navGrids = new Map<string, NavGrid>();
// The walking map for a level, only if it's already been built (no work).
export function navGridIfBuilt(level: Level): NavGrid | undefined {
  return navGrids.get(level.id);
}

export function navGridFor(level: Level): NavGrid {
  let grid = navGrids.get(level.id);
  if (!grid) {
    grid = new NavGrid(level);
    navGrids.set(level.id, grid);
  }
  return grid;
}

// After brooms are switched off, moves made before a player's game heard of it still count.
const BROOMS_OFF_GRACE_MS = 1_000;

export type RoomBot = { peer: BotPeer; setTuning?: (tuning: BotTuning) => void };

export abstract class RoundRoom<B extends RoomBot = RoomBot> extends Room {
  protected state: RoundState = "waiting";
  protected endsAt: number | null = null;
  protected bots = new Map<number, B>(); // by player id, in the order added
  private ready = new Set<number>(); // people who voted to start the next round
  private lastTick = Date.now();

  constructor(info: RoomInfo, level: Level) {
    super(info, level);
  }

  protected get maxBots(): number {
    return MAX_BOTS;
  }

  // ---- What each mode decides ----

  protected abstract roundMs(): number;
  // Play just started (everyone present is in the round).
  protected abstract onPlayStart(now: number): void;
  // Ends the round early (e.g. everyone is cursed, one wizard left).
  protected abstract isRoundOver(): boolean;
  protected abstract results(now: number): { title: string; lines: string[] };
  // XP for a finished round (called after results()). Several entries for the
  // same player are added up into one award.
  protected abstract xpAwards(): { id: number; amount: number; reason: string }[];
  protected abstract createBot(peer: BotPeer): B;
  // One bot's turn: decide, move (via moveBot) and act.
  protected abstract runBot(bot: B, me: Player, now: number, dt: number): void;

  // Optional hooks.
  // Wait for most players to vote before starting a round.
  protected readyVote(): boolean {
    return false;
  }
  // Players needed for a round (a boss fight can be fought alone).
  protected minPlayers(): number {
    return MIN_PLAYERS;
  }
  protected resultsMs(): number {
    return RESULTS_MS;
  }
  // Before everyone is moved to a spawn point (e.g. switch the arena).
  protected beforeCountdown(_now: number): void {}
  // Where a round may start people (a list of its own: it gets shuffled).
  protected startPoints(): Vec3[] {
    return [...(this.level.spawnPoints ?? [this.level.spawn])];
  }
  protected onCountdown(_now: number): void {}
  protected onRoundEnded(_now: number): void {}
  protected onRoundTick(_now: number): void {}
  protected onJoinedRound(_player: Player): void {}
  protected onLeftRound(_player: Player): void {}
  protected onRoundMessage(_player: Player, _msg: ClientMsg): void {}

  // ---- Helpers ----

  protected nameOf(id: number): string {
    return this.players.get(id)?.conn.name ?? "someone";
  }

  // ---- Brooms: a room setting anyone can switch on or off ----

  protected broomsOn = false;
  private broomsUntil = 0;

  // Can you ride one now? (Some maps are made for it: always, there.)
  protected get riding(): boolean {
    return this.broomsOn || !!this.level.air;
  }

  protected override allowsBrooms(): boolean {
    return this.riding || Date.now() < this.broomsUntil;
  }

  // (You can get on one on top of the outer wall. From there: any way but out.)
  protected override canFlyTo(from: Vec3, to: Vec3): boolean {
    const sky = flightRoom(this.level);
    return outOfSky(to, sky) <= Math.max(1, outOfSky(from, sky));
  }

  private setBrooms(player: Player, on: boolean): void {
    if (player.conn.isBot || on === this.broomsOn || !BROOM_MODES.includes(this.info.mode)) return;
    this.broomsOn = on;
    if (!on) this.broomsUntil = Date.now() + BROOMS_OFF_GRACE_MS;
    this.broadcast({ t: "brooms", on });
    this.broadcast({ t: "announce", text: `${player.conn.name} turned brooms ${on ? "on (B to get on and off)" : "off"}.` });
  }

  // ---- The minimap: another setting of the room ----

  private minimapOn = false;

  private setMinimap(player: Player, on: boolean): void {
    if (player.conn.isBot || on === this.minimapOn || !BROOM_MODES.includes(this.info.mode)) return;
    this.minimapOn = on;
    this.broadcast({ t: "minimap", on });
    this.broadcast({ t: "announce", text: `${player.conn.name} turned the minimap ${on ? "on: it shows where everyone is" : "off"}.` });
  }

  // ---- How hard the bots are: easy, medium or hard, for everyone ----

  private botLevel: BotLevel = "medium";

  private setBotLevel(player: Player, level: BotLevel): void {
    if (player.conn.isBot || level === this.botLevel) return;
    this.botLevel = level;
    for (const bot of this.bots.values()) bot.setTuning?.(BOT_TUNING[level]);
    this.broadcast({ t: "botLevel", level });
    this.broadcast({ t: "announce", text: `${player.conn.name} set the bots to ${BOT_LEVEL_NAMES[level]}.` });
  }

  // ---- How fast everyone runs: a setting of the room ----

  private pace: PlayerPace = "normal";

  private setPace(player: Player, pace: PlayerPace): void {
    if (player.conn.isBot || pace === this.pace) return;
    this.pace = pace;
    for (const p of this.players.values()) p.moveCheck.roomMul = PACE_SPEED[pace];
    this.broadcast({ t: "pace", pace });
    this.broadcast({ t: "announce", text: `${player.conn.name} set the running speed to ${PACE_NAMES[pace]}.` });
  }

  // ---- How the Call of Duty maps look: the game's own style, or one of three others ----

  private mapLook: MapLook = "storybook";

  private setMapLook(player: Player, look: MapLook): void {
    if (player.conn.isBot || look === this.mapLook || !BROOM_MODES.includes(this.info.mode)) return;
    this.mapLook = look;
    this.broadcast({ t: "mapLook", look });
    this.broadcast({ t: "announce", text: `${player.conn.name} set the look of the Call of Duty maps to ${LOOK_NAMES[look]}.` });
  }

  // ---- Day or night: held for the room, or left to each map ----

  private skyTime: SkyTime = "auto";

  private setSkyTime(player: Player, time: SkyTime): void {
    if (player.conn.isBot || time === this.skyTime || !BROOM_MODES.includes(this.info.mode)) return;
    this.skyTime = time;
    this.broadcast({ t: "skyTime", time });
    this.broadcast({ t: "announce", text: `${player.conn.name} ${time === "auto" ? "let the time of day go its own way again" : `made it ${time}`}.` });
  }

  // The fastest anyone goes here before a spell or a powerup makes them faster.
  protected get topSpeed(): number {
    return this.riding ? BROOM_SPEED * BROOM_BOOST : RUN_SPEED;
  }

  // Bots move by setting their position directly; relay it like a real move.
  protected moveBot(me: Player, p: Player["p"], ry: number, now: number, how: { air?: boolean; climbing?: boolean; look?: number; broom?: boolean } = {}): void {
    const from = me.p;
    me.p = p;
    me.ry = ry;
    me.air = !!how.air;
    me.ladder = !!how.climbing;
    me.broom = !!how.broom;
    me.look = Math.round((how.look ?? 0) * 100) / 100;
    me.at = me.timer.moved(now);
    this.relayMove(me);
    this.onPlayerMoved(me, from, p, now);
  }

  // ---- Round cycle ----

  protected onTick(now: number): void {
    this.runBots(now);
    const enough = this.players.size >= this.minPlayers();
    switch (this.state) {
      case "waiting":
        if (enough && this.readyToStart()) this.startCountdown(now);
        break;
      case "countdown":
        if (!enough) this.setState("waiting", null);
        else if (now >= this.endsAt!) this.startPlaying(now);
        break;
      case "playing":
        if (!enough) this.endRound(now, true);
        else if (now >= this.endsAt! || this.isRoundOver()) this.endRound(now, false);
        break;
      case "ended":
        if (now >= this.endsAt!) {
          if (!enough) this.setState("waiting", null);
          else if (this.readyToStart()) this.startCountdown(now);
        }
        break;
    }
    this.onRoundTick(now);
  }

  private setState(state: RoundState, endsAt: number | null): void {
    this.state = state;
    this.endsAt = endsAt;
    this.broadcast({ t: "round", state, endsAt });
  }

  // ---- The ready vote ----

  private get humans(): number {
    return [...this.players.values()].filter((p) => !p.conn.isBot).length;
  }

  private readyNeeded(): number {
    return Math.floor(this.humans / 2) + 1;
  }

  private readyToStart(): boolean {
    if (!this.readyVote() || READY_OFF) return true;
    return this.humans > 0 && this.ready.size >= this.readyNeeded();
  }

  private broadcastReady(): void {
    if (!this.readyVote()) return;
    this.broadcast({ t: "readyState", ids: [...this.ready], needed: this.readyNeeded(), on: !READY_OFF });
  }

  private startCountdown(now: number): void {
    this.ready.clear();
    this.broadcastReady();
    this.beforeCountdown(now);
    // Everyone to a different spawn point (as far as there are enough).
    const points = this.startPoints().sort(() => Math.random() - 0.5);
    let i = 0;
    for (const player of this.players.values()) {
      this.teleport(player, points[i % points.length]);
      i++;
    }
    this.onCountdown(now);
    this.setState("countdown", now + COUNTDOWN_MS);
  }

  private startPlaying(now: number): void {
    this.setState("playing", now + this.roundMs());
    this.onPlayStart(now);
  }

  // cancelled: too many players left mid-round, so nobody really won.
  private endRound(now: number, cancelled: boolean): void {
    const { title, lines } = cancelled
      ? { title: "Round cancelled", lines: ["Not enough players left. Waiting for more wizards..."] }
      : this.results(now);
    if (!cancelled) this.payXp();
    this.setState("ended", now + this.resultsMs());
    this.onRoundEnded(now);
    this.broadcast({ t: "roundResult", title, lines });
    console.log(`[${this.name}] round over: ${title}`);
  }

  private payXp(): void {
    const humans = [...this.players.values()].filter((p) => !p.conn.isBot).length;
    const practice = humans < 2; // just you and bots: half XP
    const totals = new Map<number, { amount: number; reasons: string[] }>();
    for (const award of this.xpAwards()) {
      const t = totals.get(award.id) ?? { amount: 0, reasons: [] };
      t.amount += award.amount;
      t.reasons.push(award.reason);
      totals.set(award.id, t);
    }
    for (const [id, t] of totals) {
      const player = this.players.get(id);
      if (!player) continue;
      const amount = practice ? t.amount * XP.botsOnlyFraction : t.amount;
      this.giveXp(player, amount, t.reasons.join(", ") + (practice ? " (bots only: half XP)" : ""));
    }
  }

  // ---- Players coming and going ----

  protected onPlayerJoined(player: Player): void {
    player.conn.send({ t: "round", state: this.state, endsAt: this.endsAt });
    player.conn.send({ t: "botCount", count: this.bots.size, max: this.maxBots });
    if (this.broomsOn) player.conn.send({ t: "brooms", on: true });
    if (this.minimapOn) player.conn.send({ t: "minimap", on: true });
    if (this.botLevel !== "medium") player.conn.send({ t: "botLevel", level: this.botLevel });
    player.moveCheck.roomMul = PACE_SPEED[this.pace];
    if (this.pace !== "normal") player.conn.send({ t: "pace", pace: this.pace });
    if (this.mapLook !== "storybook") player.conn.send({ t: "mapLook", look: this.mapLook });
    if (this.skyTime !== "auto") player.conn.send({ t: "skyTime", time: this.skyTime });
    this.broadcastReady(); // one more person: the number needed may change
    this.onJoinedRound(player);
  }

  protected onPlayerLeft(player: Player): void {
    this.bots.delete(player.conn.id);
    this.ready.delete(player.conn.id);
    this.broadcastReady();
    // Bots don't play on their own: when the last person leaves, so do they.
    if (!player.conn.isBot && ![...this.players.values()].some((p) => !p.conn.isBot)) {
      for (const bot of [...this.bots.values()]) this.leave(bot.peer);
    }
    this.onLeftRound(player);
  }

  protected onMessage(player: Player, msg: ClientMsg): void {
    if (msg.t === "ready" && !player.conn.isBot) {
      // Toggle, only between rounds.
      if (this.state !== "waiting" && this.state !== "ended") return;
      if (this.ready.has(player.conn.id)) this.ready.delete(player.conn.id);
      else this.ready.add(player.conn.id);
      this.broadcastReady();
      return;
    }
    if (msg.t === "bots" && !player.conn.isBot) {
      if (msg.action === "add") this.addBot(player);
      else this.removeBot(player);
      return;
    }
    if (msg.t === "brooms") {
      this.setBrooms(player, msg.on);
      return;
    }
    if (msg.t === "mapLook") {
      this.setMapLook(player, msg.look);
      return;
    }
    if (msg.t === "skyTime") {
      this.setSkyTime(player, msg.time);
      return;
    }
    if (msg.t === "minimap") {
      this.setMinimap(player, msg.on);
      return;
    }
    if (msg.t === "pace") {
      this.setPace(player, msg.pace);
      return;
    }
    if (msg.t === "botLevel") {
      this.setBotLevel(player, msg.level);
      return;
    }
    this.onRoundMessage(player, msg);
  }

  // ---- Bots ----

  private addBot(by: Player): void {
    if (this.level.noBots) {
      by.conn.send({ t: "announce", text: `No bots on ${this.level.name.replace(/ \(.*\)$/, "")}: it's all parkour, and they can't keep up.` });
      return;
    }
    if (this.bots.size >= this.maxBots || this.isFull) return;
    const taken = new Set([...this.players.values()].map((p) => p.conn.name));
    const name = BOT_NAMES.find((n) => !taken.has(n));
    if (!name) return;
    const peer = new BotPeer(name);
    const bot = this.createBot(peer);
    bot.setTuning?.(BOT_TUNING[this.botLevel]);
    this.bots.set(peer.id, bot);
    this.join(peer); // through the normal join path: spawn, announce, late-joiner rules
    this.broadcast({ t: "botCount", count: this.bots.size, max: this.maxBots });
    this.broadcast({ t: "announce", text: `${by.conn.name} added ${name}.` });
  }

  // A parkour map: every bot goes home (they can't get around it).
  protected sendBotsHome(): void {
    if (!this.bots.size) return;
    for (const bot of [...this.bots.values()]) this.leave(bot.peer);
    this.broadcast({ t: "botCount", count: this.bots.size, max: this.maxBots });
    this.broadcast({ t: "announce", text: "The bots sit this one out: it's a parkour map." });
  }

  private removeBot(by: Player): void {
    const last = [...this.bots.values()].at(-1);
    if (!last) return;
    this.leave(last.peer);
    this.broadcast({ t: "botCount", count: this.bots.size, max: this.maxBots });
    this.broadcast({ t: "announce", text: `${by.conn.name} removed ${last.peer.name}.` });
  }

  // Each tick, every bot decides where to go and what to do. Their moves are
  // relayed like a real player's, and their actions take the same checks.
  private runBots(now: number): void {
    const dt = Math.min(0.2, (now - this.lastTick) / 1000);
    this.lastTick = now;
    for (const [id, bot] of this.bots) {
      const me = this.players.get(id);
      if (me) this.runBot(bot, me, now, dt);
    }
  }
}
