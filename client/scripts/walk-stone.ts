// Goes through what's under the trapdoor with the game's real physics (Rapier,
// no rendering): past the dog, through the plant, the keys, the chessmen and
// the fires to the mirror, the right way and the wrong ones, with the server's
// own check of every move listening in.
//
//   node client/scripts/walk-stone.ts

import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { academy } from "../../shared/src/levels/academy.ts";
import { L1, PARTING } from "../../shared/src/levels/academyPlan.ts";
import { type Brew, BREWS, keyAt, MEN, ORDERS, squareAt } from "../../shared/src/levels/ordeal.ts";
import { inZone, onPad, TELEPORT_RADIUS } from "../../shared/src/levels/types.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { TABLETS } from "../../shared/src/story.ts";
import { MoveCheck } from "../../server/src/MoveCheck.ts";
import type { Input } from "../src/Input.ts";
import { Doors } from "../src/levels/Doors.ts";
import { Stone, type StoneEvents } from "../src/levels/Stone.ts";
import { PlayerController } from "../src/PlayerController.ts";

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -20, z: 0 });
for (const box of academy.boxes) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(box.rot ?? [0, 0, 0])));
  world.createCollider(RAPIER.ColliderDesc.cuboid(box.size[0] / 2, box.size[1] / 2, box.size[2] / 2).setTranslation(...box.pos).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
}
const def = academy.ordeal!;
const doors = new Doors(world, academy.doors!);
const FEET = 0.9;
const DT = 1 / 60;
const F = def.keys.door[1];
let failures = 0;
const check = (what: string, ok: boolean, detail = "") => {
  if (!ok) failures++;
  if (!ok || process.env.ALL) console.log(`${ok ? "ok  " : "FAIL"} ${what}${!ok && detail ? `: ${detail}` : ""}`);
};

const log: string[] = [];
const names: (keyof StoneEvents)[] = ["woke", "bitten", "held", "released", "wrongKey", "caught", "locked", "unlocked", "moved", "taken", "lost", "mate", "drank", "burned", "found"];
const on = Object.fromEntries(names.map((n) => [n, (x?: unknown) => log.push(typeof x === "string" || typeof x === "boolean" ? `${n} ${x}` : n)])) as unknown as StoneEvents;
const stone = new Stone(world, def, on);
world.step();
const player = new PlayerController(world, academy.killY);
const input = { yaw: 0, pitch: 0, forward: 0, strafe: 0, running: false, ascend: false, descend: false, crouch: false, consumeJump: () => false, consumeManeuver: () => false };
const server = { p: [0, 0, 0] as Vec3, move: new MoveCheck(0) };
let [clock, turn, refused, light] = [0, 0, 0, false];
function tick(): void {
  stone.step(DT, player, doors.isCalled(def.fluffy.door, clock), light);
  player.step(DT, input as unknown as Input);
  clock += DT * 1000;
  doors.update(DT, clock, player.position.toArray());
  if (turn++ % 3) return;
  const p = player.position.toArray() as Vec3;
  server.move.broom = player.broom;
  if (!server.move.allow(server.p, p, clock)) refused++;
  server.p = p;
  // (The server's hidden pads.)
  for (const t of academy.teleporters!) if (onPad(p, t.pos, TELEPORT_RADIUS)) {
    log.push(`warp to ${t.to.map((v) => v.toFixed(0))}`);
    place(t.to);
    return;
  }
}
function place(middle: Vec3): void {
  player.teleport(...middle);
  server.p = [...middle];
  server.move.reset(clock);
}
const run = (seconds: number) => {
  for (let t = 0; t < seconds; t += DT) tick();
};
function start(x: number, y: number, z: number): void {
  input.forward = 0;
  place([x, y + FEET + 0.03, z]);
  run(0.3);
  log.length = 0;
}
const feet = () => player.position.y - FEET;
const where = () => `at (${player.position.x.toFixed(2)}, ${feet().toFixed(2)}, ${player.position.z.toFixed(2)}); ${log.join(", ")}`;
// Walks there; false: it couldn't.
function walk(x: number, z: number, seconds = 8): boolean {
  for (let t = 0; t < seconds; t += DT) {
    const p = player.position;
    if (Math.hypot(x - p.x, z - p.z) < 0.3) {
      input.forward = 0;
      run(0.15);
      return true;
    }
    input.yaw = Math.atan2(p.x - x, p.z - z);
    input.forward = 1;
    tick();
  }
  input.forward = 0;
  return false;
}
const route = (...spots: [number, number][]) => spots.every(([x, z]) => walk(x, z));
const press = (label: string): boolean => {
  const p = stone.prompt(player.position.toArray());
  if (!p?.label.includes(label)) return false;
  p.act();
  return true;
};

