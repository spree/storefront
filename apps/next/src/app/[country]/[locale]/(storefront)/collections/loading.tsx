const SKELETON_CARDS = Array.from({ length: 6 }, (_, i) => i);

export default function CollectionsLoading(): React.JSX.Element {
  return (
    <div aria-hidden="true">
      <div className="w-full px-5 pt-10 pb-10 md:px-8 md:pt-16 md:pb-14">
        <div className="h-12 w-2/3 max-w-xl animate-pulse bg-muted motion-reduce:animate-none md:h-18" />
        <div className="mt-5 h-4 w-80 max-w-full animate-pulse bg-muted motion-reduce:animate-none" />
      </div>
      <div className="grid w-full grid-cols-1 gap-x-5 gap-y-12 px-5 pb-16 sm:grid-cols-2 md:px-8 lg:grid-cols-3">
        {SKELETON_CARDS.map((i) => (
          <div key={i} className="min-w-0">
            <div className="aspect-[4/3] w-full animate-pulse bg-muted motion-reduce:animate-none" />
            <div className="space-y-2 px-1 pt-3">
              <div className="h-3 w-3/5 animate-pulse bg-muted motion-reduce:animate-none" />
              <div className="h-3 w-2/5 animate-pulse bg-muted motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
