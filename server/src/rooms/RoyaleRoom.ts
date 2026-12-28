// Wizard battle royale: everyone starts with 100 health in the ruins, casts
// spells at each other, grabs pickups, and stays inside the shrinking safe
// circle (outside it, the arcane storm hurts). Last wizard standing wins.
//
// The server decides everything that matters here. Clients send "cast" (where
// from, which direction); the server checks the cooldown and charges, then
// flies the spell itself, 20 steps a second, and decides what it hits.
//
// Game-dev note on projectiles: a spell is a moving point, not an instant
// ray, so each tick we test the short line segment it travelled that tick
// against the level's boxes and against each player's capsule, and take
// whichever it touches first. Players see the same flight drawn on their
// screens, so a fast-moving wizard can dodge. There is no lag compensation
// for spells (unlike tags): they fly against where players are *now* on the
// server, which is what dodging needs.

import { flightRoom } from "../../../shared/src/flight.ts";
import type { EmoteId } from "../../../shared/src/emotes.ts";
import {
  ABILITIES,
  type AbilityId,
  BLINK_RANGE,
  CHAIN,
  DECOY_ID_BASE,
  DECOYS,
  DRY_ABILITIES,
  type FieldInfo,
  type FieldKind,
  GIANT,
  GLIDE,
  HELLPIT,
  inField,
  fieldCenter,
  INVERT_RANGE,
  NULLZONE_RADIUS,
  SHOCKWAVE,
  SMOKE_RADIUS,
  TORNADO,
  AEGIS,
  BARKSKIN,
  ENTANGLE,
  FLURRY,
  INNER_PEACE_HEAL,
  PALM,
  SUMMON_LIMIT,
  WINDSTEP_SPEED,
  ASCEND,
  ASSASSINATE,
  BLACKHOLE,
  CYCLONE,
  DRAGON,
  FROSTNOVA,
  GUARDIAN,
  HOLYNOVA,
  HUNDREDFISTS,
  KNIVES,
  METEOR,
  PHANTOM,
  THORNSTORM,
  WARCRY,
  WHIRLWIND,
  WILDHUNT,
  WRATH,
  HEAL,
  JUDGMENT,
  SANCTUARY,
  SMITE,
  CHARGE_DAMAGE,
  CHARGE_KNOCK,
  CHARGE_SLOW_MS,
  FORTIFY_HEAL,
  CHARGE_SPEED,
  CHARGE_TIME,
  CLASS_ABILITIES,
  CONJURE_RANGE,
  FORTIFY_FACTOR,
  PILLAR_HEIGHT,
  PILLAR_SIZE,
  WALL_SIZE,
} from "../../../shared/src/abilities.ts";
import { CLASSES, type ClassId, type Hand, inFront, SWAP_MS, WEAPONS, type WeaponId, weaponOf } from "../../../shared/src/classes.ts";
import {
  CAST_ORIGIN_SLACK,
  castDirections,
  drownsAt,
  isFire,
  projectileAt,
  MAX_FIREBALL_CHARGES,
  MAX_HEALTH,
  MAX_SHIELD,
  PICKUP_REACH,
  PICKUP_RESPAWN_MS,
  PICKUP_START_FRACTION,
  PICKUPS,
  POTION_HEAL,
  type PickupKind,
  type SpellId,
  type SpellSlot,
  SPELLS,
  STORM_FINAL_DPS,
  STORM_STAGES,
  STORM_START_RADIUS,
  stormCircle,
  TOME_CHARGES,
  isPowerup,
  POWERUPS,
  type PowerupKind,
  WARD_SHIELD,
} from "../../../shared/src/combat.ts";
import { CREATURE_DELAY_MS, EYE_HEIGHT, GRAVITY, PLAYER_RADIUS, VIEW_DELAY_MS } from "../../../shared/src/constants.ts";
import { abilitiesFor, abilityAllowed, CLASS_LOOK } from "../../../shared/src/unlocks.ts";
import { boxTouchesPlayer, floorBelow, groundTarget, lerp3, lineOfSight, segmentHitsCapsule, segmentHitsLevel, segmentHitsPlayer } from "../../../shared/src/levels/geometry.ts";
import { aMonster, isMonsterId, MAX_MONSTERS, type MonsterKind, MONSTERS } from "../../../shared/src/monsters.ts";
import { Monsters } from "../monsters/Monsters.ts";
import type { CastMsg, ClientMsg, DecoyState, LineupEntry, MapSet, PickupInfo, RoyaleMode, Vec3, ZoneState } from "../../../shared/src/protocol.ts";
import { saveLoadout } from "../accounts.ts";
import type { NavGrid } from "../bots/NavGrid.ts";
import { clearFor } from "../bots/flying.ts";
import { RoyaleBot } from "../bots/RoyaleBot.ts";
import { type Body as Moving, newBody, stride, turnTo, type Vec2, yawOf } from "../bots/stride.ts";
import type { BotPeer } from "../Connection.ts";
import { Trail } from "../Trail.ts";
import { XP } from "../xp.ts";
import type { Player } from "./Room.ts";
import { ARENAS_BY_SIZE } from "../../../shared/src/levels/arenas.ts";
import { COD_ARENAS } from "../../../shared/src/levels/codMaps.ts";
import { LEVELS } from "../../../shared/src/levels/index.ts";
import { AFLOAT, type Box, depthAt, inPit, type Level, type Pit, submerged } from "../../../shared/src/levels/types.ts";
import { navGridFor, navGridIfBuilt, RoundRoom, SCALE } from "./RoundRoom.ts";

const STORM_TICK_MS = 500; // storm damage is dealt twice a second (half the dps each time)
const CLOUD_FALL = 40; // falling into the clouds, on a map without ground
const LAVA_BURN = 20; // lava: this much each time it catches you (it throws you out)
const LAVA_EVERY_MS = 400;
const STORM_CENTER_LIMIT = 16; // the safe circle's center stays this close to the middle (medium arena)
const RESULTS_MS = 12_000 * SCALE; // long enough to vote for the next arena

// The client's crosshair ray reaches 120 m; a point that far out is the sky.
const SKY_AIM = 110;

// Falling never hurts. Landing on someone (a "stomp": coming down faster
// than STOMP_SPEED onto their head) hurts them, and you bounce off.
const STOMP_SPEED = 6; // m/s
const STOMP_DAMAGE = 25;
const STOMP_PER_METER = 3;
const COOLDOWN_SLACK = 0.85; // accept casts a bit early: messages arrive unevenly
const MELEE_HISTORY_MS = 300; // lag compensation for swings, like tag's
// Shots are tested against where the target was on the shooter's screen:
// others are drawn VIEW_DELAY_MS in the past, monsters CREATURE_DELAY_MS, plus
// the round trip. Never more than MAX_REWIND_MS back.
const MAX_REWIND_MS = 400;
const HISTORY_KEEP_MS = MAX_REWIND_MS + 100;
const MELEE_HEIGHT = 1.8; // how far above or below you a swing reaches
const BACKSTAB_ARC = 120; // degrees: hitting someone from within this arc behind them
const ROUND_MS = (STORM_STAGES.reduce((ms, s) => ms + s.holdMs + s.shrinkMs, 0) + 30_000) * SCALE;

export type Fighter = {
  cls: ClassId;
  hand: Hand;
  handReadyAt: number; // swapping takes SWAP_MS
  maxHp: number;
  hp: number;
  shield: number;
  fireball: number; // charges
  nextCast: Record<SpellSlot, number>; // server time
  eliminations: number;
  slowedUntil: number; // Frost Shard (bots read this; players slow themselves)
  abilityReady: [number, number]; // E and R: server time each is ready
  stealthUntil: number; // Vanish
  rockUntil: number; // Rock Disguise (Wizard)
  held: PowerupKind | null; // the powerup in your pocket (F uses it)
  furyUntil: number; // Fury Rune: hitting harder
  fortifyUntil: number; // Fortify
  chargeUntil: number; // Charge: moving fast, the first enemy touched is hit
  chargeHits: Set<number>; // who this charge already plowed through
  giantUntil: number; // Giant Form
  judgedUntil: number; // Judgment: takes more damage until then
  barkUntil: number; // Barkskin (Druid)
  evadeUntil: number; // Evasion (Monk): untouchable
  dragonUntil: number; // Dragon Form (Druid, level 25): flying, breathing fire
  ascendUntil: number; // Transcendence (Monk, level 25)
  rallyUntil: number; // War Cry (Knight): takes less damage
  frozenUntil: number; // Frost Nova: can't move
  invertedUntil: number; // Inversion, on a bot (a person's own screen flips instead)
  chargeDamage: number; // what this rush does to whoever it hits (Charge, Flurry Dash)
  chargeKnocks: boolean; // ...and whether it shoves them aside (Charge only)
};

// A lasting area on the ground (level 11+ abilities). hit: who a tornado already threw.
// carried: who a tornado is holding (players, bots, monsters), until when.
type Field = FieldInfo & { until: number; nextTick: number; hit: Set<number>; carried: Map<number, number> };
const TORNADO_HOLD_MS = 1600;
type Decoy = DecoyState & { body: Moving; path: Vec2[]; trail: Trail; until: number };
const FIELD_TICK_MS = 250;
const DECOY_BROADCAST_MS = 100;
let nextFieldId = 1;
let nextDecoyId = DECOY_ID_BASE;

// Flown by time since launch, so arrows can arc (see projectileAt).
// caster: a player, or a monster (a Fire Imp's bolt; `power` scales its damage).
export type Projectile = { id: number; caster: number; spell: SpellId; o: Vec3; d: Vec3; t: number; p: Vec3; power?: number; owner?: number; rewind?: number; rewindBodies?: number; drowns?: number | null }; // drowns: seconds until water stops it
type Pickup = PickupInfo & { spot: number };

let nextSpellId = 1;
let nextConjureId = 1;
let nextPickupId = 1;

const eye = (p: Vec3): Vec3 => [p[0], p[1] + EYE_HEIGHT, p[2]];
const dist3 = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Testing only: always play this arena (a level id); no votes.
const FIXED_ARENA = process.env.ROYALE_ARENA;
// Testing only: ROYALE_TEAMS=1 makes every round a team round.
const FORCE_TEAMS = process.env.ROYALE_TEAMS === "1";
const TEAM_NAMES = ["Red", "Blue"];
// Testing only: ROYALE_PICKUPS=all fills every pickup spot at the start.
const START_FRACTION = process.env.ROYALE_PICKUPS === "all" ? 1 : PICKUP_START_FRACTION;
// Testing only: ROYALE_PICKUP_KINDS=haste,fury spawns only those kinds.
const PICKUP_KINDS = (process.env.ROYALE_PICKUP_KINDS?.split(",").filter((k) => k in PICKUPS) ?? []) as PickupKind[];
// Testing only: ROYALE_STORM=off for exact damage checks.
const NO_STORM = process.env.ROYALE_STORM === "off";

// Something besides players that attacks can hit (monsters, a boss).
export type Body = { id: number; p: Vec3; radius: number; height: number };

const BOT_CHEERS: EmoteId[] = ["cheer", "dance", "bow", "laugh"];

export class RoyaleRoom extends RoundRoom<RoyaleBot> {
  protected fighters = new Map<number, Fighter>();
  protected alive = new Set<number>();
  protected inRound = new Set<number>(); // started this round (for XP)
  private outOrder: number[] = []; // eliminated, first out first
  protected projectiles = new Map<number, Projectile>();
  private pickups = new Map<number, Pickup>();
  private respawnAt = new Map<number, number>(); // pickup spot -> when it refills
  protected zone: ZoneState | null = null;
  protected stage = 0;
  protected nextStormTick = 0;
  private lastStep = Date.now();
  // Each player's chosen class (used from their next round), and recent
  // positions for melee lag compensation.
  private chosen = new Map<number, ClassId>();
  private history = new Map<number, { time: number; p: Vec3 }[]>();
  // Falling, per player: the highest point of this drop, the fastest it got.
  // stomped: already landed on someone this fall (once is enough, and it
  // cancels your own fall damage).
  private falls = new Map<number, { peak: number; speed: number; lastMove: number; lastY: number; stomped: boolean }>();
  // Arena vote: the options on offer and each person's vote.
  // Walls and pillars wizards have conjured, by id.
  private conjured = new Map<number, { box: Box; until: number }>();
  private boxCache: Box[] | null = null;
  private voteOptions: string[] = [];
  protected mapSet: MapSet = "original"; // which arenas the vote offers
  private votes = new Map<number, string>();
  // Monsters (Phase 16), and players just thrown by a jump pad (no fall damage).
  protected monsters: Monsters;
  private padGrace = new Map<number, number>();
  // Monster kills paid XP recently, per account (server times), for the cap.
  private monsterPay = new Map<number, number[]>();
  // Bots being thrown (they don't run physics; the server moves them).
  private botPush = new Map<number, { v: Vec3; until: number }>();
  // What a subclass (BossRoom) turns off: the storm, and the arena vote
  // between rounds. (Who's on whose side: allies().)
  // Level 11+ abilities: areas on the ground, and Rogue copies.
  private fields = new Map<number, Field>();
  private decoys = new Map<number, Decoy>();
  private lastDecoyBroadcast = 0;
  private nextBarkTick = 0;
  protected stormOn = true;
  // Teams or free-for-all: voted between rounds (ROYALE_TEAMS=1 pins teams, tests only).
  protected teamsMode = FORCE_TEAMS;
  protected teams = new Map<number, 0 | 1>();
  private damageDealt = new Map<number, number>(); // to other players this round, by player id
  private nextTeams = FORCE_TEAMS; // the mode for the next round (the toggle)
  protected teamPick = new Map<number, 0 | 1>(); // the team each person (or bot) wants
  protected voting = true;

  // fixedArena: the ROYALE_ARENA test setting (BossRoom passes null: its level is its own).
  constructor(info: ConstructorParameters<typeof RoundRoom>[0], level: Level, fixedArena: string | null = FIXED_ARENA ?? null) {
    super(info, (fixedArena && LEVELS[fixedArena]) || level);
    this.monsters = new Monsters({
      grid: () => navGridFor(this.level),
      // During a round they hunt whoever is still in it; between rounds,
      // anyone (practice: nobody gets hurt then anyway).
      // Rogue copies too: monsters fall for them like everyone else.
      prey: () => [
        ...[...this.players.values()]
          .filter((p) => !p.conn.isAdmin && this.canBeHit(p.conn.id) && !this.unseen(p.conn.id))
          .map((p) => ({ id: p.conn.id, p: p.p })),
        ...[...this.decoys.values()].map((d) => ({ id: d.id, p: d.p })),
      ],
      foes: () => this.beastFoes(),
      everyone: () => [...this.players.values()].map((p) => p.p),
      hurt: (id, amount, from, kind, owner) => {
        if (this.decoys.has(id)) return this.breakDecoy(id);
        const target = this.players.get(id);
        const druid = owner !== undefined ? (this.players.get(owner) ?? null) : null;
        if (target) this.damage(target, amount, druid, from, `was mauled by ${aMonster(kind)}`);
      },
      // A Druid's beasts leave the Druid's side alone.
      friendly: (owner, playerId) => {
        const a = this.players.get(owner);
        const b = this.players.get(playerId);
        return !!a && !!b && this.allies(a, b);
      },
      hurtMonster: (id, amount, owner) => this.hitMonster(id, amount, owner !== undefined ? (this.players.get(owner) ?? null) : null),
      canSee: (a, b) => lineOfSight(a, b, this.allBoxes()),
      shoot: (monsterId, from, to, power) => {
        const def = MONSTERS[this.monsters.kindOf(monsterId) ?? "imp"];
        if (!def.ranged) return;
        const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
        const l = Math.hypot(...d) || 1;
        const p: Projectile = { id: nextSpellId++, caster: monsterId, spell: def.ranged.spell, o: from, d: [d[0] / l, d[1] / l, d[2] / l], t: 0, p: from, power, owner: this.monsters.ownerOf(monsterId) };
        p.drowns = drownsAt(p.spell, p.o, p.d, this.level.mere);
        this.projectiles.set(p.id, p);
        this.broadcast({ t: "spell", id: p.id, caster: monsterId, seq: 0, k: 0, spell: p.spell, o: from, d: p.d, time: Date.now() });
      },
    });
  }

  // ---- Round cycle (RoundRoom hooks) ----

  protected roundMs(): number {
    return ROUND_MS;
  }

  protected override onCountdown(): void {
    this.falls.clear(); // everyone was just moved to a spawn point
    this.monsters.reset(); // they come back somewhere else
    this.clearConjured();
    this.clearFields();
    this.projectiles.clear();
    this.teams.clear();
    this.broadcastTeams();
    this.broadcastLineup();
    this.alive.clear();
    this.broadcast({ t: "alive", ids: [] });
    this.setZone(null);
    this.pickups.clear();
    this.broadcastPickups();
    for (const player of this.players.values()) this.resetFighter(player);
  }

  protected onPlayStart(now: number): void {
    if (this.teamsMode) this.makeTeams();
    this.outOrder = [];
    this.damageDealt.clear();
    this.inRound = new Set(this.players.keys());
    this.alive = new Set(this.players.keys());
    for (const player of this.players.values()) this.resetFighter(player);
    this.broadcast({ t: "alive", ids: [...this.alive] });

    this.respawnAt.clear();
    // Only some spots start filled; the rest fill in over the round.
    (this.level.pickupSpots ?? []).forEach((_, spot) => {
      if (Math.random() < START_FRACTION) this.spawnPickup(spot);
      else this.respawnAt.set(spot, now + PICKUP_RESPAWN_MS * SCALE * (0.5 + Math.random() * 0.5));
    });
    this.broadcastPickups();

    this.stage = 0;
    this.nextStormTick = now + STORM_TICK_MS;
    if (!NO_STORM && this.stormOn) this.startStage([0, 0, this.level.arena?.stormRadius ?? STORM_START_RADIUS], now);
    this.broadcast({ t: "announce", text: this.playStartText() });
  }

