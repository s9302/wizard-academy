// The gun arena's side of the battle royale screen (Royale.ts hands it what's
// about guns): your guns and what your hands do with them, everyone's shots,
// things that explode and burn, and what lies on the ground. The server
// decides who's hit and how many rounds you have; your own shots are drawn
// right away, going where the server will find they went (shotDirs).

import * as THREE from "three";
import * as G from "../../../shared/src/guns.ts";
import { type GunId, type GunItem, GUNS, isGun, isNade, isSoldier, type NadeId, SOLDIERS, type SoldierId, SPECIALS, SUPPLIES, type SupplyId } from "../../../shared/src/guns.ts";
import { segmentHitsLevel } from "../../../shared/src/levels/geometry.ts";
import type { Box } from "../../../shared/src/levels/types.ts";
import type { BombMsg, BoomMsg, ClientMsg, GunScoreMsg, KitMsg, ServerMsg, ShotMsg, Vec3 } from "../../../shared/src/protocol.ts";
import { sound } from "../audio/Sound.ts";
import type { SynthId } from "../audio/synth.ts";
import { debris, explosion, flash, flames, smoke, sparks } from "../graphics/effects.ts";
import { lights } from "../graphics/lightPool.ts";
import { magic, type MagicMesh, place } from "../graphics/magic.ts";
import { particles } from "../graphics/Particles.ts";
import { discard } from "../graphics/screen.ts";
import type { RemotePlayers } from "../RemotePlayers.ts";
import type { Viewmodel } from "../royale/Viewmodel.ts";
import { heldMesh, heldParts, PLAIN } from "../royale/WeaponModels.ts";
import { bulletHits, dropCase } from "../looks/impacts.ts";
import { isModern } from "../looks/mapLook.ts";
import { oldSprites } from "../looks/oldSprites.ts";
import { GunHud, type Who } from "./GunHud.ts";
import { gunModel, makeGuns } from "./models.ts";

const AIM_S = 0.17; // to bring the sights up
const SAVED = "wa-soldier";
const FLOOR = 0.9; // things lying about: the server's spot is this far above the ground
const CASELESS = new Set<GunId>(["magnum", "doublebarrel"]); // (they keep theirs till you reload)
const round3 = (n: number) => Math.round(n * 1000) / 1000;

const SHOT_SOUND: Record<G.GunKind, SynthId> = {
  Pistol: "gunPistol", "Submachine gun": "gunSmg", "Assault rifle": "gunRifle", Shotgun: "gunShotgun", "Sniper rifle": "gunSniper", "Machine gun": "gunHeavy", Launcher: "gunRocket", Flamethrower: "gunFlame",
};
// Each of a kind sounds a little different.
const PITCH: Partial<Record<GunId, number>> = { deagle: 0.75, magnum: 0.65, autopistol: 1.25, thompson: 0.85, ppsh: 1.15, ak47: 0.82, m16: 1.1, autoshotgun: 1.15, doublebarrel: 0.8, dragunov: 1.2, barrett: 0.7, mg42: 1.2, minigun: 1.35, launcher: 1.4 };

export type GunHooks = {
  send: (msg: ClientMsg) => void;
  myId: () => number;
  nameOf: (id: number) => string | null;
  teamOf: (id: number) => 0 | 1 | null;
  isAlive: (id: number) => boolean;
  canAct: () => boolean;
  over: () => boolean; // the results are up
  landed: (dead: boolean) => void;
  callout: (text: string) => void;
  onSpeed: () => void; // the gun in hand (or aiming) changes how fast you are
  onKick: (pitch: number, yaw: number) => void; // the view jumps
  swing: () => void; // your own body, in third person
  castLocal: (seq: number, spell: "rocket" | "shell", o: Vec3, d: Vec3) => void;
  boxes: () => Box[];
};

// What the player's hands are doing this frame.
export type GunInput = { clicked: boolean; held: boolean; aim: boolean; reload: boolean; nade: boolean; knife: boolean; take: boolean; special: boolean; board: boolean };

