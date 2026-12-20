/**
 * Skeleton matching the filter toolbar: filter buttons on the left and
 * the sort menu on the right. Rendered by the PLP Suspense fallback.
 */
export function FilterBarSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="-mx-5 flex items-center justify-between gap-4 px-5 py-4 md:-mx-8 md:px-8"
    >
      <div className="flex gap-2">
        <div className="h-10 w-28 animate-pulse bg-muted motion-reduce:animate-none md:h-10 md:w-24" />
        <div className="hidden h-10 w-20 animate-pulse bg-muted motion-reduce:animate-none md:block" />
        <div className="hidden h-10 w-24 animate-pulse bg-muted motion-reduce:animate-none md:block" />
      </div>
      <div className="h-10 w-40 animate-pulse bg-muted motion-reduce:animate-none" />
    </div>
  );
}
