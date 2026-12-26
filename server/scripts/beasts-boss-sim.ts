// Do a Druid's beasts go for a boss, and hurt it? Each beast against each
// class-fought boss, without a server or players.
//
//   node server/scripts/beasts-boss-sim.ts

import { BOSS_BODY_ID, type BossKind } from "../../shared/src/bosses.ts";
import type { Level } from "../../shared/src/levels/types.ts";
import { chamber } from "../../shared/src/levels/chamber.ts";
import { trial7 } from "../../shared/src/levels/trial7.ts";
import { trial8 } from "../../shared/src/levels/trial8.ts";
import { trial9 } from "../../shared/src/levels/trial9.ts";
import { vault } from "../../shared/src/levels/vault.ts";
import { MONSTERS } from "../../shared/src/monsters.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { Boss } from "../src/bosses/Boss.ts";
import { NavGrid } from "../src/bots/NavGrid.ts";
import { Monsters } from "../src/monsters/Monsters.ts";

let now = 1_000_000;
Date.now = () => now;
const DT = 0.05;
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};
const DRUID = 1;

for (const level of [vault, chamber, trial7, trial8, trial9] as Level[]) {
  const fight = level.bossFight!;
  const kind: BossKind = fight.boss;
  const grid = new NavGrid(level);
  const arena = fight.arena ?? { min: [-1000, -50, -1000] as Vec3, max: [1000, 200, 1000] as Vec3 };
  for (const beast of ["wolf", "golem", "imp"] as const) {
    const me = { id: DRUID, p: [fight.home[0], 0.95, fight.home[2] + (kind === "basilisk" ? 30 : 14)] as Vec3 }; // (the Basilisk sleeps in the wall)
    let [bites, shots, mauled] = [0, 0, 0];
    const boss: Boss = new Boss(kind, arena, fight.home, {
      fighters: () => [me],
      hurt: () => {},
      defeated: () => {},
      broadcast: () => {},
      boxes: () => level.boxes,
      grid: () => grid,
      pipes: fight.pipes,
    });
    const foes = () => {
      const body = boss.fighting ? boss.target(BOSS_BODY_ID) : null;
      return body ? [body, ...boss.coils()] : [];
    };
    const beasts = new Monsters({
      grid: () => grid,
      prey: () => [me],
      foes,
      everyone: () => [me.p],
      hurt: () => mauled++,
      hurtMonster: (id) => void (id >= BOSS_BODY_ID && bites++),
      canSee: () => true,
      shoot: () => shots++,
    });
    beasts.callBeast(beast, me.p, DRUID, Infinity);
    // Asleep: they leave it be.
    for (let t = 0; t < 3; t += DT) beasts.step((now += DT * 1000), DT);
    const early = bites + shots;
    for (let t = 0; t < 60; t += DT) {
      now += DT * 1000;
      boss.step(now, DT);
      beasts.step(now, DT);
    }
    const n = MONSTERS[beast].ranged ? shots : bites;
    check(`${kind}: a Druid's ${beast} attacks it, and never its Druid`, early === 0 && n >= 3 && mauled === 0, `${n} in 60 s`);
  }
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
