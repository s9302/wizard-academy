// The local player's movement, using Rapier's kinematic character controller.
//
// Game-dev notes:
// - A "kinematic" body is moved by our code, not pushed around by physics.
//   Each step we say where we *want* to go, and the character controller
//   slides that movement along walls, up small steps and slopes, and tells us
//   whether we're standing on the ground.
// - Gravity and jumping are just a vertical speed we manage ourselves.
// - Weight: a real person takes a moment to get up to speed, to stop and to
//   turn around. So the keys say how fast you'd *like* to go, and your actual
//   speed moves toward that by so many m/s every second ("acceleration"). It
//   takes about an eighth of a second: enough to feel solid, not sluggish.
//   In the air you can still steer, a little more loosely.
// - Standing on a floor, you're held at its exact height instead of being
//   pressed into it by gravity: pushing a capsule along a floor it also pushes
//   into makes the physics catch now and then, a stutter you can see.
// - Stairs: the capsule pops up a step at a time. What you see (the camera and
//   your body) glides up after it instead (see stepOffset).
// - "Coyote time": you can still jump for a moment after walking off a ledge.
//   "Jump buffering": pressing jump just before landing still counts. Both
//   make platforming feel fair instead of frame-perfect.
// - Crouching shrinks the capsule from the top: the collider gets shorter
//   and slides down inside the body, so the feet (and the body's position,
//   which is what we send) stay put. Standing back up waits for headroom.
// - Being charmed small or big changes the capsule itself (see resize). The
//   position stays 0.9 m above your feet at any size, like when crouching.
//   You only grow as far as there's room; the rest comes once you're out.
// - Swimming: water holds you up and slows everything down. On the surface you
//   float with your head out; look down (or press C) to dive, and Space brings
//   you up. There's no drowning: out of breath, you're carried up.
// - Perks (unlocked by leveling): a second jump in mid-air, and a short dash.
//   The server's movement check already allows short bursts (it's built for
//   lag spikes), so a dash fits inside it.

import { type FlightRoom, keepIn } from "../../shared/src/flight.ts";
import { AFLOAT, CLIMB_SPEED, depthAt, depthFor, type JumpPad, type Ladder, type Mere, onLadder, onPad, PAD_RADIUS, WADING } from "../../shared/src/levels/types.ts";
import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import {
  BROOM_BOOST,
  BROOM_CLIMB,
  BROOM_ROLL,
  BROOM_SPEED,
  CROUCH_DROP,
  CROUCH_SPEED,
  GRAVITY,
  JUMP_SPEED,
  PLAYER_HALF_HEIGHT,
  PLAYER_RADIUS,
  RUN_SPEED,
  TERMINAL_FALL_SPEED,
  WALK_SPEED,
} from "../../shared/src/constants.ts";
import { MANEUVER_MS, type Maneuver, type ManeuverKind } from "../../shared/src/protocol.ts";
import type { Input } from "./Input.ts";
import { clamp } from "./motion/ease.ts";

const COYOTE_TIME = 0.12; // seconds
const JUMP_BUFFER_TIME = 0.15; // seconds
const DOUBLE_JUMP_SPEED = JUMP_SPEED * 0.85;
// How fast your speed can change, in m/s per second.
const GROUND_ACCEL = 65; // standing still to a full run in 0.12 s
const GROUND_STOP = 80; // letting go of the keys: 0.1 s, 40 cm from a full run
const GROUND_TURN = 110; // the other way: you dig your feet in
const AIR_ACCEL = 52;
const AIR_STOP = 38;
const AIR_TURN = 78;
// Pushing against a wall keeps this much speed, so you're over a ledge or up a
// step the moment there's room.
const WALL_PUSH = 2.5;
const STEP_SMOOTH = 21; // how quickly you glide up after a stair step (higher: snappier)
const STEP_MAX = 0.6; // m
const DASH_SPEED = 22; // m/s, for DASH_TIME: about 3.5 m
const DASH_TIME = 0.16;
export const DASH_COOLDOWN = 2; // seconds

// In the water (m/s).
const SWIM_SPEED = 3;
const SWIM_FAST = 4.6;
const DIP = 0.75; // m: less deep than this, you're at the surface
const BREATH = 30; // seconds under water...
const BREATHE = 3; // ...and to get it all back
const CLIMB_OUT = 3.4; // pulling yourself up onto something...
const LEDGE = 1.6; // ...at most this far above the water (m)
const WET_BURST = 0.6; // how much of a charge's speed is left
const CURRENT = 6; // this close to the end of the lake, it carries you back (m)

export type Perks = { doubleJump: boolean; dash: boolean };
const RESIZE = 9; // how quickly you get smaller or bigger (higher: faster)
const FEET = PLAYER_HALF_HEIGHT + PLAYER_RADIUS; // from the position to your feet
const STEP_UP = 0.35; // m: the highest stair you walk up (a bigger you: more)
const ELBOW = 0.03; // m to spare on every side when you grow: wedged in, you couldn't walk
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };
const FLY_SPEED = 10; // m/s (Shift doubles it)

// A floor under the player: its slope, and how high the capsule's center is
// when standing on it.
type Floor = { y: number; nx: number; ny: number; nz: number };
const SKIN = 0.02; // the gap the physics keeps between you and everything (m)
const HOVER = 0.002; // ...and a hair more over the floor, so moving along it is free (m)
const MAX_CLIMB = (50 * Math.PI) / 180; // the steepest slope you can walk up
const RISE_SPEED = 5.5; // m/s: running up a steep ramp, you gain height at most this fast

export class PlayerController {
  // Interpolated position for rendering (see Game.ts for why).
  readonly renderPosition = new THREE.Vector3();

