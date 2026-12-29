// Everything the battle royale adds to a game: classes and weapons, spells
// and arrows, the storm, pickups, health bars, and the HUD. Game.ts hands it
// the server's royale messages and the player's clicks; this decides what to
// draw and what to send.

import type { Dot } from "../Minimap.ts";
import * as THREE from "three";
import {
  ABILITIES,
  type AbilityId,
  ASCEND,
  DRY_ABILITIES,
  CHARGE_SPEED,
  CHARGE_TIME,
  CLASS_ABILITIES,
  CYCLONE,
  DRAGON,
  FLURRY,
  FROSTNOVA,
  GIANT,
  HOLYNOVA,
  ROCK,
  SHOCKWAVE,
  WHIRLWIND,
  WINDSTEP_SPEED,
} from "../../../shared/src/abilities.ts";
import { type ClassId, type Hand, moveSpeed, SWAP_MS, WEAPONS, type WeaponId, weaponOf } from "../../../shared/src/classes.ts";
import { castDirections, MAX_SHIELD, POWERUPS, type PowerupKind, type SpellId, type SpellSlot, SPELLS } from "../../../shared/src/combat.ts";
import { type Box, type Level, submerged } from "../../../shared/src/levels/types.ts";
import type { ClientMsg, RoundState, ServerMsg, Vec3 } from "../../../shared/src/protocol.ts";
import type { Look } from "../../../shared/src/unlocks.ts";
import type { RemotePlayers } from "../RemotePlayers.ts";
import type { ServerClock } from "../ServerClock.ts";
import { Pickups } from "./Pickups.ts";
import { RoyaleHud } from "./RoyaleHud.ts";
import { Spells } from "./Spells.ts";
import { Storm } from "./Storm.ts";
import { dressFor, Viewmodel } from "./Viewmodel.ts";
import { DragonForm } from "./DragonForm.ts";
import { MonsterViews } from "./Monsters.ts";
import { Fields } from "./Fields.ts";
import { Decoys } from "./Decoys.ts";
import { isNade } from "../../../shared/src/guns.ts";
import { Gunfight } from "../guns/Gunfight.ts";
import type { Held } from "../motion/clips.ts";
import { setAvatarWeapon } from "../Avatar.ts";
import type { Ground } from "../motion/avatarMotion.ts";
import { DEATH_SHOW_MS } from "../motion/fall.ts";
import { thing } from "../graphics/beast.ts";
import { pullChain } from "../graphics/chain.ts";
import { family } from "../graphics/surface.ts";
import { BASALT } from "../levels/dress.ts";
import { blessing, burn, explosion, flash, flurry, freeze, frostNova, holyNova, lightning, rubble, shockwave, soul, sparks, ward, whirl } from "../graphics/effects.ts";
import { isMonsterId } from "../../../shared/src/monsters.ts";
import { BURSTS, ICE, RUBBLE, THUNDER, WHOOSHES } from "../audio/recorded.ts";
import { sound } from "../audio/Sound.ts";
import type { SynthId } from "../audio/synth.ts";
import type { Hands, View } from "../View.ts";

// The sound of casting each spell (and loosing an arrow).
const CAST_SOUND: Record<SpellId, SynthId> = { bolt: "bolt", frost: "frost", spark: "spark", fireball: "fireball", arrow: "arrow", holy: "spark", thorn: "arrow", ember: "fireball", hex: "frost", flame: "fireball", knife: "swing", rocket: "gunRocket", shell: "gunRocket", frag: "swing", flashbang: "swing", smokenade: "swing", molotov: "swing" };
const FAINT = 0.3; // less of your health left than this: you hear your heart
const HITS = ["punch0", "punch1", "punch2"] as const;
const TEAM_COLORS = ["#ff4a4a", "#4a8cff"];

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export type RoyaleHooks = {
  send: (msg: ClientMsg) => void;
  myId: () => number;
  // The gun arena: guns, not spells.
  guns?: { onKick: (pitch: number, yaw: number) => void; nameOf: (id: number) => string | null };
  horde?: boolean; // Horde mode (on an ordinary arena)
  onSlowed: (ms: number) => void; // hit by Frost Shard: slow the player down
  switches?: HTMLElement[]; // for the pause panel: brooms and the minimap, on or off (the battle royale)
  onSpeed: (multiplier: number) => void; // class and hand set how fast you move
  feed: (text: string) => void; // a line in the message feed
  onArena: (levelId: string) => void; // the server switched arenas
  onLikely: (options: string[], votes: Record<string, number>) => void; // the vote for the next one so far
  onConjure: (id: number, box: Box) => void; // a wizard's wall or pillar appeared
  onUnconjure: (id: number) => void;
  onCharge: (dir: THREE.Vector3, speed: number, seconds: number) => void; // rush forward (Knight)
  // Level 11+ abilities.
  onKnock: (v: Vec3, seconds: number) => void; // thrown by a shockwave, tornado or chain
  onGlide: (seconds: number) => void;
  onSoar: (seconds: number) => void; // Dragon Form: fly for a while
  onFreeze: (seconds: number) => void; // Frost Nova: can't move or jump
  onInvert: (ms: number) => void; // the world upside down
  onGiant: (ms: number) => void; // your own Giant Form (third-person body)
  onSpin: (ms: number) => void; // caught in a tornado: the view whirls
  onMultiJump: (seconds: number, jumps: number) => void; // Cloud Boots (a powerup)
  // Your own body, for third person: what others see happen to you.
  self: Pick<View, "swing" | "flash" | "feel" | "glow" | "chill" | "disguise" | "vanish" | "die" | "revive">;
  selfClone: () => THREE.Group; // an avatar of you (your Mirror Images)
  unlocked: () => Set<string>;
};

