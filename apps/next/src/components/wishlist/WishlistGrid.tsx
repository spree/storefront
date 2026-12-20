"use client";

import type { Product } from "@spree/sdk";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ProductCard } from "@/components/products/ProductCard";
import { useWishlist } from "@/contexts/WishlistContext";

export interface WishlistGridItem {
  /** The wishlist item's id, used to remove it. */
  id: string;
  product: Product;
}

interface WishlistGridProps {
  items: WishlistGridItem[];
  basePath: string;
  /** Shown when nothing is saved, including after the last removal. */
  emptyState: ReactNode;
}

/**
 * The saved products as cards, each with a remove action. A removal takes the
 * card away at once; it comes back if the Store API refuses.
 */
export function WishlistGrid({
  items,
  basePath,
  emptyState,
}: WishlistGridProps) {
  const t = useTranslations("wishlist");
  const { entries, loading, remove } = useWishlist();
  // Until the wishlist has loaded on the client, trust the server's list.
  const visible = loading
    ? items
    : items.filter((item) => entries.some((entry) => entry.id === item.id));

  if (visible.length === 0) return emptyState;

  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-10 md:gap-x-5 md:gap-y-14 lg:grid-cols-3">
      {visible.map((item) => (
        <li key={item.id} className="flex min-w-0 flex-col">
          <ProductCard product={item.product} basePath={basePath} />
          <button
            type="button"
            onClick={() => remove(item.id)}
            aria-label={t("remove", { name: item.product.name })}
            className="mt-3 w-fit cursor-pointer text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {t("removeShort")}
          </button>
        </li>
      ))}
    </ul>
  );
}
