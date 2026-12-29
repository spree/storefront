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

function isInvitationPage(pathname: string): boolean {
  return getPathWithoutPrefix(pathname) === COMPANY_INVITATION_PATH;
}

/**
 * Back and Forward can bring an invitation's address into a document whose
 * scripts are running, for example after a reload of the page that followed
 * it. This hears of it before they do, takes the address away, and opens the
 * invitation in a new document.
 */
function hideInvitationFromScripts(event: PopStateEvent) {
  const { href, pathname, search } = window.location;
  if (!isInvitationPage(pathname) || !search) return;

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

function GuardInvitation() {
  useEffect(() => {
    // Never removed: scripts that have loaded run as long as the document.
    window.addEventListener("popstate", hideInvitationFromScripts, true);
  }, []);
  return null;
}

// Whether this document has shown an invitation. Only an effect sets it, so it
// stays false on the server.
let invitationShown = false;

function RememberInvitation() {
  useEffect(() => {
    invitationShown = true;
  }, []);
  return null;
}

function OffTokenPages({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isInvitationPage(pathname)) return <RememberInvitation />;
  if (invitationShown || isCheckoutLinkPage(pathname)) return null;

  return (
    <>
      {/* First: effects run in order, and the scripts load in theirs. */}
      <ForgetCheckoutLink />
      <GuardInvitation />
      {children}
    </>
  );
}

/**
 * Analytics and marketing scripts, on every page except those an agent's
 * checkout link and a company invitation open: their address carries a token,
 * which any script on the page could read.
 *
 * After a checkout link they load once the shopper moves on, for example to
 * checkout, after the token this tab kept is dropped. An invitation's token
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
