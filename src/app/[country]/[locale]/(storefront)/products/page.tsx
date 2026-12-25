import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import {
  LISTING_SECTION_CLASS_NAME,
  ListingCount,
  ListingHeader,
  ProductListing,
} from "@/components/products/ProductListing";
import { routeParams } from "@/i18n/route-params";
import { resolveCurrency } from "@/lib/data/markets";
import { getProductFilters, getProducts } from "@/lib/data/products";
import { generateProductsMetadata } from "@/lib/metadata/products";
import { parseListingSearchParams } from "@/lib/utils/listing-search-params";

/**
 * Lets the browser reuse this page for five minutes, so a signed-in shopper's
 * revisit shows no skeleton (next.config.ts, `cacheLife`). Next.js reads this
 * at build time, so it must be a literal.
 */
export const unstable_dynamicStaleTime = 300;

interface ProductsPageProps {
  params: Promise<{
    country: string;
    locale: string;
  }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: ProductsPageProps): Promise<Metadata> {
  const { country, locale } = routeParams(await params);
  return generateProductsMetadata({ country, locale });
}

export default async function ProductsPage({
  params,
  searchParams,
}: ProductsPageProps) {
  const { country, locale } = routeParams(await params);
  const rawSearchParams = await searchParams;
  const basePath = `/${country}/${locale}`;
  const currency = await resolveCurrency(country);

  const listingState = parseListingSearchParams(rawSearchParams);
  const query = listingState.query;

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "products",
  });

  const listId = query ? "search-results" : "all-products";
  const listName = query ? "Search Results" : "All Products";

  return (
    <section className={LISTING_SECTION_CLASS_NAME}>
      <ListingHeader
        title={query ? t("searchResultsFor", { query }) : t("allProducts")}
        description={query ? undefined : t("browseCollection")}
        count={
          <ListingCount
            state={listingState}
            fetchProducts={getProducts}
            locale={locale as Locale}
          />
        }
        className="mb-4 md:mb-6"
      />

      <ProductListing
        state={listingState}
        basePath={basePath}
        currency={currency}
        locale={locale as Locale}
        listId={listId}
        listName={listName}
        fetchProducts={getProducts}
        fetchFilters={getProductFilters}
        emptyMessage={
          query ? t("noMatchingProducts", { query }) : t("tryAdjustingFilters")
        }
      />
    </section>
  );
}
