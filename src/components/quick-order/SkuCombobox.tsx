"use client";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { Loader2 } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import type { VariantSuggestion } from "@/lib/quick-order";

interface SkuComboboxProps {
  /** Finds the variants to suggest, in the catalog the buyer orders from. */
  search: (query: string) => Promise<VariantSuggestion[]>;
  /** Names that catalog. What was found in another one is dropped. */
  catalog?: string | null;
  value: string;
  /** Free-text edits (also clears any resolved selection upstream). */
  onValueChange: (value: string) => void;
  /** A variant was picked from the dropdown. */
  onSelect: (suggestion: VariantSuggestion) => void;
  /** The buyer is done typing without picking: find what the text names. */
  onResolve?: () => void;
  /** Caption under the field once a variant is resolved. */
  caption?: string;
  ariaLabel: string;
  disabled?: boolean;
  /** The id of the message that says what is wrong with the SKU. */
  errorId?: string;
}

/**
 * Product search-and-select for a quick-order row. Buyers search by product
 * name (nobody remembers raw SKUs) but the SKU stays visible, since B2B buyers
 * reconcile against it on their own paperwork. Typing a full SKU and tabbing
 * away still resolves directly — the dropdown is additive, not a gate.
 *
 * All state is instance-local, so rows never share a dropdown.
 */
export function SkuCombobox({
  search,
  catalog,
  value,
  onValueChange,
  onSelect,
  onResolve,
  caption,
  ariaLabel,
  disabled,
  errorId,
}: SkuComboboxProps) {
  const t = useTranslations("quickOrder");
  const listboxId = useId();

  const [suggestions, setSuggestions] = useState<VariantSuggestion[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  // Whether the text was searched for. A pasted or picked SKU was not, so
  // having no suggestions says nothing about it.
  const [searchState, setSearchState] = useState<"idle" | "pending" | "done">(
    "idle",
  );
  const [selectedIndex, setSelectedIndex] = useState(-1);

  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const blurTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Monotonic id so a slow earlier response can't overwrite a newer one.
  const requestIdRef = useRef(0);

  const runSearch = async (query: string) => {
    requestIdRef.current += 1;
    const requestId = requestIdRef.current;
    setLoading(true);
    try {
      const results = await search(query);
      if (requestIdRef.current !== requestId) return;
      setSuggestions(results);
    } catch {
      if (requestIdRef.current !== requestId) return;
      setSuggestions([]);
    } finally {
      if (requestIdRef.current === requestId) {
        setLoading(false);
        setSearchState("done");
      }
    }
  };

  /** Forgets what was found, and what is still being searched for. */
  const dropSearch = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    requestIdRef.current += 1;
    setSuggestions([]);
    setSelectedIndex(-1);
    setLoading(false);
    setSearchState("idle");
  };

  const searchedCatalogRef = useRef(catalog);
  const followCatalog = useEffectEvent(() => {
    if (searchedCatalogRef.current === catalog) return;
    searchedCatalogRef.current = catalog;
    if (searchState === "idle") return;
    dropSearch();
    setSearchState(isOpen ? "pending" : "idle");
    if (isOpen) void runSearch(value);
  });
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when it changes
  useEffect(() => followCatalog(), [catalog]);

  const handleChange = (next: string) => {
    onValueChange(next);
    setIsOpen(true);
    setSelectedIndex(-1);
    // Invalidate any in-flight request for the previous query.
    requestIdRef.current += 1;

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (next.trim().length >= 2) {
      setSearchState("pending");
      debounceRef.current = setTimeout(() => runSearch(next), 275);
    } else {
      setSearchState("idle");
      setSuggestions([]);
      setLoading(false);
    }
  };

  const handleSelect = (suggestion: VariantSuggestion) => {
    // This may move the focus away, and there is nothing left to resolve.
    onSelect(suggestion);
    if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
    setIsOpen(false);
    dropSearch();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Enter confirms the text of an input method first, such as a Japanese one.
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      setIsOpen(false);
      return;
    }
    // While suggestions are on screen or on their way, Enter is about them. It
    // must not submit a form that isn't filled in yet. The best match comes
    // first; before it arrives, as after a scan, the text itself is looked up.
    if (
      e.key === "Enter" &&
      (showDropdown || (isOpen && searchState === "pending"))
    ) {
      e.preventDefault();
      const pick = suggestions[Math.max(0, selectedIndex)];
      if (searchState === "done" && pick) handleSelect(pick);
      else onResolve?.();
      return;
    }
    if (!isOpen || suggestions.length === 0) return;

    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < suggestions.length - 1 ? prev + 1 : prev,
        );
        break;
      case "ArrowUp":
        e.preventDefault();
        setSelectedIndex((prev) => (prev > 0 ? prev - 1 : -1));
        break;
    }
  };

  // Delay close so a click on an option lands before blur tears it down.
  const handleBlur = () => {
    blurTimeoutRef.current = setTimeout(() => {
      setIsOpen(false);
      onResolve?.();
    }, 200);
  };

  const showDropdown =
    isOpen && (loading || suggestions.length > 0 || searchState === "done");

  return (
    <div className="relative">
      <Input
        value={value}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => setIsOpen(true)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={t("skuPlaceholder")}
        aria-label={ariaLabel}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        disabled={disabled}
        autoComplete="off"
        role="combobox"
        aria-expanded={showDropdown}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={
          selectedIndex >= 0
            ? `${listboxId}-option-${selectedIndex}`
            : undefined
        }
      />

      {caption && (
        <p className="mt-2 text-sm font-light break-words text-muted-foreground">
          {caption}
        </p>
      )}

      {showDropdown && (
        <div
          className="absolute top-full right-0 left-0 z-50 mt-1 overflow-hidden rounded-none border border-border bg-popover text-popover-foreground shadow-sm"
          onMouseDown={() => {
            if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current);
          }}
        >
          {loading ? (
            <p className="flex items-center justify-center gap-2 p-3 text-sm font-light text-muted-foreground">
              <Loader2
                aria-hidden="true"
                className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
              />
              {t("searching")}
            </p>
          ) : suggestions.length > 0 ? (
            <ul
              id={listboxId}
              role="listbox"
              className="max-h-72 overflow-auto divide-y divide-border"
            >
              {suggestions.map((suggestion, index) => (
                <li
                  key={suggestion.variantId}
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  aria-selected={index === selectedIndex}
                  tabIndex={-1}
                >
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={disabled}
                    onClick={() => handleSelect(suggestion)}
                    className={`flex w-full cursor-pointer items-start justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted ${
                      index === selectedIndex ? "bg-muted" : ""
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-body font-light text-foreground">
                        {suggestion.productName}
                        {suggestion.optionsText
                          ? ` — ${suggestion.optionsText}`
                          : ""}
                      </span>
                      <span className="block truncate font-mono text-sm font-light text-muted-foreground">
                        {suggestion.sku}
                        {!suggestion.purchasable && ` · ${t("outOfStock")}`}
                      </span>
                    </span>
                    {suggestion.displayPrice && (
                      <span className="shrink-0 text-body font-light text-foreground">
                        {suggestion.displayPrice}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-3 text-sm font-light text-muted-foreground">
              {t("noResults")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
