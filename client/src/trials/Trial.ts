// What a trial adds beyond jumping (Phase 16): star orbs to collect, rune
// plates to step on in order, a sealed finish that opens when they're done,
// and boss fights with hearts, a health bar, and attacks to dodge.
//
// As everywhere else, the server decides; this draws what it says. The one
// exception is your own bolts at a boss, drawn the moment you click (like
// spells in the arena) and matched up with the server's copy.

import * as THREE from "three";
import { SPELLS } from "../../../shared/src/combat.ts";
import type { Level, Task } from "../../../shared/src/levels/types.ts";
import type { ClientMsg, ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import { BossView } from "../bosses/BossView.ts";
import { blink, celebrate } from "../graphics/effects.ts";
import { magicOrb } from "../graphics/held.ts";
import { magic, type MagicMesh, place } from "../graphics/magic.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import { Spells } from "../royale/Spells.ts";
import type { ServerClock } from "../ServerClock.ts";
import { quality } from "../quality.ts";

// ---- Runes cut into stone plates (the plates themselves: levels/buildLevel.ts) ----

function runeTexture(symbol: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.scale(2, 2);
  g.lineCap = "round";
  const draw = (): void => {
    for (const [r, w] of [[57, 2.5], [51, 1.2]]) {
      g.lineWidth = w;
      g.beginPath();
      g.arc(64, 64, r, 0, 7);
      g.stroke();
    }
    g.lineWidth = 1.6;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r = i % 6 ? 53 : 47;
      g.beginPath();
      g.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      g.lineTo(64 + Math.cos(a) * 55, 64 + Math.sin(a) * 55);
      g.stroke();
    }
    g.lineWidth = 5;
    g.beginPath();
    if (symbol === "sun") {
      g.arc(64, 64, 15, 0, 7);
      g.fill();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(64 + Math.cos(a) * 23, 64 + Math.sin(a) * 23);
        g.lineTo(64 + Math.cos(a) * (i % 2 ? 32 : 38), 64 + Math.sin(a) * (i % 2 ? 32 : 38));
        g.stroke();
      }
    } else if (symbol === "moon") {
      // A crescent: a disc with a smaller one taken out of its open side.
      const [R, r, tip] = [35, 29, 0.66];
      const off = R * Math.sin(tip);
      const inner = Math.asin(off / r);
      g.arc(66, 64, R, tip, -tip);
      g.arc(66 + R * Math.cos(tip) - r * Math.cos(inner), 64, r, -inner, inner, true);
      g.fill();
    } else if (symbol === "star") {
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 14 : 36;
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
    } else {
      // A flame.
      g.moveTo(66, 26);
      g.bezierCurveTo(70, 46, 92, 58, 88, 80);
      g.bezierCurveTo(85, 98, 44, 98, 40, 78);
      g.bezierCurveTo(38, 66, 48, 60, 50, 50);
      g.bezierCurveTo(58, 56, 66, 44, 66, 26);
      g.fill();
    }
  };
  g.strokeStyle = g.fillStyle = "#b48cff";
  g.shadowColor = "#7a35ff";
  g.shadowBlur = 22;
  draw();
  g.shadowBlur = 0;
  g.strokeStyle = g.fillStyle = "#dcc6ff";
  draw();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
type Rune = { face: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; beam: MagicMesh; lit: boolean };

const IDLE = "#77699c"; // a rune that sleeps

export type TrialHooks = { send: (msg: ClientMsg) => void; feed: (text: string) => void };

export class Trial {
  private scene: THREE.Scene;
  private hooks: TrialHooks;
  private tasks: Task[];
  private done = new Set<string>();
  private orbMeshes = new Map<string, THREE.Object3D[]>();
  private runes = new Map<string, Rune[]>();
  private wrongUntil = 0;
  private seal: MagicMesh | null = null;
  private taskEl: HTMLElement;
  private heartsEl: HTMLElement;
  private boss: BossView | null = null;
  private spells: Spells;
  private seq = 0;
  private readyAt = 0;
  private hearts = 3;

