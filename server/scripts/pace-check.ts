// Offline check of the running-speed setting: the message is accepted only for
// the four paces, and the server allows exactly the pace's extra speed.
// Run: node server/scripts/pace-check.ts
import { PACE_SPEED } from "../../shared/src/paces.ts";
import { parseClientMsg } from "../src/validate.ts";
import { MoveCheck } from "../src/MoveCheck.ts";

const fail = (m: string): never => {
  console.error("FAIL:", m);
  process.exit(1);
};

if (PACE_SPEED.normal !== 1) fail("normal is not 1");
for (const pace of ["slow", "normal", "fast", "veryfast"]) {
  const got = parseClientMsg(JSON.stringify({ t: "pace", pace }));
  if (!got || (got as { pace?: string }).pace !== pace) fail(`accepts ${pace}`);
}
if (parseClientMsg(JSON.stringify({ t: "pace", pace: "ludicrous" }))) fail("rejects an unknown pace");

// Starts with a full budget of about 10 m. A normal room refuses 14 m in a
// second; a very fast room allows it.
const run = (roomMul: number) => {
  const mc = new MoveCheck(0);
  mc.roomMul = roomMul;
  mc.reset(0);
  return mc.allow([0, 0, 0], [0, 0, 14], 1000); // 14 m flat in 1 s
};
if (run(1)) fail("normal room lets 14 m/s through");
if (!run(PACE_SPEED.veryfast)) fail("very fast room refuses 14 m/s");
console.log("ok: running speed");