  private world: RAPIER.World;
  private body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private velocityY = 0;
  // Speed over the ground (m/s), as steered by the keys (see steer).
  private vel = { x: 0, z: 0 };
  // How far you actually moved in the last step, per second: what your body's
  // legs should be doing (nothing, if you're running into a wall).
  readonly velocity = new THREE.Vector3();
  private sinceLadder = Infinity; // seconds
  private keepUp = false; // just teleported: no run-up needed
  // Climbing stairs, what you see lags behind the capsule by this much (m),
  // easing back to 0 on a spring.
  private stepOffset = 0;
  private stepSpeed = 0;
  private stepBefore = 0;
  // The floor right under you, and how far the capsule is off resting exactly
  // on it (the physics is a centimeter or two loose; what you see isn't).
  private floor: Floor | null = null;
  private snug = 0;
  private blocked = 0; // steps in a row spent pushing against something
  private grounded = false;
  private timeSinceGrounded = 0;
  private timeSinceJumpPressed = Infinity;
  private killY: number;
  perks: Perks = { doubleJump: false, dash: false };
  flying = false; // admins only: no gravity, no walls
  broom = false; // on a broom (the academy, ditchquid): no gravity, walls still count
  sky: FlightRoom | null = null; // how far it can fly (the arenas: flight.ts)
  private broomVel = new THREE.Vector3();
  private roll = { x: 0, z: 0, done: 1 }; // a barrel roll: which way, and how much of it is over (0..1)
  speedMul = 1; // battle royale class (and the Knight's raised shield)
  roomPace = 1; // the room's pace (paces.ts)
  private airJumpsUsed = 0;
  private quadLeft = 0; // seconds of Cloud Boots (a powerup) remaining
  private pose: { kind: ManeuverKind; start: number } | null = null;
  private dashLeft = 0; // seconds of dash (or charge) remaining
  private burstSpeed = DASH_SPEED;
  private glideLeft = 0;
  private soarLeft = 0;
  private frozenLeft = 0;
  private soarClimb = 0;
  private soarSpeed = 1;
  private glideFall = 0;
  private glideSpeed = 1;
  private dashDir = { x: 0, z: 0 };
  dashCooldown = 0; // seconds until the dash is ready
  // What happened since the game last looked (for sounds): read, then reset.
  events = { jumped: false, dashed: false, landed: 0, walked: 0, padded: false, climbing: false, splash: 0, stroke: false };
  // The lake (if this level has one), and you in it.
  mere: Mere | undefined;
  swimming = false;
  depth = -Infinity; // how far under water the middle of you is (m, as if you were your usual size; less than 0: above it)
  private under = -Infinity; // the same for your position, in real meters
  breath = 1; // 1: lungs full .. 0
  private swimVel = new THREE.Vector3();
  private stroked = 0; // m, since the last stroke
  private gasping = false; // out of breath: on the way up
  private climbOut: { top: number; x: number; z: number; left: number; onto: number } | null = null;
  // Ladders and jump pads in this level (Phase 16).
  ladders: Ladder[] = [];
  jumpPads: JumpPad[] = [];
  ladder: Ladder | null = null; // the one you're holding on to
  crouched = false;
  crouchBlend = 0; // 0 standing .. 1 crouched, eased (the camera and body use it)
  size = 1; // how big you are right now...
  wantedSize = 1; // ...and how big you'd be with room for it
  private slowLeft = 0; // seconds of Frost Shard slow remaining
  private slowFactor = 1;
  private previous = new THREE.Vector3();
  private current = new THREE.Vector3();

  constructor(world: RAPIER.World, killY: number) {
    this.world = world;
    this.killY = killY;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(PLAYER_HALF_HEIGHT, PLAYER_RADIUS),
      this.body,
    );