  constructor(scene: THREE.Scene, hud: HTMLElement, clock: ServerClock, level: Level, hooks: TrialHooks) {
    this.scene = scene;
    this.hooks = hooks;
    this.tasks = level.course?.tasks ?? [];
    this.spells = new Spells(scene, clock, level.boxes);
    this.taskEl = document.createElement("div");
    this.taskEl.id = "trial-tasks";
    hud.appendChild(this.taskEl);
    this.heartsEl = document.createElement("div");
    this.heartsEl.id = "trial-hearts";
    this.heartsEl.hidden = true;
    hud.appendChild(this.heartsEl);

    for (const task of this.tasks) {
      if (task.kind === "orbs") {
        this.orbMeshes.set(
          task.id,
          task.points.map((p) => {
            const m = magicOrb(task.color ?? "#ffe58a", 0.34);
            m.position.set(...p);
            scene.add(m);
            return m;
          }),
        );
      } else if (task.kind === "runes") {
        this.runes.set(task.id, task.points.map((p, i) => this.rune(p, task.symbols[i])));
      } else {
        this.boss = new BossView(scene, hud, clock, task.boss, task.home);
      }
    }
    if (this.tasks.length && level.course) {
      const f = level.course.finish;
      const size = [f.max[0] - f.min[0], 3.4, f.max[2] - f.min[2]];
      this.seal = magic("barrier", { color: "#b48cff", size: 1 }, new THREE.BoxGeometry(size[0], size[1], size[2]));
      this.seal.material.uniforms.fade.value = 0.42; // (the runes are inside it: you have to see them)
      this.seal.position.set((f.min[0] + f.max[0]) / 2, f.min[1] + size[1] / 2, (f.min[2] + f.max[2]) / 2);
      scene.add(this.seal);
      place(this.seal);
    }
    this.renderTasks();
  }

  private rune(p: Vec3, symbol: string): Rune {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTexture(symbol), color: IDLE, toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    face.position.set(p[0], p[1] + 0.055, p[2]);
    // Awake: light rises out of it.
    const beam = magic("curtain", { color: "#b48cff", size: 0.84, height: 1.5, strength: 0.8 });
    beam.position.set(p[0], p[1] + 0.05, p[2]);
    beam.visible = false;
    this.scene.add(face, beam);
    place(beam);
    return { face, beam, lit: false };
  }

  get hasBoss(): boolean {
    return this.boss !== null;
  }

  // Inside the boss arena? (Clicks cast bolts there.)
  inArena(p: THREE.Vector3): boolean {
    const t = this.tasks.find((x) => x.kind === "boss");
    if (!t || t.kind !== "boss") return false;
    const z = t.arena;
    return p.x >= z.min[0] && p.x <= z.max[0] && p.y >= z.min[1] && p.y <= z.max[1] && p.z >= z.min[2] && p.z <= z.max[2];
  }

  // Left click in the arena: a bolt at the boss.
  // Returns whether you cast one.
  attack(origin: THREE.Vector3, dir: THREE.Vector3, playerPos: THREE.Vector3): boolean {
    if (!this.boss?.fighting || !this.inArena(playerPos)) return false;
    const now = performance.now();
    if (now < this.readyAt) return false;
    this.readyAt = now + 450;
    this.seq += 1;
    const o: Vec3 = [round3(origin.x), round3(origin.y), round3(origin.z)];
    const d: Vec3 = [dir.x, dir.y, dir.z];
    this.spells.castLocal(this.seq, "bolt", o, [d]);
    this.hooks.send({ t: "cast", spell: "bolt", o, d, seq: this.seq });
    sound.fx("bolt");
    return true;
  }

