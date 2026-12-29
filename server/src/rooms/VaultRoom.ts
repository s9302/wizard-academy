// The Warden's Vault: four trials in a row, and then the Hollow Magister. A
// boss fight (BossRoom) with a way to go first; what each room asks is in
// shared levels/vaultRules.ts.
//
// Everyone here is in it together: a door opens for all, once its room is
// beaten. The doors are solid in everybody's own game; the server makes sure
// nobody gets past a closed one. Whoever goes down is back in the same room a
// moment later; but in the fight with the Magister only once everybody's down
// (or he is), and then he starts over, not you.

import type { Box } from "../../../shared/src/levels/types.ts";
import { magisterEasy, teamUp } from "../../../shared/src/bosses.ts";
import { inZone, type Level } from "../../../shared/src/levels/types.ts";
import { birdAt, BIRDS, BRIARS, DOOR_HIGH, DOOR_WIDE, EXTRA_PAWNS, LAST_STAGE, squareOf, THRONE_ROOM, VAULT_DOORS, VAULT_ENTRY, VAULT_ROOMS, type VaultState, VIALS, WAVES } from "../../../shared/src/levels/vaultRules.ts";
import type { ClientMsg, Vec3 } from "../../../shared/src/protocol.ts";
import type { RoomInfo } from "../../../shared/src/rooms.ts";
import { BossRoom } from "./BossRoom.ts";
import type { Player } from "./Room.ts";
import { SCALE } from "./RoundRoom.ts";
import { type Riddle, riddle } from "./vials.ts";

const RUN_MS = 30 * 60_000 * SCALE;
const BACK_MS = 4_000;
const DO_MS = 700; // between two grabs, or two sips
const LAG_S = 0.35; // where a bird was, for someone with a slow connection
const PECK = 5;
const VENOM = 40;

export class VaultRoom extends BossRoom {
  private trial = 0;
  private wave = 0; // of the chessmen: 0 = they haven't noticed you
  private vials: Riddle = riddle();
  private backAt = new Map<number, number>();
  private didAt = new Map<number, number>();
  private fought = new Set<number>(); // stood in the Magister's room during this run
  private lastSent = "";
  private doors: Box[] = VAULT_DOORS.map((z) => ({ pos: [0, DOOR_HIGH / 2, z], size: [DOOR_WIDE, DOOR_HIGH, 0.5], color: "#4c9a86" }));
  private walls: { of: Box[]; stage: number; boxes: Box[] } | null = null;

  constructor(info: RoomInfo, level: Level) {
    super(info, level);
  }

  // ---- The doors ----

  // (A closed one stops spells too.)
  protected override allBoxes(): Box[] {
    const of = super.allBoxes();
    if (this.walls?.of !== of || this.walls.stage !== this.trial) this.walls = { of, stage: this.trial, boxes: [...of, ...this.doors.slice(this.trial)] };
    return this.walls.boxes;
  }

  protected override onPlayerMoved(player: Player, from: Vec3, to: Vec3, now: number): void {
    const shut = VAULT_DOORS[this.trial];
    if (shut !== undefined && to[2] < shut - 0.5 && !player.conn.isAdmin) {
      this.teleport(player, this.entry());
      return;
    }
    super.onPlayerMoved(player, from, to, now);
    if (this.state === "playing" && this.trial === LAST_STAGE && this.mayFight(player)) this.fought.add(player.conn.id);
  }

  private entry(): Vec3 {
    const [x, y, z] = VAULT_ENTRY[Math.min(this.trial, LAST_STAGE)];
    return [x + (Math.random() - 0.5) * 2.4, y, z + (Math.random() - 0.5) * 0.8];
  }

  protected override spawnPoint(): Vec3 {
    return this.trial ? this.entry() : super.spawnPoint();
  }

  // ---- The run ----

  protected override roundMs(): number {
    return RUN_MS;
  }

  protected override beforeCountdown(): void {
    super.beforeCountdown();
    this.trial = this.wave = 0;
    this.vials = riddle();
    this.backAt.clear();
    this.fought.clear();
  }