  protected playStartText(): string {
    if (this.teamsMode) return "Team round! Red against Blue: last team standing wins.";
    return "The storm is gathering. Last wizard standing wins!";
  }

  // Monsters, and whatever else a subclass adds (a boss), for hit tests.
  // ago: where they were that many ms back (see onScreen).
  protected bodies(ago = 0): Body[] {
    const when = Date.now() - ago;
    return [...this.monsters.bodies(ago), ...[...this.decoys.values()].map((d) => ({ id: d.id, p: (ago && d.trail.at(when)) || d.p, radius: 0.45, height: 0.9 }))];
  }

  // What a Druid's beasts hunt besides players and monsters (BossRoom: the boss).
  protected beastFoes(): Body[] {
    return [];
  }

  // How far in the past this player sees others, or (creatures) monsters,
  // bosses and copies.
  protected onScreen(player: Player, creatures = false): number {
    return player.conn.isBot ? 0 : Math.min(MAX_REWIND_MS, (creatures ? CREATURE_DELAY_MS : VIEW_DELAY_MS) + player.conn.rtt);
  }

  // A hit on a body that isn't a monster (a boss): return true if handled.
  protected hitOther(_id: number, _amount: number, _by: Player | null): boolean {
    return false;
  }

  protected isRoundOver(): boolean {
    if (this.teamsMode && this.teams.size) return this.teamsAlive().size <= 1;
    return this.alive.size <= 1;
  }

  protected override resultsMs(): number {
    return RESULTS_MS;
  }

  protected override onRoundEnded(): void {
    // The round's teams are over (results and XP are already worked out):
    // from now the lineup shows everyone's pick for the next round.
    if (this.teams.size) {
      this.teams.clear();
      this.broadcastTeams();
      this.broadcastLineup();
    }
    this.setZone(null);
    this.projectiles.clear();
    this.openVote();
    // Bots still standing are pleased with themselves.
    for (const id of this.alive) {
      const p = this.players.get(id);
      if (p?.conn.isBot && this.canEmote(p)) this.emote(p, BOT_CHEERS[Math.floor(Math.random() * BOT_CHEERS.length)]);
    }
    // Class changes picked during the round take effect now, at the results
    // screen, rather than waiting for the next countdown.
    for (const player of this.players.values()) {
      const f = this.fighters.get(player.conn.id);
      if (f && f.cls !== this.classOf(player)) this.resetFighter(player);
    }
  }

  protected results(): { title: string; lines: string[] } {
    if (this.teamsMode && this.teams.size) return this.teamResults();
    // Placing: survivors first (most health first, if time ran out), then
    // the eliminated, last out first.
    const survivors = [...this.alive].sort((a, b) => this.toughness(b) - this.toughness(a));
    const order = [...survivors, ...[...this.outOrder].reverse()].filter((id) => this.players.has(id));
    const lines = order.map((id, i) => {
      const n = this.fighters.get(id)?.eliminations ?? 0;
      return `${i + 1}. ${this.nameOf(id)} — ${n} elimination${n === 1 ? "" : "s"}`;
    });
    lines.push(...this.mostDamage());
    let title = "Nobody survived the storm!";
    if (survivors.length === 1) title = `${this.nameOf(survivors[0])} is the last wizard standing!`;
    else if (survivors.length > 1) title = `Time! ${this.nameOf(survivors[0])} wins with the most health.`;
    return { title, lines };
  }

  // Who hurt the others most this round (everyone who tied; no line if nobody did any).
  protected mostDamage(): string[] {
    const dealt = [...this.damageDealt].filter(([id]) => this.players.has(id));
    if (!dealt.length) return [];
    const most = Math.max(...dealt.map(([, n]) => n));
    const names = dealt.filter(([, n]) => n === most).map(([id]) => this.nameOf(id));
    return [`Most damage: ${names.join(" and ")} — ${Math.round(most)}`];
  }

  private winningTeam(): 0 | 1 | null {
    const left = [...this.teamsAlive()];
    if (left.length === 1) return left[0];
    if (!left.length) return null;
    // Time ran out with both teams standing: the one with more health left.
    const health = [0, 0];
    for (const id of this.alive) health[this.teams.get(id) ?? 0] += this.toughness(id);
    return health[0] === health[1] ? null : health[0] > health[1] ? 0 : 1;
  }

  private teamResults(): { title: string; lines: string[] } {
    const win = this.winningTeam();
    const lines: string[] = [];
    for (const team of [0, 1] as const) {
      const members = [...this.teams].filter(([id, t]) => t === team && this.players.has(id)).map(([id]) => id);
      lines.push(`${TEAM_NAMES[team]}:`);
      for (const id of members) {
        const n = this.fighters.get(id)?.eliminations ?? 0;
        lines.push(`  ${this.nameOf(id)}${this.alive.has(id) ? "" : " (out)"} \u2014 ${n} elimination${n === 1 ? "" : "s"}`);
      }
    }
    lines.push(...this.mostDamage());
    return { title: win === null ? "A draw!" : `${TEAM_NAMES[win]} team wins!`, lines };
  }

  protected xpAwards(): { id: number; amount: number; reason: string }[] {
    if (this.teamsMode && this.teams.size) {
      const win = this.winningTeam();
      const awards: { id: number; amount: number; reason: string }[] = [];
      for (const id of this.inRound) {
        awards.push({ id, amount: XP.roundPlayed, reason: "Round played" });
        if (win !== null && this.teams.get(id) === win) awards.push({ id, amount: XP.teamWin, reason: "Your team won" });
        const n = Math.min(this.fighters.get(id)?.eliminations ?? 0, XP.maxTagsPaid);
        if (n) awards.push({ id, amount: n * XP.perElimination, reason: `${n} elimination${n === 1 ? "" : "s"}` });
      }
      return awards;
    }
    const survivors = [...this.alive].sort((a, b) => this.toughness(b) - this.toughness(a));
    const placing = [...survivors, ...[...this.outOrder].reverse()];
    const awards: { id: number; amount: number; reason: string }[] = [];
    for (const id of this.inRound) {
      awards.push({ id, amount: XP.roundPlayed, reason: "Round played" });
      const place = placing.indexOf(id);
      if (place === 0) awards.push({ id, amount: XP.royaleWinner, reason: "Last wizard standing" });
      else if (place === 1 || place === 2) awards.push({ id, amount: XP.royaleTopThree, reason: "Top 3" });
      const n = Math.min(this.fighters.get(id)?.eliminations ?? 0, XP.maxTagsPaid);
      if (n) awards.push({ id, amount: n * XP.perElimination, reason: `${n} elimination${n === 1 ? "" : "s"}` });
    }
    return awards;
  }

  // Rounds start when most players vote for it (Enter, or the Esc panel).
  protected override readyVote(): boolean {
    return true;
  }

  // Someone was just knocked out of the round (CtfRoom respawns them).
  protected onEliminated(_target: Player, _attacker: Player | null): void {}

  // Their team this round (team rounds), or undefined.
  protected teamOf(id: number): 0 | 1 | undefined {
    return this.teams.get(id);
  }

  // ---- Sides ----

  // Are these two on the same side? (Not yourself.) In free-for-all nobody
  // is; in a team round, teammates are; in a boss fight, everyone (BossRoom).
  protected allies(a: Player | null, b: Player): boolean {
    if (!a || a === b || !this.teamsMode) return false;
    const ta = this.teams.get(a.conn.id);
    return ta !== undefined && ta === this.teams.get(b.conn.id);
  }

  // Split everyone into two teams: people first (so they're spread evenly),
  // then bots.
  // Teams for a round: everyone who picked one (people and bots) gets it;
  // the rest fill in the smaller team (people first, then bots).
  private makeTeams(): void {
    this.teams.clear();
    const size = [0, 0];
    const rest: Player[] = [];
    for (const p of this.players.values()) {
      const pick = this.teamPick.get(p.conn.id);
      if (pick === undefined) rest.push(p);
      else {
        this.teams.set(p.conn.id, pick);
        size[pick] += 1;
      }
    }
    rest.sort((a, b) => Number(a.conn.isBot) - Number(b.conn.isBot) || Math.random() - 0.5);
    for (const p of rest) {
      const team = (size[0] <= size[1] ? 0 : 1) as 0 | 1;
      this.teams.set(p.conn.id, team);
      size[team] += 1;
    }
    this.broadcastTeams();
    this.broadcastLineup();
  }

  protected broadcastTeams(): void {
    if (!this.teamsMode || !this.teams.size) {
      this.broadcast({ t: "teams", teams: null });
      return;
    }
    const lists: [number[], number[]] = [[], []];
    for (const [id, team] of this.teams) lists[team].push(id);
    this.broadcast({ t: "teams", teams: lists });
  }

  // Which teams still have someone standing.
  private teamsAlive(): Set<0 | 1> {
    return new Set([...this.alive].map((id) => this.teams.get(id)).filter((t): t is 0 | 1 => t !== undefined));
  }

  private toughness(id: number): number {
    const f = this.fighters.get(id);
    return f ? f.hp + f.shield : 0;
  }

  // ---- Players coming and going ----

  // ---- Arenas: vote between rounds, switch before the countdown ----

  // Two sets of maps to switch between. (The gun arena offers both at once.)
  protected readonly oneSet: boolean = true;
  protected ballot(): Level[] {
    return this.mapSet === "cod" ? COD_ARENAS : ARENAS_BY_SIZE;
  }

  // All maps of the set, so you can pick the one you want.
  private openVote(): void {
    if (FIXED_ARENA || !this.voting) return;
    this.voteOptions = this.ballot().map((a) => a.id);
    this.votes.clear();
    this.broadcastVote();
  }

  private broadcastVote(): void {
    const votes: Record<string, number> = {};
    for (const id of this.voteOptions) votes[id] = 0;
    for (const v of this.votes.values()) votes[v] = (votes[v] ?? 0) + 1;
    this.broadcast({ t: "arenaVote", options: this.voteOptions, votes, set: this.voting && this.oneSet ? this.mapSet : undefined });
  }

  // The other set of maps, from the next vote on (or this one, if it's open).
  private setMaps(player: Player, set: MapSet): void {
    if (player.conn.isBot || !this.voting || !this.oneSet || FIXED_ARENA || set === this.mapSet) return;
    this.mapSet = set;
    this.broadcast({ t: "announce", text: `${player.conn.name} switched to the ${set === "cod" ? "Call of Duty maps" : "original arenas"}. ${this.voteOptions.length ? "Vote for one in the Esc menu." : "They're up for the next vote."}` });
    if (this.voteOptions.length) this.openVote();
    else this.broadcastVote();
  }

  // ---- Mode, teams and bots (the Esc panel) ----

  // Anyone can switch the next round between free-for-all and teams.
  private setMode(player: Player, mode: RoyaleMode): void {
    if (player.conn.isBot || !this.voting || FORCE_TEAMS) return;
    const teams = mode === "teams";
    if (teams === this.nextTeams) return;
    this.nextTeams = teams;
    const when = this.state === "playing" || this.state === "countdown" ? "Next round" : "This round";
    this.broadcast({ t: "announce", text: `${player.conn.name}: ${when} is ${teams ? "Teams" : "Free-for-all"}.` });
    this.broadcastLineup();
  }

  // Your own team (null: either, filled in to balance).
  private pickTeam(player: Player, team: 0 | 1 | null): void {
    if (player.conn.isBot) return;
    if (team === null) this.teamPick.delete(player.conn.id);
    else this.teamPick.set(player.conn.id, team);
    this.broadcastLineup();
  }

  // A bot's class (from its next round, if it's mid-round) and team.
  protected setBot(by: Player, msg: { id: number; cls?: ClassId; team?: 0 | 1 }): void {
    const target = this.players.get(msg.id);
    const bot = this.bots.get(msg.id);
    if (by.conn.isBot || !target || !bot) return;
    if (msg.team !== undefined) this.teamPick.set(msg.id, msg.team);
    if (msg.cls && msg.cls !== this.classOf(target)) this.setClass(target, msg.cls); // the bot plays it from its next reset
    this.broadcastLineup();
  }

  protected lineupMore(_player: Player): Partial<LineupEntry> {
    return {};
  }

  protected broadcastLineup(): void {
    const players = [...this.players.values()].map((p) => ({
      id: p.conn.id,
      name: p.conn.name,
      bot: p.conn.isBot,
      cls: this.classOf(p),
      ...this.lineupMore(p),
      team: this.teams.get(p.conn.id) ?? this.teamPick.get(p.conn.id) ?? null,
      pick: this.teamPick.get(p.conn.id) ?? null,
    }));
    // (Without the vote/switch, the next round's mode is this one's: capture the flag.)
    const next = this.voting ? this.nextTeams : this.teamsMode;
    this.broadcast({ t: "lineup", players, mode: this.teamsMode ? "teams" : "ffa", next: next ? "teams" : "ffa" });
  }

  private vote(player: Player, arena: string): void {
    if (player.conn.isBot || !this.voteOptions.includes(arena)) return;
    if (this.state !== "waiting" && this.state !== "ended") return;
    this.votes.set(player.conn.id, arena);
    this.broadcastVote();
  }

  // The countdown is about to start: count the votes (most wins; ties and
  // no votes at all are settled at random among the leaders).
  protected override beforeCountdown(): void {
    // The mode the toggle says.
    if (this.voting) this.teamsMode = this.nextTeams;
    if (!this.voteOptions.length) return;
    const tally = new Map(this.voteOptions.map((id) => [id, 0]));
    for (const v of this.votes.values()) tally.set(v, (tally.get(v) ?? 0) + 1);
    const top = Math.max(...tally.values());
    let leaders = [...tally].filter(([, n]) => n === top).map(([id]) => id);
    // (Nobody asked for a map without bots: don't send them home by chance.)
    if (!top && this.bots.size) leaders = leaders.filter((id) => !LEVELS[id]?.noBots);
    const winner = leaders[Math.floor(Math.random() * leaders.length)];
    this.voteOptions = [];
    this.votes.clear();
    this.broadcastVote();
    const level = LEVELS[winner];
    if (level && level !== this.level) this.setArena(level);
  }

  protected setArena(level: Level): void {
    this.level = level;
    this.boxCache = null; // the old arena's walls (spells were landing on its floors)
    this.projectiles.clear();
    this.pickups.clear();
    this.respawnAt.clear();
    this.broadcastPickups();
    this.falls.clear();
    this.clearConjured();
    this.clearFields();
    this.monsters.reset();
    for (const bot of this.bots.values()) bot.setLevel(navGridFor(level));
    if (level.noBots) this.sendBotsHome();
    this.broadcast({ t: "arena", levelId: level.id });
    this.broadcast({ t: "announce", text: `Next arena: ${level.name}` });
    console.log(`[${this.name}] arena: ${level.id}`);
  }

  protected override onJoinedRound(player: Player): void {
    player.conn.send({ t: "arena", levelId: this.level.id });
    const now = Date.now();
    for (const [id, c] of this.conjured) player.conn.send({ t: "conjure", id, box: c.box, ms: c.until - now });
    for (const { until: _u, nextTick: _n, hit: _h, carried: _c, ...field } of this.fields.values()) player.conn.send({ t: "field", field });
    if (this.decoys.size) this.broadcastDecoys(now);
    if (!this.voteOptions.length && this.state === "waiting") this.openVote();
    else this.broadcastVote();
    // Joining mid-round: you watch until the next one. Everyone hears what
    // you're playing as (and holding).
    this.resetFighter(player);
    const conn = player.conn;
    conn.send({ t: "alive", ids: [...this.alive] });
    if (this.teams.size) {
      const lists: [number[], number[]] = [[], []];
      for (const [tid, team] of this.teams) lists[team].push(tid);
      conn.send({ t: "teams", teams: lists });
    }
    conn.send({ t: "zone", zone: this.zone });
    conn.send({ t: "pickups", items: this.pickupList() });
    conn.send({ t: "monsterCount", count: this.monsters.count, max: MAX_MONSTERS });
    conn.send({ t: "monsters", list: this.monsters.list(), time: Date.now() });
    for (const [id, f] of this.fighters) {
      conn.send({ t: "health", id, hp: f.hp, max: f.maxHp, shield: f.shield });
      conn.send({ t: "equip", id, cls: f.cls, hand: f.hand });
    }
    this.broadcastLineup();
  }

  protected override onLeftRound(player: Player): void {
    const id = player.conn.id;
    this.fighters.delete(id);
    this.inRound.delete(id);
    this.chosen.delete(id);
    this.history.delete(id);
    this.falls.delete(id);
    this.padGrace.delete(id);
    this.teams.delete(id);
    this.teamPick.delete(id);
    this.monsters.dismiss(id);
    this.botPush.delete(id);
    if (this.votes.delete(id)) this.broadcastVote();
    // The last person left: the monsters go too.
    if (!player.conn.isBot && ![...this.players.values()].some((p) => !p.conn.isBot)) this.monsters.clearAll();
    if (this.alive.delete(id)) {
      this.broadcast({ t: "alive", ids: [...this.alive] });
      if (this.state === "playing") this.announceLeft(`${player.conn.name} left the arena.`);
    }
    this.broadcastLineup();
  }

  protected classOf(player: Player): ClassId {
    const id = player.conn.id;
    let cls = this.chosen.get(id);
    if (!cls) {
      cls = player.conn.account?.loadout.cls ?? this.bots.get(id)?.cls ?? "wizard";
      this.chosen.set(id, cls);
    }
    return cls;
  }

