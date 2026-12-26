// The Hollow Magister's fight without a server or players: does he keep to his
// throne room, get about, attack in every phase, and can his lance be hidden
// from?
//
//   node server/scripts/magister-sim.ts

import { MAGISTER } from "../../shared/src/bosses.ts";
import { inZone } from "../../shared/src/levels/types.ts";
import { PLAYER_RADIUS } from "../../shared/src/constants.ts";
import { vault } from "../../shared/src/levels/vault.ts";
import { THRONE_ROOM, VAULT_ROOMS } from "../../shared/src/levels/vaultRules.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { Boss } from "../src/bosses/Boss.ts";
import { NavGrid } from "../src/bots/NavGrid.ts";

let now = 1_000_000;
Date.now = () => now;
const DT = 0.05;
let failures = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};
const grid = new NavGrid(vault);
const fight = vault.bossFight!;
const arena = fight.arena!;

// hides: they keep a pillar between themselves and him. (They step out of circles, and jump the waves: only the lance counts.)
function run(seconds: number, hpShare: number, hides: boolean) {
  const seen = new Map<string, number>();
  const hits = new Map<string, number>();
  const strikes: Vec3[] = [];
  const me = { id: 1, p: [0, 0.95, -36] as Vec3 };
  let summoned = 0;
  let asked = false;
  const boss: Boss = new Boss("magister", arena, fight.home, {
    fighters: () => [me],
    hurt: (_id, by) => hits.set(by, (hits.get(by) ?? 0) + 1),
    defeated: () => {},
    broadcast: (m: ServerMsg) => {
      const what = m.t === "boss" ? (m.windup ? `boss ${m.act}` : "") : m.t === "bossStrike" ? `strike ${m.kind ?? "lightning"}` : m.t === "bossShot" ? `shot ${m.shot.kind}` : m.t;
      if (m.t === "bossStrike") strikes.push(m.p);
      if (what) seen.set(what, (seen.get(what) ?? 0) + 1);
    },
    boxes: () => vault.boxes,
    grid: () => grid,
    summon: (_k, near, n) => ((asked = inZone(near, arena)), (summoned = n)),
    summoned: () => summoned,
  });
  boss.step(now, DT);
  boss.hit(boss.health.max * (1 - hpShare));
  const pos = () => (boss.stateMsg() as Extract<ServerMsg, { t: "boss" }>).p;
  let [walked, blinks, outside, off] = [0, 0, 0, 0];
  let last = pos();
  for (let t = 0; t < seconds; t += DT) {
    now += DT * 1000;
    if (hides) {
      // Behind the nearest pillar, as he sees it.
      const b = pos();
      let best = Infinity;
      for (const x of [-9, 9]) for (const z of [-36, -46, -56]) {
        const [dx, dz] = [x - b[0], z - b[2]];
        const l = Math.hypot(dx, dz) || 1;
        const at: Vec3 = [x + (dx / l) * 2.2, 0.95, z + (dz / l) * 2.2];
        const d = Math.hypot(at[0] - me.p[0], at[2] - me.p[2]);
        if (d < best && l > 4) [best, me.p] = [d, at];
      }
    }
    boss.step(now, DT);
    const p = pos();
    const d = Math.hypot(p[0] - last[0], p[2] - last[2]);
    if (d > 2) blinks++;
    else walked += d;
    if (!inZone(p, arena)) outside++;
    if (!grid.isWalkable(p[0], p[2])) off++;
    last = p;
  }
  return { seen, hits, strikes, walked, blinks, outside, off, asked };
}
const list = (m: Map<string, number>) => [...m].map(([k, n]) => `${k} x${n}`).join(", ");
for (const [phase, share] of [[1, 1], [2, 0.6], [3, 0.3]] as const) {
  const r = run(100, share, false);
  console.log(`-- phase ${phase}: ${list(r.seen)}\n   hurt: ${list(r.hits)}\n   ${r.walked.toFixed(0)} m, ${r.blinks} blinks`);
  check("he gets about", r.walked > 60 && r.blinks > 6);
  check("he keeps to his throne room", r.outside === 0 && r.strikes.every((s) => inZone([s[0], 1, s[2]], arena)));
  check("he's never in a wall", r.off < 20, `${r.off} steps`);
  check("he throws the lance", (r.seen.get("shot lance") ?? 0) >= 3);
  check(phase === 1 ? "no knights yet" : "he calls his knights, in his own room", phase === 1 ? !r.asked : r.asked);
  check(phase === 3 ? "meteors" : "no meteors yet", (r.seen.get("strike meteor") ?? 0) > 0 === (phase === 3));
}
const [open, hidden] = [run(240, 0.9, false), run(240, 0.9, true)];
const lances = (r: ReturnType<typeof run>) => (r.hits.get("the Magister's green lance") ?? 0) / (r.seen.get("shot lance") ?? 1);
check("standing still, the lance hits; behind a pillar it doesn't", lances(open) > 0.8 && lances(hidden) < 0.2, `${lances(open).toFixed(2)} and ${lances(hidden).toFixed(2)}`);
// With your back to any wall you're still in the fight (he'd heal and wait otherwise); in the doorway you're not.
{
  const [x0, x1, z0, z1] = VAULT_ROOMS[4].area;
  const r = PLAYER_RADIUS;
  const backs: Vec3[] = [[x0 + r, 0.9, -45], [x1 - r, 0.9, -45], [6, 0.9, z0 + r], [6, 0.9, z1 - r], [x0 + r, 0.9, z0 + r], [x1 - r, 0.9, z1 - r]];
  check("with your back to a wall you're still in the fight", backs.every((p) => inZone(p, THRONE_ROOM)));
  check("in the doorway you're not", !inZone([0, 0.9, z1 + 0.5], THRONE_ROOM));
}
void MAGISTER;
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
