import { Suspense } from "react";
import { isCatalogClosedToVisitor } from "@/lib/data/storefront-access";
import { StorefrontNotFoundContent } from "./StorefrontNotFoundContent";

/**
 * Shown when a page calls notFound() during an in-app navigation, or when the
 * proxy's existence check could not answer. Full page loads of a missing
 * record get app/global-not-found.tsx with a real 404 status instead.
 */
export default function StorefrontNotFound(): React.JSX.Element {
  return (
    <Suspense fallback={<StorefrontNotFoundContent browsable={false} />}>
      <NotFoundForVisitor />
    </Suspense>
  );
}

async function NotFoundForVisitor(): Promise<React.JSX.Element> {
  return (
    <StorefrontNotFoundContent
      browsable={!(await isCatalogClosedToVisitor())}
    />
  );
}
