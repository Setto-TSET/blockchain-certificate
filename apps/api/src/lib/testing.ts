import type { Store } from "./store";

/** Test double: only the methods a test provides exist; anything else fails loudly. */
export function fakeStore(overrides: Partial<Store>): Store {
  return new Proxy(overrides, {
    get(target, prop: string) {
      const v = (target as Record<string, unknown>)[prop];
      if (v !== undefined) return v;
      return async () => { throw new Error(`unexpected store call: ${prop}`); };
    },
  }) as Store;
}
