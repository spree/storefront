import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CollectionCard } from "@/components/collections/CollectionCard";
import {
  IndexEmptyState,
  IndexPageHeading,
} from "@/components/collections/IndexPageHeading";
import { IndexPagination } from "@/components/collections/IndexPagination";
import { buttonVariants } from "@/components/ui/button";
import { routeParams } from "@/i18n/route-params";
import { storeApiOptions } from "@/lib/codes";
import { COLLECTIONS_PAGE_SIZE } from "@/lib/data/cached";
import { getCollections } from "@/lib/data/collections";
import {
  collectionsIndexPath,
  generateCollectionsMetadata,
} from "@/lib/metadata/collections";
import { PAGE_PARAM, parsePageParam } from "@/lib/utils/pagination";

/**
 * Lets the browser reuse this page for five minutes, so a signed-in shopper's
 * revisit shows no skeleton (next.config.ts, `cacheLife`). Next.js reads this
 * at build time, so it must be a literal.
 */
export const unstable_dynamicStaleTime = 300;

type SearchParams = Record<string, string | string[] | undefined>;

interface CollectionsPageProps {
  params: Promise<{ country: string; locale: string }>;
  searchParams: Promise<SearchParams>;
}

function parsePage(searchParams: SearchParams): number {
  return parsePageParam(searchParams[PAGE_PARAM]);
}

export async function generateMetadata({
  params,
  searchParams,
}: CollectionsPageProps): Promise<Metadata> {
  const [{ country, locale }, rawSearchParams] = await Promise.all([
    params.then(routeParams),
    searchParams,
  ]);
  return generateCollectionsMetadata({
    country,
    locale,
    page: parsePage(rawSearchParams),
  });
}

export default async function CollectionsPage({
  params,
  searchParams,
}: CollectionsPageProps): Promise<React.JSX.Element> {
  const [{ country, locale }, rawSearchParams] = await Promise.all([
    params.then(routeParams),
    searchParams,
  ]);
  const basePath = `/${country}/${locale}`;
  const page = parsePage(rawSearchParams);

  // `position` is the order the merchant arranged collections in.
  const [t, response] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "collections" }),
    getCollections(
      { page, limit: COLLECTIONS_PAGE_SIZE, sort: "position" },
      storeApiOptions({ country, locale }),
    ),
  ]);

  const collections = response.data;
  const { count, pages } = response.meta;
  const pageHref = (target: number): string =>
    `${basePath}${collectionsIndexPath(target)}`;

  return (
    <>
      <IndexPageHeading
        title={t("title")}
        count={count}
        countLabel={t("collectionCount", { count })}
      >
        {t("subtitle")}
      </IndexPageHeading>

      <section className="w-full px-5 pb-16 md:px-8 md:pb-24">
        {collections.length > 0 ? (
          <>
            <ul className="grid grid-cols-1 gap-x-5 gap-y-12 pb-8 sm:grid-cols-2 lg:grid-cols-3">
              {collections.map((collection) => (
                <li key={collection.id} className="flex min-w-0">
                  <CollectionCard
                    collection={collection}
                    basePath={basePath}
                    productCountLabel={t("productCount", {
                      count: collection.products_count,
                    })}
                    viewLabel={t("viewCollection")}
                  />
                </li>
              ))}
            </ul>

            <IndexPagination
              page={page}
              pages={pages}
              href={pageHref}
              label={t("pagination")}
              previousLabel={t("previous")}
              nextLabel={t("next")}
              pageLabel={t("pageOf", { page, pages })}
              rangeLabel={t("collectionCount", { count })}
            />
          </>
        ) : count > 0 ? (
          // Collections exist, but the requested page is past the last one.
          <IndexEmptyState
            title={t("pageOutOfRange", { page })}
            action={
              <Link
                href={pageHref(1)}
                className={buttonVariants({ variant: "secondary" })}
              >
                {t("backToFirstPage")}
              </Link>
            }
          />
        ) : (
          <IndexEmptyState
            title={t("noCollections")}
            description={t("noCollectionsHint")}
          />
        )}
      </section>
    </>
  );
}
