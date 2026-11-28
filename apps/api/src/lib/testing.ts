import type { Notifier } from "./notify";
import type { Store } from "./store";

/** Test double: only the methods a test provides exist; anything else fails loudly. */
export function fakeStore(overrides: Partial<Store>): Store {
  return new Proxy(overrides, {
    get(target, prop: string) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      const v = (target as Record<string, unknown>)[prop];
      if (v !== undefined) return v;
      return async () => { throw new Error(`unexpected store call: ${prop}`); };
    },
  }) as Store;
}

/** Notifier double that records calls in order. */
export function recordingNotifier() {
  const sent: unknown[][] = [];
  const notify: Notifier = {
    certIssued: async (id) => { sent.push(["certIssued", id]); },
    certRevoked: async (id) => { sent.push(["certRevoked", id]); },
    institutionDecision: async (...a) => { sent.push(["institutionDecision", ...a]); },
    joinRequested: async (...a) => { sent.push(["joinRequested", ...a]); },
    joinDecided: async (...a) => { sent.push(["joinDecided", ...a]); },
  };
  return { notify, sent };
}
