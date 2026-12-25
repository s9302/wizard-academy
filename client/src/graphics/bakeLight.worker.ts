// Runs the light baker off the main thread (see bakeLight.ts).
import { bakeLight, type BakeJob } from "./bakeLight.ts";

type Scope = { onmessage: ((e: MessageEvent<BakeJob>) => void) | null; postMessage(message: unknown, transfer: Transferable[]): void };
const scope = self as unknown as Scope;
scope.onmessage = (e) => {
  const result = bakeLight(e.data);
  scope.postMessage(result, [result.light.buffer, result.from.buffer]);
};