  protected override onCountdown(): void {
    super.onCountdown();
    this.tell(true);
  }

  protected override onPlayStart(now: number): void {
    super.onPlayStart(now);
    this.begin();
  }

  protected override playStartText(): string {
    return "The way back has closed. Five rooms to go.";
  }

  // Falling isn't the end here: only winning is, or the time.
  protected override isRoundOver(): boolean {
    return this.won;
  }

  protected override results(): { title: string; lines: string[] } {
    if (this.won) return super.results();
    const room = VAULT_ROOMS[this.trial];
    return { title: "The Vault stays shut. Try again!", lines: [`You got as far as ${room.name.replace(/^The /, "the ")}.`, room.task + "."] };
  }

  private begin(): void {
    const tough = this.tough();
    if (this.trial === 0) for (const p of BRIARS) this.monsters.place("briar", p, Math.PI, tough);
    this.tell(true);
    this.sendMonsters();
  }

  // The more of you there are, the more they take, and the harder they hit.
  private tough(): { hp: number; damage: number } {
    return teamUp(this.crowd(), true);
  }

  private open(text: string): void {
    this.trial += 1;
    this.wave = 0;
    this.monsters.reset();
    this.broadcast({ t: "announce", text });
    // Everybody's back, and gets their breath.
    for (const id of this.backAt.keys()) this.backAt.set(id, 0);
    for (const id of this.alive) {
      const p = this.players.get(id);
      if (p) this.heal(p, 50);
    }
    this.begin();
  }

  protected override onRoundTick(now: number): void {
    super.onRoundTick(now);
    if (this.state !== "playing" || this.won) return;
    if (this.trial === 0 && this.monsters.wildCount === 0) this.open("The briars wither, and let you through.");
    else if (this.trial === 2) this.chess();
    this.bringBack(now);
    this.tell();
  }

  // The chessmen wait until somebody steps in.
  private chess(): void {
    if (this.wave && this.monsters.wildCount) return;
    const [, , , front] = VAULT_ROOMS[2].area;
    if (!this.wave && ![...this.alive].some((id) => (this.players.get(id)?.p[2] ?? Infinity) < front - 2)) return;
    if (this.wave >= WAVES.length) return this.open("Checkmate. The ivory king is dust, and the door opens.");
    const tough = this.tough();
    for (const [kind, file, rank] of WAVES[this.wave]) this.monsters.place(kind, squareOf(file, rank), Math.PI, tough);
    for (const [file, rank] of EXTRA_PAWNS.slice(0, this.crowd() - 1)) this.monsters.place("pawn", squareOf(file, rank), Math.PI, tough);
    this.wave += 1;
    this.broadcast({ t: "announce", text: ["The pawns step forward.", "Knights and bishops!", "The rooks, and the queen!", "Their king comes himself. Finish it!"][this.wave - 1] });
    this.sendMonsters();
  }

  private sendMonsters(): void {
    this.broadcast({ t: "monsters", list: this.monsters.list(), time: Date.now() });
  }

  // ---- Going down, and coming back ----

  protected override onEliminated(target: Player, attacker: Player | null): void {
    super.onEliminated(target, attacker);
    if (this.state === "playing") this.backAt.set(target.conn.id, Date.now() + BACK_MS);
  }

  private bringBack(now: number): void {
    // In his fight nobody comes back, unless he's the easier Magister for now.
    if (this.trial === LAST_STAGE && this.boss.fighting && !magisterEasy(now)) return;
    let any = false;
    for (const [id, at] of this.backAt) {
      if (now < at) continue;
      this.backAt.delete(id);
      const player = this.players.get(id);
      if (!player || this.alive.has(id)) continue;
      this.resetFighter(player);
      this.alive.add(id);
      this.inRound.add(id);
      this.teleport(player, this.entry(), 0);
      any = true;
    }
    if (any) this.broadcast({ t: "alive", ids: [...this.alive] });
  }

