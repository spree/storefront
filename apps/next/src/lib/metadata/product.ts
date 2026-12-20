import type { LocaleCode } from "@spree/sdk";
import {
  buildProductMetadata,
  productTranslationFingerprint,
  type SeoMetadata,
} from "@spree/storefront/seo";
import { unstable_rethrow } from "next/navigation";
import { countryCodeOf, type RouteCountry } from "@/lib/codes";
import { getCachedProduct, PRODUCT_METADATA_EXPAND } from "@/lib/data/cached";
import { cachedGetProduct } from "@/lib/data/products";
import { buildLocalizedAlternates } from "@/lib/metadata/alternates";
import { DEFAULT_SURFACE } from "@/lib/spree";
import { getStoreUrl } from "@/lib/store";

interface ProductMetadataParams {
  country: RouteCountry;
  locale: LocaleCode;
  slug: string;
}

export async function generateProductMetadata({
  country,
  locale,
  slug,
}: ProductMetadataParams): Promise<SeoMetadata> {
  let product;
  try {
    product = await getCachedProduct(slug, PRODUCT_METADATA_EXPAND);
  } catch (error) {
    unstable_rethrow(error);
    return { title: "Product Not Found" };
  }

  const storeUrl = getStoreUrl();
  const alternates = storeUrl
    ? await buildLocalizedAlternates({
        storeUrl,
        country,
        locale,
        path: `/products/${product.slug}`,
        currentResourceFingerprint: productTranslationFingerprint(product),
        resolvePath: async (target) => {
          const localizedProduct = await cachedGetProduct(
            product.id,
            [],
            { locale: target.locale, country: countryCodeOf(target.country) },
            DEFAULT_SURFACE,
          );
          return {
            path: `/products/${localizedProduct.slug}`,
            fingerprint: productTranslationFingerprint(localizedProduct),
          };
        },
      })
    : undefined;

  return buildProductMetadata(product, {
    storeUrl,
    country,
    locale,
    alternates,
    // Through Next.js's image optimizer, at the width Open Graph asks for.
    ...(storeUrl
      ? {
          socialImageUrl: (src: string) =>
            `${storeUrl}/_next/image?url=${encodeURIComponent(src)}&w=1200&q=75`,
        }
      : {}),
  });
}
