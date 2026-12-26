// Trials VII to IX, the Chamber of Secrets and (with more to it: VaultRoom.ts) the Warden's Vault: a boss fight played with the battle royale's classes. Everything
// about fighting (classes, weapons, abilities, health, pickups, falls, the
// wolves it summons) is RoyaleRoom's; this room turns off what doesn't
// belong (players hurting each other, the storm, the arena vote) and adds
// the Storm Tyrant (bosses/Boss.ts) as one more body attacks can hit.
//
// A round is an attempt: a short countdown, then the fight. It ends when the
// Tyrant falls (everyone still standing clears the trial: a best time,
// first-clear XP, Chapter VII) or when everyone is down (try again). You can
// fight alone, or bring friends; bots added from the Esc panel fight on your
// side. The Tyrant has more health the more of you there are.

import { DECOY_ID_BASE } from "../../../shared/src/abilities.ts";
import { BOSS_BODY_ID, BOSSES } from "../../../shared/src/bosses.ts";
import type { Level } from "../../../shared/src/levels/types.ts";
import type { ClientMsg } from "../../../shared/src/protocol.ts";
import type { RoomInfo } from "../../../shared/src/rooms.ts";
import { leaderboard, recordFinish } from "../accounts.ts";
import { Boss } from "../bosses/Boss.ts";
import { XP } from "../xp.ts";
import { formatTime } from "./ParkourRoom.ts";
import type { Player } from "./Room.ts";
import { navGridFor, SCALE } from "./RoundRoom.ts";
import { type Body, bodyAsEnemy, RoyaleRoom } from "./RoyaleRoom.ts";

const FIGHT_MS = 8 * 60_000 * SCALE; // time's up: the Tyrant wins
const RESULTS_MS = 9_000 * SCALE;

export class BossRoom extends RoyaleRoom {
  protected boss: Boss;
  private fightStarted = 0;
  protected won = false;
  private lastHit: { by: Player | null; id: number; now: number } | null = null;
  private lastBossStep = Date.now();
  private board: { name: string; time: number }[] = [];

  constructor(info: RoomInfo, level: Level) {
    super(info, level, null);
    this.stormOn = false;
    this.voting = false;
    const fight = level.bossFight;
    if (!fight) throw new Error(`${level.id} has no boss`);
    const arena = fight.arena ?? { min: [-1000, -50, -1000] as [number, number, number], max: [1000, 200, 1000] as [number, number, number] };
    this.boss = new Boss(fight.boss, arena, fight.home, {
      // Only during the fight, and only those still in it (admins too: they
      // can't be hurt, but can watch it fight).
      fighters: () => (this.state !== "playing" ? [] : [...this.players.values()].filter((p) => this.mayFight(p)).map((p) => ({ id: p.conn.id, p: p.p }))),
      hurt: (id, by, amount) => {
        const target = this.players.get(id);
        if (target) this.damage(target, amount, null, this.boss.target(BOSS_BODY_ID)?.p, `was struck down by ${by}`);
      },
      facing: (id) => {
        const target = this.players.get(id);
        return target && !target.conn.isBot ? target.ry : null;
      },
      shielded: (p) => this.shielded(p),
      pipes: fight.pipes,
      defeated: (ids) => this.victory(ids),
      broadcast: (msg) => this.broadcast(msg),
      crowd: () => this.crowd(),
      boxes: () => this.level.boxes,
      grid: () => navGridFor(this.level),
      summon: (kind, near, n) => {
        this.monsters.summon(kind, near, n);
        this.broadcast({ t: "monsters", list: this.monsters.list(), time: Date.now() });
      },
      summoned: () => this.monsters.wildCount,
    });
    this.refreshLeaderboard().catch((err) => console.error("[%s] leaderboard load failed:", this.name, err));
  }

  private async refreshLeaderboard(): Promise<void> {
    this.board = await leaderboard(this.name, 10);
  }

  // May they hurt the boss, and it them?
  protected mayFight(player: Player): boolean {
    return this.alive.has(player.conn.id);
  }

  // How many it's up against (left out: whoever is there as it wakes).
  protected crowd(): number | undefined {
    return undefined;
  }

  // Everyone here is on the same side, against the Tyrant.
  protected override allies(a: Player | null, b: Player): boolean {
    return !!a && a !== b;
  }

  // ---- Round cycle ----

  protected override minPlayers(): number {
    return 1;
  }

  protected override roundMs(): number {
    return FIGHT_MS;
  }

  protected override resultsMs(): number {
    return RESULTS_MS;
  }

  protected override onCountdown(): void {
    super.onCountdown();
    this.boss.reset();
    this.monsters.clearAll();
    this.won = false;
  }

  protected override onPlayStart(now: number): void {
    super.onPlayStart(now);
    this.fightStarted = now;
  }

