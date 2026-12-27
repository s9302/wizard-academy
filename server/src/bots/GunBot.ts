// A bot in the gun arena: it finds its way, takes cover from the storm and
// picks targets like any battle royale bot, but it fights with guns. It fires in
// bursts, a little wide of the mark; keeps to the range its gun is good at;
// draws its other gun when the first is no use so close (or so far); throws a
// grenade now and then; and uses its class's special when it makes sense.

import type { Hand } from "../../../shared/src/classes.ts";
import { SPELLS } from "../../../shared/src/combat.ts";
import { EYE_HEIGHT } from "../../../shared/src/constants.ts";
import { type GunId, GUNS, SOLDIERS, type SoldierId } from "../../../shared/src/guns.ts";
import type { PickupInfo, Vec3 } from "../../../shared/src/protocol.ts";
import type { Player } from "../rooms/Room.ts";
import { flatDist, type Vec2 } from "./BotWalker.ts";
import { RoyaleBot, type RoyaleAction, type RoyaleView } from "./RoyaleBot.ts";

const STRAY = 0.034; // radians its aim is off, either way
const between = (a: number, b: number): number => a + Math.random() * (b - a);

export class GunBot extends RoyaleBot {
  // The room says what it is, and has in hand, before each turn.
  soldier: SoldierId = "assault";
  guns: [GunId, GunId] = ["m4", "m1911"];
  gun: GunId = "m4";
  blindUntil = 0;
  throwing: Vec3 | null = null; // it wants a grenade to go this way
  private burst = 0;
  private nadeAt = 0;

  // Hands off the trigger until then.
  hold(until: number): void {
    this.nextCastAt = Math.max(this.nextCastAt, until);
  }

  protected override pace(): number {
    return SOLDIERS[this.soldier].speed * GUNS[this.gun].move;
  }

  protected override get sight(): number {
    return GUNS[this.gun].scope ? 75 : GUNS[this.gun].kind === "Shotgun" ? 32 : 48;
  }

  protected override get closeUp(): boolean {
    return false;
  }

  // The first gun, unless it's no good from here.
  protected override wantedHand(_view: RoyaleView, dist: number): Hand {
    const { kind, range } = GUNS[this.guns[0]];
    if (kind === "Sniper rifle") return dist < 9 ? "backup" : "main";
    if (kind === "Launcher") return dist < 8 ? "backup" : "main";
    if (kind === "Shotgun" || kind === "Flamethrower") return dist > range * 0.8 ? "backup" : "main";
    return "main";
  }

  // How far off it likes them to be: no nearer than, no farther than.
  private get comfort(): [number, number] {
    switch (GUNS[this.gun].kind) {
      case "Sniper rifle": return [25, 60];
      case "Assault rifle":
      case "Machine gun": return [10, 28];
      case "Launcher": return [12, 30];
      case "Shotgun": return [2, 6];
      case "Flamethrower": return [2, 7];
      default: return [6, 16];
    }
  }

  protected override strafe(me: Player, target: Player, now: number): void {
    if (now >= this.strafeFlipAt) {
      this.strafeSide = -this.strafeSide;
      this.strafeFlipAt = now + between(800, 2200);
      this.path = [];
    }
    if (this.path.length && now < this.replanAt) return;
    const [dx, dz] = [target.p[0] - me.p[0], target.p[2] - me.p[2]];
    const d = Math.hypot(dx, dz) || 1;
    const [near, far] = this.comfort;
    const forward = d > far ? Math.min(6, d) : d < near ? -3 : 0;
    const side = 4 * this.strafeSide;
    const goal: Vec2 = [me.p[0] + (dx * forward - dz * side) / d, me.p[2] + (dz * forward + dx * side) / d];
    this.planTo(goal, now, 700);
  }