type Item = GunItem & { root: THREE.Group; spin: THREE.Object3D; circle: MagicMesh };
type Bomb = { mesh: THREE.Object3D | null; circle: MagicMesh | null; at: Vec3; until: number; from: number; falls: boolean };

export class Gunfight {
  readonly hud: GunHud;
  kit: KitMsg | null = null;
  shots = 0; // fired so far
  private mag = 0; // rounds in hand, as far as we know (the server says so a moment later)
  private guns = new Map<number, GunId>();
  private nextShot = 0;
  private burst = 0;
  private readyAt = 0;
  private reloadUntil = 0;
  private specialAt = 0;
  private nadeAt = 0;
  private knifeAt = 0;
  private dryAt = 0;
  private seq = Math.floor(Math.random() * 1e6) * 100;
  private aimed = 0; // 0..1
  private wasAiming = false;
  private items = new Map<number, Item>();
  private bombs = new Map<number, Bomb>();
  private fires: { p: Vec3; until: number }[] = [];
  private nextFlame = 0;
  private lastScore: GunScoreMsg | null = null;
  private lastStand = false; // no respawning
  private near: GunItem | null = null;
  private scene: THREE.Scene;
  private view: Viewmodel;
  private remotes: RemotePlayers;
  private hooks: GunHooks;
  private fov = 75;
  private third = false;

  constructor(scene: THREE.Scene, hudEl: HTMLElement, view: Viewmodel, remotes: RemotePlayers, hooks: GunHooks) {
    makeGuns();
    this.scene = scene;
    this.view = view;
    this.remotes = remotes;
    this.hooks = hooks;
    this.hud = new GunHud(
      hudEl,
      (cls) => this.pick(cls),
      (rules) => hooks.send({ t: "setRules", rules }),
    );
  }

  private pick(cls: SoldierId): void {
    try {
      localStorage.setItem(SAVED, cls);
    } catch {
      // (private browsing: it just isn't remembered)
    }
    this.hooks.send({ t: "soldier", cls });
  }

  get gun(): GunId {
    return this.kit?.guns[this.kit.slot].id ?? "m4";
  }
  gunOf(id: number): GunId {
    return id === this.hooks.myId() ? this.gun : (this.guns.get(id) ?? "m4");
  }

  // There's a gun to pick up here.
  get canTake(): boolean {
    return this.near !== null;
  }

  // Class, gun and aiming, together.
  get speed(): number {
    if (!this.kit) return 1;
    return SOLDIERS[this.kit.cls].speed * GUNS[this.gun].move * (this.wasAiming ? 0.62 : 1);
  }
  // Down the sights: 0..1.
  get sights(): number {
    return this.aimed;
  }
  // How much closer things look.
  get zoom(): number {
    const { zoom } = GUNS[this.gun];
    return 1 + (zoom - 1) * this.aimed * this.aimed;
  }

  // ---- What the server says ----

  onMessage(msg: ServerMsg): boolean {
    const me = this.hooks.myId();
    switch (msg.t) {
      case "rules":
        this.lastStand = !msg.rules.respawn;
        this.hud.showRules(msg.rules);
        return true;
      case "kit":
        this.setKit(msg);
        return true;
      case "gunEquip":
        this.guns.set(msg.id, msg.gun);
        if (msg.id !== me) this.remotes.setWeapon(msg.id, msg.gun);
        return true;
      case "shot":
        this.shot(msg, me);
        return true;
      case "gunItems":
        this.setItems(msg.items);
        return true;
      case "gunKill": {
        const who = (id: number) => this.who(id) ?? { name: "someone", color: "#fff" };
        const mine = msg.by === me || msg.id === me;
        this.hud.feed(msg.by === null ? null : who(msg.by), msg.how, who(msg.id), msg.head, mine);
        if (msg.by === me) {
          this.hooks.landed(true);
          this.hooks.callout(msg.head ? "Headshot!" : `Knocked out ${who(msg.id).name}`);
        }
        return true;
      }
      case "gunScore":
        this.lastScore = msg;
        this.showScore();
        return true;
      case "bomb":
        this.bomb(msg);
        return true;
      case "boom":
        this.boom(msg, me);
        return true;
      case "flashed":
        this.hud.flashed(msg.ms);
        sound.fx("gunRing", { volume: 0.7 });
        return true;
      case "hurtFrom":
        this.hud.hurt(msg.p[0], msg.p[2]);
        return true;
    }
    return false;
  }

