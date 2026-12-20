import type { Category, Collection, Product, Store } from "@spree/sdk";
import { markdownUrl } from "../markdown/url";
import {
  buildCanonicalUrl,
  localizedPageUrl,
  pagedUrl,
  stripHtml,
} from "../url";
import { type LocalizedAlternates, translationFingerprint } from "./alternates";
import type { SeoMetadata } from "./types";

/** Where a page is: its store URL (when configured), country and language. */
export interface PageLocation {
  /** The storefront's own URL. Without it, no URL is put in the metadata. */
  storeUrl?: string;
  country: string;
  locale: string;
}

/** A resource page's location and its alternates in other languages. */
export interface ResourcePageLocation extends PageLocation {
  /** From `buildLocalizedAlternates`; present only with `storeUrl`. */
  alternates?: LocalizedAlternates;
}

/** A product page's location, and how its social image is served. */
export interface ProductPageLocation extends ResourcePageLocation {
  /**
   * The URL crawlers fetch the product's social image from, such as the
   * storefront's image optimizer resizing it to 1200 pixels wide. Without it
   * the image's own URL is used.
   */
  socialImageUrl?: (src: string) => string;
}

/** A listing page's location and its hreflang links. */
export interface ListingPageLocation extends PageLocation {
  /** From `buildLocalizedAlternates(…).languages`. */
  languages?: Record<string, string>;
}

/** The fields of a product that differ between its translations. */
export function productTranslationFingerprint(product: {
  name: string;
  slug: string;
  description: string | null;
  description_html: string | null;
  meta_title: string | null;
  meta_description: string | null;
  meta_keywords: string | null;
}): string {
  return translationFingerprint(
    product.name,
    product.slug,
    product.description,
    product.description_html,
    product.meta_title,
    product.meta_description,
    product.meta_keywords,
  );
}

