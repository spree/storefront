export interface KlaviyoOnsite {
  track: (event: string, properties: Record<string, unknown>) => unknown;
  identify: (properties: Record<string, unknown>) => unknown;
}

type KlaviyoWindow = {
  klaviyo?: KlaviyoOnsite;
  _klOnsite?: unknown[];
};

/** Klaviyo's script or its loader, when the page has one. */
export function onsiteScript(): KlaviyoOnsite | undefined {
  if (typeof window === "undefined") return undefined;
  const onsite = (window as unknown as KlaviyoWindow).klaviyo;
  return onsite && typeof onsite.track === "function" ? onsite : undefined;
}

/** Drops the calls still waiting for klaviyo.js, so it never runs them. */
export function emptyOnsiteQueue(): void {
  const { _klOnsite: queue } = window as unknown as KlaviyoWindow;
  // Once klaviyo.js has arrived this is its own object, with nothing waiting.
  if (Array.isArray(queue)) queue.length = 0;
}

/**
 * Klaviyo's loader, written out from the snippet they publish: `klaviyo.track`
 * and the like wait in `_klOnsite` until klaviyo.js arrives and runs them.
 */
export function installOnsiteQueue(): void {
  const page = window as unknown as KlaviyoWindow;
  if (page.klaviyo) return;
  page._klOnsite ??= [];
  // Looked up at every call: klaviyo.js puts its own object in its place.
  const push = (...calls: unknown[]) => page._klOnsite?.push(...calls);

  page.klaviyo = new Proxy({} as KlaviyoOnsite, {
    get: (_target, method) =>
      method === "push"
        ? push
        : (...args: unknown[]) => {
            const last = args.at(-1);
            const callback = typeof last === "function" ? last : undefined;
            if (callback) args.pop();
            return new Promise((resolve) => {
              push([
                method,
                ...args,
                (result: unknown) => {
                  callback?.(result);
                  resolve(result);
                },
              ]);
            });
          },
  });
}
