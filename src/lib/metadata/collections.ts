import type { LocaleCode } from "@spree/sdk";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { RouteCountry } from "@/lib/codes";
import { markdownUrl } from "@/lib/markdown/rewrites";
import {
  buildHreflangLanguages,
  localizedPageUrl,
} from "@/lib/metadata/alternates";
import { buildCanonicalUrl } from "@/lib/seo";
import { getStoreUrl } from "@/lib/store";
import { pagedUrl } from "@/lib/utils/pagination";

interface CollectionsMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
  page: number;
}

/** Index path for a page; page 1 has no query string. */
export function collectionsIndexPath(page: number): string {
  return pagedUrl("/collections", page);
}

export async function generateCollectionsMetadata({
  country,
  locale,
  page,
}: CollectionsMetadataParams): Promise<Metadata> {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "collections",
  });
  const title = t("title");
  const description = t("directoryMetaDescription");
  // Each page is its own canonical URL, so collections listed only past
  // page 1 stay reachable for crawlers.
  const path = collectionsIndexPath(page);
  const storeUrl = getStoreUrl();
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(storeUrl, `/${country}/${locale}${path}`)
    : undefined;
  const languages = storeUrl
    ? await buildHreflangLanguages({ storeUrl, country, locale, path })
    : undefined;

  return {
    title,
    description,
    ...(storeUrl && canonicalUrl
      ? {
          alternates: {
            canonical: canonicalUrl,
            ...(languages ? { languages } : {}),
            types: {
              // The Markdown version of this same page of the index.
              "text/markdown": pagedUrl(
                markdownUrl(
                  localizedPageUrl(storeUrl, country, locale, "/collections"),
                ),
                page,
              ),
            },
          },
        }
      : {}),
    openGraph: {
      title,
      description,
      ...(canonicalUrl ? { url: canonicalUrl } : {}),
      type: "website",
    },
  };
}
