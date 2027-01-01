// Turns raw WebSocket text into a typed message, or null if it is malformed.
// Nothing from a client is trusted until it has passed through here.

import { isWild } from "../../shared/src/levels/forestLife.ts";
import { isHouse } from "../../shared/src/houses.ts";
import { type AbilityId, CLASS_ABILITY_POOL } from "../../shared/src/abilities.ts";
import { SPELL_IDS, type SpellId } from "../../shared/src/combat.ts";
import { PLAYER_PACES } from "../../shared/src/paces.ts";
import { BOT_LEVELS, type ClientMsg, MANEUVER_MS, MAX_ANSWER_LENGTH, type MoveMsg, MAP_LOOKS, SKY_TIMES, type Vec3 } from "../../shared/src/protocol.ts";
import { CLASS_IDS, type ClassId } from "../../shared/src/classes.ts";
import { BIRDS } from "../../shared/src/levels/vaultRules.ts";
import { MONSTER_KINDS, type MonsterKind } from "../../shared/src/monsters.ts";
import { allUnlocks, type Hat, HATS, type PrimarySpell, PRIMARY_SPELLS, type Robe, ROBES } from "../../shared/src/unlocks.ts";
import { CHARM_SIZE, isCharm } from "../../shared/src/charms.ts";
import { isEmote } from "../../shared/src/emotes.ts";
import { isSoldier, type SoldierId, LIVES, type GunRules } from "../../shared/src/guns.ts";
import { isSorting } from "../../shared/src/sorting.ts";
import { findQuest } from "../../shared/src/quests.ts";
import { findSweetheart, isHeartDeed } from "../../shared/src/romance.ts";
import { NPCS } from "../../shared/src/npcs.ts";
import { sanitizeAppearance } from "../../shared/src/appearance.ts";

// The world is small; anything outside this box is garbage or an attack.
const MAX_COORD = 1000;

// (Rockets and grenades: the gun arena's own messages.)
const SPELLS_OF_GUNS = new Set(["rocket", "shell", "frag", "flashbang", "smokenade", "molotov"]);

const ROOM_PATTERN = /^[a-z0-9-]{1,32}$/;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function isVec3(v: unknown): v is Vec3 {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => isFiniteNumber(n) && Math.abs(n) <= MAX_COORD)
  );
}

// A direction: (roughly) a unit vector, made exactly one. Null: it isn't.
function direction(v: unknown): Vec3 | null {
  if (!isVec3(v)) return null;
  const len = Math.hypot(v[0], v[1], v[2]);
  return len < 0.9 || len > 1.1 ? null : [v[0] / len, v[1] / len, v[2] / len];
}

