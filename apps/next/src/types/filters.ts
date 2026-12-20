import type { StockAvailability } from "@spree/sdk";

// Keyed by every StockAvailability, so a value the API adds or drops fails to
// compile here rather than slipping past the filter.
const AVAILABILITY: Record<StockAvailability, true> = {
  in_stock: true,
  out_of_stock: true,
};

export const AVAILABILITY_STATUSES: ReadonlySet<string> = new Set<string>(
  Object.keys(AVAILABILITY),
);

export function isAvailabilityStatus(
  value: string,
): value is StockAvailability {
  return AVAILABILITY_STATUSES.has(value);
}

export interface ActiveFilters {
  priceMin?: number;
  priceMax?: number;
  optionValues: string[];
  availability?: StockAvailability;
  sortBy?: string;
}