// ---- The puzzles themselves ----
{
  // The parchment says enough, and no more than enough.
  const kinds: Brew[] = ["on", "back", "wine", "poison"];
  const good: Brew[][] = [];
  for (let n = 0; n < 4 ** 7; n++) {
    const b = Array.from({ length: 7 }, (_, i) => kinds[Math.floor(n / 4 ** i) % 4]);
    const count = (k: Brew) => b.filter((x) => x === k).length;
    if (count("on") !== 1 || count("back") !== 1 || count("wine") !== 2 || count("poison") !== 3) continue;
    const go = b.indexOf("on");
    const wine = b.indexOf("wine");
    if (b[0] === b[6] && b[wine + 1] === "wine" && b[go - 1] === "poison" && b[go + 1] === "poison" && b[3] === "back" && wine > 3) good.push(b);
  }
  check("the flasks' riddle has one answer, and it's the right one", good.length === 1 && good[0].join() === BREWS.join(), JSON.stringify(good));
  check("...and it's written down", TABLETS.flasks.lines.length === 3);
}
{
  // Chess: only one of the three orders is mate.
  type P = { kind: string; white: boolean; f: number; r: number };
  const at = (s: string) => ["abcdefgh".indexOf(s[0]), Number(s[1])];
  const setup = (): P[] => MEN.map((m) => ({ kind: m.kind, white: m.white, f: at(m.at)[0], r: at(m.at)[1] }));
  const hits = (men: P[], p: P, f: number, r: number): boolean => {
    const [df, dr] = [f - p.f, r - p.r];
    if (!df && !dr) return false;
    const clear = () => {
      const n = Math.max(Math.abs(df), Math.abs(dr));
      for (let i = 1; i < n; i++) if (men.some((o) => o.f === p.f + (df / n) * i && o.r === p.r + (dr / n) * i)) return false;
      return true;
    };
    const [a, b] = [Math.abs(df), Math.abs(dr)];
    if (p.kind === "Knight") return a * b === 2;
    if (p.kind === "King") return Math.max(a, b) === 1;
    if (p.kind === "Pawn") return a === 1 && dr === (p.white ? 1 : -1);
    const line = p.kind !== "Bishop" && (!df || !dr);
    const slant = p.kind !== "Rook" && a === b;
    return (line || slant) && clear();
  };
  const checked = (men: P[], white: boolean) => {
    const k = men.find((m) => m.kind === "King" && m.white === white)!;
    return men.some((m) => m.white !== white && hits(men, m, k.f, k.r));
  };
  const move = (men: P[], p: P, f: number, r: number): P[] => men.filter((o) => o === p || o.f !== f || o.r !== r).map((o) => (o === p ? { ...o, f, r } : o));
  const escapes = (men: P[]) => men.filter((m) => m.white).some((m) => {
    for (let f = 0; f < 8; f++) for (let r = 1; r < 9; r++) {
      const there = men.find((o) => o.f === f && o.r === r);
      if (there?.white || (there?.kind === "King")) continue;
      const step = m.kind === "Pawn" && !there && f === m.f && (r === m.r + 1 || (m.r === 2 && r === 4 && !men.some((o) => o.f === f && o.r === 3)));
      if (!step && !(hits(men, m, f, r) && (m.kind !== "Pawn" || there))) continue;
      if (!checked(move(men, m, f, r), true)) return true;
    }
    return false;
  });
  check("nobody's in check when you come in", !checked(setup(), true) && !checked(setup(), false));
  for (const [id, o] of Object.entries(ORDERS)) {
    const men = setup();
    const p = men[MEN.findIndex((m) => m.id === id)];
    const [f, r] = at(o.moves[0][1]);
    check(`${id}: a move it can make`, hits(men, p, f, r) && !men.some((m) => !m.white && m.f === f && m.r === r));
    const after = move(men, p, f, r);
    check(`${id}: ${o.wins ? "mate" : "not mate"}`, (checked(after, true) && !escapes(after)) === !!o.wins);
    if (o.moves[1]) {
      const w = after.find((m) => m.white && MEN.some((k) => k.id === o.moves[1][0] && k.kind === m.kind && at(k.at)[0] === m.f && at(k.at)[1] === m.r))!;
      check(`${id}: white's answer is a move`, hits(after, w, ...(at(o.moves[1][1]) as [number, number])) && !checked(move(after, w, ...(at(o.moves[1][1]) as [number, number])), true));
    }
  }
}