export function parseClientMsg(raw: string): ClientMsg | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return null;
  const msg = data as Record<string, unknown>;

  switch (msg.t) {
    case "hello": {
      if (typeof msg.room !== "string" || !ROOM_PATTERN.test(msg.room)) return null;
      if (msg.from === undefined) return { t: "hello", room: msg.room };
      if (typeof msg.from !== "string" || !ROOM_PATTERN.test(msg.from)) return null;
      return { t: "hello", room: msg.room, from: msg.from };
    }
    case "move": {
      // Clients wrap yaw into -PI..PI before sending.
      if (!isVec3(msg.p) || !isFiniteNumber(msg.ry) || Math.abs(msg.ry) > 4) return null;
      if (!Number.isSafeInteger(msg.tp) || (msg.tp as number) < 0) return null;
      if (msg.c !== undefined && msg.c !== true) return null;
      if (msg.b !== undefined && msg.b !== true) return null;
      if (msg.a !== undefined && msg.a !== true) return null;
      if (msg.l !== undefined && msg.l !== true) return null;
      if (msg.rx !== undefined && (!isFiniteNumber(msg.rx) || Math.abs(msg.rx) > 1.6)) return null;
      if (msg.s !== undefined && (!isFiniteNumber(msg.s) || msg.s < CHARM_SIZE.dwindle! || msg.s > CHARM_SIZE.loom!)) return null;
      if (msg.ct !== undefined && (!isFiniteNumber(msg.ct) || msg.ct < 0)) return null;
      const move: MoveMsg = { t: "move", p: [msg.p[0], msg.p[1], msg.p[2]], ry: msg.ry, tp: msg.tp as number };
      if (msg.c) move.c = true;
      if (msg.b) move.b = true;
      if (msg.a) move.a = true;
      if (msg.l) move.l = true;
      if (msg.rx !== undefined) move.rx = msg.rx;
      if (msg.s !== undefined) move.s = msg.s;
      if (msg.ct !== undefined) move.ct = msg.ct;
      if (msg.maneuver && typeof msg.maneuver === "object") {
        const { kind, ms } = msg.maneuver as Record<string, unknown>;
        if ((kind === "dash" || kind === "rollLeft" || kind === "rollRight") && isFiniteNumber(ms) && ms >= 0 && ms < MANEUVER_MS[kind]) {
          move.maneuver = { kind, ms };
        }
      }
      return move;
    }
    case "emote":
      return isEmote(msg.e) ? { t: "emote", e: msg.e } : null;
    case "sort":
      return isSorting(msg.answers) ? { t: "sort", answers: msg.answers.map(({ q, a }) => ({ q, a })) } : null;
    case "questDo": {
      const quest = findQuest(msg.id);
      if (!quest) return null;
      if (msg.do === "accept" || msg.do === "finish") return { t: "questDo", do: msg.do, id: quest.id };
      if (msg.do !== "take" || !Number.isSafeInteger(msg.i) || !quest.spots[msg.i as number]) return null;
      return { t: "questDo", do: "take", id: quest.id, i: msg.i as number };
    }
    case "heartDo": {
      const s = findSweetheart(msg.who);
      return s && isHeartDeed(msg.do) ? { t: "heartDo", do: msg.do, who: s.id } : null;
    }
    case "charm": {
      if (!isCharm(msg.c)) return null;
      if (msg.npc !== undefined) return typeof msg.npc === "string" && (Object.hasOwn(NPCS, msg.npc) || isWild(msg.npc)) ? { t: "charm", c: msg.c, npc: msg.npc } : null;
      if (msg.on !== undefined) return Number.isSafeInteger(msg.on) ? { t: "charm", c: msg.c, on: msg.on as number } : null;
      return { t: "charm", c: msg.c };
    }
    case "respawn":
      return { t: "respawn" };
    case "restart":
      return { t: "restart" };
    case "bots":
      if (msg.action !== "add" && msg.action !== "remove") return null;
      return { t: "bots", action: msg.action };
    case "attack": {
      if (!isVec3(msg.o) || !isVec3(msg.d) || !Number.isSafeInteger(msg.seq) || (msg.seq as number) < 0) return null;
      const len = Math.hypot(msg.d[0], msg.d[1], msg.d[2]);
      if (len < 0.9 || len > 1.1) return null;
      return { t: "attack", o: [msg.o[0], msg.o[1], msg.o[2]], d: [msg.d[0] / len, msg.d[1] / len, msg.d[2] / len], seq: msg.seq as number };
    }
    case "ability": {
      if (msg.slot !== 0 && msg.slot !== 1) return null;
      if (!isVec3(msg.o) || !isVec3(msg.d)) return null;
      const len = Math.hypot(msg.d[0], msg.d[1], msg.d[2]);
      if (len < 0.9 || len > 1.1) return null;
      if (msg.at !== undefined && !isVec3(msg.at)) return null;
      const at: Vec3 | undefined = msg.at ? [msg.at[0], msg.at[1], msg.at[2]] : undefined;
      return { t: "ability", slot: msg.slot, o: [msg.o[0], msg.o[1], msg.o[2]], d: [msg.d[0] / len, msg.d[1] / len, msg.d[2] / len], ...(at ? { at } : {}) };
    }
    case "fire": {
      const d = direction(msg.d);
      if (!d || !isVec3(msg.o) || !Number.isSafeInteger(msg.seq) || (msg.seq as number) < 0) return null;
      return { t: "fire", o: [msg.o[0], msg.o[1], msg.o[2]], d, seq: msg.seq as number, ...(msg.aim === true ? { aim: true } : {}) };
    }
    case "nade": {
      const d = direction(msg.d);
      return d && isVec3(msg.o) ? { t: "nade", o: [msg.o[0], msg.o[1], msg.o[2]], d } : null;
    }
    case "stab": {
      const d = direction(msg.d);
      return d ? { t: "stab", d } : null;
    }
    case "reload":
      return { t: "reload" };
    case "takeGun":
      return { t: "takeGun" };
    case "soldier":
      return isSoldier(msg.cls) ? { t: "soldier", cls: msg.cls } : null;
    case "setRules": {
      const r = msg.rules as Record<string, unknown> | null;
      if (typeof r !== "object" || r === null) return null;
      const rules: Partial<GunRules> = {};
      for (const key of ["storm", "regen", "respawn"] as const) {
        if (r[key] === undefined) continue;
        if (typeof r[key] !== "boolean") return null;
        rules[key] = r[key];
      }
      if (r.lives !== undefined) {
        const lives = LIVES.find((n) => n === r.lives);
        if (lives === undefined) return null;
        rules.lives = lives;
      }
      return { t: "setRules", rules };
    }
    case "ready":
      return { t: "ready" };
    case "dqThrow": {
      if (!isVec3(msg.d)) return null;
      const len = Math.hypot(msg.d[0], msg.d[1], msg.d[2]);
      if (len < 0.5 || len > 1.5) return null;
      return { t: "dqThrow", d: [msg.d[0] / len, msg.d[1] / len, msg.d[2] / len] };
    }
    case "dqJinx": {
      if (!isVec3(msg.o) || !isVec3(msg.d)) return null;
      const len = Math.hypot(msg.d[0], msg.d[1], msg.d[2]);
      if (len < 0.5 || len > 1.5) return null;
      return { t: "dqJinx", o: [msg.o[0], msg.o[1], msg.o[2]], d: [msg.d[0] / len, msg.d[1] / len, msg.d[2] / len] };
    }
    case "usePowerup":
      return { t: "usePowerup" };
    case "vaultDo":
      if ((msg.do !== "catch" && msg.do !== "drink") || !Number.isSafeInteger(msg.i) || (msg.i as number) < 0 || (msg.i as number) >= BIRDS.count) return null;
      return { t: "vaultDo", do: msg.do, i: msg.i as number };
    case "unstuck":
      return { t: "unstuck" };
    case "chaseSetting":
      if (msg.grapple !== undefined && typeof msg.grapple !== "boolean") return null;
      if (msg.powerups !== undefined && typeof msg.powerups !== "boolean") return null;
      if (msg.grapple === undefined && msg.powerups === undefined) return null;
      return { t: "chaseSetting", grapple: msg.grapple as boolean | undefined, powerups: msg.powerups as boolean | undefined };
    case "mapLook": {
      const look = MAP_LOOKS.find((l) => l === msg.look);
      return look ? { t: "mapLook", look } : null;
    }
    case "skyTime": {
      const time = SKY_TIMES.find((s) => s === msg.time);
      return time ? { t: "skyTime", time } : null;
    }
    case "minimap":
      return typeof msg.on === "boolean" ? { t: "minimap", on: msg.on } : null;
    case "pace": {
      const pace = PLAYER_PACES.find((p) => p === msg.pace);
      return pace ? { t: "pace", pace } : null;
    }
    case "botLevel": {
      const level = BOT_LEVELS.find((l) => l === msg.level);
      return level ? { t: "botLevel", level } : null;
    }
    case "brooms":
      return typeof msg.on === "boolean" ? { t: "brooms", on: msg.on } : null;
    case "grapple": {
      if (!isVec3(msg.d)) return null;
      const len = Math.hypot(msg.d[0], msg.d[1], msg.d[2]);
      if (len < 0.9 || len > 1.1) return null;
      return { t: "grapple", d: [msg.d[0] / len, msg.d[1] / len, msg.d[2] / len] };
    }
    case "chaseMap":
      if (typeof msg.map !== "string" || !ROOM_PATTERN.test(msg.map)) return null;
      return { t: "chaseMap", map: msg.map };
    case "mode":
      if (msg.mode !== "ffa" && msg.mode !== "teams") return null;
      return { t: "mode", mode: msg.mode };
    case "mapSet":
      if (msg.set !== "original" && msg.set !== "cod") return null;
      return { t: "mapSet", set: msg.set };
    case "pickTeam":
      if (msg.team !== 0 && msg.team !== 1 && msg.team !== null) return null;
      return { t: "pickTeam", team: msg.team };
    case "botSet": {
      if (!Number.isSafeInteger(msg.id)) return null;
      const out: { t: "botSet"; id: number; cls?: ClassId; soldier?: SoldierId; team?: 0 | 1 } = { t: "botSet", id: msg.id as number };
      if (msg.cls !== undefined) {
        if (!CLASS_IDS.includes(msg.cls as ClassId)) return null;
        out.cls = msg.cls as ClassId;
      }
      if (msg.soldier !== undefined) {
        if (!isSoldier(msg.soldier)) return null;
        out.soldier = msg.soldier;
      }
      if (msg.team !== undefined) {
        if (msg.team !== 0 && msg.team !== 1) return null;
        out.team = msg.team;
      }
      return out;
    }
    case "vote":
      if (typeof msg.arena !== "string" || !ROOM_PATTERN.test(msg.arena)) return null;
      return { t: "vote", arena: msg.arena };
    case "hand":
      if (msg.hand !== "main" && msg.hand !== "backup") return null;
      return { t: "hand", hand: msg.hand };
    case "class":
      if (!CLASS_IDS.includes(msg.cls as ClassId)) return null;
      return { t: "class", cls: msg.cls as ClassId };
    case "abilities": {
      // Shape only; whether they're this class's and unlocked is checked when used.
      if (!CLASS_IDS.includes(msg.cls as ClassId)) return null;
      const pool = CLASS_ABILITY_POOL[msg.cls as ClassId] as string[];
      if (typeof msg.e !== "string" || typeof msg.r !== "string" || !pool.includes(msg.e) || !pool.includes(msg.r) || msg.e === msg.r) return null;
      return { t: "abilities", cls: msg.cls as ClassId, e: msg.e as AbilityId, r: msg.r as AbilityId };
    }
    case "cast": {
      // Arrows only come from the bow ("attack"), never cast directly.
      if (!SPELL_IDS.includes(msg.spell as SpellId) || msg.spell === "arrow" || msg.spell === "holy" || msg.spell === "thorn" || msg.spell === "ember" || msg.spell === "hex" || msg.spell === "flame" || SPELLS_OF_GUNS.has(msg.spell as string) || !isVec3(msg.o) || !isVec3(msg.d)) return null;
      if (!Number.isSafeInteger(msg.seq) || (msg.seq as number) < 0) return null;
      // Direction must be (roughly) a unit vector; the server renormalizes it.
      const len = Math.hypot(msg.d[0], msg.d[1], msg.d[2]);
      if (len < 0.9 || len > 1.1) return null;
      const d: Vec3 = [msg.d[0] / len, msg.d[1] / len, msg.d[2] / len];
      return { t: "cast", spell: msg.spell as SpellId, o: [msg.o[0], msg.o[1], msg.o[2]], d, seq: msg.seq as number };
    }
    case "loadout": {
      // Shape only; whether each choice is unlocked is checked when saving.
      if (!PRIMARY_SPELLS.includes(msg.primary as PrimarySpell)) return null;
      if (!HATS.includes(msg.hat as Hat) || !ROBES.includes(msg.robe as Robe)) return null;
      // Appearance: unknown values fall back to defaults (older clients send none).
      const look = sanitizeAppearance(msg, allUnlocks());
      if (msg.house !== undefined && !isHouse(msg.house)) return null;
      return { t: "loadout", primary: msg.primary as PrimarySpell, hat: msg.hat as Hat, robe: msg.robe as Robe, ...look, ...(isHouse(msg.house) ? { house: msg.house } : {}) };
    }
    case "monsters":
      if (msg.action !== "add" && msg.action !== "remove") return null;
      if (msg.kind !== undefined && msg.kind !== "mixed" && !MONSTER_KINDS.includes(msg.kind as MonsterKind)) return null;
      return { t: "monsters", action: msg.action, kind: (msg.kind as MonsterKind | "mixed" | undefined) ?? "mixed" };
    case "useDoor":
      if (typeof msg.id !== "string" || !ROOM_PATTERN.test(msg.id)) return null;
      if (msg.answer === undefined) return { t: "useDoor", id: msg.id };
      if (typeof msg.answer !== "string" || msg.answer.length > MAX_ANSWER_LENGTH) return null;
      return { t: "useDoor", id: msg.id, answer: msg.answer };
    case "tag":
      if (!Number.isSafeInteger(msg.target) || (msg.target as number) < 1) return null;
      return { t: "tag", target: msg.target as number };
    default:
      return null;
  }
}
