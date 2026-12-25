"use client";

import type {
  AvailabilityFilter,
  OptionFilter,
  ProductFiltersResponse,
  StockAvailability,
} from "@spree/sdk";
import { useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import {
  Sheet,
  SheetCloseButton,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import { useOpenOnceMounted } from "@/hooks/useLazyOverlay";
import {
  getActiveFilterCount,
  getAvailabilityLabel,
} from "@/lib/utils/filters";
import type { PriceBucket } from "@/lib/utils/price-buckets";
import { findMatchingBucket } from "@/lib/utils/price-buckets";
import { type ActiveFilters, isAvailabilityStatus } from "@/types/filters";
import {
  CheckboxIndicator,
  FilterAccordionItem,
  FilterChoiceList,
} from "./filter-ui";

/** Choice id for "no price / availability restriction". */
const ANY_CHOICE = "any";

interface FilterDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filtersData: ProductFiltersResponse;
  /** The selection being edited; applied only by "Show results". */
  draft: ActiveFilters;
  onDraftChange: (draft: ActiveFilters) => void;
  priceBuckets: PriceBucket[];
  expandedSection: string | null;
  onToggleSection: (sectionId: string) => void;
  onApply: () => void;
  /** Returns focus to the button that opened the drawer. */
  onCloseAutoFocus: () => void;
}

/**
 * The listing's filter drawer: one accordion section per filter, with
 * "Clear all" and "Show results" in the footer. The toolbar loads it when a
 * filter button is first pressed.
 */
export function FilterDrawer({
  open,
  onOpenChange,
  filtersData,
  draft,
  onDraftChange,
  priceBuckets,
  expandedSection,
  onToggleSection,
  onApply,
  onCloseAutoFocus,
}: FilterDrawerProps) {
  const t = useTranslations("products");
  const sheetOpen = useOpenOnceMounted(open);
  const draftCount = getActiveFilterCount(draft);

  const toggleOption = (optionValueId: string) => {
    const optionValues = draft.optionValues.includes(optionValueId)
      ? draft.optionValues.filter((id) => id !== optionValueId)
      : [...draft.optionValues, optionValueId];
    onDraftChange({ ...draft, optionValues });
  };

  const setPrice = (min?: number, max?: number) => {
    onDraftChange({ ...draft, priceMin: min, priceMax: max });
  };

  const setAvailability = (availability?: StockAvailability) => {
    onDraftChange({ ...draft, availability });
  };

  const clearAll = () => {
    onDraftChange({
      optionValues: [],
      priceMin: undefined,
      priceMax: undefined,
      availability: undefined,
      sortBy: draft.sortBy,
    });
  };

  return (
    <Sheet open={sheetOpen} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        showCloseButton={false}
        onCloseAutoFocus={onCloseAutoFocus}
        className="shadow-none"
      >
        <div className="grid min-h-16 shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border px-5 py-4">
          <SheetTitle className="text-2xl leading-none font-light tracking-tight text-foreground">
            {t("filters")}
          </SheetTitle>
          <SheetCloseButton aria-label={t("closeFilters")} />
        </div>

        <div className="flex-1 overflow-y-auto px-5">
          {filtersData.filters.map((filter) => {
            switch (filter.type) {
              case "option":
                return (
                  <OptionSection
                    key={filter.id}
                    filter={filter as OptionFilter}
                    isOpen={expandedSection === filter.id}
                    onToggle={() => onToggleSection(filter.id)}
                    selectedValues={draft.optionValues}
                    onToggleOption={toggleOption}
                  />
                );
              case "price_range": {
                if (priceBuckets.length === 0) return null;
                const selectedBucket = findMatchingBucket(
                  priceBuckets,
                  draft.priceMin,
                  draft.priceMax,
                );
                const hasPrice =
                  draft.priceMin !== undefined || draft.priceMax !== undefined;
                return (
                  <FilterAccordionItem
                    key={filter.id}
                    activeCount={hasPrice ? 1 : undefined}
                    isOpen={expandedSection === "price"}
                    label={t("price")}
                    onToggle={() => onToggleSection("price")}
                  >
                    <FilterChoiceList
                      choices={[
                        {
                          id: ANY_CHOICE,
                          label: t("anyPrice"),
                          selected: !hasPrice,
                        },
                        ...priceBuckets.map((bucket) => ({
                          id: bucket.id,
                          label: bucket.label,
                          selected: selectedBucket?.id === bucket.id,
                        })),
                      ]}
                      onSelect={(choiceId) => {
                        const bucket = priceBuckets.find(
                          (item) => item.id === choiceId,
                        );
                        setPrice(bucket?.min, bucket?.max);
                      }}
                    />
                  </FilterAccordionItem>
                );
              }
              case "availability": {
                const availabilityFilter = filter as AvailabilityFilter;
                return (
                  <FilterAccordionItem
                    key={filter.id}
                    activeCount={draft.availability ? 1 : undefined}
                    isOpen={expandedSection === "availability"}
                    label={t("availability")}
                    onToggle={() => onToggleSection("availability")}
                  >
                    <FilterChoiceList
                      choices={[
                        {
                          id: ANY_CHOICE,
                          label: t("anyAvailability"),
                          selected: !draft.availability,
                        },
                        ...availabilityFilter.options.map((option) => ({
                          id: option.id,
                          label: getAvailabilityLabel(option.id, t),
                          selected: draft.availability === option.id,
                          count: option.count,
                        })),
                      ]}
                      onSelect={(choiceId) =>
                        setAvailability(
                          isAvailabilityStatus(choiceId) ? choiceId : undefined,
                        )
                      }
                    />
                  </FilterAccordionItem>
                );
              }
              default:
                return null;
            }
          })}
        </div>

        <footer className="grid shrink-0 grid-cols-1 gap-2 border-t border-border p-4 sm:grid-cols-2">
          <button
            className="h-12 rounded-md border border-foreground px-4 text-[0.8125rem] font-normal text-foreground uppercase transition-colors motion-reduce:transition-none enabled:hover:not-focus-visible:border-foreground/40 focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={draftCount === 0}
            onClick={clearAll}
            type="button"
          >
            {t("clearAll")}
          </button>
          <button
            className="h-12 rounded-md bg-primary px-4 text-[0.8125rem] font-normal text-primary-foreground uppercase transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            onClick={onApply}
            type="button"
          >
            {t("showResults")}
          </button>
        </footer>
      </SheetContent>
    </Sheet>
  );
}

function OptionSection({
  filter,
  isOpen,
  onToggle,
  selectedValues,
  onToggleOption,
}: {
  filter: OptionFilter;
  isOpen: boolean;
  onToggle: () => void;
  selectedValues: string[];
  onToggleOption: (id: string) => void;
}) {
  const activeCount = filter.options.filter((option) =>
    selectedValues.includes(option.id),
  ).length;

  return (
    <FilterAccordionItem
      activeCount={activeCount || undefined}
      isOpen={isOpen}
      label={filter.label}
      onToggle={onToggle}
    >
      {filter.kind === "color_swatch" ? (
        <div className="grid grid-cols-3 gap-x-4 gap-y-6">
          {filter.options.map((option) => {
            const selected = selectedValues.includes(option.id);
            return (
              <button
                aria-pressed={selected}
                className="flex flex-col items-center gap-2 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                key={option.id}
                onClick={() => onToggleOption(option.id)}
                type="button"
              >
                <span
                  aria-hidden="true"
                  className={
                    selected
                      ? "flex h-8 w-8 items-center justify-center rounded-full border border-foreground ring-2 ring-border transition-all motion-reduce:transition-none"
                      : "flex h-8 w-8 items-center justify-center rounded-full border border-input transition-all motion-reduce:transition-none"
                  }
                  style={swatchStyle(option.color_code, option.image_url)}
                />
                <span className="text-sm text-foreground">{option.label}</span>
                <span className="text-sm text-muted-foreground">
                  {option.count}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {filter.options.map((option) => {
            const selected = selectedValues.includes(option.id);
            return (
              <button
                aria-pressed={selected}
                className="flex w-full items-center gap-3 text-left text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                key={option.id}
                onClick={() => onToggleOption(option.id)}
                type="button"
              >
                <CheckboxIndicator selected={selected} />
                <span className="flex-1">{option.label}</span>
                <span className="text-sm text-muted-foreground">
                  {option.count}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </FilterAccordionItem>
  );
}

function swatchStyle(
  colorCode: string | null | undefined,
  imageUrl: string | null | undefined,
): CSSProperties {
  if (imageUrl) {
    return {
      backgroundImage: `url(${imageUrl})`,
      backgroundPosition: "center",
      backgroundSize: "cover",
    };
  }

  return { backgroundColor: colorCode ?? "var(--muted)" };
}
