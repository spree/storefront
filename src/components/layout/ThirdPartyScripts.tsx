"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect } from "react";
import { forgetLink, isCheckoutLinkPage } from "@/lib/agent-checkout-link";

function ForgetCheckoutLink() {
  useEffect(forgetLink, []);
  return null;
}

function OffCheckoutLinkPage({ children }: { children: ReactNode }) {
  if (isCheckoutLinkPage(usePathname())) return null;

  return (
    <>
      {/* First: effects run in order, and the scripts load in theirs. */}
      <ForgetCheckoutLink />
      {children}
    </>
  );
}

/**
 * Analytics and marketing scripts, on every page except the one an agent's
 * checkout link opens: its address carries the cart's token, which any script
 * on the page could read. They load once the shopper moves on, for example to
 * checkout, after the token this tab kept is dropped.
 */
export function ThirdPartyScripts({ children }: { children: ReactNode }) {
  // A page prerendered without its route params does not know its path yet.
  return (
    <Suspense fallback={null}>
      <OffCheckoutLinkPage>{children}</OffCheckoutLinkPage>
    </Suspense>
  );
}
