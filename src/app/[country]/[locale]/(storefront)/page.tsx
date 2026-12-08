import type { Metadata } from "next";
import { Suspense } from "react";
import { CollectionCarouselsSection } from "@/components/home/CollectionCarouselsSection";
import { HeroSection } from "@/components/home/HeroSection";
import { WholesaleSection } from "@/components/home/WholesaleSection";
import { ProductCarouselSkeleton } from "@/components/products/LazyProductCarousel";
import { JsonLd } from "@/components/seo/JsonLd";
import { routeParams } from "@/i18n/route-params";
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
  const [currency, store] = await Promise.all([
    resolveCurrency(country),
    getStore(locale),
  ]);

  return (
    <div>
      {/* No id means getStore fell back to a placeholder name. */}
      {storeUrl && store.id && (
        <JsonLd data={buildWebSiteJsonLd(store, basePath, storeUrl)} />
      )}
      <HeroSection basePath={basePath} locale={locale} />
      <Suspense
        fallback={
          <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-16">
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
      <WholesaleSection basePath={basePath} locale={locale} />
    </div>
  );
}
