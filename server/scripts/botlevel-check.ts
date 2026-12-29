// Offline check of the bot level setting: the message is accepted only for the
// three levels, and medium is exactly how the bots always were.
// Run: node server/scripts/botlevel-check.ts
import { BOT_TUNING } from "../../shared/src/botTuning.ts";
import { parseClientMsg } from "../src/validate.ts";

const fail = (m: string): never => {
  console.error("FAIL:", m);
  process.exit(1);
};

const m = BOT_TUNING.medium;
if (m.aim !== 1 || m.reaction !== 1 || m.sight !== 34 || m.speed !== 1) fail("medium is not the old bots");
if (!(BOT_TUNING.easy.aim > 1 && BOT_TUNING.hard.aim < 1)) fail("aim order");
if (!(BOT_TUNING.easy.reaction > 1 && BOT_TUNING.hard.reaction < 1)) fail("reaction order");
if (!(BOT_TUNING.easy.sight < 34 && BOT_TUNING.hard.sight > 34)) fail("sight order");
if (!(BOT_TUNING.easy.speed < 1 && BOT_TUNING.hard.speed > 1)) fail("speed order");

for (const level of ["easy", "medium", "hard"]) {
  const got = parseClientMsg(JSON.stringify({ t: "botLevel", level }));
  if (!got || (got as { level?: string }).level !== level) fail(`accepts ${level}`);
}
for (const level of ["impossible", "", 3, undefined]) {
  if (parseClientMsg(JSON.stringify({ t: "botLevel", level }))) fail(`rejects ${String(level)}`);
}
console.log("ok: bot levels");
