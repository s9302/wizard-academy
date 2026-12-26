// Under the trapdoor: whoever leaves the Warden's Vault comes back to where
// the easy way and the hard way part, in front of its portal.
//   GAME_PIN=... node server/scripts/parting-check.ts http://localhost:3000
import WebSocket from "ws";
import { PARTING } from "../../shared/src/levels/academyPlan.ts";
import type { ServerMsg, Vec3 } from "../../shared/src/protocol.ts";
import { signIn } from "./signIn.ts";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const cookie = await signIn(base, process.env.GAME_PIN!, "test_parting");
const ws = new WebSocket(base.replace(/^http/, "ws") + "/ws", { headers: { cookie } });
const spawn = await new Promise<Vec3 | null>((done) => {
  setTimeout(() => done(null), 5000);
  ws.on("open", () => ws.send(JSON.stringify({ t: "hello", room: "hub", from: "vault" })));
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    if (m.t === "welcome") done(m.spawn);
  });
});
const ok = !!spawn && spawn[0] > PARTING.x0 && spawn[0] < PARTING.x1 && spawn[2] > PARTING.z0 && spawn[2] < PARTING.z1 && Math.abs(spawn[1] - PARTING.floor - 1) < 0.3;
console.log(ok ? "ok   out of the Vault, back to where the ways part" : `FAIL out of the Vault: ${spawn}`);
process.exit(ok ? 0 : 1);
