// Ditchquid in your browser: the scoreboard and round clock, the ball (where
// the server says it is, smoothed), jinx bolts, team rings, goal banners,
// and what a click does (throw the ball if you have it, else cast a jinx).
// Everything that counts is decided on the server (DitchquidRoom).

import * as THREE from "three";
import { DQ, DQ_TEAMS } from "../../../shared/src/ditchquid.ts";
import type { Level } from "../../../shared/src/levels/types.ts";
import type { RoundState, ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { BotControls } from "../BotControls.ts";
import { cheer } from "../levels/Crowd.ts";
import { thing } from "../graphics/beast.ts";
import { type Comet, Comets } from "../graphics/Comets.ts";
import { celebrate, impact, SPARKS } from "../graphics/effects.ts";
import { halo } from "../graphics/held.ts";
import { particles } from "../graphics/Particles.ts";
import { Track } from "../motion/Track.ts";
import type { RemotePlayers } from "../RemotePlayers.ts";
import type { ServerClock } from "../ServerClock.ts";

type Hooks = {
  send: (msg: { t: "dqThrow"; d: Vec3 } | { t: "dqJinx"; o: Vec3; d: Vec3 } | { t: "bots"; action: "add" | "remove" }) => void;
  myId: () => number;
  slow: (seconds: number, factor: number) => void;
  feed: (text: string) => void;
};

const BALL_DELAY_MS = 100; // draw the ball this far in the past, between updates
const UP = new THREE.Vector3(0, 1, 0);
const clockText = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// A jinx on its way.
function jinx(o: Vec3, d: Vec3): Comet {
  const [core, edge] = SPARKS.hex;
  return { at: new THREE.Vector3(...o), going: new THREE.Vector3(...d).multiplyScalar(DQ.jinx.speed), gravity: 0, radius: 0.24, tail: 0.14, age: 0, core: new THREE.Color(core), edge: new THREE.Color(edge), stuff: "hex", seed: Math.random() };
}

function el(tag: string, id: string, parent: HTMLElement, className = ""): HTMLElement {
  const node = document.createElement(tag);
  if (id) node.id = id;
  if (className) node.className = className;
  parent.appendChild(node);
  return node;
}

export class Ditchquid {
  private scene: THREE.Scene;
  private clock: ServerClock;
  private remotes: RemotePlayers;
  private hooks: Hooks;
  private level: Level;
  private bots: BotControls;
  private ball: THREE.Group;
  private light = halo("#ff8a2a", 1.5);
  private wasAt = new THREE.Vector3();
  private rolling = new THREE.Vector3(0, 1.6, 0); // round this, this fast (radians/s)
  private track = new Track<null>(); // the ball's way through the air
  carrier: number | null = null;
  private teams = new Map<number, 0 | 1>();
  private score: [number, number] = [0, 0];
  private state: RoundState = "waiting";
  private endsAt: number | null = null;
  private jinxes = new Map<number, { o: Vec3; d: Vec3; time: number; comet: Comet }>();
  private comets: Comets;
  private lastFrame = 0;
  private glow = 0; // seconds since it last left light behind
  private jinxReadyAt = 0;
  private scoreEl: HTMLElement;
  private timerEl: HTMLElement;
  private roleEl: HTMLElement;
  private bannerEl: HTMLElement;
  private resultsEl: HTMLElement;
  private holdEl: HTMLElement;
  private bannerTimer: number | undefined;
  private hud: HTMLElement[] = [];

  constructor(scene: THREE.Scene, hud: HTMLElement, clock: ServerClock, level: Level, roomName: string, remotes: RemotePlayers, hooks: Hooks) {
    this.scene = scene;
    this.clock = clock;
    this.remotes = remotes;
    this.hooks = hooks;
    this.level = level;
    this.comets = new Comets(scene);
    this.bots = new BotControls((action) => hooks.send({ t: "bots", action }));

    const panel = el("div", "run", hud);
    el("div", "run-name", panel).textContent = roomName;
    this.scoreEl = el("div", "dq-score", panel);
    this.timerEl = el("div", "run-timer", panel);
    this.roleEl = el("div", "run-progress", panel);
    this.bannerEl = el("div", "banner", hud);
    this.resultsEl = el("div", "results", hud);
    this.resultsEl.hidden = true;
    this.holdEl = el("div", "dq-hold", hud);
    this.holdEl.textContent = "You have the ball! Click to throw it through their hoops";
    this.holdEl.hidden = true;
    this.hud.push(panel, this.bannerEl, this.resultsEl, this.holdEl);
    this.showScore();

    // The ball: red leather, with light coming through its seams, and around
    // it (you have to find it from the other end of the pitch).
    this.ball = thing("ditchquid");
    this.ball.traverse((o) => o instanceof THREE.Mesh && (o.material as THREE.MeshLambertMaterial).emissive.set("#a8321a"));
    this.ball.add(this.light);
    this.ball.scale.setScalar(DQ.ball.radius);
    this.ball.position.set(...(level.ditchquid?.ball ?? [0, 10, 0]));
    this.wasAt.copy(this.ball.position);
    scene.add(this.ball);
  }

  get myTeam(): 0 | 1 | null {
    return this.teams.get(this.hooks.myId()) ?? null;
  }

  get playing(): boolean {
    return this.state === "playing";
  }

  // Handles the messages that are Ditchquid's; returns false for the rest.
  onMessage(msg: ServerMsg): boolean {
    const me = this.hooks.myId();
    switch (msg.t) {
      case "round":
        this.state = msg.state;
        this.endsAt = msg.endsAt;
        if (msg.state !== "ended") this.resultsEl.hidden = true;
        if (msg.state === "countdown") this.banner("Get ready! Mount up...", 1800);
        if (msg.state === "playing") {
          sound.fx("go", { volume: 0.7 });
          this.banner("Go! Grab the ball", 2200);
          cheer(3);
          sound.fx("crowd", { volume: 0.35 });
        }
        if (msg.state === "ended") sound.play("bell", { volume: 0.6 });
        this.updateRole();
        return true;
      case "roundResult":
        this.resultsEl.replaceChildren();
        el("h2", "", this.resultsEl).textContent = msg.title;
        for (const line of msg.lines) el("div", "", this.resultsEl).textContent = line;
        this.resultsEl.hidden = false;
        return true;
      case "botCount":
        this.bots.update(msg.count, msg.max);
        return true;
      case "dqTeams":
        this.teams.clear();
        msg.teams.forEach((ids, team) => ids.forEach((id) => this.teams.set(id, team as 0 | 1)));
        this.remotes.forEachId((id) => {
          const t = this.teams.get(id);
          this.remotes.setTeam(id, t === undefined ? null : DQ_TEAMS[t].color);
        });
        this.updateRole();
        return true;
      case "dqScore":
        this.score = msg.score;
        this.showScore();
        return true;
      case "dqBall": {
        this.clock.note(msg.time);
        const had = this.carrier;
        this.carrier = msg.carrier;
        if (had !== msg.carrier) {
          this.track.clear();
          if (msg.carrier === me) {
            sound.play("pickup", { volume: 0.8 });
            this.hooks.feed("You have the ball!");
          }
        }
        this.track.push(msg.time, msg.p, 0, null);
        this.holdEl.hidden = this.carrier !== me;
        this.updateRole();
        return true;
      }
      case "dqGoal": {
        const team = DQ_TEAMS[msg.team];
        const mine = msg.team === this.myTeam;
        this.banner(`GOAL! ${team.name} +${DQ.goalPoints}`, 2500);
        this.bannerEl.style.color = team.color;
        sound.fx(mine ? "levelUp" : "sting", { volume: 0.8 });
        const hoop = this.level.ditchquid?.hoops[msg.hoop];
        if (hoop) celebrate(hoop.pos, team.color, "#ffe58a", 4);
        cheer(5);
        sound.fx("crowd", { volume: 0.6 });
        return true;
      }
      case "dqJinxCast": {
        this.jinxes.set(msg.id, { o: msg.o, d: msg.d, time: msg.time, comet: jinx(msg.o, msg.d) });
        sound.fx("blink", { at: msg.by === me ? null : msg.o, rate: 1.6, volume: 0.5 });
        return true;
      }
      case "dqJinxEnd": {
        this.jinxes.delete(msg.id);
        impact("hex", msg.p, null);
        if (msg.hit === me) {
          this.hooks.slow(DQ.jinx.slowMs / 1000, DQ.jinx.slowFactor);
          this.banner("Jinxed! Slowed for a moment", 1500);
          sound.fx("sting", { volume: 0.6 });
        } else if (msg.hit !== null) {
          this.remotes.glow(msg.hit, "#c58fff", DQ.jinx.slowMs);
        }
        return true;
      }
      default:
        return false;
    }
  }

  // A click: throw the ball if you're holding it, else cast a jinx. Returns
  // whether you did either.
  click(origin: THREE.Vector3, dir: THREE.Vector3): boolean {
    if (this.state !== "playing") return false;
    const d: Vec3 = [dir.x, dir.y, dir.z];
    if (this.carrier === this.hooks.myId()) {
      this.hooks.send({ t: "dqThrow", d });
      sound.fx("blink", { rate: 0.8, volume: 0.6 });
      return true;
    }
    const now = performance.now();
    if (now < this.jinxReadyAt) return false;
    this.jinxReadyAt = now + DQ.jinx.cooldownMs;
    this.hooks.send({ t: "dqJinx", o: [origin.x, origin.y, origin.z], d });
    return true;
  }

  // eyes: the camera in first person (else null). me, yaw: where you are, and
  // the way you face.
  update(now: number, eyes: THREE.Camera | null, me: THREE.Vector3, yaw: number): void {
    // (Its glow grows with the distance: the pitch is 170 m long.)
    this.light.scale.setScalar(Math.max(1, this.ball.position.distanceTo(me) / 30));
    // The clock.
    const left = this.endsAt === null ? 0 : this.endsAt - this.clock.now();
    this.timerEl.textContent =
      this.state === "playing" ? clockText(left) : this.state === "countdown" ? `Starting in ${Math.max(1, Math.ceil(left / 1000))}` : this.state === "ended" ? `Next match in ${Math.max(1, Math.ceil(left / 1000))}` : "—";
    // The ball: in your hands, in someone else's, or flying (smoothed).
    if (this.carrier === this.hooks.myId()) {
      // In front of you; in third person, under your arm.
      if (eyes) this.ball.position.set(0, -0.45, -0.9).applyQuaternion(eyes.quaternion).add(eyes.position);
      else this.ball.position.set(0.42, 0.12, -0.3).applyAxisAngle(UP, yaw).add(me);
    } else if (this.carrier !== null) {
      const p = this.remotes.positionOf(this.carrier);
      if (p) this.ball.position.set(p[0], p[1] + 0.2, p[2]);
    } else {
      const at = this.track.pose(this.clock.now() - BALL_DELAY_MS);
      if (at) this.ball.position.set(at.x, at.y, at.z);
    }
    this.spin(now);
    // Jinx bolts fly straight.
    this.comets.begin(now / 1000);
    for (const j of this.jinxes.values()) {
      const t = Math.max(0, (this.clock.now() - j.time) / 1000);
      const m = Math.min(DQ.jinx.range, t * DQ.jinx.speed);
      j.comet.at.set(j.o[0] + j.d[0] * m, j.o[1] + j.d[1] * m, j.o[2] + j.d[2] * m);
      j.comet.age = t;
      this.comets.add(j.comet);
    }
    this.comets.end();
  }

  // It rolls the way it flies, trailing light.
  private spin(now: number): void {
    const { ball, wasAt, rolling } = this;
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    const went = ball.position.clone().sub(wasAt);
    const from = wasAt.clone();
    wasAt.copy(ball.position);
    const speed = went.length() / dt;
    const held = this.carrier !== null;
    const want = held || speed > 60 ? new THREE.Vector3(0, 0.6, 0) : UP.clone().cross(went).multiplyScalar(0.35 / dt).add(new THREE.Vector3(0, 0.9, 0));
    rolling.lerp(want, 1 - Math.exp(-dt * 7));
    const fast = rolling.length();
    if (fast > 0.01) ball.rotateOnWorldAxis(rolling.clone().divideScalar(fast), fast * dt);
    this.glow += dt;
    if (held || this.glow < 0.03) return;
    this.glow = 0;
    const n = speed > 60 ? 1 : Math.min(5, 1 + Math.floor(went.length() / 0.18));
    for (let i = 1; i <= n; i++) particles.emit({ at: from.clone().lerp(ball.position, i / n), count: 1, even: true, color: "#ff9a3a", color2: "#ffc46a", size: 0.6, grow: 0.5, alpha: 0.17, life: 0.26 });
    if (Math.random() < 0.35) particles.emit({ at: ball.position, kind: "spark", count: 1, color: "#fff0c0", color2: "#ff9a3a", spread: 0.4, speed: 0.6, gravity: 2.5, size: 0.05, stretch: 0.05, life: 0.7 });
  }

  private showScore(): void {
    this.scoreEl.replaceChildren();
    for (const team of [0, 1] as const) {
      const span = el("span", "", this.scoreEl, "dq-team");
      span.style.color = DQ_TEAMS[team].color;
      span.textContent = `${DQ_TEAMS[team].name} ${this.score[team]}`;
      if (team === 0) el("span", "", this.scoreEl, "dq-sep").textContent = " · ";
    }
  }

  private updateRole(): void {
    const team = this.myTeam;
    if (this.state === "waiting") this.roleEl.textContent = "Waiting for 2+ players · Esc to add bots";
    else if (team === null) this.roleEl.textContent = "Joining a team...";
    else {
      const t = DQ_TEAMS[team];
      this.roleEl.textContent = this.carrier === this.hooks.myId() ? "You have the ball: throw it!" : `You fly for the ${t.name}: score at the ${team ? "red" : "blue"} end`;
      this.roleEl.style.color = t.color;
    }
  }

  private banner(text: string, ms: number): void {
    this.bannerEl.textContent = text;
    this.bannerEl.style.color = "";
    this.bannerEl.classList.add("show");
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.bannerEl.classList.remove("show"), ms);
  }

  dispose(): void {
    this.scene.remove(this.ball);
    this.jinxes.clear();
    this.comets.dispose();
    for (const node of this.hud) node.remove();
  }
}
