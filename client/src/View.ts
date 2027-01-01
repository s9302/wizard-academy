// How you see the game: through your own eyes, or from behind your shoulder
// (V), and then your own body too.
//
// Game-dev notes:
// - In a fight your body faces where you aim. Anywhere else it faces the way
//   it walks, so you can look at it from all sides, and turns to where you're
//   aiming for a moment when you click.
// - The crosshair points along the camera's line, whatever is between the
//   camera and you (see Game.aim).
// - Through your own eyes, a little of what your body does reaches the camera:
//   a slight bob with your steps, knees giving on a landing, a hair of lean,
//   and a barrel roll on your broom turns the whole view over.
//   "Camera motion" in the pause panel turns all of that off.

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { GIANT } from "../../shared/src/abilities.ts";
import type { Held } from "./motion/clips.ts";
import { CROUCH_DROP, EYE_HEIGHT } from "../../shared/src/constants.ts";
import { MANEUVER_MS, type Maneuver } from "../../shared/src/protocol.ts";
import type { Mere } from "../../shared/src/levels/types.ts";
import type { Look } from "../../shared/src/unlocks.ts";
import { animateAvatar, avatarSteps, type AvatarStatus, chillAvatar, dieAvatar, disguiseAvatar, disposeAvatar, emoteAvatar, fadeAvatar, feelAvatar, flashAvatar, glowAvatar, holdAvatar, isEmoting, reviveAvatar, setAvatarBroom, setAvatarLook, setAvatarStatus, setAvatarWeapon, swingAvatar } from "./Avatar.ts";
import { controls } from "./controls.ts";
import type { Input } from "./Input.ts";
import type { EmoteId } from "../../shared/src/emotes.ts";
import type { Feeling } from "./motion/face.ts";
import { cadence, dashLean, type Ground } from "./motion/avatarMotion.ts";
import { clamp, easing, mix, smooth, wrap } from "./motion/ease.ts";
import { DEATH_SHOW_MS } from "./motion/fall.ts";
import { isModern } from "./looks/mapLook.ts";
import type { PlayerController } from "./PlayerController.ts";
import { ShoulderCam } from "./ShoulderCam.ts";

const FOV = 75; // first person (degrees, top to bottom)
const FOV_THIRD = 68; // a wide view stretches things near its edges; your body shouldn't be one
const SWITCH_S = 0.3; // from one view to the other
const DEATH_VIEW_MS = 1800; // how long your own fall takes before spectating
const GIANT_LIFT = 1.1; // Giant Form: seeing over things (m)
const AIM_MS = 1500; // after a click, how long your body keeps facing where you aimed
const TALL = 0.9; // the middle of a body, above its feet (m)

// What's going on with you this frame.
export type Situation = {
  world: RAPIER.World;
  player: PlayerController;
  input: Input;
  alpha: number; // how far between the last two physics steps it is
  fighting: boolean; // a mode with weapons: your body always faces your aim
  weapon: Held | null; // what's in your hand
  upsideDown: boolean; // Inversion
  giant: boolean; // Giant Form
  size?: number; // a charm has made you smaller or bigger (1: neither)
  zoom?: number; // aiming a gun: things look this much closer
  ground: Ground;
};

// The camera is either over the water or under it: right at the surface you'd
// see half of each, and neither well.
function clearOfSurface(y: number, eye: number, m: Mere): number {
  const under = eye < m.y;
  return under ? Math.min(y, m.y - 0.14) : Math.max(y, m.y + 0.2);
}

// How what's in your hands moves in first person: aside, up, toward you (m)
// and tilted (radians).
export type Hands = { x: number; y: number; z: number; tilt: number };

const focus = new THREE.Vector3();

export class View {
  // Your eyes, and the middle of your body, in the world.
  readonly eye = new THREE.Vector3();
  readonly at = new THREE.Vector3();
  readonly hands: Hands = { x: 0, y: 0, z: 0, tilt: 0 };
  stepped = false; // a foot came down this frame (its sound)

