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
 * shared caches. The storefront marks it `Vary: Accept`, but many CDNs ignore
 * `Vary` and would hand the Markdown to browsers; agents that want a CDN copy
 * use the `.md` URL.
 */
const NEGOTIATED_CACHE_CONTROL = "private, max-age=300";
const NEGOTIATED_NOT_FOUND_CACHE_CONTROL = "private, max-age=60";

/** Seconds an agent should wait before retrying a 503. */
export const MARKDOWN_RETRY_AFTER_SECONDS = 120;

/**
 * `Cache-Control` for a Markdown response: by its status, and whether it was
 * negotiated at the HTML page's URL rather than served at the `.md` URL.
 */
export function markdownCacheControl(
  status: number,
  negotiated: boolean,
): string {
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

/**
 * The headers of a Markdown document. The `Link` header names the HTML page
 * as canonical, so search engines do not index the Markdown as a duplicate.
 * `Cache-Control` follows the status and how the request arrived, and a 503
 * carries `Retry-After`.
 */
export function markdownResponseHeaders({
  status,
  canonicalUrl,
  negotiated,
}: {
  status: number;
  canonicalUrl?: string;
  negotiated: boolean;
}): Headers {
  const headers = new Headers({
    "Content-Type": MARKDOWN_CONTENT_TYPE,
    "Cache-Control": markdownCacheControl(status, negotiated),
  });
  if (canonicalUrl) {
    headers.set("Link", `<${encodeURI(canonicalUrl)}>; rel="canonical"`);
  }
  if (status === 503) {
    headers.set("Retry-After", String(MARKDOWN_RETRY_AFTER_SECONDS));
  }
  return headers;
}

/** The body of a 404: there is no `what` (a product, a category) here. */
export function markdownNotFoundBody(what: string): string {
  return `# Not found\n\nThere is no ${what} at this address.\n`;
}

/** The body of a 503: the `what` could not be loaded from the Store API. */
export function markdownUnavailableBody(what: string): string {
  return `# Temporarily unavailable\n\nThe ${what} could not be loaded. Try again in a few minutes.\n`;
}