  // (The gun arena has classes of its own.)
  protected healthOf(_player: Player, cls: ClassId): number {
    return CLASSES[cls].maxHealth;
  }
  protected speedOf(_player: Player, cls: ClassId): number {
    return CLASSES[cls].speed;
  }

  protected resetFighter(player: Player, tell = true): void {
    const cls = this.classOf(player);
    const maxHp = this.healthOf(player, cls);
    const f: Fighter = {
      cls,
      hand: "main",
      handReadyAt: 0,
      maxHp,
      hp: maxHp,
      shield: 0,
      fireball: 0,
      nextCast: { primary: 0, fireball: 0 },
      eliminations: 0,
      slowedUntil: 0,
      abilityReady: [0, 0],
      stealthUntil: 0,
      rockUntil: 0,
      held: null,
      furyUntil: 0,
      fortifyUntil: 0,
      chargeUntil: 0,
      chargeHits: new Set(),
      giantUntil: 0,
      judgedUntil: 0,
      barkUntil: 0,
      evadeUntil: 0,
      dragonUntil: 0,
      ascendUntil: 0,
      rallyUntil: 0,
      frozenUntil: 0,
      invertedUntil: 0,
      chargeDamage: CHARGE_DAMAGE,
      chargeKnocks: true,
    };
    const id = player.conn.id;
    if (this.fighters.get(id)?.held && !player.conn.isBot) player.conn.send({ t: "held", kind: null }); // a new life, empty pockets
    this.fighters.set(id, f);
    const bot = this.bots.get(id);
    if (bot) {
      bot.cls = cls; // a bot plays the class it now has
      // ...and dresses for it.
      const look = { ...player.conn.look, ...CLASS_LOOK[cls] };
      if (JSON.stringify(look) !== JSON.stringify(player.conn.look)) {
        player.conn.look = look;
        this.broadcast({ t: "look", id, look });
      }
    }
    player.moveCheck.speedMul = this.speedOf(player, cls);
    this.monsters.dismiss(id); // a new life: a Druid's beasts go back to the wild
    // ...and a Knight's Null Aura goes out.
    for (const field of [...this.fields.values()]) {
      if (field.follow !== id) continue;
      this.fields.delete(field.id);
      this.broadcast({ t: "fieldEnd", id: field.id });
    }
    if (tell) {
      this.broadcast({ t: "health", id, hp: f.hp, max: maxHp, shield: f.shield });
      this.broadcast({ t: "equip", id, cls, hand: f.hand });
    } else {
      player.conn.send({ t: "health", id, hp: f.hp, max: maxHp, shield: f.shield });
      player.conn.send({ t: "equip", id, cls, hand: f.hand });
    }
    player.conn.send({ t: "charges", fireball: 0 });
    const [e, r] = this.abilitiesOf(player, cls);
    player.conn.send({ t: "abilitySet", e, r });
  }

  // A player's E and R for a class: their pick if it's allowed, else the
  // defaults. Bots always have the defaults.
  private abilitiesOf(player: Player, cls: ClassId): [AbilityId, AbilityId] {
    const account = player.conn.account;
    if (!account || player.conn.isBot) return CLASS_ABILITIES[cls];
    const pair = abilitiesFor(account.loadout, cls);
    return pair.every((id) => abilityAllowed(cls, id, account.unlocked)) ? pair : CLASS_ABILITIES[cls];
  }

  private setAbilities(player: Player, cls: ClassId, e: AbilityId, r: AbilityId): void {
    const account = player.conn.account;
    if (!account || player.conn.isBot) return;
    if (!abilityAllowed(cls, e, account.unlocked) || !abilityAllowed(cls, r, account.unlocked)) return;
    account.loadout = { ...account.loadout, abil: { ...account.loadout.abil, [cls]: [e, r] } };
    saveLoadout(account.id, account.loadout).catch((err) => console.error("saving abilities for %s failed:", account.username, err));
    if (this.fighters.get(player.conn.id)?.cls === cls) player.conn.send({ t: "abilitySet", e, r });
  }

  // ---- Every tick ----

  protected override onRoundTick(now: number): void {
    const dt = Math.min(0.2, (now - this.lastStep) / 1000);
    this.lastStep = now;
    this.stepProjectiles(dt);
    this.stepFields(now, dt);
    // Barkskin heals a little, twice a second.
    if (now >= this.nextBarkTick) {
      this.nextBarkTick = now + 500;
      for (const [id, f] of this.fighters) {
        const p = this.players.get(id);
        if (p && now < f.barkUntil) this.heal(p, BARKSKIN.hps / 2, false);
      }
    }
    const monsters = this.monsters.step(now, dt);
    if (monsters) this.broadcast({ t: "monsters", list: monsters, time: now });
    for (const [id, c] of this.conjured) if (now >= c.until) this.unconjure(id);
    for (const player of this.players.values()) {
      const f = this.fighters.get(player.conn.id);
      if (f && f.stealthUntil && now >= f.stealthUntil) this.breakStealth(player);
      if (f && f.rockUntil && now >= f.rockUntil) this.breakRock(player);
    }
    if (this.state !== "playing") return;
    this.stepStorm(now);
    for (const [spot, at] of this.respawnAt) {
      if (now < at) continue;
      this.respawnAt.delete(spot);
      this.spawnPickup(spot);
      this.broadcastPickups();
    }
  }

  // ---- Spells ----

  protected override onRoundMessage(player: Player, msg: ClientMsg): void {
    if (msg.t === "cast") this.cast(player, msg);
    else if (msg.t === "attack") this.attack(player, msg.o, msg.d, msg.seq);
    else if (msg.t === "hand") this.setHand(player, msg.hand);
    else if (msg.t === "class") this.setClass(player, msg.cls);
    else if (msg.t === "vote") this.vote(player, msg.arena);
    else if (msg.t === "mode") this.setMode(player, msg.mode);
    else if (msg.t === "mapSet") this.setMaps(player, msg.set);
    else if (msg.t === "pickTeam") this.pickTeam(player, msg.team);
    else if (msg.t === "botSet") this.setBot(player, msg);
    else if (msg.t === "ability") this.ability(player, msg.slot, msg.d, msg.at);
    else if (msg.t === "usePowerup") this.usePowerup(player);
    else if (msg.t === "abilities") this.setAbilities(player, msg.cls, msg.e, msg.r);
    else if (msg.t === "monsters" && !player.conn.isBot) {
      const before = this.monsters.count;
      const count = this.monsters.adjust(msg.action, msg.kind);
      this.broadcast({ t: "monsterCount", count, max: MAX_MONSTERS });
      const what = msg.kind && msg.kind !== "mixed" ? `a ${MONSTERS[msg.kind].name}` : "a monster";
      if (count !== before) this.broadcast({ t: "announce", text: `${player.conn.name} ${count > before ? `let in ${what}` : "sent a monster away"}.` });
    }
  }

  // ---- Classes and hands ----

  // Pick a class: right away between rounds (or while watching), otherwise
  // from the next round. Saved to the account.
  setClass(player: Player, cls: ClassId): void {
    const id = player.conn.id;
    if (this.chosen.get(id) === cls) return;
    this.chosen.set(id, cls);
    const account = player.conn.account;
    if (account) {
      account.loadout = { ...account.loadout, cls };
      saveLoadout(account.id, account.loadout).catch((err) => console.error("saving class for %s failed:", account.username, err));
    }
    const fighting = this.state === "playing" && this.alive.has(id);
    if (!fighting) this.resetFighter(player);
    if (!player.conn.isBot) player.conn.send({ t: "announce", text: fighting ? `You'll be a ${CLASSES[cls].name} next round.` : `You're a ${CLASSES[cls].name}.` });
    this.broadcastLineup();
  }

  setHand(player: Player, hand: Hand): void {
    const f = this.fighters.get(player.conn.id);
    if (!f || f.hand === hand) return;
    f.hand = hand;
    f.handReadyAt = Date.now() + SWAP_MS;
    this.broadcast({ t: "equip", id: player.conn.id, cls: f.cls, hand });
  }

  protected canAct(player: Player, f: Fighter | undefined): f is Fighter {
    if (!f || this.state === "countdown") return false;
    return !(this.state === "playing" && !this.alive.has(player.conn.id)); // spectators can't
  }

  // Left click with whatever is in your hand.
  attack(player: Player, o: Vec3, d: Vec3, seq: number): void {
    const now = Date.now();
    const f = this.fighters.get(player.conn.id);
    if (!this.canAct(player, f) || now < f.handReadyAt) return;
    this.breakStealth(player);
    this.breakRock(player);
    // Dragon Form: every attack is a blast of fire.
    if (now < f.dragonUntil) {
      if (now < f.nextCast.primary || this.inNullZone(player.p, now) || this.underWater(player.p)) return;
      f.nextCast.primary = now + DRAGON.fireMs * COOLDOWN_SLACK;
      this.launch(player, "flame", o, d, seq, now);
      return;
    }
    const weapon = weaponOf(f.cls, f.hand);
    const def = WEAPONS[weapon];
    if (def.dry && this.underWater(player.p)) return; // (a bow)
    if (def.kind === "spell") {
      const primary = player.conn.account?.loadout.primary ?? this.bots.get(player.conn.id)?.primary ?? "bolt";
      this.cast(player, { spell: primary, o, d, seq });
    } else if (def.kind === "projectile") {
      const shot = def.projectile ?? "arrow";
      if (now < f.nextCast.primary) return;
      if (this.inNullZone(player.p, now)) return; // no ranged attacks in a Null Zone
      f.nextCast.primary = now + SPELLS[shot].cooldownMs * COOLDOWN_SLACK;
      this.launch(player, shot, o, d, seq, now);
    } else if (def.melee) {
      if (now < f.nextCast.primary) return;
      f.nextCast.primary = now + def.melee.cooldownMs * COOLDOWN_SLACK;
      this.swing(player, weapon, o, d, now);
    }
  }

