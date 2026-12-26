// The forest's animals by themselves, with pretend players (no server needed):
//   node server/scripts/wilds-sim.ts
// Does anybody walk into a tree or off the land? Do they bolt, bow, bite and let go?

import { FOREST, PLACES } from "../../shared/src/levels/academyForest.ts";
import { BITES, DOES, KINDS, WILDS } from "../../shared/src/levels/forestLife.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import type { Player } from "../src/rooms/Room.ts";
import { WildKeeper } from "../src/rooms/Wilds.ts";

let bad = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) bad++;
};

let now = 1e6;
const got: ServerMsg[] = [];
const sent: Vec3[] = [];
let charm = "";
const you = (x: number, z: number): Player =>
  ({ conn: { id: 1, send: (m: ServerMsg) => got.push(m), sendRaw: () => {} }, p: [x, FOREST.height(x, z) + 0.95, z], ry: 0, moveCheck: { grant() {}, grantUp() {} } }) as unknown as Player;
const start = (p: Player) => {
  got.length = sent.length = 0;
  return new WildKeeper({ players: new Map([[1, p]]), under: (_, c) => c === charm, teleport: (_, to) => sent.push(to) });
};
const go = (k: WildKeeper, seconds: number, each: () => void = () => {}) => {
  for (let i = 0; i < seconds * 10; i++) {
    now += 100;
    k.tick(now);
    each();
  }
};
const put = (p: Player, x: number, z: number) => (p.p = [x, FOREST.height(x, z) + 0.95, z]);
const stung = () => got.filter((m) => m.t === "stung");

// Ten minutes by themselves.
{
  const p = you(-100, 11);
  const k = start(p);
  let [inside, lost, fastest, moved] = [0, 0, 0, 0];
  const last = k.beasts.map((b) => [b.x, b.z]);
  go(k, 600, () => {
    for (const [i, b] of k.beasts.entries()) {
      if (FOREST.trees.some((t) => Math.hypot(t.x - b.x, t.z - b.z) < t.r + 0.1)) inside++;
      const home = PLACES[b.def.place];
      if (Math.hypot(b.x - home.x, b.z - home.z) > b.def.roam + 12 || !Number.isFinite(b.x + b.z + b.yaw)) lost++;
      const d = Math.hypot(b.x - last[i][0], b.z - last[i][1]);
      fastest = Math.max(fastest, d * 10);
      moved += d;
      last[i] = [b.x, b.z];
    }
  });
  check(inside === 0, `nobody stands in a tree (${inside})`);
  check(lost === 0, `everybody stays about home (${lost})`);
  check(fastest < 9, `nobody jumps (${fastest.toFixed(1)} m/s)`);
  check(moved / k.beasts.length > 30, `and they walk about (${(moved / k.beasts.length).toFixed(0)} m each)`);
}
// Deer: at a run, and on tiptoe.
for (const [speed, runs] of [[8, true], [1, false]] as const) {
  const p = you(PLACES.deer.x + 24, PLACES.deer.z);
  const k = start(p);
  go(k, 1);
  const deer = k.beasts.filter((b) => b.def.kind === "deer");
  for (const b of deer) [b.x, b.z, b.goal] = [PLACES.deer.x, PLACES.deer.z, null];
  let [ran, nearest] = [false, 99];
  go(k, 24 / speed, () => {
    if (!ran) nearest = Math.min(nearest, ...deer.map((b) => Math.hypot(b.x - p.p[0], b.z - p.p[2])));
    ran ||= deer.some((b) => b.scared > now);
    put(p, Math.max(PLACES.deer.x + 3.4, p.p[0] - speed * 0.1), PLACES.deer.z);
  });
  check(runs ? ran && nearest > 6 : nearest < 5, `deer, at ${speed} m/s: ${ran ? `off at ${nearest.toFixed(1)} m` : `stayed, ${nearest.toFixed(1)} m`}`);
}
// The hippogriff: without a bow, and with one.
for (const bow of [false, true]) {
  const p = you(PLACES.paddock.x + 9, PLACES.paddock.z);
  const k = start(p);
  const b = k.beasts.find((x) => x.def.kind === "hippogriff")!;
  go(k, 1);
  if (bow) k.bow(p, now);
  check(!bow || b.does === DOES.bow, "he bows back");
  go(k, 3);
  put(p, b.x + 2, b.z);
  go(k, 2);
  const rose = stung().some((m) => m.t === "stung" && m.n === 0);
  check(rose !== bow, bow ? "and lets you come close" : "without a bow he throws you off");
}
// Spiders: until they have you; not with a light, nor with a ward.
for (const c of ["", "glimmer", "hearthward"]) {
  charm = c;
  const S = PLACES.spiders;
  const p = you(S.x + 3, S.z + 7);
  const k = start(p);
  let closest = 99;
  go(k, 25, () => {
    for (const b of k.beasts) if (b.def.kind === "spider" && b.def.roam && now > 1e6 + 4000) closest = Math.min(closest, Math.hypot(b.x - p.p[0], b.z - p.p[2]));
  });
  const bites = stung().length;
  if (!c) check(sent.length > 0 && bites >= BITES, `spiders: ${bites} bites, and out you go (${sent.length}x, to ${sent[0]?.map((v) => v.toFixed(1))})`);
  else check(bites === 0 && !sent.length, `${c}: ${bites} bites`);
  charm = "";
  if (c) continue;
  // A charm sends one running.
  const b = k.beasts.find((x) => x.def.kind === "spider" && x.def.roam)!;
  put(p, b.x + 2, b.z);
  k.charmed(b.def.id, "dwindle", p, now);
  go(k, 3);
  check(Math.hypot(b.x - p.p[0], b.z - p.p[2]) > 5, "a charmed spider runs");
}
// Nobody there: they don't cost anything.
{
  const p = you(40, 0);
  const k = start(p);
  const was = k.beasts.map((b) => b.x).join();
  go(k, 5);
  check(k.beasts.map((b) => b.x).join() === was, "nobody near: nobody moves");
}
{
  const p = you(PLACES.deer.x, PLACES.deer.z);
  const k = start(p);
  const t = performance.now();
  go(k, 60);
  check((performance.now() - t) / 600 < 1.5, `one step takes ${((performance.now() - t) / 600).toFixed(2)} ms`);
}
check(WILDS.every((w) => KINDS[w.kind]), "every one of them is of some kind");
process.exit(bad ? 1 : 0);
