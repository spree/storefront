import type { ReactNode } from "react";
import { MainContent, SkipLink } from "@/components/layout/SkipLink";

interface WholesalePortalProps {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}

/** The portal's page frame: the wholesale header over the site footer. */
export function WholesalePortal({
  header,
  footer,
  children,
}: WholesalePortalProps) {
  return (
    // The wholesale header has no announcement bar: only its bar (h-16,
    // xl:h-18) and border sit above sticky content such as the filter bar.
    <div className="flex min-h-screen flex-col bg-background [--site-header-height:calc(4rem+1px)] xl:[--site-header-height:calc(4.5rem+1px)]">
      <SkipLink />
      {header}
      <MainContent className="flex-1">{children}</MainContent>
      {footer}
    </div>
  );
}