export class Royale {
  readonly hud: RoyaleHud;
  readonly guns: Gunfight | null = null; // (the gun arena)
  private spells: Spells;
  private storm: Storm;
  private pickups: Pickups;
  private viewmodel: Viewmodel;
  private monsters: MonsterViews;
  private fields: Fields;
  private decoys: Decoys;
  private scene: THREE.Scene;
  private chosen: [AbilityId, AbilityId]; // on E and R (the server says, with "abilitySet")
  private teams = new Map<number, 0 | 1>(); // a team round: who's on which
  private held = new Map<number, WeaponId>(); // what everyone has in hand (for their copies)
  private dyingUntil = new Map<number, number>(); // eliminated: shown falling until then
  private lastUpdate = performance.now();
  private remotes: RemotePlayers;
  private hooks: RoyaleHooks;
  private state: RoundState = "waiting";
  private alive = new Set<number>();
  private health = new Map<number, { hp: number; max: number; shield: number }>();
  private myShots = new Set<number>(); // server ids of my spells and arrows in flight
  private seq = 0;
  private readyAt: Record<SpellSlot, number> = { primary: 0, fireball: 0 }; // performance.now()
  private primary: SpellId; // the Wizard's Spellbook spell
  private fireballs = 0;
  private cls: ClassId;
  private hand: Hand = "main";
  private handReadyAt = 0;
  private abilityReadyAt: [number, number] = [0, 0]; // performance.now()
  private pendingCls: ClassId | null = null; // picked mid-round
  private myHealth = { hp: -1, shield: 0 };
  private inStorm = false;
  private level: Level;
  private boxes: Box[]; // its walls, and conjured ones
  private camera: THREE.Camera;

  constructor(scene: THREE.Scene, camera: THREE.Camera, hudEl: HTMLElement, clock: ServerClock, level: Level, roomName: string, remotes: RemotePlayers, primary: SpellId, cls: ClassId, hooks: RoyaleHooks) {
    this.level = level;
    this.boxes = level.boxes;
    this.camera = camera;
    this.primary = primary;
    this.cls = cls;
    this.hooks = hooks;
    this.remotes = remotes;
    this.storm = new Storm(scene);
    this.spells = new Spells(scene, clock, level.boxes);
    this.spells.mere = level.mere;
    this.pickups = new Pickups(scene);
    this.viewmodel = new Viewmodel(camera);
    this.monsters = new MonsterViews(scene, (owner) => {
      const me = hooks.myId();
      if (owner === me || hooks.horde || level.bossFight) return true; // (co-op: everyone's on your side)
      const mine = this.teams.get(me);
      return mine !== undefined && this.teams.get(owner) === mine;
    });
    this.scene = scene;
    this.chosen = CLASS_ABILITIES[cls];
    this.fields = new Fields(scene, clock);
    this.decoys = new Decoys(
      scene,
      clock,
      (owner) => {
        // A copy holds what its owner holds, too.
        const clone = owner === hooks.myId() ? hooks.selfClone() : remotes.cloneOf(owner);
        if (clone) setAvatarWeapon(clone, this.weaponOf(owner));
        return clone;
      },
      (owner) => {
        const h = this.health.get(owner) ?? { hp: 100, max: 100, shield: 0 };
        return { hp: h.hp / h.max, shield: h.shield / MAX_SHIELD };
      },
    );
    if (hooks.guns) {
      this.guns = new Gunfight(scene, hudEl, this.viewmodel, remotes, {
        send: hooks.send,
        myId: hooks.myId,
        nameOf: hooks.guns.nameOf,
        teamOf: (id) => this.teams.get(id) ?? null,
        isAlive: (id) => this.state !== "playing" || this.alive.has(id),
        canAct: () => this.hud.canAct,
        over: () => this.state === "ended",
        landed: (dead) => this.landed(dead),
        callout: (text) => this.hud.callout(text),
        onSpeed: () => this.applySpeed(),
        onKick: hooks.guns.onKick,
        swing: () => hooks.self.swing(),
        castLocal: (seq, spell, o, d) => this.spells.castLocal(seq, spell, o, [d]),
        boxes: () => this.boxes,
      });
    }
    this.hud = new RoyaleHud(hudEl, clock, this.storm, roomName, {
      onBots: (action) => hooks.send({ t: "bots", action }),
      onMonsters: (action, kind) => hooks.send({ t: "monsters", action, kind }),
      onClass: (c) => this.pickClass(c),
      onVote: (arena) => hooks.send({ t: "vote", arena }),
      onMode: (mode) => hooks.send({ t: "mode", mode }),
      onMapSet: (set) => hooks.send({ t: "mapSet", set }),
      onPickTeam: (team) => hooks.send({ t: "pickTeam", team }),
      onBotSet: (id, change) => hooks.send({ t: "botSet", id, ...change }),
      onReady: () => hooks.send({ t: "ready" }),
      switches: hooks.switches,
      guns: this.guns ? { picker: this.guns.hud.picker, rules: this.guns.hud.rules, summary: () => this.guns!.summary() } : undefined,
      onMap: (map) => hooks.send({ t: "chaseMap", map }),
      onAbilities: (e, r) => {
        this.chosen = [e, r];
        this.applyLoadout();
        hooks.send({ t: "abilities", cls: this.cls, e, r });
      },
    }, hooks.horde ? "horde" : level.bossFight ? "boss" : level.ctf ? "ctf" : hooks.guns ? "guns" : "royale");
    this.applyLoadout();
    window.addEventListener("keydown", this.onKey);
  }

  // Enter: vote to start the next round (between rounds).
  private onKey = (e: KeyboardEvent): void => {
    if (e.key !== "Enter" || e.repeat || (this.state !== "waiting" && this.state !== "ended")) return;
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    this.hooks.send({ t: "ready" });
  };

  // What's in hand (the third-person body holds it too).
  get currentWeapon(): Held {
    return this.guns?.gun ?? this.weapon;
  }

  private thirdPerson = false;
  setThirdPerson(on: boolean): void {
    this.thirdPerson = on;
    this.showHands();
  }

  // Your hands in front of you: not in third person, nor when you're out.
  private showHands(): void {
    this.viewmodel.setVisible(!this.thirdPerson && (this.state !== "playing" || this.alive.has(this.hooks.myId())));
  }

  // How you look (your own hands and sleeves are in view).
  setLook(id: number, look: Look): void {
    this.viewmodel.setDress(dressFor(id, look));
  }

  private get weapon(): WeaponId {
    return weaponOf(this.cls, this.hand);
  }

  // Class or hand changed: HUD, the weapon in view, and movement speed.
  private applyLoadout(): void {
    if (this.guns) return this.applySpeed();
    this.hud.loadout(this.cls, this.hand, this.primary, SPELLS[this.primary].name, SPELLS[this.primary].cooldownMs);
    this.viewmodel.show(this.weapon, SPELLS[this.primary].color);
    this.applySpeed();
    this.hud.showAbilities(this.cls, this.chosen, this.hooks.unlocked());
  }