  // How far along your aim (from, unit dir) the boss is, or null.
  firstAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number): number | null {
    return this.boss?.firstAlong(from, dir, range) ?? null;
  }

  private renderTasks(): void {
    this.taskEl.replaceChildren();
    this.taskEl.hidden = this.tasks.length === 0;
    for (const t of this.tasks) {
      const row = document.createElement("div");
      const done = this.done.has(t.id);
      row.className = done ? "done" : "";
      let text = t.label;
      if (t.kind === "orbs") {
        const got = this.orbMeshes.get(t.id)!.filter((m) => !m.visible).length;
        text += ` (${got}/${t.points.length})`;
      } else if (t.kind === "runes") {
        const got = this.runes.get(t.id)!.filter((r) => r.lit).length;
        text += ` (${got}/${t.points.length})`;
      }
      row.textContent = `${done ? "✓" : "○"} ${text}`;
      this.taskEl.appendChild(row);
    }
    if (this.seal) this.seal.visible = this.tasks.some((t) => !this.done.has(t.id));
  }

  // Back to the start: everything comes back.
  reset(): void {
    this.done.clear();
    for (const list of this.orbMeshes.values()) for (const m of list) m.visible = true;
    for (const list of this.runes.values()) for (const r of list) this.light(r, false);
    this.hearts = 3;
    this.renderHearts();
    this.renderTasks();
  }

  private light(r: Rune, on: boolean): void {
    r.lit = r.beam.visible = on;
    r.face.material.color.set(on ? "#ffffff" : IDLE).multiplyScalar(on && quality() === "ultra" ? 2.2 : 1);
  }

  private renderHearts(): void {
    this.heartsEl.textContent = "♥".repeat(this.hearts) + "♡".repeat(Math.max(0, 3 - this.hearts));
  }

  // Returns true if it was a trial message.
  onMessage(msg: ServerMsg, myId: number): boolean {
    if (this.boss?.onMessage(msg)) return true;
    switch (msg.t) {
      case "task": {
        const task = this.tasks.find((t) => t.id === msg.id);
        if (!task) return true;
        const got = new Set(msg.got);
        if (task.kind === "orbs") {
          this.orbMeshes.get(task.id)!.forEach((m, i) => {
            const take = got.has(i) && m.visible;
            if (take) {
              celebrate(m.position.toArray(), task.color ?? "#ffe58a");
              sound.fx("ward");
            }
            m.visible = !got.has(i);
          });
        } else if (task.kind === "runes") {
          this.runes.get(task.id)!.forEach((r, i) => {
            if (got.has(i) && !r.lit) {
              sound.fx("checkpoint");
              celebrate(r.face.position.toArray(), "#b48cff", "#ffffff", 0.6);
            }
            this.light(r, got.has(i));
          });
          if (msg.wrong) {
            this.wrongUntil = performance.now() + 600;
            sound.play("error");
          }
        }
        if (msg.done && !this.done.has(task.id)) {
          this.done.add(task.id);
          sound.fx("levelUp");
          if (this.tasks.every((t) => this.done.has(t.id)) && this.seal) {
            blink(this.seal.position.toArray(), "#e2ccff", "#7a35ff");
            celebrate(this.seal.position.toArray(), "#b48cff", "#ffffff", 2.5);
            sound.fx("portal");
          }
        }
        if (!msg.done) this.done.delete(task.id);
        this.renderTasks();
        return true;
      }
      case "hearts": {
        const lost = msg.hearts < this.hearts;
        this.hearts = msg.hearts;
        this.renderHearts();
        if (lost) sound.play(["punchHeavy0", "punchHeavy1"]);
        return true;
      }
      case "spell":
        if (msg.spell !== "bolt") return false;
        this.spells.started(msg.id, msg.spell, msg.o, msg.d, msg.time, msg.caster === myId ? `${msg.seq}:${msg.k}` : null);
        if (msg.caster !== myId) sound.fx("bolt", { at: msg.o, volume: 0.6 });
        return true;
      case "spellEnd":
        this.spells.ended(msg.id, msg.p);
        sound.play(msg.hit === -1 ? ["punch0", "punch1"] : "glass", { at: msg.p, volume: 0.6 });
        return true;
      default:
        return false;
    }
  }

  // ground: the floor's height under a point.
  update(time: number, ground: Ground): void {
    const now = performance.now();
    for (const list of this.orbMeshes.values()) {
      list.forEach((m, i) => {
        m.rotation.y = time * 1.5 + i;
        m.position.y += Math.sin(time * 2 + i) * 0.003;
      });
    }
    const wrong = now < this.wrongUntil;
    for (const list of this.runes.values()) {
      for (const r of list) if (!r.lit) r.face.material.color.set(wrong ? "#ff4a3d" : IDLE);
    }
    this.heartsEl.hidden = !this.boss?.fighting;
    this.boss?.update(ground);
    this.spells.update();
  }

  dispose(): void {
    this.spells.dispose();
    this.taskEl.remove();
    this.heartsEl.remove();
    this.boss?.dispose();
  }
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
void SPELLS;
