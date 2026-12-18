/**
 * Every wholesale page resolves the buyer's session before choosing between
 * the sign-in wall and the portal, so the placeholder stays neutral rather
 * than guessing which one will render.
 */
export default function WholesaleLoading(): React.JSX.Element {
  return (
    <section
      aria-hidden="true"
      className="w-full px-4 pt-2 pb-6 md:pt-6 lg:px-8"
    >
      <div className="space-y-3 pb-7">
        <div className="h-8 w-64 max-w-full animate-pulse rounded-none bg-muted motion-reduce:animate-none md:h-9" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded-none bg-muted motion-reduce:animate-none" />
      </div>
      <div className="h-64 animate-pulse rounded-none bg-muted motion-reduce:animate-none" />
    </section>
  );
}
