"use client";

import type { OptionType, Variant } from "@spree/sdk";
import { Toggle } from "@ui-sdk/react/toggle";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { cn } from "@/lib/utils";

interface VariantPickerProps {
  variants: Variant[];
  optionTypes: OptionType[];
  selectedVariant: Variant | null;
  onVariantChange: (variant: Variant | null) => void;
}

export function VariantPicker({
  variants,
  optionTypes,
  selectedVariant,
  onVariantChange,
}: VariantPickerProps) {
  const t = useTranslations("products");
  const optionValuesMap = useMemo(() => {
    const map: Record<string, Set<string>> = {};

    optionTypes.forEach((optionType) => {
      map[optionType.id] = new Set();
    });

    variants.forEach((variant) => {
      variant.option_values.forEach((optionValue) => {
        if (map[optionValue.option_type_id]) {
          map[optionValue.option_type_id].add(optionValue.name);
        }
      });
    });

    return map;
  }, [variants, optionTypes]);

  const selectedOptions = useMemo(() => {
    const options: Record<string, string> = {};
    if (selectedVariant) {
      selectedVariant.option_values.forEach((ov) => {
        options[ov.option_type_id] = ov.name;
      });
    }
    return options;
  }, [selectedVariant]);

  const { variantOptionMaps, optionValueDetailsMap } = useMemo(() => {
    const maps = variants.map((variant) => {
      const optionsMap: Record<string, string> = {};
      variant.option_values.forEach((ov) => {
        optionsMap[ov.option_type_id] = ov.name;
      });
      return { variant, optionsMap };
    });

    const detailsMap: Record<string, (typeof variants)[0]["option_values"][0]> =
      {};
    for (const variant of variants) {
      for (const ov of variant.option_values) {
        const key = `${ov.option_type_id}:${ov.name}`;
        if (!detailsMap[key]) {
          detailsMap[key] = ov;
        }
      }
    }

    return { variantOptionMaps: maps, optionValueDetailsMap: detailsMap };
  }, [variants]);

  const findVariant = (newOptions: Record<string, string>): Variant | null => {
    const optionCount = Object.keys(newOptions).length;
    return (
      variantOptionMaps.find(
        ({ variant, optionsMap }) =>
          variant.option_values.length === optionCount &&
          Object.entries(newOptions).every(
            ([typeId, value]) => optionsMap[typeId] === value,
          ),
      )?.variant || null
    );
  };

  const isOptionAvailable = (
    optionTypeId: string,
    optionValue: string,
  ): boolean => {
    const testOptions = { ...selectedOptions, [optionTypeId]: optionValue };
    return variantOptionMaps.some(({ optionsMap }) =>
      Object.entries(testOptions).every(
        ([typeId, value]) => optionsMap[typeId] === value,
      ),
    );
  };

  const isOptionPurchasable = (
    optionTypeId: string,
    optionValue: string,
  ): boolean => {
    const testOptions = { ...selectedOptions, [optionTypeId]: optionValue };
    return variantOptionMaps.some(
      ({ variant, optionsMap }) =>
        variant.purchasable &&
        Object.entries(testOptions).every(
          ([typeId, value]) => optionsMap[typeId] === value,
        ),
    );
  };

  const handleOptionSelect = (optionTypeId: string, optionValue: string) => {
    const newOptions = { ...selectedOptions, [optionTypeId]: optionValue };
    const newVariant = findVariant(newOptions);
    onVariantChange(newVariant);
  };

  const getOptionValueDetails = (
    optionTypeId: string,
    optionValueName: string,
  ): Variant["option_values"][0] | null => {
    return optionValueDetailsMap[`${optionTypeId}:${optionValueName}`] || null;
  };

  if (optionTypes.length === 0) {
    return null;
  }

  return (
    // One joined, bordered row: a cell per option type, stacked on phones.
    <div className="flex flex-col border border-foreground sm:flex-row">
      {optionTypes.map((optionType) => {
        const values = Array.from(optionValuesMap[optionType.id] || []);
        const selectedValue = selectedOptions[optionType.id];
        const isColor = optionType.kind === "color_swatch";
        const selectedLabel = selectedValue
          ? getOptionValueDetails(optionType.id, selectedValue)?.label ||
            selectedValue
          : null;
        // A single value is no choice: the cell just names it.
        const isFixed = values.length === 1 && selectedValue === values[0];

        return (
          <fieldset
            key={optionType.id}
            className="min-w-0 flex-1 border-t border-foreground px-4 first:border-t-0 sm:border-t-0 sm:border-l sm:first:border-l-0"
          >
            <legend className="sr-only">
              {optionType.label}
              {selectedLabel ? `: ${selectedLabel}` : ""}
            </legend>
            <div className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span
                aria-hidden="true"
                className="mr-1 shrink-0 text-sm text-muted-foreground"
              >
                {optionType.label}
              </span>

              {isFixed ? (
                <span className="text-body text-muted-foreground">
                  {selectedLabel}
                </span>
              ) : (
                <div
                  className={cn(
                    "flex flex-wrap items-center",
                    isColor ? "gap-1.5" : "gap-x-1 gap-y-0.5",
                  )}
                >
                  {values.map((value) => {
                    const optionValue = getOptionValueDetails(
                      optionType.id,
                      value,
                    );
                    const label = optionValue?.label || value;
                    const isSelected = selectedValue === value;
                    const isAvailable = isOptionAvailable(optionType.id, value);
                    const isPurchasable = isOptionPurchasable(
                      optionType.id,
                      value,
                    );

                    return (
                      // A Toggle, not a plain button, so the agent bridge
                      // lists each option with its pressed state.
                      <Toggle
                        key={value}
                        aria-label={
                          isColor
                            ? isPurchasable
                              ? label
                              : `${label} ${t("outOfStockVariant")}`
                            : undefined
                        }
                        pressed={isSelected}
                        title={isColor ? label : undefined}
                        onPressedChange={() =>
                          handleOptionSelect(optionType.id, value)
                        }
                        disabled={!isAvailable}
                        className={cn(
                          "relative cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground disabled:cursor-not-allowed disabled:opacity-35",
                          isColor
                            ? "inline-flex size-8 items-center justify-center rounded-full"
                            : "flex h-10 min-w-8 items-center justify-center px-2 text-body font-light",
                          isColor && isSelected && "ring-1 ring-foreground",
                          isColor &&
                            !isSelected &&
                            "hover:ring-1 hover:ring-foreground/30",
                          !isColor &&
                            isSelected &&
                            "text-foreground underline decoration-1 underline-offset-4",
                          !isColor &&
                            !isSelected &&
                            "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {isColor ? (
                          <span
                            aria-hidden="true"
                            className="size-6 rounded-full border border-foreground/15 bg-muted"
                            style={
                              optionValue?.image_url
                                ? {
                                    backgroundImage: `url(${optionValue.image_url})`,
                                    backgroundPosition: "center",
                                    backgroundSize: "cover",
                                  }
                                : optionValue?.color_code
                                  ? { backgroundColor: optionValue.color_code }
                                  : undefined
                            }
                          />
                        ) : (
                          <span>
                            {label}
                            {!isPurchasable && (
                              <span className="sr-only">
                                {" "}
                                {t("outOfStockVariant")}
                              </span>
                            )}
                          </span>
                        )}
                        {!isPurchasable && (
                          <span
                            aria-hidden="true"
                            className={cn(
                              "pointer-events-none absolute bg-current opacity-65",
                              isColor
                                ? "h-px w-9 rotate-45"
                                : "inset-x-1 top-1/2 h-px -translate-y-1/2",
                            )}
                          />
                        )}
                      </Toggle>
                    );
                  })}
                </div>
              )}

              {isColor && !isFixed && selectedLabel && (
                <span
                  aria-hidden="true"
                  className="ml-auto text-body text-foreground"
                >
                  {selectedLabel}
                </span>
              )}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}
