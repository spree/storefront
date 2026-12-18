import { cn } from "@/lib/utils";

/**
 * Shared classes for the storefront chrome: light sentence-case links whose
 * thin underline draws in from the left on hover and keyboard focus, and
 * stays drawn while `data-underline-active="true"`.
 */
const underline =
  "after:absolute after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-current after:content-[''] after:transition-transform after:duration-500 after:ease-in-out hover:after:origin-left hover:after:scale-x-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:after:origin-left focus-visible:after:scale-x-100 data-[underline-active=true]:after:scale-x-100 motion-reduce:after:transition-none";

/** A text link in the footer, the mega menu panel or another link list. */
export const chromeLinkClass = `relative inline-block w-fit text-body font-light text-foreground after:-bottom-0.5 ${underline}`;

/** A link in a mega menu panel: wraps long names inside the column. */
export const panelLinkClass = `relative block w-fit max-w-full text-body font-light wrap-anywhere text-foreground after:-bottom-0.5 ${underline}`;

/** A top-level link in the desktop header row (`xl` up). */
export const headerLinkClass = `relative inline-flex h-full items-center whitespace-nowrap text-body font-light after:bottom-[1.375rem] ${underline}`;

/**
 * A header icon action: the size-6 icon sets the layout size and a
 * transparent pseudo-element keeps a 44px pointer target.
 */
export const headerIconActionClass =
  "relative inline-flex h-fit w-fit shrink-0 cursor-pointer items-center justify-center rounded-none border-0 bg-transparent p-0 text-foreground transition-colors outline-none before:absolute before:top-1/2 before:left-1/2 before:h-full before:min-h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 [&>svg]:pointer-events-none [&>svg]:block [&>svg]:shrink-0";

/** The small black count on the cart and wishlist icons. */
export const headerCountBadgeClass =
  "pointer-events-none absolute -top-1 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-foreground px-1 text-[0.625rem] leading-none font-normal text-background tabular-nums";

/** A header text action, shown from `xl` (the wholesale portal's header). */
export const headerDesktopActionClass = cn(
  headerLinkClass,
  "hidden text-foreground xl:inline-flex",
);

/** A header icon action shown only below `xl`, beside a text twin. */
export const headerMobileActionClass = cn(headerIconActionClass, "xl:hidden");
