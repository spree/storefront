"use client";

import Link from "next/link";
import { type ComponentProps, useState } from "react";

type IntentLinkProps = Omit<
  ComponentProps<typeof Link>,
  "prefetch" | "href"
> & { href: string };

/**
 * A link to a catalog page: products, a product, category, collection, seller
 * or policy. In view it prefetches only the shell its route shares, as every
 * link does. Hovering, focusing or touching it prefetches the page's own
 * cached content too, so the click shows the page and not a skeleton. That
 * second prefetch costs a server request per URL, so it waits for intent, and
 * links to pages whose shell is already the whole page stay plain `Link`s.
 * Intent is for one URL: when `href` changes, as a product card's does with
 * its swatches, the new page waits for its own.
 */
export function IntentLink({
  href,
  onMouseEnter,
  onFocus,
  onTouchStart,
  ...props
}: IntentLinkProps) {
  const [intentHref, setIntentHref] = useState<string | null>(null);

  return (
    <Link
      {...props}
      href={href}
      // "auto", never false: false would turn off the shell prefetch too.
      prefetch={intentHref === href ? true : "auto"}
      onMouseEnter={(event) => {
        setIntentHref(href);
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        setIntentHref(href);
        onFocus?.(event);
      }}
      onTouchStart={(event) => {
        setIntentHref(href);
        onTouchStart?.(event);
      }}
    />
  );
}
