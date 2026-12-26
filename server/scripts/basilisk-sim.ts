// The Basilisk's fight without a server or players: does it get about, attack
// in every phase, use its pipes, and spare whoever looks away or hides?
//
//   node server/scripts/basilisk-sim.ts

import { BASILISK, BOSS_BODY_ID, BOSSES } from "../../shared/src/bosses.ts";
import { chamber } from "../../shared/src/levels/chamber.ts";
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
const grid = new NavGrid(chamber);
const fight = chamber.bossFight!;
const arena = { min: [-1000, -50, -1000] as Vec3, max: [1000, 200, 1000] as Vec3 };

// how: which way they look, from the boss's direction (radians); hide: behind a pillar.
function run(seconds: number, hpShare: number, look: number, at: Vec3[]) {
  const hits = new Map<string, number>();
  const seen = new Map<string, number>();
  const messages: ServerMsg[] = [];
  const fighters = at.map((p, i) => ({ id: i + 1, p }));
  let boss!: Boss;
  const pos = () => (boss.stateMsg() as Extract<ServerMsg, { t: "boss" }>).p;
  boss = new Boss("basilisk", arena, fight.home, {
    fighters: () => fighters,
    hurt: (_id, by) => hits.set(by, (hits.get(by) ?? 0) + 1),
    defeated: () => {},
    broadcast: (m) => {
      messages.push(m);
      const what = m.t === "boss" ? (m.windup ? `boss ${m.act}` : "") : m.t === "bossStrike" ? `strike ${m.kind}` : m.t === "bossShot" ? `shot ${m.shot.kind}` : m.t;
      if (what) seen.set(what, (seen.get(what) ?? 0) + 1);
    },
    boxes: () => chamber.boxes,
    grid: () => grid,
    facing: (id) => {
      const [p, b] = [fighters[id - 1].p, pos()];
      return Math.atan2(-(b[0] - p[0]), -(b[2] - p[2])) + look;
    },
    pipes: fight.pipes,
  } as ConstructorParameters<typeof Boss>[3]);
  boss.step(now, DT);
  const max = boss.health.max;
  boss.hit(max * (1 - hpShare));
  let [walked, inside, fastest, deepest, stuck, still] = [0, 0, 0, 0, 0, 0];
  let last = pos();
  for (let t = 0; t < seconds; t += DT) {
    now += DT * 1000;
    boss.step(now, DT);
    const p = pos();
    const d = Math.hypot(p[0] - last[0], p[2] - last[2]);
    if (d < 5) [walked, fastest] = [walked + d, Math.max(fastest, d / DT)];
    if (Math.abs(p[0]) > 22 || p[2] < -40) inside += DT;
    else if (!grid.isWalkable(p[0], p[2])) stuck += DT;
    still = d < 0.01 ? still + DT : 0;
    deepest = Math.max(deepest, still);
    last = p;
  }
  const coils = boss.coils();
  return { hits, seen, walked, inside, fastest, stuck, stillFor: deepest, coils, p: last };
}
const list = (m: Map<string, number>) => [...m].map(([k, n]) => `${k} x${n}`).join(", ");

const open: Vec3[] = [[0, 0.9, 24], [4, 0.9, 20]];
for (const [phase, share] of [[1, 1], [2, 0.6], [3, 0.3]] as const) {
  const r = run(90, share, 0, open);
  console.log(`-- phase ${phase}: ${list(r.seen)}\n   hurt: ${list(r.hits)}\n   ${r.walked.toFixed(0)} m, ${r.inside.toFixed(1)} s in the pipes, ${r.fastest.toFixed(1)} m/s at most, still for ${r.stillFor.toFixed(1)} s, off the map ${r.stuck.toFixed(1)} s`);
  check("it gets about", r.walked > 100);
  check("it never stands about", r.stillFor < 4.6);
  check("it's never in a wall it shouldn't be in", r.stuck < 1.5);
  check(phase === 1 ? "no pipes yet" : "it uses the pipes", phase === 1 ? r.inside < 3 : r.inside > 5);
  check(phase === 3 ? "it's blind" : "it stares", (r.seen.get("boss gaze") ?? 0) > 0 === (phase < 3));
  if (phase < 3) check("...which hurts, if you look", (r.hits.get("the Basilisk's gaze") ?? 0) > 0);
  const gaps = r.coils.map((c, i) => Math.hypot(c.p[0] - (i ? r.coils[i - 1].p : r.p)[0], c.p[2] - (i ? r.coils[i - 1].p : r.p)[2]));
  check(`${BASILISK.segments} parts of its body to hit, one after another`, r.coils.length === BASILISK.segments && gaps.every((g) => g > 0.2 && g < BASILISK.every + 0.1) && r.coils.every((c, i) => c.id === BOSS_BODY_ID + 1 + i), gaps.map((g) => g.toFixed(1)).join(" "));
}
const away = run(60, 0.9, Math.PI, open);
check("looking away, its gaze does nothing", !away.hits.has("the Basilisk's gaze") && away.seen.has("boss gaze"));
void BOSSES;
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
