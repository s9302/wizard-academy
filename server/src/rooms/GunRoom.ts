// Gunfight: the battle royale's arenas, votes, teams, bots and storm, with guns
// (shared/src/guns.ts) instead of spells. Every soldier has a class: two guns,
// grenades and a special (E). Guns and supplies lie about the map, and you drop
// what you hold when you're knocked out.
//
// Bullets land at once: the server follows each one from the shooter's eyes and
// tests it against where the others were on the shooter's screen. Rockets and
// grenades fly like the battle royale's spells.
//
// The match goes by rules anyone can change at any time: the storm, health that
// comes back, respawning, and how many lives everyone has. It ends when someone
// (or a team) has knocked out enough others, when time runs out, or when there's
// nobody left to fight.

import type { ClassId, Hand } from "../../../shared/src/classes.ts";
import { STORM_STAGES, STORM_START_RADIUS } from "../../../shared/src/combat.ts";
import { CROUCH_DROP, EYE_HEIGHT } from "../../../shared/src/constants.ts";
import * as G from "../../../shared/src/guns.ts";
import { BLASTS, FIRE, FLASH, GUNS, type BlastKind, type GunId, type GunItem, type GunRules, isGun, KNIFE, NADES, type NadeId, REGEN, SOLDIERS, SOLDIER_IDS, type SoldierId, SPECIALS, SUPPLIES, type SupplyId, TO_WIN } from "../../../shared/src/guns.ts";
import { ARENAS_BY_SIZE } from "../../../shared/src/levels/arenas.ts";
import { COD_ARENAS } from "../../../shared/src/levels/codMaps.ts";
import { floorBelow, lerp3, lineOfSight, segmentHitsCapsule, segmentHitsLevel, segmentHitsPlayer } from "../../../shared/src/levels/geometry.ts";
import type { Level } from "../../../shared/src/levels/types.ts";
import type { BoomMsg, ClientMsg, LineupEntry, PickupInfo, Vec3 } from "../../../shared/src/protocol.ts";
import type { RoomInfo } from "../../../shared/src/rooms.ts";
import type { Look } from "../../../shared/src/unlocks.ts";
import { GunBot } from "../bots/GunBot.ts";
import type { RoyaleBot } from "../bots/RoyaleBot.ts";
import type { BotPeer } from "../Connection.ts";
import { XP } from "../xp.ts";
import type { Player } from "./Room.ts";
import { navGridFor, SCALE } from "./RoundRoom.ts";
import { type Projectile, RoyaleRoom } from "./RoyaleRoom.ts";

const ROUND_MS = 10 * 60_000 * SCALE;
const MAX_GUN_BOTS = 10;
const TEAM = ["Red", "Blue"];
const SHOT_SLACK_MS = 140; // shots arrive unevenly: so far ahead of their time is fine
const RELOAD_SLACK_MS = 120;
const BULLET = 0.03; // m, how thick
const HEAD_R = 0.24;
const HEAD_AT = 0.68; // above someone's middle
const ITEM_BACK_MS = 20_000; // a spot on the ground fills again
const DROP_MS = 30_000; // a dropped gun stays
const FILLED = 0.75; // of the spots, at the start
const BURN_TICK_MS = 250;
const STRIKE = { first: 1_300, gap: 170, bombs: 6, apart: 3.4, range: 110 };
const BOT_TAKES_MS = 25_000; // a bot swaps its gun for one it walks over this often at most

// Bots dress for their job.
const SOLDIER_LOOK: Record<SoldierId, Pick<Look, "outfit" | "hat" | "robe">> = {
  assault: { outfit: "battlemage", hat: "none", robe: "moss" },
  sniper: { outfit: "ranger", hat: "hood", robe: "emerald" },
  bombardier: { outfit: "battlemage", hat: "beret", robe: "ember" },
  scout: { outfit: "rogue", hat: "none", robe: "swift" },
  heavy: { outfit: "battlemage", hat: "horned", robe: "midnight" },
  medic: { outfit: "duelist", hat: "beret", robe: "ivory" },
  breacher: { outfit: "rogue", hat: "hood", robe: "midnight" },
  pyro: { outfit: "duelist", hat: "none", robe: "crimson" },
};

type Held = { id: GunId; mag: number; reserve: number };
type Kit = {
  cls: SoldierId;
  guns: [Held, Held];
  slot: 0 | 1;
  nades: number;
  readyAt: number; // the gun just drawn is up
  nextShot: number;
  burst: number; // shots left in this burst
  reloadAt: number; // done reloading then (0: not reloading)
  nextNade: number;
  nextStab: number;
  specialAt: number;
  safeUntil: number;
  hurtAt: number;
  healed: number; // health coming back, not yet a whole point
};
type Item = GunItem & { mag?: number; reserve?: number; spot?: number; until?: number };
type Bomb = { id: number; at: number; p: Vec3; owner: number; kind: "strike" | Exclude<NadeId, "molotov"> };
type Burn = { p: Vec3; r: number; until: number; next: number; owner: number };
type Tally = { kills: number; deaths: number };

let nextItemId = 1;
let nextBombId = 1;

const dist3 = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const eye = (p: Vec3): Vec3 => [p[0], p[1] + EYE_HEIGHT, p[2]];
const cm = (p: Vec3): Vec3 => [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100, Math.round(p[2] * 100) / 100];
const fresh = (id: GunId): Held => ({ id, mag: GUNS[id].mag, reserve: GUNS[id].reserve });
const any = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

function weighted<T extends string>(table: Record<T, { weight: number }>): T {
  const ids = Object.keys(table) as T[];
  let roll = Math.random() * ids.reduce((sum, id) => sum + table[id].weight, 0);
  return ids.find((id) => (roll -= table[id].weight) < 0) ?? ids[0];
}

export class GunRoom extends RoyaleRoom {
  protected override readonly oneSet = false;
  private rules: GunRules = { ...G.DEFAULT_RULES };
  private soldiers = new Map<number, SoldierId>(); // what each wants to be, from their next life
  private kits = new Map<number, Kit>();
  private tally = new Map<number, Tally>();
  private comeBackAt = new Map<number, number>();
  private items = new Map<number, Item>();
  private fillAt = new Map<number, number>(); // spot -> when it has something again
  private bombs: Bomb[] = [];
  private burns: Burn[] = [];
  private botTookAt = new Map<number, number>();
  // How the hit being dealt was done, for "X [gun] Y".
  private how = { by: "", head: false };

  constructor(info: RoomInfo) {
    super(info, any(COD_ARENAS));
  }