  // Returns true if it was a royale message.
  onMessage(msg: ServerMsg): boolean {
    const me = this.hooks.myId();
    if (this.guns?.onMessage(msg)) return true;
    switch (msg.t) {
      case "round":
        if (msg.state === "playing" && this.state !== "playing") {
          sound.play("bell");
          sound.fx("go", { volume: 0.6 });
        }
        if (msg.state === "ended" && this.state === "playing") {
          sound.fx(this.alive.has(me) ? "victory" : "defeat");
          this.remotes.forEachId((id) => this.remotes.feel(id, this.alive.has(id) ? "joy" : "sad", 5000));
          this.hooks.self.feel(this.alive.has(me) ? "joy" : "sad", 5000);
        }
        sound.music(msg.state === "playing" || msg.state === "countdown" ? "arenaBattle" : "arenaLobby");
        this.state = msg.state;
        this.hud.round(msg.state, msg.endsAt);
        this.refreshVisibility();
        return true;
      case "roundResult":
        this.hud.result(msg.title, msg.lines);
        return true;
      case "botCount":
        this.hud.botCount(msg.count, msg.max);
        return true;
      case "monsterCount":
        this.hud.monsterCount(msg.count, msg.max);
        return true;
      case "monsters":
        this.monsters.set(msg.list, msg.time);
        return true;
      case "monsterDied":
        this.monsters.died(msg.id);
        if (msg.by === me) this.landed(true);
        return true;
      case "alive": {
        if (this.state === "playing" && this.alive.has(me) && !msg.ids.includes(me)) sound.fx("defeat");
        else if (this.state === "playing" && msg.ids.length < this.alive.size) sound.play("bell2", { volume: 0.35, rate: 1.5 });
        const now = performance.now();
        const next = new Set(msg.ids);
        // Just eliminated (mid-round): they fall, and are shown until they've sunk away.
        if (this.state === "playing") {
          for (const id of this.alive) {
            if (next.has(id)) continue;
            if (id === me) {
              this.hooks.self.die();
              continue;
            }
            this.remotes.die(id);
            this.dyingUntil.set(id, now + DEATH_SHOW_MS);
            const at = this.remotes.positionOf(id);
            if (at) {
              flash(at, "#e6d4ff", 0.8, 14, 320);
              sparks(at, "#ffffff", "#9a6ae0", { count: 18, spread: 0.6, speed: 3.5 });
              setTimeout(() => soul([at[0], at[1] - 0.6, at[2]]), DEATH_SHOW_MS - 900);
            }
          }
        }
        // Back in (a new round): stand up.
        for (const id of next) {
          if (this.alive.has(id)) continue;
          if (id === me) this.hooks.self.revive();
          else this.remotes.revive(id);
          this.dyingUntil.delete(id);
        }
        this.alive = next;
        this.hud.alive(msg.ids.length, this.alive.has(me));
        this.showTeams();
        this.guns?.showScore();
        this.showHands();
        this.refreshVisibility();
        return true;
      }
      case "health":
        this.health.set(msg.id, { hp: msg.hp, max: msg.max, shield: msg.shield });
        if (msg.id === me) {
          this.healthSound(msg.hp, msg.shield);
          this.faint = msg.hp > 0 && msg.hp < msg.max * FAINT;
          this.hud.health(msg.hp, msg.max, msg.shield);
        }
        else this.remotes.setHealth(msg.id, msg.hp / msg.max, msg.shield / MAX_SHIELD);
        this.decoys.setHealth(msg.id, msg.hp / msg.max, msg.shield / MAX_SHIELD);
        return true;
      case "equip":
        if (this.guns) return true; // ("gunEquip" says)
        this.held.set(msg.id, weaponOf(msg.cls, msg.hand));
        if (msg.id === me) {
          // The server's word on our class and hand. A new class starts with
          // its abilities ready (the server resets them too).
          if (msg.cls !== this.cls) this.abilityReadyAt = [0, 0];
          this.cls = msg.cls;
          this.hand = msg.hand;
          if (this.pendingCls === msg.cls) {
            this.pendingCls = null;
            this.hud.pending(null);
          }
          this.applyLoadout();
        } else this.remotes.setWeapon(msg.id, weaponOf(msg.cls, msg.hand));
        return true;
      case "melee":
        this.meleeSounds(msg.id, me, msg.hits, msg.blocked, msg.backstabs);
        if (msg.id !== me) this.remotes.swing(msg.id, this.guns ? "daggers" : undefined);
        for (const id of msg.hits) if (id !== me && !this.monsters.flash(id)) this.remotes.flash(id);
        if (msg.id === me && msg.hits.length) this.landed();
        if (msg.id === me && msg.backstabs.length) this.hud.callout("Backstab!");
        if (msg.id === me && msg.blocked.length) this.hud.callout("Blocked");
        if (msg.blocked.includes(me)) this.hud.callout("Blocked!");
        if (msg.backstabs.includes(me)) this.hooks.feed("Stabbed in the back!");
        return true;
      case "zone":
        this.storm.set(msg.zone);
        return true;
      case "arena":
        this.hooks.onArena(msg.levelId);
        return true;
      case "conjure":
        this.hooks.onConjure(msg.id, msg.box);
        return true;
      case "unconjure":
        this.hooks.onUnconjure(msg.id);
        return true;
      case "abilityFailed":
        sound.play("error", { volume: 0.5 });
        this.abilityReadyAt[msg.slot] = 0; // not spent
        this.hud.callout(msg.reason);
        return true;
      case "effect":
        this.effect(msg.id === me, msg.id, msg.kind, msg.ms, msg.from, msg.to);
        return true;
      case "field":
        this.fields.add(msg.field);
        return true;
      case "fieldEnd":
        this.fields.remove(msg.id);
        return true;
      case "knock":
        this.hooks.onKnock(msg.v, msg.s);
        return true;
      case "decoys":
        this.decoys.set(msg.list, msg.time);
        return true;
      case "abilitySet":
        this.chosen = [msg.e, msg.r];
        this.applyLoadout();
        return true;
      case "arenaVote":
        this.hud.vote(msg.options, msg.votes, msg.set);
        this.hooks.onLikely(msg.options, msg.votes);
        return true;
      case "chaseMaps": // Horde's map picker
        this.hud.maps(msg.maps, msg.current, msg.next);
        return true;
      case "lineup":
        this.hud.lineup(msg.players, msg.mode, msg.next, me);
        return true;
      case "respawnIn":
        this.hud.respawnIn(msg.ms);
        return true;
      case "horde":
        this.hud.hordeState(msg);
        return true;
      case "readyState":
        this.hud.readyState(msg.ids.length, msg.needed, msg.ids.includes(me), msg.on);
        return true;
      case "teams":
        this.teams.clear();
        msg.teams?.forEach((ids, team) => ids.forEach((id) => this.teams.set(id, team as 0 | 1)));
        this.showTeams();
        return true;
      case "pickups":
        this.pickups.set(msg.items);
        return true;
      case "held":
        if (msg.kind) sound.play("pickup", { volume: 0.7, rate: 1.3 });
        this.heldPowerup = msg.kind;
        this.hud.powerup(msg.kind);
        return true;
      case "charges":
        if (msg.fireball > this.fireballs) sound.play("pickup", { volume: 0.7 });
        this.fireballs = msg.fireball;
        this.hud.charges(msg.fireball);
        return true;
      case "spell": {
        const mine = msg.caster === me && !isNade(msg.spell);
        this.spellKinds.set(msg.id, msg.spell);
        if (mine) this.myShots.add(msg.id);
        else if (msg.k === 0) this.castSound(msg.spell, msg.o);
        this.spells.started(msg.id, msg.spell, msg.o, msg.d, msg.time, mine ? `${msg.seq}:${msg.k}` : null);
        if (!mine) this.remotes.swing(msg.caster);
        if (!mine) this.dragons.get(msg.caster)?.breathe();
        return true;
      }
      case "slowed":
        sound.play("shard", { at: msg.id === me ? null : this.remotes.positionOf(msg.id) });
        if (msg.id === me) this.hooks.onSlowed(msg.ms);
        this.chill(msg.id, msg.ms);
        return true;
      case "spellEnd":
        this.impactSound(msg.id, msg.p, msg.hit, me);
        this.spells.ended(msg.id, msg.p);
        if (msg.hit !== null && msg.hit !== me && !(isMonsterId(msg.hit) && this.monsters.flash(msg.hit))) this.remotes.flash(msg.hit);
        if (msg.hit !== null && this.myShots.has(msg.id)) this.landed();
        this.myShots.delete(msg.id);
        return true;
      default:
        return false;
    }
  }

