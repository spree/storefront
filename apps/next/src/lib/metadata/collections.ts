import type { LocaleCode } from "@spree/sdk";
import {
  buildCollectionsMetadata,
  collectionsIndexPath,
  type SeoMetadata,
} from "@spree/storefront/seo";
import { getTranslations } from "next-intl/server";
import type { RouteCountry } from "@/lib/codes";
import { buildHreflangLanguages } from "@/lib/metadata/alternates";
import { getStoreUrl } from "@/lib/store";

export { collectionsIndexPath } from "@spree/storefront/seo";

interface CollectionsMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
  page: number;
}

export async function generateCollectionsMetadata({
  country,
  locale,
  page,
}: CollectionsMetadataParams): Promise<SeoMetadata> {
  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "collections",
  });
  const storeUrl = getStoreUrl();
  const languages = storeUrl
    ? await buildHreflangLanguages({
        storeUrl,
        country,
        locale,
        path: collectionsIndexPath(page),
      })
    : undefined;

  return buildCollectionsMetadata({
    storeUrl,
    country,
    locale,
    languages,
    page,
    title: t("title"),
    description: t("directoryMetaDescription"),
  });
}
