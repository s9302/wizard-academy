// The minimap switch (or, with "mapLook" as the second argument, the look of the Call
// of Duty maps) in tag, infection and the battle royale (RoundRoom.setMinimap):
// off to start with, everyone hears it, whoever joins later too, and only there.
//   GAME_PIN=... node server/scripts/minimap-check.ts http://localhost:3000   (a fresh test server)
import WebSocket from "ws";
import type { ServerMsg } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const what = process.argv[3] === "mapLook" ? "mapLook" : "minimap";
// Something other than what it starts at, and back.
const tell = (on: boolean) => (what === "mapLook" ? { t: what, look: on ? "modern" : "storybook" } : { t: what, on });
let failures = 0;
function check(label: string, ok: boolean): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const cookies = await Promise.all([1, 2].map((n) => signIn(base, process.env.GAME_PIN!, `${what.slice(0, 4)}_${n}`)));
function join(who: number, room: string) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: cookies[who] } });
  const s = { ws, heard: [] as boolean[], closed: false, send: (m: object) => ws.send(JSON.stringify(m)) };
  ws.on("open", () => s.send({ t: "hello", room }));
  ws.on("close", () => (s.closed = true));
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    if (m.t === "minimap" && what === m.t) s.heard.push(m.on);
    if (m.t === "mapLook" && what === m.t) s.heard.push(m.look === "modern");
  });
  return s;
}
for (const room of ["tag", "infection", "royale", "horde"]) {
  const a = join(0, room);
  await sleep(700);
  check(`${room}: off to start with`, !a.heard.length && !a.closed);
  a.send(tell(true));
  await sleep(300);
  if (room === "horde") check("horde: no such switch", !a.heard.length && !a.closed);
  else {
    const b = join(1, room);
    await sleep(700);
    check(`${room}: on, for whoever comes later too`, a.heard.join() === "true" && b.heard.join() === "true");
    b.send(tell(false));
    await sleep(300);
    check(`${room}: and off again, for both`, a.heard.join() === "true,false" && b.heard.join() === "true,false");
    b.ws.close();
  }
  a.ws.close();
  await sleep(300);
}
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
