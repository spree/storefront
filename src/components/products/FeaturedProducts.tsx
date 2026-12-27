import type { CurrencyCode, LocaleCode, Product } from "@spree/sdk";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { HomeSectionMessage } from "@/components/home/HomeSectionMessage";
import { ForgetPageOnLeave } from "@/components/navigation/ForgetPageOnLeave";
import { LazyProductCarousel } from "@/components/products/LazyProductCarousel";
import { countryCodeOf, type RouteCountry } from "@/lib/codes";
import {
  PRODUCT_CARD_FIELDS,
  PRODUCT_CARD_SWATCH_EXPAND,
} from "@/lib/data/cached";
import { cachedListProducts } from "@/lib/data/products";
import { getLiveAccessToken } from "@/lib/spree";

/** Two desktop pages of six. */
const FEATURED_PRODUCTS_LIMIT = 12;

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
    const productsResponse = await cachedListProducts(
      {
        limit: FEATURED_PRODUCTS_LIMIT,
        fields: PRODUCT_CARD_FIELDS,
        expand: PRODUCT_CARD_SWATCH_EXPAND,
      },
      { locale, country: countryCodeOf(country) },
      "dtc",
      userToken,
    );
    products = productsResponse.data ?? [];
  } catch (error) {
    unstable_rethrow(error);
    console.error("Home: failed to load featured products", error);
    return (
      <>
        <HomeSectionMessage
          title={t("productsLoadFailed")}
          description={t("productsLoadFailedDescription")}
        />
        <ForgetPageOnLeave />
      </>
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
