import type { Metadata } from "next";
import { Suspense } from "react";
import { CollectionCarouselsSection } from "@/components/home/CollectionCarouselsSection";
import { FeaturedCategoriesSection } from "@/components/home/FeaturedCategoriesSection";
import { HeroSection } from "@/components/home/HeroSection";
import { WholesaleSection } from "@/components/home/WholesaleSection";
import { ProductCarouselSkeleton } from "@/components/products/LazyProductCarousel";
import { JsonLd } from "@/components/seo/JsonLd";
import { routeParams } from "@/i18n/route-params";
import { storeApiOptions } from "@/lib/codes";
import { getHeroCollection } from "@/lib/data/collections";
import { resolveCurrency } from "@/lib/data/markets";
import { getStore } from "@/lib/data/store";
import { generateHomeMetadata } from "@/lib/metadata/home";
import { buildWebSiteJsonLd } from "@/lib/seo";
import { getStoreUrl } from "@/lib/store";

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

interface HomePageProps {
  params: Promise<{
    country: string;
    locale: string;
  }>;
}

export async function generateMetadata({
  params,
}: HomePageProps): Promise<Metadata> {
  const { country, locale } = routeParams(await params);
  return generateHomeMetadata({ country, locale });
}

export default async function HomePage({ params }: HomePageProps) {
  const { country, locale } = routeParams(await params);
  const basePath = `/${country}/${locale}`;
  const storeUrl = getStoreUrl();
  const [currency, store, heroCollection] = await Promise.all([
    resolveCurrency(country),
    getStore(locale),
    getHeroCollection(storeApiOptions({ country, locale })),
  ]);

  return (
    <div>
      {/* No id means getStore fell back to a placeholder name. */}
      {storeUrl && store.id && (
        <JsonLd data={buildWebSiteJsonLd(store, basePath, storeUrl)} />
      )}
      <HeroSection
        basePath={basePath}
        locale={locale}
        collection={heroCollection}
      />
      <Suspense
        fallback={
          <div className="py-16 md:py-24">
            <ProductCarouselSkeleton />
          </div>
        }
      >
        <CollectionCarouselsSection
          basePath={basePath}
          locale={locale}
          country={country}
          currency={currency}
        />
      </Suspense>
      <Suspense>
        <FeaturedCategoriesSection
          basePath={basePath}
          locale={locale}
          country={country}
        />
      </Suspense>
      <WholesaleSection basePath={basePath} locale={locale} />
    </div>
  );
}