  protected override fight(view: RoyaleView, target: Player, from: Vec3, action: RoyaleAction): void {
    const { now } = view;
    if (now < this.blindUntil) return;
    const gun = GUNS[this.gun];
    const o: Vec3 = [from[0], from[1] + EYE_HEIGHT, from[2]];
    const dist = Math.hypot(flatDist(from, target.p), target.p[1] - from[1]);
    if (this.useSpecial(view, target, o, dist, action)) return;
    if (now >= this.nadeAt && dist > 9 && dist < 26) {
      this.nadeAt = now + between(9_000, 18_000);
      if (Math.random() < 0.7) {
        this.throwing = this.lob(o, target.p, SPELLS.frag.speed, SPELLS.frag.gravity!);
        this.nextCastAt = now + 700;
        return;
      }
    }
    if (now < this.nextCastAt || dist > gun.range * 0.95) return;
    // Bursts; a moment's rest between them.
    if (this.burst <= 0) this.burst = gun.auto ? Math.round(between(4, gun.kind === "Machine gun" ? 14 : 8)) : gun.burst ? 3 : Math.round(between(1, 3));
    this.burst -= 1;
    this.nextCastAt = now + gun.ms + (gun.auto || (gun.burst && this.burst) ? 0 : between(90, 260)) + (this.burst ? 0 : between(350, 950));
    if (gun.shoots) {
      const { speed, gravity } = SPELLS[gun.shoots];
      // (At their feet: near is good enough.)
      const v = this.seen.get(target.conn.id)?.v ?? [0, 0, 0];
      const t = dist / speed;
      action.attack = this.lob(o, [target.p[0] + v[0] * t * 0.7, target.p[1] - 0.6, target.p[2] + v[2] * t * 0.7], speed, gravity ?? 0);
      return;
    }
    action.attack = this.wide(aimAt(o, [target.p[0], target.p[1] + 0.2, target.p[2]]), gun.scope ? STRAY * 0.45 : STRAY);
  }

  private wide(d: Vec3, by: number): Vec3 {
    const yaw = Math.atan2(d[0], d[2]) + between(-by, by);
    const pitch = Math.asin(Math.max(-1, Math.min(1, d[1]))) + between(-by, by) * 0.6;
    return [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  }

  // Thrown so that it comes down there.
  private lob(o: Vec3, to: Vec3, speed: number, g: number): Vec3 {
    const x = Math.hypot(to[0] - o[0], to[2] - o[2]);
    const y = to[1] - o[1];
    const v2 = speed * speed;
    const root = v2 * v2 - g * (g * x * x + 2 * y * v2);
    const pitch = !g ? Math.atan2(y, x) : root < 0 || x < 0.01 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(root)) / (g * x));
    const yaw = Math.atan2(to[0] - o[0], to[2] - o[2]);
    return this.wide([Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], STRAY);
  }

  private useSpecial(view: RoyaleView, target: Player, o: Vec3, dist: number, action: RoyaleAction): boolean {
    if (view.now < this.abilityAt) return false;
    const { special } = SOLDIERS[this.soldier];
    const hurt = view.hp < view.maxHp * 0.55;
    const now = special === "airstrike" ? dist > 14 : special === "firewall" ? dist < 11 : special === "sprint" ? dist > 20 || hurt : hurt;
    if (!now) return false;
    this.abilityAt = view.now + between(5_000, 12_000);
    action.ability = { slot: 0, d: aimAt(o, [target.p[0], target.p[1] - 0.8, target.p[2]]) };
    return true;
  }

  // Healing when hurt, and armor.
  protected override wantedPickup(view: RoyaleView): PickupInfo | null {
    const near = view.pickups.filter((p) => (p.kind === "ward" || view.hp < view.maxHp * 0.7) && flatDist(view.me.p, p.p) < 25 && this.canReach(p.p));
    return near.sort((a, b) => flatDist(view.me.p, a.p) - flatDist(view.me.p, b.p))[0] ?? null;
  }
}

function aimAt(o: Vec3, to: Vec3): Vec3 {
  const d: Vec3 = [to[0] - o[0], to[1] - o[1], to[2] - o[2]];
  const l = Math.hypot(...d) || 1;
  return [d[0] / l, d[1] / l, d[2] / l];
}
