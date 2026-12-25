"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Render this where a catalog page shows that something failed to load or was
 * not found. The browser keeps catalog pages for five minutes (next.config.ts,
 * `cacheLife`), which would keep a passing Store API error on screen long
 * after the API recovered. Clears the client router cache when the shopper
 * leaves the page, so the next visit asks the server again.
 */
export function ForgetPageOnLeave(): null {
  const router = useRouter();

  useEffect(() => () => router.refresh(), [router]);

  return null;
}
