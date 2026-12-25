// Checks the Thumping Willow's branches without drawing them: they stay as long
// as they are, never go through the lawn or fold up, move without jumps, land
// where the server says, and hit whoever is there (and nobody else).
//   node client/scripts/willow-poses.ts

import * as THREE from "three";
import { academy } from "../../shared/src/levels/academy.ts";
import { BLOW, FARTHEST, FIST, inReach, NEAREST, turnTo, WARNING, WHIP } from "../../shared/src/levels/willow.ts";
import type { Vec3 } from "../../shared/src/protocol.ts";
import { BONES, branches, curve, Willow } from "../src/levels/Willow.ts";

let bad = 0;
const check = (name: string, ok: boolean, note = "") => {
  if (!ok) bad++;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? ` (${note})` : ""}`);
};

const tree = academy.willow!;
const [cx, cy, cz] = tree.pos;

// A stand-in for the model: a row of corners along +z, half of them leaves.
const strip = (): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  const n = 48;
  const pos = new Float32Array(n * 3);
  const surf = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    pos.set([0, i % 2 ? -1 : 0, (WHIP.long * Math.floor(i / 2)) / (n / 2 - 1)], i * 3);
    surf[i * 4] = i % 2 ? 13 : 12;
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSurf", new THREE.BufferAttribute(surf, 4));
  g.setIndex(Array.from({ length: n - 2 }, (_, i) => [i, i + 1, i + 2]).flat());
  return g;
};

// ---- The curve by itself ----
{
  const [x, y] = [new Float32Array(BONES), new Float32Array(BONES)];
  let [off, uneven, nan] = [0, 0, 0];
  for (let lean = -1.35; lean <= 1.3; lean += 0.05) {
    for (let far = 4.6; far <= WHIP.long * 1.12; far += 0.1) {
      const long = curve({ lean, far }, x, y);
      if (![...x, ...y, long].every(Number.isFinite)) nan++;
      off = Math.max(off, Math.abs(long - Math.max(WHIP.long, far * 1.004)));
      const gaps = [...x.keys()].slice(1).map((i) => Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]));
      uneven = Math.max(uneven, Math.max(...gaps) / Math.min(...gaps));
    }
  }
  check("a branch keeps its length however it's held", off < 0.05 && !nan, `off by ${off.toFixed(3)} m at most`);
  check("its bones stay evenly spaced", uneven < 1.35, `${uneven.toFixed(2)} x`);
}

// ---- Blows ----
const random = (a: number, b: number) => a + Math.random() * (b - a);
const spots = (w: Willow, limb: number, part: 0 | 1): THREE.Vector3[] => {
  const all: THREE.Vector3[] = [];
  for (let i = 0; i < BONES; i++) all.push(new THREE.Vector3().setFromMatrixPosition(w.mesh!.skeleton.bones[(limb * 2 + part) * BONES + i].matrixWorld).add(w.mesh!.position));
  return all;
};
{
  let [miss, low, jump, stillness, hits, wrong, high] = [0, 9, 0, 0, 0, 0, 0];
  let t = 1_000_000;
  for (let round = 0; round < 300; round++) {
    const w = new Willow(tree, (n) => branches(strip(), new THREE.MeshBasicMaterial(), n, 13));
    let struck = 0;
    w.onHit = () => struck++;
    const air = round % 4 === 3;
    const a = random(0, Math.PI * 2);
    const r = random(NEAREST, FARTHEST);
    const to = inReach(tree, [cx + Math.sin(a) * r, air ? random(2.5, 12) : cy, cz + Math.cos(a) * r]);
    const limb = [...tree.limbs.keys()].sort((p, q) => turnTo(tree, p, to) - turnTo(tree, q, to))[round % 2];
    if (turnTo(tree, limb, to) > 1.5) continue;
    // Someone right there, a step beside it, or well away.
    const where = round % 3;
    const side = where === 0 ? 0 : where === 1 ? FIST * 0.8 : FIST + 2.4;
    const me: Vec3 = [to[0] + Math.cos(a) * side, (air ? to[1] : cy + 0.9), to[2] - Math.sin(a) * side];
    w.update(t, 0.016, null, false);
    const at = t + WARNING;
    w.strike({ t: "whip", limb, to, at }, t);
    let before = spots(w, limb, 0);
    const dt = round % 5 === 0 ? 40 : 1000 / 60; // (some computers are slow)
    let landed = Infinity;
    for (let now = t + dt; now < at + (BLOW.rest + BLOW.back) * 1000 + 300; now += dt) {
      w.update(now, dt / 1000, me, false);
      const here = spots(w, limb, 0);
      const leaves = spots(w, limb, 1);
      for (const p of [...here, ...leaves]) {
        if (!Number.isFinite(p.x + p.y + p.z)) wrong++;
        low = Math.min(low, p.y - cy);
      }
      stillness = Math.max(stillness, Math.abs(Math.hypot(here[0].x - cx, here[0].z - cz) - WHIP.out) + Math.abs(here[0].y - cy - WHIP.up));
      const fast = here[BONES - 1].distanceTo(before[BONES - 1]) / (dt / 1000);
      if (now < at - BLOW.slam * 1000 || now > at + 100) jump = Math.max(jump, fast);
      if (Math.abs(now - at) <= dt && now >= at) landed = here[BONES - 1].distanceTo(new THREE.Vector3(to[0], Math.max(to[1], cy + 0.62), to[2]));
      before = here;
    }
    miss = Math.max(miss, landed);
    if (where === 0 && Math.hypot(me[0] - cx, me[2] - cz) > 2.7) {
      hits++;
      if (struck !== 1) wrong++, console.log("   not hit:", { limb, to, me, struck, air });
    }
    if (where === 2 && !air && struck) high++, console.log("   hit from afar:", { limb, to, me, struck });
    if (air && to[1] - cy > 13.9) wrong++;
    t += 10_000;
  }
  check("every fist lands where the server said", miss < 0.45, `${miss.toFixed(2)} m off at most`);
  check("branches stay on their trunk", stillness < 0.01);
  check("and above the lawn", low > 0.3, `lowest ${low.toFixed(2)} m`);
  check("without jumping about", jump < 32, `fastest ${jump.toFixed(1)} m/s outside a blow`);
  check(`it hits whoever stands there, once (${hits} times)`, wrong === 0 && hits > 60);
  check("and nobody who's well out of the way", high === 0);
}

// ---- What it leaves alone ----
{
  const at = 2_000_000;
  const to: Vec3 = [cx, cy, cz + 5];
  const run = (me: Vec3, calmFrom = Infinity, late = 0): { struck: number; thumps: number } => {
    const w = new Willow(tree);
    let [struck, thumps] = [0, 0];
    w.onHit = () => struck++;
    w.onThump = () => thumps++;
    const start = at - WARNING;
    w.strike({ t: "whip", limb: 0, to, at }, start + late);
    for (let now = start + late; now < at + 3000; now += 16) w.update(now, 0.016, me, now >= calmFrom);
    return { struck, thumps };
  };
  check("standing under it: hit", run([cx, 0.9, cz + 5]).struck === 1);
  check("a message that comes late still lands on time", run([cx, 0.9, cz + 5], Infinity, 700).struck === 1);
  check("in the hollow: safe", run([cx, 0.9, cz + 0.5]).struck === 0);
  check("in the tunnel below: safe", run([cx, -3, cz + 5]).struck === 0);
  check("jumped at the right moment: safe from the shock beside it", run([cx + 1.4, 2.05, cz + 5.4]).struck === 0);
  const calmed = run([cx, 0.9, cz + 3.8], at - 200);
  check("the knot stops a blow halfway", calmed.struck === 0 && calmed.thumps === 0);
}
process.exit(bad ? 1 : 0);
