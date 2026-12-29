// Errands, as you see them (shared/src/quests.ts has the list, the server keeps
// the score): the things lying about for you to find, the mark over whoever has
// something to ask or is waiting for you, what they and you say about it, and
// the list at the top left.

import * as THREE from "three";
import type { QuestDoMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { findQuest, gotAll, type ItemKind, type Quest, type QuestLog, QUESTS, TAKE_REACH, WHERE } from "../../../shared/src/quests.ts";
import { sound } from "../audio/Sound.ts";
import { particles } from "../graphics/Particles.ts";
import { discard } from "../graphics/screen.ts";
import type { Choice, Speaker } from "../npcs/Npcs.ts";
import { el } from "./elements.ts";

const SEEN = 70; // m: from how far the marks and the things are drawn

// ---- The things ----

export type Shape = [geometry: THREE.BufferGeometry, color: string, at: Vec3, scale?: Vec3, turn?: Vec3, glow?: number];
export const ball = () => new THREE.SphereGeometry(1, 16, 12);
export const rod = (r: number, long: number) => new THREE.CylinderGeometry(r, r, long, 10);
export const ring = (r: number, thick: number) => new THREE.TorusGeometry(r, thick, 8, 24);

const SHAPES: Record<ItemKind, () => Shape[]> = {
  // A cushion of moss with little lamps on stalks.
  moss: () => [
    [ball(), "#3f6b3a", [0, 0.06, 0], [0.24, 0.1, 0.2]],
    [ball(), "#4d7f45", [0.13, 0.06, 0.08], [0.13, 0.09, 0.13]],
    ...[[0, 0.3, 0], [0.12, 0.24, 0.07], [-0.13, 0.22, 0.04], [0.03, 0.2, -0.13]].flatMap(([x, y, z]): Shape[] => [
      [rod(0.008, y), "#6f9a5a", [x, y / 2, z]],
      [ball(), "#6fd8ff", [x, y, z], [0.045, 0.055, 0.045], undefined, 1.6],
    ]),
  ],
  // A round pink bulb with two leaves to pick it up by, and roots for feet.
  bulb: () => [
    [ball(), "#e0679a", [0, 0.17, 0], [0.16, 0.17, 0.16]],
    [new THREE.ConeGeometry(0.08, 0.16, 12), "#f0a0c0", [0, 0.37, 0]],
    [ball(), "#5fae4a", [0.09, 0.45, 0], [0.12, 0.025, 0.05], [0, 0, 0.6]],
    [ball(), "#5fae4a", [-0.09, 0.45, 0], [0.12, 0.025, 0.05], [0, 0, -0.6]],
    [ball(), "#e8d3b0", [0.07, 0.02, 0.05], [0.05, 0.03, 0.08]],
    [ball(), "#e8d3b0", [-0.07, 0.02, 0.05], [0.05, 0.03, 0.08]],
  ],
  chime: () => [[ring(0.12, 0.015), "#cfd8ea", [0, 0.4, 0], undefined, [Math.PI / 2, 0, 0]], ...[-0.09, 0, 0.09].map((x, i): Shape => [rod(0.015, 0.2 + i * 0.05), "#e6ecf8", [x, 0.27 - i * 0.025, 0]])],
  book: () => [
    [new THREE.BoxGeometry(0.34, 0.03, 0.44), "#7a2f3a", [0, 0.02, 0]],
    [new THREE.BoxGeometry(0.31, 0.07, 0.41), "#efe4c8", [0.01, 0.07, 0]],
    [new THREE.BoxGeometry(0.34, 0.03, 0.44), "#7a2f3a", [0, 0.12, 0]],
    [new THREE.BoxGeometry(0.03, 0.13, 0.44), "#5f222c", [-0.17, 0.07, 0]],
    [new THREE.BoxGeometry(0.04, 0.005, 0.2), "#e8c547", [0.05, 0.075, 0.27]],
  ],
  braid: () => [0, 1, 2].map((i): Shape => [ring(0.16, 0.022), ["#9fbf5a", "#c9b95a", "#7fa04a"][i], [0, 0.2, 0], undefined, [0.3 * i, 0.3 * i, 0]]),
  // A cone wound up in three turns, with a pearl in its mouth.
  shell: () => [
    [new THREE.ConeGeometry(0.17, 0.46, 20), "#f4e9e0", [0, 0.17, 0], undefined, [0, 0, 1.2]],
    ...[0, 1, 2].map((i): Shape => [ring(0.15 - i * 0.042, 0.028), "#d9b3c4", [0.1 - i * 0.12, 0.13 + i * 0.045, 0], undefined, [0, Math.PI / 2, 0.36]]),
    [ball(), "#fff6ff", [0.24, 0.1, 0], [0.055, 0.055, 0.055], undefined, 0.7],
  ],
  whistle: () => [
    [rod(0.09, 0.09), "#d5dce8", [0, 0.12, 0], undefined, [Math.PI / 2, 0, 0]],
    [new THREE.BoxGeometry(0.2, 0.06, 0.08), "#d5dce8", [0.13, 0.18, 0]],
    [ring(0.05, 0.01), "#b8c0d0", [-0.12, 0.16, 0]],
  ],
  button: () => [
    [new THREE.CylinderGeometry(0.16, 0.16, 0.035, 24), "#3f9fb0", [0, 0.18, 0], undefined, [1.2, 0, 0]],
    [ring(0.15, 0.02), "#e8c547", [0, 0.18, 0], undefined, [1.2 - Math.PI / 2, 0, 0]],
    ...[[-0.045, -0.045], [0.045, -0.045], [-0.045, 0.045], [0.045, 0.045]].map(([x, y]): Shape => [ball(), "#173a42", [x, 0.18 + y * 0.93, 0.02 - y * 0.36], [0.018, 0.018, 0.018]]),
  ],
};

export function build(shapes: Shape[]): THREE.Group {
  const group = new THREE.Group();
  for (const [geometry, color, at, scale, turn, glow] of shapes) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: glow ?? 0.18 }));
    mesh.position.set(...at);
    if (scale) mesh.scale.set(...scale);
    if (turn) mesh.rotation.set(...turn);
    mesh.castShadow = true;
    group.add(mesh);
  }
  return group;
}

