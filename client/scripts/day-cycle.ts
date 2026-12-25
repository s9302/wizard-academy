// Checks the clockwork of day and night (src/dayCycle.ts): the light never
// jumps while you can see it, and nothing else ever jumps at all.
import * as THREE from "three";
import { DAY_MS, hourAt, isMoonlit, lightFrom, momentAt, moonPath, strength, sunPath } from "../src/dayCycle.ts";

let bad = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) bad++;
  console.log(ok ? "ok  " : "FAIL", what);
};
const light = (h: number) => {
  const moon = isMoonlit(h);
  const p = moon ? moonPath(h) : sunPath(h);
  return { moon, dir: lightFrom(new THREE.Vector3(), p), strong: strength(p.elevation) };
};
const STEP = 500;
let [swaps, worst, glare, sunJump] = [0, 0, 0, 0];
let was = light(hourAt(-STEP));
let sun = sunPath(hourAt(-STEP));
for (let ms = 0; ms < DAY_MS; ms += STEP) {
  const [now, s] = [light(hourAt(ms)), sunPath(hourAt(ms))];
  if (now.moon !== was.moon) {
    swaps++;
    glare = Math.max(glare, now.strong, was.strong);
  } else worst = Math.max(worst, THREE.MathUtils.radToDeg(now.dir.angleTo(was.dir)));
  sunJump = Math.max(sunJump, Math.abs(s.elevation - sun.elevation), Math.abs(((s.azimuth - sun.azimuth + 540) % 360) - 180));
  [was, sun] = [now, s];
}
check(swaps === 2, `sun and moon take turns twice a day (${swaps})`);
check(glare < 0.001, `...while neither gives light (${glare.toFixed(5)})`);
check(worst < 0.3, `the light turns at most ${worst.toFixed(2)} degrees at a time`);
check(sunJump < 0.3, `the sun itself never jumps (${sunJump.toFixed(2)} degrees)`);
const [noon, midnight] = [light(13), light(1)];
check(!noon.moon && noon.strong === 1 && noon.dir.y > 0.8, "the sun stands high at one in the afternoon");
check(midnight.moon && midnight.strong === 1 && midnight.dir.y > 0.6, "the moon stands high at one at night");
check(sunPath(1).elevation < -20 && moonPath(13).elevation < -20, "...and each is well under the ground when the other is up");
check(hourAt(-1) > 23.9 && hourAt(DAY_MS) === 0 && hourAt(DAY_MS / 2) === 12, "the clock goes round");
const [end, start] = [momentAt(23.999), momentAt(0)];
check(end.to === "night" && start.from === "night", "midnight is night on both sides");
check(momentAt(12).from === "day" && momentAt(12).to === "day", "noon is day");
process.exit(bad ? 1 : 0);