  // Every map there is, in one vote.
  protected override ballot(): Level[] {
    return [...COD_ARENAS, ...ARENAS_BY_SIZE];
  }

  protected override get maxBots(): number {
    return MAX_GUN_BOTS;
  }

  // ---- Who's what ----

  private soldierOf(player: Player): SoldierId {
    const id = player.conn.id;
    let cls = this.soldiers.get(id);
    if (!cls) {
      cls = player.conn.isBot ? SOLDIER_IDS[[...this.bots.keys()].indexOf(id) % SOLDIER_IDS.length] ?? "assault" : "assault";
      this.soldiers.set(id, cls);
    }
    return cls;
  }

  protected override classOf(): ClassId {
    return "wizard"; // (what they are here is soldierOf)
  }
  protected override healthOf(player: Player): number {
    return SOLDIERS[this.soldierOf(player)].health;
  }
  protected override speedOf(player: Player): number {
    return SOLDIERS[this.soldierOf(player)].speed;
  }
  protected override lineupMore(player: Player): Partial<LineupEntry> {
    return { soldier: this.soldierOf(player) };
  }

  override setClass(): void {}

  private setSoldier(player: Player, cls: SoldierId): void {
    const id = player.conn.id;
    if (this.soldierOf(player) === cls) return;
    this.soldiers.set(id, cls);
    if (this.state === "playing" && this.alive.has(id)) {
      this.sendKit(player);
      if (!player.conn.isBot) player.conn.send({ t: "announce", text: `Your class will be ${SOLDIERS[cls].name} ${this.rules.respawn ? "when you come back" : "next round"}.` });
    } else {
      this.breakStealth(player); // (or their screen goes on saying they're hidden)
      this.resetFighter(player);
    }
    this.broadcastLineup();
  }

  protected override setBot(by: Player, msg: { id: number; cls?: ClassId; soldier?: SoldierId; team?: 0 | 1 }): void {
    const bot = this.players.get(msg.id);
    if (msg.soldier && !by.conn.isBot && bot?.conn.isBot) this.setSoldier(bot, msg.soldier);
    super.setBot(by, { id: msg.id, team: msg.team });
  }

  // A new life: everything your class carries.
  protected override resetFighter(player: Player, tell = true): void {
    super.resetFighter(player, tell);
    const id = player.conn.id;
    const cls = this.soldierOf(player);
    const now = Date.now();
    const { guns, nades } = SOLDIERS[cls];
    this.kits.set(id, { cls, guns: [fresh(guns[0]), fresh(guns[1])], slot: 0, nades, readyAt: 0, nextShot: 0, burst: 0, reloadAt: 0, nextNade: 0, nextStab: 0, specialAt: 0, safeUntil: now + G.SAFE_MS, hurtAt: 0, healed: 0 });
    this.sendKit(player);
    this.tellGun(player);
    if (player.conn.isBot) this.dress(player, cls);
  }

  private dress(player: Player, cls: SoldierId): void {
    const look = { ...player.conn.look, ...SOLDIER_LOOK[cls] };
    if (JSON.stringify(look) === JSON.stringify(player.conn.look)) return;
    player.conn.look = look;
    this.broadcast({ t: "look", id: player.conn.id, look });
  }

  private sendKit(player: Player): void {
    const k = this.kits.get(player.conn.id);
    if (!k || player.conn.isBot) return;
    const now = Date.now();
    const next = this.soldierOf(player);
    player.conn.send({ t: "kit", cls: k.cls, next: next === k.cls ? null : next, guns: k.guns.map((g) => ({ ...g })), slot: k.slot, nades: k.nades, reloadMs: k.reloadAt ? Math.max(1, k.reloadAt - now) : 0, specialMs: Math.max(0, k.specialAt - now) });
  }

  private tellGun(player: Player): void {
    const k = this.kits.get(player.conn.id);
    if (k) this.broadcast({ t: "gunEquip", id: player.conn.id, cls: k.cls, gun: k.guns[k.slot].id });
  }

  // ---- The round ----

  protected override roundMs(): number {
    return ROUND_MS;
  }

  protected override playStartText(): string {
    const how = this.teamsMode ? "Red against Blue" : "Everyone for themselves";
    if (!this.rules.respawn) return `${how}: last ${this.teamsMode ? "team" : "one"} standing wins!`;
    return `${how}: first to ${this.toWin} wins!${this.rules.lives ? ` You have ${this.rules.lives} ${this.rules.lives === 1 ? "life" : "lives"}.` : ""}`;
  }

  private get toWin(): number {
    return this.teamsMode ? TO_WIN.teams : TO_WIN.ffa;
  }

  protected override onCountdown(): void {
    super.onCountdown();
    this.clearMatch();
  }

  private clearMatch(): void {
    this.comeBackAt.clear();
    this.tally.clear();
    this.bombs = [];
    this.burns = [];
    this.items.clear();
    this.fillAt.clear();
    this.sendItems();
    this.sendScore();
  }

  protected override setArena(level: Level): void {
    super.setArena(level);
    this.clearMatch();
  }

  protected override onPlayStart(now: number): void {
    this.stormOn = this.rules.storm;
    this.clearMatch();
    super.onPlayStart(now);
    (this.level.pickupSpots ?? []).forEach((_, spot) => {
      if (Math.random() < FILLED) this.fill(spot);
      else this.fillAt.set(spot, now + ITEM_BACK_MS * SCALE);
    });
    this.sendItems();
    this.sendScore();
  }

  protected override spawnPickup(): void {} // no tomes and potions here

  protected override onRoundEnded(): void {
    super.onRoundEnded();
    this.comeBackAt.clear();
    this.bombs = [];
    this.burns = [];
  }

  private count(id: number): Tally {
    let t = this.tally.get(id);
    if (!t) this.tally.set(id, (t = { kills: 0, deaths: 0 }));
    return t;
  }

  private teamKills(): [number, number] {
    const sum: [number, number] = [0, 0];
    for (const [id, t] of this.tally) sum[this.teamOf(id) ?? 0] += t.kills;
    return sum;
  }

  private livesLeft(id: number): number {
    if (!this.rules.respawn) return this.alive.has(id) ? 1 : 0;
    if (!this.rules.lives) return -1;
    return Math.max(0, this.rules.lives - (this.tally.get(id)?.deaths ?? 0));
  }

  private sendScore(to?: Player): void {
    const score: Record<number, [number, number, number]> = {};
    for (const id of this.players.keys()) {
      const t = this.tally.get(id);
      score[id] = [t?.kills ?? 0, t?.deaths ?? 0, this.livesLeft(id)];
    }
    const msg = { t: "gunScore" as const, score, teams: this.teamKills(), toWin: this.toWin };
    if (to) to.conn.send(msg);
    else this.broadcast(msg);
  }