  // A melee swing. The server finds who's in reach and in front of you,
  // using where they were over the last moment (you see others slightly in
  // the past, like in tag).
  private swing(attacker: Player, weapon: WeaponId, clientO: Vec3, d: Vec3, now: number): void {
    const base = WEAPONS[weapon].melee!;
    // Giant Form: more reach, harder hits.
    const af = this.fighters.get(attacker.conn.id);
    const giant = now < (af?.giantUntil ?? 0);
    let m = giant ? { ...base, reach: base.reach * GIANT.reach, damage: base.damage * GIANT.damage } : base;
    if (now < (af?.ascendUntil ?? 0)) m = { ...m, damage: m.damage * ASCEND.damage }; // Transcendence
    // From where the client says its eyes are, if believable (our copy of
    // someone running lags behind them, and their swing fell short).
    const from = this.castOrigin(attacker, clientO);
    const y = from[1] - EYE_HEIGHT; // their center, like target.p
    const yaw = Math.atan2(-d[0], -d[2]);
    const candidates: { target: Player; dist: number }[] = [];
    for (const target of this.players.values()) {
      if (target === attacker || !this.canBeHit(target.conn.id) || this.allies(attacker, target)) continue;
      const recent = [target.p, ...(this.history.get(target.conn.id) ?? []).filter((h) => now - h.time <= MELEE_HISTORY_MS).map((h) => h.p)];
      let best = Infinity;
      for (const p of recent) {
        const flat = Math.hypot(p[0] - from[0], p[2] - from[2]) - PLAYER_RADIUS;
        if (flat > m.reach || Math.abs(p[1] - y) > MELEE_HEIGHT) continue;
        if (!inFront(yaw, [p[0] - from[0], p[2] - from[2]], m.arcDeg) && flat > 0.4) continue;
        // Their middle or their head: a low wall or a step can hide one.
        if (!lineOfSight(from, p, this.allBoxes()) && !lineOfSight(from, eye(p), this.allBoxes())) continue;
        best = Math.min(best, flat);
      }
      if (best < Infinity) candidates.push({ target, dist: best });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const struck = m.cleave ? candidates : candidates.slice(0, 1);
    const hits: number[] = [];
    const blocked: number[] = [];
    const backstabs: number[] = [];
    for (const { target } of struck) {
      // Backstab: the attacker is behind the target.
      const behind = !!m.backstab && inFront(target.ry + Math.PI, [from[0] - target.p[0], from[2] - target.p[2]], BACKSTAB_ARC);
      if (behind) backstabs.push(target.conn.id);
      hits.push(target.conn.id);
      if (this.state === "playing" && this.damage(target, m.damage * (behind ? m.backstab! : 1), attacker, attacker.p)) blocked.push(target.conn.id);
    }
    // Monsters (and a boss) in reach take the hit too (all of them for a cleave).
    const reach = m.reach;
    const hitDamage = m.damage;
    for (const m of this.bodies(this.onScreen(attacker, true))) {
      const flat = Math.hypot(m.p[0] - from[0], m.p[2] - from[2]) - m.radius;
      if (flat > reach || Math.abs(m.p[1] - y) > MELEE_HEIGHT + m.height) continue;
      if (!inFront(yaw, [m.p[0] - from[0], m.p[2] - from[2]], WEAPONS[weapon].melee!.arcDeg) && flat > 0.4) continue;
      if (!lineOfSight(from, m.p, this.allBoxes()) && !lineOfSight(from, [m.p[0], m.p[1] + m.height, m.p[2]], this.allBoxes())) continue;
      hits.push(m.id);
      this.hitMonster(m.id, hitDamage, attacker);
      if (!WEAPONS[weapon].melee!.cleave) break;
    }
    this.broadcast({ t: "melee", id: attacker.conn.id, weapon, hits, blocked, backstabs });
  }

  // A monster took a hit; finishing one off heals you a little.
  protected hitMonster(id: number, amount: number, by: Player | null): void {
    if (by && Date.now() < (this.fighters.get(by.conn.id)?.furyUntil ?? 0)) amount = Math.round(amount * POWERUPS.fury.damage);
    const decoy = this.decoys.get(id);
    if (decoy) {
      if (by?.conn.id !== decoy.owner) this.breakDecoy(id); // your own copies ignore you
      return;
    }
    if (this.hitOther(id, amount, by)) return;
    // Your own (or a teammate's) beasts don't take your hits.
    const owner = this.monsters.ownerOf(id);
    if (owner !== undefined && by && (by.conn.id === owner || this.allies(by, this.players.get(owner) ?? by))) return;
    const kind = this.monsters.damage(id, amount);
    if (!kind) return;
    this.broadcast({ t: "monsterDied", id, kind, by: by?.conn.id ?? null });
    if (!by || by.conn.isBot) return;
    const f = this.fighters.get(by.conn.id);
    if (f && this.state === "playing" && this.alive.has(by.conn.id)) {
      f.hp = Math.min(f.maxHp, f.hp + MONSTERS[kind].heal);
      this.broadcast({ t: "health", id: by.conn.id, hp: f.hp, max: f.maxHp, shield: f.shield });
    }
    by.conn.send({ t: "announce", text: `You slew ${aMonster(kind)}!${this.state === "playing" ? ` +${MONSTERS[kind].heal} health` : ""}` });
    this.payMonsterXp(by, kind);
  }

  // XP for a kill, unless this account has hit the cap for now.
  private payMonsterXp(by: Player, kind: MonsterKind): void {
    const account = by.conn.account;
    if (!account || account.isAdmin) return;
    const now = Date.now();
    const recent = (this.monsterPay.get(account.id) ?? []).filter((t) => now - t < XP.monsterWindowMs);
    if (recent.length >= XP.monsterKillsPaid) {
      this.monsterPay.set(account.id, recent);
      return;
    }
    recent.push(now);
    this.monsterPay.set(account.id, recent);
    this.giveXp(by, XP.perMonster[kind] ?? 5, `Slew ${aMonster(kind)}`);
  }

  // A spell: a Wizard's Spellbook spell (spell in hand), or a Fireball
  // (anyone with charges). Also used by bots.
  cast(player: Player, msg: Pick<CastMsg, "spell" | "o" | "d" | "seq">): void {
    const now = Date.now();
    const f = this.fighters.get(player.conn.id);
    if (!this.canAct(player, f)) return;
    if (this.inNullZone(player.p, now)) return; // no magic in a Null Zone
    if (isFire(msg.spell) && this.underWater(player.p)) return; // (no charge lost)
    this.breakStealth(player);
    this.breakRock(player);
    const def = SPELLS[msg.spell];
    if (def.slot === "primary") {
      // Only a Wizard holding their spell, and only spells they've unlocked.
      if (weaponOf(f.cls, f.hand) !== "spell" || now < f.handReadyAt) return;
      const account = player.conn.account;
      if (account && !account.unlocked.has(`spell:${msg.spell}`)) return;
    }
    if (now < f.nextCast[def.slot]) return; // too soon: ignore quietly
    if (msg.spell === "fireball") {
      if (f.fireball <= 0) return;
      f.fireball -= 1;
      player.conn.send({ t: "charges", fireball: f.fireball });
    }
    f.nextCast[def.slot] = now + def.cooldownMs * COOLDOWN_SLACK;
    this.launch(player, msg.spell, msg.o, msg.d, msg.seq, now);
  }

  // Send projectiles flying (checks done by the caller).
  // Where the client says its eyes are, if that's believable: close to
  // where we think they are, and not through a wall.
  protected castOrigin(player: Player, clientO: Vec3): Vec3 {
    const expected = eye(player.p);
    return dist3(clientO, expected) <= CAST_ORIGIN_SLACK && lineOfSight(expected, clientO, this.allBoxes()) ? clientO : expected;
  }

  protected launch(player: Player, spell: SpellId, clientO: Vec3, aim: Vec3, seq: number, now: number): void {
    const o = this.castOrigin(player, clientO);
    const caster = player.conn.id;
    const rewind = this.onScreen(player);
    const rewindBodies = this.onScreen(player, true);
    castDirections(spell, aim).forEach((d, k) => {
      const p: Projectile = { id: nextSpellId++, caster, spell, o, d, t: 0, p: o, rewind, rewindBodies, drowns: drownsAt(spell, o, d, this.level.mere) };
      this.projectiles.set(p.id, p);
      this.broadcast({ t: "spell", id: p.id, caster, seq, k, spell, o, d, time: now });
    });
  }

  private stepProjectiles(dt: number): void {
    const foes = new Set(this.beastFoes().map((b) => b.id));
    for (const spell of [...this.projectiles.values()]) {
      const def = SPELLS[spell.spell];
      const end = Math.min(def.range / def.speed, spell.drowns ?? Infinity);
      const t = Math.min(spell.t + dt, end);
      const to = projectileAt(spell.spell, spell.o, spell.d, t);
      // A Null Zone stops every ranged attack: spells, arrows, holy light.
      if (this.inNullZone(to, Date.now())) {
        this.projectiles.delete(spell.id);
        this.broadcast({ t: "spellEnd", id: spell.id, p: to, hit: null });
        continue;
      }

      // First thing along this tick's path: a wall, or a player.
      let hitT = segmentHitsLevel(spell.p, to, this.allBoxes(), 0.05);
      let hitPlayer: Player | null = null;
      let hitMonster: number | null = null;
      const byMonster = isMonsterId(spell.caster);
      // A monster's bolt: a Druid's imp fights on its Druid's side (and the
      // Druid gets the credit); a wild one is nobody's.
      const owner = byMonster ? (spell.owner ?? null) : null;
      const casterPlayer = this.players.get(byMonster ? (owner ?? -1) : spell.caster) ?? null;
      for (const target of this.players.values()) {
        if (target.conn.id === spell.caster || target.conn.id === owner || !this.canBeHit(target.conn.id) || this.allies(casterPlayer, target) || (byMonster && target.conn.isAdmin)) continue;
        const t = segmentHitsPlayer(spell.p, to, spell.rewind ? this.seenAt(target, spell.rewind) : target.p, def.radius, target.crouch);
        if (t !== null && (hitT === null || t < hitT)) {
          hitT = t;
          hitPlayer = target;
        }
      }
      for (const m of this.bodies(spell.rewindBodies)) {
        // A monster's bolt only hits what monsters hunt: Druid beasts and Rogue copies.
        if (byMonster && m.id === spell.caster) continue;
        if (byMonster && owner === null && !(this.monsters.ownerOf(m.id) !== undefined || this.decoys.has(m.id))) continue;
        if (byMonster && owner !== null && ((this.monsters.kindOf(m.id) === null && !foes.has(m.id)) || this.monsters.ownerOf(m.id) === owner)) continue; // monsters and a boss only, not its own pack
        const t = segmentHitsCapsule(spell.p, to, m.p, Math.max(0, m.height - m.radius), m.radius, def.radius);
        if (t !== null && (hitT === null || t < hitT)) {
          hitT = t;
          hitPlayer = null;
          hitMonster = m.id;
        }
      }
      if (hitMonster !== null && hitT !== null) {
        const at = lerp3(spell.p, to, hitT);
        this.projectiles.delete(spell.id);
        this.broadcast({ t: "spellEnd", id: spell.id, p: at, hit: hitMonster });
        if (byMonster && this.decoys.has(hitMonster)) this.breakDecoy(hitMonster);
        else this.hitMonster(hitMonster, Math.round(def.damage * (spell.power ?? 1)), casterPlayer);
        this.splash(spell, at, null);
        continue;
      }

      if (hitT === null) {
        spell.p = to;
        spell.t = t;
        if (t >= end - 1e-6 || to[1] < this.level.killY) this.endSpell(spell, to, null); // fizzled out
        continue;
      }
      const at = lerp3(spell.p, to, hitT);
      this.endSpell(spell, at, hitPlayer);
    }
  }

  // While a round is on, only those still in it can be hit; between rounds
  // anyone can (practice: no damage is dealt then anyway).
  protected canBeHit(id: number): boolean {
    return this.state !== "playing" || this.alive.has(id);
  }

  protected endSpell(spell: Projectile, at: Vec3, hit: Player | null): void {
    this.projectiles.delete(spell.id);
    this.broadcast({ t: "spellEnd", id: spell.id, p: at, hit: hit?.conn.id ?? null });
    if (this.state !== "playing") return;
    const def = SPELLS[spell.spell];
    const attacker = this.players.get(spell.caster) ?? null;
    if (hit && isMonsterId(spell.caster)) {
      const kind = this.monsters.kindOf(spell.caster);
      const druid = spell.owner !== undefined ? (this.players.get(spell.owner) ?? null) : null;
      this.damage(hit, Math.round(def.damage * (spell.power ?? 1)), druid, spell.p, `was scorched by a ${kind ? MONSTERS[kind].name : "monster"}`);
    } else if (hit) {
      this.damage(hit, def.damage, attacker, spell.p);
      if (def.slowMs && this.alive.has(hit.conn.id) && !this.unstoppable(hit)) {
        const f = this.fighters.get(hit.conn.id);
        if (f) f.slowedUntil = Date.now() + def.slowMs;
        this.broadcast({ t: "slowed", id: hit.conn.id, ms: def.slowMs });
      }
    }
    this.splash(spell, at, hit);
  }

  // Splash: everyone else near the blast, unless a wall is in the way. The
  // check starts a little back toward the caster so the wall it hit doesn't
  // block its own blast. Monsters get caught in it too; whoever is in a Null
  // Zone doesn't.
  protected splash(spell: Projectile, at: Vec3, hit: Player | null): void {
    const def = SPELLS[spell.spell];
    if (!def.splashRadius) return;
    const attacker = this.players.get(spell.caster) ?? null;
    const from = lerp3(at, [at[0] - spell.d[0], at[1] - spell.d[1], at[2] - spell.d[2]], 0.3);
    for (const m of this.bodies()) {
      const d = dist3(at, m.p);
      if (d > def.splashRadius + m.radius || !lineOfSight(from, m.p, this.allBoxes()) || this.shielded(m.p)) continue;
      this.hitMonster(m.id, Math.round(def.splashMax! - (def.splashMax! - def.splashMin!) * Math.min(1, d / def.splashRadius)), attacker);
    }
    if (this.state !== "playing") return;
    for (const target of [...this.players.values()]) {
      if (target === hit || target.conn.id === spell.caster || !this.alive.has(target.conn.id)) continue;
      const d = dist3(at, target.p);
      if (d > def.splashRadius || !lineOfSight(from, target.p, this.allBoxes()) || this.shielded(target.p)) continue;
      const amount = def.splashMax! - (def.splashMax! - def.splashMin!) * (d / def.splashRadius);
      this.damage(target, Math.round(amount), attacker, at);
    }
  }

  // attacker null = the storm. source: where the hit came from (a swing, a
  // projectile, a blast), for the Knight's shield. Returns true if a shield
  // blocked most of it.
  protected damage(target: Player, raw: number, attacker: Player | null, source?: Vec3, cause = "was swallowed by the storm"): boolean {
    const id = target.conn.id;
    const f = this.fighters.get(id);
    if (!f || !this.alive.has(id) || raw <= 0 || target.conn.isAdmin) return false; // admins can't be hurt
    if (attacker && attacker !== target && this.allies(attacker, target)) return false; // on the same side
    if (Date.now() < f.evadeUntil) return false; // Evasion: nothing touches you
    if (attacker && attacker !== target && Date.now() < (this.fighters.get(attacker.conn.id)?.furyUntil ?? 0)) raw *= POWERUPS.fury.damage;
    let amount = raw * (1 - CLASSES[f.cls].defense) * (Date.now() < f.fortifyUntil ? FORTIFY_FACTOR : 1) * (Date.now() < f.giantUntil ? GIANT.taken : 1) * (Date.now() < f.judgedUntil ? JUDGMENT.factor : 1) * (Date.now() < f.barkUntil ? BARKSKIN.taken : 1) * (Date.now() < f.dragonUntil ? DRAGON.taken : 1) * (Date.now() < f.ascendUntil ? ASCEND.taken : 1) * (Date.now() < f.rallyUntil ? WARCRY.taken : 1);
    const held = WEAPONS[weaponOf(f.cls, f.hand)];
    const blocked =
      !!source && !!held.block && Date.now() >= f.handReadyAt && inFront(target.ry, [source[0] - target.p[0], source[2] - target.p[2]], held.blockArcDeg!);
    if (blocked) amount *= 1 - held.block!;
    amount = Math.max(1, Math.round(amount));
    const absorbed = Math.min(f.shield, amount);
    f.shield -= absorbed;
    const lost = Math.min(f.hp, amount - absorbed);
    f.hp -= lost;
    // Only what was really taken off counts (a pit's 9999 doesn't).
    if (attacker && attacker !== target) this.damageDealt.set(attacker.conn.id, (this.damageDealt.get(attacker.conn.id) ?? 0) + absorbed + lost);
    this.broadcast({ t: "health", id, hp: f.hp, max: f.maxHp, shield: f.shield });
    if (attacker || source) this.breakRock(target); // a rock that says "ouch" isn't a rock (the storm doesn't give you away)
    if (f.hp > 0) return blocked;

    this.alive.delete(id);
    this.outOrder.push(id);
    this.onEliminated(target, attacker);
    const byOther = attacker && attacker !== target;
    if (byOther) {
      const af = this.fighters.get(attacker.conn.id);
      if (af) af.eliminations += 1;
    }
    this.broadcast({ t: "alive", ids: [...this.alive] });
    this.announceLeft(this.downText(target, byOther ? attacker : null, cause));
    return blocked;
  }

  protected downText(target: Player, by: Player | null, cause: string): string {
    return by ? `${by.conn.name} blasted ${target.conn.name}!` : `${target.conn.name} ${cause}.`;
  }

  protected announceLeft(first: string): void {
    const n = this.alive.size;
    this.broadcast({ t: "announce", text: n > 1 ? `${first} ${n} wizards left.` : first });
  }

  // ---- The storm ----

  protected setZone(zone: ZoneState | null): void {
    this.zone = zone;
    this.broadcast({ t: "zone", zone });
  }

  // Wait, then shrink from `from` to the next stage's circle.
  protected startStage(from: [number, number, number], now: number): void {
    const stage = STORM_STAGES[this.stage];
    if (!stage) {
      // Past the last stage: the storm covers everything and hurts a lot.
      this.setZone({ from, to: from, shrinkAt: now, endsAt: now, dps: STORM_FINAL_DPS });
      return;
    }
    const to = this.nextCircle(from, stage.radius * (this.level.arena?.stormScale ?? 1));
    const shrinkAt = now + stage.holdMs * SCALE;
    this.setZone({ from, to, shrinkAt, endsAt: shrinkAt + stage.shrinkMs * SCALE, dps: stage.dps });
  }

  // A random smaller circle inside the current one, near the middle of the arena.
  private nextCircle(from: [number, number, number], radius: number): [number, number, number] {
    const room = from[2] - radius;
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * room;
      const x = from[0] + Math.cos(a) * r;
      const z = from[1] + Math.sin(a) * r;
      if (Math.hypot(x, z) <= STORM_CENTER_LIMIT * (this.level.arena?.stormScale ?? 1)) return [round1(x), round1(z), radius];
    }
    return [from[0], from[1], radius];
  }

  private stepStorm(now: number): void {
    const zone = this.zone;
    if (!zone) return;
    if (now >= zone.endsAt && STORM_STAGES[this.stage]) {
      this.stage += 1;
      this.startStage(zone.to, now);
      if (STORM_STAGES[this.stage]) this.broadcast({ t: "announce", text: "The storm is closing in." });
    }
    if (now < this.nextStormTick) return;
    this.nextStormTick = now + STORM_TICK_MS;
    const [cx, cz, r] = stormCircle(this.zone!, now);
    for (const id of [...this.alive]) {
      const player = this.players.get(id);
      if (player && Math.hypot(player.p[0] - cx, player.p[2] - cz) > r) this.damage(player, this.zone!.dps * (STORM_TICK_MS / 1000), null);
    }
  }

  // Bots read the storm too.
  safeCircles(now: number): { now: [number, number, number]; next: [number, number, number] } | null {
    return this.zone ? { now: stormCircle(this.zone, now), next: this.zone.to } : null;
  }

  // ---- Pickups ----

  protected spawnPickup(spot: number): void {
    const p = this.level.pickupSpots?.[spot];
    if (!p) return;
    // (Powerups are only in tag and infection now: ChaseRoom.)
    const kinds = (PICKUP_KINDS.length ? PICKUP_KINDS : (Object.keys(PICKUPS) as PickupKind[])).filter((k) => !isPowerup(k));
    let roll = Math.random() * kinds.reduce((sum, k) => sum + PICKUPS[k].weight, 0);
    const kind = kinds.find((k) => (roll -= PICKUPS[k].weight) < 0) ?? "tome";
    const id = nextPickupId++;
    this.pickups.set(id, { id, kind, p, spot });
  }

  private pickupList(): PickupInfo[] {
    return [...this.pickups.values()].map(({ id, kind, p }) => ({ id, kind, p }));
  }

  private broadcastPickups(): void {
    this.broadcast({ t: "pickups", items: this.pickupList() });
  }

  // Where a player was `ago` ms back (between the moves we heard).
  protected seenAt(target: Player, ago: number): Vec3 {
    const list = this.history.get(target.conn.id);
    if (!list?.length) return target.p;
    const when = Date.now() - ago;
    if (when >= list[list.length - 1].time) return target.p;
    for (let i = list.length - 1; i > 0; i--) {
      const a = list[i - 1];
      const b = list[i];
      if (a.time <= when) return lerp3(a.p, b.p, (when - a.time) / (b.time - a.time || 1));
    }
    return list[0].p;
  }

  protected override onPlayerMoved(player: Player, from: Vec3, to: Vec3, now: number): void {
    const list = this.history.get(player.conn.id) ?? [];
    list.push({ time: player.at, p: to }); // (the time everyone else is told)
    while (list.length && now - list[0].time > HISTORY_KEEP_MS) list.shift();
    this.history.set(player.conn.id, list);
    if (this.state !== "playing" || !this.alive.has(player.conn.id)) return;
    this.trackFall(player, from, to, now);
    this.chargeInto(player, from, to, now);
    for (const item of this.pickups.values()) {
      if (Math.hypot(item.p[0] - to[0], item.p[2] - to[2]) > PICKUP_REACH || Math.abs(item.p[1] - to[1]) > 1.6) continue;
      if (this.usePickup(player, item.kind)) {
        this.pickups.delete(item.id);
        this.respawnAt.set(item.spot, now + PICKUP_RESPAWN_MS * SCALE);
        this.broadcastPickups();
        const name = PICKUPS[item.kind].name;
        player.conn.send({ t: "announce", text: isPowerup(item.kind) ? `You picked up a ${name}. Press F to use it.` : `You picked up a ${name}.` });
      }
      return;
    }
  }

  // ---- Abilities (Phase 12) ----

  protected allBoxes(): Box[] {
    return (this.boxCache ??= [...this.level.boxes, ...[...this.conjured.values()].map((c) => c.box)]);
  }

  // Is their head under water?
  private underWater(p: Vec3): boolean {
    return submerged(this.level.mere, eye(p));
  }

  // The height of the ground someone (or something) at p stands on. In the
  // water, over the bottom: of their own feet.
  private feet(p: Vec3): number {
    const own = p[1] - 0.95;
    const floor = floorBelow(p[0], p[2], p[1], this.allBoxes()) ?? own;
    return (depthAt(this.level.mere, p) ?? -1) > 0 ? Math.max(floor, own) : floor;
  }

  // Everyone's abilities are magic but a Knight's and a Monk's.
  private isMagic(player: Player): boolean {
    const cls = this.fighters.get(player.conn.id)?.cls;
    return cls !== "knight" && cls !== "monk";
  }

  private isStealthed(id: number, now = Date.now()): boolean {
    if ((this.fighters.get(id)?.stealthUntil ?? 0) > now) return true;
    const p = this.players.get(id)?.p;
    return !!p && this.fields.size > 0 && this.inSmoke(p, now);
  }

  protected override canEmote(player: Player): boolean {
    const id = player.conn.id;
    if (this.state === "playing" && !this.alive.has(id)) return false;
    return !this.isStealthed(id) && !this.fighters.get(id)?.rockUntil;
  }

  // While someone has vanished, nobody else's game hears where they are.
  protected override relayMove(player: Player): void {
    if (this.isStealthed(player.conn.id)) return;
    super.relayMove(player);
  }

  protected breakStealth(player: Player): void {
    const f = this.fighters.get(player.conn.id);
    if (!f || !f.stealthUntil) return;
    f.stealthUntil = 0;
    this.broadcast({ t: "effect", id: player.conn.id, kind: "stealth", ms: 0 });
    super.relayMove(player); // here they are
  }

  // Rock Disguise ends (time's up, or they attacked or were hit).
  protected breakRock(player: Player): void {
    const f = this.fighters.get(player.conn.id);
    if (!f || !f.rockUntil) return;
    f.rockUntil = 0;
    this.broadcast({ t: "effect", id: player.conn.id, kind: "rock", ms: 0 });
  }

  // Bots, monsters and auto-aimed abilities pass over the vanished and over
  // a Wizard who looks like a rock.
  protected unseen(id: number, now = Date.now()): boolean {
    return this.isStealthed(id, now) || (this.fighters.get(id)?.rockUntil ?? 0) > now;
  }

