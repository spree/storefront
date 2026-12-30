import type { Metadata } from "next";
import { Suspense } from "react";
import { BusinessSection } from "@/components/home/BusinessSection";
import { CollectionCarouselsSection } from "@/components/home/CollectionCarouselsSection";
import { FeaturedCategoriesSection } from "@/components/home/FeaturedCategoriesSection";
import { HeroSection } from "@/components/home/HeroSection";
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
      {store.company_registration && (
        <BusinessSection basePath={basePath} locale={locale} />
      )}
    </div>
  );
}
