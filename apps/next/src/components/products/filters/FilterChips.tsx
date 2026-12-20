"use client";

import type { OptionFilter, ProductFiltersResponse } from "@spree/sdk";
import { useTranslations } from "next-intl";
import { CloseIcon } from "@/components/ui/close-icon";
import { getAvailabilityLabel } from "@/lib/utils/filters";
import {
  findMatchingBucket,
  type PriceBucket,
} from "@/lib/utils/price-buckets";
import type { ActiveFilters } from "@/types/filters";

interface FilterChipsProps {
  activeFilters: ActiveFilters;
  filtersData: ProductFiltersResponse | null;
  priceBuckets: PriceBucket[];
  onRemoveOptionValue: (optionValueId: string) => void;
  onRemovePrice: () => void;
  onRemoveAvailability: () => void;
  onClearAll: () => void;
}

export function FilterChips({
  activeFilters,
  filtersData,
  priceBuckets,
  onRemoveOptionValue,
  onRemovePrice,
  onRemoveAvailability,
  onClearAll,
}: FilterChipsProps) {
  const t = useTranslations("products");
  const chips: { key: string; label: string; onRemove: () => void }[] = [];

  if (filtersData) {
    for (const optionValueId of activeFilters.optionValues) {
      const optionFilter = filtersData.filters.find(
        (f) =>
          f.type === "option" &&
          (f as OptionFilter).options.some((o) => o.id === optionValueId),
      ) as OptionFilter | undefined;

      if (optionFilter) {
        const option = optionFilter.options.find((o) => o.id === optionValueId);
        if (option) {
          chips.push({
            key: `option-${optionValueId}`,
            label: t("optionFilterChip", {
              filter: optionFilter.label,
              value: option.label,
            }),
            onRemove: () => onRemoveOptionValue(optionValueId),
          });
        }
      }
    }
  }

  if (
    activeFilters.priceMin !== undefined ||
    activeFilters.priceMax !== undefined
  ) {
    const matchingBucket = findMatchingBucket(
      priceBuckets,
      activeFilters.priceMin,
      activeFilters.priceMax,
    );
    chips.push({
      key: "price",
      label: t("priceLabel", {
        value: matchingBucket?.label || t("customPrice"),
      }),
      onRemove: onRemovePrice,
    });
  }

  if (activeFilters.availability) {
    chips.push({
      key: "availability",
      label: getAvailabilityLabel(activeFilters.availability, t),
      onRemove: onRemoveAvailability,
    });
  }

  if (chips.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          aria-label={t("clearFilter", { label: chip.label })}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-muted px-4 text-sm font-light text-foreground transition-colors motion-reduce:transition-none enabled:hover:not-focus-visible:border-foreground/40 hover:text-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span>{chip.label}</span>
          <CloseIcon className="size-2" />
        </button>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="text-sm font-light text-muted-foreground underline decoration-1 underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        {t("clearAll")}
      </button>
    </div>
  );
}
