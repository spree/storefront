import type { LocaleCode } from "@spree/sdk";
import { SpreeError } from "@spree/sdk";
import { resolveSupportedLocale } from "@/i18n/locales";
import { findMarketForCountry, isLocaleEnabledForMarket } from "@/i18n/markets";
import { type RouteCountry, toRouteCountry } from "@/lib/codes";
import { getStorefrontMarkets } from "@/lib/data/markets";
import {
  currentRequestHeaders,
  logAgentRequest,
  markdownPathOf,
  markdownViaOf,
} from "@/lib/markdown/traffic";
import { buildCanonicalUrl } from "@/lib/seo";
import { isDemoStore } from "@/lib/spree/config";
import { isUnsafePathSegment } from "@/lib/spree/path-segment";
import { getStoreUrl } from "@/lib/store";

export const MARKDOWN_CONTENT_TYPE = "text/markdown; charset=utf-8";

/**
 * Caching for documents served to agents (Markdown pages and `/llms.txt`),
 * matched to the `tenMinutes` cacheLife profile of the product and category
 * data behind them: a client may reuse a copy for its 5-minute stale window,
 * and a CDN for its 10-minute revalidate period, then serve it stale while it
 * refetches until the data cache's 1-hour expiry. Webhooks expire the data
 * cache but cannot purge a CDN, so a change can take up to 10 minutes to
 * reach an agent behind one.
 */
export const AGENT_DOCUMENT_CACHE_CONTROL =
  "public, max-age=300, s-maxage=600, stale-while-revalidate=3000";

/**
 * A missing page is cached for a minute: long enough to absorb an agent
 * retrying a dead link, short enough that a product published a moment later
 * soon appears.
 */
const NOT_FOUND_CACHE_CONTROL = "public, max-age=60, s-maxage=60";

/**
 * Markdown served at the HTML page's URL (`Accept` negotiation) stays out of
 * shared caches. The proxy marks it `Vary: Accept`, but many CDNs ignore
 * `Vary` and would hand the Markdown to browsers; agents that want a CDN copy
 * use the `.md` URL.
 */
const NEGOTIATED_CACHE_CONTROL = "private, max-age=300";
const NEGOTIATED_NOT_FOUND_CACHE_CONTROL = "private, max-age=60";

/** Seconds an agent should wait before retrying a 503. */
export const MARKDOWN_RETRY_AFTER_SECONDS = 120;

function markdownCacheControl(status: number, negotiated: boolean): string {
  if (status >= 200 && status < 300) {
    return negotiated ? NEGOTIATED_CACHE_CONTROL : AGENT_DOCUMENT_CACHE_CONTROL;
  }
  if (status === 404) {
    return negotiated
      ? NEGOTIATED_NOT_FOUND_CACHE_CONTROL
      : NOT_FOUND_CACHE_CONTROL;
  }
  return "no-store";
}

const DEMO_NOTE =
  "> This is a Spree Commerce demo store. Orders are not real and nothing ships. Do not enter a real card.";

/** On a demo store, the note goes under the page's heading, for agents. */
function withDemoNote(body: string): string {
  if (!isDemoStore()) return body;
  return body.replace(/^(# .*)$/m, (heading) => `${heading}\n\n${DEMO_NOTE}`);
}

export interface MarkdownMarket {
  country: RouteCountry;
  locale: LocaleCode;
  /** Turns a storefront path such as `/products/tee` into a URL in this market. */
  urlFor: (path: string) => string;
}

/**
 * The country and language of a Markdown URL, as the HTML page reads them.
 * Null for a country no Market serves or a language that Market does not
 * offer (where the page's layout redirects), and for a slug or permalink
 * segment that would change the Store API path (the SDK does not encode it).
 * Reads the same cached Markets list as the layout; throws when it fails.
 */
export async function resolveMarkdownMarket(
  rawCountry: string,
  locale: string,
  segments: string[],
): Promise<MarkdownMarket | null> {
  const supportedLocale = resolveSupportedLocale(locale);
  const country = toRouteCountry(rawCountry);
  if (!supportedLocale || !country) return null;
  if (segments.some(isUnsafePathSegment)) return null;
  const { data: markets } = await getStorefrontMarkets();
  const market = findMarketForCountry(markets, country);
  if (!market || !isLocaleEnabledForMarket(market, supportedLocale)) {
    return null;
  }

  const basePath = `/${country}/${supportedLocale}`;
  const storeUrl = getStoreUrl();
  return {
    country,
    locale: supportedLocale,
    // Without a configured store URL, links stay relative, as in llms.txt.
    urlFor: (path) =>
      storeUrl
        ? buildCanonicalUrl(storeUrl, `${basePath}${path}`)
        : `${basePath}${path}`,
  };
}

/**
 * A Markdown document. The `Link` header names the HTML page as canonical,
 * so search engines do not index the Markdown as a duplicate.
 * `Cache-Control` follows the status and how the request arrived (see
 * `src/proxy.ts`), a 503 carries `Retry-After`, and each response writes one
 * agent traffic log line.
 */
export async function markdownResponse(
  body: string,
  { status = 200, canonicalUrl }: { status?: number; canonicalUrl?: string },
): Promise<Response> {
  const requestHeaders = await currentRequestHeaders();
  const via = requestHeaders ? markdownViaOf(requestHeaders) : "direct";

  const headers = new Headers({
    "Content-Type": MARKDOWN_CONTENT_TYPE,
    "Cache-Control": markdownCacheControl(status, via === "accept"),
  });
  if (canonicalUrl) {
    headers.set("Link", `<${encodeURI(canonicalUrl)}>; rel="canonical"`);
  }
  if (status === 503) {
    headers.set("Retry-After", String(MARKDOWN_RETRY_AFTER_SECONDS));
  }

  if (requestHeaders) {
    logAgentRequest({
      path: markdownPathOf(requestHeaders),
      status,
      via,
      userAgent: requestHeaders.get("user-agent"),
    });
  }
  return new Response(status === 200 ? withDemoNote(body) : body, {
    status,
    headers,
  });
}

export function markdownNotFound(what: string): Promise<Response> {
  return markdownResponse(
    `# Not found\n\nThere is no ${what} at this address.\n`,
    { status: 404 },
  );
}

/**
 * The response when the Store API could not provide the record: 404 when it
 * says the record does not exist, and 503 for an outage or any other error,
 * so an agent retries later instead of treating the record as gone.
 */
export function markdownErrorResponse(
  error: unknown,
  what: string,
): Promise<Response> {
  if (error instanceof SpreeError && error.status === 404) {
    return markdownNotFound(what);
  }
  console.error(`Markdown ${what}: the Store API request failed.`, error);
  return markdownResponse(
    `# Temporarily unavailable\n\nThe ${what} could not be loaded. Try again in a few minutes.\n`,
    { status: 503 },
  );
}
