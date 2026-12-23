import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CollectionHeader } from "@/components/collections/CollectionHeader";
import {
  LISTING_SECTION_CLASS_NAME,
  ListingCount,
  ProductListing,
} from "@/components/products/ProductListing";
import { routeParams } from "@/i18n/route-params";
import { storeApiOptions } from "@/lib/codes";
import {
  getCollection,
  getCollectionFilters,
  getCollectionProducts,
} from "@/lib/data/collections";
import { resolveCurrency } from "@/lib/data/markets";
import { generateCollectionMetadata } from "@/lib/metadata/collection";
import { getStoreUrl } from "@/lib/store";
import { parseListingSearchParams } from "@/lib/utils/listing-search-params";
import { redirectToCurrentPermalink } from "@/lib/utils/permalink-redirect";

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

interface CollectionPageProps {
  params: Promise<{ country: string; locale: string; permalink: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const { country, locale, permalink } = routeParams(await params);
  return generateCollectionMetadata({ country, locale, permalink });
}

export default async function CollectionPage({
  params,
  searchParams,
}: CollectionPageProps): Promise<React.JSX.Element> {
  const { country, locale, permalink } = routeParams(await params);
  const [rawSearchParams, collection, currency, t] = await Promise.all([
    searchParams,
    getCollection(permalink, storeApiOptions({ country, locale })),
    resolveCurrency(country),
    getTranslations({ locale: locale as Locale, namespace: "collections" }),
  ]);

  // The 404 status comes from the proxy's existence check; this is the
  // fallback for a collection that disappears between that check and the
  // render.
  if (!collection) notFound();

  const basePath = `/${country}/${locale}`;
  redirectToCurrentPermalink(
    permalink,
    collection.permalink,
    `${basePath}/collections`,
    rawSearchParams,
  );
  const listingState = parseListingSearchParams(rawSearchParams);

  // Pre-bind the collection ID so the client InfiniteProductList island gets
  // a single-arg fetcher; `.bind()` on a server action serializes across the
  // server→client boundary where an inline closure would not.
  const fetchCollectionProducts = getCollectionProducts.bind(
    null,
    collection.id,
  );
  const fetchCollectionFilters = getCollectionFilters.bind(null, collection.id);

  return (
    <section className={LISTING_SECTION_CLASS_NAME}>
      <CollectionHeader
        collection={collection}
        basePath={basePath}
        locale={locale as Locale}
        count={
          <ListingCount
            state={listingState}
            fetchProducts={fetchCollectionProducts}
            locale={locale as Locale}
          />
        }
      />

      <ProductListing
        state={listingState}
        basePath={basePath}
        currency={currency}
        locale={locale as Locale}
        listId={`collection-${collection.id}`}
        listName={`Collection: ${collection.name}`}
        fetchProducts={fetchCollectionProducts}
        fetchFilters={fetchCollectionFilters}
        emptyMessage={t("noProducts")}
        storeUrl={getStoreUrl()}
      />
    </section>
  );
}
