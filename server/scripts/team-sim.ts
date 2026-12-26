// The two year trials' bosses against teams of 1 to 5, without a server: is
// it harder for each of them, the more there are? And the other bosses: as before?
//
//   node server/scripts/team-sim.ts [magister|basilisk|tyrant]   # one of them (run them side by side), or all

import { BOSSES, type BossKind } from "../../shared/src/bosses.ts";
import { chamber } from "../../shared/src/levels/chamber.ts";
import type { Level } from "../../shared/src/levels/types.ts";
import { trial7 } from "../../shared/src/levels/trial7.ts";
import { vault } from "../../shared/src/levels/vault.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { Boss } from "../src/bosses/Boss.ts";
import { NavGrid } from "../src/bots/NavGrid.ts";

const only = process.argv[2];
let now = 1_000_000;
Date.now = () => now;
const DT = 0.05;
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};

// Everybody walks about in circles, and dodges nothing. Damage each takes in a minute.
function fight(kind: BossKind, level: Level, center: Vec3, team: number, hpShare: number) {
  const SECONDS = 400;
  const grid = new NavGrid(level);
  const { home, arena, pipes } = level.bossFight!;
  const fighters = Array.from({ length: team }, (_, i) => ({ id: i + 1, p: [...center] as Vec3 }));
  const hit = new Set<number>();
  let [damage, knights, worst] = [0, 0, 0];
  const boss = new Boss(kind, arena ?? { min: [-1000, -50, -1000], max: [1000, 200, 1000] }, home, {
    fighters: () => fighters,
    hurt: (id, _by, amount) => ((damage += amount), (worst = Math.max(worst, amount)), hit.add(id)),
    defeated: () => {},
    broadcast: (_m: ServerMsg) => {},
    boxes: () => level.boxes,
    grid: () => grid,
    facing: () => null,
    summon: (_k, _p, n) => (knights = Math.max(knights, n)),
    summoned: () => 0,
    pipes,
  });
  boss.step(now, DT);
  const max = boss.health.max;
  boss.hit(max * (1 - hpShare));
  for (let t = 0; t < SECONDS; t += DT) {
    now += DT * 1000;
    fighters.forEach((f, i) => {
      const a = t * 0.5 + (i / team) * Math.PI * 2;
      f.p = [center[0] + Math.cos(a) * 9, center[1], center[2] + Math.sin(a) * 9];
    });
    boss.step(now, DT);
  }
  return { max, each: (damage / team / SECONDS) * 60, knights, worst, hit: hit.size };
}

for (const [kind, level, center] of [["magister", vault, [0, 0.95, -46]], ["basilisk", chamber, [0, 0.95, chamber.bossFight!.home[2] + 14]]] as [BossKind, Level, Vec3][]) {
  if (only && only !== kind) continue;
  console.log(`-- ${BOSSES[kind].name}`);
  const rows = [1, 2, 3, 5].map((n) => {
    const parts = [0.9, 0.5, 0.2].map((share) => fight(kind, level, center, n, share));
    const each = parts.reduce((s, p) => s + p.each, 0) / parts.length;
    const row = { n, max: parts[0].max, each, knights: Math.max(...parts.map((p) => p.knights)), worst: Math.max(...parts.map((p) => p.worst)), hit: Math.min(...parts.map((p) => p.hit)) };
    console.log(`   ${n}: ${row.max} health (${Math.round(row.max / n)} each), ${each.toFixed(0)} damage a minute each, worst hit ${row.worst}, knights ${row.knights}`);
    return row;
  });
  check("alone it's as it was", rows[0].max === BOSSES[kind].hp && rows[0].worst <= 46);
  check("more health for every extra wizard", rows.every((r) => r.max === Math.round(BOSSES[kind].hp * (1 + 0.85 * (r.n - 1)))));
  check("each of a team has it harder than one alone", rows.slice(1).every((r) => r.each > rows[0].each));
  check("nobody is left alone", rows.every((r) => r.hit === r.n));
  check("no hit takes someone out in one go", rows.every((r) => r.worst < 80));
}
if (!only || only === "tyrant") {
  const [one, three] = [1, 3].map((n) => fight("tyrant", trial7, [0, 0.95, 0], n, 0.9));
  check("the Tyrant is as he was", one.max === BOSSES.tyrant.hp && three.max === Math.round(BOSSES.tyrant.hp * 2.2) && three.worst <= 46, `${one.max}, ${three.max}, ${three.worst}`);
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
