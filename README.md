# Next.js Ecommerce Storefront for Spree

[![CI](https://github.com/spree/storefront/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/spree/storefront/actions/workflows/ci.yml)
[![MIT License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)](https://react.dev)
[![Discord](https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white)](https://discord.spreecommerce.org)

A complete, open-source online store built with Next.js 16, React 19, TypeScript and Tailwind CSS 4. Sell to shoppers, to businesses and on a marketplace from one codebase. It runs on [Spree](https://github.com/spree/spree), the open-source headless commerce platform.

**[Live demo](https://demo.spreecommerce.org)** · **[Documentation](https://spreecommerce.org/docs/developer/storefront/nextjs/quickstart)** · **[Spree](https://github.com/spree/spree)** · **[TypeScript SDK](https://spreecommerce.org/docs/developer/sdk/quickstart)** · **[Discord](https://discord.spreecommerce.org)**

[![The storefront's home page, with the store's categories in the header and a large picture of the New Arrivals collection](docs/images/home.webp)](https://demo.spreecommerce.org)

## Quick start

Set up Spree, its admin dashboard and this storefront, already connected to each other:

```bash
npx create-spree-app my-store
```

You need Node.js 22.12 or newer, and Docker. The storefront is in `apps/storefront/`.

Already running Spree? [Connect this storefront to it](#connect-to-an-existing-spree), or deploy it:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fspree%2Fstorefront&env=SPREE_API_URL%2CSPREE_PUBLISHABLE_KEY&envDescription=Address+of+your+Spree+server+and+the+publishable+API+key+from+your+Spree+admin&envLink=https%3A%2F%2Fgithub.com%2Fspree%2Fstorefront%2Fblob%2Fmain%2F.env.example&project-name=spree-storefront&repository-name=spree-storefront)

## Three ways to sell

Use one of these, or all of them in the same store. You turn them on in the Spree dashboard. Some features [need Spree 6.2](#connect-to-an-existing-spree).

| [Sell to shoppers](https://spreecommerce.org/docs/developer/storefront/nextjs/quickstart#what-shoppers-get) | [Sell to businesses](https://spreecommerce.org/docs/developer/storefront/nextjs/b2b) | [Run a marketplace](https://spreecommerce.org/docs/developer/storefront/nextjs/marketplace) |
|---|---|---|
| Search with suggestions and filters | Company sign-up with your approval | Seller directory |
| One-page checkout for guests and customers | Company members, addresses and tax documents | A profile for each seller, with their products and policies |
| Coupon codes, gift cards and store credit | Company prices and quantity discounts | **Sold by** on product pages |
| Order history, ordering again and invoices | Quick order by SKU, or from a pasted list | One cart and one payment for several sellers |
| Wishlist, saved addresses and saved cards | Purchase order numbers and payment by invoice | |
| Delivery or store pickup | Prices, or the whole store, hidden until sign-in | |

<table>
  <tr>
    <td width="50%"><a href="https://spreecommerce.org/docs/developer/storefront/nextjs/b2b"><img src="docs/images/b2b.webp" alt="A product page for a business buyer, with lower prices from 24 and 48 pieces and a minimum order" /></a></td>
    <td width="50%"><a href="https://spreecommerce.org/docs/developer/storefront/nextjs/marketplace"><img src="docs/images/marketplace.webp" alt="The seller directory of a marketplace, with a picture and a short description of each shop" /></a></td>
  </tr>
  <tr>
    <td align="center">Quantity discounts for business buyers</td>
    <td align="center">Seller directory on a marketplace</td>
  </tr>
</table>

## Everything included

- **Payments** - [Stripe](https://spreecommerce.org/docs/integrations/payments/stripe), [Adyen](https://spreecommerce.org/docs/integrations/payments/adyen) and [PayPal](https://spreecommerce.org/docs/integrations/payments/paypal), with cards, Apple Pay, Google Pay, Klarna, iDEAL, BLIK and more. Or [add your own provider](https://spreecommerce.org/docs/developer/how-to/custom-payment-method).
- **Countries, currencies and languages** - Each market has its own address, such as `/us/en` or `/de/de`, with its own prices. English, German, Spanish, French, Dutch and Polish are included. [Multi-region guide](https://spreecommerce.org/docs/developer/storefront/nextjs/multi-region)
- **Shopping with AI assistants** - Assistants can search your catalog, fill a cart and hand it to the shopper, through the store's own [MCP server](https://spreecommerce.org/docs/developer/mcp/store). [More for AI agents](#ai-agents)
- **Search engines** - Sitemaps, structured data, and links between the language versions of a page.
- **Product feeds** - List your products in Google Merchant Center and ChatGPT. [Product feeds guide](https://spreecommerce.org/docs/developer/storefront/product-feeds)
- **Emails** - Order, shipping and account emails in your store's design, built with react-email and sent with Resend. [Emails guide](https://spreecommerce.org/docs/developer/storefront/nextjs/emails)
- **Analytics and monitoring** - Google Tag Manager, Google Analytics 4, Klaviyo, Vercel Analytics and Sentry. [Setup](https://spreecommerce.org/docs/developer/storefront/nextjs/environment-variables)
- **Larger catalogs** - Connect [Meilisearch](https://spreecommerce.org/docs/integrations/search/meilisearch) for faster, typo-tolerant search.

## Fast by default

The [live demo](https://demo.spreecommerce.org) gets these Lighthouse scores. Results vary a little between runs, so [run the test yourself](https://pagespeed.web.dev/analysis?url=https%3A%2F%2Fdemo.spreecommerce.org).

| | Mobile | Desktop |
|---|---|---|
| Performance | 88 | 98 |
| Accessibility | 100 | 100 |
| Best practices | 100 | 100 |
| SEO | 100 | 100 |

## Make it yours

The code lives in your project, so you can change all of it.

- **[Customization](https://spreecommerce.org/docs/developer/storefront/nextjs/customization)** - Colors, fonts and components.
- **[Add a custom feature](https://spreecommerce.org/docs/developer/storefront/nextjs/custom-feature)** - A full example, from the database to the product page.
- **[Architecture](https://spreecommerce.org/docs/developer/storefront/nextjs/architecture)** - Where things are and how data flows.

Pages are rendered on the server, which calls Spree through the typed [`@spree/sdk`](https://spreecommerce.org/docs/developer/sdk/quickstart). The browser never sees your API key, and sign-in tokens stay in cookies that scripts can't read.

```
Browser → Next.js server → @spree/sdk → Spree Store API
```

Working with a coding agent? [AGENTS.md](AGENTS.md) explains the project to it, and the [Spree agent skills](https://spreecommerce.org/docs/developer/agentic/agent-skills) teach it Spree.

## Connect to an existing Spree

You need Node.js 22.12 or newer, [pnpm](https://pnpm.io) and Spree 6.1 or newer. The company area in the account, quantity discounts, seller pages, product feeds, checkout links from AI assistants and signing up in a store that requires sign-in need Spree 6.2.

1. Clone the storefront and install its packages:

    ```bash
    git clone https://github.com/spree/storefront.git
    cd storefront
    pnpm install
    cp .env.local.example .env.local
    ```

2. In `.env.local`, set the address of your Spree and a publishable key from **Settings → API keys** in the dashboard:

    ```env
    SPREE_API_URL=http://localhost:3000
    SPREE_PUBLISHABLE_KEY=your_publishable_api_key_here
    ```

3. Start it, and open [http://localhost:3001](http://localhost:3001):

    ```bash
    pnpm dev
    ```

On your computer, all other settings are optional. See the [environment variables](https://spreecommerce.org/docs/developer/storefront/nextjs/environment-variables).

## Going live

- **[Deployment](https://spreecommerce.org/docs/developer/storefront/nextjs/deployment)** - Vercel, Docker or any Node.js host.
- **[Site address](https://spreecommerce.org/docs/developer/storefront/nextjs/environment-variables)** - Set `NEXT_PUBLIC_SITE_URL` to your storefront's public address before you build. Without it, the sitemap is empty and the storefront cannot send password reset emails. On Vercel, it defaults to your project's production address. For Docker, [add it to the `Dockerfile`](https://spreecommerce.org/docs/developer/storefront/nextjs/deployment#other-build-time-settings) first.
- **[Storefront sync](https://spreecommerce.org/docs/user/settings/storefront#storefront-sync)** - Show changes from the dashboard right away. Without it, they can take up to 10 minutes, or an hour for the category list and store settings.
- **[Server-side key](https://spreecommerce.org/docs/api-reference/store-api/rate-limitting#server-side-storefronts)** - Lets Spree apply its rate limits to each shopper instead of to your whole storefront. Product feeds and the MCP server don't work without it. New publishable keys are server-side. If you host the storefront yourself, run it behind a proxy that sets the `x-forwarded-for` header itself and doesn't keep the value a visitor sends. Vercel and most hosts do this for you.

<details>
<summary>Webhook events to choose when you don't use storefront sync</summary>

<br>

Create an endpoint in Spree for `/api/webhooks/spree` on your storefront, set its secret as `SPREE_WEBHOOK_SECRET`, and subscribe it to these events. Emails can use the same endpoint and have [their own events](https://spreecommerce.org/docs/developer/storefront/nextjs/emails).

- **Products:** `product.created`, `product.updated`, `product.deleted`, `product.activated`, `product.approved`, `product.drafted`, `product.archived`
- **Collections:** `collection.created`, `collection.updated`, `collection.deleted`, `collection.published`, `collection.unpublished`, `product_collection.created`, `product_collection.deleted`
- **Categories:** `category.created`, `category.updated`, `category.deleted`, `category.published`, `category.unpublished`, `product_category.created`, `product_category.deleted`
- **Sellers:** `seller.created`, `seller.updated`, `seller.deleted`, `seller.approved`, `seller.suspended`, `seller.rejected`
- **Store settings:** `store.updated`

</details>

## AI agents

The storefront gives agents and AI search engines the same catalog a shopper sees, in formats they read easily. Three settings complete it: a [server-side key](#going-live) in `SPREE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SITE_URL` for the links it publishes, and the storefront URL under **Settings → Storefront & checkout** in the dashboard, so assistants can find the store and send shoppers to checkout.

- **MCP server** at `/mcp`, with the [Universal Commerce Protocol](https://ucp.dev) catalog tools. [How it works](https://spreecommerce.org/docs/developer/mcp/store)
- **Store index** at `/llms.txt`.
- **Markdown** for every product and category page: add `.md` to its address.
- **Structured data** with the price and stock of each variant.
- **Browser agents** can use the page's controls directly, in browsers that support WebMCP.

Agents that read the store from outside see what a guest sees, never a signed-in customer's prices. A browser agent works in the shopper's own session, so it sees what that shopper sees.

<details>
<summary>What each format contains</summary>

<br>

| What | Where | Details |
|------|-------|---------|
| **Store index** | `/llms.txt` | The store's name and description, with links to the home page, products, search, collections, the MCP server and UCP profile, top-level categories, policies and sitemaps. Follows the [llms.txt](https://llmstxt.org) convention |
| **Markdown pages** | Any product or category URL plus `.md`, for example `/us/en/products/trail-tee.md` | Name, brand, price, original price, stock, variants with SKUs, description, categories and images, without page chrome or scripts. Category pages list their subcategories and the first page of products, each linked to its own Markdown page, and say how many products there are in all. The HTML page links to it with `<link rel="alternate" type="text/markdown">` |
| **Structured data** | JSON-LD on every page | schema.org `Product` with its brand (from a product custom field keyed `brand`) and one `Offer` per priced variant (SKU, price, availability), `BreadcrumbList` on product and category pages, `ItemList` on category and collection pages, `WebSite` with a `SearchAction` on the home page, and `Organization` site-wide |
| **Sitemaps and robots** | `/robots.txt`, `/sitemap/*.xml` | Every product, category and collection page in each market, with account, cart and checkout pages kept out of crawling. Allow or block specific crawlers in `src/app/robots.ts` |

Agents see what a guest sees: prices and stock for the country and language in the URL, never a signed-in customer's prices. Store-provided text is escaped in the Markdown pages and in JSON-LD, so a product name or description cannot inject markup. Markdown responses name the HTML page as canonical in a `Link` header, which tells search engines to prefer the HTML page over the Markdown copy.

**Browser agents.** A shopper's own browser agent works in their session, signed in or not. In a browser that supports [WebMCP](https://developer.chrome.com/docs/ai/webmcp), the storefront registers UI SDK's agent tools (`snapshot`, `query` and `act`), so the browser's built-in agent reads and uses the page's controls directly instead of clicking through screenshots. Every control has an accessible name. Actions that spend money or delete data (placing an order, paying, deleting an address, removing a saved card, confirming a request to export or erase personal data) are marked with `data-agent-confirm`, and the agent leaves them to the shopper. In other browsers nothing is registered. The bridge lives in `src/components/agent/`.

To turn the MCP server off, delete `src/app/mcp/`, `src/app/.well-known/ucp/` and the "AI agents" section of `src/lib/llms-txt.ts`.

</details>

## Contributing

Bug reports, ideas and pull requests are welcome.

- **Found a bug or missing something?** [Open an issue](https://github.com/spree/storefront/issues).
- **Have a question?** Ask on [Discord](https://discord.spreecommerce.org).
- **Want to change the code?** Read [AGENTS.md](AGENTS.md) for the project's conventions, then open a pull request against `main`.

```bash
pnpm test        # unit tests
pnpm check       # formatting and lint
pnpm typecheck   # types
```

End-to-end tests run against a real Spree in Docker. See the [testing guide](https://spreecommerce.org/docs/developer/storefront/nextjs/testing). To try Apple Pay and Google Pay on your computer, see [wallet payments in development](https://spreecommerce.org/docs/developer/storefront/nextjs/wallet-payments).

<details>
<summary>Developing against a local <code>@spree/sdk</code></summary>

<br>

To develop against unreleased Store API features, point the storefront at a `@spree/sdk` build from a [Spree monorepo](https://github.com/spree/spree) checkout instead of the published package:

```bash
SPREE_SDK_PATH=/path/to/spree/packages/sdk pnpm install --no-frozen-lockfile
```

`.pnpmfile.cjs` redirects the dependency at the local path only when `SPREE_SDK_PATH` is set, so the default install is unaffected and nothing local ever reaches `package.json`. Two things follow from it copying the package rather than symlinking it (this project pins module resolution to its own directory, so a symlink outside it would not resolve): build the SDK first (`pnpm build` in the monorepo), and re-run the install above after each rebuild to pick the new build up. The install also rewrites `pnpm-lock.yaml` with the local path — do not commit that change.

From a Spree monorepo worktree, `pnpm wt:storefront` does all of this for you, including the API URL and publishable key.

</details>

If this storefront is useful to you, give it a star. It helps others find it.

## License

[MIT](LICENSE)
