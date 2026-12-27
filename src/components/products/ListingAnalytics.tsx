"use client";

import type { CurrencyCode, Product } from "@spree/sdk";
import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics";

interface ListingAnalyticsProps {
  products: Product[];
  listId: string;
  listName: string;
  currency?: CurrencyCode;
  query?: string;
  /** Stable key that changes when the listing state (page/filters/sort) changes. */
  stateKey: string;
}

/**
 * Fires a single product_list_viewed / search_performed event per distinct
 * listing state. Uses a ref keyed on `stateKey` so repeated renders of
 * the same page don't re-emit the event.
 */
export function ListingAnalytics({
  products,
  listId,
  listName,
  currency,
  query,
  stateKey,
}: ListingAnalyticsProps) {
  const lastFiredKey = useRef<string | null>(null);

  useEffect(() => {
    if (!currency || products.length === 0) return;
    if (lastFiredKey.current === stateKey) return;
    lastFiredKey.current = stateKey;

    if (query) {
      track({
        type: "search_performed",
        products,
        searchTerm: query,
        source: "search-results",
        currency,
      });
    } else {
      track({
        type: "product_list_viewed",
        products,
        listId,
        listName,
        currency,
      });
    }
  }, [products, listId, listName, currency, query, stateKey]);

  return null;
}
