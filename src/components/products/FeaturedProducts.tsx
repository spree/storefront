import type { CurrencyCode, LocaleCode } from "@spree/sdk";
import { LazyProductCarousel } from "@/components/products/LazyProductCarousel";
import { countryCodeOf, type RouteCountry } from "@/lib/codes";
import { PRODUCT_CARD_FIELDS } from "@/lib/data/cached";
import { cachedListProducts } from "@/lib/data/products";
import { getCatalogAccessToken } from "@/lib/spree";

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
  const userToken = await getCatalogAccessToken();
  const productsResponse = await cachedListProducts(
    { limit: 8, fields: PRODUCT_CARD_FIELDS },
    { locale, country: countryCodeOf(country) },
    "dtc",
    userToken,
  );

  return (
    <LazyProductCarousel
      products={productsResponse.data ?? []}
      basePath={basePath}
      currency={currency}
    />
  );
}
