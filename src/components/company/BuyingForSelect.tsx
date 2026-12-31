"use client";

import type { Cart } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import { type BuyingChoices, buyingForView, cartBuyer } from "@/lib/companies";

const PERSONAL = "personal";

interface BuyingForSelectProps {
  cart: Pick<Cart, "company_id" | "company_name">;
  choices: BuyingChoices;
  /** The id of the heading that names the select. */
  labelledBy: string;
  /** The id of an error on the page. It takes the place of the select's own. */
  errorId?: string;
  disabled?: boolean;
  /** Gets the chosen company, or null for the customer themselves. */
  onChoose: (companyId: string | null) => void;
  /** Keeps the hint for screen readers, where there is no room below. */
  hideHint?: boolean;
  className?: string;
}

/**
 * Who the cart is for: a select, or only the name when there is one company
 * and nothing to choose. The cart decides what it shows, so a refused choice
 * goes back to the one before.
 */
export function BuyingForSelect({
  cart,
  choices,
  labelledBy,
  errorId,
  disabled,
  onChoose,
  hideHint,
  className,
}: BuyingForSelectProps) {
  const t = useTranslations("buyingFor");
  const buyer = cartBuyer(cart, choices);
  const view = buyingForView(buyer, choices);
  if (!view) return null;

  if (view === "name") {
    return (
      <p className="text-body font-light text-foreground">
        {choices.companies[0].name}
      </p>
    );
  }

  const undecided = buyer.kind === "undecided" || buyer.kind === "lost";
  const hintId = `${labelledBy}-hint`;

  return (
    <div className="space-y-2">
      <NativeSelect
        className={className}
        aria-labelledby={labelledBy}
        aria-describedby={errorId ?? (undecided ? hintId : undefined)}
        aria-invalid={undecided || Boolean(errorId) || undefined}
        value={
          buyer.kind === "company"
            ? buyer.companyId
            : buyer.kind === "personal"
              ? PERSONAL
              : ""
        }
        disabled={disabled}
        onChange={({ target: { value } }) =>
          onChoose(value === PERSONAL ? null : value)
        }
      >
        {undecided && (
          <NativeSelectOption value="" disabled>
            {t("choose")}
          </NativeSelectOption>
        )}
        {choices.personal && (
          <NativeSelectOption value={PERSONAL}>
            {t("myself")}
          </NativeSelectOption>
        )}
        {choices.companies.map(({ id, name, depth }) => (
          <NativeSelectOption key={id} value={id}>
            {`${"– ".repeat(depth)}${name}`}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {undecided && !errorId && (
        <p
          id={hintId}
          className={
            hideHint ? "sr-only" : "text-sm font-light text-destructive"
          }
        >
          {buyer.kind === "lost"
            ? t("lost", { company: cart.company_name ?? "" })
            : t("undecided")}
        </p>
      )}
    </div>
  );
}
