"use client";

import type {
  OptionFilter,
  PriceRangeFilter,
  ProductFiltersResponse,
} from "@spree/sdk";
import { useLocale, useTranslations } from "next-intl";
import type { JSX } from "react";
import { useRef, useState } from "react";
import { FilterBarSkeleton } from "@/components/products/filters/FilterBarSkeleton";
import { FilterChips } from "@/components/products/filters/FilterChips";
import { getFilterButtonClassName } from "@/components/products/filters/filter-ui";
import { SortMenu } from "@/components/products/filters/SortMenu";
import { SlidersHorizontal } from "@/components/ui/icons";
import { LazyOverlay, preloadOverlay } from "@/components/ui/lazy-overlay";
import { getActiveFilterCount } from "@/lib/utils/filters";
import { generatePriceBuckets } from "@/lib/utils/price-buckets";
import type { ActiveFilters } from "@/types/filters";

const loadFilterDrawer = () =>
  import("@/components/products/filters/FilterDrawer");

/** Start downloading the drawer on intent, so it opens at once. */
const preloadFilterDrawer = (): void => {
  preloadOverlay(loadFilterDrawer);
};

const importOverlay = () => loadFilterDrawer().then((mod) => mod.FilterDrawer);

interface FilterBarProps {
  filtersData: ProductFiltersResponse | null;
  filtersLoading: boolean;
  activeFilters: ActiveFilters;
  onFilterChange: (filters: ActiveFilters) => void;
}

interface ToolbarFilter {
  id: string;
  label: string;
  badgeCount: number;
}

// Sticks just below the sticky site header, whose height the layout keeps in
// --site-header-height; any less and the header covers the filter buttons.
const TOOLBAR_CLASS_NAME =
  "sticky top-(--site-header-height) z-20 -mx-5 flex flex-col bg-background px-5 py-4 md:-mx-8 md:px-8 max-xl:landscape:static";

/**
 * The listing toolbar: a button per filter (each opens the filter drawer at
 * its section), the sort menu, and the applied filters as removable chips.
 * Below md the filter buttons collapse into one "Filters" button.
 *
 * The drawer edits a draft of the filters and applies it with "Show
 * results"; the chips and the sort menu apply at once.
 */
