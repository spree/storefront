import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  IndexEmptyState,
  IndexPageHeading,
} from "@/components/collections/IndexPageHeading";
import { IndexPagination } from "@/components/collections/IndexPagination";
import { SellerCard } from "@/components/sellers/SellerCard";
import { buttonVariants } from "@/components/ui/button";
import { routeParams } from "@/i18n/route-params";
import { storeApiOptions } from "@/lib/codes";
import { getSellers } from "@/lib/data/sellers";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { buildCanonicalUrl } from "@/lib/seo";
import { isMarketplaceEnabled } from "@/lib/spree";
import { getStoreUrl } from "@/lib/store";

const PAGE_SIZE = 24;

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

type SearchParams = Record<string, string | string[] | undefined>;

interface SellersPageProps {
  params: Promise<{ country: string; locale: string }>;
  searchParams: Promise<SearchParams>;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parsePage(searchParams: SearchParams): number {
  const page = Number.parseInt(firstParam(searchParams.page) ?? "", 10);
  return Number.isFinite(page) && page > 0 ? page : 1;
}

/** Directory path for a page; page 1 has no query string. */
function directoryPath(page: number): string {
  return page > 1 ? `/sellers?page=${page}` : "/sellers";
}

export async function generateMetadata({
  params,
  searchParams,
}: SellersPageProps): Promise<Metadata> {
  const [{ country, locale }, rawSearchParams] = await Promise.all([
    params.then(routeParams),
    searchParams,
  ]);
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "sellers",
  });
  const title = t("title");
  const description = t("directoryMetaDescription");
  // Each page of the directory is its own canonical URL, so sellers listed
  // only past page 1 stay reachable for crawlers.
  const path = directoryPath(parsePage(rawSearchParams));
  const storeUrl = getStoreUrl();
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(storeUrl, `/${country}/${locale}${path}`)
    : undefined;
  const languages = storeUrl
    ? await buildHreflangLanguages({ storeUrl, country, locale, path })
    : undefined;

  return {
    title,
    description,
    ...(canonicalUrl
      ? {
          alternates: {
            canonical: canonicalUrl,
            ...(languages ? { languages } : {}),
          },
        }
      : {}),
    openGraph: {
      title,
      description,
      ...(canonicalUrl ? { url: canonicalUrl } : {}),
      type: "website",
    },
  };
}

export default async function SellersPage({
  params,
  searchParams,
}: SellersPageProps): Promise<React.JSX.Element> {
  // The layout gates this too, but layout and page render in parallel.
  if (!isMarketplaceEnabled()) notFound();
  const [{ country, locale }, rawSearchParams] = await Promise.all([
    params.then(routeParams),
    searchParams,
  ]);
  const basePath = `/${country}/${locale}`;
  const page = parsePage(rawSearchParams);

  const [t, response] = await Promise.all([
    getTranslations({ locale: locale as Locale, namespace: "sellers" }),
    getSellers(
      { page, limit: PAGE_SIZE, sort: "name" },
      storeApiOptions({ country, locale }),
    ),
  ]);

  const sellers = response.data;
  const { count, pages } = response.meta;
  const pageHref = (target: number): string =>
    `${basePath}${directoryPath(target)}`;

  return (
    <>
      <IndexPageHeading
        title={t("title")}
        count={count}
        countLabel={t("sellerCount", { count })}
      >
        {t("subtitle")}
      </IndexPageHeading>

      <section className="w-full px-5 pb-16 md:px-8 md:pb-24">
        {sellers.length > 0 ? (
          <>
            <ul className="grid grid-cols-1 gap-x-5 gap-y-12 pb-8 sm:grid-cols-2 lg:grid-cols-3">
              {sellers.map((seller) => (
                <li key={seller.id} className="flex min-w-0">
                  <SellerCard
                    seller={seller}
                    basePath={basePath}
                    logoAlt={t("logoAlt", { name: seller.name })}
                    visitShopLabel={t("visitShop")}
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
              rangeLabel={t("sellerCount", { count })}
            />
          </>
        ) : count > 0 ? (
          // Sellers exist, but the requested page is past the last one.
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
            title={t("noSellers")}
            description={t("noSellersHint")}
          />
        )}
      </section>
    </>
  );
}
