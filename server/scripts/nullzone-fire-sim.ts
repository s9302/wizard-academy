// A Knight's Null Zone against fire: a Fireball that lands just outside it,
// and everything the bosses throw or call down. No server, no database.
//
//   node server/scripts/nullzone-fire-sim.ts

import { inField, NULLZONE_RADIUS } from "../../shared/src/abilities.ts";
import { BOSSES } from "../../shared/src/bosses.ts";
import type { Level } from "../../shared/src/levels/types.ts";
import { chamber } from "../../shared/src/levels/chamber.ts";
import { trial7 } from "../../shared/src/levels/trial7.ts";
import { trial8 } from "../../shared/src/levels/trial8.ts";
import { trial9 } from "../../shared/src/levels/trial9.ts";
import { vault } from "../../shared/src/levels/vault.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { Boss } from "../src/bosses/Boss.ts";
import { NavGrid } from "../src/bots/NavGrid.ts";
import { RoyaleRoom } from "../src/rooms/RoyaleRoom.ts";

const real = Date.now;
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};

// ---- A Fireball's blast ---- (the room's own splash, on a stand-in for the room)
{
  const blast = (zone: boolean) => {
    const hurt: number[] = [];
    const player = (id: number, p: Vec3) => ({ conn: { id }, p });
    const room = Object.assign(Object.create(RoyaleRoom.prototype), {
      state: "playing",
      players: new Map([[1, player(1, [3, 1, 0])], [2, player(2, [9, 1, 0])]]), // 2: just as close to it, outside
      alive: new Set([1, 2]),
      fields: new Map(zone ? [[1, { id: 1, kind: "nullzone", owner: 1, p: [-1, 0, 0], r: 6, from: real(), until: real() + 9000, start: real() }]] : []),
      bodies: () => [{ id: 1_000_001, p: [4, 1, 0], radius: 0.5, height: 1 }],
      hitMonster: (id: number) => hurt.push(id),
      allBoxes: () => [],
      damage: (t: { conn: { id: number } }) => hurt.push(t.conn.id),
    });
    room.splash({ id: 9, caster: 3, spell: "fireball", d: [0, -1, 0] }, [5.6, 1, 0], null);
    return hurt;
  };
  const [open, shut] = [blast(false), blast(true)];
  console.log(`   blast hits: ${open} without a zone, ${shut} with one`);
  check("a blast just outside doesn't reach into the zone", open.includes(1) && open.includes(1_000_001) && !shut.includes(1) && !shut.includes(1_000_001));
  check("...but still burns those outside it", shut.includes(2));
}

// ---- The bubble ----
{
  const zone = { id: 1, kind: "nullzone", owner: 1, p: [0, 0, 0], r: NULLZONE_RADIUS, ms: 9000, time: real() } as Parameters<typeof inField>[0];
  check("it covers you mid-jump, and to its edge on the ground", inField(zone, [1, 4, 0], real()) && inField(zone, [6.9, 1, 0], real()));
  check("...but not above the bubble, or beside it", !inField(zone, [0, 7.5, 0], real()) && !inField(zone, [7.2, 1, 0], real()));
}

// ---- The bosses ----
let now = 1_000_000;
Date.now = () => now;
const DT = 0.05;
for (const level of [vault, chamber, trial7, trial8, trial9] as Level[]) {
  const fight = level.bossFight!;
  const grid = new NavGrid(level);
  const arena = fight.arena ?? { min: [-1000, -50, -1000] as Vec3, max: [1000, 200, 1000] as Vec3 };
  const magic = (zone: boolean) => {
    const hits = new Map<string, number>();
    const me = { id: 1, p: [0, 0.95, fight.home[2] + (fight.boss === "basilisk" ? 30 : 14)] as Vec3 };
    const boss: Boss = new Boss(fight.boss, arena, fight.home, {
      fighters: () => [me],
      hurt: (_id, by) => hits.set(by, (hits.get(by) ?? 0) + 1),
      defeated: () => {},
      broadcast: () => {},
      boxes: () => level.boxes,
      grid: () => grid,
      pipes: fight.pipes,
      shielded: (p) => zone && Math.hypot(p[0] - me.p[0], p[1] - me.p[1], p[2] - me.p[2]) < NULLZONE_RADIUS,
    });
    boss.step(now, DT);
    for (const share of [1, 0.6, 0.3]) {
      boss.hit(boss.health.hp - boss.health.max * share);
      for (let t = 0; t < 60; t += DT) boss.step((now += DT * 1000), DT);
    }
    return hits;
  };
  // (Its own body still hurts: landings, bites, slams, and the Basilisk's stare.)
  const body = /shockwave|landing|fangs|gaze|eyes|stare/;
  const sum = (m: Map<string, number>) => [...m].filter(([by]) => !body.test(by));
  const [open, shut] = [magic(false), magic(true)];
  check(`${BOSSES[fight.boss].name}: nothing it throws or calls down gets in`, sum(open).length > 0 && sum(shut).length === 0, `without: ${sum(open).map(([k, n]) => `${k} x${n}`).join(", ")}; with: ${[...shut].map(([k, n]) => `${k} x${n}`).join(", ") || "nothing"}`);
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