  // We're in: the class you played last.
  welcome(): void {
    let cls: string | null = null;
    try {
      cls = localStorage.getItem(SAVED);
    } catch {
      // (nothing remembered)
    }
    if (isSoldier(cls)) this.hooks.send({ t: "soldier", cls });
  }

  private setKit(k: KitMsg): void {
    const before = this.kit;
    const was = before?.guns[before.slot].id;
    const now = performance.now();
    this.kit = k;
    this.mag = k.guns[k.slot].mag;
    this.specialAt = now + k.specialMs;
    if (this.gun !== was || !before) {
      this.view.show(this.gun);
      this.readyAt = now + G.GUN_SWAP_MS;
      this.reloadUntil = 0;
      this.burst = 0;
      this.hooks.onSpeed();
    }
    if (k.reloadMs && now + k.reloadMs > this.reloadUntil + 250) this.startReload(k.reloadMs);
    else if (!k.reloadMs) this.reloadUntil = 0;
    this.hud.showSoldier(k.cls, k.next);
    this.hud.kit(k, this.mag);
  }

  private who(id: number): (Who & { team: 0 | 1 | null; alive: boolean }) | null {
    const name = this.hooks.nameOf(id);
    if (name === null) return null;
    const team = this.hooks.teamOf(id);
    return { name, team, alive: this.hooks.isAlive(id), color: team === 0 ? "#ff7a6e" : team === 1 ? "#7ab0ff" : id === this.hooks.myId() ? "#ffe58a" : "#ffffff" };
  }

  showScore(): void {
    if (this.lastScore) this.hud.score(this.lastScore, (id) => this.who(id), this.hooks.myId());
  }

  // For the panel at the top of the screen.
  summary(): string {
    const s = this.lastScore;
    if (!s) return "";
    const me = this.hooks.myId();
    const mine = s.score[me];
    const lives = !mine || mine[2] < 0 || this.lastStand ? "" : ` \u00b7 ${mine[2]} ${mine[2] === 1 ? "life" : "lives"} left`;
    const team = this.hooks.teamOf(me);
    if (team !== null) return `Red ${s.teams[0]} \u2014 ${s.teams[1]} Blue \u00b7 ${this.lastStand ? "last team standing" : `first to ${s.toWin}`}${lives}`;
    const best = Math.max(0, ...Object.values(s.score).map(([kills]) => kills));
    return `You ${mine?.[0] ?? 0} \u00b7 best ${best} \u00b7 ${this.lastStand ? "last one standing" : `first to ${s.toWin}`}${lives}`;
  }

  // ---- Your own hands ----

  frame(dt: number, input: GunInput, aim: () => { origin: THREE.Vector3; dir: THREE.Vector3 }): void {
    const now = performance.now();
    this.hud.showBoard(input.board && !this.hooks.over());
    const act = !!this.kit && this.hooks.canAct();
    const def = GUNS[this.gun];
    const aiming = act && input.aim && now >= this.reloadUntil;
    if (aiming !== this.wasAiming) {
      this.wasAiming = aiming;
      this.hooks.onSpeed();
    }
    this.aimed = Math.max(0, Math.min(1, this.aimed + (aiming ? dt : -dt) / (AIM_S * (def.scope ? 1.4 : 1))));
    this.view.aiming = this.aimed;
    // (Looking through the scope there's no gun to see.)
    this.view.setHidden(!!def.scope && this.aimed > 0.85);
    if (!act || !this.kit) return;
    if (input.reload) this.reload();
    if (input.take && this.near) this.hooks.send({ t: "takeGun" });
    if (input.nade) this.throwNade(aim());
    if (input.knife) this.stab(aim());
    if (input.special) this.special(aim());
    if (this.burst > 0 || input.clicked || (input.held && def.auto)) {
      if (now < this.readyAt || now < this.reloadUntil || now < this.knifeAt - G.KNIFE.ms + 350) return;
      if (now < this.nextShot) return;
      if (this.mag <= 0) {
        this.burst = 0;
        if (now > this.dryAt) sound.fx("gunDry", { volume: 0.6 });
        this.dryAt = now + 350;
        this.reload();
        return;
      }
      this.fire(aim(), now);
    }
  }

