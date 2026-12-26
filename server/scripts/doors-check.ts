// The academy's secret doors and Ravenclaw's riddle: a door opens for
// everyone, only from close by; the eagle asks, gives a hint, asks something
// else, and opens for the right answer; the wall that isn't there opens after
// you've walked past it three times; and someone who arrives later hears
// what's open. The stone serpent opens for whoever stands still for long enough,
// starts again when they move, and is quicker with its own house. The gargoyle
// wants the password.
//
// Creates test accounts, so run it against a test stack, never production.
//
//   GAME_PIN=... node server/scripts/doors-check.ts http://localhost:3000

import WebSocket from "ws";
import { academy } from "../../shared/src/levels/academy.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { FAMILIAR_MS, VIGIL_MS } from "../../shared/src/levels/vigil.ts";
import { RIDDLES } from "../src/riddles.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const pin = process.env.GAME_PIN!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
function check(label: string, ok: boolean, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}

async function enter(name: string) {
  const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie: await signIn(base, pin, name) } });
  const msgs: ServerMsg[] = [];
  const me = { id: 0, pos: [0, 0, 0] as Vec3, tp: 0, snaps: 0 };
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    msgs.push(m);
    if (m.t === "welcome") [me.id, me.pos] = [m.id, m.spawn];
    if (m.t === "teleport") [me.tp, me.pos, me.snaps] = [m.tp, m.p, me.snaps + 1];
  });
  await new Promise((r) => ws.on("open", r));
  ws.send(JSON.stringify({ t: "hello", room: "hub" }));
  for (let i = 0; i < 100 && !me.id; i++) await sleep(50);
  const send = (m: object) => ws.send(JSON.stringify(m));
  // Straight there, on a broom, 20 moves a second. (The server doesn't know
  // where the walls are; only how fast you may go.)
  const fly = async (to: Vec3) => {
    const from = me.pos;
    const n = Math.max(1, Math.ceil((Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 15) * 20));
    const tp = me.tp;
    for (let i = 1; i <= n && me.tp === tp; i++) {
      me.pos = [0, 1, 2].map((k) => from[k] + ((to[k] - from[k]) * i) / n) as Vec3;
      send({ t: "move", p: me.pos, ry: 0, tp: me.tp, b: true });
      await sleep(50);
    }
  };
  // The next message of a kind that came after `from`.
  const next = async <T extends ServerMsg["t"]>(t: T, from: number, ms = 1500) => {
    for (let i = 0; i < ms / 25; i++) {
      const m = msgs.slice(from).find((x) => x.t === t);
      if (m) return m as Extract<ServerMsg, { t: T }>;
      await sleep(25);
    }
    return null;
  };
  // Tries a door, and waits for what comes back.
  const use = async <T extends ServerMsg["t"]>(id: string, want: T, answer?: string) => {
    await sleep(520); // (it only listens so often)
    const from = msgs.length;
    send({ t: "useDoor", id, ...(answer === undefined ? {} : { answer }) });
    return next(want, from);
  };
  return { ws, me, msgs, send, fly, next, use };
}
const door = (id: string) => academy.doors!.find((d) => d.id === id)!;
const stand = (at: Vec3): Vec3 => [at[0], at[1] + 0.9, at[2]];

const [a, b, s] = await Promise.all([enter("test_door_a"), enter("test_door_b"), enter("test_door_s")]);

// From far away: nothing.
check("a door too far away doesn't open", (await a.use("library", "door")) === null);