  // Everyone who's standing, or on their way back.
  private stillIn(): number[] {
    return [...new Set([...this.alive, ...this.comeBackAt.keys()])].filter((id) => this.players.has(id));
  }

  private get sidesLeft(): number {
    const ids = this.stillIn();
    return this.teamsMode && this.teams.size ? new Set(ids.map((id) => this.teamOf(id))).size : ids.length;
  }

  protected override isRoundOver(): boolean {
    if (this.sidesLeft <= 1) return true;
    const most = this.teamsMode ? Math.max(...this.teamKills()) : Math.max(0, ...[...this.tally.values()].map((t) => t.kills));
    return this.rules.respawn && most >= this.toWin;
  }

  // Best first: whoever's the only one left, then by how many they knocked out.
  private order(): number[] {
    const ids = [...this.inRound].filter((id) => this.players.has(id));
    const left = this.stillIn();
    const last = !this.teamsMode && left.length === 1 ? left[0] : null;
    const of = (id: number) => this.count(id);
    return ids.sort((a, b) => Number(b === last) - Number(a === last) || of(b).kills - of(a).kills || of(a).deaths - of(b).deaths);
  }

  private winner(): 0 | 1 | null {
    const left = new Set(this.stillIn().map((id) => this.teamOf(id)));
    if (left.size === 1) return [...left][0] ?? null;
    const [red, blue] = this.teamKills();
    return red === blue ? null : red > blue ? 0 : 1;
  }

  protected override results(): { title: string; lines: string[] } {
    const line = (id: number) => `${this.nameOf(id)} — ${this.count(id).kills} knocked out, ${this.count(id).deaths} ${this.count(id).deaths === 1 ? "death" : "deaths"}`;
    const order = this.order();
    if (this.teamsMode && this.teams.size) {
      const win = this.winner();
      const kills = this.teamKills();
      const lines = ([0, 1] as const).flatMap((team) => [`${TEAM[team]}: ${kills[team]}`, ...order.filter((id) => this.teamOf(id) === team).map((id) => `  ${line(id)}`)]);
      return { title: win === null ? "A draw!" : `${TEAM[win]} team wins!`, lines: [...lines, ...this.mostDamage()] };
    }
    const lines = order.map((id, i) => `${i + 1}. ${line(id)}`);
    const [first, second] = order;
    const same = second !== undefined && this.stillIn().length !== 1 && this.count(first).kills === this.count(second).kills && this.count(first).deaths === this.count(second).deaths;
    return { title: first === undefined || same ? "A draw!" : `${this.nameOf(first)} wins!`, lines: [...lines, ...this.mostDamage()] };
  }

  protected override xpAwards(): { id: number; amount: number; reason: string }[] {
    const awards: { id: number; amount: number; reason: string }[] = [];
    const teams = this.teamsMode && this.teams.size > 0;
    const win = teams ? this.winner() : null;
    const order = this.order();
    for (const id of this.inRound) {
      awards.push({ id, amount: XP.roundPlayed, reason: "Round played" });
      if (teams && win !== null && this.teamOf(id) === win) awards.push({ id, amount: XP.teamWin, reason: "Your team won" });
      const place = order.indexOf(id);
      if (!teams && place === 0) awards.push({ id, amount: XP.royaleWinner, reason: "First place" });
      else if (!teams && (place === 1 || place === 2)) awards.push({ id, amount: XP.royaleTopThree, reason: "Top 3" });
      const n = Math.min(this.count(id).kills, XP.maxTagsPaid);
      if (n) awards.push({ id, amount: n * XP.perElimination, reason: `${n} knocked out` });
    }
    return awards;
  }

  // ---- The rules ----

  private setRules(player: Player, change: Partial<GunRules>): void {
    if (player.conn.isBot) return;
    const before = this.rules;
    const rules = (this.rules = { ...before, ...change });
    const said: string[] = [];
    if (rules.storm !== before.storm) said.push(`turned the storm ${rules.storm ? "on" : "off"}`);
    if (rules.regen !== before.regen) said.push(`turned health regeneration ${rules.regen ? "on" : "off"}`);
    if (rules.respawn !== before.respawn) said.push(rules.respawn ? "turned respawning on" : "turned respawning off: last one standing wins");
    if (rules.lives !== before.lives) said.push(rules.lives ? `gave everyone ${rules.lives} ${rules.lives === 1 ? "life" : "lives"}` : "gave everyone unlimited lives");
    if (!said.length) return;
    this.broadcast({ t: "rules", rules });
    this.broadcast({ t: "announce", text: `${player.conn.name} ${said.join(" and ")}.` });
    if (this.state !== "playing") return;
    const now = Date.now();
    this.stormOn = rules.storm;
    if (rules.storm !== before.storm) {
      this.stage = 0;
      this.nextStormTick = now + 500;
      if (rules.storm) this.startStage([0, 0, this.level.arena?.stormRadius ?? STORM_START_RADIUS], now);
      else this.setZone(null);
    }
    // Whoever's out may be back in, by the new rules. (And whoever's on their
    // way back still gets this one life.)
    for (const id of this.players.keys()) if (!this.alive.has(id) && !this.comeBackAt.has(id)) this.bringBack(id, now);
    this.sendScore();
  }

  // ---- Out, and back in ----

  // Once the storm covers everything there's nowhere to come back to.
  private get swallowed(): boolean {
    return this.zone !== null && !STORM_STAGES[this.stage];
  }

  private bringBack(id: number, now: number): void {
    if (this.state !== "playing" || !this.rules.respawn || this.livesLeft(id) === 0 || this.swallowed) return;
    this.comeBackAt.set(id, now + G.RESPAWN_MS);
    const player = this.players.get(id);
    if (player && !player.conn.isBot) player.conn.send({ t: "respawnIn", ms: G.RESPAWN_MS });
  }

  protected override onEliminated(target: Player, attacker: Player | null): void {
    const now = Date.now();
    const id = target.conn.id;
    const by = attacker && attacker !== target ? attacker : null;
    this.count(id).deaths += 1;
    if (by) this.count(by.conn.id).kills += 1;
    this.broadcast({ t: "gunKill", by: by?.conn.id ?? null, id, how: this.how.by || "the storm", head: this.how.head });
    // What they held lies where they fell.
    const k = this.kits.get(id);
    if (k) {
      this.drop(k.guns[k.slot], target.p, now);
      k.reloadAt = 0;
    }
    this.bringBack(id, now);
    this.sendScore();
  }

