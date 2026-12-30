"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect } from "react";
import { forgetLink, isCheckoutLinkPage } from "@/lib/agent-checkout-link";
import {
  COMPANY_INVITATION_PATH,
  EMAIL_CONFIRMATION_PATH,
} from "@/lib/companies";
import { getPathWithoutPrefix } from "@/lib/utils/path";

function ForgetCheckoutLink() {
  useEffect(forgetLink, []);
  return null;
}

/** The pages an email's link opens with a token that works until it is used. */
const EMAILED_LINK_PAGES = [COMPANY_INVITATION_PATH, EMAIL_CONFIRMATION_PATH];

function isEmailedLinkPage(pathname: string): boolean {
  return EMAILED_LINK_PAGES.includes(getPathWithoutPrefix(pathname));
}

/**
 * Back and Forward can bring an emailed link's address into a document whose
 * scripts are running, for example after a reload of the page that followed
 * it. This hears of it before they do, takes the address away, and opens the
 * link in a new document.
 */
function hideEmailedLinkFromScripts(event: PopStateEvent) {
  const { href, pathname, search } = window.location;
  if (!isEmailedLinkPage(pathname) || !search) return;

  event.stopImmediatePropagation();
  // The browser's own method: scripts and Next.js replace the one on `history`.
  History.prototype.replaceState.call(
    window.history,
    window.history.state,
    "",
    pathname,
  );
  window.location.replace(href);
}

function GuardEmailedLink() {
  useEffect(() => {
    // Never removed: scripts that have loaded run as long as the document.
    window.addEventListener("popstate", hideEmailedLinkFromScripts, true);
  }, []);
  return null;
}

// Whether this document has shown an emailed link. Only an effect sets it, so it
// stays false on the server.
let emailedLinkShown = false;

function RememberEmailedLink() {
  useEffect(() => {
    emailedLinkShown = true;
  }, []);
  return null;
}

function OffTokenPages({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isEmailedLinkPage(pathname)) return <RememberEmailedLink />;
  if (emailedLinkShown || isCheckoutLinkPage(pathname)) return null;

  return (
    <>
      {/* First: effects run in order, and the scripts load in theirs. */}
      <ForgetCheckoutLink />
      <GuardEmailedLink />
      {children}
    </>
  );
}

/**
 * Analytics and marketing scripts, on every page except those an agent's
 * checkout link, a company invitation and an email confirmation open: their
 * address carries a token, which any script on the page could read.
 *
 * After a checkout link they load once the shopper moves on, for example to
 * checkout, after the token this tab kept is dropped. An emailed link's token
 * stays in the address, and Back would show it to scripts already running, so
 * after one they wait for the next page that opens as a new document.
 */
export function ThirdPartyScripts({ children }: { children: ReactNode }) {
  // A page prerendered without its route params does not know its path yet.
  return (
    <Suspense fallback={null}>
      <OffTokenPages>{children}</OffTokenPages>
    </Suspense>
  );
}
