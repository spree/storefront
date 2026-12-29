"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { HiddenPricingProvider } from "@/contexts/HiddenPricingContext";
import { wholesaleSignInHref } from "@/lib/wholesale";
import { WholesaleHeader } from "./WholesaleHeader";
import { WholesalePortal } from "./WholesalePortal";

interface WholesaleGuestBrowseProps {
  basePath: string;
  /** The site footer, rendered on the server. */
  footer: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Guest view of a `prices_hidden` wholesale channel: the catalog renders, but
 * money fields come back null and every price becomes a "sign in for pricing"
 * prompt (via HiddenPricingProvider). Ordering is gated behind sign-in too.
 *
 * Client component so it can read the current path/query and build a sign-in
 * link that returns the buyer here after they authenticate — matching the
 * `?redirect=` contract the sign-in wall already honours.
 */
export function WholesaleGuestBrowse({
  basePath,
  footer,
  children,
}: WholesaleGuestBrowseProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Return the buyer to exactly where they were, query string included.
  const signInHref = useMemo(() => {
    const query = searchParams.toString();
    return wholesaleSignInHref(
      basePath,
      query ? `${pathname}?${query}` : pathname,
    );
  }, [basePath, pathname, searchParams]);
  const hiddenPricing = useMemo(() => ({ signInHref }), [signInHref]);

  return (
    <HiddenPricingProvider value={hiddenPricing}>
      <WholesalePortal
        header={
          <WholesaleHeader
            basePath={basePath}
            authenticated={false}
            signInHref={signInHref}
          />
        }
        footer={footer}
      >
        {children}
      </WholesalePortal>
    </HiddenPricingProvider>
  );
}