  private fire({ origin, dir }: { origin: THREE.Vector3; dir: THREE.Vector3 }, now: number): void {
    const gun = this.gun;
    const def = GUNS[gun];
    // (Not a whole frame late each time: a fast gun would lose shots.)
    this.nextShot = Math.max(this.nextShot, now - 20) + def.ms;
    if (def.burst) {
      this.burst = (this.burst || def.burst) - 1;
      if (!this.burst) this.nextShot += G.BURST_PAUSE_MS;
    }
    this.seq += 1;
    this.shots += 1;
    this.mag -= 1;
    this.hud.kit(this.kit!, this.mag);
    const aiming = this.aimed > 0.8;
    const o: Vec3 = [round3(origin.x), round3(origin.y), round3(origin.z)];
    const d: Vec3 = [dir.x, dir.y, dir.z];
    this.hooks.send({ t: "fire", o, d, seq: this.seq, ...(aiming ? { aim: true as const } : {}) });
    this.view.shoot(def.kick);
    this.hooks.swing();
    this.hud.shot();
    const kick = ((def.kick * Math.PI) / 180) * (aiming ? 0.7 : 1);
    this.hooks.onKick(kick, (Math.random() - 0.5) * kick * 0.7);
    this.bang(gun, null);
    if (isModern() && !this.third && def.shoots === undefined && gun !== "flamer" && !CASELESS.has(gun)) {
      const port = this.view.port;
      if (port) dropCase(port, new THREE.Vector3(-dir.z, 0, dir.x).normalize(), def.kind === "Shotgun" || def.kind === "Sniper rifle");
    }
    const from = this.third ? this.barrelOf(o, d) : (this.view.muzzle ?? new THREE.Vector3(...o).addScaledVector(dir, 0.6).add(new THREE.Vector3(0, -0.12, 0)));
    if (def.shoots === "rocket" || def.shoots === "shell") {
      this.hooks.castLocal(this.seq, def.shoots, o, d);
      this.muzzle(gun, from.toArray() as Vec3, d);
      return;
    }
    const boxes = this.hooks.boxes();
    const to = G.shotDirs(gun, d, this.seq, aiming).map((way): Vec3 => {
      const end: Vec3 = [o[0] + way[0] * def.range, o[1] + way[1] * def.range, o[2] + way[2] * def.range];
      const t = segmentHitsLevel(o, end, boxes) ?? 1;
      return [o[0] + (end[0] - o[0]) * t, o[1] + (end[1] - o[1]) * t, o[2] + (end[2] - o[2]) * t];
    });
    this.draw(gun, from.toArray() as Vec3, d, to, true);
  }

  private reload(): void {
    const k = this.kit!;
    const gun = k.guns[k.slot];
    if (performance.now() < this.reloadUntil || this.mag >= GUNS[gun.id].mag || gun.reserve <= 0) return;
    this.hooks.send({ t: "reload" });
    this.startReload(GUNS[gun.id].reloadMs);
  }
  private startReload(ms: number): void {
    this.reloadUntil = performance.now() + ms;
    this.burst = 0;
    this.view.reload(ms);
    sound.fx("gunReload", { volume: 0.7, rate: 1800 / Math.max(900, ms) });
  }

