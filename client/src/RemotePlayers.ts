// Other players, drawn smoothly from 20-per-second network updates.
//
// Game-dev note: updates arrive every ~50 ms but we draw 60+ frames a second.
// Snapping avatars to each update would look jerky, so we deliberately draw
// everyone VIEW_DELAY_MS in the past. That way we almost always have one
// update just before and one just after the moment we're drawing, and can
// follow a smooth curve between them ("entity interpolation"; see Track).

import * as THREE from "three";
import { PLAYER_HALF_HEIGHT, PLAYER_RADIUS, VIEW_DELAY_MS } from "../../shared/src/constants.ts";
import { MANEUVER_MS, type ManeuverKind, type PlayerInfo, type Vec3 } from "../../shared/src/protocol.ts";
import { segmentHitsCapsule } from "../../shared/src/levels/geometry.ts";
import { AFLOAT, depthAt, depthFor, type Ladder, type Mere, onLadder } from "../../shared/src/levels/types.ts";
import type { Look } from "../../shared/src/unlocks.ts";
import type { Held } from "./motion/clips.ts";
import {
  animateAvatar,
  setAvatarBroom,
  type AvatarStatus,
  chillAvatar,
  glowAvatar,
  createAvatar,
  dieAvatar,
  disguiseAvatar,
  isDead,
  reviveAvatar,
  disposeAvatar,
  emoteAvatar,
  holdAvatar,
  isHeld,
  feelAvatar,
  flashAvatar,
  setAvatarHealth,
  setAvatarLook,
  setAvatarStatus,
  setAvatarWeapon,
  swingAvatar,
} from "./Avatar.ts";
import type { Ground } from "./motion/avatarMotion.ts";
import type { EmoteId } from "../../shared/src/emotes.ts";
import type { Feeling } from "./motion/face.ts";
import { splash, stroke } from "./levels/waterFx.ts";
import { Track } from "./motion/Track.ts";
import type { ServerClock } from "./ServerClock.ts";
import { clamp, wrap } from "./motion/ease.ts";

// What a player is doing, sent along with where they are.
export type Doing = { crouch: boolean; broom: boolean; air: boolean; ladder: boolean; pitch: number; size?: number; maneuver?: { kind: ManeuverKind; start: number } };
const STANDING: Doing = { crouch: false, broom: false, air: false, ladder: false, pitch: 0 };

type Remote = {
  name: string;
  info: PlayerInfo; // for copies of them (a Rogue's Mirror Images)
  scale: number; // a Knight's Giant Form
  scaleUntil: number;
  avatar: THREE.Group;
  track: Track<Doing>;
  turn: number; // on a ladder the body faces the wall: how far that is from where they look
  depth: number; // in the lake: how far under water (less than 0: above it)
  swum: number; // m, since the last stroke
};

// From this far (m) you can't see whether feet are on the stairs or in them,
// or that someone moves 30 or 15 times a second instead of 60.
const FEET_RANGE = 14;
const FAR = 40;
const VERY_FAR = 80;

// Someone's team, on the ground round their feet.
const RING = new THREE.TorusGeometry(0.5, 0.045, 8, 48).rotateX(Math.PI / 2);
RING.userData.shared = true;

export class RemotePlayers {
  private scene: THREE.Scene;
  private remotes = new Map<number, Remote>();
  private clock: ServerClock;
  // Tag / infection roles, kept even for players we haven't seen yet.
  private statuses = new Map<number, AvatarStatus>();

  constructor(scene: THREE.Scene, clock: ServerClock) {
    this.scene = scene;
    this.clock = clock;
  }

  // What everyone who comes in has in hand (setWeapon changes it).
  holding: Held | null = null;

  get count(): number {
    return this.remotes.size;
  }

