import { type Client, createClient } from "@spree/sdk";
import { getConfig } from "./config";

/**
 * Upper bound on what the proxy asks the Store API. A page load can wait for
 * it, so past this point the request is cancelled and the page renders with
 * what is known.
 */
const LOOKUP_TIMEOUT_MS = 1500;

/** How long a store setting is reused before the Store API is asked again. */
const SETTING_TTL_MS = 60 * 1000;

let lookupClient: Client | null = null;

/**
 * A client of its own so every lookup is a single request that is cancelled
 * at the timeout, rather than one left running (and retried) against a Store
 * API that is already slow.
 */
export function getLookupClient(): Client {
  if (!lookupClient) {
    const { baseUrl, publishableKey } = getConfig();
    lookupClient = createClient({
      baseUrl,
      publishableKey,
      retry: false,
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
        }),
    });
  }
  return lookupClient;
}

interface StoreSetting<T> {
  /**
   * The setting as of the last minute. An outage keeps the last answer. Null
   * when the Store API has never answered. `fresh` asks again now, and is null
   * when that fails: the last answer would pass for a confirmed one.
   */
  latest: (options?: { fresh?: boolean }) => Promise<T | null>;
  /** Forget the answer. For tests. */
  clear: () => void;
}

/**
 * A setting of the store the proxy decides by, where `"use cache"` is not
 * available. `name` describes it in the log when it can't be read.
 */
export function storeSetting<T>(
  name: string,
  read: (client: Client) => Promise<T>,
): StoreSetting<T> {
  let answer: { value: T | null; expiresAt: number } | null = null;
  let pending: Promise<T | null> | null = null;

  /** Asks now. Null when that fails, which keeps the last answer. */
  async function lookUp(): Promise<T | null> {
    let value: T | null = null;
    try {
      value = await read(getLookupClient());
    } catch (error) {
      console.error(`Failed to read ${name}`, error);
    }
    answer = {
      value: value ?? answer?.value ?? null,
      expiresAt: Date.now() + SETTING_TTL_MS,
    };
    return value;
  }

  return {
    async latest({ fresh = false } = {}) {
      if (!fresh && answer && answer.expiresAt > Date.now()) {
        return answer.value;
      }
      pending ??= lookUp().finally(() => {
        pending = null;
      });
      const asked = await pending;
      return fresh ? asked : (asked ?? answer?.value ?? null);
    },
    clear() {
      answer = null;
      pending = null;
    },
  };
}
