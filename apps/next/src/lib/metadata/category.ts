import type { LocaleCode } from "@spree/sdk";
import {
  buildCategoryMetadata,
  categoryTranslationFingerprint,
  type SeoMetadata,
} from "@spree/storefront/seo";
import { unstable_rethrow } from "next/navigation";
import { countryCodeOf, type RouteCountry } from "@/lib/codes";
import { CATEGORY_PAGE_EXPAND, getCachedCategory } from "@/lib/data/cached";
import { cachedGetCategory } from "@/lib/data/categories";
import { buildLocalizedAlternates } from "@/lib/metadata/alternates";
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
}: CategoryMetadataParams): Promise<SeoMetadata> {
  const fullPermalink = permalink.join("/");

  let category;
  try {
    category = await getCachedCategory(fullPermalink, CATEGORY_PAGE_EXPAND);
  } catch (error) {
    unstable_rethrow(error);
    return { title: "Category Not Found" };
  }

  const storeUrl = getStoreUrl();
  const alternates = storeUrl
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

  return buildCategoryMetadata(category, {
    storeUrl,
    country,
    locale,
    alternates,
  });
}
