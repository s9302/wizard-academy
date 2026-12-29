// The room's day or night setting in tag, infection and the battle royale
// (RoundRoom.setSkyTime): auto to start with, everyone hears it, whoever joins
// later too, nonsense is refused, and only there.
//   GAME_PIN=... node server/scripts/sky-time-check.ts http://localhost:3000   (a fresh test server)
import WebSocket from "ws";
import type { ServerMsg } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
let failures = 0;
function check(label: string, ok: boolean): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cookies = await Promise.all([1, 2].map((n) => signIn(base, process.env.GAME_PIN!, `sky_${n}`)));
function join(who: number, room: string) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: cookies[who] } });
  const s = { ws, heard: [] as string[], closed: false, send: (m: object) => ws.send(JSON.stringify(m)) };
  ws.on("open", () => s.send({ t: "hello", room }));
  ws.on("close", () => (s.closed = true));
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    if (m.t === "skyTime") s.heard.push(m.time);
  });
  return s;
}
for (const room of ["tag", "infection", "royale", "horde"]) {
  const a = join(0, room);
  await sleep(700);
  check(`${room}: auto to start with`, !a.heard.length && !a.closed);
  a.send({ t: "skyTime", time: "night" });
  await sleep(300);
  if (room === "horde") check("horde: no such setting", !a.heard.length && !a.closed);
  else {
    const b = join(1, room);
    await sleep(700);
    check(`${room}: night, for whoever comes later too`, a.heard.join() === "night" && b.heard.join() === "night");
    b.send({ t: "skyTime", time: "day" });
    b.send({ t: "skyTime", time: "auto" });
    await sleep(300);
    check(`${room}: day, and auto again, for both`, a.heard.join() === "night,day,auto" && b.heard.join() === "night,day,auto");
    b.ws.close();
  }
  a.ws.close();
  await sleep(300);
}
const c = join(0, "tag");
await sleep(700);
c.send({ t: "skyTime", time: "noon" });
await sleep(300);
check("a time that isn't one is refused", !c.heard.length && c.closed);
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
