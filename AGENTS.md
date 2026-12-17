# Next.js Spree Storefront

Instructions for coding agents working on this storefront. This is the only agent instruction file in the repository. A tool that does not read `AGENTS.md` on its own needs to be pointed at it.

## Project Overview

This is a headless e-commerce storefront built with Next.js 16 and React 19. It talks to a [Spree Commerce](https://spreecommerce.org) 6 backend through the Store API v3, using `@spree/sdk`.

## Spree 6 is not the Spree you remember

Most Spree code online, and in model training data, is for Spree 4 and 5. Spree 6 is fully headless, and much of that code no longer works. Don't write Spree code from memory: copy the patterns in `src/lib/data/` and check the docs below.

| Gone in Spree 6 | Use instead |
| --- | --- |
| `@spree/storefront-api-v2-sdk`, `makeClient`, API v2 (`/api/v2/storefront`) | `@spree/sdk` and `createClient`, on the Store API v3 (`/api/v3/store`) |
| `client.cart.*`, `client.checkout.*`, `client.orders.lineItems.*` | `client.carts.*`: a cart holds checkout until `client.carts.complete` turns it into an order |
| The `orderToken` and `bearerToken` options | `spreeToken` (the guest cart token) and `token` (the customer JWT) |
| `include` / `includes` strings and JSON:API `data.attributes` | `expand: string[]`, and flat objects with fields at the top level |
| `per_page` | `limit` |
| `StoreProduct`, `StoreVariant`, `StoreOrder`, `StoreLineItem`, `StoreImage` types | `Product`, `Variant`, `Order`, `LineItem`, `Media` |
| `product.images`, `image.url` | `product.media`, `product.primary_media`, `product.thumbnail_url`; a `Media` has `original_url`, `large_url`, `small_url`, `mini_url` |
| Numeric ids | Prefixed string ids such as `prod_86Rf07xd4z`. Never cast one to a number |
| Taxons and taxonomies | Categories (`client.categories`) |

Where to look things up:

- https://spreecommerce.org/docs/developer/upgrades/spree-6-vs-older-versions.md — how Spree 6 differs from Spree 4 and 5
- https://spreecommerce.org/docs/llms.txt — the index of every documentation page. Add `.md` to any docs URL to read it as Markdown
- https://spreecommerce.org/docs/developer/sdk/quickstart.md — the Store SDK; carts and checkout are in https://spreecommerce.org/docs/developer/sdk/store/cart-checkout.md
- https://spreecommerce.org/docs/api-reference/store.yaml — the Store API OpenAPI spec
- `node_modules/@spree/sdk/dist/` — the types of the SDK version this project runs. When the docs and the installed types disagree, the installed types win

## Tech Stack

- **Framework:** Next.js 16 (App Router)
- **React:** 19 (with new features like `use()`, Actions, improved Suspense)
- **Styling:** Tailwind CSS
- **API Client:** `@spree/sdk`
- **Language:** TypeScript

## Project Structure

```
src/
├── app/                          # Next.js App Router
│   ├── api/markdown/             # Markdown versions of product and category pages
│   └── [country]/[locale]/       # Internationalized routes
│       ├── (checkout)/           # Checkout route group (minimal layout)
│       ├── (storefront)/         # Storefront route group (full layout)
│       └── (wholesale)/          # Opt-in B2B portal (SPREE_WHOLESALE_CHANNEL)
├── components/                   # Reusable UI components
├── contexts/                     # React Context providers
├── hooks/                        # Shared client hooks
├── i18n/                         # next-intl setup
├── lib/
│   ├── data/                     # Server Actions for data fetching
│   ├── markdown/                 # Markdown pages for agents: rewrites, builders, escaping
│   └── spree/                    # SDK client, cookies, auth refresh, surfaces
├── proxy.ts                      # Country and locale routing
└── types/                        # TypeScript type definitions
```

## React 19 Best Practices

### Avoid Unnecessary useEffect

React 19 provides better patterns for many cases where `useEffect` was previously required. Follow https://react.dev/learn/you-might-not-need-an-effect

#### Don't Use useEffect For:

**1. Transforming data for rendering**
```typescript
// ❌ Bad - useEffect for derived state
const [fullName, setFullName] = useState("");
useEffect(() => {
  setFullName(`${firstName} ${lastName}`);
}, [firstName, lastName]);

// ✅ Good - compute during render
const fullName = `${firstName} ${lastName}`;

// ✅ Good - useMemo for expensive calculations (sort a copy: `sort()` mutates)
const sortedProducts = useMemo(
  () => [...products].sort((a, b) => a.price - b.price),
  [products]
);
```

**2. Resetting state when props change**
```typescript
// ❌ Bad - useEffect to reset state
useEffect(() => {
  setSelectedVariant(null);
}, [productId]);

// ✅ Good - use key to reset component state
<ProductDetails key={productId} product={product} />

// ✅ Good - compute initial state from props. The initializer runs once per
// mount, so pair it with `key` when the state must reset for a new product
const [selectedVariant, setSelectedVariant] = useState(() => {
  return product.default_variant || product.variants[0];
});
```

**3. Fetching data in response to user events**
```typescript
// ❌ Bad - useEffect triggered by state
const [query, setQuery] = useState("");
useEffect(() => {
  fetchResults(query);
}, [query]);

// ✅ Good - fetch in event handler
const handleSearch = async (searchQuery: string) => {
  setQuery(searchQuery);
  const results = await fetchResults(searchQuery);
  setResults(results);
};

// ✅ Better - use Server Actions
const [results, searchAction] = useActionState(searchProducts, []);
```

**4. Initializing the application**
```typescript
// ❌ Bad - useEffect for one-time init
useEffect(() => {
  loadAnalytics();
}, []);

// ✅ Good - module-level initialization
if (typeof window !== "undefined") {
  loadAnalytics();
}

// ✅ Good - when it must wait for the app to mount, guard the effect so it
// runs once per page load. Never initialize during render: it also runs on the server
let didInit = false;
function App() {
  useEffect(() => {
    if (didInit) return;
    didInit = true;
    loadAnalytics();
  }, []);
  return null;
}
```

#### When useEffect IS Appropriate:

- **Synchronizing with external systems** (DOM APIs, third-party widgets, network)
- **Setting up subscriptions** (WebSocket, event listeners)
- **Browser-only effects** (focus management, scroll position)
- **Intersection Observer, Resize Observer**

### Use Server Components by Default

```typescript
// ✅ Good - Server Component (default, no "use client")
// src/app/[country]/[locale]/(storefront)/products/page.tsx
import { getProducts } from "@/lib/data/products";

export default async function ProductsPage() {
  const products = await getProducts();
  return <ProductList products={products} />;
}
```

Only add `"use client"` when you need:
- Event handlers (onClick, onChange, etc.)
- useState, useReducer, useEffect, useContext
- Browser-only APIs
- Custom hooks that use state/effects

### Use Server Actions for Mutations

```typescript
// src/lib/data/cart.ts
"use server";

import { getAccessToken, getCartToken, getClient } from "@/lib/spree";

export async function addToCart(variantId: string, quantity: number) {
  const cart = await getOrCreateCart(); // defined in this file
  const spreeToken = await getCartToken(); // guest cart token
  const token = await getAccessToken(); // customer JWT, when signed in

  return getClient().carts.items.create(
    cart.id,
    { variant_id: variantId, quantity },
    { spreeToken, token },
  );
}
```

```typescript
// src/components/products/AddToCartButton.tsx
"use client";

import { useTransition } from "react";
import { addToCart } from "@/lib/data/cart";

export function AddToCartButton({ variantId }: { variantId: string }) {
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    startTransition(async () => {
      await addToCart(variantId, 1);
    });
  };

  return (
    <button onClick={handleClick} disabled={isPending}>
      {isPending ? "Adding..." : "Add to Cart"}
    </button>
  );
}
```

### Use React 19 `use()` for Promises

```typescript
// ✅ Good - use() with Suspense
import { use, Suspense } from "react";

interface ProductDetailsProps {
  productPromise: Promise<Product>;
}

function ProductDetails({ productPromise }: ProductDetailsProps) {
  const product = use(productPromise);
  return <div>{product.name}</div>;
}

// Parent component
function ProductPage({ id }: { id: string }) {
  const productPromise = getProduct(id); // Don't await here

  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductDetails productPromise={productPromise} />
    </Suspense>
  );
}
```

### Prefer useActionState for Forms

```typescript
// ✅ Good - useActionState for form handling
"use client";

import { useActionState } from "react";
import { updateProfile } from "@/lib/data/customer";

function ProfileForm({ user }: { user: User }) {
  const [state, formAction, isPending] = useActionState(updateProfile, {
    error: null,
    success: false,
  });

  return (
    <form action={formAction}>
      <input name="firstName" defaultValue={user.first_name} />
      <input name="lastName" defaultValue={user.last_name} />
      <button disabled={isPending}>
        {isPending ? "Saving..." : "Save"}
      </button>
      {state.error && <p className="text-red-500">{state.error}</p>}
    </form>
  );
}
```

### Use useOptimistic for Instant UI Updates

```typescript
// ✅ Good - optimistic updates
import { useOptimistic, useTransition } from "react";

interface CartItemProps {
  item: LineItem;
  onUpdate: (id: string, quantity: number) => Promise<void>;
}

function CartItem({ item, onUpdate }: CartItemProps) {
  const [optimisticQuantity, setOptimisticQuantity] = useOptimistic(item.quantity);
  const [, startTransition] = useTransition();

  // An optimistic update only stays visible inside a transition
  const handleQuantityChange = (newQuantity: number) => {
    startTransition(async () => {
      setOptimisticQuantity(newQuantity);
      await onUpdate(item.id, newQuantity);
    });
  };

  return (
    <div>
      <span>{item.name}</span>
      <span>Qty: {optimisticQuantity}</span>
      <button onClick={() => handleQuantityChange(optimisticQuantity + 1)}>+</button>
    </div>
  );
}
```

## Next.js 16 Best Practices

### Use Route Groups for Layouts

```
app/[country]/[locale]/
├── (checkout)/              # Minimal layout for checkout
│   ├── layout.tsx
│   └── checkout/[id]/page.tsx
├── (storefront)/            # Full layout with header/footer
│   ├── layout.tsx
│   ├── page.tsx
│   └── products/
└── layout.tsx               # Shared locale/currency provider
```

### Parallel Data Fetching

```typescript
// ✅ Good - parallel fetches
interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const [product, relatedProducts, reviews] = await Promise.all([
    getProduct(slug),
    getRelatedProducts(slug),
    getProductReviews(slug),
  ]);

  return (
    <>
      <ProductDetails product={product} />
      <RelatedProducts products={relatedProducts} />
      <Reviews reviews={reviews} />
    </>
  );
}
```

### Use Loading UI and Streaming

```typescript
// app/products/loading.tsx
export default function Loading() {
  return <ProductGridSkeleton />;
}

// Or use Suspense boundaries for more granular loading
export default async function Page() {
  return (
    <div>
      <Suspense fallback={<ProductInfoSkeleton />}>
        <ProductInfo />
      </Suspense>
      <Suspense fallback={<ReviewsSkeleton />}>
        <Reviews />
      </Suspense>
    </div>
  );
}
```

### Dynamic Params and generateStaticParams

```typescript
// For static generation with dynamic routes. This runs at build time, with no
// request, so call the client directly: `getProducts()` reads request cookies
export async function generateStaticParams() {
  const { data: products } = await getClient().products.list({ limit: 100 });
  return products.map((product) => ({ slug: product.slug }));
}

// For dynamic rendering when needed
export const dynamic = "force-dynamic";
```

### Metadata API

```typescript
import type { Metadata } from "next";

interface MetadataProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: MetadataProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug, { expand: ["primary_media"] });
  const image =
    product.primary_media?.og_image_url || product.thumbnail_url || null;

  return {
    title: product.meta_title || product.name,
    description: product.meta_description,
    openGraph: {
      images: image ? [image] : [],
    },
  };
}
```

### Structured Data for Search Engines and Agents

JSON-LD builders live in `src/lib/seo.ts` and render through `src/components/seo/JsonLd.tsx`; `/llms.txt` is built by `src/lib/llms-txt.ts`. Fill a property only from a field the Store API returns. Never emit placeholder or guessed values, such as a GTIN or rating the API does not provide. A product's brand comes from its `brand` custom field through `productBrand`, and is left out when that field is missing or not plain text.

Product and category pages also answer as Markdown at their URL plus `.md`. `MARKDOWN_REWRITES` in `src/lib/markdown/rewrites.ts`, loaded by `next.config.ts`, sends those URLs to the route handlers under `src/app/api/markdown/`; the proxy does not run for them, so the handlers read the country and language from the URL, not from cookies, and check them against the Markets as the layout does. They call the same cached data functions as the page. Pass every store-provided string through the escaping helpers in `src/lib/markdown/text.ts`.

## Spree SDK Usage

### Server-Side Data Fetching

```typescript
// src/lib/data/products.ts
"use server";

import type { ProductListParams } from "@spree/sdk";
import { getClient, getLocaleOptions } from "@/lib/spree";

export async function getProducts(params?: ProductListParams) {
  const options = await getLocaleOptions(); // { locale, country }

  return getClient().products.list(
    { limit: 12, expand: ["default_variant"], ...params },
    options,
  );
}
```

`getClient()` is synchronous and returns the storefront client. Code shared with the wholesale portal takes a `surface` argument and calls `getClientForSurface(surface)` instead. List calls return `{ data, meta }`.

### Authentication Pattern

```typescript
// src/lib/data/customer.ts
"use server";

import { getClient } from "@/lib/spree";

export async function login(email: string, password: string) {
  const { token, refresh_token, user } = await getClient().auth.login({
    email,
    password,
  });

  await finalizeAuth(token, refresh_token);

  return user;
}
```

`finalizeAuth`, in the same file, is shared by login, registration and password reset. It stores the JWT in the httpOnly `_spree_jwt` cookie (7 days) and the refresh token in `_spree_refresh_token` (30 days), attaches the guest cart to the customer with `client.carts.associate`, and invalidates the `customer` and `cart` cache tags. A new sign-in path must call it too, or the guest cart is lost.

Never read or write these cookies directly. Use the helpers in `src/lib/spree/cookies.ts` (`getAccessToken`, `setAccessToken`, `clearAccessToken`), and wrap calls that need a signed-in customer in `withAuthRefresh` from `src/lib/spree/auth-helpers.ts`, which renews an expired JWT with the refresh token.

Read-only requests whose answer depends on the buyer (product lists and pages, filters, search, category, collection and seller listings) send `getLiveAccessToken()` instead. The Store API narrows them to the customer's catalogs (company, then customer group, then the channel default) and prices them for the customer. It returns the JWT only while it is live and `undefined` otherwise, so a guest or an expired token reads as a guest. These reads render in Server Components, which can't refresh the token, and an expired one would fail the page with a 401. Pass the token to the `"use cache"` function as an argument, so each customer gets their own cache entry and all guests share one.

### Cart Token Management

A guest cart is identified by its id and its token. Both live in httpOnly cookies for 30 days: `_spree_cart_token` and `_spree_cart_token_id`. The wholesale portal keeps its own pair, so a customer can hold both carts at once.

```typescript
import { getCartOptions, getClient, requireCartId, setCartCookies } from "@/lib/spree";

// Create a cart and remember it
const cart = await getClient().carts.create();
await setCartCookies(cart.id, cart.token);

// Later calls send the cart token as `spreeToken`, plus the customer JWT when signed in
const cartId = await requireCartId();
const options = await getCartOptions(); // { spreeToken, token }
await getClient().carts.items.update(cartId, lineItemId, { quantity: 2 }, options);
```

## State Management

### Use Context Sparingly

Only use Context for truly global state that many components need:
- `CartContext` - Cart state and actions
- `AuthContext` - Authentication state
- `StoreContext` - Current store, locale, currency

For component-local state, prefer:
1. `useState` for simple state
2. URL search params for filter/sort state (shareable, bookmarkable)
3. Server state via Server Components

### URL State for Filters

```typescript
// ✅ Good - filters in URL
"use client";

import { useSearchParams, useRouter } from "next/navigation";

function ProductFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const updateFilter = (key: string, value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    router.push(`?${params.toString()}`);
  };

  return (
    <select
      value={searchParams.get("sort") || ""}
      onChange={(e) => updateFilter("sort", e.target.value)}
    >
      <option value="">Default</option>
      <option value="price-asc">Price: Low to High</option>
      <option value="price-desc">Price: High to Low</option>
    </select>
  );
}
```

## TypeScript

### Use SDK Types

```typescript
import type {
  Cart,
  LineItem,
  Media,
  Order,
  PaginatedResponse,
  Product,
  Variant,
} from "@spree/sdk";

interface ProductCardProps {
  product: Product;
  basePath: string;
}
```

### Strict Type Checking

The project uses strict TypeScript. Always:
- Define explicit return types for functions
- Use `satisfies` for type checking object literals
- Avoid `any`, use `unknown` if type is truly unknown

## Performance

### Image Optimization

```typescript
import Image from "next/image";

import type { Media } from "@spree/sdk";

interface ProductImageProps {
  media: Media;
}

function ProductImage({ media }: ProductImageProps) {
  const src = media.large_url || media.original_url;
  if (!src) return null;

  return (
    <Image
      src={src}
      alt={media.alt || ""}
      width={800}
      height={800}
      className="object-cover"
      priority={false}
    />
  );
}
```

### Lazy Loading Components

```typescript
import dynamic from "next/dynamic";

const ProductReviews = dynamic(
  () => import("./ProductReviews"),
  { loading: () => <ReviewsSkeleton /> }
);
```

## Testing

- Use Playwright for E2E tests
- Use React Testing Library for component tests
- Test Server Actions independently

## Code Style

- Use functional components only
- Prefer named exports for components
- Use absolute imports (`@/components/...`)
- Follow Tailwind CSS conventions for styling
- Keep components small and focused

## Code Quality with Biome

This project uses [Biome](https://biomejs.dev/) for linting and formatting (not ESLint).

### Available Commands

```bash
# Lint the codebase
pnpm run lint

# Format all files
pnpm run format

# Run both lint and format checks
pnpm run check
```

Always use `pnpm run check` before committing changes and fix any issues with `pnpm run format`.

### Configuration

Biome is configured in `biome.json` using default formatting rules:

- **Formatter:** 2-space indentation, double quotes, semicolons
- **Linter:** Recommended rules with project-specific adjustments

### Template Literals

```typescript
// ✅ Good - use template literals for string interpolation
const message = `Hello, ${name}!`;
const path = `${basePath}/products/${slug}`;

// ❌ Bad - string concatenation
const message = "Hello, " + name + "!";
const path = basePath + "/products/" + slug;
```

### Unused Variables

Biome warns about unused variables and imports. Remove them or prefix with underscore if intentionally unused:

```typescript
// ✅ Good - remove unused imports
import { useState } from "react";

// ✅ Good - prefix intentionally unused params
const handleClick = (_event: MouseEvent) => {
  // event not needed but required by type
};

// ❌ Bad - unused import
import { useState, useEffect } from "react"; // useEffect not used
```

## Dependency Security

Fix `pnpm audit` findings by refreshing the lockfile, not by adding overrides:

1. Run `pnpm update` (or `pnpm update <pkg>`) first. Transitive dependencies only move when the lockfile is refreshed — Dependabot's grouped PRs bump direct dependencies and leave them behind.
2. Add an entry under `overrides:` in `pnpm-workspace.yaml` only when a parent's version range actually excludes the patched release (pnpm 12 ignores the `pnpm` field of `package.json`, so `pnpm.overrides` there has no effect). Scope it to that parent (`'@sentry/bundler-plugin-core>glob': ^x.y.z`), never a blanket `glob: ...`, which forces one major version on every consumer.
3. Remove the override once the parent ships a fixed range.

Don't use `pnpm audit --fix` — it writes blanket, unscoped overrides.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
