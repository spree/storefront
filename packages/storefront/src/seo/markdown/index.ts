// @spree/storefront/markdown: storefront pages as Markdown for AI agents,
// built from Store API records, with the decisions around serving them:
// content negotiation, caching, and the agent traffic log. Every store
// provided string goes through the escaping in `text.ts`.

export {
  type AgentFamily,
  type AgentKind,
  type AgentMatch,
  classifyAgent,
} from "./agents";
export {
  buildCollectionMarkdown,
  buildCollectionsIndexMarkdown,
} from "./collections";
export {
  type ListedProduct,
  type ListingNoun,
  type ListingPagination,
  listingPageLines,
  PRODUCT_NOUN,
  productListLine,
} from "./listing";
export {
  acceptsMarkdown,
  compileRewriteSource,
  createMarkdownRouter,
  type MarkdownRewrite,
  type MarkdownVia,
} from "./negotiation";
export {
  buildCategoryMarkdown,
  buildProductMarkdown,
  type MarkdownPageContext,
} from "./pages";
export { buildPolicyMarkdown } from "./policies";
export {
  buildProductListingMarkdown,
  type ProductListing,
} from "./products-listing";
export {
  AGENT_DOCUMENT_CACHE_CONTROL,
  MARKDOWN_CONTENT_TYPE,
  MARKDOWN_RETRY_AFTER_SECONDS,
  markdownCacheControl,
  markdownNotFoundBody,
  markdownResponseHeaders,
  markdownUnavailableBody,
} from "./response";
export {
  codeSpan,
  escapeLinkUrl,
  htmlToMarkdown,
  inlineText,
  isSafeUrl,
  markdownLink,
  plainTextToMarkdown,
} from "./text";
export {
  type AgentDocumentVia,
  type AgentRequest,
  formatAgentRequestLog,
  logAgentRequest,
} from "./traffic";
export { markdownUrl } from "./url";
