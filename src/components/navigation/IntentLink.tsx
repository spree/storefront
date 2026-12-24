"use client";

import Link from "next/link";
import { type ComponentProps, useState } from "react";

type IntentLinkProps = Omit<ComponentProps<typeof Link>, "prefetch">;

/**
 * A link to a catalog page: products, a product, category, collection, seller
 * or policy. In view it prefetches only the shell its route shares, as every
 * link does. Hovering, focusing or touching it prefetches the page's own
 * cached content too, so the click shows the page and not a skeleton. That
 * second prefetch costs a server request per URL, so it waits for intent, and
 * links to pages whose shell is already the whole page stay plain `Link`s.
 */
export function IntentLink({
  onMouseEnter,
  onFocus,
  onTouchStart,
  ...props
}: IntentLinkProps) {
  const [hasIntent, setHasIntent] = useState(false);

  return (
    <Link
      {...props}
      // "auto", never false: false would turn off the shell prefetch too.
      prefetch={hasIntent ? true : "auto"}
      onMouseEnter={(event) => {
        setHasIntent(true);
        onMouseEnter?.(event);
      }}
      onFocus={(event) => {
        setHasIntent(true);
        onFocus?.(event);
      }}
      onTouchStart={(event) => {
        setHasIntent(true);
        onTouchStart?.(event);
      }}
    />
  );
}
