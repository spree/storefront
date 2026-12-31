import type { CountryCode, LocaleCode } from "@spree/sdk";
import { type Client, createClient, SpreeError } from "@spree/sdk";
import { getConfig, isMarketplaceEnabled } from "./config";
import { decodeJwtUserId } from "./jwt";
import { isUnsafePathSegment } from "./path-segment";

/**
 * Upper bound on the existence check. A slow Store API must not hold up the
 * page, so past this point the request is cancelled and the page renders as
 * usual.
 */
const LOOKUP_TIMEOUT_MS = 1500;

/**
 * How long an answer is reused. The proxy asks on every page load, before
 * the page is sent, so without this each visit waits for a Store API round
 * trip even when the page itself comes from the CDN. A record that exists
 * is trusted for a few minutes: if it goes away meanwhile, its page still
 * calls `notFound()`, only with a 200 status. A missing record is
 * re-checked sooner, so a newly published one is not answered with a 404
 * for long.
 */
const FOUND_TTL_MS = 5 * 60 * 1000;
const MISSING_TTL_MS = 60 * 1000;

/** Most answers kept per server instance; the oldest are dropped first. */
const MAX_CACHED_ANSWERS = 1000;

const answers = new Map<string, { missing: boolean; expiresAt: number }>();

function cachedAnswer(key: string): boolean | undefined {
  const entry = answers.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    answers.delete(key);
    return undefined;
  }
  return entry.missing;
}

function rememberAnswer(key: string, missing: boolean): void {
  answers.delete(key);
  if (answers.size >= MAX_CACHED_ANSWERS) {
    const oldest = answers.keys().next().value;
    if (oldest !== undefined) answers.delete(oldest);
  }
  answers.set(key, {
    missing,
    expiresAt: Date.now() + (missing ? MISSING_TTL_MS : FOUND_TTL_MS),
  });
}

/** Forget every cached answer. For tests. */
export function clearMissingResourceCache(): void {
  answers.clear();
}

let lookupClient: Client | null = null;

/**
 * A client of its own so every lookup is a single request that is cancelled
 * at the timeout, rather than one left running (and retried) against a Store
 * API that is already slow.
 */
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

interface LookupOptions {
  country: CountryCode;
  locale: LocaleCode;
  /**
   * The signed-in customer's live JWT. Product pages send it, and the Store
   * API answers 404 for a product outside the customer's catalogs, so the
   * product lookup sends it too. The other pages read as a guest.
   */
  token?: string;
  /** The company the customer chose to buy for, which product pages send too. */
  company?: string;
  /**
   * The store shows its catalog to signed-in customers only, so every page
   * except a policy's reads its record as the customer.
   */
  signInRequired?: boolean;
}

interface ResourceLookup {
  request: (options: RequestOptions) => Promise<unknown>;
  /** Whether the answer depends on the signed-in customer (their catalogs). */
  perCustomer: boolean;
}

/** What a lookup sends the Store API. */
type RequestOptions = Omit<LookupOptions, "signInRequired">;

/**
 * A lookup its page makes as a guest, so one answer serves everyone, unless
 * the store refuses guests.
 */
function shared(
  request: ResourceLookup["request"],
  signInRequired: boolean,
): ResourceLookup {
  return signInRequired
    ? { request, perCustomer: true }
    : {
        request: ({ country, locale }) => request({ country, locale }),
        perCustomer: false,
      };
}

/**
 * The cache key of an answer: the path in one country and language, and for
 * a lookup made as the customer, whose answer it is. `null` when the answer
 * can't be attributed to one customer, so it is not reused.
 *
 * A customer's answer is bound to the token's signature as well as its
 * `user_id`: the claim is not verified here, so a cookie forged with another
 * customer's `user_id` must not read that customer's answers.
 */