// ---- The dog ----
const [tx, tz] = def.fluffy.trap;
start(65, L1, 24.6);
run(1);
check("the dog wakes when you come in", stone.asleep < 0.5, where());
run(0.5);
walk(tx, tz, 2.2);
check("he throws you back from the trapdoor", log.includes("bitten") && player.position.y > L1, where());
check("...and you don't fall in", !log.some((l) => l.startsWith("warp")), where());
const harp = academy.doors!.find((d) => d.id === def.fluffy.door)!;
start(harp.front[0], L1, harp.front[2]);
check("the harp's within reach, and out of his", doors.near(player.position.toArray())?.door.id === def.fluffy.door && !log.includes("bitten"), where());
doors.set(def.fluffy.door, clock + harp.seconds * 1000);
run(3);
log.length = 0;
check("asleep, he lets you by", walk(66.4, 29.6) && !log.includes("bitten"), where());
walk(tx, tz, 3);
run(2);
check("through the trapdoor, to where the ways part", log.some((l) => l.startsWith("warp")) && Math.abs(feet() - PARTING.floor) < 0.1, where());
check("(the hard way's portal is in the same room)", academy.portals!.some((p) => p.room === "vault" && p.pos[1] === PARTING.floor && p.pos[0] > PARTING.x0 && p.pos[0] < PARTING.x1 && p.pos[2] > PARTING.z0 && p.pos[2] < PARTING.z1));
check("the easy way: over the ledge, onto the plant", route([54.5, 28.4], [59, 28.4]) && Math.abs(feet() - def.snare.y) < 0.3, where());

// ---- The plant ----
log.length = 0;
route([60, 28], [64, 28], [60, 32]);
check("it holds you if you struggle", log.includes("held") && !log.includes("released") && feet() > def.snare.y - 0.3, where());
run(def.snare.calm + 2.5);
check("it lets you go if you're still", log.includes("released") && Math.abs(feet() - F) < 0.2, where());
run(4);
start(62, def.snare.y, 30);
light = true;
run(1.5);
light = false;
check("it can't stand light", log.includes("released") && feet() < def.snare.y - 1, where());
run(4);

// ---- The keys ----
start(62, F, 27);
check("on into the hall of keys", route([62, 24], [62, 20], [59, 12.4]), where());
const [dx, , dz] = def.keys.door;
walk(dx + 1.2, dz);
check("its door is locked", press("Try the door") && log.includes("locked") && !walk(dx - 1.5, dz, 1.5), where());
{
  // The old key: it comes down to where you can reach it, often enough.
  let low = 0;
  let longest = 0;
  let wait = 0;
  for (let t = 0; t < 600; t += 0.1) {
    const y = keyAt(0, t)[1] - F;
    const inside = keyAt(0, t)[0] > def.keys.area[0] && keyAt(0, t)[0] < def.keys.area[1] && keyAt(0, t)[2] > def.keys.area[2] && keyAt(0, t)[2] < def.keys.area[3];
    if (!inside) failures++;
    if (y < 2.6) (low++, (wait = 0));
    else longest = Math.max(longest, (wait += 0.1));
  }
  check("the old key comes within reach", low > 1000 && longest < 16, `${(low / 60).toFixed(0)}% of the time, at most ${longest.toFixed(0)} s away`);
  let got = false;
  for (let i = 0; i < 90 && !got; i++) {
    const k = keyAt(0, stone.time + 0.7);
    walk(Math.max(58.3, Math.min(65.7, k[0])), Math.max(8, Math.min(23.8, k[2])), 0.7);
    for (let j = 0; j < 12 && !got; j++) {
      const p = stone.prompt(player.position.toArray());
      if (p?.label === "Catch the key") {
        p.act();
        got = stone.hasKey;
      }
      tick();
    }
  }
  check("you can catch it, running after it", got, where());
}
check("the key fits", walk(dx + 1.2, dz) && press("Try the old key") && log.includes("unlocked"), where());
run(1.8);

