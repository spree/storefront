import type { CurrencyCode, LocaleCode } from "@spree/sdk";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ProductShelfSection } from "@/components/home/ProductShelfSection";
import { FeaturedProducts } from "@/components/products/FeaturedProducts";
import { ProductCarouselSkeleton } from "@/components/products/LazyProductCarousel";
import type { RouteCountry } from "@/lib/codes";

interface FeaturedProductsSectionProps {
  basePath: string;
  locale: LocaleCode;
  country: RouteCountry;
  currency?: CurrencyCode;
}

export async function FeaturedProductsSection({
  basePath,
  locale,
  country,
  currency,
}: FeaturedProductsSectionProps) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "home",
  });

  return (
    <ProductShelfSection
      title={t("featuredProducts")}
      viewAllHref={`${basePath}/products`}
      viewAllLabel={t("viewAll")}
    >
      <Suspense fallback={<ProductCarouselSkeleton />}>
        <FeaturedProducts
          basePath={basePath}
          locale={locale}
          country={country}
          currency={currency}
        />
      </Suspense>
    </ProductShelfSection>
  );
}