function answerKey(
  path: string,
  lookup: ResourceLookup,
  { country, locale, token, company = "" }: RequestOptions,
): string | null {
  const base = `${country}|${locale}|${path}`;
  if (!lookup.perCustomer || !token) return `guest|${base}`;
  const userId = decodeJwtUserId(token);
  const signature = token.split(".")[2];
  return userId && signature
    ? `customer:${userId}:${signature}:${company}|${base}`
    : null;
}

/**
 * The SDK interpolates slugs into the Store API path unencoded, so a decoded
 * segment that could change that path (see `isUnsafePathSegment`) skips the
 * check rather than reach another endpoint.
 */
function decodeSegment(segment: string): string | null {
  try {
    const decoded = decodeURIComponent(segment);
    return isUnsafePathSegment(decoded) ? null : decoded;
  } catch {
    return null;
  }
}

/**
 * Mirrors the Store API request each resource page makes for its record, so
 * the proxy and the page always agree on whether it exists. Only the id is
 * requested to keep the response small.
 */
function resourceLookup(
  path: string,
  signInRequired: boolean,
): ResourceLookup | null {
  const segments = path.split("/").filter(Boolean).map(decodeSegment);
  if (segments.some((segment) => !segment)) return null;

  const [section, ...rest] = segments as string[];

  if (section === "products" && rest.length === 1) {
    // Looked up as the customer, like the product page, so a product visible
    // only in their catalog is not answered with the guest 404.
    return {
      request: (options) =>
        getLookupClient().products.get(rest[0], { fields: ["id"] }, options),
      perCustomer: true,
    };
  }
  if (section === "c" && rest.length > 0) {
    return shared(
      (options) =>
        getLookupClient().categories.get(
          rest.join("/"),
          { fields: ["id"] },
          options,
        ),
      signInRequired,
    );
  }
  if (section === "collections" && rest.length === 1) {
    return shared(
      (options) =>
        getLookupClient().collections.get(rest[0], { fields: ["id"] }, options),
      signInRequired,
    );
  }
  if (section === "policies" && rest.length === 1) {
    // Open to guests in every store.
    return shared(
      (options) => getLookupClient().policies.get(rest[0], options),
      false,
    );
  }
  if (section === "sellers" && rest.length === 1) {
    return shared(
      (options) =>
        getLookupClient().sellers.get(rest[0], { fields: ["id"] }, options),
      signInRequired,
    );
  }
  return null;
}

/**
 * Whether the product, category, collection, policy or seller addressed by a
 * storefront path
 * (the part after `/{country}/{locale}`) is definitely missing.
 *
 * Pages render inside a streaming layout, so by the time they call
 * `notFound()` the response has already been sent with a 200 status. Checking
 * in the proxy, before rendering starts, lets a missing record answer with a
 * real 404. Only a Store API 404 counts as missing: timeouts, outages and any
 * other error leave the decision to the page.
 */
export async function isMissingStorefrontResource(
  path: string,
  { signInRequired = false, ...options }: LookupOptions,
  {
    fresh = false,
  }: {
    /**
     * Ask the Store API even when an answer is cached, for a caller that
     * already knows the record failed to load. The answer is still kept.
     */
    fresh?: boolean;
  } = {},
): Promise<boolean> {
  // Seller pages exist only on marketplace builds; elsewhere every /sellers
  // URL is missing without asking the Store API.
  if (!isMarketplaceEnabled() && /^\/sellers(\/|$)/.test(path)) return true;

  const lookup = resourceLookup(path, signInRequired);
  if (!lookup) return false;

  const key = answerKey(path, lookup, options);
  const cached = key && !fresh ? cachedAnswer(key) : undefined;
  if (cached !== undefined) return cached;

  try {
    await lookup.request(options);
    if (key) rememberAnswer(key, false);
    return false;
  } catch (error) {
    // Only a definite answer is kept: after a timeout or an outage the next
    // visit asks again.
    const missing = error instanceof SpreeError && error.status === 404;
    if (missing && key) rememberAnswer(key, true);
    return missing;
  }
}