  private scene: THREE.Object3D;
  private camera: THREE.PerspectiveCamera;

  private body: THREE.Group | null = null;
  private facing = 0; // which way your body faces in third person
  private glance = 0;
  private aimUntil = 0;
  private wasThird = false;
  private steps = 0;
  private diedAt: number | null = null; // knocked out: you fall, then you spectate
  private down = 0; // ...and the camera behind you looks down at that

  private cam = new ShoulderCam();
  private third = controls.third ? 1 : 0; // 0 first person .. 1 third
  private broom = 0;
  private lift = 0;
  private bulk = 0; // how much bigger than a person you are, as a dragon
  private bulkGoal = 0;
  private roll = 0; // Inversion, eased
  private barrel = 0; // a barrel roll on your broom, seen through your own eyes
  private kick = 0; // the view widens with speed (degrees)
  // First person: the rhythm of your steps, and a spring for landings.
  private phase = 0;
  private stride = 0;
  private dip = 0;
  private dipV = 0;
  private lean = 0;
  private sway = { x: 0, y: 0 };
  // The modern look: your head has weight. It lags a little when you set off or
  // stop, and is never quite still. (Only the view: you move as always.)
  private lag = new THREE.Vector3();
  private lagV = new THREE.Vector3();
  private was = new THREE.Vector3();
  private lastYaw = 0;
  private lastPitch = 0;
  private wasAir = false;
  private fallSpeed = 0;

  constructor(scene: THREE.Object3D, camera: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.camera = camera;
  }

  // Your own body, once the server has said who you are.
  dress(body: THREE.Group): void {
    this.dispose();
    this.body = body;
    body.visible = false;
    this.scene.add(body);
  }

  // Looking at yourself from outside. (Not with your back in a corner, where
  // the camera's right behind your eyes: then you see your hands instead.)
  get outside(): boolean {
    return this.body ? this.body.visible : this.third > 0.2;
  }

  // Which way your body faces, as drawn.
  get heading(): number {
    return controls.third ? this.facing : this.lastYaw;
  }

  // Which way others should see you facing. (In a fight the server goes by it.)
  yaw(input: Input, fighting: boolean): number {
    return fighting || !this.body ? input.yaw : this.heading;
  }

  // You clicked: your body turns to where you're aiming.
  aimed(): void {
    this.aimUntil = performance.now() + AIM_MS;
  }

  // Moved somewhere else at once, facing this way: the camera goes along.
  teleported(yaw: number): void {
    this.cam.reset();
    this.facing = this.lastYaw = yaw;
  }

  dispose(): void {
    if (!this.body) return;
    this.scene.remove(this.body);
    disposeAvatar(this.body);
    this.body = null;
  }

  // ---- What happens to your body (what others see happen to you) ----

  swing(): void {
    this.aimed();
    if (this.body) swingAvatar(this.body);
  }

  // Wave, dance...: you see yourself do it, whichever way you usually look.
  emote(what: EmoteId): void {
    if (this.body) emoteAvatar(this.body, what);
  }

  // Knocked out of the round?
  get fallen(): boolean {
    return this.diedAt !== null;
  }

  showMe = false; // you look like something else: have a look, whichever way you usually do
  private get fromBehind(): boolean {
    return controls.third || this.showMe || (!!this.body && isEmoting(this.body));
  }

  feel(what: Feeling, ms: number): void {
    if (this.body) feelAvatar(this.body, what, ms);
  }

  flash(): void {
    if (this.body) flashAvatar(this.body);
  }

  glow(color: string, ms: number): void {
    if (this.body) glowAvatar(this.body, color, ms);
  }

  chill(ms: number): void {
    if (this.body) chillAvatar(this.body, ms);
  }