// ---- The chessmen ----
const [gx, , gz] = def.chess.door;
check("in to the chessmen", route([dx - 1.8, dz], [55.7, 15], [55.7, 19.4]), where());
check("round the edge of the board to the far door, which is shut", route([49, 19.4], [41.6, 19.2], [41.6, 6], [gx, 4.6]) && !walk(gx, gz - 1.6, 1.5), where());
const order = (id: string): boolean => {
  log.length = 0;
  const at = squareAt(MEN.find((m) => m.id === id)!.at);
  const p = player.position;
  place([at[0], F + FEET + 0.03, at[2] + (id === "br" ? -1.2 : 1.2)]);
  run(0.2);
  void p;
  const ok = press(ORDERS[id].say);
  run(9);
  return ok;
};
check("the bishop's a mistake", order("bb") && log.includes("lost") && log.includes("taken") && !stone.mated, where());
check("so's the rook", order("br") && log.includes("lost") && !stone.mated, where());
check("...and everybody's back in place", MEN.every((m) => stone.pieces.get(m.id)!.gone === 0 && Math.hypot(...squareAt(m.at).map((v, i) => v - stone.pieces.get(m.id)!.at[i])) < 0.01));
check("the knight mates", order("bn") && log.includes("mate") && stone.mated, where());

// ---- The fires ----
place([gx, F + FEET + 0.03, 5.2]);
const at = (i: number): [number, number] => [def.flasks.at[i][0], def.flasks.front];
check("on to the flasks", route([gx, 2], [gx, 0]), where());
log.length = 0;
walk(gx, 4.5, 1.5);
check("purple fire behind you", log.includes("burned") && player.position.z < gz, where());
const [ax, , az] = def.flasks.ahead.pos;
log.length = 0;
walk(ax - 2, az);
walk(ax + 2, az, 1.5);
check("black fire ahead", log.includes("burned") && player.position.x < ax, where());
for (const [i, what] of BREWS.entries()) {
  log.length = 0;
  check(`flask ${i + 1} is ${what}`, walk(...at(i)) && press("Drink from the") && log.includes(`drank ${what}`), where());
  if (what === "poison") run(6.2);
  if (what === "back") check("...and it takes you back", route([gx, 0], [gx, 5]) && route([gx, 1], [gx, -1]), where());
}
run(def.flasks.lasts);
check("(it wears off)", stone.cool.ahead === 0);
walk(...at(1));
press("Drink from the second");
check("through the black fire", walk(ax - 2, az) && walk(ax + 2.4, az), where());

// ---- The mirror ----
const [mx, , mz] = def.mirror.stand;
log.length = 0;
check("to the mirror", route([58.4, -5], [mx, mz]), where());
run(def.mirror.seconds + 0.5);
check("the Stone", log.includes("found true"), where());
check("it counts as a secret", academy.secrets!.some((s) => s.id === "stone" && s.zones.some((z) => inZone(player.position.toArray(), z))));
log.length = 0;
route([62, -5.6], [66.4, -6.4]);
walk(66.4, -11, 3);
check("and out, to the infirmary", log.some((l) => l.startsWith("warp to 42")), where());
run(0.5);
check("...on its floor", Math.abs(feet()) < 0.2, where());
// The way up from where the ways part, and from the plant's floor.
start(51, PARTING.floor, 32);
walk(47.4, 33.6, 3);
check("the way back up from the parting", log.some((l) => l.startsWith("warp to 5") || l.startsWith("warp to 6")), where());
run(0.5);
check("...to the corridor", Math.abs(feet() - L1) < 0.2, where());
start(61, F, 31);
walk(58.4, 33.4, 3);
check("the way back up from the first room", log.some((l) => l.startsWith("warp to 65")), where());
run(0.5);
check("...to the corridor", Math.abs(feet() - L1) < 0.2, where());
check("the server never minded a move", refused === 0, `${refused} refused`);

console.log(failures ? `${failures} failed` : "all passed");
process.exit(failures ? 1 : 0);