// The two of them go their own ways at the same time.
await Promise.all([
  (async () => {
    await a.fly(stand(door("raven").front));
    const asks = await a.use("raven", "riddle");
    check("the eagle asks a riddle", !!asks?.text && !asks.wrong, asks?.text);
    const wrong = await a.use("raven", "riddle", "a purple hippopotamus");
    check("a wrong answer gets a hint", !!wrong?.wrong && !!wrong.hint && wrong.text === asks?.text, wrong?.hint);
    const again = await a.use("raven", "riddle", "two purple hippopotamuses");
    check("...and after another, a new riddle", !!again?.wrong && !again.hint && again.text !== asks?.text);
    const other = await a.use("raven", "riddle");
    check("asking for another one gives another one", !!other && !other.wrong && other.text !== again?.text);
    check("the riddle never comes with its answer", !JSON.stringify(a.msgs).includes('"answers"'));
    const riddle = RIDDLES.find((r) => r.ask === other?.text)!;
    const from = b.msgs.length;
    const open = await a.use("raven", "door", `It's ${riddle.answers[0].toUpperCase()}!`);
    check("the right answer opens the door", open?.id === "raven" && open.by === a.me.id && open.until > Date.now(), riddle.answers[0]);
    check("...for everyone", (await b.next("door", from))?.id === "raven");
    const c = await enter("test_door_c");
    await sleep(300);
    check("someone who arrives now hears it's open", c.msgs.some((m) => m.t === "door" && m.id === "raven" && m.until > Date.now()));
    c.ws.close();
    // From inside, no riddle.
    await a.fly(stand(door("raven").back));
    check("from inside it just opens", (await a.use("raven", "door"))?.id === "raven");
  })(),
  (async () => {
    const [x, y, z] = stand(door("nowhere").front);
    await b.fly([x - 3, y, z]);
    let from = b.msgs.length;
    await b.fly([x + 3, y, z]);
    await b.fly([x - 3, y, z]);
    check("past the blank wall twice: nothing", !b.msgs.slice(from).some((m) => m.t === "door" && m.id === "nowhere"));
    from = b.msgs.length;
    await b.fly([x + 3, y, z]);
    await sleep(200);
    check("a third time: a door", b.msgs.slice(from).some((m) => m.t === "door" && m.id === "nowhere" && m.by === b.me.id));
    check("trying it by hand does nothing", (await b.use("nowhere", "door")) === null || b.me.snaps > 0);
    // Into a Vanishing Cabinet, and out of the other one.
    const pads = academy.teleporters!.filter((t) => t.hidden);
    const [in1, out1] = [pads[0].pos, pads[0].to];
    const snaps = b.me.snaps;
    await b.fly([in1[0] + 2, in1[1] + 0.9, in1[2]]);
    await b.fly(stand(in1));
    await sleep(250);
    check("a Vanishing Cabinet takes you to the other one", b.me.snaps === snaps + 1 && Math.hypot(b.me.pos[0] - out1[0], b.me.pos[1] - out1[1], b.me.pos[2] - out1[2]) < 0.6, b.me.pos.map((v) => v.toFixed(1)).join(", "));
    await b.fly(stand(door("pear").front));
    check("the pear is ticklish", (await b.use("pear", "door"))?.id === "pear");
    // The Headmaster's gargoyle.
    await b.fly(stand(door("gargoyle").front));
    const wants = await b.use("gargoyle", "riddle");
    check("the gargoyle wants a password", !!wants?.text && !wants.wrong, wants?.text);
    const no = await b.use("gargoyle", "riddle", "open sesame");
    check("a wrong one gets a hint", !!no?.wrong && !!no.hint, no?.hint);
    check("sherbet lemon", (await b.use("gargoyle", "door", "Sherbet Lemons!"))?.id === "gargoyle");
    check("from inside it just moves", (await b.fly(stand(door("gargoyle").back)), (await b.use("gargoyle", "door"))?.id) === "gargoyle");
  })(),
  (async () => {
    const d = door("serpent");
    const at = stand(d.front);
    // Stands somewhere, off the broom, and keeps saying so.
    let spot = at;
    s.send({ t: "loadout", primary: "bolt", hat: "classic", robe: "auto", house: "liondor" });
    await s.fly(at);
    check("on a broom, the serpent doesn't look at you", (await s.next("vigil", 0, 1200)) === null);
    const still = setInterval(() => s.send({ t: "move", p: spot, ry: 0, tp: s.me.tp }), 50);
    let from = s.msgs.length;
    const seen = await s.next("vigil", from, 2500);
    check("stand still, and it looks at you", seen?.by === s.me.id && Math.abs(seen.until - seen.from - VIGIL_MS) < 5);
    // (Other doors open meanwhile, and everyone hears about those.)
    const opened = async (from: number, ms: number) => {
      for (let i = 0; i < ms / 25; i++) {
        const m = s.msgs.slice(from).find((m) => m.t === "door" && m.id === "serpent");
        if (m?.t === "door") return m;
        await sleep(25);
      }
      return null;
    };
    from = s.msgs.length;
    s.send({ t: "useDoor", id: "serpent" });
    check("it can't be opened by hand", (await opened(from, 1000)) === null);
    // Flinch.
    from = s.msgs.length;
    spot = [at[0] + 0.3, at[1], at[2]];
    const lost = await s.next("vigil", from);
    check("move, and it's over", lost?.by === s.me.id && lost.until === 0);
    const again = await s.next("vigil", from + s.msgs.slice(from).indexOf(lost!) + 1, 3500);
    check("...until you stand still again", again?.by === s.me.id && again.until > 0);
    const late = await enter("test_door_late");
    await sleep(200);
    check("someone who arrives now hears who it's looking at", late.msgs.some((m) => m.t === "vigil" && m.by === s.me.id && m.until === again?.until));
    late.ws.close();
    const open = await opened(from, VIGIL_MS + 1000);
    check("wait it out, and the wall opens", open?.id === "serpent" && open.by === s.me.id && Math.abs(Date.now() - again!.until) < 400);
    // One of its own.
    s.send({ t: "loadout", primary: "bolt", hat: "classic", robe: "auto", house: "snakerins" });
    from = s.msgs.length;
    const known = await s.next("vigil", from, d.seconds * 1000 + 3000);
    check("its own house waits half as long", !!known && Math.abs(known.until - known.from - FAMILIAR_MS) < 5, `${known && known.until - known.from} ms`);
    s.ws.close();
    clearInterval(still);
    await sleep(400);
    const last = b.msgs.findLast((m) => m.t === "vigil");
    check("whoever leaves is forgotten", last?.t === "vigil" && last.by === s.me.id && last.until === 0);
  })(),
]);

// Nonsense.
const n = a.msgs.length;
for (const junk of [{ t: "useDoor" }, { t: "useDoor", id: 5 }, { t: "useDoor", id: "raven", answer: "x".repeat(5000) }, { t: "useDoor", id: "raven", answer: {} }, { t: "useDoor", id: "no such door" }]) a.send(junk);
await sleep(400);
check("nonsense opens nothing", !a.msgs.slice(n).some((m) => m.t === "door" || m.t === "riddle"));

a.ws.close();
b.ws.close();
console.log(failures ? `${failures} check(s) failed` : "all checks passed");
process.exit(failures ? 1 : 0);