  protected override playStartText(): string {
    return `${BOSSES[this.boss.kind].name} ${BOSSES[this.boss.kind].rises ?? "rises from its throne"}!`;
  }

  protected override isRoundOver(): boolean {
    return this.won || this.alive.size === 0;
  }

  protected override onRoundEnded(): void {
    super.onRoundEnded();
    this.monsters.clearAll();
    this.broadcast({ t: "monsters", list: [], time: Date.now() });
  }

  protected override results(): { title: string; lines: string[] } {
    const time = formatTime(Date.now() - this.fightStarted);
    if (this.won) {
      const standing = [...this.alive].map((id) => this.nameOf(id));
      return {
        title: `${BOSSES[this.boss.kind].name} has fallen! (${time})`,
        lines: [`Still standing: ${standing.join(", ") || "nobody"}`, "", "Best times:", ...this.board.map((e, i) => `${i + 1}. ${e.name} — ${formatTime(e.time)}`)],
      };
    }
    const { hp, max } = this.boss.health;
    return {
      title: `${BOSSES[this.boss.kind].name} stands. Try again!`,
      lines: [`It had ${Math.round((100 * hp) / Math.max(1, max))}% of its health left.`, `Tip: ${BOSSES[this.boss.kind].tip ?? "get out of the red circles."}`],
    };
  }

  // XP comes with the clear (see victory), like a trial's; nothing per round.
  protected override xpAwards(): { id: number; amount: number; reason: string }[] {
    return [];
  }

  // ---- The boss ----

  protected override onRoundTick(now: number): void {
    super.onRoundTick(now);
    const dt = Math.min(0.2, (now - this.lastBossStep) / 1000);
    this.lastBossStep = now;
    this.boss.step(now, dt);
  }

  protected override bodies(ago = 0): Body[] {
    const body = this.boss.target(BOSS_BODY_ID, ago);
    return body ? [...super.bodies(ago), body, ...this.boss.coils()] : super.bodies(ago);
  }

  // The Druid's beasts go for it too, once it's awake.
  protected override beastFoes(): Body[] {
    const body = this.state === "playing" && this.boss.fighting ? this.boss.target(BOSS_BODY_ID) : null;
    return body ? [body, ...this.boss.coils()] : [];
  }

  protected override hitOther(id: number, amount: number, by: Player | null): boolean {
    if (id < BOSS_BODY_ID) return false;
    // A blast that reaches several parts of a long one hurts it once.
    const now = Date.now();
    const last = this.lastHit;
    this.lastHit = { by, id, now };
    if (last && last.by === by && last.id !== id && now - last.now < 3) return true;
    if (this.state === "playing" && (!by || this.mayFight(by))) this.boss.hit(amount);
    return true;
  }

  // Bots are on your side: they fight the boss and its wolves, wherever they are.
  protected override botEnemies(): Player[] {
    // (Not a Rogue's copies: those are on your side too.)
    return this.bodies()
      .filter((b) => b.id < DECOY_ID_BASE || b.id >= DECOY_ID_BASE + 1_000_000)
      .map(bodyAsEnemy);
  }

  protected override onRoundMessage(player: Player, msg: ClientMsg): void {
    if (msg.t === "monsters") return; // only the Tyrant calls monsters here
    super.onRoundMessage(player, msg);
  }

  protected override onJoinedRound(player: Player): void {
    super.onJoinedRound(player);
    player.conn.send(this.boss.stateMsg());
    player.conn.send({ t: "leaderboard", entries: this.board });
  }

  // Everyone still standing clears the trial, like finishing a course: a
  // time, XP for the first clear (less after), and the chapter.
  protected victory(ids: number[]): void {
    this.won = true;
    const time = Date.now() - this.fightStarted;
    for (const id of ids) {
      const player = this.players.get(id);
      const account = player?.conn.account;
      if (!player || !account || account.isAdmin) continue;
      recordFinish(account.id, this.name, time)
        .then(async (record) => {
          player.conn.send({ t: "finish", time, best: record.best, newBest: record.newBest, firstClear: record.firstClear });
          const base = XP.parkourFirstClear[this.name] ?? XP.parkourDefault;
          if (record.firstClear) this.giveXp(player, base, `First clear: ${this.info.name}`);
          else this.giveXp(player, base * XP.parkourRepeatFraction + (record.newBest ? XP.parkourPersonalBest : 0), record.newBest ? "Beaten again, new best!" : "Beaten again");
          if (record.newBest) {
            await this.refreshLeaderboard();
            this.broadcast({ t: "leaderboard", entries: this.board });
          }
        })
        .catch((err) => console.error("[%s] saving the clear for %s failed:", this.name, account.username, err));
    }
  }
}
