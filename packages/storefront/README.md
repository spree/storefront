# @spree/storefront

The core of a Spree storefront, free of any framework: cart, checkout, customer accounts and catalog reads on the Store API, and later session, markets, SEO data and webhook handling, with the request context (tokens, locale) passed in. May not import `react`, `next`, `next-intl` or vendor SDKs.

## Request context

Every function takes a `StorefrontContext` (`@spree/storefront/context`) that the framework builds per request: the surface's Store API client, the shopper's locale and country, the cart id and guest cart token (`spreeToken`), the customer JWT (`token`) and the buyer's IP address. Functions never store tokens. One that creates or adopts a cart returns `tokens: { type: "set", cartId, spreeToken }`, and one that finds the remembered cart gone returns `tokens: { type: "clear" }`; the caller writes that wherever it keeps them, and never sends the guest token to the browser.

## Subpath exports

### `@spree/storefront/context`

`StorefrontContext`, `Surface`, `CartTokenChange`, `withCartTokens`, and `cartTokensOf`: the token change a thrown error carries, such as a cart `addItem` created before the item was refused.

### `@spree/storefront/cart`

The cart, its items, discount codes and gift cards.

### `@spree/storefront/checkout`

Email and addresses, delivery, order fields, the purchase order number, the market, order completion, the express checkout steps, and the rules a checkout page decides from the cart (`missingRequirements`, `requirementsForStep`, `canPlaceOrder`, `requirementMessages`, …).

### `@spree/storefront/payment`

Payment sessions, direct payments, confirming an offsite payment, saved cards, and payment source names and logos.

Every checkout, express checkout and payment write takes the id of the cart the checkout page shows, and writes to that cart rather than the one the context remembers, so the shopper pays for the cart they are looking at.

### `@spree/storefront/addresses`

The customer's address book and the address form helpers.

### `@spree/storefront/purchase`

One view of a completed checkout, whether it produced an order or an order group.

### `@spree/storefront/seo`

Search engine and agent discovery, built from the Store API records a page already fetched. Nothing here fetches.

- JSON-LD: `buildProductJsonLd` (a `ProductGroup` with one `Product` per priced variant), `buildBreadcrumbJsonLd`, `buildItemListJsonLd`, `buildWebSiteJsonLd`, `buildOrganizationJsonLd`, and the helpers they use (`productBrand`, `gtinFromBarcode`, `variantUrl`, `socialProfileUrl`, `twitterHandle`).
- Page metadata: `buildProductMetadata`, `buildCategoryMetadata`, `buildCollectionMetadata`, `buildCollectionsMetadata`, `buildProductsMetadata`, `buildCategoriesMetadata`, `buildHomeMetadata` and `buildStoreMetadata` return `SeoMetadata`, a plain object with the shape of Next.js's `Metadata`. A product's social image goes through your image optimizer when you pass `socialImageUrl`.
- hreflang: `buildLocalizedAlternates` takes the storefront's routes (`HreflangCluster`) and a `resolvePath` lookup, and leaves out languages the Store API only falls back to.
- `buildLlmsTxt` writes `/llms.txt`.

### `@spree/storefront/markdown`

Storefront pages as Markdown for AI agents: `buildProductMarkdown`, `buildCategoryMarkdown`, `buildCollectionMarkdown`, `buildCollectionsIndexMarkdown`, `buildProductListingMarkdown` and `buildPolicyMarkdown`, with the escaping every store-provided string goes through (`inlineText`, `markdownLink`, `codeSpan`, `htmlToMarkdown`). Also the decisions around serving them: `acceptsMarkdown` and `createMarkdownRouter` for content negotiation, `markdownResponseHeaders` for caching, and `classifyAgent` and `formatAgentRequestLog` for the agent traffic log.
