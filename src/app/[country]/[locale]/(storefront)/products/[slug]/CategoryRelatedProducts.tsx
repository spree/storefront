"use client";

import type { Product } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { getRelatedProducts } from "@/lib/data/related-products";
import { RelatedProductsGrid } from "./RelatedProductsGrid";

/**
 * Related products for the category a product card was listed in, when it
 * is not the one the server rendered them for. That category is known only
 * in the browser (see product-card-context.ts), so they load once it is,
 * and nothing shows until then or when the request fails.
 */
export function CategoryRelatedProducts({
  basePath,
  categoryId,
  productId,
}: {
  basePath: string;
  categoryId: string;
  productId: string;
}) {
  const t = useTranslations("products");
  const [loaded, setLoaded] = useState<{
    categoryId: string;
    products: Product[];
  } | null>(null);

  // Syncs with session storage's answer, read after hydration; there is no
  // event to load them from.
  useEffect(() => {
    let current = true;
    getRelatedProducts({ categoryId, productId }).then(
      (products) => {
        if (current) setLoaded({ categoryId, products });
      },
      (error: unknown) => {
        console.error("CategoryRelatedProducts: products fetch failed", error);
      },
    );
    return () => {
      current = false;
    };
  }, [categoryId, productId]);

  if (loaded?.categoryId !== categoryId) return null;
  return (
    <RelatedProductsGrid
      basePath={basePath}
      categoryId={categoryId}
      products={loaded.products}
      title={t("relatedProducts")}
    />
  );
}
