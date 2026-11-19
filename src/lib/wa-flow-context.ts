import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

// Which WhatsApp message (the id in wa-flows.ts) the code running right now is sending, so every send can be counted under it.
const als = new AsyncLocalStorage<string>();

/** Run `fn`; every WhatsApp send inside it is counted as `flow`. */
export function inFlow<T>(flow: string, fn: () => Promise<T>): Promise<T> {
  return als.run(flow, fn);
}

/** The message being sent, or "other" when the code did not say (the admin page shows those, so none go unnoticed). */
export const currentFlow = (): string => als.getStore() ?? "other";
