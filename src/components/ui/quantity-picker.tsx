"use client";

import * as React from "react";
import { Minus, Plus } from "@/components/ui/icons";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export interface QuantityPickerProps {
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  decrementLabel: string;
  incrementLabel: string;
  quantityLabel: string;
  disabled?: boolean;
  size?: "sm" | "lg";
  /** Owner overrides for the outer border box, such as a taller height. */
  className?: string;
}

export function QuantityPicker({
  quantity,
  onQuantityChange,
  decrementLabel,
  incrementLabel,
  quantityLabel,
  disabled = false,
  size = "sm",
  className,
}: QuantityPickerProps): React.JSX.Element {
  // Holds the raw text while the user is typing; null means "not editing",
  // so the displayed value tracks the quantity prop between edits without
  // needing an effect to sync them.
  const [draft, setDraft] = React.useState<string | null>(null);

  const commitDraft = () => {
    if (draft === null) return;
    setDraft(null);
    const parsed = Number.parseInt(draft, 10);
    if (Number.isNaN(parsed)) return;
    const next = Math.max(1, parsed);
    if (next !== quantity) {
      onQuantityChange(next);
    }
  };

  const buttonClass = cn(
    "h-full rounded-none border-0 hover:bg-transparent hover:text-muted-foreground disabled:opacity-30",
    size === "lg" ? "w-12" : "w-8",
  );
  const inputClass =
    size === "lg"
      ? "h-full w-8 bg-transparent text-center text-body font-light tabular-nums outline-none disabled:opacity-50"
      : "h-full w-8 bg-transparent text-center text-sm font-light tabular-nums outline-none disabled:opacity-50";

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
        disabled={disabled || quantity <= 1}
        onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
        aria-label={decrementLabel}
      >
        <Minus className={size === "lg" ? "size-4" : "size-3.5"} />
      </Button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={draft ?? String(quantity)}
        disabled={disabled}
        aria-label={quantityLabel}
        className={inputClass}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
        onFocus={(e) => e.target.select()}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape" && draft !== null) {
            // While editing, Escape cancels the edit and nothing else — the
            // picker can sit inside a dialog (the cart drawer) that would
            // otherwise dismiss on the same keypress. ui-sdk leaves a popup
            // open when an element inside it prevents the key's default.
            e.preventDefault();
            e.stopPropagation();
            setDraft(null);
          }
        }}
      />
      <Button
        type="button"
        variant="ghost"
        size={null}
        className={buttonClass}
        disabled={disabled}
        onClick={() => onQuantityChange(quantity + 1)}
        aria-label={incrementLabel}
      >
        <Plus className={size === "lg" ? "size-4" : "size-3.5"} />
      </Button>
    </div>
  );
}