  // (The kill feed says it, not an announcement.)
  protected override downText(): string {
    return "";
  }
  protected override announceLeft(first: string): void {
    if (first) this.broadcast({ t: "announce", text: first });
  }

  private comeBack(player: Player): boolean {
    const now = Date.now();
    const p = this.backAt(player, now);
    if (!p) return false;
    const id = player.conn.id;
    this.resetFighter(player);
    this.alive.add(id);
    this.inRound.add(id);
    this.broadcast({ t: "alive", ids: [...this.alive] });
    this.teleport(player, p);
    return true;
  }

  // Where to: inside the storm's circle, and well away from the enemy.
  private backAt(player: Player, now: number): Vec3 | null {
    const zone = this.safeCircles(now);
    const safe = ([x, , z]: Vec3) => !zone || [zone.now, zone.next].every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r - 1.5);
    let spots = (this.level.spawnPoints ?? [this.level.spawn]).filter(safe);
    if (!spots.length) {
      // (Late in a storm: anywhere open.)
      const grid = navGridFor(this.level);
      const [cx, cz, r] = zone!.next;
      for (let i = 0; i < 60; i++) {
        const [a, far] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * r * 0.9];
        const [x, z] = [cx + Math.cos(a) * far, cz + Math.sin(a) * far];
        const floor = grid.isWalkable(x, z) ? grid.floorAt(x, z) : NaN;
        if (!Number.isNaN(floor)) spots.push([x, floor + 0.95, z]);
      }
    }
    if (!spots.length) return null;
    const foes = [...this.alive].map((id) => this.players.get(id)).filter((p): p is Player => !!p && p !== player && !this.allies(player, p));
    if (!foes.length) return any(spots);
    // One of the three best: not always the same corner.
    const far = (p: Vec3) => Math.min(60, ...foes.map((f) => dist3(f.p, p) + (lineOfSight(eye(p), eye(f.p), this.allBoxes()) ? 0 : 15)));
    return any(spots.map((p) => ({ p, d: far(p) })).sort((a, b) => b.d - a.d).slice(0, 3)).p;
  }

  protected override onJoinedRound(player: Player): void {
    super.onJoinedRound(player);
    const { conn } = player;
    conn.send({ t: "rules", rules: this.rules });
    conn.send({ t: "gunItems", items: this.itemList() });
    for (const [id, k] of this.kits) conn.send({ t: "gunEquip", id, cls: k.cls, gun: k.guns[k.slot].id });
    for (const b of this.burns) conn.send({ t: "boom", id: 0, kind: "fire", p: b.p, ms: b.until - Date.now() });
    // Come in on a match that's going: you're in it.
    if (this.state === "playing") {
      if (this.teamsMode && this.teams.size && this.teamOf(conn.id) === undefined) {
        const size = [0, 0];
        for (const t of this.teams.values()) size[t] += 1;
        this.teams.set(conn.id, this.teamPick.get(conn.id) ?? (size[0] <= size[1] ? 0 : 1));
        this.broadcastTeams();
        this.broadcastLineup();
      }
      this.bringBack(conn.id, Date.now());
    }
    this.sendScore();
  }

  protected override onLeftRound(player: Player): void {
    const id = player.conn.id;
    super.onLeftRound(player);
    this.comeBackAt.delete(id);
    this.kits.delete(id);
    this.soldiers.delete(id);
    this.tally.delete(id);
    this.botTookAt.delete(id);
    this.sendScore();
  }

  // ---- What people do ----

  protected override onRoundMessage(player: Player, msg: ClientMsg): void {
    switch (msg.t) {
      case "fire": return this.fire(player, msg.o, msg.d, msg.seq, !!msg.aim);
      case "reload": return this.reload(player);
      case "nade": return this.throwNade(player, msg.o, msg.d);
      case "stab": return this.stab(player, msg.d);
      case "takeGun": return this.takeGun(player);
      case "soldier": return this.setSoldier(player, msg.cls);
      case "setRules": return this.setRules(player, msg.rules);
      // Spells, classes and powerups stay in the battle royale.
      case "cast":
      case "attack":
      case "class":
      case "usePowerup":
      case "abilities":
        return;
      default:
        super.onRoundMessage(player, msg);
    }
  }

  // Your other gun.
  override setHand(player: Player, hand: Hand): void {
    const slot = hand === "main" ? 0 : 1;
    const f = this.fighters.get(player.conn.id);
    const k = this.kits.get(player.conn.id);
    if (!f || !k || k.slot === slot) return;
    f.hand = hand;
    k.slot = slot;
    this.draw(player, k);
  }

  private draw(player: Player, k: Kit): void {
    k.readyAt = Date.now() + G.GUN_SWAP_MS - SHOT_SLACK_MS;
    k.reloadAt = 0;
    k.burst = 0;
    this.sendKit(player);
    this.tellGun(player);
  }

  private reload(player: Player): void {
    const k = this.kits.get(player.conn.id);
    if (!k || !this.canAct(player, this.fighters.get(player.conn.id)) || k.reloadAt) return;
    const gun = k.guns[k.slot];
    if (gun.mag >= GUNS[gun.id].mag || gun.reserve <= 0) return;
    k.reloadAt = Date.now() + GUNS[gun.id].reloadMs - RELOAD_SLACK_MS;
    k.burst = 0;
    this.sendKit(player);
  }

  private stepReload(player: Player, k: Kit, now: number): void {
    if (!k.reloadAt || now < k.reloadAt) return;
    k.reloadAt = 0;
    const gun = k.guns[k.slot];
    const n = Math.min(GUNS[gun.id].mag - gun.mag, gun.reserve);
    gun.mag += n;
    // Bots never run dry; between rounds nobody does.
    if (!player.conn.isBot && this.state === "playing") gun.reserve -= n;
    this.sendKit(player);
  }

  private fire(player: Player, clientO: Vec3, d: Vec3, seq: number, aiming: boolean): void {
    const now = Date.now();
    const id = player.conn.id;
    const k = this.kits.get(id);
    if (!k || !this.canAct(player, this.fighters.get(id))) return;
    this.stepReload(player, k, now);
    const gun = k.guns[k.slot];
    const def = GUNS[gun.id];
    if (k.reloadAt || now < k.readyAt || now < k.nextShot - SHOT_SLACK_MS) return;
    if (gun.mag <= 0) return this.reload(player);
    k.nextShot = Math.max(k.nextShot, now - SHOT_SLACK_MS) + def.ms;
    if (def.burst) {
      k.burst = (k.burst || def.burst) - 1;
      if (!k.burst) k.nextShot += G.BURST_PAUSE_MS;
    }
    gun.mag -= 1;
    k.safeUntil = 0;
    this.breakStealth(player);
    const o = this.castOrigin(player, clientO);
    const shot = { t: "shot" as const, id, gun: gun.id, o: cm(o), to: [] as Vec3[], hits: [] as number[], head: false, mag: gun.mag };
    if (def.shoots) {
      this.broadcast(shot);
      this.launch(player, def.shoots, clientO, d, seq, now);
      if (!gun.mag) this.reload(player);
      return;
    }

    const boxes = this.allBoxes();
    const ago = this.onScreen(player);
    const others = [...this.players.values()]
      .filter((p) => p !== player && this.canBeHit(p.conn.id) && !this.allies(player, p))
      .map((p) => ({ p, at: ago ? this.seenAt(p, ago) : p.p }));
    const bodies = this.bodies(this.onScreen(player, true));
    const hurt = new Map<number, { amount: number; head: boolean }>();
    for (const dir of G.shotDirs(gun.id, d, seq, aiming)) {
      const end: Vec3 = [o[0] + dir[0] * def.range, o[1] + dir[1] * def.range, o[2] + dir[2] * def.range];
      let t = segmentHitsLevel(o, end, boxes) ?? 1;
      let hit: number | null = null;
      let head = false;
      for (const { p, at } of others) {
        const mid = at[1] + HEAD_AT - (p.crouch ? CROUCH_DROP : 0);
        const skull = segmentHitsCapsule(o, end, [at[0], mid, at[2]], 0, HEAD_R, BULLET);
        const body = segmentHitsPlayer(o, end, at, BULLET, p.crouch);
        const s = skull ?? body;
        if (s !== null && s < t) [t, hit, head] = [s, p.conn.id, skull !== null];
      }
      for (const m of bodies) {
        const s = segmentHitsCapsule(o, end, m.p, Math.max(0, m.height - m.radius), m.radius, BULLET);
        if (s !== null && s < t) [t, hit, head] = [s, m.id, false];
      }
      shot.to.push(cm(lerp3(o, end, t)));
      if (hit === null) continue;
      const sum = hurt.get(hit) ?? { amount: 0, head: false };
      sum.amount += def.damage * G.falloff(gun.id, t * def.range) * (head ? (def.head ?? G.HEADSHOT) : 1);
      sum.head ||= head;
      hurt.set(hit, sum);
    }
    shot.hits = [...hurt.keys()];
    shot.head = [...hurt.values()].some((h) => h.head);
    this.broadcast(shot);
    for (const [who, { amount, head }] of hurt) {
      const target = this.players.get(who);
      if (target) this.hurt(target, amount, player, o, def.name, head);
      else this.hitMonster(who, Math.round(amount), player);
    }
    if (!gun.mag) this.reload(player);
  }

  // Every way of being hurt by someone goes through here.
  private hurt(target: Player, amount: number, by: Player | null, from: Vec3, how: string, head = false): void {
    const k = this.kits.get(target.conn.id);
    if (k && by !== target && Date.now() < k.safeUntil) return;
    if (by === target) amount *= G.OWN_BLAST;
    this.how = { by: how, head };
    this.damage(target, amount, by, from, "");
    this.how = { by: "", head: false };
  }

  protected override damage(target: Player, raw: number, attacker: Player | null, source?: Vec3, cause?: string): boolean {
    const id = target.conn.id;
    const before = this.fighters.get(id);
    const sum = before ? before.hp + before.shield : 0;
    // (Hits that don't come from a gun or a bomb: hurt() says nothing about those.)
    const ours = !!this.how.by;
    if (!ours) this.how = { by: attacker ? "Stomp" : cause?.includes("lava") ? "the lava" : cause?.includes("void") ? "the void" : cause?.includes("clouds") ? "a long fall" : source ? "a monster" : "the storm", head: false };
    const blocked = super.damage(target, raw, attacker, source, cause);
    if (!ours) this.how = { by: "", head: false };
    if (before && before.hp + before.shield < sum) {
      const k = this.kits.get(id);
      if (k) k.hurtAt = Date.now();
      if (source && attacker !== target && !target.conn.isBot) target.conn.send({ t: "hurtFrom", p: cm(source) });
    }
    return blocked;
  }

  private stab(player: Player, d: Vec3): void {
    const now = Date.now();
    const k = this.kits.get(player.conn.id);
    if (!k || !this.canAct(player, this.fighters.get(player.conn.id)) || now < k.nextStab) return;
    k.nextStab = now + KNIFE.ms - SHOT_SLACK_MS;
    k.safeUntil = 0;
    k.reloadAt = 0;
    this.sendKit(player);
    this.breakStealth(player);
    const flat = Math.hypot(d[0], d[2]) || 1;
    const [fx, fz] = [d[0] / flat, d[2] / flat];
    const ago = this.onScreen(player);
    let best: { p: Player | null; id: number; dist: number; behind: boolean } | null = null;
    const near = (at: Vec3, reach: number): number | null => {
      const [dx, dz] = [at[0] - player.p[0], at[2] - player.p[2]];
      const dist = Math.hypot(dx, dz);
      if (dist > reach || Math.abs(at[1] - player.p[1]) > 1.8) return null;
      if (dist > 0.5 && (dx * fx + dz * fz) / dist < Math.cos((KNIFE.arcDeg / 2) * (Math.PI / 180))) return null;
      return lineOfSight(eye(player.p), at, this.allBoxes()) ? dist : null;
    };
    for (const p of this.players.values()) {
      if (p === player || !this.canBeHit(p.conn.id) || this.allies(player, p)) continue;
      const dist = near(ago ? this.seenAt(p, ago) : p.p, KNIFE.reach + 0.4);
      // Behind them: they face the way you do. (Facing ry is toward -z turned by it.)
      const behind = -Math.sin(p.ry) * fx - Math.cos(p.ry) * fz > 0.5;
      if (dist !== null && (!best || dist < best.dist)) best = { p, id: p.conn.id, dist, behind };
    }
    for (const m of this.bodies()) {
      const dist = near(m.p, KNIFE.reach + m.radius);
      if (dist !== null && (!best || dist < best.dist)) best = { p: null, id: m.id, dist, behind: false };
    }
    this.broadcast({ t: "melee", id: player.conn.id, weapon: "daggers", hits: best ? [best.id] : [], blocked: [], backstabs: best?.p && best.behind ? [best.id] : [] });
    if (!best) return;
    if (best.p) this.hurt(best.p, best.behind ? KNIFE.behind : KNIFE.damage, player, player.p, "Knife");
    else this.hitMonster(best.id, KNIFE.damage, player);
  }

  // ---- Grenades, rockets, fire ----

  private throwNade(player: Player, o: Vec3, d: Vec3): void {
    const now = Date.now();
    const k = this.kits.get(player.conn.id);
    if (!k || !this.canAct(player, this.fighters.get(player.conn.id)) || k.nades <= 0 || now < k.nextNade) return;
    k.nextNade = now + G.NADE_GAP_MS - SHOT_SLACK_MS;
    if (this.state === "playing") k.nades -= 1;
    k.safeUntil = 0;
    k.reloadAt = 0;
    this.breakStealth(player);
    const l = Math.hypot(d[0], d[1] + G.NADE_LOFT, d[2]);
    this.launch(player, SOLDIERS[k.cls].nade, o, [d[0] / l, (d[1] + G.NADE_LOFT) / l, d[2] / l], 0, now);
    this.sendKit(player);
  }

  // A rocket or a grenade got somewhere.
  protected override endSpell(spell: Projectile, at: Vec3, hit: Player | null): void {
    this.projectiles.delete(spell.id);
    this.broadcast({ t: "spellEnd", id: spell.id, p: at, hit: hit?.conn.id ?? null });
    this.splash(spell, at);
  }

  protected override splash(spell: Projectile, at: Vec3): void {
    const now = Date.now();
    if (spell.spell === "rocket" || spell.spell === "shell") {
      // A little back the way it came: the wall it hit doesn't shield anyone.
      this.blast(spell.spell, [at[0] - spell.d[0] * 0.3, at[1] + 0.15, at[2] - spell.d[2] * 0.3], spell.caster);
      return;
    }
    if (!G.isNade(spell.spell)) return;
    // It drops to the ground there, and goes off in a moment.
    const back: Vec3 = [at[0] - spell.d[0] * 0.25, at[1] + 0.2, at[2] - spell.d[2] * 0.25];
    const floor = floorBelow(back[0], back[2], back[1] + 0.3, this.allBoxes());
    if (floor === null || floor < this.level.killY) return;
    const p: Vec3 = cm([back[0], floor + 0.1, back[2]]);
    if (spell.spell === "molotov") return this.light(p, FIRE.r, spell.caster, now);
    const ms = NADES[spell.spell].fuseMs;
    const id = nextBombId++;
    this.bombs.push({ id, at: now + ms, p, owner: spell.caster, kind: spell.spell });
    this.broadcast({ t: "bomb", id, kind: spell.spell, p, ms });
  }

  private boom(kind: BoomMsg["kind"], p: Vec3, id = 0, more: Partial<BoomMsg> = {}): void {
    this.broadcast({ t: "boom", id, kind, p: cm(p), ...more });
  }

  private blast(kind: BlastKind, p: Vec3, owner: number, id = 0): void {
    const { r, most, least, name } = BLASTS[kind];
    const by = this.players.get(owner) ?? null;
    const from: Vec3 = [p[0], p[1] + 0.4, p[2]];
    const boxes = this.allBoxes();
    const reach = (at: Vec3, wide = 0): number | null => {
      const d = Math.max(0, dist3(p, at) - wide);
      if (d > r || !(lineOfSight(from, at, boxes) || lineOfSight(from, eye(at), boxes))) return null;
      return most - (most - least) * (d / r);
    };
    const beasts = this.bodies().map((m) => ({ id: m.id, amount: reach(m.p, m.radius) }));
    const people = [...this.players.values()]
      .filter((t) => this.state === "playing" && this.alive.has(t.conn.id) && !(by && this.allies(by, t)))
      .map((target) => ({ target, amount: reach(target.p, 0.35) }));
    this.boom(kind, p, id, { by: owner, hits: [...beasts.filter((b) => b.amount).map((b) => b.id), ...people.filter((h) => h.amount).map((h) => h.target.conn.id)] });
    for (const { id, amount } of beasts) if (amount) this.hitMonster(id, Math.round(amount), by);
    for (const { target, amount } of people) if (amount) this.hurt(target, amount, by, p, name);
  }

  private light(p: Vec3, r: number, owner: number, now: number): void {
    this.burns.push({ p, r, owner, until: now + FIRE.ms, next: now });
    this.boom("fire", p, 0, { ms: FIRE.ms });
  }

  private stepBurns(now: number): void {
    if (!this.burns.length) return;
    this.burns = this.burns.filter((b) => now < b.until);
    // Standing where two fires meet burns no worse than one.
    const burned = new Set<number>();
    for (const b of this.burns) {
      if (now < b.next) continue;
      b.next = now + BURN_TICK_MS;
      const by = this.players.get(b.owner) ?? null;
      const amount = (FIRE.dps * BURN_TICK_MS) / 1000;
      const inside = (at: Vec3, tall: number) => Math.hypot(at[0] - b.p[0], at[2] - b.p[2]) < b.r && at[1] - tall - b.p[1] < 1 && at[1] - b.p[1] > -0.5;
      for (const m of this.bodies()) if (inside(m.p, m.height)) this.hitMonster(m.id, Math.round(amount), by);
      if (this.state !== "playing") continue;
      for (const target of [...this.players.values()]) {
        const id = target.conn.id;
        if (burned.has(id) || !this.alive.has(id) || !inside(target.p, 0.95)) continue;
        burned.add(id);
        this.hurt(target, amount, by, b.p, "Fire");
      }
    }
  }

  private stepBombs(now: number): void {
    if (!this.bombs.length) return;
    const due = this.bombs.filter((b) => now >= b.at);
    if (!due.length) return;
    this.bombs = this.bombs.filter((b) => now < b.at);
    for (const b of due) {
      if (b.kind === "strike" || b.kind === "frag") this.blast(b.kind, b.p, b.owner, b.id);
      else if (b.kind === "smokenade") {
        this.boom("smokenade", b.p, b.id);
        this.addField({ kind: "smoke", owner: b.owner, p: b.p, r: 5.5 }, 9_000, now);
      } else this.flash(b, now);
    }
  }

  // Bright white for whoever sees it: longest when near, and looking at it.
  private flash(b: Bomb, now: number): void {
    this.boom("flashbang", b.p, b.id);
    const by = this.players.get(b.owner) ?? null;
    const from: Vec3 = [b.p[0], b.p[1] + 0.6, b.p[2]];
    for (const p of this.players.values()) {
      const at = eye(p.p);
      const d = dist3(from, at);
      if (d > FLASH.r || (this.state === "playing" && !this.alive.has(p.conn.id)) || this.allies(by, p) || !lineOfSight(from, at, this.allBoxes())) continue;
      const facing = (-Math.sin(p.ry) * (from[0] - at[0]) - Math.cos(p.ry) * (from[2] - at[2])) / (d || 1);
      const ms = Math.round(FLASH.ms * (1 - (0.6 * d) / FLASH.r) * (facing > 0.1 ? 1 : 0.35));
      const bot = this.bots.get(p.conn.id);
      if (bot instanceof GunBot) bot.blindUntil = now + ms;
      else p.conn.send({ t: "flashed", ms });
    }
  }

  // ---- E: the class's special ----

  override ability(player: Player, slot: 0 | 1, d: Vec3): void {
    const now = Date.now();
    const id = player.conn.id;
    const f = this.fighters.get(id);
    const k = this.kits.get(id);
    if (slot !== 0 || !k || !this.canAct(player, f) || now < k.specialAt) return;
    const { special } = SOLDIERS[k.cls];
    const run = (ms: number) => {
      player.moveCheck.grant(8 * (G.HASTE - 1) * (ms / 1000) + 3);
      this.broadcast({ t: "effect", id, kind: "haste", ms });
    };
    switch (special) {
      case "adrenaline":
        this.heal(player, G.ADRENALINE.heal);
        run(G.ADRENALINE.ms);
        break;
      case "sprint":
        run(G.SPRINT_MS);
        break;
      case "ghillie":
        f.stealthUntil = now + G.GHILLIE_MS;
        this.broadcast({ t: "effect", id, kind: "stealth", ms: G.GHILLIE_MS });
        break;
      case "plating":
        f.shield = Math.max(f.shield, G.PLATING);
        this.broadcast({ t: "health", id, hp: f.hp, max: f.maxHp, shield: f.shield });
        this.broadcast({ t: "effect", id, kind: "fortify", ms: 600 });
        break;
      case "ironskin":
        f.rallyUntil = now + G.IRONSKIN_MS;
        this.broadcast({ t: "effect", id, kind: "fortify", ms: G.IRONSKIN_MS });
        break;
      case "fieldmedic":
        for (const p of this.players.values()) if (p === player || (this.allies(player, p) && dist3(p.p, player.p) < G.MEDIC.radius)) this.heal(p, G.MEDIC.heal);
        break;
      case "airstrike": {
        const o = eye(player.p);
        const t = segmentHitsLevel(o, [o[0] + d[0] * STRIKE.range, o[1] + d[1] * STRIKE.range, o[2] + d[2] * STRIKE.range], this.allBoxes());
        if (t === null) return void player.conn.send({ t: "abilityFailed", slot: 0, reason: "Look at the ground where the bombs should fall." });
        const [x, z] = [o[0] + d[0] * STRIKE.range * t, o[2] + d[2] * STRIKE.range * t];
        const l = Math.hypot(d[0], d[2]) || 1;
        for (let i = 0; i < STRIKE.bombs; i++) {
          const far = (i - (STRIKE.bombs - 1) / 2) * STRIKE.apart;
          const [bx, bz] = [x + (d[0] / l) * far + (Math.random() - 0.5) * 2, z + (d[2] / l) * far + (Math.random() - 0.5) * 2];
          // On the first thing under the sky: a roof keeps you safe.
          const top = floorBelow(bx, bz, 200, this.allBoxes());
          if (top === null || top < this.level.killY) continue;
          const ms = STRIKE.first + i * STRIKE.gap;
          const bomb: Bomb = { id: nextBombId++, at: now + ms, p: cm([bx, top + 0.1, bz]), owner: id, kind: "strike" };
          this.bombs.push(bomb);
          this.broadcast({ t: "bomb", id: bomb.id, kind: "strike", p: bomb.p, ms });
        }
        break;
      }
      case "firewall": {
        const l = Math.hypot(d[0], d[2]) || 1;
        const [fx, fz] = [d[0] / l, d[2] / l];
        for (let i = -2; i <= 2; i++) {
          const at: Vec3 = [player.p[0] + fx * 6 - fz * i * 2.6, player.p[1] + 0.4, player.p[2] + fz * 6 + fx * i * 2.6];
          if (!lineOfSight(eye(player.p), at, this.allBoxes())) continue;
          const floor = floorBelow(at[0], at[2], at[1], this.allBoxes());
          if (floor !== null && floor > this.level.killY) this.light(cm([at[0], floor + 0.1, at[2]]), 2, id, now);
        }
        break;
      }
    }
    k.specialAt = now + SPECIALS[special].cooldownMs * SCALE;
    this.sendKit(player);
  }

  // ---- Guns and supplies on the ground ----

  private itemList(): GunItem[] {
    return [...this.items.values()].map(({ id, what, p }) => ({ id, what, p }));
  }
  private sendItems(): void {
    this.broadcast({ t: "gunItems", items: this.itemList() });
  }

  private fill(spot: number): void {
    const p = this.level.pickupSpots?.[spot];
    if (!p) return;
    const id = nextItemId++;
    // Every other one a gun.
    if (spot % 2) this.items.set(id, { id, what: weighted(SUPPLIES), p, spot });
    else {
      const gun = weighted(GUNS);
      this.items.set(id, { id, what: gun, p, spot, mag: GUNS[gun].mag, reserve: Math.ceil(GUNS[gun].reserve / 2) });
    }
  }

  private drop(gun: Held, at: Vec3, now: number): void {
    if (gun.mag + gun.reserve <= 0) return;
    const floor = floorBelow(at[0], at[2], at[1], this.allBoxes());
    if (floor === null || floor < this.level.killY) return;
    const id = nextItemId++;
    this.items.set(id, { id, what: gun.id, p: cm([at[0], floor + 0.9, at[2]]), mag: gun.mag, reserve: gun.reserve, until: now + DROP_MS });
    this.sendItems();
  }

  private take(item: Item): void {
    this.items.delete(item.id);
    if (item.spot !== undefined) this.fillAt.set(item.spot, Date.now() + ITEM_BACK_MS * SCALE);
    this.sendItems();
  }

  // The gun at your feet for the one in your hand.
  private takeGun(player: Player, item?: Item): void {
    const id = player.conn.id;
    const k = this.kits.get(id);
    if (!k || this.state !== "playing" || !this.alive.has(id)) return;
    if (!item) {
      const off = (i: Item) => Math.hypot(i.p[0] - player.p[0], i.p[2] - player.p[2]);
      item = [...this.items.values()].filter((i) => isGun(i.what) && off(i) < G.TAKE_REACH + 0.4 && Math.abs(i.p[1] - player.p[1]) < 1.8).sort((a, b) => off(a) - off(b))[0];
    }
    if (!item || !isGun(item.what)) return;
    this.take(item);
    // (Never two of the same: then it takes that one's place.)
    const same = k.guns.findIndex((g) => g.id === item.what);
    if (same >= 0) k.slot = same as 0 | 1;
    const old = k.guns[k.slot];
    k.guns[k.slot] = { id: item.what, mag: item.mag ?? GUNS[item.what].mag, reserve: item.reserve ?? 0 };
    const f = this.fighters.get(id);
    if (f) f.hand = k.slot ? "backup" : "main";
    this.drop(old, player.p, Date.now());
    this.draw(player, k);
  }

  protected override onPlayerMoved(player: Player, from: Vec3, to: Vec3, now: number): void {
    super.onPlayerMoved(player, from, to, now);
    const id = player.conn.id;
    const k = this.kits.get(id);
    const f = this.fighters.get(id);
    if (!k || !f || this.state !== "playing" || !this.alive.has(id)) return;
    for (const item of this.items.values()) {
      if (Math.hypot(item.p[0] - to[0], item.p[2] - to[2]) > 1.2 || Math.abs(item.p[1] - to[1]) > 1.6) continue;
      const got = this.walkOver(player, k, f, item, now);
      if (!got) continue;
      if (item.id && this.items.has(item.id)) this.take(item);
      if (!player.conn.isBot) player.conn.send({ t: "announce", text: got });
      this.sendKit(player);
      return;
    }
  }

  // What happens to someone who walks over this (null: nothing, it stays).
  private walkOver(player: Player, k: Kit, f: { hp: number; maxHp: number; shield: number }, item: Item, now: number): string | null {
    if (isGun(item.what)) {
      // The gun you have: its bullets.
      const mine = k.guns.find((g) => g.id === item.what);
      if (mine) {
        const n = Math.min((item.mag ?? 0) + (item.reserve ?? 0), GUNS[mine.id].reserve - mine.reserve);
        if (n <= 0) return null;
        mine.reserve += n;
        return `+${n} rounds for your ${GUNS[mine.id].name}.`;
      }
      if (player.conn.isBot && now - (this.botTookAt.get(player.conn.id) ?? 0) > BOT_TAKES_MS && k.slot === 0 && !k.reloadAt) {
        this.botTookAt.set(player.conn.id, now);
        this.takeGun(player, item);
      }
      return null;
    }
    const id = player.conn.id;
    switch (item.what as SupplyId) {
      case "medkit":
        if (f.hp >= f.maxHp) return null;
        this.heal(player, 75);
        return "Medkit: +75 health.";
      case "plates":
        if (f.shield >= 100) return null;
        f.shield = Math.min(100, f.shield + 50);
        this.broadcast({ t: "health", id, hp: f.hp, max: f.maxHp, shield: f.shield });
        return "+50 armor.";
      case "nades": {
        const { nades, nade } = SOLDIERS[k.cls];
        if (k.nades >= nades + 2) return null;
        k.nades = Math.min(nades + 2, k.nades + 2);
        return `More grenades: ${NADES[nade].name}.`;
      }
      case "ammo": {
        if (k.guns.every((g) => g.reserve >= GUNS[g.id].reserve)) return null;
        for (const g of k.guns) g.reserve = Math.max(g.reserve, GUNS[g.id].reserve);
        return "Ammo for both guns.";
      }
    }
  }

  // ---- Every tick ----

  protected override onRoundTick(now: number): void {
    const dt = 1 / 20;
    super.onRoundTick(now);
    this.stepBombs(now);
    this.stepBurns(now);
    for (const [id, k] of this.kits) {
      const player = this.players.get(id);
      if (!player) continue;
      this.stepReload(player, k, now);
      if (this.state !== "playing" || !this.rules.regen || !this.alive.has(id) || now - k.hurtAt < REGEN.afterMs) continue;
      const f = this.fighters.get(id)!;
      if (f.hp >= f.maxHp) continue;
      // (Told a few times a second, not every tick.)
      k.healed += REGEN.perSecond * dt;
      if (k.healed < 5) continue;
      this.heal(player, k.healed, false);
      k.healed = 0;
    }
    if (this.state !== "playing") return;
    for (const [id, at] of this.comeBackAt) {
      if (now < at) continue;
      const player = this.players.get(id);
      if (!player || this.swallowed) this.comeBackAt.delete(id);
      else if (this.comeBack(player)) {
        this.comeBackAt.delete(id);
        this.sendScore();
      }
    }
    let changed = false;
    for (const [id, item] of this.items) {
      if (!item.until || now < item.until) continue;
      this.items.delete(id);
      changed = true;
    }
    for (const [spot, at] of this.fillAt) {
      if (now < at) continue;
      this.fillAt.delete(spot);
      this.fill(spot);
      changed = true;
    }
    if (changed) this.sendItems();
  }

  // ---- Bots ----

  protected override createBot(peer: BotPeer): RoyaleBot {
    return new GunBot(peer, navGridFor(this.level), () => this.allBoxes(), this.bots.size);
  }

  protected override runBot(bot: RoyaleBot, me: Player, now: number, dt: number): void {
    const k = this.kits.get(me.conn.id);
    if (bot instanceof GunBot && k) {
      bot.soldier = k.cls;
      bot.guns = [k.guns[0].id, k.guns[1].id];
      bot.gun = k.guns[k.slot].id;
      if (k.reloadAt) bot.hold(k.reloadAt + 80);
      if (now < k.readyAt) bot.hold(k.readyAt + 120);
      // (A quiet moment: top it up.)
      const gun = k.guns[k.slot];
      if (!k.reloadAt && gun.mag < GUNS[gun.id].mag * 0.4 && now - k.nextShot > 2_500) this.reload(me);
    }
    super.runBot(bot, me, now, dt);
    if (bot instanceof GunBot && bot.throwing) {
      const d = bot.throwing;
      bot.throwing = null;
      // (throwNade lofts it for people; a bot has worked its arc out.)
      this.throwNade(me, eye(me.p), [d[0], d[1] - G.NADE_LOFT, d[2]]);
    }
  }

  override attack(player: Player, o: Vec3, d: Vec3): void {
    if (player.conn.isBot) this.fire(player, o, d, Math.floor(Math.random() * 1e9), true);
  }

  protected override botPickups(): PickupInfo[] {
    return [...this.items.values()].flatMap(({ id, what, p }) => (what === "medkit" ? [{ id, kind: "potion", p } as PickupInfo] : what === "plates" ? [{ id, kind: "ward", p } as PickupInfo] : []));
  }

}
