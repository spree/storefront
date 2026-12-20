// @spree/storefront/seo: search engine and agent discovery for a storefront,
// built from Store API records. Every builder takes the records the page
// already fetched and returns plain data: JSON-LD objects, page metadata
// shaped like Next.js's `Metadata`, and the `/llms.txt` document.

export {
  customFieldText,
  initialVariant,
  strikethroughAmount,
} from "./catalog";
export {
  buildBreadcrumbJsonLd,
  buildItemListJsonLd,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildWebSiteJsonLd,
  gtinFromBarcode,
  isOnOffer,
  productBrand,
  socialProfileUrl,
  twitterHandle,
  VARIANT_SEARCH_PARAM,
  variantOptionsText,
  variantUrl,
} from "./json-ld";
export { buildLlmsTxt, type LlmsTxtData, type LlmsTxtMarket } from "./llms-txt";
export {
  buildLocalizedAlternates,
  type HreflangCluster,
  type HreflangTarget,
  hreflangTargetKey,
  type LocalizedAlternates,
  type LocalizedAlternatesParams,
  type LocalizedResourcePath,
  translationFingerprint,
} from "./metadata/alternates";
export {
  buildCategoriesMetadata,
  buildCategoryMetadata,
  buildCollectionMetadata,
  buildCollectionsMetadata,
  buildHomeMetadata,
  buildProductMetadata,
  buildProductsMetadata,
  buildStoreMetadata,
  categoryTranslationFingerprint,
  collectionsIndexPath,
  collectionTranslationFingerprint,
  type ListingPageLocation,
  type PageLocation,
  type ProductPageLocation,
  productTranslationFingerprint,
  type ResourcePageLocation,
} from "./metadata/pages";
export type { SeoImage, SeoMetadata } from "./metadata/types";
export {
  buildCanonicalUrl,
  ensureProtocol,
  localizedPageUrl,
  PAGE_PARAM,
  pagedUrl,
  SEARCH_QUERY_PARAM,
  stripHtml,
  withLocalePrefix,
} from "./url";