  add(info: PlayerInfo, serverTime: number): void {
    this.remove(info.id);
    const avatar = createAvatar(info.id, info.name, info.look, info.admin);
    if (this.holding) setAvatarWeapon(avatar, this.holding);
    this.scene.add(avatar);
    const remote: Remote = { name: info.name, info, scale: 1, scaleUntil: 0, avatar, track: new Track(), turn: 0, depth: -Infinity, swum: 0 };
    this.remotes.set(info.id, remote);
    setAvatarStatus(avatar, this.statuses.get(info.id) ?? "runner");
    this.push(info.id, info.p, info.ry, serverTime);
  }

  remove(id: number): void {
    const remote = this.remotes.get(id);
    if (!remote) return;
    this.scene.remove(remote.avatar);
    disposeAvatar(remote.avatar);
    this.remotes.delete(id);
  }

  // Set everyone's role at once: chasers get `chaserStatus`, others are runners.
  setChasers(ids: number[], chaserStatus: AvatarStatus): void {
    this.statuses.clear();
    for (const id of ids) this.statuses.set(id, chaserStatus);
    for (const [id, remote] of this.remotes) setAvatarStatus(remote.avatar, this.statuses.get(id) ?? "runner");
  }

  // ---- Battle royale ----

  // Eliminated: the fall (see dieAvatar). revive() stands them back up.
  die(id: number): void {
    const remote = this.remotes.get(id);
    if (remote) dieAvatar(remote.avatar);
  }

  revive(id: number): void {
    const remote = this.remotes.get(id);
    if (remote) reviveAvatar(remote.avatar);
  }

  nameOf(id: number): string | undefined {
    return this.remotes.get(id)?.name;
  }

  // A copy of someone's avatar (name tag and all), for Mirror Images.
  cloneOf(id: number): THREE.Group | null {
    const remote = this.remotes.get(id);
    return remote ? createAvatar(id, remote.info.name, remote.info.look, remote.info.admin) : null;
  }

