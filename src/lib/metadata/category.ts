import type { LocaleCode } from "@spree/sdk";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { countryCodeOf, type RouteCountry } from "@/lib/codes";
import { CATEGORY_PAGE_EXPAND, getCachedCategory } from "@/lib/data/cached";
import { cachedGetCategory } from "@/lib/data/categories";
import { markdownUrl } from "@/lib/markdown/rewrites";
import {
  buildLocalizedAlternates,
  localizedPageUrl,
  translationFingerprint,
} from "@/lib/metadata/alternates";
import { getStoreUrl } from "@/lib/store";

export interface CategoryMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
  permalink: string[];
}

export async function generateCategoryMetadata({
  country,
  locale,
  permalink,
}: CategoryMetadataParams): Promise<Metadata> {
  const fullPermalink = permalink.join("/");

  let category;
  try {
    category = await getCachedCategory(fullPermalink, CATEGORY_PAGE_EXPAND);
  } catch (error) {
    unstable_rethrow(error);
    return { title: "Category Not Found" };
  }

  const title = category.meta_title || category.name;
  const description =
    category.meta_description ||
    category.description ||
    `Browse ${category.name} products.`;

  const storeUrl = getStoreUrl();
  const localizedAlternates = storeUrl
    ? await buildLocalizedAlternates({
        storeUrl,
        country,
        locale,
        path: `/c/${category.permalink}`,
        currentResourceFingerprint: categoryTranslationFingerprint(category),
        resolvePath: async (target) => {
          const localizedCategory = await cachedGetCategory(
            category.id,
            undefined,
            { locale: target.locale, country: countryCodeOf(target.country) },
          );
          return {
            path: `/c/${localizedCategory.permalink}`,
            fingerprint: categoryTranslationFingerprint(localizedCategory),
          };
        },
      })
    : undefined;

  return {
    title,
    description,
    ...(category.meta_keywords ? { keywords: category.meta_keywords } : {}),
    ...(localizedAlternates && storeUrl
      ? {
          alternates: {
            canonical: localizedAlternates.canonical,
            languages: localizedAlternates.languages,
            types: {
              "text/markdown": markdownUrl(
                localizedPageUrl(
                  storeUrl,
                  country,
                  locale,
                  `/c/${category.permalink}`,
                ),
              ),
            },
          },
        }
      : {}),
    openGraph: {
      title,
      description,
      ...(localizedAlternates ? { url: localizedAlternates.canonical } : {}),
      type: "website",
      ...(category.image_url
        ? { images: [{ url: category.image_url, alt: category.name }] }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(category.image_url ? { images: [category.image_url] } : {}),
    },
  };
}

function categoryTranslationFingerprint(category: {
  name: string;
  permalink: string;
  description: string;
  description_html: string;
  meta_title: string | null;
  meta_description: string | null;
  meta_keywords: string | null;
}): string {
  return translationFingerprint(
    category.name,
    category.permalink,
    category.description,
    category.description_html,
    category.meta_title,
    category.meta_description,
    category.meta_keywords,
  );
}
