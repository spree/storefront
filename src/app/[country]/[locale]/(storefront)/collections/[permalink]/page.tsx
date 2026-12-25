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
 * Lets the browser reuse this page for five minutes, so a signed-in shopper's
 * revisit shows no skeleton (next.config.ts, `cacheLife`). Next.js reads this
 * at build time, so it must be a literal.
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