// The mark over somebody's head: "!" has something to ask, "?" is waiting for
// what you've got.
function mark(sign: "!" | "?"): THREE.Sprite {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const g = canvas.getContext("2d")!;
  g.font = "900 82px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 12;
  g.strokeStyle = "#2a1c08";
  g.strokeText(sign, 48, 50);
  g.fillStyle = sign === "!" ? "#ffd23a" : "#8dffb0";
  g.fillText(sign, 48, 50);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
  sprite.scale.setScalar(0.62);
  sprite.visible = false;
  return sprite;
}

export type QuestCalls = {
  send(msg: QuestDoMsg): void;
  who(id: string): Speaker | null; // one of the castle's people, or the forest's
  feed(text: string): void;
};

const count = (q: Quest, got: number) => q.spots.filter((_, i) => got & (1 << i)).length;

export class Quests {
  log: QuestLog = {};
  private scene: THREE.Object3D;
  private calls: QuestCalls;
  private heard = false; // (nothing is offered before the server has said how things are)
  private things: { quest: Quest; i: number; body: THREE.Group }[] = [];
  private marks: { quest: Quest; ask: THREE.Sprite; wait: THREE.Sprite }[];
  private list: HTMLElement;
  private shown = "";
  private listAt = 0;
  private sparkAt = 0;
  private takenAt = -Infinity;

  constructor(scene: THREE.Object3D, hud: HTMLElement, calls: QuestCalls) {
    this.scene = scene;
    this.calls = calls;
    this.marks = QUESTS.map((quest) => {
      const [ask, wait] = [mark("!"), mark("?")];
      scene.add(ask, wait);
      return { quest, ask, wait };
    });
    this.list = el("div", hud);
    this.list.id = "errands";
    this.list.hidden = true;
  }

  private going(q: Quest): boolean {
    return !!this.log[q.id] && !this.log[q.id]!.done;
  }
  private ready(q: Quest): boolean {
    return this.going(q) && gotAll(q, this.log[q.id]!.got);
  }

  // The server's word on how far you are.
  hear(log: QuestLog): void {
    this.log = log;
    this.heard = true;
    this.listAt = 0;
    const wanted = QUESTS.flatMap((quest) => (this.going(quest) ? quest.spots.map((_, i) => ({ quest, i })).filter(({ i }) => !(log[quest.id]!.got & (1 << i))) : []));
    this.things = this.things.filter((t) => {
      if (wanted.some((w) => w.quest === t.quest && w.i === t.i)) return true;
      this.scene.remove(t.body);
      discard(t.body);
      return false;
    });
    for (const { quest, i } of wanted) {
      if (this.things.some((t) => t.quest === quest && t.i === i)) continue;
      const body = build(SHAPES[quest.item.kind]());
      body.position.set(...quest.spots[i]);
      this.scene.add(body);
      this.things.push({ quest, i, body });
    }
  }

  // Something just happened: in words.
  news(id: Quest["id"], did: QuestDoMsg["do"]): void {
    const q = findQuest(id)!;
    if (did === "accept") {
      this.calls.feed(`New errand: ${q.name}`);
      sound.fx("checkpoint", { volume: 0.5 });
    } else if (did === "take") {
      const have = count(q, this.log[id]?.got ?? 0);
      sound.play("pickup", { volume: 0.7 });
      this.calls.feed(have === q.spots.length ? `That's everything. Back to ${q.toName}!` : `You pick up ${q.item.one} (${have} of ${q.spots.length}).`);
    } else {
      sound.fx("victory", { volume: 0.7 });
      this.calls.feed(`Errand done: ${q.name}`);
    }
  }

  // ---- Picking things up ----