  private throwNade({ origin, dir }: { origin: THREE.Vector3; dir: THREE.Vector3 }): void {
    const now = performance.now();
    if (now < this.nadeAt || !this.kit!.nades) return;
    this.nadeAt = now + G.NADE_GAP_MS;
    this.reloadUntil = 0;
    this.view.stab();
    this.hooks.swing();
    sound.fx("swing", { rate: 0.8 });
    this.hooks.send({ t: "nade", o: [round3(origin.x), round3(origin.y), round3(origin.z)], d: [dir.x, dir.y, dir.z] });
  }

  private stab({ dir }: { dir: THREE.Vector3 }): void {
    const now = performance.now();
    if (now < this.knifeAt) return;
    this.knifeAt = now + G.KNIFE.ms;
    this.reloadUntil = 0;
    this.view.stab();
    this.hooks.swing();
    sound.fx("swing", { rate: 1.3 });
    this.hooks.send({ t: "stab", d: [dir.x, dir.y, dir.z] });
  }

  private special({ origin, dir }: { origin: THREE.Vector3; dir: THREE.Vector3 }): void {
    const now = performance.now();
    if (now < this.specialAt) return;
    this.specialAt = now + 600; // (the server says how long, in a moment)
    this.hooks.send({ t: "ability", slot: 0, o: [round3(origin.x), round3(origin.y), round3(origin.z)], d: [dir.x, dir.y, dir.z] });
  }

  swap(hand: "main" | "backup" | "toggle"): void {
    const k = this.kit;
    if (!k || !this.hooks.canAct()) return;
    const slot = hand === "toggle" ? ((1 - k.slot) as 0 | 1) : hand === "main" ? 0 : 1;
    if (slot === k.slot) return;
    this.hooks.send({ t: "hand", hand: slot ? "backup" : "main" });
    sound.play("drawKnife", { volume: 0.5, rate: 0.8 });
    k.guns[k.slot].mag = this.mag;
    this.setKit({ ...k, slot, reloadMs: 0, specialMs: Math.max(0, this.specialAt - performance.now()) });
  }

  // ---- Shots ----

  private shot(msg: ShotMsg, me: number): void {
    if (msg.id === me) {
      if (msg.gun === this.gun) {
        // (Shots still on their way there have gone from ours already.)
        if (msg.mag < this.mag) this.mag = msg.mag;
        if (this.kit) this.kit.guns[this.kit.slot].mag = msg.mag;
      }
      if (msg.hits.length) this.hooks.landed(false);
      if (msg.head) sound.play("metalMed0", { volume: 0.5, rate: 2 });
    } else {
      const first = msg.to[0];
      const d: Vec3 = first ? norm([first[0] - msg.o[0], first[1] - msg.o[1], first[2] - msg.o[2]]) : [0, 0, 0];
      const from = this.barrelOf(msg.o, d).toArray() as Vec3;
      this.bang(msg.gun, msg.o);
      this.remotes.swing(msg.id);
      if (GUNS[msg.gun].shoots) this.muzzle(msg.gun, from, d);
      else this.draw(msg.gun, from, d, msg.to, false);
    }
    for (const id of msg.hits) if (id !== me) this.remotes.flash(id);
  }

  // About where someone's gun ends, from their eyes and which way they look.
  private barrelOf(o: Vec3, d: Vec3): THREE.Vector3 {
    const flat = Math.hypot(d[0], d[2]) || 1;
    return new THREE.Vector3(o[0] + d[0] * 0.6 - (d[2] / flat) * 0.17, o[1] - 0.2 + d[1] * 0.6, o[2] + d[2] * 0.6 + (d[0] / flat) * 0.17);
  }

  private flameAt = 0;
  private bang(gun: GunId, at: Vec3 | null): void {
    const { kind } = GUNS[gun];
    if (kind === "Flamethrower") {
      // (One long roar, not thirteen a second.)
      const now = performance.now();
      if (now < this.flameAt) return;
      this.flameAt = now + 200;
    }
    sound.fx(SHOT_SOUND[kind], { at, rate: PITCH[gun] ?? 1, volume: at ? 0.9 : 0.65, reach: kind === "Sniper rifle" ? 160 : 100 });
  }

