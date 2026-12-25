import type { ReactNode } from "react";
import { IntentLink } from "@/components/navigation/IntentLink";

interface ProductShelfSectionProps {
  title: string;
  /** Links the shelf's title row to the full listing. */
  viewAllHref: string;
  viewAllLabel: string;
  /** Lets the section be named by its heading. */
  headingId?: string;
  children: ReactNode;
}

/**
 * A home page product shelf: a light title with a "view all" link, then
 * its carousel or a message.
 */
export function ProductShelfSection({
  title,
  viewAllHref,
  viewAllLabel,
  headingId,
  children,
}: ProductShelfSectionProps) {
  return (
    <section
      aria-labelledby={headingId}
      className="featured-products bg-background py-16 md:py-24 [&+&]:pt-0"
    >
      <div className="flex items-end justify-between gap-4 px-5 pb-8 md:px-8 md:pb-10">
        <h2
          id={headingId}
          className="text-2xl font-light tracking-tight text-foreground md:text-3xl"
        >
          {title}
        </h2>
        <IntentLink
          href={viewAllHref}
          className="shrink-0 text-[0.8125rem] text-foreground uppercase underline decoration-1 underline-offset-4 transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground"
        >
          {viewAllLabel}
        </IntentLink>
      </div>

      {children}
    </section>
  );
}
