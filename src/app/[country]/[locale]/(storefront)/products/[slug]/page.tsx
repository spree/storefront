import type { Category } from "@spree/sdk";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { IntentLink } from "@/components/navigation/IntentLink";
import { JsonLd } from "@/components/seo/JsonLd";
import { routeParams } from "@/i18n/route-params";
import {
  getCachedProduct,
  MARKETPLACE_PRODUCT_PAGE_EXPAND,
  PRODUCT_PAGE_EXPAND,
} from "@/lib/data/cached";
import { generateProductMetadata } from "@/lib/metadata/product";
import {
  buildBreadcrumbJsonLd,
  buildCanonicalUrl,
  buildProductJsonLd,
} from "@/lib/seo";
import { isMarketplaceEnabled } from "@/lib/spree";
import { getStoreUrl } from "@/lib/store";
import { cn } from "@/lib/utils";
import { initialVariant } from "@/lib/utils/price";
import { ProductDetails } from "./ProductDetails";
import { RelatedProducts } from "./RelatedProducts";

/**
 * Keep this page's dynamic payload in the client router cache for five
 * minutes, the client stale window of the `catalog` and `tenMinutes` cache
 * profiles (next.config.ts). Without it Next.js reuses nothing from a dynamic
 * page (`staleTimes.dynamic` is 0), so every revisit fetched the page again
 * behind its loading skeleton. A Server Action that calls updateTag or
 * changes a cookie (cart, wishlist, sign-in, account) clears the client
 * cache, and back/forward navigation reuses the cached page whatever its
 * age. Webhook expiry can't reach the client cache, so a browser that
 * already shows the page sees a webhook's change only after a reload or a
 * link visit past the five minutes (README, Catalog Cache Revalidation).
 * Must be a literal: Next.js reads it at build time.
 */
export const unstable_dynamicStaleTime = 300;

interface ProductPageProps {
  params: Promise<{
    country: string;
    locale: string;
    slug: string;
  }>;
  searchParams: Promise<{
    category_id?: string;
    /** A variant id to preselect, from a variant link (`variantUrl`). */
    variant?: string | string[];
  }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { country, locale, slug } = routeParams(await params);
  return generateProductMetadata({ country, locale, slug });
}

function findBreadcrumbCategory(
  categories: Category[],
  categoryId?: string,
): Category | undefined {
  if (categories.length === 0) return undefined;
  if (categoryId) {
    const match = categories.find((c) => c.id === categoryId);
    if (match) return match;
  }
  return categories[0];
}

async function ProductBreadcrumbs({
  basePath,
  category,
  locale,
}: {
  basePath: string;
  category: Category | undefined;
  locale: string;
}) {
  const [tn, tp] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "navigation" }),
    getTranslations({ locale: locale as Locale, namespace: "products" }),
  ]);
  // Home, then the category trail from the root down; a product in no
  // category falls back to the full listing.
  const items = [
    { id: "home", name: tn("home"), href: basePath },
    ...(category
      ? [...(category.ancestors ?? []), category].map((c) => ({
          id: c.id,
          name: c.name,
          href: `${basePath}/c/${c.permalink}`,
        }))
      : [
          {
            id: "products",
            name: tp("allProducts"),
            href: `${basePath}/products`,
          },
        ]),
  ];

  return (
    <nav
      aria-label={tn("breadcrumb")}
      className="text-body font-light text-muted-foreground"
    >
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {items.map((item, index) => (
          <li
            className={index > 0 ? "flex items-center gap-1.5" : undefined}
            key={item.id}
          >
            {index > 0 && <span aria-hidden="true">/</span>}
            <IntentLink
              href={item.href}
              className={cn(
                "transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground",
                index === items.length - 1 && "text-foreground",
              )}
            >
              {item.name}
            </IntentLink>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export default async function ProductPage({
  params,
  searchParams,
}: ProductPageProps) {
  const { country, locale, slug } = routeParams(await params);
  const { category_id, variant } = await searchParams;
  const basePath = `/${country}/${locale}`;
  const marketplaceEnabled = isMarketplaceEnabled();

  let product;
  try {
    product = await getCachedProduct(
      slug,
      marketplaceEnabled
        ? MARKETPLACE_PRODUCT_PAGE_EXPAND
        : PRODUCT_PAGE_EXPAND,
    );
  } catch (error) {
    unstable_rethrow(error);
    notFound();
  }

  const storeUrl = getStoreUrl();
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(
        storeUrl,
        `/${country}/${locale}/products/${product.slug}`,
      )
    : undefined;

  const breadcrumbCategory = findBreadcrumbCategory(
    product.categories || [],
    category_id,
  );

  // A `?variant=` link preselects that variant, even out of stock, so the
  // page matches the variant's JSON-LD; an unknown id falls back to the
  // variant the page shows by default.
  const requestedVariantId = typeof variant === "string" ? variant : null;
  const preselected = initialVariant(product, requestedVariantId);

  // The client component needs only the seller's name and slug; leaving the
  // expanded record on the product would serialize all of it to the browser.
  const { seller, ...clientProduct } = product;

  return (
    <>
      {canonicalUrl && (
        <JsonLd data={buildProductJsonLd(product, canonicalUrl)} />
      )}
      {breadcrumbCategory && storeUrl && (
        <JsonLd
          data={buildBreadcrumbJsonLd(breadcrumbCategory, basePath, storeUrl, {
            name: product.name,
            slug: product.slug,
          })}
        />
      )}
      <ProductDetails
        // A link to another variant starts afresh. Keyed on the link, not the
        // resolved variant, so a refresh after a stock change keeps the
        // shopper's selection and does not count a second view.
        key={requestedVariantId ?? undefined}
        product={clientProduct}
        initialVariantId={preselected?.id}
        basePath={basePath}
        seller={seller ? { name: seller.name, slug: seller.slug } : null}
        breadcrumbs={
          <ProductBreadcrumbs
            basePath={basePath}
            category={breadcrumbCategory}
            locale={locale}
          />
        }
        relatedProducts={
          breadcrumbCategory ? (
            <Suspense fallback={null}>
              <RelatedProducts
                basePath={basePath}
                categoryId={breadcrumbCategory.id}
                locale={locale}
                productId={product.id}
              />
            </Suspense>
          ) : null
        }
      />
    </>
  );
}