  private muzzle(gun: GunId, from: Vec3, d: Vec3): void {
    const big = GUNS[gun].kind === "Shotgun" || GUNS[gun].kind === "Sniper rifle" || !!GUNS[gun].shoots;
    const flat = oldSprites();
    if (flat) {
      flat.star(from, big ? 0.5 : 0.3);
      lights.flash(from, "#ffd58a", big ? 9 : 5, 5, 60);
      return;
    }
    // (Modern: a smaller flash, but it lights up what's around.)
    if (isModern()) flash(from, "#ffcf95", big ? 0.22 : 0.12, big ? 7 : 3.6, 55);
    else flash(from, "#ffd58a", big ? 0.3 : 0.17, big ? 9 : 5, 70);
    if (big) smoke(from, "#8a8680", "#5a5650", { count: 3, size: 0.12, speed: 0.4, life: 0.6, alpha: 0.35, dir: new THREE.Vector3(...d).multiplyScalar(1.5) });
  }

  private draw(gun: GunId, from: Vec3, d: Vec3, to: Vec3[], mine: boolean): void {
    if (gun === "flamer") {
      const way = new THREE.Vector3(...d);
      for (const end of to) {
        const far = Math.hypot(end[0] - from[0], end[1] - from[1], end[2] - from[2]);
        const life = Math.min(0.55, Math.max(0.08, far / 20));
        particles.emit({ at: from, kind: "fire", count: 2, color: "#ffd27a", color2: "#ff4a10", burns: 0.8, solid: 0.5, speed: 1.6, dir: way.set(end[0] - from[0], end[1] - from[1], end[2] - from[2]).divideScalar(life), drag: 0.2, size: 0.14, grow: 6, spin: 1.5, life });
      }
      return;
    }
    this.muzzle(gun, from, d);
    const { range } = GUNS[gun];
    for (const end of to) {
      const far = Math.hypot(end[0] - from[0], end[1] - from[1], end[2] - from[2]);
      if (far > 1.5) particles.emit({ at: from, to: end, count: 1, even: true, color: "#ffe9b0", color2: "#ffb45a", size: mine ? 0.022 : 0.03, grow: 0.3, alpha: mine ? 0.4 : 0.6, life: 0.07, stretch: 0 });
      if (far > range - 1) continue; // (off into the sky)
      const way = norm([end[0] - from[0], end[1] - from[1], end[2] - from[2]]);
      if (bulletHits(end, way, to.length > 1 ? 0.6 : GUNS[gun].kind === "Sniper rifle" ? 1.35 : 1)) continue;
      const back: Vec3 = [end[0] - d[0] * 0.06, end[1] - d[1] * 0.06, end[2] - d[2] * 0.06];
      sparks(back, "#fff0c0", "#ff9a3a", { count: to.length > 1 ? 1 : 3, speed: 2.6, size: 0.022, life: 0.25 });
      if (to.length === 1) smoke(back, "#a39a8c", "#6e675c", { count: 1, size: 0.12, speed: 0.4, life: 0.5, alpha: 0.4 });
    }
  }

  // ---- Things that go off ----

  private bomb(msg: BombMsg): void {
    const now = performance.now();
    const falls = msg.kind === "strike";
    let circle: MagicMesh | null = null;
    let mesh: THREE.Object3D;
    if (falls) {
      circle = magic("circle", { color: "#ff3a2a", size: 1.3, strength: 0.7 });
      circle.position.set(msg.p[0], msg.p[1] + 0.05, msg.p[2]);
      this.scene.add(circle);
      place(circle);
      mesh = shell("#4a5040", 0.13, 0.62);
      sound.fx("falling", { at: msg.p, volume: 0.6, reach: 70 });
    } else {
      mesh = shell(NADE_COLOR[msg.kind as NadeId], 0.05, 0.12);
      mesh.rotation.z = 1.4;
      mesh.position.set(...msg.p);
      sound.play(["metalMed0", "metalMed1"], { at: msg.p, volume: 0.6, rate: 1.4 });
    }
    this.scene.add(mesh);
    this.bombs.set(msg.id, { mesh, circle, at: msg.p, from: now, until: now + msg.ms, falls });
  }

