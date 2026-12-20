import type { LocaleCode } from "@spree/sdk";
import { buildProductsMetadata, type SeoMetadata } from "@spree/storefront/seo";
import type { RouteCountry } from "@/lib/codes";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { getStoreUrl } from "@/lib/store";

interface ProductsMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
}

export async function generateProductsMetadata({
  country,
  locale,
}: ProductsMetadataParams): Promise<SeoMetadata> {
  const storeUrl = getStoreUrl();
  const languages = storeUrl
    ? await buildHreflangLanguages({
        storeUrl,
        country,
        locale,
        path: "/products",
      })
    : undefined;

  return buildProductsMetadata({ storeUrl, country, locale, languages });
}
