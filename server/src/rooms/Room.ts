// Base class for every game mode. A room owns a set of players and runs a
// fixed-rate "tick" for timers and game rules. Each mode (parkour, tag, battle
// royale...) will be a subclass that overrides the hooks below.

import type { ClientMsg, Maneuver, MovedMsg, MoveMsg, ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { MAX_PLAYERS_PER_ROOM, NET_INTERVAL_MS } from "../../../shared/src/constants.ts";
import { inPit, type Level, onPad, PAD_RADIUS, type Pit, TELEPORT_RADIUS } from "../../../shared/src/levels/types.ts";
import { EMOTE_GAP_MS, type EmoteId } from "../../../shared/src/emotes.ts";
import { GRAVITY } from "../../../shared/src/constants.ts";
import type { RoomInfo } from "../../../shared/src/rooms.ts";
import { awardXp } from "../accounts.ts";
import type { Peer } from "../Connection.ts";
import { SlidingWindowLimiter } from "../limits.ts";
import { MoveCheck } from "../MoveCheck.ts";
import { MoveTimer } from "../MoveTimer.ts";

// A few rejected moves can happen to anyone on a bad connection; this many in
// a short time means a cheat client.
const MAX_STRIKES = 5;
const STRIKE_WINDOW_MS = 30_000;

export type Player = {
  conn: Peer; // a real player's connection, or a bot
  p: Vec3; // last accepted position
  ry: number;
  size?: number; // charmed smaller or bigger (the academy; left out: their usual size)
  crouch?: boolean; // crouching: 0.6 m shorter (p is still the standing center)
  broom?: boolean; // riding a broom (only where the room allows them)
  air?: boolean; // jumping or falling, and
  ladder?: boolean; // climbing: only for how others see them
  maneuver?: Maneuver; // visual only
  look?: number; // how far up or down they're looking, radians
  emotedAt?: number; // when they last waved, danced...
  at: number; // when they were at p (server clock)
  timer: MoveTimer;
  tp: number; // how many times the server has teleported this player
  moveCheck: MoveCheck;
};

export abstract class Room {
  readonly name: string; // room id, e.g. "tag"
  readonly info: RoomInfo;
  level: Level; // the battle royale switches arenas between rounds
  readonly maxPlayers: number = MAX_PLAYERS_PER_ROOM;
  protected players = new Map<number, Player>();
  private tickTimer: NodeJS.Timeout | null = null;
  private strikes = new SlidingWindowLimiter(MAX_STRIKES, STRIKE_WINDOW_MS);

  constructor(info: RoomInfo, level: Level) {
    this.name = info.id;
    this.info = info;
    this.level = level;
  }

  get playerCount(): number {
    return this.players.size;
  }

  get humanCount(): number {
    let n = 0;
    for (const player of this.players.values()) if (!player.conn.isBot) n++;
    return n;
  }

  get isFull(): boolean {
    return this.players.size >= this.maxPlayers;
  }

  // ---- Hooks for subclasses ----

  // Where a player arriving from another room (hello.from) appears, and which
  // way they face. null = the usual spawnPoint().
  protected arrivalPoint(_from: string): { p: Vec3; yaw: number } | null {
    return null;
  }

  // Where a new player appears: one of the level's spawn points (or its single
  // spawn), spread out a little so players don't appear inside each other.
  protected spawnPoint(): Vec3 {
    const points = this.level.spawnPoints;
    const [x, y, z] = points?.length ? points[Math.floor(Math.random() * points.length)] : this.level.spawn;
    const angle = Math.random() * Math.PI * 2;
    const r = Math.random() * this.level.spawnSpread;
    return [x + Math.cos(angle) * r, y, z + Math.sin(angle) * r];
  }
  // Where a player goes after falling off the level (parkour: last checkpoint).
  protected respawnPoint(_player: Player): Vec3 {
    return this.spawnPoint();
  }
  protected onPlayerJoined(_player: Player): void {}
  protected onPlayerLeft(_player: Player): void {}
  // After a move passed the sanity check: game rules that depend on where
  // players are (checkpoints, tag range, the zone) hook in here.
  protected onPlayerMoved(_player: Player, _from: Vec3, _to: Vec3, _now: number): void {}
  // Touched a lava or void pit (default: back to a safe spot).
  protected onPit(player: Player, pit: Pit): void {
    this.teleport(player, this.respawnPoint(player));
    player.conn.send({ t: "announce", text: pit.kind === "lava" ? "Too hot! Back you go." : "The void spat you back out." });
  }
  // Fell off the level (after being put back at a spawn point).
  protected onFellOut(_player: Player): void {}
  // Launched by a jump pad (the battle royale forgives the fall).
  protected onJumpPad(_player: Player, _now: number): void {}
  // Mode-specific messages go here later.
  protected onMessage(_player: Player, _msg: ClientMsg): void {}
  // Called NET_RATE_HZ times per second.
  protected onTick(_now: number): void {}

  // ---- Shared behavior ----

  start(): void {
    this.tickTimer = setInterval(() => this.onTick(Date.now()), NET_INTERVAL_MS);
  }

  stop(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = null;
  }

  join(conn: Peer, from?: string): void {
    const arrival = from ? this.arrivalPoint(from) : null;
    const spawn = arrival?.p ?? this.spawnPoint();
    const player: Player = { conn, p: spawn, ry: arrival?.yaw ?? 0, tp: 0, moveCheck: new MoveCheck(), at: Date.now(), timer: new MoveTimer() };

    conn.send({
      t: "welcome",
      id: conn.id,
      room: this.name,
      spawn,
      yaw: arrival?.yaw,
      time: Date.now(),
      players: [...this.players.values()].map((other) => ({
        id: other.conn.id,
        name: other.conn.name,
        p: other.p,
        ry: other.ry,
        look: other.conn.look,
        admin: other.conn.isAdmin,
      })),
    });

    this.players.set(conn.id, player);
    conn.room = this;
    this.broadcast(
      { t: "join", player: { id: conn.id, name: conn.name, p: player.p, ry: player.ry, look: conn.look, admin: conn.isAdmin }, time: Date.now() },
      conn.id,
    );
    this.onPlayerJoined(player);
    console.log(`[${this.name}] ${conn.name} (#${conn.id}) joined, ${this.players.size} online`);
  }

  leave(conn: Peer): void {
    const player = this.players.get(conn.id);
    if (!player) return;
    this.players.delete(conn.id);
    this.warpReady.delete(conn.id);
    conn.room = null;
    this.broadcast({ t: "leave", id: conn.id });
    this.onPlayerLeft(player);
    console.log(`[${this.name}] ${conn.name} (#${conn.id}) left, ${this.players.size} online`);
  }

  handleMessage(conn: Peer, msg: ClientMsg): void {
    const player = this.players.get(conn.id);
    if (!player) return;
    if (msg.t === "move") {
      this.handleMove(player, msg);
    } else if (msg.t === "respawn") {
      // Only honored if the player really is falling out of the world.
      if (player.p[1] < this.level.killY + 5) {
        this.teleport(player, this.respawnPoint(player));
        this.onFellOut(player);
      }
    } else if (msg.t === "emote") {
      const now = Date.now();
      if (now - (player.emotedAt ?? 0) < EMOTE_GAP_MS || !this.canEmote(player)) return;
      this.emote(player, msg.e, now);
    } else {
      this.onMessage(player, msg);
    }
  }

  // Can everyone else see them wave? (Not when they've vanished, or are out.)
  protected canEmote(_player: Player): boolean {
    return true;
  }

  protected emote(player: Player, e: EmoteId, now = Date.now()): void {
    player.emotedAt = now;
    this.broadcast({ t: "emoted", id: player.conn.id, e }, player.conn.id);
  }

  // Give XP to a player's account (bots have none) and tell them. Saving is
  // async; the game doesn't wait for it.
  protected giveXp(player: Player, amount: number, reason: string): void {
    const account = player.conn.account;
    const xp = Math.round(amount);
    if (!account || account.isAdmin || xp <= 0) return; // admins don't level
    awardXp(account.id, xp, reason)
      .then((total) => player.conn.send({ t: "xp", amount: xp, reason, total }))
      .catch((err) => console.error("XP award failed for %s:", account.username, err));
  }

  // Move a player. The client applies it and starts tagging its moves with
  // the new tp number; anything still in flight from before is ignored.
  protected teleport(player: Player, p: Vec3, yaw?: number): void {
    player.tp += 1;
    player.p = p;
    player.moveCheck.reset();
    player.air = player.ladder = false;
    player.maneuver = undefined;
    player.at = player.timer.moved(Date.now());
    player.conn.send({ t: "teleport", p, tp: player.tp, yaw });
    this.relayMove(player);
  }

  // Can players ride brooms here? (The academy and ditchquid say yes.)
  protected allowsBrooms(): boolean {
    return false;
  }

  // Is that as far as a broom goes? (The arenas have a ceiling: flight.ts.)
  protected canFlyTo(_from: Vec3, _to: Vec3): boolean {
    return true;
  }

  // Can players be smaller or bigger here? (The academy says yes.)
  protected allowsSizes(): boolean {
    return false;
  }

  // Movement is client-authoritative, within reason: accept the position and
  // relay it, unless it implies impossible speed. Then snap the player back.
  protected handleMove(player: Player, msg: MoveMsg): void {
    if (msg.tp !== player.tp) return; // sent before the client saw our last teleport

    // On a broom only where they're allowed (the check uses its speeds).
    player.moveCheck.broom = !!msg.b && this.allowsBrooms();
    if (player.moveCheck.broom && !player.conn.isAdmin && !this.canFlyTo(player.p, msg.p)) {
      this.teleport(player, player.p);
      return;
    }
    // Admins can fly (and pass through walls), so they skip the speed check.
    if (!player.conn.isAdmin && !player.moveCheck.allow(player.p, msg.p)) {
      const conn = player.conn;
      console.warn(`[${this.name}] rejected move from ${conn.name} (#${conn.id}): ${JSON.stringify(player.p)} -> ${JSON.stringify(msg.p)}`);
      this.strikes.record(String(conn.id));
      if (this.strikes.retryAfterMs(String(conn.id)) > 0) {
        conn.kick("Movement rejected too many times.");
        return;
      }
      this.teleport(player, player.p);
      return;
    }

    const from = player.p;
    const now = Date.now();
    player.p = msg.p;
    player.ry = msg.ry;
    player.size = this.allowsSizes() ? msg.s : undefined;
    player.crouch = !!msg.c;
    player.broom = player.moveCheck.broom;
    player.air = !!msg.a;
    player.ladder = !!msg.l;
    player.look = msg.rx;
    const maneuver = msg.maneuver;
    player.maneuver = maneuver && (maneuver.kind === "dash" ? !player.broom && !player.ladder && this.info.mode !== "parkour" : player.broom)
      ? maneuver : undefined;
    player.at = player.timer.at(msg.ct, now);
    this.relayMove(player);
    this.onPlayerMoved(player, from, msg.p, now);
    if (player.conn.room === this && this.players.get(player.conn.id) === player && player.tp === msg.tp) this.checkFeatures(player, now);
  }

  // ---- Arena features: teleporters, jump pads, pits ----

  private warpReady = new Map<number, number>();

  // Called for real players' accepted moves (bots never step on these).
  private checkFeatures(player: Player, now: number): void {
    const L = this.level;
    const p = player.p;
    for (const pad of L.jumpPads ?? []) {
      if (!onPad(p, pad.pos, PAD_RADIUS + 0.3)) continue;
      // The client launches itself; let the climb through the speed check.
      player.moveCheck.grantUp((pad.power * pad.power) / (2 * GRAVITY) + 1.5);
      this.onJumpPad(player, now);
    }
    if (L.air && p[1] < L.air.low) {
      this.onPit(player, { pos: [p[0], L.air.low, p[2]], size: [1, 1], kind: "void" });
      return;
    }
    for (const pit of L.pits ?? []) {
      if (!inPit(p, pit)) continue;
      this.onPit(player, pit);
      return;
    }
    for (const t of L.teleporters ?? []) {
      const id = player.conn.id;
      if (!onPad(p, t.pos, TELEPORT_RADIUS) || now < (this.warpReady.get(id) ?? 0)) continue;
      this.warpReady.set(id, now + 1500);
      this.broadcast({ t: "warp", id, from: p, to: t.to });
      this.teleport(player, t.to, t.yaw);
      return;
    }
  }

  // Tell everyone else where this player is now. (The battle royale skips
  // this while someone has vanished, so nobody's game even knows.)
  protected relayMove(player: Player): void {
    const moved: MovedMsg = { t: "moved", id: player.conn.id, p: player.p, ry: player.ry, time: player.at };
    if (player.size) moved.s = player.size;
    if (player.crouch) moved.c = true;
    if (player.broom) moved.b = true;
    if (player.air) moved.a = true;
    if (player.ladder) moved.l = true;
    if (player.look) moved.rx = player.look;
    if (player.maneuver) moved.maneuver = player.maneuver;
    this.broadcast(moved, player.conn.id);
  }

  protected broadcast(msg: ServerMsg, exceptId?: number): void {
    const text = JSON.stringify(msg);
    for (const player of this.players.values()) {
      if (player.conn.id !== exceptId) player.conn.sendRaw(text);
    }
  }
}