  private endBomb(id: number): void {
    const b = this.bombs.get(id);
    if (!b) return;
    this.bombs.delete(id);
    for (const o of [b.mesh, b.circle]) {
      if (!o) continue;
      o.removeFromParent();
      discard(o);
    }
  }

  private boom({ id, kind, p, ms, by, hits }: BoomMsg, me: number): void {
    if (id) this.endBomb(id);
    if (by === me && hits?.some((h) => h !== me)) this.hooks.landed(false);
    if (kind === "fire") {
      this.fires.push({ p, until: performance.now() + (ms ?? 0) });
      sound.play(["burst0", "burst1"], { at: p, volume: 0.9, reach: 60 });
      flames(p, "#ffcc62", "#ff4a10", { count: 14, spread: 1.6 });
    } else if (kind === "flashbang") {
      flash([p[0], p[1] + 0.3, p[2]], "#ffffff", 2.6, 60, 260);
      sparks(p, "#ffffff", "#dfe8ff", { count: 26, speed: 9 });
      sound.boom("boom", { at: p, volume: 0.6, rate: 1.7 });
    } else if (kind === "smokenade") sound.fx("hiss", { at: p, reach: 50 });
    else {
      const { r } = G.BLASTS[kind];
      explosion([p[0], p[1] + 0.1, p[2]], r * 0.55, [0, 1, 0]);
      debris(p, "#5a5248", "#2e2a26", { count: 10, speed: 6, up: 5 });
      sound.boom(kind === "strike" ? "blast" : "boom", { at: p, volume: kind === "strike" ? 0.8 : 1 });
    }
  }

  // ---- What lies about ----

  private setItems(list: GunItem[]): void {
    const keep = new Set(list.map((i) => i.id));
    for (const [id, item] of this.items) {
      if (keep.has(id)) continue;
      item.root.removeFromParent();
      discard(item.root);
      this.items.delete(id);
    }
    for (const i of list) if (!this.items.has(i.id)) this.items.set(i.id, this.lay(i));
  }

  private lay(i: GunItem): Item {
    const root = new THREE.Group();
    const color = isGun(i.what) ? "#ffe0a0" : SUPPLIES[i.what].color;
    const spin = isGun(i.what) ? heldMesh(heldParts(PLAIN, false), { model: gunModel(i.what) }) : supply(i.what);
    if (isGun(i.what)) spin.scale.setScalar(1.25);
    spin.position.y = isGun(i.what) ? -0.35 : -0.55;
    const circle = magic("circle", { color, size: 0.7, strength: isGun(i.what) ? 0.35 : 0.55 });
    circle.position.y = 0.05 - FLOOR;
    root.add(spin, circle);
    root.position.set(...i.p);
    this.scene.add(root);
    place(circle);
    return { ...i, root, spin, circle };
  }

  // ---- Every frame ----