  prompt(p: Vec3): { label: string; act: () => void } | null {
    for (const { quest, i } of this.things) {
      const [x, y, z] = quest.spots[i];
      if (Math.hypot(p[0] - x, p[1] - 0.9 - y, p[2] - z) > TAKE_REACH) continue;
      return {
        label: `Pick up ${quest.item.one}`,
        act: () => {
          const now = performance.now();
          if (now - this.takenAt < 400) return;
          this.takenAt = now;
          this.calls.send({ t: "questDo", do: "take", id: quest.id, i });
        },
      };
    }
    return null;
  }

  // ---- What there is to say about it ----

  choices(who: string, asleep: boolean): Choice[] {
    if (!this.heard) return [];
    const all: Choice[] = [];
    for (const q of QUESTS) {
      if (q.to === who && this.ready(q)) all.push({ text: q.give, mark: "?", lines: q.thanks, act: () => this.calls.send({ t: "questDo", do: "finish", id: q.id }) });
      if (q.from !== who || asleep) continue;
      if (!this.log[q.id]) {
        all.push({
          text: q.ask, mark: "!", lines: q.offer,
          then: [
            { text: q.yes, mark: "!", lines: [q.start], act: () => this.calls.send({ t: "questDo", do: "accept", id: q.id }) },
            { text: q.no },
          ],
        });
      } else if (this.going(q) && (q.to !== who || !this.ready(q))) all.push({ text: WHERE, mark: "?", lines: [q.waiting] });
    }
    return all;
  }

  // ---- Every frame ----

  update(now: number, you: THREE.Vector3): void {
    for (const { quest, i, body } of this.things) {
      const [x, y, z] = quest.spots[i];
      body.visible = Math.hypot(you.x - x, you.y - y, you.z - z) < SEEN;
      if (!body.visible) continue;
      // Popbulbs hop; the rest float a little off the floor and turn.
      const hops = quest.item.kind === "bulb";
      body.position.y = y + (hops ? Math.abs(Math.sin(now * 0.004 + i)) * 0.35 : 0.12 + 0.05 * Math.sin(now * 0.002 + i));
      body.rotation.y = hops ? Math.sin(now * 0.0011 + i * 2) * 1.5 : now * 0.0008;
    }
    if (now - this.sparkAt > 260) {
      this.sparkAt = now;
      for (const { quest, i, body } of this.things) {
        if (!body.visible) continue;
        const [x, y, z] = quest.spots[i];
        particles.emit({ at: [x, y + 0.35, z], count: 1, color: "#fff2b0", color2: "#ffd25a", size: 0.1, spread: 0.35, up: 0.5, gravity: -0.1, life: 1.4 });
      }
    }
    for (const { quest, ask, wait } of this.marks) {
      this.hang(ask, this.heard && !this.log[quest.id] ? quest.from : null, now, you);
      this.hang(wait, this.ready(quest) ? quest.to : null, now, you);
    }
    if (now - this.listAt > 400) {
      this.listAt = now;
      this.write(you);
    }
  }

  private hang(sign: THREE.Sprite, over: string | null, now: number, you: THREE.Vector3): void {
    const who = over === null ? null : this.calls.who(over);
    const at = who?.avatar.position;
    sign.visible = !!who && !!at && who.avatar.visible && at.distanceTo(you) < SEEN;
    if (sign.visible) sign.position.set(at!.x, at!.y + 0.95 + 1.25 * who!.avatar.scale.y + 0.06 * Math.sin(now * 0.003), at!.z);
  }

  // The list: what's going on, what to do next, and how far off that is.
  private write(you: THREE.Vector3): void {
    const rows = QUESTS.filter((q) => this.going(q)).map((q) => {
      const { got } = this.log[q.id]!;
      const ready = this.ready(q);
      const at = ready ? [this.calls.who(q.to)?.avatar.position.toArray()] : q.spots.filter((_, i) => !(got & (1 << i)));
      const far = Math.min(...at.map((p) => (p ? Math.hypot(p[0] - you.x, p[1] - you.y, p[2] - you.z) : Infinity)));
      const what = !ready ? `${q.hint} (${count(q, got)} of ${q.spots.length})` : q.spots.length ? `You have everything. Take it to ${q.toName}.` : q.hint;
      return { name: q.name, what, m: Number.isFinite(far) ? far : 1e9 };
    });
    // The nearest one in full; of the others only the name, or they'd fill the screen.
    rows.sort((a, b) => a.m - b.m);
    const text = JSON.stringify(rows.map((r) => [r.name, r.what, Math.round(r.m)]));
    if (text === this.shown) return;
    this.shown = text;
    this.list.replaceChildren();
    this.list.hidden = rows.length === 0;
    for (const [i, { name, what, m }] of rows.entries()) {
      const head = el("div", this.list, "", "errand");
      el("b", head, name);
      el("span", head, m < 1e9 ? `${Math.round(m)} m` : "");
      if (!i) el("p", this.list, what);
    }
  }

  dispose(): void {
    for (const { body } of this.things) {
      this.scene.remove(body);
      discard(body);
    }
    for (const { ask, wait } of this.marks) {
      for (const s of [ask, wait]) {
        this.scene.remove(s);
        s.material.map?.dispose();
        s.material.dispose();
      }
    }
    this.things = [];
    this.marks = [];
    this.list.remove();
  }
}