  // E (slot 0) or R (slot 1): whatever this player's class has there.
  ability(player: Player, slot: 0 | 1, d: Vec3, at?: Vec3): void {
    const now = Date.now();
    const f = this.fighters.get(player.conn.id);
    if (!this.canAct(player, f) || now < f.abilityReady[slot]) return;
    const id = this.abilitiesOf(player, f.cls)[slot];
    // Wizards' and Rogues' abilities are magic; Knights' aren't.
    if (f.cls !== "knight" && f.cls !== "monk" && this.inNullZone(player.p, now)) {
      player.conn.send({ t: "abilityFailed", slot, reason: "Magic doesn't work in a Null Zone." });
      return;
    }
    if (DRY_ABILITIES.has(id) && this.underWater(player.p)) {
      player.conn.send({ t: "abilityFailed", slot, reason: `${ABILITIES[id].name} doesn't work under water.` });
      return;
    }
    const failed = this.useAbility(player, f, id, d, now, at);
    if (failed) {
      player.conn.send({ t: "abilityFailed", slot, reason: failed });
      return;
    }
    f.abilityReady[slot] = now + ABILITIES[id].cooldownMs * COOLDOWN_SLACK;
    if (id !== "stealth" && id !== "blink" && id !== "smoke" && id !== "decoys") this.breakStealth(player);
    if (id !== "rock") this.breakRock(player);
  }

  // Returns why it didn't work, or null.
  private useAbility(player: Player, f: Fighter, id: string, d: Vec3, now: number, at?: Vec3): string | null {
    const pid = player.conn.id;
    switch (id) {
      case "wall": {
        const spot = this.aimedFloor(player, d);
        if (!spot) return "Nothing to stand a wall on there.";
        if (this.shielded([spot[0], spot[1] + 1, spot[2]], now)) return "Magic can't build inside a Null Zone.";
        const yaw = Math.atan2(-d[0], -d[2]);
        const box: Box = { pos: [spot[0], spot[1] + WALL_SIZE[1] / 2, spot[2]], size: WALL_SIZE, color: "#8a7f72", rot: [0, yaw, 0] };
        if ([...this.players.values()].some((p) => boxTouchesPlayer(box, p.p))) return "No room for a wall there.";
        this.conjure(box, ABILITIES.wall.durationMs!, now);
        return null;
      }
      case "pillar": {
        let spot = this.aimedFloor(player, d);
        if (!spot) return "Nothing to raise a pillar on there.";
        if (this.shielded([spot[0], spot[1] + 1, spot[2]], now)) return "Magic can't build inside a Null Zone.";
        // Aimed at your own feet: it goes right under you and lifts you up.
        const underMe = Math.hypot(spot[0] - player.p[0], spot[2] - player.p[2]) < 1.4 && player.p[1] - spot[1] < 3;
        if (underMe) {
          const floor = floorBelow(player.p[0], player.p[2], player.p[1], this.allBoxes());
          if (floor === null) return "Nothing to raise a pillar on there.";
          spot = [player.p[0], floor, player.p[2]];
        }
        const box: Box = { pos: [spot[0], spot[1] + PILLAR_HEIGHT / 2, spot[2]], size: [PILLAR_SIZE, PILLAR_HEIGHT, PILLAR_SIZE], color: "#7d6d5c" };
        if ([...this.players.values()].some((p) => (p !== player || !underMe) && boxTouchesPlayer(box, p.p))) return "No room for a pillar there.";
        this.conjure(box, ABILITIES.pillar.durationMs!, now);
        if (underMe) {
          this.falls.delete(pid);
          this.teleport(player, [spot[0], spot[1] + PILLAR_HEIGHT + 0.95, spot[2]]);
        }
        return null;
      }
      case "blink": {
        const from = eye(player.p);
        const end: Vec3 = [from[0] + d[0] * BLINK_RANGE, from[1] + d[1] * BLINK_RANGE, from[2] + d[2] * BLINK_RANGE];
        // Unpadded: standing right next to a wall mustn't count as hitting
        // it (the landing check below makes sure there's room to stand).
        const t = segmentHitsLevel(from, end, this.allBoxes(), 0);
        // As far as possible along your aim, short of any wall; if that
        // spot is taken (say, by a low wall you stepped over), come back
        // half a meter at a time until there's room to stand.
        let to: Vec3 | null = null;
        for (let dist = t === null ? BLINK_RANGE : t * BLINK_RANGE - 0.6; dist >= 1.5 && !to; dist -= 0.5) {
          const at: Vec3 = [from[0] + d[0] * dist, from[1] + d[1] * dist, from[2] + d[2] * dist];
          const floor = floorBelow(at[0], at[2], at[1], this.allBoxes());
          if (floor === null) continue;
          // (Over water, or in it: as deep as you aimed, but no lower than the bottom.)
          const { mere } = this.level;
          const spot: Vec3 = [at[0], Math.max(floor + 1.0, mere ? Math.min(at[1], mere.y - AFLOAT) : -Infinity), at[2]];
          if ((this.level.pits ?? []).some((pit) => inPit(spot, pit))) continue; // never into lava or the void
          if (!this.allBoxes().some((b) => boxTouchesPlayer(b, spot))) to = spot;
        }
        if (!to) return "No room to step there.";
        const before = player.p;
        this.falls.delete(pid);
        this.teleport(player, to);
        this.broadcast({ t: "effect", id: pid, kind: "blink", ms: 0, from: before, to });
        return null;
      }
      case "stealth":
        f.stealthUntil = now + ABILITIES.stealth.durationMs!;
        this.broadcast({ t: "effect", id: pid, kind: "stealth", ms: ABILITIES.stealth.durationMs! });
        return null;
      case "fortify":
        f.fortifyUntil = now + ABILITIES.fortify.durationMs!;
        if (this.state === "playing" && f.hp > 0) {
          f.hp = Math.min(f.maxHp, f.hp + FORTIFY_HEAL);
          this.broadcast({ t: "health", id: pid, hp: f.hp, max: f.maxHp, shield: f.shield });
        }
        this.broadcast({ t: "effect", id: pid, kind: "fortify", ms: ABILITIES.fortify.durationMs! });
        return null;
      case "charge":
        // The player rushes forward themselves (their own movement); the
        // server allows the extra distance and watches for who they hit.
        f.chargeUntil = now + CHARGE_TIME * 1000 + 300;
        f.chargeDamage = CHARGE_DAMAGE;
        f.chargeKnocks = true;
        f.chargeHits = new Set();
        player.moveCheck.grant(CHARGE_SPEED * CHARGE_TIME + 1);
        this.broadcast({ t: "effect", id: pid, kind: "charge", ms: CHARGE_TIME * 1000 });
        return null;
      default:
        return this.useMastery(player, f, id as AbilityId, d, now, at);
    }
    return "Not available.";
  }

  // ---- Level 11+ abilities ----

  private useMastery(player: Player, f: Fighter, id: AbilityId, d: Vec3, now: number, at?: Vec3): string | null {
    const pid = player.conn.id;
    const flat = norm2(d);
    const ms = ABILITIES[id].durationMs ?? 0;
    switch (id) {
      case "tornado": {
        const floor = this.feet(player.p);
        const start: Vec3 = [player.p[0] + flat[0] * 2, floor, player.p[2] + flat[1] * 2];
        this.addField({ kind: "tornado", owner: pid, p: start, r: TORNADO.radius, d: [flat[0], 0, flat[1]] }, Math.min(ms, (TORNADO.range / TORNADO.speed) * 1000), now);
        return null;
      }
      case "rock":
        // A boulder: others draw a rock; bots and monsters pass it by.
        f.rockUntil = now + ms;
        this.broadcast({ t: "effect", id: pid, kind: "rock", ms });
        return null;
      case "hellpit": {
        // Anywhere in reach: where your aim meets the ground, or (aiming at
        // the sky) the ground at the end of your aim.
        const spot = this.areaSpot(player, d, CONJURE_RANGE, at);
        if (typeof spot === "string") return spot;
        this.addField({ kind: "hellpit", owner: pid, p: spot, r: HELLPIT.radius }, ms, now);
        return null;
      }
      case "smoke": {
        const spot = (at && groundTarget(eye(player.p), at, CONJURE_RANGE, this.allBoxes())) || this.aimedFloor(player, d) || [player.p[0], player.p[1] - 0.95, player.p[2]];
        this.addField({ kind: "smoke", owner: pid, p: spot, r: SMOKE_RADIUS }, ms, now);
        return null;
      }
      case "nullzone": {
        const floor = this.feet(player.p);
        this.addField({ kind: "nullzone", owner: pid, p: [player.p[0], floor, player.p[2]], r: NULLZONE_RADIUS }, ms, now);
        return null;
      }
      case "invert": {
        const target = this.aimedPlayer(player, d, INVERT_RANGE);
        if (!target) return "Missed: nobody there.";
        if (this.shielded(target.p, now)) return "A Null Zone protects them.";
        this.broadcast({ t: "effect", id: target.conn.id, kind: "invert", ms });
        const tf = this.fighters.get(target.conn.id);
        if (tf && target.conn.isBot) tf.invertedUntil = now + ms;
        return null;
      }
      case "chain": {
        const target = this.aimedPlayer(player, d, CHAIN.range);
        if (!target) return "Missed: nobody there.";
        const from = target.p;
        const away = Math.hypot(player.p[0] - from[0], player.p[2] - from[2]);
        if (this.state === "playing") this.damage(target, CHAIN.damage, player, player.p);
        if (away > 2.2) {
          const dir = norm2([player.p[0] - from[0], 0, player.p[2] - from[2]]);
          this.knock(target, dir[0] * CHAIN.speed, dir[1] * CHAIN.speed, 0, (away - 2) / CHAIN.speed); // along the ground: through any lava in the way
        }
        this.broadcast({ t: "effect", id: target.conn.id, kind: "chain", ms: Math.round(((away - 2) / CHAIN.speed) * 1000), from: player.p, to: from });
        return null;
      }
      case "shockwave": {
        const from = player.p;
        for (const target of this.players.values()) {
          if (target === player || !this.canBeHit(target.conn.id) || target.conn.isAdmin || this.allies(player, target)) continue;
          const dx = target.p[0] - from[0];
          const dz = target.p[2] - from[2];
          const dist = Math.hypot(dx, dz);
          if (dist > SHOCKWAVE.radius || Math.abs(target.p[1] - from[1]) > 3 || !lineOfSight(eye(from), eye(target.p), this.allBoxes()) || this.shielded(target.p, now)) continue;
          if (this.state === "playing") this.damage(target, SHOCKWAVE.damage, player, from);
          const dir = dist > 0.1 ? [dx / dist, dz / dist] : [Math.sin(Math.random() * 7), Math.cos(Math.random() * 7)];
          this.knock(target, dir[0] * SHOCKWAVE.push, dir[1] * SHOCKWAVE.push, SHOCKWAVE.lift, SHOCKWAVE.pushTime);
        }
        for (const m of this.bodies()) {
          const dx = m.p[0] - from[0];
          const dz = m.p[2] - from[2];
          const dist = Math.hypot(dx, dz);
          if (dist > SHOCKWAVE.radius + m.radius || this.shielded(m.p, now)) continue;
          this.hitMonster(m.id, SHOCKWAVE.damage, player);
          if (this.monsters.has(m.id)) {
            const len = dist || 1;
            this.monsters.shove(m.id, [(dx / len) * SHOCKWAVE.push, SHOCKWAVE.lift, (dz / len) * SHOCKWAVE.push], SHOCKWAVE.pushTime);
          }
        }
        this.broadcast({ t: "effect", id: pid, kind: "shockwave", ms: 0, from });
        return null;
      }
      case "giant":
        f.giantUntil = now + ms;
        this.broadcast({ t: "effect", id: pid, kind: "giant", ms });
        return null;
      case "glide":
        // The player flies themselves (like a jump pad, then a slow fall);
        // the server allows the climb and the extra speed.
        player.moveCheck.grantUp((GLIDE.lift * GLIDE.lift) / (2 * GRAVITY) + 1.5);
        player.moveCheck.grant(this.topSpeed * (GLIDE.speed - 1) * (ms / 1000) + 4);
        this.padGrace.set(pid, now + ms + 1500); // no fall damage
        this.broadcast({ t: "effect", id: pid, kind: "glide", ms });
        return null;
      // ---- Cleric ----
      case "heal": {
        // You, and your teammates nearby (nobody else is, in free-for-all).
        for (const p of this.players.values()) {
          if (p !== player && (!this.allies(player, p) || dist3(p.p, player.p) > HEAL.radius)) continue;
          if (this.shielded(p.p, now)) continue;
          this.heal(p, HEAL.amount);
        }
        return null;
      }
      case "smite": {
        const spot = this.strikeSpot(player, d, SMITE.range, at);
        if (!spot) return "Nothing to smite there.";
        this.addField({ kind: "smite", owner: pid, p: spot, r: SMITE.radius }, SMITE.delayMs, now);
        return null;
      }
      case "sanctuary": {
        const floor = this.feet(player.p);
        this.addField({ kind: "sanctuary", owner: pid, p: [player.p[0], floor, player.p[2]], r: SANCTUARY.radius }, ms, now);
        return null;
      }
      case "aegis": {
        const target = this.aimedAlly(player, d, AEGIS.range) ?? player;
        if (this.shielded(target.p, now)) return "A Null Zone keeps the magic out.";
        const tf = this.fighters.get(target.conn.id);
        if (!tf || !this.alive.has(target.conn.id) && this.state === "playing") return "Nobody to shield.";
        tf.shield = Math.min(MAX_SHIELD, tf.shield + AEGIS.shield);
        this.broadcast({ t: "health", id: target.conn.id, hp: tf.hp, max: tf.maxHp, shield: tf.shield });
        this.broadcast({ t: "effect", id: target.conn.id, kind: "aegis", ms: 0 });
        return null;
      }
      case "judgment": {
        const target = this.aimedPlayer(player, d, JUDGMENT.range);
        if (!target) return "Missed: nobody there.";
        if (this.shielded(target.p, now)) return "A Null Zone protects them.";
        const tf = this.fighters.get(target.conn.id);
        if (tf) tf.judgedUntil = now + ms;
        this.broadcast({ t: "effect", id: target.conn.id, kind: "judgment", ms });
        return null;
      }
      // ---- Druid ----
      case "wolf":
      case "golem":
      case "swarm": {
        const kind = id === "wolf" ? "wolf" : id === "golem" ? "golem" : "imp";
        const n = id === "swarm" ? 3 : 1;
        if (this.monsters.beastsOf(pid) + n > SUMMON_LIMIT + (id === "swarm" ? 2 : 0)) return "You have as many beasts out as you can.";
        for (let i = 0; i < n; i++) this.monsters.callBeast(kind, player.p, pid, now + ms);
        this.broadcast({ t: "monsters", list: this.monsters.list(), time: Date.now() });
        this.broadcast({ t: "effect", id: pid, kind: "heal", ms: 0 });
        return null;
      }
      case "entangle": {
        const spot = this.areaSpot(player, d, ENTANGLE.range, at);
        if (typeof spot === "string") return spot;
        this.addField({ kind: "entangle", owner: pid, p: spot, r: ENTANGLE.radius }, ms, now);
        return null;
      }
      case "barkskin":
        f.barkUntil = now + ms;
        this.broadcast({ t: "effect", id: pid, kind: "fortify", ms });
        return null;
      // ---- Monk ----
      case "flurry":
        // Like a Knight's charge: the Monk rushes (their own movement), the
        // server allows the distance and hits the first enemy along it.
        f.chargeUntil = now + FLURRY.time * 1000 + 250;
        f.chargeHits = new Set();
        f.chargeDamage = FLURRY.damage;
        f.chargeKnocks = false;
        player.moveCheck.grant(FLURRY.speed * FLURRY.time + 1);
        this.broadcast({ t: "effect", id: pid, kind: "blink", ms: 0, from: player.p });
        return null;
      case "innerpeace":
        f.slowedUntil = 0;
        this.heal(player, INNER_PEACE_HEAL);
        return null;
      case "windstep":
        player.moveCheck.grant(this.topSpeed * CLASSES[f.cls].speed * (WINDSTEP_SPEED - 1) * (ms / 1000) + 3);
        this.broadcast({ t: "effect", id: pid, kind: "windstep", ms });
        return null;
      case "palm": {
        const yaw = Math.atan2(-d[0], -d[2]);
        for (const target of this.players.values()) {
          if (target === player || !this.canBeHit(target.conn.id) || target.conn.isAdmin || this.allies(player, target)) continue;
          const dx = target.p[0] - player.p[0];
          const dz = target.p[2] - player.p[2];
          const dist = Math.hypot(dx, dz);
          if (dist > PALM.range || Math.abs(target.p[1] - player.p[1]) > 2 || !inFront(yaw, [dx, dz], PALM.arcDeg)) continue;
          if (this.state === "playing") this.damage(target, PALM.damage, player, player.p);
          const len = dist || 1;
          this.knock(target, (dx / len) * PALM.push, (dz / len) * PALM.push, 5, 0.35);
        }
        for (const m of this.bodies()) {
          const dx = m.p[0] - player.p[0];
          const dz = m.p[2] - player.p[2];
          if (Math.hypot(dx, dz) > PALM.range + m.radius || !inFront(yaw, [dx, dz], PALM.arcDeg)) continue;
          this.hitMonster(m.id, PALM.damage, player);
          if (this.monsters.has(m.id)) this.monsters.shove(m.id, [(dx / (Math.hypot(dx, dz) || 1)) * PALM.push, 5, (dz / (Math.hypot(dx, dz) || 1)) * PALM.push], 0.35);
        }
        this.broadcast({ t: "effect", id: pid, kind: "shockwave", ms: 0, from: player.p });
        return null;
      }
      case "evasion":
        f.evadeUntil = now + ms;
        this.broadcast({ t: "effect", id: pid, kind: "stealth", ms: 0 });
        this.broadcast({ t: "effect", id: pid, kind: "glide", ms: 0 });
        return null;
      // ---- Levels 15, 20 and 25 ----
      case "meteor": {
        const spot = this.areaSpot(player, d, METEOR.range, at);
        if (typeof spot === "string") return spot;
        this.addField({ kind: "meteor", owner: pid, p: spot, r: METEOR.radius }, METEOR.delayMs, now);
        return null;
      }
      case "frostnova":
        this.areaHit(player, player.p, FROSTNOVA.radius, FROSTNOVA.damage, { freezeMs: ms });
        this.broadcast({ t: "effect", id: pid, kind: "frostnova", ms: 0, from: player.p });
        return null;
      case "blackhole": {
        const spot = this.areaSpot(player, d, BLACKHOLE.range, at);
        if (typeof spot === "string") return spot;
        this.addField({ kind: "blackhole", owner: pid, p: spot, r: BLACKHOLE.radius }, ms, now);
        return null;
      }
      case "whirlwind":
        this.areaHit(player, player.p, WHIRLWIND.radius, WHIRLWIND.damage, { push: WHIRLWIND.push, lift: 4 });
        this.broadcast({ t: "effect", id: pid, kind: "whirlwind", ms: 0, from: player.p });
        return null;
      case "warcry": {
        for (const p of this.players.values()) {
          if (p !== player && (!this.allies(player, p) || dist3(p.p, player.p) > WARCRY.radius)) continue;
          const pf = this.fighters.get(p.conn.id);
          if (pf) pf.rallyUntil = now + ms;
          this.broadcast({ t: "effect", id: p.conn.id, kind: "rally", ms });
        }
        this.areaHit(player, player.p, WARCRY.radius, WARCRY.damage, { slowMs: WARCRY.slowMs });
        this.broadcast({ t: "effect", id: pid, kind: "shockwave", ms: 0, from: player.p });
        return null;
      }
      case "nullaura": {
        // A Null Zone that moves with you (stepFields keeps it at your feet).
        const floor = this.feet(player.p);
        this.addField({ kind: "nullzone", owner: pid, p: [player.p[0], floor, player.p[2]], r: NULLZONE_RADIUS, follow: pid }, ms, now);
        return null;
      }
      case "knives":
        this.ringShots(player, "knife", KNIVES.count, now);
        return null;
      case "assassinate": {
        const target = this.aimedPlayer(player, d, ASSASSINATE.range);
        if (!target) return "Missed: nobody there.";
        if (this.shielded(target.p, now)) return "A Null Zone protects them.";
        if (!this.stepBehind(player, target.p, target.ry)) return "No room behind them.";
        if (this.state === "playing") this.damage(target, ASSASSINATE.damage, player, player.p);
        return null;
      }
      case "phantom": {
        const from = eye(player.p);
        const targets: { p: Vec3; ry: number; hit: () => void }[] = [];
        for (const t of this.players.values()) {
          if (t === player || !this.canBeHit(t.conn.id) || t.conn.isAdmin || this.allies(player, t) || this.unseen(t.conn.id) || this.shielded(t.p, now)) continue;
          if (dist3(t.p, player.p) > PHANTOM.range || !lineOfSight(from, eye(t.p), this.allBoxes())) continue;
          targets.push({ p: t.p, ry: t.ry, hit: () => this.state === "playing" && this.damage(t, PHANTOM.damage, player, player.p) });
        }
        for (const m of this.monsters.bodies()) {
          if (this.monsters.ownerOf(m.id) === pid || dist3(m.p, player.p) > PHANTOM.range || !lineOfSight(from, m.p, this.allBoxes()) || this.shielded(m.p, now)) continue;
          targets.push({ p: m.p, ry: 0, hit: () => this.hitMonster(m.id, PHANTOM.damage, player) });
        }
        if (!targets.length) return "Nobody in reach.";
        targets.sort((a, b) => dist3(a.p, player.p) - dist3(b.p, player.p));
        const picked = targets.slice(0, PHANTOM.targets);
        for (const t of picked) {
          const before = player.p;
          if (this.stepBehind(player, t.p, t.ry, false)) this.broadcast({ t: "effect", id: pid, kind: "blink", ms: 0, from: before, to: player.p });
          t.hit();
        }
        f.evadeUntil = now + 1000;
        return null;
      }
      case "holynova":
        for (const p of this.players.values()) {
          if (p !== player && (!this.allies(player, p) || dist3(p.p, player.p) > HOLYNOVA.radius)) continue;
          if (this.shielded(p.p, now)) continue;
          this.heal(p, HOLYNOVA.heal);
        }
        this.areaHit(player, player.p, HOLYNOVA.radius, HOLYNOVA.damage, {});
        this.broadcast({ t: "effect", id: pid, kind: "holynova", ms: 0, from: player.p });
        return null;
      case "guardian":
        for (const p of this.players.values()) {
          if (p !== player && (!this.allies(player, p) || dist3(p.p, player.p) > GUARDIAN.radius)) continue;
          const pf = this.fighters.get(p.conn.id);
          if (!pf || (this.state === "playing" && !this.alive.has(p.conn.id)) || this.shielded(p.p, now)) continue;
          pf.shield = Math.min(MAX_SHIELD, pf.shield + GUARDIAN.shield);
          this.broadcast({ t: "health", id: p.conn.id, hp: pf.hp, max: pf.maxHp, shield: pf.shield });
          this.broadcast({ t: "effect", id: p.conn.id, kind: "aegis", ms: 0 });
        }
        return null;
      case "wrath": {
        const spots: Vec3[] = [];
        for (const t of this.players.values()) {
          if (t === player || !this.canBeHit(t.conn.id) || t.conn.isAdmin || this.allies(player, t) || dist3(t.p, player.p) > WRATH.range || this.shielded(t.p, now)) continue;
          spots.push(t.p);
        }
        for (const m of this.monsters.bodies()) if (this.monsters.ownerOf(m.id) === undefined && dist3(m.p, player.p) <= WRATH.range && !this.shielded(m.p, now)) spots.push(m.p);
        spots.sort((a, b) => dist3(a, player.p) - dist3(b, player.p));
        spots.slice(0, WRATH.targets).forEach((p, i) => {
          const floor = this.feet(p);
          this.addField({ kind: "smite", owner: pid, p: [p[0], floor, p[2]], r: SMITE.radius }, SMITE.delayMs + i * 120, now);
        });
        for (const p of this.players.values()) if ((p === player || this.allies(player, p)) && !this.shielded(p.p, now)) this.heal(p, WRATH.heal);
        this.broadcast({ t: "effect", id: pid, kind: "holynova", ms: 0, from: player.p });
        return null;
      }
      case "thornstorm":
        this.ringShots(player, "thorn", THORNSTORM.count, now);
        return null;
      case "wildhunt":
        if (this.monsters.beastsOf(pid) + WILDHUNT.wolves > SUMMON_LIMIT + WILDHUNT.wolves) return "You have as many beasts out as you can.";
        for (let i = 0; i < WILDHUNT.wolves; i++) this.monsters.callBeast("wolf", player.p, pid, now + ms);
        this.broadcast({ t: "monsters", list: this.monsters.list(), time: Date.now() });
        this.broadcast({ t: "effect", id: pid, kind: "heal", ms: 0 });
        return null;
      case "dragonform":
        f.dragonUntil = now + ms;
        f.shield = Math.min(MAX_SHIELD, f.shield + DRAGON.shield);
        this.broadcast({ t: "health", id: pid, hp: f.hp, max: f.maxHp, shield: f.shield });
        player.moveCheck.freeUntil = now + ms + 2000; // flying (and landing after)
        this.padGrace.set(pid, now + ms + 4000);
        this.broadcast({ t: "effect", id: pid, kind: "dragon", ms });
        return null;
      case "hundredfists":
        this.areaHit(player, player.p, HUNDREDFISTS.range, HUNDREDFISTS.damage, { arc: { yaw: Math.atan2(-d[0], -d[2]), deg: HUNDREDFISTS.arcDeg }, push: 6 });
        this.broadcast({ t: "effect", id: pid, kind: "fists", ms: 0, from: player.p, to: [player.p[0] + flat[0] * 3, player.p[1], player.p[2] + flat[1] * 3] });
        return null;
      case "cyclone":
        this.areaHit(player, player.p, CYCLONE.radius, CYCLONE.damage, { push: CYCLONE.push, lift: CYCLONE.lift });
        this.broadcast({ t: "effect", id: pid, kind: "cyclone", ms: 0, from: player.p });
        return null;
      case "ascend":
        f.ascendUntil = now + ms;
        f.slowedUntil = 0;
        player.moveCheck.grant(this.topSpeed * CLASSES[f.cls].speed * (ASCEND.speed - 1) * (ms / 1000) + 4);
        this.broadcast({ t: "effect", id: pid, kind: "ascend", ms });
        return null;
      case "decoys": {
        const yaw = Math.atan2(flat[0], flat[1]);
        for (let i = 0; i < DECOYS.count; i++) {
          const a = yaw + (i === 0 ? -DECOYS.spread : DECOYS.spread);
          const body = newBody(player.ry);
          body.vx = Math.sin(a) * DECOYS.speed; // off at a run
          body.vz = Math.cos(a) * DECOYS.speed;
          const decoy: Decoy = { id: nextDecoyId++, owner: pid, p: [...player.p], ry: player.ry, body, path: [], trail: new Trail(), until: now + ms };
          this.decoys.set(decoy.id, decoy);
        }
        this.broadcastDecoys(now);
        return null;
      }
    }
    return "Not available.";
  }

