import type { Metadata } from "next";
import { notFound, unstable_rethrow } from "next/navigation";
import {
  LISTING_SECTION_CLASS_NAME,
  ListingCount,
  ProductListing,
} from "@/components/products/ProductListing";
import { JsonLd } from "@/components/seo/JsonLd";
import { routeParams } from "@/i18n/route-params";
import { CATEGORY_PAGE_EXPAND } from "@/lib/data/cached";
import { getCategory, getCategoryProducts } from "@/lib/data/categories";
import { resolveCurrency } from "@/lib/data/markets";
import { getProductFilters } from "@/lib/data/products";
import { generateCategoryMetadata } from "@/lib/metadata/category";
import { buildBreadcrumbJsonLd } from "@/lib/seo";
import { getStoreUrl } from "@/lib/store";
import { parseListingSearchParams } from "@/lib/utils/listing-search-params";
import { redirectToCurrentPermalink } from "@/lib/utils/permalink-redirect";
import { CategoryBanner } from "./CategoryBanner";

/**
 * Lets the browser reuse this page for five minutes, so a signed-in shopper's
 * revisit shows no skeleton (next.config.ts, `cacheLife`). Next.js reads this
 * at build time, so it must be a literal.
 */
export const unstable_dynamicStaleTime = 300;

interface CategoryPageProps {
  params: Promise<{
    country: string;
    locale: string;
    permalink: string[];
  }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: CategoryPageProps): Promise<Metadata> {
  const { country, locale, permalink } = routeParams(await params);
  return generateCategoryMetadata({ country, locale, permalink });
}

export default async function CategoryPage({
  params,
  searchParams,
}: CategoryPageProps) {
  const { country, locale, permalink } = routeParams(await params);
  const rawSearchParams = await searchParams;
  const fullPermalink = permalink.join("/");
  const basePath = `/${country}/${locale}`;

  let category;
  try {
    category = await getCategory(fullPermalink, {
      expand: CATEGORY_PAGE_EXPAND,
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error("Failed to fetch category:", error);
    notFound();
  }

  if (!category) {
    notFound();
  }

  redirectToCurrentPermalink(
    fullPermalink,
    category.permalink,
    `${basePath}/c`,
    rawSearchParams,
  );

  const storeUrl = getStoreUrl();
  const currency = await resolveCurrency(country);
  const listingState = parseListingSearchParams(rawSearchParams);

  // Pre-bind categoryId onto the server action so the client-side
  // InfiniteProductList island gets a single-arg (params) fetcher it can
  // call directly. Inline arrow closures don't serialize across the
  // server→client boundary; `.bind()` on a server action reference does.
  const fetchCategoryProducts = getCategoryProducts.bind(null, category.id);

  return (
    <section className={LISTING_SECTION_CLASS_NAME}>
      {storeUrl && (
        <JsonLd data={buildBreadcrumbJsonLd(category, basePath, storeUrl)} />
      )}

      <CategoryBanner
        category={category}
        basePath={basePath}
        locale={locale}
        count={
          <ListingCount
            state={listingState}
            baseParams={{ in_category: category.id }}
            fetchProducts={fetchCategoryProducts}
            locale={locale as Locale}
          />
        }
      />

      <ProductListing
        state={listingState}
        basePath={basePath}
        currency={currency}
        locale={locale as Locale}
        listId={`category-${category.id}`}
        listName={`Category: ${category.name}`}
        categoryId={category.id}
        baseParams={{ in_category: category.id }}
        fetchProducts={fetchCategoryProducts}
        fetchFilters={getProductFilters}
        storeUrl={storeUrl}
      />
    </section>
  );
}
