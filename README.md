# Spree Commerce Storefront

[![MIT License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)

A production-ready, headless ecommerce storefront for [Spree Commerce](https://spreecommerce.org), built with Next.js 16, React 19, and the [Spree REST API](https://spreecommerce.org/docs/api-reference). Open source (MIT) and free to customize.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fspree%2Fstorefront&env=SPREE_API_URL%2CSPREE_PUBLISHABLE_KEY&envDescription=Address+of+your+Spree+server+and+the+publishable+API+key+from+your+Spree+admin&envLink=https%3A%2F%2Fgithub.com%2Fspree%2Fstorefront%2Fblob%2Fmain%2F.env.example&project-name=spree-storefront&repository-name=spree-storefront)

[Live Demo](https://demo.spreecommerce.org) | [Quickstart Docs](https://spreecommerce.org/docs/developer/storefront/nextjs/quickstart) | [TypeScript SDK](https://www.npmjs.com/package/@spree/sdk)

## Why This Storefront

**TypeScript SDK.** [@spree/sdk](https://www.npmjs.com/package/@spree/sdk) is an official typed client for every Store API endpoint (OpenAPI 3.0 documented). Autocomplete and type safety in your editor, no codegen step to maintain.

**DTC and B2B in one store.** Businesses register their company on the storefront, invite colleagues and buy at their own prices, beside the shoppers of the same store. Powered by Spree companies, with prices and products set per company, customer group or [channel](https://spreecommerce.org/docs/developer/core-concepts/channels).

**Multi-region out of the box.** Country, currency, and language switching via URL segments (`/us/en/`, `/de/de/`, `/uk/en/`), powered by [Spree Markets](https://spreecommerce.org/docs/developer/core-concepts/markets). Distinct selling regions bundling geography, currency, and locale in a single store.

**One-page checkout.** Guest and authenticated users, multi-shipment, coupon codes, gift cards, and store credit. Stripe, PayPal, and Adyen via Payment Sessions. Card data never touches your server. [Swap providers](https://spreecommerce.org/docs/developer/core-concepts/payments) easily.

**Transactional emails.** Order confirmation, shipping notification, password reset. Built with react-email, sent via Resend, triggered by Spree webhooks.

**Readable by AI agents.** Shopping agents and AI search read the store without scraping it: `/llms.txt` indexes the shop, every product and category page is also served as Markdown, and pages carry schema.org structured data with prices and stock for each variant. See [AI Agents](#ai-agents).

**MIT licensed.** Open source and free to use.

## Performance

The live demo at [demo.spreecommerce.org](https://demo.spreecommerce.org) scores 98/100 on desktop and 88/100 on mobile for Performance on Google's Lighthouse audit, with five language versions served from the same deployment.

| Lighthouse metric | Mobile | Desktop |
|-------------------|--------|---------|
| Performance | 88 | 98 |
| Accessibility | 100 | 100 |
| Best Practices | 100 | 100 |
| SEO | 100 | 100 |

No external performance plugins. No edge-side rendering hacks. The architecture is Next.js 16 App Router with React 19 Server Components, server-side data fetching via `@spree/sdk`, and Tailwind CSS 4.

[Run the audit yourself on PageSpeed Insights](https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fdemo.spreecommerce.org)

## Features

| Feature | Details |
|---------|---------|
| **Product Catalog** | Browse, search, filter products by categories, and use faceted navigation. Optional [Meilisearch integration](https://spreecommerce.org/docs/integrations/search/meilisearch) available |
| **Product Details** | View product information with variant selection and media |
| **Shopping Cart** | Add, update, and remove items with server-side state |
| **One-page Checkout** | Guest visitors and signed-in users supported, multi-shipments supported natively, Coupon Codes, Gift Cards, Store Credit |
| **Stripe/Adyen/PayPal payments** | native Stripe/Adyen/Paypal payment support with their SDKs, PCI-Compliant, 3DS-Secure, use Credit Cards, Apple Pay, Google Pay, Klarna, Affirm, SEPA, iDEAL, BLIK, Przelewy24 and other local payment methods. Payment fields are styled to match the storefront, and orders show the method a customer paid with, with its logo |
| **Customer Account** | Full account management: Profile management, Order history with detailed order view, Address book (create, edit, delete), Gift Cards and Store Credit, Saved payment methods, Wishlist |
| **Wishlist** | Customers save products from product cards and product pages; guests are asked to sign in or create an account and come back to the product |
| **B2B** | Company registration with approval, a company area in the account (members and roles, address book, tax numbers and exemption certificates, orders), prices per company or customer group, prices hidden until sign-in or approval, order minimums and multiples |
| **Multi-Region Support** | Country, currency, and language switching via URL segments, powered by [Spree Markets](https://spreecommerce.org/docs/developer/core-concepts/markets) |
| **Responsive Design** | Mobile-first Tailwind CSS styling |
| **Google Tag Manager** and **Google Analytics 4 Ecommerce events** | tracking supported natively |
| **Store Policies** | Policy pages fetched from Spree API, with consent checkboxes on registration and guest checkout |
| **SEO-ready** | meta tags, JSON-LD, OpenGraph — all built in |
| **AI agent-ready** | `/llms.txt`, Markdown versions of product and category pages, schema.org JSON-LD with per-variant offers, and in-page tools for browser agents through WebMCP. See [AI Agents](#ai-agents) |
| **Error Tracking** | Sentry integration for both server-side and client-side error monitoring with source maps |

## Technology

| Technology | Role |
|------------|------|
| **Next.js 16** | App Router, Server Actions, Turbopack |
| **React 19** | Latest React with improved Server Components |
| **Tailwind CSS 4** | Utility-first styling |
| [UI SDK](https://github.com/vercel-labs/ui) | Accessible UI primitives (dialogs, menus, selects, popovers) with keyboard, focus and ARIA built in, wrapped in `src/components/ui/` |
| **TypeScript** | Full type safety |
| **Sentry** | Error tracking and performance monitoring with source maps |
| [@spree/sdk](https://spreecommerce.org/docs/developer/sdk/quickstart) | Official Spree Commerce SDK |

## Architecture

This starter follows a **server-first pattern**:

1. **Server-First Architecture** - All API calls happen server-side using Next.js Server Actions
2. **httpOnly Cookies** - Auth tokens and cart tokens are stored securely
3. **No Client-Side API Calls** - The Spree API key is never exposed to the browser
4. **Cache Revalidation** - Uses Next.js cache tags for efficient updates

```
Browser → Server Action → @spree/sdk → Spree API
         (with httpOnly cookies via src/lib/spree helpers)
```

Project structure, the `src/lib/data/` server actions, and the JWT-in-httpOnly-cookie auth flow are covered in the [Architecture guide](https://spreecommerce.org/docs/developer/storefront/nextjs/architecture).

## Getting Started

### Prerequisites

- Node.js 20+ (required for Next.js 16)
- A running Spree Commerce 6.1+

### Installation

**Recommended — scaffold a full project.** [`create-spree-app`](https://spreecommerce.org/docs/developer/create-spree-app/quickstart) sets up a Spree backend, this storefront, and the `spree` CLI together, with the storefront's environment wired to the backend automatically:

```bash
npx create-spree-app my-store
```

The storefront lands in `apps/storefront/`.

**Standalone.** To run the storefront on its own against an existing Spree backend, or to work on this repo directly

1. Install dependencies:

    ```bash
    pnpm install
    ```

2. Copy the environment file and configure:

    ```bash
    cp .env.local.example .env.local
    ```

3. Update `.env.local` with your Spree API credentials:

    ```env
    SPREE_API_URL=http://localhost:3000
    SPREE_PUBLISHABLE_KEY=your_publishable_api_key_here
    ```

> Note: These are server-side only variables (no `NEXT_PUBLIC_` prefix needed).

These two are all you need to boot. Optional variables cover analytics, error tracking, transactional emails, and SEO — see the [Environment Variables reference](https://spreecommerce.org/docs/developer/storefront/nextjs/environment-variables), or copy `.env.example`, which lists them all with inline comments.

### Development

```bash
pnpm run dev
```

Open [http://localhost:3001](http://localhost:3001) in your browser.

#### Working against a local SDK

To develop against unreleased Store API features, point the storefront at a `@spree/sdk` build from a [Spree monorepo](https://github.com/spree/spree) checkout instead of the published package:

```bash
SPREE_SDK_PATH=/path/to/spree/packages/sdk pnpm install --no-frozen-lockfile
```

`.pnpmfile.cjs` redirects the dependency at the local path only when `SPREE_SDK_PATH` is set, so the default install is unaffected and nothing local ever reaches `package.json`. Two things follow from it copying the package rather than symlinking it (this project pins module resolution to its own directory, so a symlink outside it would not resolve): build the SDK first (`pnpm build` in the monorepo), and re-run the install above after each rebuild to pick the new build up. The install also rewrites `pnpm-lock.yaml` with the local path — do not commit that change.

From a Spree monorepo worktree, `pnpm wt:storefront` does all of this for you, including the API URL and publishable key.

#### HTTPS Development (Apple Pay / Google Pay)

Testing Apple Pay / Google Pay locally needs a public HTTPS URL (Stripe verifies the payment method domain from the internet). See [Wallet Payments in Development](https://spreecommerce.org/docs/developer/storefront/nextjs/wallet-payments) for the Cloudflare Tunnel setup.

### Production Build

```bash
pnpm run build
pnpm start
```

### Testing

Unit and integration tests run through Vitest (`pnpm test`); end-to-end tests run through Playwright against a real Spree backend in Docker (`pnpm run e2e:up && pnpm run test:e2e`). See the [Testing guide](https://spreecommerce.org/docs/developer/storefront/nextjs/testing) for the full E2E setup, Stripe test keys, CI, and running against your own backend.

## Multi-Region

Multiple countries, currencies, and languages from one deployment via `/{country}/{locale}` URL segments and edge middleware. See the [Multi-Region guide](https://spreecommerce.org/docs/developer/storefront/nextjs/multi-region).

## Customization

The storefront ships in your project — restyle with Tailwind CSS, swap components in `src/components/` (the UI primitives in `src/components/ui/` are thin wrappers around [UI SDK](https://github.com/vercel-labs/ui) and render no styles of their own), and adjust the server actions in `src/lib/data/`. See the [Customization guide](https://spreecommerce.org/docs/developer/storefront/nextjs/customization).

## Transactional Emails

The storefront can render and send its own order, shipment, and account emails with [react-email](https://react.email) and [Resend](https://resend.com), driven by Spree webhooks. See the [Transactional Emails guide](https://spreecommerce.org/docs/developer/storefront/nextjs/emails).

## Catalog Cache Revalidation

Product lists, search, product pages, collections, category pages and seller profiles are cached for up to 10 minutes, and the category list and store settings for up to an hour. The storefront clears those caches when Spree tells it something changed, through the webhook endpoint at `/api/webhooks/spree`, signed with `SPREE_WEBHOOK_SECRET`.

The easiest way to connect it is **storefront sync**: save the storefront URL in Spree Admin → Settings → Storefront & checkout, and the dashboard creates the endpoint, subscribes it to the events below and shows the sync key to set as `SPREE_WEBHOOK_SECRET`. To set the endpoint up by hand instead, subscribe it to:

- **Products:** `product.created`, `product.updated`, `product.deleted`, `product.activated`, `product.approved`, `product.drafted`, `product.archived`
- **Collections:** `collection.created`, `collection.updated`, `collection.deleted`, `collection.published`, `collection.unpublished`, `product_collection.created`, `product_collection.deleted`
- **Categories:** `category.created`, `category.updated`, `category.deleted`, `category.published`, `category.unpublished`, `product_category.created`, `product_category.deleted`
- **Sellers:** `seller.created`, `seller.updated`, `seller.deleted`, `seller.approved`, `seller.suspended`, `seller.rejected`
- **Store settings:** `store.updated`

You can use the same endpoint as for emails.

## Who Can Browse

Spree decides who may browse a channel and who sees its prices, under the channel's **Storefront access**. The storefront supports every setting and needs no configuration of its own:

- **Public:** everyone browses, sees prices and buys.
- **Prices hidden:** everyone browses; prices and the cart need an account.
- **Login required:** guests get the sign-in page, whatever link they followed, and return to that link once they signed in. They can still create an account, register a company, accept a company invitation, reset their password and read the store's policies (this needs Spree 6.2). The sitemap, `/llms.txt`, search and Markdown pages list no products.
- **Company members only:** everyone browses; prices and checkout need an active company.

A change shows up within a minute or two, without a webhook.

## Sellers

On a marketplace, the storefront can show who sells each product: a directory at `/sellers`, a profile for each seller, "Sold by" on product pages, and links in the menus and search. Turn on **Seller pages** in Spree Admin → Settings → Storefront & checkout (this needs Spree 6.2). It is off by default, and `/sellers` answers 404 while it is off. With a webhook, a change shows up right away. Without one, it usually shows up within a minute or two, once a shopper opens the store or returns to its tab. Requests that don't check the setting themselves, such as search, can keep the old one for up to an hour. See [Running a Marketplace](https://spreecommerce.org/docs/developer/storefront/nextjs/marketplace).

## AI Agents

Shoppers increasingly send an AI agent to look at a shop for them. The storefront gives agents and AI search engines the same catalog a browser gets, in formats that are cheap to read. It works out of the box; set `NEXT_PUBLIC_SITE_URL` so the links it publishes are absolute.

| What | Where | Details |
|------|-------|---------|
| **Store index** | `/llms.txt` | The store's name and description, with links to the home page, products, search, collections, the MCP server and UCP profile, top-level categories, policies and sitemaps. Follows the [llms.txt](https://llmstxt.org) convention |
| **Markdown pages** | Any product or category URL plus `.md`, for example `/us/en/products/trail-tee.md` | Name, brand, price, original price, stock, variants with SKUs, description, categories and images, without page chrome or scripts. Category pages list their subcategories and the first page of products, each linked to its own Markdown page, and say how many products there are in all. The HTML page links to it with `<link rel="alternate" type="text/markdown">` |
| **Structured data** | JSON-LD on every page | schema.org `Product` with its brand (from a product custom field keyed `brand`) and one `Offer` per priced variant (SKU, price, availability), `BreadcrumbList` on product and category pages, `ItemList` on category and collection pages, `WebSite` with a `SearchAction` on the home page, and `Organization` site-wide |
| **Sitemaps and robots** | `/robots.txt`, `/sitemap/*.xml` | Every product, category and collection page in each market, with account, cart and checkout pages kept out of crawling. Allow or block specific crawlers in `src/app/robots.ts` |

Agents see what a guest sees: prices and stock for the country and language in the URL, never a signed-in customer's prices. Store-provided text is escaped in the Markdown pages and in JSON-LD, so a product name or description cannot inject markup. Markdown responses name the HTML page as canonical in a `Link` header, which tells search engines to prefer the HTML page over the Markdown copy.

**Browser agents.** A shopper's own browser agent works in their session, signed in or not. In a browser that supports [WebMCP](https://developer.chrome.com/docs/ai/webmcp), the storefront registers UI SDK's agent tools (`snapshot`, `query` and `act`), so the browser's built-in agent reads and uses the page's controls directly instead of clicking through screenshots. Every control has an accessible name. Actions that spend money or delete data (placing an order, paying, deleting an address, removing a saved card, confirming a request to export or erase personal data) are marked with `data-agent-confirm`, and the agent leaves them to the shopper. In other browsers nothing is registered. The bridge lives in `src/components/agent/`.

**MCP server.** A shopper's AI agent reaches the store's [MCP](https://modelcontextprotocol.io) server at `/mcp` on the storefront's own domain, such as `https://shop.example/mcp`. The storefront serves it with [`@spree/mcp`](https://www.npmjs.com/package/@spree/mcp), which offers the [Universal Commerce Protocol](https://ucp.dev) catalog tools and Spree's read tools over the Store API, so agents never hold a Spree key and never see the API's address. `/.well-known/ucp` serves the store's UCP profile, which names `/mcp`, and `/llms.txt` links both. The routes are `src/app/mcp/route.ts` and `src/app/.well-known/ucp/route.ts`, set up in `src/lib/mcp/store-mcp.ts`.

- It calls the Store API with `SPREE_PUBLISHABLE_KEY`, the key a guest uses on the public storefront, and the agent's IP address in `X-Spree-Buyer-IP`, read as for a shopper (see [Rate Limits per Shopper](#rate-limits-per-shopper)). The key must be a server-side key: otherwise `/mcp` answers `502`, `/.well-known/ucp` answers `404`, and the server log says what to fix.
- It never passes on an `X-Spree-*` header, a cookie or a credential the agent sent.
- Agents are rate limited by the Store API, per call a tool makes. A Store API `429` goes back to the agent with its `Retry-After`, on `/mcp` and on `/.well-known/ucp` alike.
- Every method other than `POST` answers `405`.
- The profile names your storefront URL setting (Settings → Storefront in the Spree dashboard) followed by `/mcp`. Without that setting, `/.well-known/ucp` answers `404`.
- An agent that builds a cart gives the shopper a checkout link to `/cart/resume` on your storefront URL. Opening it only shows the cart, so link previews do not use it up. **Continue to checkout** moves the cart to the shopper's browser and replaces its token, so the link and the agent's copy stop working. Checkout opens in the market the agent built the cart for, whichever country the link opened under. A shopper who already has items in their cart is warned that this cart replaces them. Google Tag Manager, Klaviyo and Vercel Analytics do not load on this page, because its address carries the cart token; they load on the next page. The link needs Spree 6.2 or newer, which can replace a cart's token: on Spree 6.1 the shopper sees the cart but cannot continue. The page is `src/app/[country]/[locale]/(storefront)/cart/resume/page.tsx`, and `agentCheckoutPath` in `src/lib/mcp/store-mcp.ts` names it.

To turn it off, delete `src/app/mcp/`, `src/app/.well-known/ucp/` and the "AI agents" section of `src/lib/llms-txt.ts`.

Working on the storefront with a coding agent? [AGENTS.md](AGENTS.md) holds the project's conventions and the Spree 6 patterns to follow, and `.agents/skills/ui-sdk` links to the UI SDK skill for the installed version (available after `pnpm install`).

## Product Feeds

Google Merchant Center, ChatGPT and similar services read the store's products from a feed file on the storefront's own domain, such as `https://shop.example/us/en/feeds/google.xml` or `https://shop.example/us/en/feeds/openai.jsonl`. Turn a feed on in Spree Admin → Settings → Product feeds, which lists the address of each of its files.

Spree generates the files, and `src/app/[country]/[locale]/feeds/[file]/route.ts` passes them on. `SPREE_PUBLISHABLE_KEY` must be a server-side key: otherwise the address answers `502` and the server log says what to fix. `SPREE_API_URL` must be Spree's final address, because this route does not follow redirects. A file that is not generated yet answers `404`. A CDN in front of the storefront may keep a file for up to 10 minutes. Product feeds need Spree 6.2 or newer.

## Rate Limits per Shopper

Every Store API call leaves from the storefront's server, so Spree would count all shoppers as one visitor. The storefront sends each shopper's IP address with their requests (sign-in, sign-up, password reset, cart, checkout and account), taken from the `x-forwarded-for` header the host's proxy sets. Spree uses it only when `SPREE_PUBLISHABLE_KEY` is a key marked as **Server-side key** in Spree Admin → Settings → API keys. New publishable keys are server-side by default; tick the setting on a key created before Spree 6.1. Run the storefront behind a proxy that sets `x-forwarded-for`, as Vercel and most hosts do. See [Rate Limiting](https://spreecommerce.org/docs/api-reference/store-api/rate-limitting#server-side-storefronts).

## Deployment

Deploy to Vercel, Docker (a multi-stage `Dockerfile` ships at the repo root), or any Node.js host. See the [Deployment guide](https://spreecommerce.org/docs/developer/storefront/nextjs/deployment).

## License

MIT