  // A new remote player appeared: health bar, weapon, and the right visibility.
  onRemoteAdded(id: number): void {
    if (this.guns) this.remotes.setWeapon(id, this.guns.gunOf(id));
    const h = this.health.get(id) ?? { hp: 100, max: 100, shield: 0 };
    this.remotes.setHealth(id, h.hp / h.max, h.shield / MAX_SHIELD);
    this.refreshVisibility();
    if (this.teams.size) this.showTeams();
  }

  // During a round, only those still in it are shown; spectators are invisible.
  private refreshVisibility(): void {
    const hide = this.state === "playing";
    const now = performance.now();
    this.remotes.forEachId((id) => this.remotes.setVisible(id, !this.vanished.has(id) && (!hide || this.alive.has(id) || now < (this.dyingUntil.get(id) ?? 0))));
  }
  private vanished = new Set<number>(); // Rogues nobody sees just now

  // For the minimap: the others still in it, a Rogue's copies too (or it would
  // give away which is the real one), and the storm.
  dots(): Dot[] {
    const out: Dot[] = [];
    const mine = this.teams.get(this.hooks.myId());
    const add = (id: number, at: THREE.Vector3): void => {
      const team = this.teams.get(id);
      const color = team === undefined ? "#ff5a4a" : team === mine ? "#6fe08a" : team === 0 ? "#ff4a4a" : "#4a8cff";
      out.push({ x: at.x, y: at.y, z: at.z, color });
    };
    this.remotes.forEachSeen((id, at) => (this.state !== "playing" || this.alive.has(id)) && add(id, at));
    this.decoys.forEach(add);
    return out;
  }
  stormCircle(now: number): [number, number, number] | null {
    return this.storm.circle(now);
  }
  nextStormCircle(now: number): [number, number, number] | null {
    return this.storm.closingInto(now);
  }

  // E (slot 0) / R (slot 1): this class's ability. The server does the work
  // (and says if it didn't); a Knight's charge is our own movement.
  ability(slot: 0 | 1, origin: THREE.Vector3, dir: THREE.Vector3, at?: THREE.Vector3): void {
    const now = performance.now();
    if (!this.hud.canAct || now < this.abilityReadyAt[slot]) return;
    const id = this.chosen[slot];
    if (this.cls !== "knight" && this.cls !== "monk" && this.fields.inNullZone(origin)) {
      this.hud.callout("No magic here!");
      return;
    }
    if (DRY_ABILITIES.has(id) && this.underWater(origin)) {
      sound.play("error", { volume: 0.5 });
      this.hud.callout(`${ABILITIES[id].name} doesn't work under water`);
      return;
    }
    this.abilityReadyAt[slot] = now + ABILITIES[id].cooldownMs;
    const o: Vec3 = [round3(origin.x), round3(origin.y), round3(origin.z)];
    const msg: ClientMsg = { t: "ability", slot, o, d: [dir.x, dir.y, dir.z] };
    if (at) msg.at = [round3(at.x), round3(at.y), round3(at.z)];
    this.hooks.send(msg);
    if (id === "charge") this.hooks.onCharge(new THREE.Vector3(dir.x, 0, dir.z), CHARGE_SPEED, CHARGE_TIME);
    if (id === "flurry") this.hooks.onCharge(new THREE.Vector3(dir.x, 0, dir.z), FLURRY.speed, FLURRY.time);
  }

  // What a spell or arrow sounds like when it lands.
  private spellKinds = new Map<number, SpellId>();
  private impactSound(id: number, p: Vec3, hit: number | null, me: number): void {
    const kind = this.spellKinds.get(id);
    this.spellKinds.delete(id);
    const at = hit === me ? null : p;
    if (kind && this.guns && (isNade(kind) || kind === "rocket" || kind === "shell")) return; // (they go off: Gunfight.ts)
    if (kind === "fireball") {
      sound.boom("boom", { at: p });
      return;
    }
    if (kind === "flame" || kind === "ember") sound.play(BURSTS, { at, volume: kind === "flame" ? 1 : 0.7, reach: 60 });
    else if (kind === "frost") sound.play("shard", { at });
    else if (kind === "spark") sound.fx("zap", { at, volume: 0.7 });
    if (hit !== null) sound.play(kind === "arrow" || kind === "thorn" ? "chop" : [...HITS], { at, volume: 0.9 });
    else if (kind === "arrow" || kind === "thorn") sound.play(["wood0", "wood1"], { at: p, volume: 0.4, rate: 1.5 });
    else if (kind === "knife") sound.play(["metalMed0", "metalMed1"], { at: p, volume: 0.4, rate: 1.4 });
    else sound.fx("fizzle", { at: p, volume: 0.5 });
  }