  // A team round: a colored ring at their feet (null: none).
  setTeam(id: number, color: string | null): void {
    const remote = this.remotes.get(id);
    if (!remote) return;
    let ring = remote.avatar.getObjectByName("team-ring") as THREE.Mesh | undefined;
    if (!color) {
      if (ring) ring.visible = false;
      return;
    }
    if (!ring) {
      ring = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ color, toneMapped: false }));
      ring.name = "team-ring";
      ring.position.y = -0.86;
      remote.avatar.add(ring);
    }
    (ring.material as THREE.MeshBasicMaterial).color.set(color);
    ring.visible = true;
  }

  // Giant Form: drawn `scale` times bigger for `ms` (the feet stay on the floor).
  setScale(id: number, scale: number, ms: number): void {
    const remote = this.remotes.get(id);
    if (!remote) return;
    remote.scale = scale;
    remote.scaleUntil = performance.now() + ms;
  }

  // Another body for a while (Dragon Form, Rock Disguise), or their own back (null).
  disguise(id: number, model: THREE.Object3D | null, hideTags = false): void {
    const remote = this.remotes.get(id);
    if (remote) disguiseAvatar(remote.avatar, model, hideTags);
  }

  // Like a statue for a while (0: no longer).
  hold(id: number, ms: number): void {
    const remote = this.remotes.get(id);
    if (remote) holdAvatar(remote.avatar, ms);
  }

  // Their name and body, as drawn.
  who(id: number): { name: string; avatar: THREE.Group } | null {
    return this.remotes.get(id) ?? null;
  }

  // Where everyone you can see is.
  forEachSeen(fn: (id: number, at: THREE.Vector3) => void): void {
    for (const [id, { avatar }] of this.remotes) if (avatar.visible) fn(id, avatar.position);
  }

  // Hide players who are out of the round (they're spectating).
  setVisible(id: number, visible: boolean): void {
    const remote = this.remotes.get(id);
    if (remote) remote.avatar.visible = visible;
  }

  forEachId(fn: (id: number) => void): void {
    for (const id of this.remotes.keys()) fn(id);
  }

  setHealth(id: number, hp: number, shield: number): void {
    const remote = this.remotes.get(id);
    if (remote) setAvatarHealth(remote.avatar, hp, shield);
  }

  setWeapon(id: number, weapon: Held | null): void {
    const remote = this.remotes.get(id);
    if (remote) setAvatarWeapon(remote.avatar, weapon);
  }

  swing(id: number, as?: Held): void {
    const remote = this.remotes.get(id);
    if (remote) swingAvatar(remote.avatar, as);
  }

  glow(id: number, color: string, ms: number): void {
    const remote = this.remotes.get(id);
    if (remote) glowAvatar(remote.avatar, color, ms);
  }

  chill(id: number, ms: number): void {
    const remote = this.remotes.get(id);
    if (remote) chillAvatar(remote.avatar, ms);
  }

  // Someone changed hat or robe.
  setLook(id: number, look: Look): void {
    const remote = this.remotes.get(id);
    if (remote) {
      setAvatarLook(remote.avatar, id, look);
      remote.info = { ...remote.info, look };
    }
  }

  emote(id: number, what: EmoteId): void {
    const remote = this.remotes.get(id);
    if (remote) emoteAvatar(remote.avatar, what);
  }

  // Something shows on their face for a while.
  feel(id: number, what: Feeling, ms: number): void {
    const remote = this.remotes.get(id);
    if (remote) feelAvatar(remote.avatar, what, ms);
  }

  flash(id: number): void {
    const remote = this.remotes.get(id);
    if (remote) flashAvatar(remote.avatar);
  }

  // Tagging: the nearest player within `range` that you're roughly facing
  // (within 45 degrees), using where you see them (interpolated). Skips
  // players with the given status (you can't tag a fellow chaser).
  findTarget(from: THREE.Vector3, yaw: number, range: number, skip: AvatarStatus): number | null {
    const facingX = -Math.sin(yaw);
    const facingZ = -Math.cos(yaw);
    let best: number | null = null;
    let bestDist = Infinity;
    for (const [id, remote] of this.remotes) {
      if ((this.statuses.get(id) ?? "runner") === skip) continue;
      if (!remote.avatar.visible) continue; // cloaked (or out of the round)
      const p = remote.avatar.position;
      const dist = p.distanceTo(from);
      if (dist > range || dist >= bestDist) continue;
      const dx = p.x - from.x;
      const dz = p.z - from.z;
      const flat = Math.hypot(dx, dz);
      // Very close counts regardless of angle: you're bumping into them.
      if (flat > 0.9 && (dx * facingX + dz * facingZ) / flat < Math.cos(Math.PI / 4)) continue;
      best = id;
      bestDist = dist;
    }
    return best;
  }

  // How far along a ray (from, unit dir) it first passes through someone you
  // can see, or null. Third-person aim stops there, like at a wall: other
  // players have no physics colliders, so the aim used to go right past them.
  firstAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number): number | null {
    return this.whoAlong(from, dir, range, 0.1)?.far ?? null;
  }

  // ...and who that is. slack: how far (m) past them still counts.
  whoAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number, slack: number): { id: number; far: number } | null {
    const a: Vec3 = [from.x, from.y, from.z];
    const b: Vec3 = [from.x + dir.x * range, from.y + dir.y * range, from.z + dir.z * range];
    let best: { id: number; far: number } | null = null;
    for (const [id, { avatar }] of this.remotes) {
      if (!avatar.visible || isDead(avatar)) continue;
      const p = avatar.position;
      const s = avatar.scale.x;
      const t = segmentHitsCapsule(a, b, [p.x, p.y, p.z], PLAYER_HALF_HEIGHT * s, PLAYER_RADIUS * s, slack);
      if (t !== null && (best === null || t * range < best.far)) best = { id, far: t * range };
    }
    return best;
  }

  // Where a player is drawn right now (for positional sound), or null.
  positionOf(id: number): Vec3 | null {
    const a = this.remotes.get(id)?.avatar;
    return a ? [a.position.x, a.position.y + 1, a.position.z] : null;
  }

  // Where their middle is drawn, which way they face, and how big they are.
  whereIs(id: number): { at: THREE.Vector3; yaw: number; size: number } | null {
    const a = this.remotes.get(id)?.avatar;
    return a ? { at: a.position, yaw: a.rotation.y, size: a.scale.x } : null;
  }

  clear(): void {
    for (const id of [...this.remotes.keys()]) this.remove(id);
  }

  push(id: number, p: Vec3, ry: number, serverTime: number, doing: Partial<Doing> = {}): void {
    this.remotes.get(id)?.track.push(serverTime, p, ry, { ...STANDING, ...doing });
  }

  private lastUpdate = performance.now();
  private frame = 0;

  // eye: where you're looking from. ground: the floor's height, for their feet.
  update(eye: THREE.Vector3, ground: Ground, ladders: Ladder[], mere?: Mere): void {
    const now = performance.now();
    const dt = clamp((now - this.lastUpdate) / 1000, 0, 0.1);
    this.lastUpdate = now;
    this.frame++;
    if (!this.clock.ready) return;
    const time = this.clock.now() - VIEW_DELAY_MS;

    for (const [id, remote] of this.remotes) {
      const pose = remote.track.pose(time);
      const doing = remote.track.dataAt(time);
      if (!pose || !doing) continue;
      const a = remote.avatar;
      a.position.set(pose.x, pose.y, pose.z);
      const ladder = doing.ladder ? ladders.find((l) => onLadder([pose.x, pose.y, pose.z], l)) : undefined;
      remote.turn += wrap((ladder ? ladder.yaw - pose.yaw : 0) - remote.turn) * (1 - Math.exp(-dt * 12));
      // (A Wizard being a rock doesn't turn with their eyes: that'd give them away.)
      if (!a.userData.hideTags && !isHeld(a, now)) a.rotation.y = pose.yaw + remote.turn;
      // Giant Form: grow and shrink smoothly; the avatar's origin is its middle, so lift it.
      const want = now < remote.scaleUntil ? remote.scale : (doing.size ?? 1);
      const s = a.scale.x + (want - a.scale.x) * (1 - Math.exp(-dt * 10));
      a.scale.setScalar(s);
      setAvatarBroom(a, doing.broom);
      // Swimming: anyone out of their depth in the lake is.
      const depth = depthFor(depthAt(mere, [pose.x, pose.y, pose.z]) ?? -Infinity, s);
      const swims = depth > AFLOAT - 0.04 && !doing.broom && !ladder;
      a.position.y += (s - 1) * 0.9;
      if (swims) {
        if (remote.depth < AFLOAT - 0.04 && pose.vy < -2.5) splash(pose.x, mere!.y, pose.z, -pose.vy);
        remote.swum += Math.hypot(pose.vx, pose.vy, pose.vz) * dt;
        if (remote.swum > 1.6) {
          remote.swum = 0;
          if (a.position.distanceTo(eye) < FAR) stroke([pose.x, pose.y, pose.z], depth);
        }
      }
      remote.depth = depth;
      const dead = isDead(a);
      const far = a.position.distanceTo(eye);
      const every = dead || far < FAR ? 1 : far < VERY_FAR ? 2 : 4;
      if (!a.visible || (this.frame + id) % every) continue;
      const { maneuver } = doing;
      const ms = maneuver ? time - maneuver.start : 0;
      const poseAction = maneuver && ms >= 0 && ms < MANEUVER_MS[maneuver.kind] ? { kind: maneuver.kind, ms } : undefined;
      animateAvatar(a, now, { ...doing, air: doing.air && !swims, swim: swims ? depth : undefined, maneuver: poseAction, vx: pose.vx, vy: pose.vy, vz: pose.vz, glance: Math.max(-1.1, Math.min(1.1, -remote.turn)), floor: dead || far < FEET_RANGE ? ground : undefined });
    }
  }
}