/** The fields of a category that differ between its translations. */
export function categoryTranslationFingerprint(category: {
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

/** The fields of a collection that differ between its translations. */
export function collectionTranslationFingerprint(
  collection: Pick<
    Collection,
    | "name"
    | "permalink"
    | "description"
    | "description_html"
    | "meta_title"
    | "meta_description"
    | "meta_keywords"
  >,
): string {
  return translationFingerprint(
    collection.name,
    collection.permalink,
    collection.description,
    collection.description_html,
    collection.meta_title,
    collection.meta_description,
    collection.meta_keywords,
  );
}

/**
 * The canonical, hreflang and Markdown links of a resource page, or nothing
 * without a store URL.
 */
function resourceAlternates(
  { storeUrl, country, locale, alternates }: ResourcePageLocation,
  path: string,
): Pick<SeoMetadata, "alternates"> {
  if (!alternates || !storeUrl) return {};
  return {
    alternates: {
      canonical: alternates.canonical,
      languages: alternates.languages,
      types: {
        "text/markdown": markdownUrl(
          localizedPageUrl(storeUrl, country, locale, path),
        ),
      },
    },
  };
}

/**
 * A product page's metadata. Its social image goes through
 * `location.socialImageUrl` when given, which then also states the size of an
 * Open Graph image (1200 by 630).
 */
export function buildProductMetadata(
  product: Pick<
    Product,
    | "name"
    | "slug"
    | "description"
    | "meta_title"
    | "meta_description"
    | "meta_keywords"
    | "primary_media"
    | "thumbnail_url"
    | "price"
  >,
  location: ProductPageLocation,
): SeoMetadata {
  const { alternates, socialImageUrl } = location;
  const title = product.meta_title || product.name;
  const description = product.meta_description
    ? product.meta_description
    : product.description
      ? stripHtml(product.description).slice(0, 160)
      : `Shop ${product.name}`;

  const primaryMedia = product.primary_media;
  const ogSrc =
    primaryMedia?.og_image_url ||
    primaryMedia?.original_url ||
    product.thumbnail_url ||
    null;
  const ogImage =
    ogSrc && socialImageUrl
      ? {
          url: socialImageUrl(ogSrc),
          ...(primaryMedia?.og_image_url ? { width: 1200, height: 630 } : {}),
          alt: primaryMedia?.alt || product.name,
        }
      : ogSrc
        ? { url: ogSrc, alt: primaryMedia?.alt || product.name }
        : null;

  return {
    title,
    description,
    ...(product.meta_keywords ? { keywords: product.meta_keywords } : {}),
    ...resourceAlternates(location, `/products/${product.slug}`),
    openGraph: {
      title,
      description,
      ...(alternates ? { url: alternates.canonical } : {}),
      type: "website",
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    other: {
      ...(product.price?.amount
        ? { "product:price:amount": product.price.amount }
        : {}),
      ...(product.price?.currency
        ? { "product:price:currency": product.price.currency }
        : {}),
    },
  };
}

/** A category page's metadata. */
export function buildCategoryMetadata(
  category: Pick<
    Category,
    | "name"
    | "permalink"
    | "description"
    | "meta_title"
    | "meta_description"
    | "meta_keywords"
    | "image_url"
  >,
  location: ResourcePageLocation,
): SeoMetadata {
  const title = category.meta_title || category.name;
  const description =
    category.meta_description ||
    category.description ||
    `Browse ${category.name} products.`;

  return {
    title,
    description,
    ...(category.meta_keywords ? { keywords: category.meta_keywords } : {}),
    ...resourceAlternates(location, `/c/${category.permalink}`),
    openGraph: {
      title,
      description,
      ...(location.alternates ? { url: location.alternates.canonical } : {}),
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

/**
 * A collection page's metadata. `fallbackDescription` is used when the
 * collection has neither a meta description nor a description, translated
 * by the storefront.
 */
export function buildCollectionMetadata(
  collection: Pick<
    Collection,
    | "name"
    | "permalink"
    | "description"
    | "meta_title"
    | "meta_description"
    | "meta_keywords"
    | "image_url"
    | "image_alt"
  >,
  location: ResourcePageLocation & { fallbackDescription: string },
): SeoMetadata {
  const title = collection.meta_title || collection.name;
  const description =
    collection.meta_description ||
    collection.description?.slice(0, 160) ||
    location.fallbackDescription;
  const image = collection.image_url;

  return {
    title,
    description,
    ...(collection.meta_keywords ? { keywords: collection.meta_keywords } : {}),
    ...resourceAlternates(location, `/collections/${collection.permalink}`),
    openGraph: {
      title,
      description,
      ...(location.alternates ? { url: location.alternates.canonical } : {}),
      type: "website",
      ...(image
        ? {
            images: [
              { url: image, alt: collection.image_alt || collection.name },
            ],
          }
        : {}),
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  };
}

/** The collections index path for a page; page 1 has no query string. */
export function collectionsIndexPath(page: number): string {
  return pagedUrl("/collections", page);
}

/**
 * One page of the collections index. Each page is its own canonical URL, so
 * collections listed only past page 1 stay reachable for crawlers. The title
 * and description are the storefront's translated text.
 */
export function buildCollectionsMetadata({
  storeUrl,
  country,
  locale,
  languages,
  page,
  title,
  description,
}: ListingPageLocation & {
  page: number;
  title: string;
  description: string;
}): SeoMetadata {
  const path = collectionsIndexPath(page);
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(storeUrl, `/${country}/${locale}${path}`)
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

/**
 * A listing page with fixed text: its canonical and hreflang links, and its
 * Markdown version when it has one.
 */
function listingMetadata(
  { storeUrl, country, locale, languages }: ListingPageLocation,
  {
    path,
    title,
    description,
    markdown,
  }: { path: string; title: string; description: string; markdown: boolean },
): SeoMetadata {
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(storeUrl, `/${country}/${locale}${path}`)
    : undefined;

  return {
    title,
    description,
    ...(canonicalUrl
      ? {
          alternates: {
            canonical: canonicalUrl,
            ...(languages ? { languages } : {}),
            ...(markdown
              ? { types: { "text/markdown": markdownUrl(canonicalUrl) } }
              : {}),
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

/** The product listing's metadata, with its Markdown version. */
export function buildProductsMetadata(
  location: ListingPageLocation,
): SeoMetadata {
  return listingMetadata(location, {
    path: "/products",
    title: "Products",
    description: "Browse our full collection of products.",
    markdown: true,
  });
}

/** The categories index's metadata. */
export function buildCategoriesMetadata(
  location: ListingPageLocation,
): SeoMetadata {
  return listingMetadata(location, {
    path: "/c",
    title: "Categories",
    description: "Browse all product categories.",
    markdown: false,
  });
}

/**
 * The home page's metadata. `seoTitle` is the store's SEO title, used
 * whole rather than in the title template, and `description` its meta
 * description; `socialImage` is the storefront's default social image.
 */
export function buildHomeMetadata({
  storeUrl,
  country,
  locale,
  languages,
  seoTitle,
  description,
  socialImage,
}: ListingPageLocation & {
  seoTitle: string;
  description: string;
  socialImage: string;
}): SeoMetadata {
  const canonicalUrl = storeUrl
    ? buildCanonicalUrl(storeUrl, `/${country}/${locale}`)
    : undefined;

  return {
    title: { absolute: seoTitle },
    description,
    ...(canonicalUrl
      ? {
          alternates: {
            canonical: canonicalUrl,
            ...(languages ? { languages } : {}),
          },
        }
      : {}),
    openGraph: {
      title: seoTitle,
      description,
      ...(canonicalUrl ? { url: canonicalUrl } : {}),
      type: "website",
      images: [socialImage],
    },
  };
}

/** `en-US` (or `en_US`) as Open Graph spells it, `en_US`. */
function openGraphLocale(locale: string): string {
  const parts = locale.split(/[-_]/);
  if (parts.length < 2) return locale;
  return `${parts[0].toLowerCase()}_${parts[1].toUpperCase()}`;
}

/**
 * The metadata every page inherits: the title template, the store's
 * description and keywords, its name and social image for Open Graph, and its
 * X account. `twitterSite` comes from `twitterHandle(store.twitter)`.
 */
export function buildStoreMetadata(
  store: Pick<Store, "name" | "meta_keywords">,
  {
    storeUrl,
    locale,
    seoTitle,
    description,
    socialImage,
    twitterSite,
  }: {
    storeUrl?: string;
    locale: string;
    seoTitle: string;
    description: string;
    socialImage: string;
    twitterSite?: string | null;
  },
): SeoMetadata {
  let metadataBase: URL | undefined;
  if (storeUrl) {
    try {
      metadataBase = new URL(storeUrl);
    } catch {
      metadataBase = undefined;
    }
  }

  return {
    ...(metadataBase ? { metadataBase } : {}),
    title: {
      template: `%s | ${seoTitle}`,
      default: seoTitle,
    },
    description,
    ...(store.meta_keywords ? { keywords: store.meta_keywords } : {}),
    openGraph: {
      siteName: store.name,
      locale: openGraphLocale(locale),
      type: "website",
      images: [socialImage],
    },
    twitter: {
      card: "summary_large_image",
      ...(twitterSite ? { site: twitterSite } : {}),
    },
  };
}
