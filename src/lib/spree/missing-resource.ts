import { type Client, createClient, SpreeError } from "@spree/sdk";
import { getConfig, isMarketplaceEnabled } from "./config";

/**
 * Upper bound on the existence check. A slow Store API must not hold up the
 * page, so past this point the request is cancelled and the page renders as
 * usual.
 */
const LOOKUP_TIMEOUT_MS = 1500;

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
  country: string;
  locale: string;
}

/**
 * What the Store API says about a storefront path: the record is missing, now
 * lives at another path (reached by an old slug or permalink), or is found — which
 * includes any answer that leaves the decision to the page.
 */
export type StorefrontResourceStatus =
  | "found"
  | "missing"
  | { movedTo: string };

/** Resolves to the record's canonical path when it differs from the URL's. */
type ResourceLookup = (options: LookupOptions) => Promise<string | undefined>;

/**
 * The SDK interpolates slugs into the Store API path unencoded, so a decoded
 * segment that could change that path (an encoded slash, a dot segment, a
 * query or fragment) skips the check rather than reach another endpoint.
 */
function decodeSegment(segment: string): string | null {
  try {
    const decoded = decodeURIComponent(segment);
    if (decoded === "." || decoded === ".." || /[/\\?#]/.test(decoded)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

/**
 * The record's path when the Store API found it under an old slug or
 * permalink, so the proxy can redirect to the current one.
 */
function movedPath(
  section: string,
  requested: string,
  current: string | undefined,
): string | undefined {
  if (!current || current === requested) return undefined;
  return `/${section}/${current.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * Mirrors the Store API request each resource page makes for its record, so
 * the proxy and the page always agree on whether it exists. Only the fields
 * the check needs are requested to keep the response small.
 */
function resourceLookup(path: string): ResourceLookup | null {
  const segments = path.split("/").filter(Boolean).map(decodeSegment);
  if (segments.some((segment) => !segment)) return null;

  const [section, ...rest] = segments as string[];

  if (section === "products" && rest.length === 1) {
    return async (options) => {
      const { slug } = await getLookupClient().products.get(
        rest[0],
        { fields: ["id", "slug"] },
        options,
      );
      return movedPath(section, rest[0], slug);
    };
  }
  if (section === "c" && rest.length > 0) {
    const permalink = rest.join("/");
    return async (options) => {
      const category = await getLookupClient().categories.get(
        permalink,
        { fields: ["id", "permalink"] },
        options,
      );
      return movedPath(section, permalink, category.permalink);
    };
  }
  if (section === "collections" && rest.length === 1) {
    return async (options) => {
      const collection = await getLookupClient().collections.get(
        rest[0],
        { fields: ["id", "permalink"] },
        options,
      );
      return movedPath(section, rest[0], collection.permalink);
    };
  }
  if (section === "policies" && rest.length === 1) {
    return async (options) => {
      const { slug } = await getLookupClient().policies.get(rest[0], options);
      return movedPath(section, rest[0], slug);
    };
  }
  if (section === "sellers" && rest.length === 1) {
    return async (options) => {
      await getLookupClient().sellers.get(rest[0], { fields: ["id"] }, options);
      return undefined;
    };
  }
  return null;
}

/**
 * Whether the product, category, collection, policy or seller addressed by a
 * storefront path (the part after `/{country}/{locale}`) is definitely
 * missing, or was reached by a slug or permalink it used before a rename.
 *
 * Pages render inside a streaming layout, so by the time they call
 * `notFound()` the response has already been sent with a 200 status. Checking
 * in the proxy, before rendering starts, lets a missing record answer with a
 * real 404. Only a Store API 404 counts as missing: timeouts, outages and any
 * other error leave the decision to the page. A renamed record gets its
 * current path, so the proxy can answer with a permanent redirect.
 */
export async function checkStorefrontResource(
  path: string,
  options: LookupOptions,
): Promise<StorefrontResourceStatus> {
  // Seller pages exist only on marketplace builds; elsewhere every /sellers
  // URL is missing without asking the Store API.
  if (!isMarketplaceEnabled() && /^\/sellers(\/|$)/.test(path)) {
    return "missing";
  }

  const lookup = resourceLookup(path);
  if (!lookup) return "found";

  try {
    const movedTo = await lookup(options);
    return movedTo ? { movedTo } : "found";
  } catch (error) {
    return error instanceof SpreeError && error.status === 404
      ? "missing"
      : "found";
  }
}
