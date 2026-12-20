import type { LocaleCode } from "@spree/sdk";
import { buildHomeMetadata, type SeoMetadata } from "@spree/storefront/seo";
import type { RouteCountry } from "@/lib/codes";
import { getStore, storeSeoTitle } from "@/lib/data/store";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { SOCIAL_IMAGE_PATH, storeMetaDescription } from "@/lib/metadata/store";
import { getStoreUrl } from "@/lib/store";

interface HomeMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
}

export async function generateHomeMetadata({
  country,
  locale,
}: HomeMetadataParams): Promise<SeoMetadata> {
  const store = await getStore(locale);
  const description = await storeMetaDescription(store, locale);
  const storeUrl = getStoreUrl();
  const languages = storeUrl
    ? await buildHreflangLanguages({
        storeUrl,
        country,
        locale,
        path: "",
      })
    : undefined;

  return buildHomeMetadata({
    storeUrl,
    country,
    locale,
    languages,
    seoTitle: storeSeoTitle(store),
    description,
    socialImage: SOCIAL_IMAGE_PATH,
  });
}
