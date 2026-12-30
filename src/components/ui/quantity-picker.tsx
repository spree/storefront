"use client";

import type * as React from "react";
import { Minus, Plus } from "@/components/ui/icons";
import {
  type QuantityInputOptions,
  useQuantityInput,
} from "@/hooks/useQuantityInput";
import { isRestricted } from "@/lib/quantity-rules";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export interface QuantityPickerProps extends QuantityInputOptions {
  decrementLabel: string;
  incrementLabel: string;
  quantityLabel: string;
  /** Id of the text that says which quantities can be ordered. */
  describedBy?: string;
  disabled?: boolean;
  size?: "sm" | "lg";
  /** Owner overrides for the outer border box, such as a taller height. */
  className?: string;
}

export function QuantityPicker({
  decrementLabel,
  incrementLabel,
  quantityLabel,
  describedBy,
  disabled = false,
  size = "sm",
  className,
  ...options
}: QuantityPickerProps): React.JSX.Element {
  const { canDecrease, decrease, increase, inputProps } =
    useQuantityInput(options);

  const buttonClass = cn(
    "h-full rounded-none border-0 hover:bg-transparent hover:text-muted-foreground disabled:opacity-30",
    size === "lg" ? "w-12" : "w-8",
  );
  const inputClass = cn(
    "h-full bg-transparent text-center font-light tabular-nums outline-none disabled:opacity-50",
    size === "lg" ? "text-body" : "text-sm",
    // Minimums and multiples make for longer numbers.
    options.rule && isRestricted(options.rule) ? "w-12" : "w-8",
  );

  return (
    <div
      className={cn(
        "flex shrink-0 items-center rounded-none border bg-background transition-colors focus-within:border-foreground",
        size === "lg"
          ? "h-12 border-foreground"
          : "h-9 border-input hover:border-foreground/40",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size={null}
        className={buttonClass}
        disabled={disabled || !canDecrease}
        onClick={decrease}
        aria-label={decrementLabel}
      >
        <Minus className={size === "lg" ? "size-4" : "size-3.5"} />
      </Button>
      <input
        {...inputProps}
        disabled={disabled}
        aria-label={quantityLabel}
        aria-describedby={describedBy}
        className={inputClass}
      />
      <Button
        type="button"
        variant="ghost"
        size={null}
        className={buttonClass}
        disabled={disabled}
        onClick={increase}
        aria-label={incrementLabel}
      >
        <Plus className={size === "lg" ? "size-4" : "size-3.5"} />
      </Button>
    </div>
  );
}
