const SKELETON_CARDS = Array.from({ length: 6 }, (_, i) => i);

export default function SellersLoading(): React.JSX.Element {
  return (
    <div aria-hidden="true">
      <div className="w-full px-5 pt-10 pb-10 md:px-8 md:pt-16 md:pb-14">
        <div className="h-12 w-2/3 max-w-xl animate-pulse bg-muted motion-reduce:animate-none md:h-18" />
        <div className="mt-5 h-4 w-80 max-w-full animate-pulse bg-muted motion-reduce:animate-none" />
      </div>
      <div className="grid w-full grid-cols-1 gap-x-5 gap-y-12 px-5 pb-16 sm:grid-cols-2 md:px-8 lg:grid-cols-3">
        {SKELETON_CARDS.map((i) => (
          <div key={i} className="min-w-0">
            <div className="aspect-[3/1] w-full animate-pulse bg-muted motion-reduce:animate-none" />
            <div className="px-1">
              <div className="-mt-8 ml-3 h-16 w-16 rounded-full border-4 border-background bg-muted" />
              <div className="mt-3 h-3 w-3/5 animate-pulse bg-muted motion-reduce:animate-none" />
              <div className="mt-2 h-3 w-4/5 animate-pulse bg-muted motion-reduce:animate-none" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
