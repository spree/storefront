"use client";

import type { Product } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useStore } from "@/contexts/StoreContext";
import { relatedProductsUrl } from "@/lib/utils/related-products";
import { RelatedProductsGrid } from "./RelatedProductsGrid";

/**
 * Related products for the category a product card was listed in, when it
 * is not the one the server rendered them for. That category is known only
 * in the browser (see product-card-context.ts), so they load once it is,
 * and again when the shopper signs in or out, whose catalog and prices they
 * follow. Nothing shows until then or when the request fails.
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
  const { country, locale } = useStore();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const url = relatedProductsUrl({ categoryId, productId, country, locale });
  const requestKey = `${url}#${userId ?? ""}`;
  const [loaded, setLoaded] = useState<{
    requestKey: string;
    products: Product[];
  } | null>(null);

  // Syncs with session storage's answer, read after hydration, and with the
  // session; there is no event to load them from. A GET request, not a Server
  // Action, so cart actions don't queue behind it.
  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, credentials: "same-origin" })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<{ products: Product[] }>;
      })
      .then(({ products }) => setLoaded({ requestKey, products }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("CategoryRelatedProducts: products fetch failed", error);
      });
    return () => controller.abort();
  }, [url, requestKey]);

  if (loaded?.requestKey !== requestKey) return null;
  return (
    <RelatedProductsGrid
      basePath={basePath}
      categoryId={categoryId}
      products={loaded.products}
      title={t("relatedProducts")}
    />
  );
}
