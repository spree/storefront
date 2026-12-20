import type { LocaleCode } from "@spree/sdk";
import {
  buildCategoriesMetadata,
  type SeoMetadata,
} from "@spree/storefront/seo";
import type { RouteCountry } from "@/lib/codes";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { getStoreUrl } from "@/lib/store";

interface CategoriesMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
}

export async function generateCategoriesMetadata({
  country,
  locale,
}: CategoriesMetadataParams): Promise<SeoMetadata> {
  const storeUrl = getStoreUrl();
  const languages = storeUrl
    ? await buildHreflangLanguages({
        storeUrl,
        country,
        locale,
        path: "/c",
      })
    : undefined;

  return buildCategoriesMetadata({ storeUrl, country, locale, languages });
}
