// Runs the light baker off the main thread (see bakeLight.ts).
import { type BakeJob, prepareLight, type SunJob } from "./bakeLight.ts";

type Scope = { onmessage: ((e: MessageEvent<BakeJob | SunJob>) => void) | null; postMessage(message: unknown, transfer: Transferable[]): void };
const scope = self as unknown as Scope;
let kept: { id: number; light: ReturnType<typeof prepareLight> } | null = null; // the level you're in, if its sun moves
scope.onmessage = ({ data: job }) => {
  let light = kept?.light;
  if ("of" in job) {
    if (kept?.id !== job.of) return; // (you've left)
  } else {
    kept = null;
    light = prepareLight(job);
    if (job.keep) kept = { id: job.id, light };
  }
  const result = { ...light!(job), id: job.id };
  scope.postMessage(result, [result.light.buffer, result.from.buffer]);
};
