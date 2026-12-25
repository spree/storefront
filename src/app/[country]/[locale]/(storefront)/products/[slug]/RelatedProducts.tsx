import { navigation } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ForgetPageOnLeave } from "@/components/navigation/ForgetPageOnLeave";
import { ProductCard } from "@/components/products/ProductCard";
import {
  PRODUCT_CARD_FIELDS,
  PRODUCT_CARD_SWATCH_EXPAND,
} from "@/lib/data/cached";
import { getProducts } from "@/lib/data/products";
import {
  RELATED_PRODUCTS_LIMIT,
  selectRelatedProducts,
} from "@/lib/utils/product-card";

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
    // One extra, since the current product may be among them.
    const response = await getProducts({
      in_category: categoryId,
      limit: RELATED_PRODUCTS_LIMIT + 1,
      fields: PRODUCT_CARD_FIELDS,
      expand: PRODUCT_CARD_SWATCH_EXPAND,
    });
    products = selectRelatedProducts({
      currentProductId: productId,
      limit: RELATED_PRODUCTS_LIMIT,
      products: response.data,
    });
  } catch (error) {
    unstable_rethrow(error);
    console.error("RelatedProducts: products fetch failed", error);
    return <ForgetPageOnLeave />;
  }

  if (products.length === 0) return null;

  const t = await getTranslations({
    locale: locale as Locale,
    namespace: "products",
  });

  return (
    <section
      aria-labelledby="related-products-title"
      className="mt-16 w-full space-y-8 md:mt-24 md:space-y-10"
    >
      <h2
        className="text-2xl font-light tracking-tight text-foreground md:text-3xl"
        id="related-products-title"
      >
        {t("relatedProducts")}
      </h2>
      <div className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 lg:grid-cols-4">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            basePath={basePath}
            categoryId={categoryId}
            variant="listing"
          />
        ))}
      </div>
    </section>
  );
}