  // at: null when it's you.
  private castSound(spell: SpellId, at: Vec3 | null, rate = 1): void {
    sound.fx(CAST_SOUND[spell], { at, rate, volume: at ? 0.8 : 1 });
    if (spell === "fireball" || spell === "flame") sound.play(WHOOSHES, { at, rate, volume: 0.8 });
  }

  // You hit someone (dead: and that was the end of it).
  private landed(dead = false): void {
    this.hud.hitMarker();
    sound.fx(dead ? "killMark" : "hitMark", { volume: 1.1 });
  }

  // Nearly out: you hear your heart.
  private faint = false;
  private nextBeat = 0;
  private heartbeat(now: number): void {
    if (!this.faint || this.state !== "playing" || now < this.nextBeat || !this.alive.has(this.hooks.myId())) return;
    this.nextBeat = now + 950;
    sound.play("heart", { volume: 0.9 });
  }

  private meleeSounds(attacker: number, me: number, hits: number[], blocked: number[], backstabs: number[]): void {
    if (attacker !== me) {
      const at = this.remotes.positionOf(attacker);
      sound.fx("swing", { at, volume: 0.8 });
    }
    const where = (id: number) => (id === me ? null : this.remotes.positionOf(id));
    for (const id of blocked) sound.play(["metalHeavy0", "metalHeavy1"], { at: where(id) });
    for (const id of backstabs) sound.play(["knifeSlice", "knifeSlice2"], { at: where(id) });
    for (const id of hits) if (!blocked.includes(id)) sound.play(["chop", ...HITS], { at: where(id), volume: 0.9 });
  }

  // Our own health changed: hurt, healed, or warded.
  private healthSound(hp: number, shield: number): void {
    const prev = this.myHealth;
    this.myHealth = { hp, shield };
    if (prev.hp < 0) return; // first report
    const lost = prev.hp + prev.shield - (hp + shield);
    if (shield > prev.shield && lost < 0) sound.fx("ward");
    else if (hp > prev.hp) sound.play("confirm", { volume: 0.6 });
    else if (lost > 0) {
      if (this.inStorm && lost <= 30) sound.fx("thunder", { volume: 0.7 });
      else {
        sound.play(["punchHeavy0", "punchHeavy1"], { volume: 0.8 });
        this.hooks.self.flash();
      }
    }
  }

  private effect(mine: boolean, id: number, kind: string, ms: number, from?: Vec3, to?: Vec3): void {
    const at = mine ? null : (to ?? this.remotes.positionOf(id));
    if (kind === "blink") {
      if (from && !mine) sound.fx("blink", { at: from, volume: 0.7 });
      sound.fx("blink", { at });
    } else if (kind === "stealth" && ms > 0) sound.fx("stealth", { at });
    else if (kind === "fortify" && ms > 0) sound.fx("fortify", { at });
    else if (kind === "charge" && ms > 0) sound.fx("charge", { at });
    if (kind === "blink") {
      if (from) this.spells.puff(from);
      if (to) this.spells.puff(to);
    } else if (kind === "stealth") {
      if (mine) {
        this.stealthed = ms > 0;
        this.hud.stealthed(ms > 0);
        this.hooks.self.vanish(ms > 0);
      } else {
        if (ms > 0) this.vanished.add(id);
        else this.vanished.delete(id);
        this.remotes.setVisible(id, ms === 0 && (this.state !== "playing" || this.alive.has(id)));
      }
    } else if (kind === "fortify") {
      this.glow(id, "#c9a227", ms);
    }
    if (mine && kind === "fortify") this.hud.callout("Fortified!");
    this.masteryEffect(mine, id, kind, ms, at, from, to);
  }

  // On someone's body, yours included.
  private glow(id: number, color: string, ms: number): void {
    if (id === this.hooks.myId()) this.hooks.self.glow(color, ms);
    else this.remotes.glow(id, color, ms);
  }
  private chill(id: number, ms: number): void {
    if (id === this.hooks.myId()) this.hooks.self.chill(ms);
    else this.remotes.chill(id, ms);
  }
  private disguise(id: number, model: THREE.Object3D | null, hideTags = false): void {
    if (id === this.hooks.myId()) this.hooks.self.disguise(model);
    else this.remotes.disguise(id, model, hideTags);
  }

  private weaponOf(id: number): Held | null {
    if (this.guns) return this.guns.gunOf(id);
    return id === this.hooks.myId() ? this.weapon : (this.held.get(id) ?? null);
  }

  // Team rings under everyone, and the HUD's team counts.
  private showTeams(): void {
    const me = this.hooks.myId();
    this.remotes.forEachId((id) => {
      const team = this.teams.get(id);
      this.remotes.setTeam(id, team === undefined ? null : TEAM_COLORS[team]);
    });
    const alive: [number, number] = [0, 0];
    for (const id of this.alive) {
      const t = this.teams.get(id);
      if (t !== undefined) alive[t] += 1;
    }
    this.hud.setTeam(this.teams.get(me) ?? null, alive);
  }

  // How fast you move: your class and hand, times whatever's on you now.
  private boosts = { windstep: 0, ascend: 0, frozen: 0, rock: 0, haste: 0 }; // until (performance.now)
  private applySpeed(): void {
    const now = performance.now();
    const b = this.boosts;
    this.hooks.onSpeed((this.guns?.speed ?? moveSpeed(this.cls, this.hand)) * (now < b.windstep ? WINDSTEP_SPEED : 1) * (now < b.ascend ? ASCEND.speed : 1) * (now < b.frozen ? 0 : 1) * (now < b.rock ? ROCK.speed : 1) * (now < b.haste ? POWERUPS.haste.speed : 1));
  }
  private boost(kind: keyof Royale["boosts"], ms: number): void {
    this.boosts[kind] = performance.now() + ms;
    this.applySpeed();
    setTimeout(() => this.applySpeed(), ms + 20);
  }

