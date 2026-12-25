// Loaded by next.config.ts, so this file imports nothing.

/**
 * Where the Markdown route handlers live. The proxy's matcher skips `/api/`,
 * so a direct request there never runs country and locale routing.
 */
export const MARKDOWN_ROUTE_PREFIX = "/api/markdown";

/**
 * Storefront pages as Markdown, at the page's URL plus `.md`. The proxy's
 * matcher already skips paths with a dot in the last segment, so these URLs
 * reach the rewrite without a locale redirect or 404 check. A rewrite keeps
 * the query string, so listings take `?page=` and the product listing `?q=`.
 * Each source names its last path segment exactly, so `/products.md` and
 * `/collections.md` cannot match a product or collection page, nor the
 * reverse. Wholesale pages sit under `/wholesale/` and match no rule.
 */
export const MARKDOWN_REWRITES = [
  {
    // The home page. Any other two-segment `.md` URL that is no file or
    // static route matches too, and its handler answers 404: the segments are
    // no country and language.
    source: "/:country/:locale.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale`,
  },
  {
    source: "/:country/:locale/products/:slug.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/products/:slug`,
  },
  {
    source: "/:country/:locale/c/:permalink+.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/c/:permalink+`,
  },
  {
    source: "/:country/:locale/products.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/products`,
  },
  {
    source: "/:country/:locale/collections.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/collections`,
  },
  {
    source: "/:country/:locale/collections/:permalink.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/collections/:permalink`,
  },
  {
    source: "/:country/:locale/policies/:slug.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/policies/:slug`,
  },
];

/** The Markdown version of a storefront page URL (without its query string). */
export function markdownUrl(pageUrl: string): string {
  return `${pageUrl}.md`;
}
