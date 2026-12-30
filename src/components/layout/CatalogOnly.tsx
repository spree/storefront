import { type ReactNode, Suspense } from "react";
import { isCatalogClosedToVisitor } from "@/lib/data/storefront-access";

/**
 * Leaves out what leads into the catalog (menu, search, cart) for a guest of
 * a store that requires sign-in: every one of those links would bring them
 * back to the sign-in page. In any other store it renders its children without
 * reading the session.
 */
export function CatalogOnly({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <UnlessClosed>{children}</UnlessClosed>
    </Suspense>
  );
}

async function UnlessClosed({ children }: { children: ReactNode }) {
  return (await isCatalogClosedToVisitor()) ? null : children;
}
