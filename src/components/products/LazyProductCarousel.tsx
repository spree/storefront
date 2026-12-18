import dynamic from "next/dynamic";
import { ProductCardSkeleton } from "@/components/products/ProductCardSkeleton";

/**
 * Shelf placeholder in the carousel's layouts: four cards on desktop, a
 * horizontal row below `lg`.
 */
export function ProductCarouselSkeleton(): React.JSX.Element {
  return (
    <div>
      <div className="hidden grid-cols-4 gap-5 px-8 lg:grid">
        {[...Array(4)].map((_, i) => (
          <ProductCardSkeleton key={i} />
        ))}
      </div>
      <div className="flex gap-3 overflow-hidden px-5 pb-2 lg:hidden">
        {[...Array(2)].map((_, i) => (
          <div key={i} className="w-[72vw] max-w-80 shrink-0 sm:w-[42vw]">
            <ProductCardSkeleton />
          </div>
        ))}
      </div>
    </div>
  );
}

/** The carousel is client-only, so its code loads with the shelf. */
export const LazyProductCarousel = dynamic(
  () =>
    import("@/components/products/ProductCarousel").then((mod) => ({
      default: mod.ProductCarousel,
    })),
  { loading: () => <ProductCarouselSkeleton /> },
);
