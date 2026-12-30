import type { LocaleCode } from "@spree/sdk";
import type { Metadata } from "next";
import type { RouteCountry } from "@/lib/codes";
import { getStore, storeSeoTitle } from "@/lib/data/store";
import { markdownUrl } from "@/lib/markdown/rewrites";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { storeMetaDescription } from "@/lib/metadata/store";
import { buildCanonicalUrl, SOCIAL_IMAGE_PATH } from "@/lib/seo";
import { getStoreUrl } from "@/lib/store";

interface HomeMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
}

export async function generateHomeMetadata({
  country,
  locale,
}: HomeMetadataParams): Promise<Metadata> {
  const store = await getStore(locale);
  const seoTitle = storeSeoTitle(store);
  const description = await storeMetaDescription(store, locale);
  const storeUrl = getStoreUrl();
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(storeUrl, `/${country}/${locale}`)
    : undefined;
  const languages = storeUrl
    ? await buildHreflangLanguages({
        storeUrl,
        country,
        locale,
        path: "",
      })
    : undefined;

  return {
    title: { absolute: seoTitle },
    description,
    ...(canonicalUrl
      ? {
          alternates: {
            canonical: canonicalUrl,
            ...(languages ? { languages } : {}),
            types: { "text/markdown": markdownUrl(canonicalUrl) },
          },
        }
      : {}),
    openGraph: {
      title: seoTitle,
      description,
      ...(canonicalUrl ? { url: canonicalUrl } : {}),
      type: "website",
      images: [SOCIAL_IMAGE_PATH],
    },
  };
}
