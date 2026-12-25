// Capture the flag on screen: the two flags (at their stands, on someone's
// back, or stuck in the ground where they were dropped) and the score.

import * as THREE from "three";
import type { CtfFlag, ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { thing } from "../graphics/beast.ts";
import { celebrate, dustRing } from "../graphics/effects.ts";
import { discard } from "../graphics/screen.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import { FlagCloth } from "./flagCloth.ts";

const COLORS = ["#ff4a4a", "#4a8cff"];
const NAMES = ["Red", "Blue"];

// Someone's place: their middle, which way they face, how big they are.
export type Carrier = { at: THREE.Vector3; yaw: number; size: number };
type FlagView = { pole: THREE.Group; cloth: FlagCloth; state: CtfFlag; falling: number }; // falling: how fast (m/s)
type Hooks = { whereIs: (id: number) => Carrier | null; myTeam: () => 0 | 1 | null; myId: () => number };

const UP = new THREE.Vector3(0, 1, 0);
const CARRIED = new THREE.Euler(0.2, 0, -0.1); // on their back, leaning away from their head
const DROPPED = new THREE.Euler(0.3, 0, 0.26); // stuck in the ground

export class CtfView {
  private scene: THREE.Scene;
  private flags: FlagView[];
  private scoreEl: HTMLElement;
  private hooks: Hooks;
  private last = 0;

  constructor(scene: THREE.Scene, hud: HTMLElement, stands: [Vec3, Vec3], hooks: Hooks) {
    this.scene = scene;
    this.hooks = hooks;
    this.flags = stands.map((p, team) => {
      const pole = thing("flagpole", { team: COLORS[team] });
      const cloth = new FlagCloth(COLORS[team], team ? "moon" : "sun");
      pole.position.set(...p);
      scene.add(pole, cloth.mesh);
      return { pole, cloth, state: { state: "home", p, carrier: null } as CtfFlag, falling: 0 };
    });
    this.scoreEl = document.createElement("div");
    this.scoreEl.id = "ctf-score";
    hud.appendChild(this.scoreEl);
    this.show([0, 0], 3);
  }

  onMessage(msg: ServerMsg): boolean {
    if (msg.t !== "ctf") return false;
    msg.flags.forEach((f, team) => {
      const v = this.flags[team];
      if (f.state === "carried" && v.state.state !== "carried") sound.fx("sting", { rate: 1.3, volume: 0.6 });
      if (f.state === "home" && v.state.state !== "home") celebrate([f.p[0], f.p[1] + 1.2, f.p[2]], COLORS[team], "#ffffff", 1.5);
      v.state = f;
    });
    this.show(msg.score, msg.toWin);
    return true;
  }

  private show(score: [number, number], toWin: number): void {
    const status = (team: 0 | 1) => {
      const f = this.flags[team].state;
      if (f.state === "home") return "at home";
      if (f.state === "dropped") return "dropped!";
      return f.carrier === this.hooks.myId() ? "YOU have it!" : "taken!";
    };
    const mine = this.hooks.myTeam();
    this.scoreEl.replaceChildren();
    const line = document.createElement("div");
    line.className = "ctf-line";
    line.innerHTML = "";
    for (const team of [0, 1] as const) {
      const span = document.createElement("span");
      span.style.color = COLORS[team];
      span.textContent = `${NAMES[team]}${mine === team ? " (you)" : ""} ${score[team]}`;
      line.appendChild(span);
      if (team === 0) line.appendChild(document.createTextNode(` — `));
    }
    const flags = document.createElement("div");
    flags.className = "ctf-flags";
    flags.textContent = `First to ${toWin} · Red flag ${status(0)} · Blue flag ${status(1)}`;
    this.scoreEl.append(line, flags);
  }

  // ground: the floor's height under a point.
  update(time: number, ground: Ground): void {
    const dt = Math.min(0.1, Math.max(0, time - this.last));
    this.last = time;
    for (const v of this.flags) {
      const { pole, state } = v;
      const carrier = state.state === "carried" && state.carrier !== null ? this.hooks.whereIs(state.carrier) : null;
      let floor: number | null = null;
      if (carrier) {
        // Slung over their back.
        const { at, yaw, size } = carrier;
        pole.rotation.copy(CARRIED);
        pole.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
        pole.position.set(0.1, -0.25, 0.26).multiplyScalar(size).applyAxisAngle(UP, yaw).add(at);
        v.falling = 0;
      } else if (state.state === "dropped") {
        // Down it comes, and stays stuck in the ground.
        const [x, y, z] = state.p;
        pole.rotation.copy(DROPPED);
        if (Math.hypot(pole.position.x - x, pole.position.z - z) > 0.01) pole.position.set(x, y + 0.3, z);
        floor = ground(x, pole.position.y, z, 0.5, 40);
        if (floor !== null && pole.position.y > floor - 0.08) {
          v.falling += 14 * dt;
          pole.position.y -= v.falling * dt;
          if (pole.position.y <= floor - 0.08) {
            pole.position.y = floor - 0.08;
            dustRing([x, floor, z], 0.9, 0.6);
            sound.play("softHeavy", { at: [x, floor, z], volume: 0.5 });
          }
        } else v.falling = 0;
      } else {
        pole.rotation.set(0, 0, 0);
        pole.position.set(...state.p);
        v.falling = 0;
      }
      v.cloth.update(pole, time, dt, floor);
    }
  }

  dispose(): void {
    for (const { pole, cloth } of this.flags) {
      this.scene.remove(pole, cloth.mesh);
      discard(pole);
      discard(cloth.mesh);
    }
    this.scoreEl.remove();
  }
}