  // The powerup in your pocket (the server's word for it); F uses it.
  heldPowerup: PowerupKind | null = null;
  usePowerup(): void {
    if (!this.heldPowerup || !this.hud.canAct) return;
    this.hooks.send({ t: "usePowerup" });
  }

  private powerupEffect(mine: boolean, id: number, kind: "haste" | "quadjump" | "fury", ms: number, where: Vec3 | null): void {
    const color = { haste: "#ffe14a", quadjump: "#dff3ff", fury: "#ff3b3b" }[kind];
    sound.fx(kind === "fury" ? "fortify" : "blink", { at: mine ? null : where, rate: kind === "haste" ? 1.5 : 1.1 });
    if (where) blessing(where, "#ffffff", color);
    this.glow(id, color, ms);
    if (!mine) return;
    if (kind === "haste") this.boost("haste", ms);
    if (kind === "quadjump") this.hooks.onMultiJump(ms / 1000, POWERUPS.quadjump.jumps);
    this.hud.callout(kind === "haste" ? "Haste!" : kind === "quadjump" ? "Cloud Boots! Jump four times in a row" : "Fury! You hit harder");
  }

  // Rock Disguise: your own (until when), and who else is a rock right now.
  private rockUntil = 0;
  private rocks = new Map<number, number>(); // id -> until (performance.now)
  private rockEffect(mine: boolean, id: number, ms: number, where: Vec3 | null): void {
    sound.play(RUBBLE, { at: mine ? null : where });
    if (where) rubble(where);
    if (mine) {
      this.rockUntil = ms > 0 ? performance.now() + ms : 0;
      this.boosts.rock = this.rockUntil;
      this.applySpeed();
      this.viewmodel.setHidden(ms > 0 || performance.now() < this.dragonUntil);
      this.disguise(id, ms > 0 ? rockModel(this.level) : null);
      if (ms > 0) {
        this.hud.callout("You're a rock! Attack or use E/R to turn back");
        setTimeout(() => {
          if (this.rockUntil && performance.now() >= this.rockUntil - 50) this.rockEffect(true, id, 0, null);
        }, ms + 20);
      }
      return;
    }
    if (ms > 0) {
      this.remotes.disguise(id, rockModel(this.level), true);
      this.rocks.set(id, performance.now() + ms);
    } else if (this.rocks.delete(id)) this.remotes.disguise(id, null);
  }

  // Dragon Form: until when you're one, and everyone's dragon bodies.
  private dragonUntil = 0;
  private dragons = new Map<number, DragonForm>();

  // The level 15/20/25 abilities' effects.
  private legendEffect(mine: boolean, id: number, kind: string, ms: number, at: Vec3 | null, from?: Vec3, to?: Vec3): boolean {
    const where = from ?? at ?? (mine ? null : this.remotes.positionOf(id));
    switch (kind) {
      case "freeze":
        sound.play(ICE, { at, rate: 0.9 });
        if (mine) {
          this.boost("frozen", ms);
          this.hooks.onFreeze(ms / 1000);
          this.hud.callout("Frozen solid!");
        }
        this.chill(id, ms);
        if (where) freeze(where);
        return true;
      case "frostnova":
        if (where) frostNova(where, FROSTNOVA.radius, this.spells.surface([where[0], where[1] - 0.85, where[2]]));
        sound.fx("frost", { at, rate: 0.6 });
        sound.play(ICE, { at });
        return true;
      case "whirlwind":
      case "cyclone":
        if (where) whirl(where, kind === "cyclone" ? CYCLONE.radius : WHIRLWIND.radius, kind === "cyclone" ? "#bff5ff" : "#e6e0cc", kind === "cyclone");
        sound.fx("heavySwing", { at, rate: 0.8 });
        sound.play("gust", { at });
        return true;
      case "holynova":
        if (where) holyNova(where, HOLYNOVA.radius);
        sound.fx("levelUp", { at, volume: 0.7 });
        return true;
      case "fists":
        if (to) flurry(to);
        sound.play(["punch0", "punch1", "punch2"], { at, rate: 1.4 });
        setTimeout(() => sound.play(["punch0", "punch1", "punch2"], { at, rate: 1.6 }), 90);
        setTimeout(() => sound.play(["punch0", "punch1", "punch2"], { at, rate: 1.5 }), 180);
        return true;
      case "rally":
        sound.fx("fortify", { at, rate: 0.8 });
        if (mine) this.hud.callout("Rallied! Less damage for a while");
        this.glow(id, "#ffcf5a", ms);
        return true;
      case "ascend":
        sound.fx("levelUp", { at, rate: 0.7 });
        if (mine) {
          this.boost("ascend", ms);
          this.hud.callout("Transcendence!");
        }
        this.glow(id, "#fff2a8", ms);
        if (where) blessing(where, "#fff6d8", "#9fe6ff", { strong: 2 });
        return true;
      case "rock":
        this.rockEffect(mine, id, ms, where);
        return true;
      case "haste":
      case "quadjump":
      case "fury":
        this.powerupEffect(mine, id, kind, ms, where);
        return true;
      case "dragon": {
        sound.play("drake", { at, rate: 0.85, reach: 80 });
        sound.boom("boom", { at, volume: 0.7 });
        if (where) {
          explosion(where, 1.8, null);
          burn(where, 1.5);
        }
        if (mine) {
          this.dragonUntil = performance.now() + ms;
          this.viewmodel.setHidden(true);
          this.hooks.onSoar(ms / 1000);
          this.hud.callout("You're a dragon! Space to climb, C to dive, click to breathe fire");
          setTimeout(() => {
            if (performance.now() >= this.dragonUntil - 50) this.viewmodel.setHidden(false);
          }, ms + 20);
        }
        const dragon = new DragonForm(ms);
        this.disguise(id, dragon.model);
        this.dragons.set(id, dragon);
        return true;
      }
    }
    return false;
  }


