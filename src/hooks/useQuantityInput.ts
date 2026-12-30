import {
  type ChangeEvent,
  type FocusEvent,
  type KeyboardEvent,
  useState,
} from "react";
import {
  NO_QUANTITY_RULE,
  type QuantityRule,
  quantityAtLeast,
  quantityAtMost,
} from "@/lib/quantity-rules";

/** A typed quantity that can't be ordered, and the one used in its place. */
export interface QuantityCorrection {
  typed: number;
  used: number;
}

export interface QuantityInputOptions {
  quantity: number;
  onQuantityChange: (quantity: number) => void;
  /** What the shopper may order. Any quantity from 1 when left out. */
  rule?: QuantityRule;
  /** Units of the variant the cart holds besides this quantity. */
  alreadyInCart?: number;
  /** Told of each quantity set here: the correction made to it, or null. */
  onCorrection?: (correction: QuantityCorrection | null) => void;
}

/**
 * The behaviour of a "- [n] +" stepper. The buttons go to the next quantity
 * that can be ordered. Typing commits on blur or Enter, moved up to one that
 * can be; Escape cancels the edit.
 */
export function useQuantityInput({
  quantity,
  onQuantityChange,
  rule = NO_QUANTITY_RULE,
  alreadyInCart = 0,
  onCorrection,
}: QuantityInputOptions) {
  // Holds the raw text while the shopper types; null means "not editing", so
  // the shown value follows the quantity prop between edits without an effect.
  const [draft, setDraft] = useState<string | null>(null);
  const lower = quantityAtMost(rule, quantity - 1, alreadyInCart);

  const step = (next: number) => {
    onCorrection?.(null);
    onQuantityChange(next);
  };

  const commitDraft = () => {
    if (draft === null) return;
    setDraft(null);
    const typed = Number.parseInt(draft, 10);
    if (Number.isNaN(typed)) return;
    const used = quantityAtLeast(rule, typed, alreadyInCart);
    onCorrection?.(used === typed ? null : { typed, used });
    if (used !== quantity) onQuantityChange(used);
  };

  return {
    editing: draft !== null,
    canDecrease: lower !== null,
    decrease: () => {
      if (lower !== null) step(lower);
    },
    increase: () => step(quantityAtLeast(rule, quantity + 1, alreadyInCart)),
    inputProps: {
      type: "text",
      inputMode: "numeric",
      pattern: "[0-9]*",
      autoComplete: "off",
      value: draft ?? String(quantity),
      onChange: (event: ChangeEvent<HTMLInputElement>) =>
        setDraft(event.target.value.replace(/\D/g, "")),
      onFocus: (event: FocusEvent<HTMLInputElement>) => event.target.select(),
      onBlur: commitDraft,
      onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === "Escape" && draft !== null) {
          // While editing, Escape cancels the edit and nothing else: a stepper
          // inside the cart drawer would close that too. ui-sdk ignores an
          // Escape whose default is prevented; React handles this one first,
          // both listening on the document.
          event.preventDefault();
          event.stopPropagation();
          setDraft(null);
        }
      },
    },
  } as const;
}
