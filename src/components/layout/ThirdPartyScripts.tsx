"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect } from "react";
import { forgetLink, isCheckoutLinkPage } from "@/lib/agent-checkout-link";
import { COMPANY_INVITATION_PATH } from "@/lib/companies";
import { getPathWithoutPrefix } from "@/lib/utils/path";

function ForgetCheckoutLink() {
  useEffect(forgetLink, []);
  return null;
}

/** Whether the page's address carries a token that stands in for a sign-in. */
function hasTokenInAddress(pathname: string): boolean {
  return (
    isCheckoutLinkPage(pathname) ||
    getPathWithoutPrefix(pathname) === COMPANY_INVITATION_PATH
  );
}

function OffTokenPages({ children }: { children: ReactNode }) {
  if (hasTokenInAddress(usePathname())) return null;

  return (
    <>
      {/* First: effects run in order, and the scripts load in theirs. */}
      <ForgetCheckoutLink />
      {children}
    </>
  );
}

/**
 * Analytics and marketing scripts, on every page except those an agent's
 * checkout link and a company invitation open: their address carries a token,
 * which any script on the page could read. They load once the shopper moves
 * on, for example to checkout, after the token this tab kept is dropped.
 */
export function ThirdPartyScripts({ children }: { children: ReactNode }) {
  // A page prerendered without its route params does not know its path yet.
  return (
    <Suspense fallback={null}>
      <OffTokenPages>{children}</OffTokenPages>
    </Suspense>
  );
}