export function FilterBar({
  filtersData,
  filtersLoading,
  activeFilters,
  onFilterChange,
}: FilterBarProps): JSX.Element | null {
  const t = useTranslations("products");
  const locale = useLocale();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draft, setDraft] = useState<ActiveFilters>(activeFilters);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  // The drawer has no dialog trigger (each filter button opens it at its own
  // section), so focus goes back to whichever button opened it.
  const openerRef = useRef<HTMLElement | null>(null);

  if (!filtersData) {
    if (filtersLoading) return <FilterBarSkeleton />;
    return (
      <div className={TOOLBAR_CLASS_NAME}>
        <p className="text-sm text-muted-foreground" role="status">
          {t("filtersUnavailable")}
        </p>
      </div>
    );
  }

  const priceFilter = filtersData.filters.find(
    (f) => f.type === "price_range",
  ) as PriceRangeFilter | undefined;
  const priceBuckets = priceFilter
    ? generatePriceBuckets(
        priceFilter.min,
        priceFilter.max,
        priceFilter.currency,
        { t, locale },
      )
    : [];

  // Without the price filter there are no prices to sort by. Spree still lists
  // those sorts for a shopper it hides prices from, and then ignores them.
  const sortOptions = priceFilter
    ? filtersData.sort_options
    : filtersData.sort_options.filter(({ id }) => !/^-?price$/.test(id));

  const toolbarFilters: ToolbarFilter[] = [];
  for (const filter of filtersData.filters) {
    if (filter.type === "option") {
      const optionFilter = filter as OptionFilter;
      toolbarFilters.push({
        id: optionFilter.id,
        label: optionFilter.label,
        badgeCount: optionFilter.options.filter((o) =>
          activeFilters.optionValues.includes(o.id),
        ).length,
      });
    } else if (filter.type === "price_range" && priceBuckets.length > 0) {
      toolbarFilters.push({
        id: "price",
        label: t("price"),
        badgeCount:
          activeFilters.priceMin !== undefined ||
          activeFilters.priceMax !== undefined
            ? 1
            : 0,
      });
    } else if (filter.type === "availability") {
      toolbarFilters.push({
        id: "availability",
        label: t("availability"),
        badgeCount: activeFilters.availability ? 1 : 0,
      });
    }
  }

  const totalActiveFilters = getActiveFilterCount(activeFilters);
  const hasActiveFilters = totalActiveFilters > 0;
  const activeSortBy = activeFilters.sortBy || filtersData.default_sort;

  // Start every drawer session from the applied filters, opened at the
  // section whose button was pressed (or the first one).
  const openDrawer = (opener: HTMLElement, sectionId?: string) => {
    openerRef.current = opener;
    setDraft(activeFilters);
    setExpandedSection(sectionId ?? toolbarFilters[0]?.id ?? null);
    setDrawerOpen(true);
  };

  const applyDraft = () => {
    onFilterChange(draft);
    setDrawerOpen(false);
  };

  const handleSortChange = (sortBy: string) => {
    onFilterChange({ ...activeFilters, sortBy });
  };

  const clearFilters = () => {
    onFilterChange({
      optionValues: [],
      priceMin: undefined,
      priceMax: undefined,
      availability: undefined,
      sortBy: activeFilters.sortBy,
    });
  };

  return (
    <>
      <div className={TOOLBAR_CLASS_NAME} data-product-listing-toolbar="">
        <div className="flex items-center justify-between gap-4 md:hidden">
          <button
            type="button"
            aria-haspopup="dialog"
            className={getFilterButtonClassName(hasActiveFilters, "h-10 px-4")}
            disabled={toolbarFilters.length === 0}
            onPointerEnter={preloadFilterDrawer}
            onFocus={preloadFilterDrawer}
            onClick={(event) => openDrawer(event.currentTarget)}
          >
            <SlidersHorizontal aria-hidden="true" className="size-4" />
            <span>{t("filters")}</span>
            {hasActiveFilters ? (
              <span className="text-muted-foreground">
                ({totalActiveFilters})
              </span>
            ) : null}
          </button>
          <SortMenu
            className="h-10 px-4"
            sortOptions={sortOptions}
            activeSortBy={activeSortBy}
            onSortChange={handleSortChange}
          />
        </div>

        <div className="hidden items-center justify-between gap-6 md:flex">
          <div className="flex w-full items-center justify-between gap-6">
            <div className="flex flex-wrap gap-2">
              {toolbarFilters.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  aria-haspopup="dialog"
                  className={getFilterButtonClassName(filter.badgeCount > 0)}
                  onPointerEnter={preloadFilterDrawer}
                  onFocus={preloadFilterDrawer}
                  onClick={(event) =>
                    openDrawer(event.currentTarget, filter.id)
                  }
                >
                  <span>{filter.label}</span>
                  {filter.badgeCount ? (
                    <span>({filter.badgeCount})</span>
                  ) : null}
                </button>
              ))}
            </div>
            <div className="flex shrink-0 items-center">
              <SortMenu
                sortOptions={sortOptions}
                activeSortBy={activeSortBy}
                onSortChange={handleSortChange}
              />
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="mt-4">
            <FilterChips
              activeFilters={activeFilters}
              filtersData={filtersData}
              priceBuckets={priceBuckets}
              onRemoveOptionValue={(id) =>
                onFilterChange({
                  ...activeFilters,
                  optionValues: activeFilters.optionValues.filter(
                    (value) => value !== id,
                  ),
                })
              }
              onRemovePrice={() =>
                onFilterChange({
                  ...activeFilters,
                  priceMin: undefined,
                  priceMax: undefined,
                })
              }
              onRemoveAvailability={() =>
                onFilterChange({ ...activeFilters, availability: undefined })
              }
              onClearAll={clearFilters}
            />
          </div>
        )}
      </div>

      <LazyOverlay
        load={importOverlay}
        open={drawerOpen}
        onCancel={() => setDrawerOpen(false)}
      >
        {(FilterDrawer) => (
          <FilterDrawer
            open={drawerOpen}
            onOpenChange={setDrawerOpen}
            filtersData={filtersData}
            draft={draft}
            onDraftChange={setDraft}
            priceBuckets={priceBuckets}
            expandedSection={expandedSection}
            onToggleSection={(sectionId) =>
              setExpandedSection((current) =>
                current === sectionId ? null : sectionId,
              )
            }
            onApply={applyDraft}
            onCloseAutoFocus={() => openerRef.current?.focus()}
          />
        )}
      </LazyOverlay>
    </>
  );
}
