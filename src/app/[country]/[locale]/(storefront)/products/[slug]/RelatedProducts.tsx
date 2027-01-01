import { navigation } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getRelatedProducts } from "@/lib/data/related-products";
import { RelatedProductsGrid } from "./RelatedProductsGrid";

interface RelatedProductsProps {
  basePath: string;
  categoryId: string;
  locale: string;
  productId: string;
}

/**
 * Other products from the category the breadcrumb shows. Rendered inside a
 * Suspense boundary so it never holds up the page, and renders nothing when
 * the category has no other products or the request fails.
 */
export async function RelatedProducts({
  basePath,
  categoryId,
  locale,
  productId,
}: RelatedProductsProps) {
  // Below the fold: leave it out of prefetches, and load it once the shopper
  // opens the page.
  await navigation();

  let products;
  try {
    products = await getRelatedProducts({ categoryId, productId });
  } catch (error) {
    unstable_rethrow(error);
    console.error("RelatedProducts: products fetch failed", error);
    return null;
  }

  if (products.length === 0) return null;

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "products",
  });

  return (
    <RelatedProductsGrid
      basePath={basePath}
      categoryId={categoryId}
      products={products}
      title={t("relatedProducts")}
    />
  );
}
