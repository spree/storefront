import type { CurrencyCode, LocaleCode, Product } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { HomeSectionMessage } from "@/components/home/HomeSectionMessage";
import { LazyProductCarousel } from "@/components/products/LazyProductCarousel";
import type { RouteCountry } from "@/lib/codes";
import { loadFeaturedProducts } from "@/lib/data/home";
import { getLiveAccessToken } from "@/lib/spree";

interface FeaturedProductsProps {
  basePath: string;
  locale: LocaleCode;
  country: RouteCountry;
  currency?: CurrencyCode;
}

export async function FeaturedProducts({
  basePath,
  locale,
  country,
  currency,
}: FeaturedProductsProps) {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "home",
  });

  let products: Product[];
  try {
    const userToken = await getLiveAccessToken();
    products = await loadFeaturedProducts({ country, locale }, userToken);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Home: failed to load featured products", error);
    return (
      <HomeSectionMessage
        title={t("productsLoadFailed")}
        description={t("productsLoadFailedDescription")}
      />
    );
  }

  if (products.length === 0) {
    return (
      <HomeSectionMessage
        title={t("noProducts")}
        description={t("noProductsDescription")}
      />
    );
  }

  return (
    <LazyProductCarousel
      products={products}
      basePath={basePath}
      currency={currency}
    />
  );
}
