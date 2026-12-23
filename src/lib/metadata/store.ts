import type { LocaleCode, Store } from "@spree/sdk";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getStore, storeSeoTitle } from "@/lib/data/store";
import { SOCIAL_IMAGE_PATH, twitterHandle } from "@/lib/seo";
import { isDemoStore } from "@/lib/spree/config";
import { getStoreUrl } from "@/lib/store";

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

function normalizeOpenGraphLocale(locale: LocaleCode): string {
  const parts = locale.split(/[-_]/);
  if (parts.length < 2) return locale;
  return `${parts[0].toLowerCase()}_${parts[1].toUpperCase()}`;
}

interface StoreMetadataParams {
  locale: LocaleCode;
}

export async function generateStoreMetadata({
  locale,
}: StoreMetadataParams): Promise<Metadata> {
  const store = await getStore(locale);
  const seoTitle = storeSeoTitle(store);
  const storeUrl = getStoreUrl();
  const metaDescription = await storeMetaDescription(store, locale);
  const twitterSite = twitterHandle(store.twitter);

  let metadataBaseSpread: Partial<{ metadataBase: URL }> = {};
  if (storeUrl) {
    try {
      metadataBaseSpread = { metadataBase: new URL(storeUrl) };
    } catch {
      metadataBaseSpread = {};
    }
  }

  return {
    ...metadataBaseSpread,
    title: {
      // A demo store's SEO title sells the demo; other pages end with its name.
      template: `%s | ${isDemoStore() ? store.name : seoTitle}`,
      default: seoTitle,
    },
    description: metaDescription,
    ...(store.meta_keywords ? { keywords: store.meta_keywords } : {}),
    openGraph: {
      siteName: store.name,
      locale: normalizeOpenGraphLocale(locale),
      type: "website",
      images: [SOCIAL_IMAGE_PATH],
    },
    twitter: {
      card: "summary_large_image",
      ...(twitterSite ? { site: twitterSite } : {}),
    },
  };
}
