import { ProductCardSkeleton } from "./ProductCardSkeleton";
import { PRODUCT_GRID_CLASS_NAME } from "./ProductGrid";

const SKELETON_CARDS = Array.from({ length: 8 }, (_, i) => i);

export function ProductGridSkeleton() {
  return (
    <div className={PRODUCT_GRID_CLASS_NAME}>
      {SKELETON_CARDS.map((i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
