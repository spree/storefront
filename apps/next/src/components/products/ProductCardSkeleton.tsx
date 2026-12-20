import type * as React from "react";

/**
 * Skeleton placeholder for a single product card. Matches the layout of
 * `<ProductCard>`: a square image, then the name and price lines.
 */
export function ProductCardSkeleton({
  ref,
}: {
  ref?: React.Ref<HTMLDivElement>;
} = {}): React.JSX.Element {
  return (
    <div ref={ref} aria-hidden="true" className="min-w-0">
      <div className="aspect-square w-full animate-pulse bg-muted motion-reduce:animate-none" />
      <div className="min-h-24 space-y-2 pt-4">
        <div className="h-3 w-4/5 animate-pulse bg-muted motion-reduce:animate-none" />
        <div className="h-3 w-2/5 animate-pulse bg-muted motion-reduce:animate-none" />
        <div className="h-4 w-16 animate-pulse bg-muted motion-reduce:animate-none" />
      </div>
    </div>
  );
}