  // Level 11+ ability effects.
  private masteryEffect(mine: boolean, id: number, kind: string, ms: number, at: Vec3 | null, from?: Vec3, to?: Vec3): void {
    if (this.legendEffect(mine, id, kind, ms, at, from, to)) return;
    const where = at ?? this.remotes.positionOf(id);
    if (kind === "spin") {
      if (mine) {
        this.hooks.onSpin(ms);
        this.hud.callout("Caught in the tornado!");
      }
      sound.play("gust", { at });
      return;
    }
    if (kind === "invert") {
      sound.fx("stealth", { at, rate: 0.6 });
      if (mine) {
        this.hooks.onInvert(ms);
        this.hud.callout("Cursed!");
      }
      this.glow(id, "#b48cff", ms);
    } else if (kind === "giant") {
      sound.fx("fortify", { at, rate: 0.5 });
      sound.fx("rumble", { at });
      if (mine) {
        this.hooks.onGiant(ms);
        this.hud.callout("Giant!");
      } else this.remotes.setScale(id, GIANT.scale, ms);
    } else if (kind === "burn") {
      sound.play(BURSTS, { at, volume: 0.8 });
      if (mine) this.hud.callout("Too hot!");
      if (where) burn(where);
    } else if (kind === "windstep") {
      sound.fx("blink", { at, rate: 1.4, volume: 0.6 });
      if (mine && ms > 0) {
        this.boost("windstep", ms);
        this.hud.callout("Windstep!");
      }
      this.glow(id, "#bff5ff", ms);
      if (where) whirl(where, 0.9, "#cfeeff", true);
    } else if (kind === "glide") {
      sound.fx("blink", { at, rate: 0.7 });
      if (mine) this.hooks.onGlide(ms / 1000);
      if (where) blessing(where, "#ffffff", "#a99bff", { strong: 0.8 });
    } else if (kind === "shockwave" && from) {
      flash(from, "#dff4ff", 1.1, 26, 300);
      shockwave([from[0], from[1] - 0.85, from[2]], SHOCKWAVE.radius, "#f2fbff", "#5ab8ff", 0.38);
      sparks(from, "#ffffff", "#7accff", { count: 40, speed: 10, up: 1, gravity: 4, life: 0.5 });
      sound.play("shock", { at: mine ? null : from, reach: 70 });
    } else if (kind === "heal" || kind === "aegis") {
      // Green and gold light rising (heal), or a blue shell (a shield).
      const heal = kind === "heal";
      if (where && heal) blessing(where, "#fff6c8", "#5fe07a", { strong: 1.3 });
      else if (where) ward(where);
      sound.fx(heal ? "levelUp" : "ward", { at, volume: 0.5 });
      if (mine) this.hud.callout(heal ? "Healed!" : "Shielded!");
    } else if (kind === "judgment") {
      sound.fx("sting", { at, rate: 1.4, volume: 0.6 });
      sound.play(THUNDER, { at, volume: 0.5, rate: 1.2 });
      if (where) lightning([where[0], where[1] + 7, where[2]], [where[0], where[1] + 0.6, where[2]], "#fffbe6", "#ffb52a", 0.16, 0.4, 9, 2);
      if (mine) this.hud.callout("Judged!");
      this.glow(id, "#ffd25a", ms);
    } else if (kind === "chain" && from && to) {
      // A chain from the Knight to whoever they hooked, for a moment.
      pullChain(this.scene, from, to, ms);
      sound.play("chop", { at: mine ? null : to });
      if (mine) this.hud.callout("Hooked!");
    }
  }

  // The class picker. Mid-round (while still in it) the change waits for the
  // round to end; the HUD shows it's coming.
  private pickClass(cls: ClassId): void {
    const fighting = this.state === "playing" && this.alive.has(this.hooks.myId());
    this.pendingCls = fighting && cls !== this.cls ? cls : null;
    this.hud.pending(this.pendingCls);
    this.hooks.send({ t: "class", cls });
  }

  // 1 / 2 / mouse wheel. The server confirms with an "equip" message.
  switchHand(hand: Hand | "toggle"): void {
    if (this.guns) return this.guns.swap(hand);
    const next = hand === "toggle" ? (this.hand === "main" ? "backup" : "main") : hand;
    if (next === this.hand) return;
    this.hand = next;
    sound.play(weaponOf(this.cls, next) === "spell" ? "cloth" : "drawKnife", { volume: 0.6 });
    this.handReadyAt = performance.now() + SWAP_MS;
    this.applyLoadout();
    this.hooks.send({ t: "hand", hand: next });
  }

  // Can you attack (again) yet? held: the button's just being held down, which
  // goes on attacking; but it takes a new click to give yourself away.
  ready(held: boolean): boolean {
    const now = performance.now();
    if (!this.hud.canAct || now < this.handReadyAt || now < this.readyAt.primary || now < this.nagUntil) return false;
    return !held || (!this.stealthed && now >= this.rockUntil);
  }
  private stealthed = false;
  private nagUntil = 0; // told you "No magic here!"; once is enough for a moment

  // eye: yours. (Afloat, your head is out, and everything works.)
  private underWater(eye: THREE.Vector3): boolean {
    return submerged(this.level.mere, [eye.x, eye.y, eye.z]);
  }

