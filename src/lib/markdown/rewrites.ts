// Loaded by next.config.ts, so this file imports nothing.

/**
 * Where the Markdown route handlers live. The proxy's matcher skips `/api/`,
 * so a direct request there never runs country and locale routing.
 */
export const MARKDOWN_ROUTE_PREFIX = "/api/markdown";

/**
 * Product and category pages as Markdown, at the page's URL plus `.md`. The
 * proxy's matcher already skips paths with a dot in the last segment, so
 * these URLs reach the rewrite without a locale redirect or 404 check.
 * Wholesale pages sit under `/wholesale/` and match neither rule.
 */
export const MARKDOWN_REWRITES = [
  {
    source: "/:country/:locale/products/:slug.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/products/:slug`,
  },
  {
    source: "/:country/:locale/c/:permalink+.md",
    destination: `${MARKDOWN_ROUTE_PREFIX}/:country/:locale/c/:permalink+`,
  },
];

/** The Markdown version of a product or category page URL. */
export function markdownUrl(pageUrl: string): string {
  return `${pageUrl}.md`;
}
