// Checks the battle royale's switch between the original arenas and the Call of
// Duty maps (RoyaleRoom.setMaps): what the vote offers, that the map voted for
// is the one you get, that it stays for the next round, and back again.
//
//   ROUND_TIME_SCALE=0.25 GAME_PIN=... SESSION_SECRET=... node server/src/index.ts
//   GAME_PIN=... node server/scripts/mapset-check.ts http://localhost:3000
//
// Creates test accounts; run it against a fresh test server.

import WebSocket from "ws";
import { ARENAS } from "../../shared/src/levels/arenas.ts";
import { COD_ARENAS } from "../../shared/src/levels/codMaps.ts";
import type { ArenaVoteMsg, ServerMsg } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  for (let t = 0; t < ms && !cond(); t += 50) await sleep(50);
  return cond();
}
const cookies = await Promise.all([1, 2, 3].map((n) => signIn(base, process.env.GAME_PIN!, `test_mapset${n}`)));
type Seen = { ws: WebSocket; vote: ArenaVoteMsg | null; level: string; state: string; p: number[]; said: string[]; closed: boolean; send(m: object): void };
function join(who: number): Seen {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: cookies[who] } });
  const s: Seen = { ws, vote: null, level: "", state: "", p: [], said: [], closed: false, send: (m) => ws.send(JSON.stringify(m)) };
  ws.on("open", () => s.send({ t: "hello", room: "royale" }));
  ws.on("close", () => (s.closed = true));
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    if (m.t === "arenaVote") s.vote = m;
    else if (m.t === "arena") s.level = m.levelId;
    else if (m.t === "round") s.state = m.state;
    else if (m.t === "teleport") s.p = m.p;
    else if (m.t === "announce") s.said.push(m.text);
  });
  return s;
}
const cod = COD_ARENAS.map((a) => a.id);
const old = new Set(ARENAS.map((a) => a.id));
const all = (v: ArenaVoteMsg | null, of: (id: string) => boolean): boolean => !!v?.options.length && v.options.every(of);

const a = join(0);
await waitFor(() => !!a.vote?.options.length, 5000);
check("it starts with the original arenas, all of them", a.vote?.options.length === old.size && a.vote?.set === "original" && all(a.vote, (id) => old.has(id)), a.vote?.options.join(", "));
a.send({ t: "mapSet", set: "cod" });
await waitFor(() => a.vote?.set === "cod", 2000);
check("switched, the vote offers all the Call of Duty maps", a.vote?.options.join() === cod.join(), a.vote?.options.join(", "));
check("and everyone's told", a.said.some((t) => /switched to the Call of Duty maps/.test(t)));
a.send({ t: "mapSet", set: "original" });
await waitFor(() => a.vote?.set === "original", 2000);
check("and back", a.vote?.options.length === old.size && all(a.vote, (id) => old.has(id)), a.vote?.options.join(", "));
a.send({ t: "mapSet", set: "cod" });
await waitFor(() => a.vote?.set === "cod", 2000);
a.send({ t: "vote", arena: "kalach" });
await waitFor(() => a.vote?.votes.kalach === 1, 2000);
const b = join(1); // (two people, so a round starts)
check("the map voted for is the one you get", await waitFor(() => a.level === "kalach" && b.level === "kalach", 9000), a.level);
await waitFor(() => a.state === "playing", 15000);
await sleep(200);
const spots = COD_ARENAS.find((m) => m.id === "kalach")!.spawnPoints!.map((s) => s.join());
check("and you start on one of its spots", spots.includes(a.p.join()) && spots.includes(b.p.join()), a.p.join());
const c = join(2);
check("someone who joins during the round gets that map too", await waitFor(() => c.level === "kalach", 3000), c.level);
c.ws.close();
b.ws.close(); // ends the round
await waitFor(() => !!a.vote?.options.length && a.state !== "playing", 30000);
check("the next vote still offers the Call of Duty maps", a.vote?.set === "cod" && a.vote.options.length === cod.length, a.vote?.options.join(", "));
a.send({ t: "mapSet", set: "nonsense" });
await sleep(500);
check("a set that isn't there changes nothing", a.closed || a.vote?.set === "cod", a.closed ? "connection closed" : "ignored");
if (!a.closed) a.ws.close();
console.log(failures ? `${failures} FAILED` : "ALL PASSED");
process.exit(failures ? 1 : 0);