  // Left click: use what's in hand. Right click: a Fireball.
  attack(button: "primary" | "fireball", origin: THREE.Vector3, dir: THREE.Vector3): void {
    const now = performance.now();
    if (!this.hud.canAct || now < this.handReadyAt) return;
    if ((button === "fireball" || WEAPONS[this.weapon].kind === "spell" || WEAPONS[this.weapon].kind === "projectile") && this.fields.inNullZone(origin)) {
      this.hud.callout("No magic here!");
      this.nagUntil = now + 600;
      return;
    }
    if (this.underWater(origin)) {
      const fire = button === "fireball" ? this.fireballs > 0 : now < this.dragonUntil;
      const dry = button === "primary" && !fire && WEAPONS[this.weapon].dry;
      if (fire || dry) {
        const other = WEAPONS[weaponOf(this.cls, this.hand === "main" ? "backup" : "main")].name.toLowerCase();
        this.hud.callout(fire ? "Fire goes out under water" : `A bow is no use under water. Draw your ${other} (${this.hand === "main" ? 2 : 1})`);
        this.nagUntil = now + 900;
        return;
      }
    }
    const o: Vec3 = [round3(origin.x), round3(origin.y), round3(origin.z)];
    const d: Vec3 = [dir.x, dir.y, dir.z];
    // Dragon Form: every attack is a blast of fire.
    if (now < this.dragonUntil && button === "primary") {
      if (now < this.readyAt.primary) return;
      this.readyAt.primary = now + DRAGON.fireMs;
      this.seq += 1;
      this.castSound("flame", null, 0.8);
      this.dragons.get(this.hooks.myId())?.breathe();
      this.spells.castLocal(this.seq, "flame", o, [d]);
      this.hooks.send({ t: "attack", o, d, seq: this.seq });
      return;
    }
    if (button === "fireball") {
      if (this.fireballs <= 0 || now < this.readyAt.fireball) return;
      this.readyAt.fireball = now + SPELLS.fireball.cooldownMs;
      this.seq += 1;
      this.castSound("fireball", null);
      this.hooks.self.swing();
      this.spells.castLocal(this.seq, "fireball", o, castDirections("fireball", d));
      this.hooks.send({ t: "cast", spell: "fireball", o, d, seq: this.seq });
      return;
    }
    const weapon = WEAPONS[this.weapon];
    const cooldown = weapon.kind === "spell" ? SPELLS[this.primary].cooldownMs : weapon.kind === "projectile" ? SPELLS[weapon.projectile ?? "arrow"].cooldownMs : weapon.melee!.cooldownMs;
    if (now < this.readyAt.primary) return;
    this.readyAt.primary = now + cooldown;
    this.seq += 1;
    this.viewmodel.swing(cooldown);
    this.hooks.self.swing();
    if (weapon.kind === "spell") sound.fx(CAST_SOUND[this.primary]);
    else if (weapon.kind === "projectile") sound.fx(CAST_SOUND[weapon.projectile ?? "arrow"]);
    else sound.fx(this.weapon === "daggers" ? "swing" : "heavySwing", { rate: this.weapon === "daggers" ? 1.3 : 1 });
    if (weapon.kind === "spell") {
      this.spells.castLocal(this.seq, this.primary, o, castDirections(this.primary, d));
      this.hooks.send({ t: "cast", spell: this.primary, o, d, seq: this.seq });
    } else {
      if (weapon.kind === "projectile") this.spells.castLocal(this.seq, weapon.projectile ?? "arrow", o, [d]);
      this.hooks.send({ t: "attack", o, d, seq: this.seq });
    }
  }

  // The first monster or copy along your aim: how far (m), or null.
  firstAlong(from: THREE.Vector3, dir: THREE.Vector3, range: number): number | null {
    const near = Math.min(this.monsters.firstAlong(from, dir, range) ?? Infinity, this.decoys.firstAlong(from, dir, range) ?? Infinity);
    return near === Infinity ? null : near;
  }

  // hands: how what you hold moves in view (see View). ground: the floor's
  // height under a point.
  update(time: number, me: THREE.Vector3, serverNow: number, hands: Hands, ground: Ground): void {
    this.heartbeat(performance.now());
    this.storm.update(serverNow);
    this.spells.update();
    this.pickups.update(time);
    this.viewmodel.update(hands);
    this.guns?.update(time, me, this.camera.rotation.y, this.camera, this.thirdPerson);
    this.monsters.update(serverNow, ground);
    const nowMs = performance.now();
    for (const [id, until] of this.rocks) {
      if (nowMs < until) continue;
      this.disguise(id, null);
      this.rocks.delete(id);
    }
    // Anyone in Dragon Form: fly; and change back after.
    for (const [id, dragon] of this.dragons) {
      if (nowMs >= dragon.until) {
        this.disguise(id, null);
        this.dragons.delete(id);
        continue;
      }
      dragon.update();
    }
    const c = this.storm.circle(serverNow);
    const inStorm = !!c && Math.hypot(me.x - c[0], me.z - c[1]) > c[2];
    this.inStorm = inStorm;
    const now = performance.now();
    this.hud.update(Math.max(0, this.readyAt.primary - now), Math.max(0, this.handReadyAt - now), inStorm);
    const abilities = this.chosen;
    this.fields.update(Math.min(0.1, (now - this.lastUpdate) / 1000), (id) => (id === this.hooks.myId() ? [me.x, me.y, me.z] : this.remotes.positionOf(id)));
    this.lastUpdate = now;
    this.decoys.update();
    // The fallen have sunk away: hide them now.
    for (const [id, until] of this.dyingUntil) {
      if (now < until) continue;
      this.dyingUntil.delete(id);
      this.refreshVisibility();
    }
    this.hud.abilities(
      [...abilities],
      this.abilityReadyAt.map((t, i) => Math.max(0, t - now) / ABILITIES[abilities[i]].cooldownMs),
    );
  }

  // A new arena: spells stop at its walls.
  setLevel(level: Level): void {
    this.level = level;
    this.boxes = level.boxes;
    this.storm.setLevel(level);
    this.guns?.clear();
    this.spells.setBoxes(level.boxes);
    this.spells.mere = level.mere;
  }

  // The level plus conjured walls (spells stop at those too).
  setBoxes(boxes: Box[]): void {
    this.boxes = boxes;
    this.spells.setBoxesKeepFlying(boxes);
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onKey);
    this.spells.dispose();
    this.monsters.clear();
    this.fields.dispose();
    this.decoys.clear();
    this.guns?.dispose();
    this.viewmodel.dispose();
    this.hud.dispose();
    this.hooks.onSpeed(1);
  }
}

// A Wizard in Rock Disguise: a boulder like the map's own, sitting on the
// ground (an avatar's origin is 0.9 m above its feet).
export function rockModel(level: Level): THREE.Group {
  const rocks = level.boxes.filter((b) => family(b.color) === "rock");
  const other = level.boxes.some((b) => b.color === BASALT.box) ? BASALT.rock : "#8a8698";
  const stone = (rocks.find((b) => Math.max(...b.size) <= 4.5) ?? rocks[0])?.color ?? other;
  const colors = { stone, stoneDark: `#${new THREE.Color(stone).multiplyScalar(0.42).getHexString()}` };
  const group = new THREE.Group();
  for (const [x, y, z, w, h, d, turn] of [[0, 0.44, 0, 1.05, 0.74, 0.95, 0.7], [0.82, 0.12, 0.34, 0.3, 0.24, 0.27, 2.1], [-0.62, 0.08, 0.6, 0.2, 0.17, 0.22, 4.4]]) {
    const rock = thing("boulder", colors);
    rock.position.set(x, y - 0.9, z);
    rock.scale.set(w, h, d);
    rock.rotation.y = turn;
    group.add(rock);
  }
  return group;
}
