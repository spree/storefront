# @spree/storefront

The core of a Spree storefront, free of any framework: cart, checkout, customer accounts and catalog reads on the Store API, and later session, markets, SEO data and webhook handling, with the request context (tokens, locale) passed in. May not import `react`, `next`, `next-intl` or vendor SDKs.

## Subpath exports

### `@spree/storefront/seo`

Search engine and agent discovery, built from the Store API records a page already fetched. Nothing here fetches.

- JSON-LD: `buildProductJsonLd` (a `ProductGroup` with one `Product` per priced variant), `buildBreadcrumbJsonLd`, `buildItemListJsonLd`, `buildWebSiteJsonLd`, `buildOrganizationJsonLd`, and the helpers they use (`productBrand`, `gtinFromBarcode`, `variantUrl`, `socialProfileUrl`, `twitterHandle`).
- Page metadata: `buildProductMetadata`, `buildCategoryMetadata`, `buildCollectionMetadata`, `buildCollectionsMetadata`, `buildProductsMetadata`, `buildCategoriesMetadata`, `buildHomeMetadata` and `buildStoreMetadata` return `SeoMetadata`, a plain object with the shape of Next.js's `Metadata`. A product's social image goes through your image optimizer when you pass `socialImageUrl`.
- hreflang: `buildLocalizedAlternates` takes the storefront's routes (`HreflangCluster`) and a `resolvePath` lookup, and leaves out languages the Store API only falls back to.
- `buildLlmsTxt` writes `/llms.txt`.

### `@spree/storefront/markdown`

Storefront pages as Markdown for AI agents: `buildProductMarkdown`, `buildCategoryMarkdown`, `buildCollectionMarkdown`, `buildCollectionsIndexMarkdown`, `buildProductListingMarkdown` and `buildPolicyMarkdown`, with the escaping every store-provided string goes through (`inlineText`, `markdownLink`, `codeSpan`, `htmlToMarkdown`). Also the decisions around serving them: `acceptsMarkdown` and `createMarkdownRouter` for content negotiation, `markdownResponseHeaders` for caching, and `classifyAgent` and `formatAgentRequestLog` for the agent traffic log.