  update(time: number, me: THREE.Vector3, yaw: number, camera: THREE.Camera, thirdPerson: boolean): void {
    const now = performance.now();
    this.third = thirdPerson;
    this.fov = (camera as THREE.PerspectiveCamera).fov ?? this.fov;
    const act = !!this.kit && this.hooks.canAct();
    this.hud.aim(GUNS[this.gun], this.aimed, this.fov, act, !thirdPerson);
    this.hud.update(me.x, me.z, yaw);
    if (this.kit) {
      const left = Math.max(0, this.specialAt - now);
      this.hud.cooling(this.kit.cls, Math.min(1, left / SPECIALS[SOLDIERS[this.kit.cls].special].cooldownMs));
    }
    let near: Item | null = null;
    let best = G.TAKE_REACH;
    for (const i of this.items.values()) {
      i.spin.rotation.y = time * 0.9 + i.id;
      if (!isGun(i.what) || Math.abs(i.p[1] - me.y) > 1.8) continue;
      const d = Math.hypot(i.p[0] - me.x, i.p[2] - me.z);
      if (d < best) [near, best] = [i, d];
    }
    this.near = act ? near : null;
    this.hud.canTake(this.near?.what ?? null);
    for (const [id, b] of this.bombs) {
      if (now > b.until + 800) this.endBomb(id);
      else if (b.falls && b.mesh) {
        const left = Math.max(0, (b.until - now) / 1000);
        b.mesh.position.set(b.at[0], b.at[1] + left * 55, b.at[2]);
        b.mesh.visible = left < 0.9;
      }
    }
    if (this.fires.length && now >= this.nextFlame) {
      this.nextFlame = now + 70;
      this.fires = this.fires.filter((f) => f.until > now);
      for (const f of this.fires) {
        flames(f.p, "#ffcc62", "#ff4a10", { count: 3, spread: 1.7, size: 0.5 });
        if (Math.random() < 0.15) smoke([f.p[0], f.p[1] + 0.9, f.p[2]], "#3b3430", "#191513", { count: 1, spread: 1.2, size: 0.6, alpha: 0.4 });
      }
    }
  }

  // Between arenas, and rounds.
  clear(): void {
    this.setItems([]);
    for (const id of [...this.bombs.keys()]) this.endBomb(id);
    this.fires = [];
  }

  dispose(): void {
    this.clear();
    this.view.setHidden(false);
    this.hud.dispose();
  }
}

const NADE_COLOR: Record<NadeId, string> = { frag: "#5c6e3c", flashbang: "#c9cfda", smokenade: "#7d8696", molotov: "#8a4a22" };

const norm = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// A bomb or a grenade: round, with a cap.
function shell(color: string, r: number, long: number): THREE.Group {
  const g = new THREE.Group();
  const paint = new THREE.MeshLambertMaterial({ color });
  g.add(new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, long - 2 * r), 4, 12), paint));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.45, r * 0.6, r * 0.7, 10), new THREE.MeshLambertMaterial({ color: "#2b2d31" }));
  cap.position.y = long / 2;
  g.add(cap);
  if (long > 0.4) {
    for (const turn of [0, Math.PI / 2]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(r * 3, 0.16, 0.012), paint);
      fin.position.y = long / 2;
      fin.rotation.y = turn;
      g.add(fin);
    }
  }
  return g;
}

// A crate for each kind of supply: its color, and what it is on the sides.
function supply(what: SupplyId): THREE.Group {
  const g = new THREE.Group();
  const { color } = SUPPLIES[what];
  const wood = new THREE.MeshLambertMaterial({ color: what === "medkit" ? "#f2f0ea" : "#59603f" });
  const mark = new THREE.MeshBasicMaterial({ color });
  const add = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    g.add(b);
  };
  add(0.46, 0.28, 0.32, 0, 0, 0, wood);
  add(0.48, 0.04, 0.34, 0, 0.08, 0, new THREE.MeshLambertMaterial({ color: "#2f3330" }));
  for (const z of [0.163, -0.163]) {
    if (what === "medkit") {
      add(0.17, 0.055, 0.01, 0, -0.03, z, mark);
      add(0.055, 0.17, 0.01, 0, -0.03, z, mark);
    } else if (what === "ammo") for (const x of [-0.08, 0, 0.08]) add(0.04, 0.14, 0.01, x, -0.04, z, mark);
    else if (what === "plates") add(0.15, 0.15, 0.01, 0, -0.03, z, mark);
    else for (const x of [-0.07, 0.07]) add(0.08, 0.1, 0.01, x, -0.04, z, mark);
  }
  return g;
}
