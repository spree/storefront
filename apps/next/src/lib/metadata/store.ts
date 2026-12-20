import type { LocaleCode, Store } from "@spree/sdk";
import {
  buildStoreMetadata,
  type SeoMetadata,
  twitterHandle,
} from "@spree/storefront/seo";
import { getTranslations } from "next-intl/server";
import { getStore, storeSeoTitle } from "@/lib/data/store";
import { getStoreUrl } from "@/lib/store";

/**
 * Default social image path (stored in public/).
 * Replace public/social-image.webp with your own 1200x630 OG image.
 */
export const SOCIAL_IMAGE_PATH = "/social-image.webp";

/**
 * The store's meta description from the Store API, falling back to the
 * storefront's translated tagline so pages always carry a description.
 */
export async function storeMetaDescription(
  store: Store,
  locale: LocaleCode,
): Promise<string> {
  if (store.meta_description) return store.meta_description;
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "footer",
  });
  return t("description");
}

interface StoreMetadataParams {
  locale: LocaleCode;
}

export async function generateStoreMetadata({
  locale,
}: StoreMetadataParams): Promise<SeoMetadata> {
  const store = await getStore(locale);

  return buildStoreMetadata(store, {
    storeUrl: getStoreUrl(),
    locale,
    seoTitle: storeSeoTitle(store),
    description: await storeMetaDescription(store, locale),
    socialImage: SOCIAL_IMAGE_PATH,
    twitterSite: twitterHandle(store.twitter),
  });
}