  // Everyone against `attacker` within `radius` of `center` (and in the arc,
  // if given, and not behind a wall) takes `damage`, and may be thrown,
  // slowed or frozen; monsters too. Returns how many it hit.
  private areaHit(
    attacker: Player | null,
    center: Vec3,
    radius: number,
    damage: number,
    o: { arc?: { yaw: number; deg: number }; push?: number; lift?: number; slowMs?: number; freezeMs?: number; cause?: string; magic?: boolean },
  ): number {
    const now = Date.now();
    // Magic doesn't reach into a Null Zone (Knights' and Monks' moves do).
    const magic = o.magic ?? (!!attacker && this.isMagic(attacker));
    let hits = 0;
    for (const target of this.players.values()) {
      if (target === attacker || !this.canBeHit(target.conn.id) || target.conn.isAdmin || (attacker && this.allies(attacker, target))) continue;
      const dx = target.p[0] - center[0];
      const dz = target.p[2] - center[2];
      const dist = Math.hypot(dx, dz);
      if (dist > radius || Math.abs(target.p[1] - center[1]) > 3.5 || (o.arc && !inFront(o.arc.yaw, [dx, dz], o.arc.deg))) continue;
      if (magic && this.shielded(target.p, now)) continue;
      if (!lineOfSight([center[0], center[1] + 0.6, center[2]], eye(target.p), this.allBoxes())) continue;
      hits++;
      if (this.state === "playing") this.damage(target, damage, attacker, center, o.cause);
      if (!this.alive.has(target.conn.id) && this.state === "playing") continue;
      const tf = this.fighters.get(target.conn.id);
      if (o.push || o.lift) {
        const len = dist || 1;
        this.knock(target, (dx / len) * (o.push ?? 0), (dz / len) * (o.push ?? 0), o.lift ?? 0, 0.4);
      }
      if ((o.slowMs || o.freezeMs) && tf && !this.unstoppable(target, now)) {
        tf.slowedUntil = now + (o.freezeMs ?? o.slowMs!);
        if (o.freezeMs) {
          tf.frozenUntil = now + o.freezeMs;
          target.moveCheck.frozenUntil = now + o.freezeMs - 150; // (a little slack for the message getting there)
          this.broadcast({ t: "effect", id: target.conn.id, kind: "freeze", ms: o.freezeMs });
        }
        else this.broadcast({ t: "slowed", id: target.conn.id, ms: o.slowMs! });
      }
    }
    for (const m of this.bodies()) {
      const dx = m.p[0] - center[0];
      const dz = m.p[2] - center[2];
      const dist = Math.hypot(dx, dz);
      if (dist > radius + m.radius || Math.abs(m.p[1] - center[1]) > 4.5 || (o.arc && !inFront(o.arc.yaw, [dx, dz], o.arc.deg))) continue;
      if (magic && this.shielded(m.p, now)) continue;
      hits++;
      this.hitMonster(m.id, damage, attacker);
      if (!this.monsters.has(m.id)) continue;
      const len = dist || 1;
      if (o.push || o.lift) this.monsters.shove(m.id, [(dx / len) * (o.push ?? 0), o.lift ?? 0, (dz / len) * (o.push ?? 0)], 0.4);
      else if (o.freezeMs) this.monsters.shove(m.id, [0, 0, 0], o.freezeMs / 1000); // frozen in place
    }
    return hits;
  }