  // Another body for a while (a rock, a dragon), or your own back (null). The
  // camera backs off from a big one.
  disguise(model: THREE.Object3D | null): void {
    if (!this.body) return;
    const size = model ? new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()) : null;
    this.bulkGoal = size ? clamp((Math.max(size.x, size.z) - 1.8) / 2.5, 0, 1.6) : 0;
    disguiseAvatar(this.body, model);
  }

  // Nobody else sees you: you see yourself faintly.
  vanish(on: boolean): void {
    if (this.body) fadeAvatar(this.body, on ? 0.3 : 1);
  }

  setStatus(status: AvatarStatus): void {
    if (this.body) setAvatarStatus(this.body, status);
  }

  setLook(id: number, look: Look): void {
    if (this.body) setAvatarLook(this.body, id, look);
  }

  die(): void {
    this.diedAt = performance.now();
    if (!this.body) return;
    if (!this.body.visible) {
      this.body.position.copy(this.at);
      this.body.rotation.y = this.lastYaw;
    }
    dieAvatar(this.body);
  }

  revive(): void {
    this.diedAt = null;
    if (this.body) reviveAvatar(this.body);
  }

  // ---- Every frame ----

  update(dt: number, s: Situation): void {
    const now = performance.now();
    const { player, input } = s;
    const { camera } = this;
    const v = player.velocity;
    const speed = Math.hypot(v.x, v.z);
    const p = player.interpolate(s.alpha);
    this.at.set(p.x, p.y + player.stepLag(s.alpha), p.z);
    this.eye.set(this.at.x, this.at.y + EYE_HEIGHT - player.crouchBlend * CROUCH_DROP, this.at.z);
    // (Charmed, you change size a little at a time already.)
    if ((s.size ?? 1) !== 1) this.lift = this.sizeLift(s);
    else this.lift += ((s.giant ? this.headroom(s) : 0) - this.lift) * easing(6, dt);
    this.eye.y += this.lift;
    if (this.lift < 0) this.eye.y = Math.max(this.eye.y, this.at.y - TALL + 0.3); // (small, and crouching)
    if (this.lift < 0 && player.swimming && player.mere && player.depth < 0.75) this.eye.y = Math.max(this.eye.y, player.mere.y + 0.22); // (clear of the ripples)
    this.comeClose(player.size);
    this.broom += ((player.broom ? 1 : 0) - this.broom) * easing(5, dt);
    this.bulk += (this.bulkGoal - this.bulk) * easing(4, dt);
    this.roll += ((s.upsideDown ? Math.PI : 0) - this.roll) * easing(9, dt);

    // Out of the round, and your body gone: you look around without one.
    const since = this.diedAt === null ? Infinity : now - this.diedAt;
    const gone = this.diedAt !== null && since > DEATH_SHOW_MS;
    const want = this.fromBehind && !gone ? 1 : 0;
    this.third = want > this.third ? Math.min(want, this.third + dt / SWITCH_S) : Math.max(want, this.third - dt / SWITCH_S);
    const out = smooth(this.third);
    const calm = controls.motion ? 1 : 0;
    this.rhythm(dt, s, speed);
    const maneuver = this.diedAt === null ? player.maneuver(now) : undefined;
    const dash = maneuver?.kind === "dash" ? dashLean(maneuver.ms) : 0;
    // All the way round, in step with your body (avatarMotion.ts). Cut short
    // (off your broom, say), the view turns back upright the short way.
    if (maneuver && maneuver.kind !== "dash") {
      this.barrel = wrap((maneuver.kind === "rollLeft" ? 1 : -1) * 2 * Math.PI * smooth(maneuver.ms / MANEUVER_MS[maneuver.kind]));
    } else this.barrel -= this.barrel * easing(12, dt);
    if (dash > 0) this.stepped = false;
    this.hands.y -= 0.095 * dash * calm;
    this.hands.z += 0.08 * dash * calm;
    this.hands.tilt += 0.14 * dash * calm;
    const down = this.diedAt !== null && !gone ? 1 : 0;
    this.down += (down - this.down) * easing(down ? 2.5 : 8, dt);
    const pitch = input.pitch - this.down * out * 0.8 * clamp(input.pitch + 0.6, 0, 0.6);

    // Through your eyes.
    const own = (1 - out) * calm;
    const bob = Math.sin(this.phase * Math.PI * 4) * mix(0.012, 0.024, smooth((speed - 3) / 5)) * this.stride;
    const waver = Math.sin(this.phase * Math.PI * 2) * 0.012 * this.stride;
    camera.position.copy(this.eye);
    camera.position.x += Math.cos(input.yaw) * waver * own;
    camera.position.y += (bob + this.dip) * own;
    camera.position.z -= Math.sin(input.yaw) * waver * own;
    camera.rotation.set(pitch, input.yaw, this.roll + calm * (this.lean * mix(1, 0.6 * this.broom, out) + this.barrel * (1 - out)));
    if (isModern()) {
      const d = this.headweight(dt, v, player.airborne);
      const t = now / 1000;
      const calmer = 1 - 0.6 * (this.stride > 0.5 ? 1 : 0);
      camera.position.addScaledVector(d, own);
      const ahead = -d.x * Math.sin(input.yaw) - d.z * Math.cos(input.yaw);
      const aside = d.x * Math.cos(input.yaw) - d.z * Math.sin(input.yaw);
      camera.rotation.x += own * (ahead * 0.22 + Math.sin(t * 1.25) * 0.0011 * calmer);
      camera.rotation.z += own * (-aside * 0.2 + Math.sin(this.phase * Math.PI * 2) * 0.0035 * this.stride);
      camera.position.y += own * Math.sin(t * 1.25 + 0.6) * 0.003 * calmer;
    } else this.lag.setScalar(0);
    // Just knocked out: for a moment the view sinks toward the ground and
    // rolls, like falling over; then it's back for spectating.
    if (since < DEATH_VIEW_MS) {
      const k = since / DEATH_VIEW_MS;
      const fall = smooth(k * 3) * (1 - smooth((k - 0.75) * 4)) * (1 - out); // down fast, back up at the end
      camera.position.y -= fall * 1.3;
      camera.rotation.z += fall * 0.7;
      camera.rotation.x += fall * 0.35;
    }

    // From behind your shoulder.
    if (out > 0) {
      focus.copy(this.eye).y -= this.down * 0.8;
      const behind = this.cam.update(dt, { world: s.world, eye: focus, yaw: input.yaw, pitch, airborne: player.airborne, fighting: s.fighting || player.broom, broom: this.broom, big: (this.lift < 0 ? 0.5 : 1) * (this.lift / GIANT_LIFT) + this.bulk + 0.6 * this.down });
      camera.position.lerp(behind, out);
      const m = player.mere;
      const c = camera.position;
      if (m && player.depth > -1.2 && c.x > m.area[0] && c.x < m.area[1] && c.z > m.area[2] && c.z < m.area[3]) c.y = clearOfSurface(c.y, this.eye.y, m);
    } else this.cam.reset();

    // Speed widens the view a little.
    const rush = calm * (this.broom > 0.5 ? 8 * smooth((speed - 11.5) / 4) : 5 * smooth((speed - 5.2) / 2.6) + 5 * smooth((speed - 10) / 8));
    this.kick += (rush - this.kick) * easing(rush > this.kick ? 7 : 4.5, dt);
    const wide = mix(FOV, FOV_THIRD, out) + this.kick + 4 * dash * calm;
    const fov = (s.zoom ?? 1) > 1 ? (360 / Math.PI) * Math.atan(Math.tan((wide * Math.PI) / 360) / s.zoom!) : wide;
    if (Math.abs(fov - camera.fov) > 0.02) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    if (this.body) this.moveBody(this.body, dt, s, now, out, gone, maneuver);
  }

  private headweight(dt: number, v: { x: number; y: number; z: number }, airborne: boolean): THREE.Vector3 {
    const { lag, lagV, was } = this;
    const [dx, dz] = [v.x - was.x, v.z - was.z];
    was.set(v.x, v.y, v.z);
    const far = Math.hypot(dx, dz);
    if (!airborne && far < 9) {
      lagV.x -= dx * 0.12;
      lagV.z -= dz * 0.12;
    }
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      lagV.addScaledVector(lag, -90 * h).multiplyScalar(1 - 15 * h);
      lag.addScaledVector(lagV, h);
    }
    return lag.clampLength(0, 0.06);
  }

  // How much higher than usual your eyes are, from being big (or small).
  get raised(): number {
    return this.lift;
  }

  private sizeLift(s: Situation): number {
    return ((s.size ?? 1) - 1) * (TALL + EYE_HEIGHT - s.player.crouchBlend * CROUCH_DROP);
  }

  // A small you gets nearer to walls than the camera usually shows them.
  private comeClose(size: number): void {
    const near = size < 0.9 ? 0.04 : 0.1;
    if (this.camera.near === near) return;
    this.camera.near = near;
    this.camera.updateProjectionMatrix();
  }

  // Your body as others see it, for magic that hangs on it.
  get self(): THREE.Group | null {
    return this.body;
  }

  // The middle of it, as big as it is now.
  private readonly mid = new THREE.Vector3();
  get middle(): THREE.Vector3 {
    this.mid.copy(this.at);
    this.mid.y += ((this.body?.scale.x ?? 1) - 1) * TALL;
    return this.mid;
  }

  hold(ms: number): void {
    if (this.body) holdAvatar(this.body, ms);
  }

  // Room to be a giant in, under this ceiling (m).
  private headroom(s: Situation): number {
    const { x, z } = this.eye;
    const y = this.eye.y;
    const roof = s.world.castRay(new RAPIER.Ray({ x, y, z }, { x: 0, y: 1, z: 0 }), GIANT_LIFT + 0.25, true, RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC);
    return roof ? Math.max(0, roof.timeOfImpact - 0.25) : GIANT_LIFT;
  }

  // Your steps, landings, and leaning.
  private rhythm(dt: number, s: Situation, speed: number): void {
    const { player, input } = s;
    const onFoot = !player.airborne && !player.ladder && !player.broom && !player.flying && !player.swimming;
    const walking = onFoot && speed > 0.5;
    this.stepped = false;
    if (walking) {
      const before = Math.floor(this.phase * 2);
      this.phase += cadence(speed) * dt;
      this.stepped = Math.floor(this.phase * 2) !== before;
    }
    this.stride += ((walking ? 1 : 0) - this.stride) * easing(9, dt);
    // In third person the sound goes with the feet you see.
    if (this.body) {
      const steps = avatarSteps(this.body);
      if (this.body.visible) this.stepped = walking && steps !== this.steps;
      this.steps = steps;
    }
    // Knees giving on a landing: a spring.
    if (player.airborne) this.fallSpeed = Math.min(0, player.verticalSpeed);
    else if (this.wasAir && onFoot) this.dipV -= Math.min(1.9, -this.fallSpeed * 0.16);
    this.wasAir = player.airborne;
    for (let left = dt; left > 1e-6; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      this.dipV += (-this.dip * 170 - this.dipV * 19) * h;
      this.dip += this.dipV * h;
    }
    // Leaning a hair into a sidestep, and into turns on a broom.
    const sideways = player.velocity.x * Math.cos(input.yaw) - player.velocity.z * Math.sin(input.yaw);
    const turn = dt > 0 ? wrap(input.yaw - this.lastYaw) / dt : 0;
    const nod = dt > 0 ? (input.pitch - this.lastPitch) / dt : 0;
    this.lastYaw = input.yaw;
    this.lastPitch = input.pitch;
    const lean = onFoot ? clamp(-sideways * 0.0026, -0.0157, 0.0157) : player.broom ? clamp(turn * 0.05, -0.12, 0.12) : 0;
    this.lean += (lean - this.lean) * easing(player.broom ? 3.5 : 8, dt);
    // What's in your hands comes along a moment later.
    this.sway.x += (clamp(turn * 0.011, -0.05, 0.05) - this.sway.x) * easing(11, dt);
    this.sway.y += (clamp(-nod * 0.009, -0.04, 0.04) - this.sway.y) * easing(11, dt);
    const calm = controls.motion ? 1 : 0.35;
    const run = smooth((speed - 4) / 4);
    const wave = this.phase * Math.PI * 2;
    this.hands.x = calm * (this.sway.x + Math.sin(wave) * mix(0.011, 0.026, run) * this.stride);
    this.hands.y = calm * (this.sway.y - Math.abs(Math.cos(wave)) * mix(0.011, 0.026, run) * this.stride + this.dip * 0.5 - (player.airborne ? clamp(player.verticalSpeed * 0.004, -0.03, 0.03) : 0));
    this.hands.z = calm * run * 0.03 * this.stride;
    this.hands.tilt = calm * (this.sway.x * 1.6 + Math.sin(wave) * 0.02 * this.stride - this.lean * 1.5);
  }

  // ---- Your body, in third person ----

  private moveBody(body: THREE.Group, dt: number, s: Situation, now: number, out: number, gone: boolean, maneuver?: Maneuver): void {
    const { player, input } = s;
    const third = this.fromBehind;
    // Too close to the camera (backed into a corner), it would only be in the way.
    const near = this.camera.position.distanceTo(this.eye);
    body.visible = !gone && out > 0.3 && near > (body.visible ? 1 : 1.2);
    if (third && !this.wasThird) this.facing = input.yaw;
    this.wasThird = third;
    if ((s.size ?? 1) !== 1) body.scale.setScalar(s.size!);
    else body.scale.setScalar(body.scale.x + ((s.giant ? GIANT.scale : 1) - body.scale.x) * easing(9, dt));
    if (!third && !body.visible) return;

    // Which way it faces.
    let want = this.facing;
    let rate = 13;
    if (player.ladder) want = player.ladder.yaw;
    else if (s.fighting) [want, rate] = [input.yaw, 60];
    else if (player.broom || player.flying || now < this.aimUntil) [want, rate] = [input.yaw, 18];
    else if (input.forward || input.strafe) want = input.yaw + Math.atan2(-input.strafe, input.forward);
    const most = (rate > 20 ? 40 : 13) * dt;
    this.facing = wrap(this.facing + clamp(wrap(want - this.facing) * easing(rate, dt), -most, most));
    // The eyes go where you look, as far as a neck turns; not at all behind it.
    const away = wrap(input.yaw - this.facing);
    const turned = smooth((2.3 - Math.abs(away)) / 1);
    this.glance += (clamp(away, -1.1, 1.1) * turned - this.glance) * easing(9, dt);

    const scale = body.scale.x;
    body.position.copy(this.at);
    body.position.y += (scale - 1) * TALL;
    body.rotation.y = this.facing;
    if (this.diedAt === null) {
      setAvatarBroom(body, player.broom);
      setAvatarWeapon(body, s.weapon);
    }
    const v = player.velocity;
    animateAvatar(body, now, {
      vx: v.x,
      vy: v.y,
      vz: v.z,
      pitch: input.pitch * turned,
      glance: this.glance,
      crouch: player.crouched,
      air: player.airborne,
      ladder: player.ladder !== null,
      swim: player.swimming ? player.depth : undefined,
      broom: player.broom,
      maneuver,
      floor: s.ground,
    });
  }
}
