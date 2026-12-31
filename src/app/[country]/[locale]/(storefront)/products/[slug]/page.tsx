import type { Category, Product } from "@spree/sdk";
import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { IntentLink } from "@/components/navigation/IntentLink";
import { JsonLd } from "@/components/seo/JsonLd";
import { routeParams } from "@/i18n/route-params";
import { soleBuyingCompany } from "@/lib/companies";
import {
  getCachedProduct,
  MARKETPLACE_PRODUCT_PAGE_EXPAND,
  PRICE_BREAKS_EXPAND,
  PRODUCT_PAGE_EXPAND,
} from "@/lib/data/cached";
import { getCompanyMemberships } from "@/lib/data/companies";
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
import { type ProductCategoryContent, ProductDetails } from "./ProductDetails";
import { RelatedProducts } from "./RelatedProducts";

interface ProductPageProps {
  params: Promise<{
    country: string;
    locale: string;
    slug: string;
  }>;
  searchParams: Promise<{
    /** The breadcrumb category, from links made before product URLs were clean. */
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

/**
 * How many of the product's other categories the page prepares breadcrumbs
 * and related products for, so a product card listed in one of them opens
 * the page in that category. Each costs a related products request.
 */
const MAX_CATEGORY_ALTERNATIVES = 3;

/**
 * The company the product's price breaks are for: the only one the customer has.
 * Asked only when there are breaks, so nobody else waits for it.
 */
async function priceBreaksCompanyId(
  product: Pick<Product, "default_variant" | "variants">,
): Promise<string | null> {
  const hasBreaks = [product.default_variant, ...(product.variants ?? [])].some(
    (variant) => variant?.price_breaks?.length,
  );
  if (!hasBreaks) return null;
  const memberships = await getCompanyMemberships();
  return memberships.success
    ? (soleBuyingCompany(memberships.data)?.id ?? null)
    : null;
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
    product = await getCachedProduct(slug, [
      ...(marketplaceEnabled
        ? MARKETPLACE_PRODUCT_PAGE_EXPAND
        : PRODUCT_PAGE_EXPAND),
      ...PRICE_BREAKS_EXPAND,
    ]);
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

  const categoryAlternatives = Object.fromEntries(
    (product.categories || [])
      .filter((category) => category.id !== breadcrumbCategory?.id)
      .slice(0, MAX_CATEGORY_ALTERNATIVES)
      .map((category): [string, ProductCategoryContent] => [
        category.id,
        {
          breadcrumbs: (
            <ProductBreadcrumbs
              basePath={basePath}
              category={category}
              locale={locale}
            />
          ),
          relatedProducts: (
            <Suspense fallback={null}>
              <RelatedProducts
                basePath={basePath}
                categoryId={category.id}
                locale={locale}
                productId={product.id}
              />
            </Suspense>
          ),
        },
      ]),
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
        priceBreaksCompanyId={await priceBreaksCompanyId(product)}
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
        categoryAlternatives={categoryAlternatives}
      />
    </>
  );
}