  // A ring of projectiles out of you in every direction (two heights).
  private ringShots(player: Player, spell: SpellId, n: number, now: number): void {
    const o = eye(player.p);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const up = k % 2 ? 0.08 : -0.06;
      const len = Math.hypot(1, up);
      const d: Vec3 = [Math.sin(a) / len, up / len, Math.cos(a) / len];
      const p: Projectile = { id: nextSpellId++, caster: player.conn.id, spell, o, d, t: 0, p: o, drowns: drownsAt(spell, o, d, this.level.mere) };
      this.projectiles.set(p.id, p);
      this.broadcast({ t: "spell", id: p.id, caster: player.conn.id, seq: 0, k, spell, o, d, time: now });
    }
  }

  // Teleport right behind someone at `p` facing `ry`; if there's no room
  // there, around them (sides, the back corners, the front ones, the front).
  // False if nowhere works. The spot must be on the floor they're on (a step
  // up or down at most: behind someone on a roof used to drop you to the
  // ground under it, inside the building) and on their side of every wall,
  // and you land exactly where the room was checked.
  private stepBehind(player: Player, p: Vec3, ry: number, effect = true): boolean {
    const before = player.p;
    const boxes = this.allBoxes();
    const theirFloor = this.feet(p);
    const turns = [0, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, Math.PI];
    for (const turn of turns) {
      for (const dist of [1.3, 1.0]) {
        const a = ry + turn;
        const x = p[0] + Math.sin(a) * dist;
        const z = p[2] + Math.cos(a) * dist;
        const under = floorBelow(x, z, theirFloor + 0.5, boxes);
        const floor = under !== null && (depthAt(this.level.mere, [x, theirFloor + 0.95, z]) ?? -1) > 0 ? Math.max(under, theirFloor) : under;
        if (floor === null || Math.abs(floor - theirFloor) > 0.5) continue;
        const at: Vec3 = [x, floor + 1.0, z];
        if ((this.level.pits ?? []).some((pit) => inPit(at, pit))) continue;
        if (boxes.some((b) => boxTouchesPlayer(b, at))) continue;
        // Chest height, them to you: nothing in between (a step is fine).
        if (!lineOfSight([p[0], theirFloor + 1.4, p[2]], [at[0], at[1] + 0.4, at[2]], boxes)) continue;
        this.falls.delete(player.conn.id);
        this.teleport(player, at, a); // facing them
        if (effect) this.broadcast({ t: "effect", id: player.conn.id, kind: "blink", ms: 0, from: before, to: at });
        return true;
      }
    }
    return false;
  }

  // The first other player along your aim (within range, not behind a wall).
  private aimedPlayer(player: Player, d: Vec3, range: number): Player | null {
    const from = eye(player.p);
    const end: Vec3 = [from[0] + d[0] * range, from[1] + d[1] * range, from[2] + d[2] * range];
    let best: Player | null = null;
    let bestT = segmentHitsLevel(from, end, this.allBoxes(), 0.05) ?? 1;
    for (const target of this.players.values()) {
      if (target === player || !this.canBeHit(target.conn.id) || target.conn.isAdmin) continue;
      if (this.allies(player, target)) continue;
      const t = this.aimHits(from, end, target, 0.7);
      if (t !== null && t < bestT) {
        bestT = t;
        best = target;
      }
    }
    return best;
  }

  // Where along from -> end the aim passes within `radius` of `target`, now
  // or anywhere they've been in the last 300 ms (you see others a little in
  // the past, so aiming right at someone moving would otherwise miss; bots
  // strafe all the time, so they were nearly impossible to hit). Null if not.
  private aimHits(from: Vec3, end: Vec3, target: Player, radius: number): number | null {
    const now = Date.now();
    let best: number | null = null;
    for (const p of [target.p, ...(this.history.get(target.conn.id) ?? []).filter((h) => now - h.time <= MELEE_HISTORY_MS).map((h) => h.p)]) {
      const t = segmentHitsPlayer(from, end, p, radius, target.crouch);
      if (t !== null && (best === null || t < best)) best = t;
    }
    return best;
  }

  // The first teammate along your aim (for Aegis), or null.
  private aimedAlly(player: Player, d: Vec3, range: number): Player | null {
    const from = eye(player.p);
    const end: Vec3 = [from[0] + d[0] * range, from[1] + d[1] * range, from[2] + d[2] * range];
    let best: Player | null = null;
    let bestT = segmentHitsLevel(from, end, this.allBoxes(), 0.05) ?? 1;
    for (const target of this.players.values()) {
      if (!this.allies(player, target) || !this.alive.has(target.conn.id)) continue;
      const t = this.aimHits(from, end, target, 0.9);
      if (t !== null && t < bestT) {
        bestT = t;
        best = target;
      }
    }
    return best;
  }

  // Heal a fighter (only during a round, and only while they're still in it).
  protected heal(target: Player, amount: number, show = true): void {
    const f = this.fighters.get(target.conn.id);
    if (!f || this.state !== "playing" || !this.alive.has(target.conn.id) || f.hp >= f.maxHp) return;
    f.hp = Math.min(f.maxHp, f.hp + Math.round(amount));
    this.broadcast({ t: "health", id: target.conn.id, hp: f.hp, max: f.maxHp, shield: f.shield });
    if (show) this.broadcast({ t: "effect", id: target.conn.id, kind: "heal", ms: 0 });
  }

  // Throw a player: horizontal (vx, vz) for `seconds`, and vy up. Their own
  // client moves them; the server allows the distance.
  private knock(target: Player, vx: number, vz: number, vy: number, seconds: number): void {
    if (target.conn.isAdmin || this.unstoppable(target)) return;
    if (target.conn.isBot) {
      this.botPush.set(target.conn.id, { v: [vx, vy, vz], until: Date.now() + seconds * 1000 });
      return;
    }
    target.moveCheck.grant(Math.hypot(vx, vz) * seconds + 2);
    target.moveCheck.grantUp((vy * vy) / (2 * GRAVITY) + 1);
    target.conn.send({ t: "knock", v: [vx, vy, vz], s: seconds });
  }

  protected addField(info: Omit<FieldInfo, "id" | "time" | "ms">, ms: number, now: number): void {
    const field: Field = { ...info, id: nextFieldId++, time: now, ms, until: now + ms, nextTick: now, hit: new Set(), carried: new Map() };
    this.fields.set(field.id, field);
    const { until: _u, nextTick: _n, hit: _h, carried: _c, ...shown } = field;
    this.broadcast({ t: "field", field: shown });
  }

  protected clearFields(): void {
    for (const id of this.fields.keys()) this.broadcast({ t: "fieldEnd", id });
    this.fields.clear();
    if (this.decoys.size) {
      this.decoys.clear();
      this.broadcast({ t: "decoys", list: [], time: Date.now() });
    }
  }

  private inNullZone(p: Vec3, now: number): boolean {
    for (const f of this.fields.values()) if (f.kind === "nullzone" && inField(f, p, now)) return true;
    return false;
  }

  // Does a circle (a tornado, a pit) touch a Null Zone's bubble? (Flat
  // distance, and within the bubble's height.)
  // Magic (any ability but a Knight's or a Monk's) doesn't reach whoever is
  // inside a Null Zone: no damage, no healing, no curses, no pulls.
  protected shielded(p: Vec3, now = Date.now()): boolean {
    return this.inNullZone(p, now);
  }

  private touchesNullZone(p: Vec3, r: number, now: number): boolean {
    for (const f of this.fields.values()) {
      if (f.kind !== "nullzone") continue;
      const c = fieldCenter(f, now);
      if (Math.hypot(p[0] - c[0], p[2] - c[2]) < f.r + r && Math.abs(p[1] - c[1]) < f.r) return true;
    }
    return false;
  }

  protected inSmoke(p: Vec3, now: number): boolean {
    for (const f of this.fields.values()) if (f.kind === "smoke" && inField(f, p, now)) return true;
    return false;
  }

  // Every tick: burning, dragging, throwing; copies running; things ending.
  private stepFields(now: number, dt: number): void {
    for (const field of [...this.fields.values()]) {
      const owner = this.players.get(field.owner) ?? null;
      // Null Aura: the bubble stays around its Knight (gone if they are).
      if (field.follow !== undefined) {
        const who = this.players.get(field.follow);
        if (!who || (this.state === "playing" && !this.alive.has(field.follow))) field.until = now;
        else field.p = [who.p[0], who.p[1] - 0.95, who.p[2]];
      }
      // A Knight's Null Zone breaks up a tornado that reaches it. (Pits and
      // black holes stay open, but can't touch anyone inside it.)
      if (field.kind === "tornado" && this.touchesNullZone(fieldCenter(field, now), field.r * 0.6, now)) {
        this.fields.delete(field.id);
        this.broadcast({ t: "fieldEnd", id: field.id });
        this.broadcast({ t: "announce", text: "The Null Zone breaks up the tornado!" });
        continue;
      }
      if (now >= field.until) {
        if (field.kind === "smite") this.smite(field, owner, now);
        if (field.kind === "meteor") this.areaHit(owner, field.p, METEOR.radius, METEOR.damage, { push: METEOR.push, lift: METEOR.lift, cause: "was crushed by a meteor", magic: true });
        this.fields.delete(field.id);
        this.broadcast({ t: "fieldEnd", id: field.id });
        continue;
      }
      if (field.kind === "sanctuary" && now >= field.nextTick) {
        field.nextTick = now + FIELD_TICK_MS;
        for (const p of this.players.values()) {
          if ((p === owner || this.allies(owner, p)) && inField(field, p.p, now) && !this.shielded(p.p, now)) this.heal(p, (SANCTUARY.hps * FIELD_TICK_MS) / 1000, false);
        }
        continue;
      }
      const hurts = field.kind === "hellpit" || field.kind === "entangle" || field.kind === "blackhole";
      if (field.kind === "tornado") {
        this.stepTornado(field, owner, now);
        continue;
      }
      // Pits and black holes drag monsters in every tick (players get a
      // knock each field tick, below). Not the caster's own beasts.
      if (field.kind === "hellpit" || field.kind === "blackhole") {
        const pull = field.kind === "blackhole" ? BLACKHOLE.pull : HELLPIT.pull;
        for (const m of this.monsters.bodies()) {
          const beastOf = this.monsters.ownerOf(m.id);
          const keeper = beastOf === undefined ? undefined : this.players.get(beastOf);
          if (beastOf === field.owner || (keeper && this.allies(owner, keeper))) continue;
          if (inField(field, m.p, now) && !this.shielded(m.p, now)) this.monsters.drag(m.id, field.p, pull, dt);
        }
      }
      if (hurts && now >= field.nextTick) {
        field.nextTick = now + FIELD_TICK_MS;
        const dps = field.kind === "entangle" ? ENTANGLE.dps : field.kind === "blackhole" ? BLACKHOLE.dps : HELLPIT.dps;
        const amount = Math.round((dps * FIELD_TICK_MS) / 1000);
        for (const target of this.players.values()) {
          if (target.conn.id === field.owner || !this.alive.has(target.conn.id) || !inField(field, target.p, now) || this.shielded(target.p, now)) continue;
          if (this.state === "playing") this.damage(target, amount, owner, field.p, "was dragged into the pit");
          if (field.kind === "entangle" && !this.allies(owner, target) && !this.unstoppable(target, now)) {
            const f = this.fighters.get(target.conn.id);
            if (f) f.slowedUntil = now + 500;
            this.broadcast({ t: "slowed", id: target.conn.id, ms: 500 });
          }
          if ((field.kind === "hellpit" || field.kind === "blackhole") && !this.allies(owner, target) && !this.unstoppable(target, now)) {
            const f = this.fighters.get(target.conn.id);
            if (f) f.slowedUntil = now + 500;
            this.broadcast({ t: "slowed", id: target.conn.id, ms: 500 });
            const pull = field.kind === "blackhole" ? BLACKHOLE.pull : HELLPIT.pull;
            const dx = field.p[0] - target.p[0];
            const dz = field.p[2] - target.p[2];
            const dist = Math.hypot(dx, dz);
            if (dist > 0.6) this.knock(target, (dx / dist) * pull, (dz / dist) * pull, field.kind === "blackhole" ? 1.5 : 0, FIELD_TICK_MS / 1000);
          }
        }
        for (const m of this.bodies()) {
          if (!inField(field, m.p, now) || this.shielded(m.p, now)) continue;
          this.hitMonster(m.id, amount, owner);
        }
      }
    }
    // Rogue copies run straight on; near a wall or an edge they turn.
    if (!this.decoys.size) return;
    const grid = navGridFor(this.level);
    let expired = false;
    for (const decoy of [...this.decoys.values()]) {
      if (now >= decoy.until) {
        this.decoys.delete(decoy.id);
        expired = true;
        continue;
      }
      const b = decoy.body;
      const left = decoy.path.length ? Math.hypot(decoy.path[0][0] - decoy.p[0], decoy.path[0][1] - decoy.p[2]) : 0;
      if (decoy.path.length < 2 && left < 2.5) decoy.path = this.runOn(grid, decoy);
      decoy.p = stride(grid, decoy.p, decoy.path, b, { speed: DECOYS.speed, accel: 30, stop: 0, height: 0.95, through: true }, dt);
      if (Math.hypot(b.vx, b.vz) > 0.5) turnTo(b, yawOf(b.vx, b.vz), 9, dt);
      decoy.ry = b.ry;
      decoy.trail.add(now, decoy.p);
    }
    // Gone ones are told right away (the last one going would otherwise never be).
    if (expired || now - this.lastDecoyBroadcast >= DECOY_BROADCAST_MS) this.broadcastDecoys(now);
  }

  // Where a copy runs next: the clearest way that isn't much of a turn.
  private runOn(grid: NavGrid, decoy: Decoy): Vec2[] {
    const [x, , z] = decoy.p;
    const yaw = Math.atan2(decoy.body.vx, decoy.body.vz);
    const side = Math.random() < 0.5 ? 1 : -1;
    for (const far of [10, 5]) {
      for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, Math.PI]) {
        const a = yaw + turn * side;
        const to: Vec2 = [x + Math.sin(a) * far, z + Math.cos(a) * far];
        if (grid.walkLine([x, z], to)) return [to];
      }
    }
    return grid.findPath([x, z], grid.randomSpot(), false) ?? [];
  }

  // A tornado catches enemies (players, bots, monsters) it touches, once
  // each: damage, then it holds them for a while, carrying them along its
  // path while they whirl around it and rise; then it flings them out.
  private stepTornado(field: Field, owner: Player | null, now: number): void {
    const c = fieldCenter(field, now);
    const d = field.d ?? [0, 0, 0];
    const ending = now + 100 >= field.until;
    // Catch.
    for (const target of this.players.values()) {
      const id = target.conn.id;
      if (id === field.owner || field.hit.has(id) || !this.canBeHit(id) || target.conn.isAdmin || this.allies(owner, target) || !inField(field, target.p, now) || this.shielded(target.p, now)) continue;
      field.hit.add(id);
      if (this.state === "playing") this.damage(target, TORNADO.damage, owner, c);
      if (this.unstoppable(target, now)) continue;
      field.carried.set(id, now + TORNADO_HOLD_MS);
      if (!target.conn.isBot) this.broadcast({ t: "effect", id, kind: "spin", ms: TORNADO_HOLD_MS });
    }
    for (const m of this.bodies()) {
      if (field.hit.has(m.id) || Math.hypot(m.p[0] - c[0], m.p[2] - c[2]) > field.r + m.radius || this.shielded(m.p, now)) continue;
      field.hit.add(m.id);
      this.hitMonster(m.id, TORNADO.damage, owner);
      if (this.monsters.has(m.id)) field.carried.set(m.id, now + TORNADO_HOLD_MS);
    }
    // Carry: a velocity toward a point circling the funnel, plus the funnel's own.
    for (const [id, until] of [...field.carried]) {
      const target = this.players.get(id);
      const body = target ? null : this.monsters.bodies().find((b) => b.id === id);
      const p = target?.p ?? body?.p;
      if (!p || (target && !this.alive.has(id) && this.state === "playing")) {
        field.carried.delete(id);
        continue;
      }
      const dx = p[0] - c[0];
      const dz = p[2] - c[2];
      if (now >= until || ending) {
        // Flung out, away from the funnel and up.
        field.carried.delete(id);
        const len = Math.hypot(dx, dz) || 1;
        const v: Vec3 = [(dx / len) * 12 + d[0] * 6, 9, (dz / len) * 12 + d[2] * 6];
        if (target) this.knock(target, v[0], v[2], v[1], 0.35);
        else this.monsters.shove(id, v, 0.35);
        continue;
      }
      const a = Math.atan2(dz, dx) + 0.55; // a step around the funnel
      const want: Vec3 = [c[0] + Math.cos(a) * 1.4, c[1] + 3.2, c[2] + Math.sin(a) * 1.4];
      const v: Vec3 = [(want[0] - p[0]) * 8 + d[0] * TORNADO.speed, Math.max(0, (want[1] - p[1]) * 4), (want[2] - p[2]) * 8 + d[2] * TORNADO.speed];
      if (target) this.knock(target, v[0], v[2], v[1], 0.12);
      else this.monsters.shove(id, v, 0.12);
    }
  }

  // Divine Smite lands: enemies in the circle are hit and slowed.
  private smite(field: Field, owner: Player | null, now: number): void {
    for (const target of this.players.values()) {
      if (target === owner || !this.alive.has(target.conn.id) || this.allies(owner, target) || !inField(field, target.p, now) || this.shielded(target.p, now)) continue;
      if (this.state === "playing") this.damage(target, SMITE.damage, owner, field.p, "was smitten");
      if (!this.unstoppable(target, now)) {
        const tf = this.fighters.get(target.conn.id);
        if (tf) tf.slowedUntil = now + SMITE.slowMs;
        this.broadcast({ t: "slowed", id: target.conn.id, ms: SMITE.slowMs });
      }
    }
    for (const m of this.bodies()) if (Math.hypot(m.p[0] - field.p[0], m.p[2] - field.p[2]) <= field.r + m.radius && !this.shielded(m.p, now)) this.hitMonster(m.id, SMITE.damage, owner);
  }

  private breakDecoy(id: number): void {
    const decoy = this.decoys.get(id);
    if (!decoy) return;
    this.decoys.delete(id);
    this.broadcast({ t: "effect", id: decoy.owner, kind: "blink", ms: 0, from: decoy.p }); // a puff where it was
    this.broadcastDecoys(Date.now());
  }

  private broadcastDecoys(now: number): void {
    this.lastDecoyBroadcast = now;
    this.broadcast({ t: "decoys", list: [...this.decoys.values()].map(({ id, owner, p, ry }) => ({ id, owner, p: [cm(p[0]), cm(p[1]), cm(p[2])] as Vec3, ry: cm(ry) })), time: now });
  }

  // Where your aim meets something you could stand on, within CONJURE_RANGE.
  private aimedFloor(player: Player, d: Vec3, range = CONJURE_RANGE): Vec3 | null {
    const from = eye(player.p);
    const end: Vec3 = [from[0] + d[0] * range, from[1] + d[1] * range, from[2] + d[2] * range];
    const t = segmentHitsLevel(from, end, this.allBoxes(), 0.05);
    // Hitting a wall: come back a little, so it goes in front of it.
    const dist = t === null ? range : Math.max(0, t * range - 0.5);
    const at: Vec3 = [from[0] + d[0] * dist, from[1] + d[1] * dist, from[2] + d[2] * dist];
    const floor = floorBelow(at[0], at[2], at[1] + 0.2, this.allBoxes());
    return floor === null ? null : [at[0], floor, at[2]];
  }

  // Where an area spell aimed at enemies lands: under the first enemy (or
  // monster) your aim passes close to, else where your aim meets the ground.
  // (Aim used to go straight through people, so aiming at someone's chest put
  // the spot far behind them.)
  private strikeSpot(player: Player, d: Vec3, range: number, at?: Vec3, groundToo = true): Vec3 | null {
    const from = eye(player.p);
    const end: Vec3 = [from[0] + d[0] * range, from[1] + d[1] * range, from[2] + d[2] * range];
    const boxes = this.allBoxes();
    let bestT = segmentHitsLevel(from, end, boxes, 0.05) ?? 1;
    let under: Vec3 | null = null;
    const target = this.aimedPlayer(player, d, range);
    if (target && !this.unseen(target.conn.id)) {
      bestT = this.aimHits(from, end, target, 0.7) ?? bestT;
      under = target.p;
    }
    for (const m of this.monsters.bodies()) {
      if (this.monsters.ownerOf(m.id) === player.conn.id) continue;
      const t = segmentHitsCapsule(from, end, m.p, Math.max(0, m.height - m.radius), m.radius, 0.7);
      if (t !== null && t < bestT) {
        bestT = t;
        under = m.p;
      }
    }
    // Else the ground under your crosshair (the client says where that is;
    // the reach is checked from where we have you). Bots don't send one.
    if (!under) return groundToo ? (at && groundTarget(from, at, range, boxes)) || this.aimedFloor(player, d, range) : null;
    return [under[0], this.feet(under), under[2]];
  }

  // The ground under a point `range` meters ahead along your aim (flat), or
  // null if there's nothing under it (the void).
  private groundAhead(player: Player, d: Vec3, range: number): Vec3 | null {
    const flat = norm2(d);
    const x = player.p[0] + flat[0] * range;
    const z = player.p[2] + flat[1] * range;
    const floor = floorBelow(x, z, player.p[1] + 20, this.allBoxes());
    return floor === null ? null : [x, floor, z];
  }

  // Where a ground-aimed area spell (Pit to Hell, Black Hole...) lands, or
  // why it can't. Crosshair on something past its reach: only an enemy in
  // reach along the way counts; it used to land short, wherever the ground
  // happened to be (even the floor under the void). Aiming at the sky still drops
  // it on the ground at the end of your aim.
  private areaSpot(player: Player, d: Vec3, range: number, at?: Vec3): Vec3 | string {
    const from = eye(player.p);
    const dist = at ? Math.hypot(at[0] - from[0], at[1] - from[1], at[2] - from[2]) : 0;
    if (dist > range + 1 && dist < SKY_AIM) return this.strikeSpot(player, d, range, undefined, false) ?? `Out of range (${range} m).`;
    const spot = this.strikeSpot(player, d, range, at) ?? this.groundAhead(player, d, range);
    // The floor under the void isn't ground you can aim at.
    const sunk = spot && (this.level.pits ?? []).some((pit) => pit.kind === "void" && Math.abs(spot[0] - pit.pos[0]) < pit.size[0] / 2 && Math.abs(spot[2] - pit.pos[2]) < pit.size[1] / 2 && spot[1] <= pit.pos[1] + 0.05);
    return spot && !sunk ? spot : "No ground there.";
  }

  private conjure(box: Box, ms: number, now: number): void {
    const id = nextConjureId++;
    this.conjured.set(id, { box, until: now + ms });
    this.boxCache = null;
    navGridIfBuilt(this.level)?.addObstacle(id, box); // (no bots yet: no map to update)
    for (const bot of this.bots.values()) bot.replan();
    this.broadcast({ t: "conjure", id, box, ms });
  }

  private unconjure(id: number): void {
    if (!this.conjured.delete(id)) return;
    this.boxCache = null;
    navGridIfBuilt(this.level)?.removeObstacle(id);
    this.broadcast({ t: "unconjure", id });
  }

  private clearConjured(): void {
    for (const id of [...this.conjured.keys()]) this.unconjure(id);
    navGridIfBuilt(this.level)?.clearObstacles();
  }

  // A charging Knight hits the first enemy along their path.
  private chargeInto(player: Player, from: Vec3, to: Vec3, now: number): void {
    const f = this.fighters.get(player.conn.id);
    if (!f || now > f.chargeUntil) return;
    // Everyone along the way, once each: hit, shoved aside, slowed.
    const hits: number[] = [];
    const blockedIds: number[] = [];
    for (const target of this.players.values()) {
      if (target === player || !this.alive.has(target.conn.id) || f.chargeHits.has(target.conn.id)) continue;
      if (this.allies(player, target)) continue;
      // Closest point on this move to the target (flat), and roughly level.
      const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
      const len2 = dx * dx + dz * dz || 1;
      const k = Math.max(0, Math.min(1, ((target.p[0] - from[0]) * dx + (target.p[2] - from[2]) * dz) / len2));
      const near = Math.hypot(from[0] + dx * k - target.p[0], from[2] + dz * k - target.p[2]);
      if (near > 1.5 || Math.abs(target.p[1] - to[1]) > 1.5) continue;
      f.chargeHits.add(target.conn.id);
      hits.push(target.conn.id);
      if (this.damage(target, f.chargeDamage, player, from)) blockedIds.push(target.conn.id);
      if (f.chargeKnocks && !this.unstoppable(target, now)) {
        // Thrown to whichever side of the Knight's path they were on.
        const len = Math.hypot(dx, dz) || 1;
        const side = Math.sign((target.p[0] - from[0]) * -dz / len + (target.p[2] - from[2]) * dx / len) || 1;
        this.knock(target, (-dz / len) * side * CHARGE_KNOCK + (dx / len) * 6, (dx / len) * side * CHARGE_KNOCK + (dz / len) * 6, 5, 0.3);
        const tf = this.fighters.get(target.conn.id);
        if (tf) tf.slowedUntil = now + CHARGE_SLOW_MS;
        this.broadcast({ t: "slowed", id: target.conn.id, ms: CHARGE_SLOW_MS });
      }
    }
    // Monsters and a boss in the way take it too.
    for (const m of this.bodies()) {
      if (f.chargeHits.has(m.id) || Math.hypot(m.p[0] - to[0], m.p[2] - to[2]) > 1.5 + m.radius) continue;
      f.chargeHits.add(m.id);
      hits.push(m.id);
      this.hitMonster(m.id, f.chargeDamage, player);
    }
    if (hits.length) this.broadcast({ t: "melee", id: player.conn.id, weapon: "sword", hits, blocked: blockedIds, backstabs: [] });
  }

  // A fortified Knight can't be slowed or shoved.
  private unstoppable(player: Player, now = Date.now()): boolean {
    const f = this.fighters.get(player.conn.id);
    return !!f && (now < f.fortifyUntil || now < f.ascendUntil);
  }

  // ---- Falling and stomping ----

  // Watches each player's height from their moves: a drop starts when they
  // begin moving down, and ends when they stop. Then: fall damage, unless
  // they landed on someone.
  private trackFall(player: Player, from: Vec3, to: Vec3, now: number): void {
    const id = player.conn.id;
    if (player.broom) {
      this.falls.delete(id); // (diving at someone isn't falling on them)
      return;
    }
    const f = this.falls.get(id);
    const dt = f ? Math.max(0.02, (now - f.lastMove) / 1000) : 0.05;
    const vy = (to[1] - from[1]) / dt;
    if (to[1] < from[1] - 0.02) {
      // Going down.
      const fall = f && f.peak >= from[1] ? f : { peak: from[1], speed: 0, lastMove: now, lastY: to[1], stomped: false };
      fall.speed = Math.max(fall.speed, -vy);
      fall.lastMove = now;
      fall.lastY = to[1];
      this.falls.set(id, fall);
      if (!fall.stomped && fall.speed >= STOMP_SPEED && this.stomp(player, from, to, fall.peak - to[1])) fall.stomped = true;
      return;
    }
    // Stopped going down: landed. (Falling doesn't hurt; only landing on
    // someone does, to them.)
    if (f) this.falls.delete(id);
  }

  // Did this bit of falling land on someone's head? Hurts them, not you.
  private stomp(lander: Player, from: Vec3, to: Vec3, drop: number): boolean {
    const feetFrom = from[1] - 0.9;
    const feetTo = to[1] - 0.9;
    for (const victim of this.players.values()) {
      if (victim === lander || !this.alive.has(victim.conn.id)) continue;
      const head = victim.p[1] + 0.9;
      if (Math.hypot(to[0] - victim.p[0], to[2] - victim.p[2]) > 0.9) continue;
      if (feetFrom < head - 0.2 || feetTo > head + 0.3) continue;
      this.damage(victim, STOMP_DAMAGE + Math.round(Math.min(drop, 10) * STOMP_PER_METER), lander); // no source: shields don't help
      lander.conn.send({ t: "bounce" });
      this.broadcast({ t: "announce", text: `${lander.conn.name} landed on ${victim.conn.name}!` });
      return true;
    }
    return false;
  }

  // Returns false (leaving it for someone else) if it would do nothing.
  private usePickup(player: Player, kind: PickupKind): boolean {
    const id = player.conn.id;
    const f = this.fighters.get(id);
    if (!f) return false;
    if (isPowerup(kind)) {
      // One in your pocket at a time (bots leave them for the humans).
      if (f.held || player.conn.isBot) return false;
      f.held = kind;
      player.conn.send({ t: "held", kind });
      return true;
    }
    if (kind === "tome") {
      if (f.fireball >= MAX_FIREBALL_CHARGES) return false;
      f.fireball = Math.min(MAX_FIREBALL_CHARGES, f.fireball + TOME_CHARGES);
      player.conn.send({ t: "charges", fireball: f.fireball });
      return true;
    }
    if (kind === "potion") {
      if (f.hp >= f.maxHp) return false;
      f.hp = Math.min(f.maxHp, f.hp + POTION_HEAL);
    } else {
      if (f.shield >= MAX_SHIELD) return false;
      f.shield = Math.min(MAX_SHIELD, f.shield + WARD_SHIELD);
    }
    this.broadcast({ t: "health", id, hp: f.hp, max: f.maxHp, shield: f.shield });
    return true;
  }

  // F: use the powerup you're carrying. Each works once.
  private usePowerup(player: Player): void {
    const now = Date.now();
    const f = this.fighters.get(player.conn.id);
    if (!this.canAct(player, f) || !f.held) return;
    const kind = f.held;
    const id = player.conn.id;
    f.held = null;
    player.conn.send({ t: "held", kind: null });
    const ms = POWERUPS[kind].ms;
    switch (kind) {
      case "haste":
        // The player speeds themselves up; let the extra distance through.
        player.moveCheck.grant(this.topSpeed * CLASSES[f.cls].speed * (POWERUPS.haste.speed - 1) * (ms / 1000) + 3);
        break;
      case "quadjump":
        // Four jumps' worth of climb at once (a jump rises ~1.2 m).
        player.moveCheck.grantUp(POWERUPS.quadjump.jumps * 1.3 + 1);
        break;
      case "cloak":
        f.stealthUntil = now + ms;
        this.broadcast({ t: "effect", id, kind: "stealth", ms });
        return;
      case "fury":
        f.furyUntil = now + ms;
        break;
    }
    this.broadcast({ t: "effect", id, kind, ms });
  }

  // ---- Arena features (Phase 16) ----

  // Lava or the void: out of the round (between rounds, just back to a spawn).
  protected override onPit(player: Player, pit: Pit): void {
    const id = player.conn.id;
    if (this.level.air) return this.intoClouds(player);
    if (pit.kind === "lava") return this.burn(player, pit);
    if (this.state === "playing" && this.alive.has(id) && !player.conn.isAdmin) {
      this.damage(player, 9999, null, undefined, "was swallowed by the void");
    }
    this.falls.delete(id);
    this.teleport(player, this.spawnPoint());
  }

  // Off your broom over a map without ground: it hurts, and you're back on the
  // nearest isle (getting knocked off shouldn't be the end by itself).
  private intoClouds(player: Player): void {
    const id = player.conn.id;
    if (this.state === "playing" && this.alive.has(id)) this.damage(player, CLOUD_FALL, null, undefined, "fell through the clouds");
    if (this.state === "playing" && this.alive.has(id) && !player.conn.isBot) player.conn.send({ t: "announce", text: "You fell into the clouds! Press B in the air to get back on your broom." });
    this.falls.delete(id);
    const off = (p: Vec3) => Math.hypot(p[0] - player.p[0], p[2] - player.p[2]);
    this.teleport(player, (this.level.spawnPoints ?? [this.level.spawn]).reduce((a, b) => (off(b) < off(a) ? b : a)));
  }

  // Lava burns (LAVA_BURN every LAVA_EVERY_MS while you're in it) and
  // throws you up and out toward the nearest edge; it doesn't kill outright.
  private burnReady = new Map<number, number>();
  private burn(player: Player, pit: Pit): void {
    const id = player.conn.id;
    const now = Date.now();
    if (now < (this.burnReady.get(id) ?? 0)) return;
    this.burnReady.set(id, now + LAVA_EVERY_MS);
    if (this.state === "playing" && this.alive.has(id)) this.damage(player, LAVA_BURN, null, pit.pos, "burned up in the lava");
    if (!this.alive.has(id) && this.state === "playing") return;
    // Out over the nearest edge of the pool.
    const dx = player.p[0] - pit.pos[0];
    const dz = player.p[2] - pit.pos[2];
    const toX = pit.size[0] / 2 - Math.abs(dx);
    const toZ = pit.size[1] / 2 - Math.abs(dz);
    const [ux, uz] = toX < toZ ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dz) || 1];
    const reach = Math.min(toX, toZ) + 1.5;
    this.knock(player, ux * reach * 2, uz * reach * 2, 7, 0.5);
    this.broadcast({ t: "effect", id, kind: "burn", ms: 0 });
  }

  protected override onJumpPad(player: Player, now: number): void {
    this.padGrace.set(player.conn.id, now + 5000);
    this.falls.delete(player.conn.id);
  }

  // ---- Bots ----

  protected createBot(peer: BotPeer): RoyaleBot {
    return new RoyaleBot(peer, navGridFor(this.level), () => this.allBoxes(), this.bots.size);
  }

  protected runBot(bot: RoyaleBot, me: Player, now: number, dt: number): void {
    // Thrown: the server flies it (like a monster), and it can't act.
    const push = this.botPush.get(me.conn.id);
    if (push && this.level.air) {
      // No ground to land on: it falls, until it has caught itself.
      push.v[1] -= GRAVITY * dt;
      const to: Vec3 = [me.p[0] + push.v[0] * dt, me.p[1] + push.v[1] * dt, me.p[2] + push.v[2] * dt];
      const open = clearFor(me.p, to, this.allBoxes()) === 1;
      if (now >= push.until) this.botPush.delete(me.conn.id);
      this.moveBot(me, open ? to : me.p, me.ry, now, { air: open });
      if (me.p[1] < this.level.air.low) {
        this.botPush.delete(me.conn.id);
        this.intoClouds(me);
      }
      return;
    }
    if (push) {
      const grid = navGridFor(this.level);
      const nx = me.p[0] + push.v[0] * dt;
      const nz = me.p[2] + push.v[2] * dt;
      // (Lava and the void aren't on the walking map, but you can be thrown in.)
      const pit = (this.level.pits ?? []).find((pt) => Math.abs(nx - pt.pos[0]) < pt.size[0] / 2 && Math.abs(nz - pt.pos[2]) < pt.size[1] / 2);
      const ok = grid.isWalkable(nx, nz) || !!pit;
      push.v[1] -= GRAVITY * dt;
      const mapFloor = grid.floorAt(ok ? nx : me.p[0], ok ? nz : me.p[2]);
      const floor = pit && Number.isNaN(mapFloor) ? pit.pos[1] : mapFloor;
      const ground = (Number.isNaN(floor) ? me.p[1] - 0.95 : floor) + 0.95;
      const y = Math.max(ground, me.p[1] + push.v[1] * dt);
      if (now >= push.until && y <= ground + 0.01) this.botPush.delete(me.conn.id);
      this.moveBot(me, ok ? [nx, y, nz] : [me.p[0], y, me.p[2]], me.ry, now, { air: y > ground + 0.05 });
      // Thrown into lava or the void (bots never walk into them themselves).
      const into = (this.level.pits ?? []).find((pt) => inPit(me.p, pt));
      if (into) this.onPit(me, into);
      return;
    }
    const f = this.fighters.get(me.conn.id);
    // Frozen on its broom: it drops, like anyone would.
    if (bot.broom && now < (f?.frozenUntil ?? 0)) {
      this.botPush.set(me.conn.id, { v: [0, 0, 0], until: this.level.air ? (f?.frozenUntil ?? now) : now });
      return;
    }
    const action = bot.think({
      now,
      dt,
      me,
      fighting: this.state === "playing" && this.alive.has(me.conn.id),
      practice: this.state === "waiting" || this.state === "ended",
      enemies: this.botEnemies(me, now),
      hp: f?.hp ?? MAX_HEALTH,
      maxHp: f?.maxHp ?? MAX_HEALTH,
      hand: f?.hand ?? "main",
      fireballs: f?.fireball ?? 0,
      slowed: (f?.slowedUntil ?? 0) > now,
      circles: this.safeCircles(now),
      pickups: this.botPickups(),
      objective: this.botObjective(me),
      brooms: this.riding,
      sky: flightRoom(this.level),
    });
    // Inverted (a bot has no screen to turn upside down): it walks the wrong
    // way and its aim goes wild, like a person fighting their own controls.
    const inverted = now < (f?.invertedUntil ?? 0);
    if (inverted) {
      const grid = navGridFor(this.level);
      const [bx, bz] = [2 * me.p[0] - action.p[0], 2 * me.p[2] - action.p[2]];
      const floor = grid.isWalkable(bx, bz) ? grid.floorAt(bx, bz) : NaN;
      action.p = Number.isNaN(floor) || bot.broom ? me.p : [bx, floor + 0.95, bz];
      const wild = (d: Vec3): Vec3 => {
        const a = (Math.random() - 0.5) * 1.6; // up to ~45 degrees off
        return [d[0] * Math.cos(a) - d[2] * Math.sin(a), d[1], d[0] * Math.sin(a) + d[2] * Math.cos(a)];
      };
      if (action.cast) action.cast = { ...action.cast, d: wild(action.cast.d) };
      if (action.attack) action.attack = wild(action.attack);
      action.ability = null;
    }
    if (now >= (f?.frozenUntil ?? 0)) this.moveBot(me, action.p, action.ry, now, bot); // (frozen bots stay put)
    if (action.hand) this.setHand(me, action.hand);
    if (action.cast) this.cast(me, { ...action.cast, o: eye(me.p), seq: 0 });
    if (action.attack) this.attack(me, eye(me.p), action.attack, 0);
    if (action.ability) this.ability(me, action.ability.slot, action.ability.d);
  }

  // What's lying around, for a bot.
  protected botPickups(): PickupInfo[] {
    return this.pickupList();
  }

  // A job for a bot besides fighting (CtfRoom: the flags). Default: none.
  protected botObjective(_me: Player): { p: Vec3; urgent: boolean } | null {
    return null;
  }

  // Who a bot fights: other fighters, and monsters that come close.
  protected botEnemies(me: Player, now: number): Player[] {
    return [
      ...[...this.players.values()].filter((p) => p !== me && this.canBeHit(p.conn.id) && !this.unseen(p.conn.id, now) && !this.allies(me, p)),
      ...this.bodies()
        .filter((m) => Math.hypot(m.p[0] - me.p[0], m.p[2] - me.p[2]) < 14)
        .map((m) => bodyAsEnemy(m)),
    ];
  }
}

// Bots aim at players; a monster or boss is given to them in the same shape.
export const bodyAsEnemy = (m: Body): Player => ({ conn: { id: m.id }, p: m.p, ry: 0 }) as unknown as Player;

const round1 = (n: number) => Math.round(n * 10) / 10;
const cm = (n: number) => Math.round(n * 100) / 100;
// A direction's flat (x, z) part, normalized.
const norm2 = (d: Vec3): [number, number] => {
  const l = Math.hypot(d[0], d[2]) || 1;
  return [d[0] / l, d[2] / l];
};
