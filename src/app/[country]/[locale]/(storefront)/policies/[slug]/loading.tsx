export default function PolicyLoading(): React.JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="animate-pulse motion-reduce:animate-none"
    >
      <div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 md:py-16 lg:px-8">
        <div className="h-4 w-24 bg-muted" />
        <div className="mt-4 h-9 w-64 bg-muted" />
      </div>
      <div className="mx-auto w-full max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="max-w-3xl space-y-3 border-t border-border pt-8">
          <div className="h-4 bg-muted" />
          <div className="h-4 bg-muted" />
          <div className="h-4 w-2/3 bg-muted" />
        </div>
      </div>
    </div>
  );
}
