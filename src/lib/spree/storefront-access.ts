import { type Client, createClient } from "@spree/sdk";
import { getConfig } from "./config";

/**
 * Upper bound on the lookup. Every page load can wait for it, so past this
 * point the request is cancelled and the last known answer is used.
 */
const LOOKUP_TIMEOUT_MS = 1500;

/** How long an answer is reused before the Store API is asked again. */
const ANSWER_TTL_MS = 60 * 1000;

/** `access` is null while the Store API has never answered. */
let answer: { access: string | null; expiresAt: number } | null = null;
let pending: Promise<string | null> | null = null;
let lookupClient: Client | null = null;

/** A client of its own, so a slow lookup is cancelled rather than retried. */
function getLookupClient(): Client {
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

/** Forget the answer. For tests. */
export function clearStorefrontAccessCache(): void {
  answer = null;
  pending = null;
}

async function lookUp(): Promise<string | null> {
  let access: string | null;
  try {
    access = (await getLookupClient().channel.get()).storefront_access;
  } catch (error) {
    console.error("Failed to read the channel's storefront access", error);
    access = answer?.access ?? null;
  }
  answer = { access, expiresAt: Date.now() + ANSWER_TTL_MS };
  return access;
}

/**
 * The channel's storefront access as of the last minute: `public`,
 * `prices_hidden`, `login_required` or `company_required`. Null when the Store
 * API has never answered. `fresh` asks again now.
 */
export async function latestStorefrontAccess({
  fresh = false,
} = {}): Promise<string | null> {
  if (!fresh && answer && answer.expiresAt > Date.now()) return answer.access;
  pending ??= lookUp().finally(() => {
    pending = null;
  });
  return pending;
}

/**
 * Whether the store shows its catalog to signed-in customers only: its
 * channel's storefront access is "Login required". For the proxy, where
 * `"use cache"` is not available. Server Components and Server Actions ask
 * `@/lib/data/storefront-access` instead.
 *
 * Without an answer the visitor is let in. Spree itself still refuses the
 * catalog to guests, so nothing is shown that should not be.
 */
export async function storeRequiresSignIn(): Promise<boolean> {
  return (await latestStorefrontAccess()) === "login_required";
}
