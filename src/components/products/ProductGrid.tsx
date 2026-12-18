import type { CurrencyCode, Product } from "@spree/sdk";
import { ProductCard } from "./ProductCard";

/** The listing grid: two columns on phones, three from md, four from xl. */
export const PRODUCT_GRID_CLASS_NAME =
  "grid items-stretch grid-cols-2 gap-x-3 gap-y-10 md:grid-cols-3 md:gap-x-5 md:gap-y-14 xl:grid-cols-4";

interface ProductGridProps {
  products: Product[];
  basePath?: string;
  categoryId?: string;
  listId?: string;
  listName?: string;
  emptyMessage?: string;
  priorityCount?: number;
  /** Optional currency used for analytics in each ProductCard. */
  currency?: CurrencyCode;
}

export function ProductGrid({
  products,
  basePath = "",
  categoryId,
  listId,
  listName,
  emptyMessage,
  priorityCount = 0,
  currency,
}: ProductGridProps) {
  if (products.length === 0 && emptyMessage) {
    return (
      <div className="bg-muted p-8 md:p-12">
        <p className="max-w-2xl text-body text-muted-foreground">
          {emptyMessage}
        </p>
      </div>
    );
  }

  return (
    <div className={PRODUCT_GRID_CLASS_NAME}>
      {products.map((product, index) => (
        <ProductCard
          key={product.id}
          product={product}
          basePath={basePath}
          categoryId={categoryId}
          index={index}
          listId={listId}
          listName={listName}
          fetchPriority={index < priorityCount ? "high" : undefined}
          currency={currency}
          variant="listing"
        />
      ))}
    </div>
  );
}
