import { LISTING_SECTION_CLASS_NAME } from "@/components/products/ProductListing";
import { ProductListingSkeleton } from "@/components/products/ProductListingSkeleton";

export default function SellerLoading(): React.JSX.Element {
  return (
    <div className={`${LISTING_SECTION_CLASS_NAME} pt-0`}>
      <div aria-hidden="true">
        <div className="-mx-4 h-48 animate-pulse border-b border-border bg-muted motion-reduce:animate-none sm:h-64 lg:-mx-8" />
        <div className="mt-6 h-3 w-32 animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
        <div className="mt-6 flex items-center gap-4">
          <div className="h-20 w-20 animate-pulse rounded-full bg-muted motion-reduce:animate-none sm:h-24 sm:w-24" />
          <div className="h-8 w-64 animate-pulse rounded-sm bg-muted motion-reduce:animate-none md:h-9" />
        </div>
        <div className="mt-6 max-w-2xl space-y-3">
          <div className="h-3 animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
          <div className="h-3 w-2/3 animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
        </div>
        <div className="mt-10 mb-4 h-6 w-32 animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
      </div>
      <ProductListingSkeleton />
    </div>
  );
}