    this.controller = world.createCharacterController(SKIN);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setMaxSlopeClimbAngle(MAX_CLIMB);
    this.controller.setMinSlopeSlideAngle((55 * Math.PI) / 180);
    this.controller.enableAutostep(STEP_UP, 0.2, false);
    this.controller.enableSnapToGround(0.3); // stick to the ground going down ramps
  }

  get position(): THREE.Vector3 {
    return this.current;
  }

  // Meters per second, up positive (sounds use it for jumps and landings).
  get verticalSpeed(): number {
    return this.velocityY;
  }

  // The player's own collider (the third-person camera's ray skips it).
  get colliderHandle(): number {
    return this.collider.handle;
  }

  get isGrounded(): boolean {
    return this.grounded;
  }

  // Off the ground long enough to look like it (not a bump in the floor), and
  // not riding, flying or climbing.
  get airborne(): boolean {
    return !this.flying && !this.broom && !this.ladder && !this.swimming && !this.climbOut && !this.grounded && this.timeSinceGrounded > 0.06;
  }

  // Fell off the level; Game asks the server where to respawn.
  get fellOut(): boolean {
    return !this.flying && this.current.y < this.killY;
  }

  teleport(x: number, y: number, z: number): void {
    this.body.setTranslation({ x, y, z }, true);
    this.body.setNextKinematicTranslation({ x, y, z });
    this.current.set(x, y, z);
    this.previous.copy(this.current);
    this.velocityY = 0;
    this.velocity.set(0, 0, 0);
    this.swimVel.set(0, 0, 0);
    this.carried.x = this.carried.z = 0;
    this.keepUp = true;
    this.pose = null;
    this.roll.done = 1;
    this.stepOffset = this.stepSpeed = this.stepBefore = this.snug = this.blocked = 0;
    this.floor = null;
    this.ladder = null;
    this.leaveWater();
    this.squeeze();
  }

  // Something has hold of you and takes you there, through whatever is in the
  // way, in one step of dt seconds. (levels/Courage.ts)
  guide(x: number, y: number, z: number, dt: number): void {
    this.previous.copy(this.current);
    this.current.set(x, y, z);
    this.velocity.copy(this.current).sub(this.previous).divideScalar(dt);
    this.body.setTranslation(this.current, true);
    this.body.setNextKinematicTranslation(this.current);
    this.setCrouch(false);
    this.crouchBlend *= Math.max(0, 1 - dt * 14);
    this.vel.x = this.vel.z = this.velocityY = this.dashLeft = 0;
    this.carried.x = this.carried.z = 0;
    this.stepOffset = this.stepSpeed = this.stepBefore = this.snug = this.blocked = 0;
    this.grounded = false;
    this.timeSinceGrounded = this.timeSinceJumpPressed = Infinity;
    this.floor = null;
    this.ladder = null;
    this.pose = null;
    this.leaveWater();
    this.squeeze();
  }

  // Something you stand on (or that runs into you) moves: you go with it, from
  // the next step on. (levels/MovingStairs.ts)
  private carried = { x: 0, z: 0 };
  carry(x: number, z: number): void {
    this.carried.x += x;
    this.carried.z += z;
  }
  private goAlong(): void {
    const { x, z } = this.carried;
    if (x === 0 && z === 0) return;
    this.carried.x = this.carried.z = 0;
    this.current.x += x;
    this.current.z += z;
    this.body.setTranslation(this.current, true);
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  maneuver(now: number): Maneuver | undefined {
    if (!this.pose || this.flying || this.ladder || this.swimming) return;
    const { kind, start } = this.pose;
    const ms = Math.max(0, now - start);
    const compatible = kind === "dash" ? !this.broom : this.broom;
    if (compatible && ms < MANEUVER_MS[kind]) return { kind, ms };
  }

  // Charge or Flurry Dash: use the same burst movement with a lunge pose.
  dash(x: number, z: number, speed: number, seconds: number): void {
    this.burst(x, z, speed, seconds);
    this.pose = { kind: "dash", start: performance.now() };
  }

  private burst(x: number, z: number, speed: number, seconds: number): void {
    const len = Math.hypot(x, z) || 1;
    this.dashDir = { x: x / len, z: z / len };
    this.burstSpeed = speed;
    this.dashLeft = seconds;
  }

  // Thrown by an ability (a shockwave, a tornado, a chain): flat (vx, vz)
  // for `seconds`, and launched up at vy.
  knock(vx: number, vy: number, vz: number, seconds: number): void {
    this.pose = null;
    const speed = Math.hypot(vx, vz);
    if (speed > 0.1 && seconds > 0) this.burst(vx, vz, speed, seconds);
    if (vy > 0) this.velocityY = Math.max(this.velocityY, vy);
  }

  // Glide (Rogue): a leap up, then a slow fall and more speed for `seconds`.
  // Dragon Form: no gravity for a while; Space climbs, C dives, and you're
  // a little faster. Walls still stop you.
  // Frost Nova: frozen solid, no walking or jumping (you can still fall).
  freeze(seconds: number): void {
    this.frozenLeft = Math.max(this.frozenLeft, seconds);
    this.vel.x = this.vel.z = 0;
    this.dashLeft = 0;
    this.pose = null;
  }

  get frozen(): boolean {
    return this.frozenLeft > 0;
  }

  // Let go again: of the ice, or of floating.
  thaw(): void {
    this.frozenLeft = 0;
  }
  stopGliding(): void {
    this.glideLeft = 0;
  }

  soar(seconds: number, climb: number, speedMul: number): void {
    this.soarLeft = seconds;
    this.soarClimb = climb;
    this.soarSpeed = speedMul;
  }

  glide(seconds: number, lift: number, fall: number, speedMul: number): void {
    this.glideLeft = seconds;
    this.glideFall = fall;
    this.glideSpeed = speedMul;
    this.velocityY = Math.max(this.velocityY, lift);
  }

  // Flying as a dragon?
  get soaring(): boolean {
    return this.soarLeft > 0;
  }

  get gliding(): boolean {
    return this.glideLeft > 0;
  }

  // Cloud Boots: for `seconds`, jump this many times in a row before landing.
  private quadJumps = 1;
  multiJump(seconds: number, jumps: number): void {
    this.quadLeft = seconds;
    this.quadJumps = jumps;
  }

  // Landed on someone's head: bounce off them.
  bounce(): void {
    this.velocityY = JUMP_SPEED * 1.1;
  }

  // Hit by Frost Shard: move at `factor` speed for `seconds`.
  slow(seconds: number, factor: number): void {
    this.slowLeft = seconds;
    this.slowFactor = factor;
  }

  // Crouch, or stand back up if there's room above (else stay down).
  private setCrouch(want: boolean): void {
    if (want === this.crouched) return;
    if (!want) {
      const { x, y, z } = this.body.translation();
      if (!this.fits(x, y + 0.04, z, this.size, false, 0.03)) return;
    }
    this.crouched = want;
    this.shape();
  }

  // ---- Your size ----

  // The capsule, as big as you are now.
  private shape(): void {
    const { size } = this;
    this.collider.setHalfHeight((PLAYER_HALF_HEIGHT - (this.crouched ? CROUCH_DROP / 2 : 0)) * size);
    this.collider.setRadius(PLAYER_RADIUS * size);
    this.collider.setTranslationWrtParent({ x: 0, y: middle(size, this.crouched), z: 0 });
  }

  // Is there room for you, that big, with your position there?
  private fits(x: number, y: number, z: number, size: number, crouched: boolean, slack = 0): boolean {
    const shape = new RAPIER.Capsule((PLAYER_HALF_HEIGHT - (crouched ? CROUCH_DROP / 2 : 0)) * size, PLAYER_RADIUS * size - slack);
    return !this.world.intersectionWithShape({ x, y: y + middle(size, crouched), z }, UPRIGHT, shape, undefined, undefined, this.collider);
  }

  // Put somewhere while you're big: if it's too tight there, you're your usual
  // size again, and grow from that.
  private squeeze(): void {
    const { x, y, z } = this.current;
    if (this.size <= 1 || this.fits(x, y + 0.04, z, this.size, this.crouched)) return;
    this.size = 1;
    this.setSteps();
    this.shape();
  }

  private setSteps(): void {
    this.controller.enableAutostep(STEP_UP * Math.max(1, this.size), 0.2, false);
  }

  // A step toward the size you should be. Getting bigger moves you off the
  // walls you're close to; with no way to go, you stay as you are.
  private resize(dt: number): void {
    const to = this.wantedSize;
    if (this.size === to) return;
    const gap = to - this.size;
    let next = Math.abs(gap) < 0.004 ? to : this.size + gap * (1 - Math.exp(-dt * RESIZE));
    if (next > this.size) {
      let at = this.roomFor(next);
      if (!at) at = this.roomFor((next = this.size + (next - this.size) * 0.1)); // (the last bit that fits)
      if (!at) return;
      if (at.x !== this.current.x || at.y !== this.current.y || at.z !== this.current.z) {
        this.current.set(at.x, at.y, at.z);
        this.body.setTranslation(this.current, true);
      }
    }
    this.size = next;
    this.setSteps();
    this.shape();
    this.world.propagateModifiedBodyPositionsToColliders();
  }

  // Where you could be that big: here, or a hair to the side (or up: on stairs).
  private roomFor(size: number): { x: number; y: number; z: number } | null {
    const { x, y, z } = this.current;
    const by = (size - this.size) * PLAYER_RADIUS * 1.5 + 0.015;
    for (const up of [0, by]) {
      if (this.fits(x, y + up + 0.04, z, size, this.crouched, -ELBOW)) return { x, y: y + up, z };
      for (let i = 0; i < 8; i++) {
        const [nx, nz] = [x + Math.sin((i * Math.PI) / 4) * by, z + Math.cos((i * Math.PI) / 4) * by];
        if (this.fits(nx, y + up + 0.04, nz, size, this.crouched, -ELBOW)) return { x: nx, y: y + up, z: nz };
      }
    }
    return null;
  }

  // Admin flight: move freely in the look direction's plane, Space up, C down.
  private flyVel = new THREE.Vector3();
  private fly(dt: number, input: Input): void {
    const speed = FLY_SPEED * (input.running ? 2 : 1);
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    const dx = -sin * input.forward + cos * input.strafe;
    const dz = -cos * input.forward - sin * input.strafe;
    const len = Math.max(1, Math.hypot(dx, dz));
    const dy = (input.ascend ? 1 : 0) - (input.descend ? 1 : 0);
    input.consumeJump();
    this.velocityY = 0;
    this.flyVel.lerp(this.tmp.set((dx / len) * speed, dy * speed, (dz / len) * speed), 1 - Math.exp(-dt * 9));
    this.velocity.copy(this.flyVel);
    this.current.addScaledVector(this.flyVel, dt);
    this.body.setNextKinematicTranslation(this.current);
    this.body.setTranslation(this.current, true);
    this.world.step();
  }

  private tmp = new THREE.Vector3();

  // On a broom: forward follows your aim (look up to climb), Space and C go
  // straight up and down, and the broom eases into speed and drifts to a stop.
  private ride(dt: number, input: Input): void {
    input.consumeJump();
    if (input.consumeManeuver()) {
      const now = performance.now();
      if (!this.maneuver(now)) {
        const side = input.strafe < 0 ? -1 : 1;
        this.pose = { kind: side < 0 ? "rollLeft" : "rollRight", start: now };
        this.roll = { x: Math.cos(input.yaw) * side, z: -Math.sin(input.yaw) * side, done: 0 };
      }
    }
    this.velocityY = 0;
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.setCrouch(false);
    const speed = BROOM_SPEED * (input.running ? BROOM_BOOST : 1) * this.speedMul * this.roomPace * (this.slowLeft > 0 ? this.slowFactor : 1);
    const cp = Math.cos(input.pitch);
    const sp = Math.sin(input.pitch);
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    const want = this.tmp.set(
      (-sin * cp * input.forward + cos * input.strafe) * speed,
      sp * input.forward * speed + ((input.ascend ? 1 : 0) - (input.descend ? 1 : 0)) * BROOM_CLIMB,
      (-cos * cp * input.forward - sin * input.strafe) * speed,
    );
    const top = Math.hypot(speed, BROOM_CLIMB);
    if (want.length() > top) want.setLength(top);
    this.broomVel.lerp(want, Math.min(1, dt * 3.5));
    const desired = { x: this.broomVel.x * dt, y: this.broomVel.y * dt, z: this.broomVel.z * dt };
    if (this.roll.done < 1) {
      // (Slowing down evenly to nothing: 1 - (1 - done)^2 of the way.)
      const left = 1 - this.roll.done;
      this.roll.done = Math.min(1, this.roll.done + (dt * 1000) / MANEUVER_MS.rollLeft);
      const step = BROOM_ROLL * (left ** 2 - (1 - this.roll.done) ** 2);
      desired.x += this.roll.x * step;
      desired.z += this.roll.z * step;
    }
    // Brooms don't swim: your toes over the water, no lower.
    const low = this.under + 1.1;
    if (low > 0) {
      desired.y = Math.max(desired.y, Math.min(low, BROOM_CLIMB * dt));
      this.broomVel.y = Math.max(0, this.broomVel.y);
    }
    if (this.sky) keepIn(this.current, desired, this.sky);
    this.controller.computeColliderMovement(this.collider, desired);
    const moved = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();
    // Bumping into something takes the speed off that way.
    if (Math.abs(moved.x) < Math.abs(desired.x) * 0.5) this.broomVel.x = 0;
    if (Math.abs(moved.y) < Math.abs(desired.y) * 0.5) this.broomVel.y = 0;
    if (Math.abs(moved.z) < Math.abs(desired.z) * 0.5) this.broomVel.z = 0;
    const t = this.body.translation();
    this.current.set(t.x + moved.x, t.y + moved.y, t.z + moved.z);
    this.velocity.set(moved.x / dt, moved.y / dt, moved.z / dt);
    this.body.setNextKinematicTranslation(this.current);
    this.world.step();
  }

  // Get on or off, at the speed you were going. Getting off in the air, you fall.
  setBroom(on: boolean): void {
    if (on === this.broom) return;
    this.broom = on;
    this.pose = null;
    this.roll.done = 1;
    if (on) this.broomVel.set(this.vel.x, 0, this.vel.z);
    else {
      const k = Math.min(1, RUN_SPEED / (Math.hypot(this.broomVel.x, this.broomVel.z) || 1));
      this.vel = { x: this.broomVel.x * k, z: this.broomVel.z * k };
    }
    this.velocityY = 0;
    this.ladder = null;
  }

  // ---- In the water ----

  private leaveWater(): void {
    this.climbOut = null;
    this.gasping = false;
    if (!this.swimming) return;
    this.swimming = false;
    this.controller.enableSnapToGround(0.3);
  }

  // Are you swimming? (Not where you can stand, or on a ladder going up.)
  private afloat(input: Input): boolean {
    const { depth } = this;
    if (depth < (this.swimming ? WADING : AFLOAT - 0.03)) return false;
    // A dragon flies out of it, and a leap (Glide) from the surface is a leap.
    if (this.soarLeft > 0 || (this.glideLeft > 0 && this.velocityY > 0)) return false;
    if (input.forward <= 0) return true;
    const here: [number, number, number] = [this.current.x, this.current.y, this.current.z];
    return !this.ladders.some((l) => onLadder(here, l));
  }

  private dive(): void {
    this.swimming = true;
    this.controller.disableSnapToGround();
    // The water takes most of a fall, but you go under.
    const fall = Math.max(-9, this.velocityY * 0.6);
    this.swimVel.set(this.vel.x * 0.7, fall, this.vel.z * 0.7);
    if (this.velocityY < -1.5) this.events.splash = Math.max(this.events.splash, -this.velocityY);
    this.velocityY = this.dashLeft = 0;
    this.stroked = 0;
    this.pose = null;
    this.grounded = false;
    this.airJumpsUsed = 0;
  }

  private swim(dt: number, input: Input): void {
    const { depth } = this;
    const top = depth < DIP;
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.frozenLeft = Math.max(0, this.frozenLeft - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.setCrouch(false);
    this.crouchBlend *= Math.max(0, 1 - dt * 14);
    input.consumeManeuver();
    const jump = input.consumeJump();
    const frozen = this.frozenLeft > 0;
    if (jump && top && !frozen && this.grabLedge(input)) return;
    const speed = (input.running ? SWIM_FAST : SWIM_SPEED) * this.speedMul * this.roomPace * (this.slowLeft > 0 ? this.slowFactor : 1) * (frozen ? 0 : 1);

    // Where you look is where you go; but on the surface you stay on it,
    // unless you look well down.
    const down = input.pitch < -0.5;
    const pitch = top && !down ? 0 : input.pitch;
    const [sin, cos] = [Math.sin(input.yaw), Math.cos(input.yaw)];
    const flat = Math.cos(pitch) * input.forward;
    const want = this.tmp.set(-sin * flat + cos * input.strafe, Math.sin(pitch) * input.forward, -cos * flat - sin * input.strafe);
    if (want.lengthSq() > 1) want.normalize();
    want.multiplyScalar(speed);
    if (!frozen) want.y += ((input.ascend ? 1 : 0) - (input.descend ? 1 : 0)) * speed * 0.85;
    // Water carries you: slowly up, and to where your head's out.
    if (want.y > -0.2) want.y = Math.max(want.y, depth > DIP + 0.4 ? 0.3 : clamp((depth - AFLOAT) * 2.6, -1.5, 1.5));

    // Your breath.
    if (depth > AFLOAT + 0.4) this.breath = Math.max(0, this.breath - dt / BREATH);
    else this.breath = Math.min(1, this.breath + dt / BREATHE);
    if (this.breath === 0) this.gasping = true;
    if (top) this.gasping = false;
    if (this.gasping) want.y = 3.2;

    // The end of the lake.
    const v = this.swimVel;
    const { area, built } = this.mere!;
    if (!built) {
      const push = (room: number): number => 9 * Math.max(0, 1 - room / CURRENT);
      want.x -= push(area[1] - this.current.x);
      want.z += push(this.current.z - area[2]) - push(area[3] - this.current.z);
    }

    // (Thrown by something: you get what's left of that.)
    v.y += this.velocityY * 0.5;
    this.velocityY = 0;
    v.lerp(want, 1 - Math.exp(-dt * 3.4));
    // A Knight's charge, or something throwing you: slower than through the air.
    if (this.dashLeft > 0) {
      this.dashLeft -= dt;
      v.x = this.dashDir.x * this.burstSpeed * WET_BURST;
      v.z = this.dashDir.z * this.burstSpeed * WET_BURST;
    }
    const desired = { x: v.x * dt, y: v.y * dt, z: v.z * dt };
    // Not out of the water by swimming up.
    if (desired.y > 0) desired.y = Math.min(desired.y, Math.max(0, (depth - AFLOAT * 0.9) * this.size));
    this.controller.computeColliderMovement(this.collider, desired);
    const moved = this.controller.computedMovement();
    if (Math.abs(moved.x) < Math.abs(desired.x) * 0.5) v.x *= 0.5;
    if (Math.abs(moved.y) < Math.abs(desired.y) * 0.5) v.y *= 0.5;
    if (Math.abs(moved.z) < Math.abs(desired.z) * 0.5) v.z *= 0.5;
    this.put(moved, dt);
    this.stroked += Math.hypot(moved.x, moved.y, moved.z);
    if (this.stroked > (input.running ? 1.7 : 1.5) && want.lengthSq() > 1) {
      this.stroked = 0;
      this.events.stroke = true;
    }
    // Your feet find the ground at the speed you had.
    this.vel = { x: v.x, z: v.z };
  }

  // Something to pull yourself up on, right in front of you.
  private grabLedge(input: Input): boolean {
    const water = this.current.y + this.under;
    // In an arena, onto the side of a beach too, a little under water.
    const low = this.mere!.built ? this.under + FEET - 0.3 : 0.15;
    const [x, z] = [-Math.sin(input.yaw), -Math.cos(input.yaw)];
    for (const far of [0.55, 0.8, 1.1, 1.4]) {
      const from = { x: this.current.x + x * far, y: water + LEDGE + 0.05, z: this.current.z + z * far };
      const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, { x: 0, y: -1, z: 0 }), LEDGE + 0.05 + low, false, undefined, undefined, this.collider);
      if (!hit || hit.timeOfImpact === 0 || hit.normal.y < 0.7) continue;
      const top = from.y - hit.timeOfImpact;
      // (Room to stand on it.)
      if (!this.fits(from.x + x * 0.15, top + FEET + 0.06, from.z + z * 0.15, this.size, false, 0.03)) continue;
      this.leaveWater();
      this.climbOut = { top, x, z, left: 1.3, onto: far / 3 + 0.05 };
      this.events.stroke = true;
      return true;
    }
    return false;
  }

  // Up, and then onto it.
  private climb(dt: number): void {
    const c = this.climbOut!;
    c.left -= dt;
    const feet = this.current.y - PLAYER_HALF_HEIGHT - PLAYER_RADIUS;
    const over = feet > c.top + 0.03;
    this.vel = { x: c.x * (over ? 3 : 0.6), z: c.z * (over ? 3 : 0.6) };
    const lift = over ? 0 : Math.min(CLIMB_OUT, (c.top + 0.06 - feet) / dt);
    this.controller.computeColliderMovement(this.collider, { x: this.vel.x * dt, y: lift * dt, z: this.vel.z * dt });
    this.put(this.controller.computedMovement(), dt);
    if (over) c.left = Math.min(c.left, c.onto);
    if (c.left <= 0) {
      this.climbOut = null;
      this.timeSinceGrounded = 0;
    }
  }

  private put(moved: { x: number; y: number; z: number }, dt: number): void {
    const t = this.body.translation();
    this.current.set(t.x + moved.x, t.y + moved.y, t.z + moved.z);
    this.velocity.set(moved.x / dt, moved.y / dt, moved.z / dt);
    this.velocityY = 0;
    this.grounded = false;
    this.timeSinceGrounded = this.timeSinceJumpPressed = Infinity;
    this.floor = null;
    this.ladder = null;
    this.stepOffset = this.stepSpeed = this.stepBefore = this.snug = this.blocked = 0;
    this.body.setNextKinematicTranslation(this.current);
    this.world.step();
  }

  // Bring your speed over the ground toward (x, z), the speed the keys ask for.
  private steer(x: number, z: number, top: number, dt: number): void {
    const gx = x - this.vel.x;
    const gz = z - this.vel.z;
    const gap = Math.hypot(gx, gz);
    if (gap < 1e-6) return;
    const air = !this.grounded && this.timeSinceGrounded > COYOTE_TIME;
    const stopping = x === 0 && z === 0;
    const back = this.vel.x * x + this.vel.z * z < 0; // turning around
    // (A faster class gets up to its speed in the same time.)
    const rate = (stopping ? (air ? AIR_STOP : GROUND_STOP) : back ? (air ? AIR_TURN : GROUND_TURN) : air ? AIR_ACCEL : GROUND_ACCEL) * Math.max(1, top / RUN_SPEED);
    const k = Math.min(1, (rate * dt) / gap);
    this.vel.x += gx * k;
    this.vel.z += gz * k;
  }

  // Ran into something: you only have the speed you actually got out of it.
  private bump(wantX: number, wantZ: number, gotX: number, gotZ: number, dt: number): void {
    const want = Math.hypot(wantX, wantZ);
    if (want < 1e-5) return;
    const ux = wantX / want;
    const uz = wantZ / want;
    // (Most of the way through: a slope, or a wall you're sliding along.)
    this.blocked = (gotX * ux + gotZ * uz) / want > 0.3 ? 0 : this.blocked + 1;
    if (this.blocked < 2) return;
    const push = Math.min(WALL_PUSH, want / dt);
    this.vel.x = gotX / dt + ux * push;
    this.vel.z = gotZ / dt + uz * push;
  }

  // At the top of a ladder with a ledge or a low wall still ahead: the speed
  // up that pulls you over it (0 if there's nothing to get over).
  private pullUp(ladder: Ladder): number {
    const feet = this.current.y - PLAYER_HALF_HEIGHT - PLAYER_RADIUS;
    if (feet < ladder.pos[1] + ladder.height - 0.2) return 0;
    const reach = 1.25;
    const from = { x: this.current.x - Math.sin(ladder.yaw) * 0.6, y: feet + reach, z: this.current.z - Math.cos(ladder.yaw) * 0.6 };
    const hit = this.world.castRay(new RAPIER.Ray(from, { x: 0, y: -1, z: 0 }), reach, true, undefined, undefined, this.collider);
    const rise = hit ? reach - hit.timeOfImpact : 0;
    return rise > 0.05 && rise < 1.2 ? Math.sqrt(2 * GRAVITY * (rise + 0.12)) : 0;
  }

  // Everything the last move ran into was floor, not a wall or a step.
  private onlyFloorTouched(): boolean {
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const hit = this.controller.computedCollision(i);
      if (hit && Math.abs(hit.normal1.y) < 0.98) return false;
    }
    return true;
  }

  // The floor under the middle of you, if it's one you can walk on.
  private floorUnder(p: THREE.Vector3): Floor | null {
    // (From the middle of you: what's above a small you isn't your floor.)
    const from = { x: p.x, y: p.y + middle(this.size, false), z: p.z };
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, { x: 0, y: -1, z: 0 }), FEET * this.size + 0.7, true, undefined, undefined, this.collider);
    if (!hit || hit.normal.y < Math.cos(MAX_CLIMB)) return null;
    // On a slope the round bottom of the capsule touches uphill of its middle.
    const r = PLAYER_RADIUS * this.size;
    const y = p.y - hit.timeOfImpact + FEET * this.size - r + (r + SKIN) / hit.normal.y;
    return { y, nx: hit.normal.x, ny: hit.normal.y, nz: hit.normal.z };
  }

  // Work out the height to draw you at. On a floor that's its exact height; a
  // stair step up or down at once is remembered, and eased away on a spring.
  private settle(before: number, floorBefore: Floor | null, onFloor: boolean, dx: number, dz: number, dt: number): void {
    const oldSnug = this.snug;
    this.floor = this.grounded ? this.floorUnder(this.current) : null;
    const off = this.floor ? this.floor.y - this.current.y : 0;
    this.snug = Math.abs(off) < 0.05 ? off : 0;
    let jump: number;
    if (onFloor && this.grounded) {
      const slope = (rise(floorBefore, dx, dz) + rise(this.floor, dx, dz)) / 2;
      jump = this.current.y + this.snug - before - slope;
    } else jump = this.snug - oldSnug; // jumped off, or landed
    this.stepBefore = this.stepOffset + oldSnug;
    if (Math.abs(jump) > 0.002) this.stepOffset = Math.max(-STEP_MAX, Math.min(STEP_MAX, this.stepOffset - jump));
    const w = STEP_SMOOTH;
    this.stepSpeed += (-2 * w * this.stepSpeed - w * w * this.stepOffset) * dt;
    this.stepOffset += this.stepSpeed * dt;
  }

  // Advance one fixed physics step of length dt seconds.
  step(dt: number, input: Input): void {
    this.previous.copy(this.current);
    this.goAlong();
    this.resize(dt);
    this.under = depthAt(this.mere, [this.current.x, this.current.y, this.current.z]) ?? -Infinity;
    this.depth = depthFor(this.under, this.size);
    if (this.flying || this.broom) this.leaveWater();
    if (this.flying) {
      input.consumeManeuver();
      this.pose = null;
      return this.fly(dt, input);
    }
    if (this.broom) return this.ride(dt, input);
    if (this.climbOut) return this.climb(dt);
    if (this.afloat(input)) {
      if (!this.swimming) this.dive();
      return this.swim(dt, input);
    }
    this.leaveWater();
    this.breath = Math.min(1, this.breath + dt / BREATHE);
    this.slowLeft = Math.max(0, this.slowLeft - dt);
    this.glideLeft = Math.max(0, this.glideLeft - dt);
    this.soarLeft = Math.max(0, this.soarLeft - dt);
    this.frozenLeft = Math.max(0, this.frozenLeft - dt);
    this.quadLeft = Math.max(0, this.quadLeft - dt);
    const frozen = this.frozenLeft > 0;
    this.setCrouch(input.crouch && this.soarLeft === 0);
    this.crouchBlend += ((this.crouched ? 1 : 0) - this.crouchBlend) * Math.min(1, dt * 14);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);

    // Horizontal movement relative to where the camera faces.
    const wade = 1 - 0.5 * clamp((this.depth + 0.65) / 1, 0, 1); // (up to your knees in water .. your chest)
    const speed = wade * (this.crouched ? WALK_SPEED * CROUCH_SPEED : input.running ? RUN_SPEED : WALK_SPEED) * this.speedMul * this.roomPace * (this.slowLeft > 0 ? this.slowFactor : 1) * (this.glideLeft > 0 ? this.glideSpeed : 1) * (this.soarLeft > 0 ? this.soarSpeed : 1);
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    let dx = frozen ? 0 : -sin * input.forward + cos * input.strafe;
    let dz = frozen ? 0 : -cos * input.forward - sin * input.strafe;
    const length = Math.hypot(dx, dz);
    if (length > 1) {
      // Don't let diagonal movement be faster than straight movement.
      dx /= length;
      dz /= length;
    }

    // Jumping, with coyote time and jump buffering.
    this.timeSinceJumpPressed = input.consumeJump() && !frozen ? 0 : this.timeSinceJumpPressed + dt;
    this.timeSinceGrounded = this.grounded ? 0 : this.timeSinceGrounded + dt;
    if (this.grounded) this.airJumpsUsed = 0;
    const airJumps = this.quadLeft > 0 ? this.quadJumps - 1 : this.perks.doubleJump ? 1 : 0;
    if (this.timeSinceJumpPressed <= JUMP_BUFFER_TIME && this.timeSinceGrounded <= COYOTE_TIME) {
      this.velocityY = JUMP_SPEED;
      this.events.jumped = true;
      this.timeSinceJumpPressed = Infinity;
      this.timeSinceGrounded = Infinity;
    } else if (this.timeSinceJumpPressed === 0 && !this.grounded && this.airJumpsUsed < airJumps) {
      // Double jump: once per time in the air (Cloud Boots: three times).
      this.velocityY = DOUBLE_JUMP_SPEED;
      this.events.jumped = true;
      this.airJumpsUsed += 1;
      this.timeSinceJumpPressed = Infinity;
    }

    // Dash: a short burst the way you're moving (or looking, if standing still).
    if (input.consumeManeuver() && this.perks.dash && this.dashCooldown === 0 && !frozen) {
      const moving = dx !== 0 || dz !== 0;
      this.dash(moving ? dx : -sin, moving ? dz : -cos, DASH_SPEED, DASH_TIME);
      this.dashCooldown = DASH_COOLDOWN;
      this.events.dashed = true;
    }
    if (this.keepUp) {
      // Just arrived somewhere: go on as if nothing happened.
      this.keepUp = false;
      this.vel = { x: dx * speed, z: dz * speed };
    } else this.steer(dx * speed, dz * speed, speed, dt);
    // (Nor can you walk on past the end of the lake's shores: that's scenery.)
    if (this.mere && !this.mere.built && this.current.x > 85) {
      const { area } = this.mere;
      if (this.current.x > area[1] - 2) this.vel.x = Math.min(this.vel.x, 0);
      if (this.current.z < area[2] + 2) this.vel.z = Math.max(this.vel.z, 0);
      if (this.current.z > area[3] - 2) this.vel.z = Math.min(this.vel.z, 0);
    }
    let hx = this.vel.x;
    let hz = this.vel.z;
    if (this.dashLeft > 0) {
      this.dashLeft -= dt;
      hx = this.dashDir.x * this.burstSpeed;
      hz = this.dashDir.z * this.burstSpeed;
      this.velocityY = Math.max(this.velocityY, 0); // no falling mid-dash
      // Come out of it at a run (or a walk, if you aren't running) and ease off.
      const out = Math.min(this.burstSpeed, Math.max(WALK_SPEED, speed));
      this.vel = { x: this.dashDir.x * out, z: this.dashDir.z * out };
    }

    // Gravity.
    this.velocityY = Math.max(this.velocityY - GRAVITY * dt, -(this.glideLeft > 0 ? this.glideFall : TERMINAL_FALL_SPEED));
    if (this.soarLeft > 0) this.velocityY = input.ascend ? this.soarClimb : input.descend ? -this.soarClimb * 1.4 : 0;

    // Ladders: W climbs, S goes down, nothing holds on. Jumping lets go.
    const here: [number, number, number] = [this.current.x, this.current.y, this.current.z];
    const ladder = this.ladders.find((l) => onLadder(here, l));
    this.ladder = null;
    if (ladder && this.timeSinceJumpPressed > 0.05 && !frozen) {
      const climb = input.forward * CLIMB_SPEED;
      if (climb !== 0 || !this.grounded) {
        this.velocityY = climb;
        this.events.climbing = climb !== 0;
        this.ladder = ladder;
        if (climb > 0) this.velocityY = Math.max(climb, this.pullUp(ladder));
      }
    }
    this.sinceLadder = this.ladder ? 0 : this.sinceLadder + dt;
    // Jump pads: straight up.
    if (this.grounded && this.velocityY <= 0) {
      const pad = this.jumpPads.find((j) => onPad(here, j.pos, PAD_RADIUS));
      if (pad) {
        this.velocityY = pad.power;
        this.events.padded = true;
      }
    }

    const desired = { x: hx * dt, y: this.velocityY * dt, z: hz * dt };
    const onFloor = this.grounded && this.velocityY <= 0;
    const floorBefore = this.floor;
    if (onFloor && floorBefore) {
      // Uphill, the same speed along the slope is less over the ground.
      const flat = Math.hypot(hx, hz);
      const grade = flat > 0.01 ? rise(floorBefore, hx, hz) / flat : 0;
      if (grade > 0) {
        const k = Math.min(1 / Math.hypot(1, grade), RISE_SPEED / (flat * grade));
        desired.x *= k;
        desired.z *= k;
      }
      // Follow the floor, easing out any error in height (standing on an edge
      // it isn't an error; snapping to the ground takes care of those).
      const off = floorBefore.y + HOVER - this.current.y;
      desired.y = rise(floorBefore, desired.x, desired.z) + (Math.abs(off) < 0.05 ? off : 0);
    }
    this.controller.computeColliderMovement(this.collider, desired);
    let moved = this.controller.computedMovement();
    if (onFloor && Math.hypot(moved.x, moved.z) < Math.hypot(desired.x, desired.z) * 0.6 && this.onlyFloorTouched()) {
      // The floor itself caught us, with nothing in the way: once more, a
      // little higher.
      desired.y += 0.01;
      this.controller.computeColliderMovement(this.collider, desired);
      moved = this.controller.computedMovement();
    }
    const wasGrounded = this.grounded;
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && !wasGrounded && this.velocityY < 0) this.events.landed = Math.max(this.events.landed, -this.velocityY);
    if (this.grounded) this.events.walked += Math.hypot(moved.x, moved.z);
    if (this.dashLeft <= 0 && this.sinceLadder > 0.4) this.bump(desired.x, desired.z, moved.x, moved.z, dt);
    this.velocity.set(moved.x / dt, moved.y / dt, moved.z / dt);

    if (this.grounded && this.velocityY < 0) this.velocityY = 0;
    // Bumped our head on a ceiling: stop rising.
    if (this.velocityY > 0 && moved.y < desired.y * 0.5) this.velocityY = 0;

    const t = this.body.translation();
    const before = this.current.y + this.snug;
    this.current.set(t.x + moved.x, t.y + moved.y, t.z + moved.z);
    this.settle(before, floorBefore, onFloor, moved.x, moved.z, dt);
    this.body.setNextKinematicTranslation(this.current);
    this.world.step();
  }

  // Blend between the last two physics steps. alpha is 0..1.
  interpolate(alpha: number): THREE.Vector3 {
    return this.renderPosition.lerpVectors(this.previous, this.current, alpha);
  }

  // How far from there the camera and your body should be drawn: on the floor
  // exactly, and gliding up stairs as if they were a slope.
  stepLag(alpha: number): number {
    return this.stepBefore + (this.stepOffset + this.snug - this.stepBefore) * alpha;
  }
}

// How far the capsule's middle is from your position, at that size.
function middle(size: number, crouched: boolean): number {
  return FEET * (size - 1) - (crouched ? (CROUCH_DROP / 2) * size : 0);
}

// The height a floor gains over (dx, dz).
function rise(f: Floor | null, dx: number, dz: number): number {
  return f ? -(f.nx * dx + f.nz * dz) / f.ny : 0;
}