  protected override onJoinedRound(player: Player): void {
    super.onJoinedRound(player);
    // (Late: you're in with the others in a moment.)
    if (this.state === "playing") this.backAt.set(player.conn.id, Date.now() + 500);
    player.conn.send({ t: "vault", ...this.now() });
  }

  protected override onLeftRound(player: Player): void {
    super.onLeftRound(player);
    for (const m of [this.backAt, this.didAt, this.fought]) m.delete(player.conn.id);
  }

  // ---- The Magister ----

  // Only in his own room: from the doorway you can't touch each other.
  protected override mayFight(player: Player): boolean {
    return this.trial === LAST_STAGE && super.mayFight(player) && inZone(player.p, THRONE_ROOM);
  }

  protected override crowd(): number {
    return Math.max(1, this.inRound.size);
  }

  // Whoever fought him has done it, on their feet or not.
  protected override victory(ids: number[]): void {
    super.victory([...new Set([...ids, ...this.fought])]);
  }

  // ---- Birds and vials ----

  protected override onRoundMessage(player: Player, msg: ClientMsg): void {
    if (msg.t !== "vaultDo") return super.onRoundMessage(player, msg);
    const id = player.conn.id;
    const now = Date.now();
    if (this.state !== "playing" || !this.alive.has(id) || now < (this.didAt.get(id) ?? 0)) return;
    this.didAt.set(id, now + DO_MS);
    if (msg.do === "catch" && this.trial === 1) this.grab(player, msg.i, now / 1000);
    if (msg.do === "drink" && this.trial === 3) this.drink(player, msg.i);
  }

  private grab(player: Player, i: number, t: number): void {
    const near = Math.min(...[0, LAG_S / 2, LAG_S].map((s) => away(birdAt(i, t - s), player.p)));
    if (near > BIRDS.reach + 0.9) return;
    if (i === 0) return this.open(`${player.conn.name} has the key! The door opens.`);
    player.conn.send({ t: "announce", text: "Not that one. It pecks you, and it's gone." });
    this.damage(player, PECK, null, undefined, "was pecked to pieces");
  }

  private drink(player: Player, i: number): void {
    const at = VIALS.at[i];
    if (!at || away([at[0], player.p[1], at[2]], player.p) > VIALS.reach + 1) return;
    const { brews, vials } = this.vials;
    const say = (text: string) => player.conn.send({ t: "announce", text });
    if (brews[i] === "pass") return this.open(`${player.conn.name} drank the ${vials[i]} vial, and the cold fire goes out!`);
    if (brews[i] === "water") return say("Water. Only water.");
    if (brews[i] === "heal") {
      say("Warm, like soup. You feel a lot better.");
      return this.heal(player, 500);
    }
    // (So trying them all one by one doesn't get you far.)
    this.vials = riddle();
    say("Venom! And the vials change places.");
    this.tell(true);
    this.damage(player, VENOM, null, undefined, "drank from the wrong vial");
  }

  // ---- Telling everyone ----

  private now(): VaultState {
    const left = this.state === "playing" && this.trial < LAST_STAGE ? this.monsters.wildCount : 0;
    return { stage: this.trial, left, wave: this.wave, vials: this.vials.vials, clues: this.trial === 3 ? this.vials.clues : [] };
  }

  private tell(force = false): void {
    const now = this.now();
    const key = JSON.stringify(now);
    if (!force && key === this.lastSent) return;
    this.lastSent = key;
    this.broadcast({ t: "vault", ...now });
  }

  // ---- Bots ----

  // They go where people go (and leave the thinking to them).
  protected override botObjective(me: Player): { p: Vec3; urgent: boolean } | null {
    let best: Player | null = null;
    for (const p of this.players.values()) {
      if (p.conn.isBot || !this.alive.has(p.conn.id)) continue;
      if (!best || away(p.p, me.p) < away(best.p, me.p)) best = p;
    }
    return best && away(best.p, me.p) > 4 ? { p: best.p, urgent: false } : null;
  }
}

const away = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
