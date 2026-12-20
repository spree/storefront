import type { LocaleCode } from "@spree/sdk";
import {
  buildCollectionMetadata,
  collectionTranslationFingerprint,
  type SeoMetadata,
} from "@spree/storefront/seo";
import { getTranslations } from "next-intl/server";
import { countryCodeOf, type RouteCountry } from "@/lib/codes";
import { cachedGetCollection } from "@/lib/data/collections";
import { buildLocalizedAlternates } from "@/lib/metadata/alternates";
import { getStoreUrl } from "@/lib/store";

export interface CollectionMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
  permalink: string;
}

export async function generateCollectionMetadata({
  country,
  locale,
  permalink,
}: CollectionMetadataParams): Promise<SeoMetadata> {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "collections",
  });
  const collection = await cachedGetCollection(permalink, {
    locale,
    country: countryCodeOf(country),
  });
  if (!collection) return { title: t("collectionNotFound") };

  // Permalinks are translatable, so each locale's alternate is resolved from
  // that locale's own record, and only genuinely translated ones are listed.
  const storeUrl = getStoreUrl();
  const alternates = storeUrl
    ? await buildLocalizedAlternates({
        storeUrl,
        country,
        locale,
        path: `/collections/${collection.permalink}`,
        currentResourceFingerprint:
          collectionTranslationFingerprint(collection),
        resolvePath: async (target) => {
          const localized = await cachedGetCollection(collection.id, {
            locale: target.locale,
            country: countryCodeOf(target.country),
          });
          if (!localized) return null;
          return {
            path: `/collections/${localized.permalink}`,
            fingerprint: collectionTranslationFingerprint(localized),
          };
        },
      })
    : undefined;

  return buildCollectionMetadata(collection, {
    storeUrl,
    country,
    locale,
    alternates,
    fallbackDescription: t("metaDescription", { name: collection.name }),
  });
}
