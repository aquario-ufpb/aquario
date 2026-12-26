import { AsyncLocalStorage } from "node:async_hooks";

/** Reproduces the cache semantics relevant to repeated reads across distinct requests. */
export function createPublicCacheHarness() {
  const context = new AsyncLocalStorage<boolean>();
  const entries = new Map<string, { value: unknown; stale: boolean }>();
  const background = new Set<Promise<unknown>>();
  let nested = 0;
  return {
    __testCache: {
      clear: () => {
        entries.clear();
        nested = 0;
      },
      expire: () => {
        entries.forEach(entry => {
          entry.stale = true;
        });
      },
      nested: () => nested,
      flush: () => Promise.allSettled([...background]),
    },
    unstable_cache:
      (fn: (...args: unknown[]) => Promise<unknown>, keys: string[]) =>
      async (...args: unknown[]) => {
        if (context.getStore()) {
          nested++;
          return fn(...args);
        }
        const key = JSON.stringify([keys, args]);
        const load = () =>
          context
            .run(true, () => fn(...args))
            .then(value => {
              entries.set(key, { value, stale: false });
              return value;
            });
        const entry = entries.get(key);
        if (!entry) {
          return await load();
        }
        if (entry.stale) {
          const request = load();
          background.add(request);
          const finish = () => {
            background.delete(request);
          };
          void request.then(finish, finish);
        }
        return entry.value;
      },
  };
}
