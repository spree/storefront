import { createMarkdownRouter } from "@spree/storefront/markdown";
import { MARKDOWN_REWRITES } from "@/lib/markdown/rewrites";

export type { MarkdownVia } from "@spree/storefront/markdown";
export { acceptsMarkdown } from "@spree/storefront/markdown";

/**
 * Request header `src/proxy.ts` sets to a `MarkdownVia`: how a Markdown
 * request reached its handler, for the response helpers.
 */
export const MARKDOWN_VIA_HEADER = "x-storefront-markdown-via";

/** Request header the proxy sets to the URL path the agent asked for. */
export const MARKDOWN_PATH_HEADER = "x-storefront-markdown-path";

/**
 * The Markdown handler path for an HTML page URL path, when that page has a
 * Markdown version: the destination `MARKDOWN_REWRITES` gives its `.md` URL.
 * Null for every other path.
 */
export const markdownDestinationFor = createMarkdownRouter(MARKDOWN_REWRITES);
