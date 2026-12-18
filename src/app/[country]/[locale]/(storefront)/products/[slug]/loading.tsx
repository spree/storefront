export default function ProductLoading(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="w-full animate-pulse px-5 pt-4 pb-16 motion-reduce:animate-none md:px-8 md:pt-8 md:pb-24"
    >
      <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-2 xl:gap-x-20">
        <div className="-mx-5 flex min-w-0 gap-3 md:mx-0">
          <div className="hidden w-18 shrink-0 flex-col gap-3 lg:flex">
            <div className="aspect-square bg-muted" />
            <div className="aspect-square bg-muted" />
            <div className="aspect-square bg-muted" />
          </div>
          <div className="aspect-square flex-1 bg-muted" />
        </div>
        <div>
          <div className="h-5 w-48 bg-muted" />
          <div className="mt-8 h-14 w-4/5 bg-muted md:h-18" />
          <div className="mt-6 flex justify-between gap-6">
            <div className="h-8 w-32 bg-muted" />
            <div className="h-8 w-24 bg-muted" />
          </div>
          <div className="mt-10 h-14 border border-border" />
          <div className="mt-3 flex gap-3">
            <div className="h-14 w-36 border border-border" />
            <div className="h-14 flex-1 bg-muted" />
          </div>
          <div className="mt-12 h-16 border-y border-border" />
        </div>
      </div>
    </div>
  );
}
