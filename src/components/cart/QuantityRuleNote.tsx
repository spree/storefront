import { useTranslations } from "next-intl";
import type { QuantityCorrection } from "@/hooks/useQuantityInput";
import {
  isQuantityAllowed,
  isRestricted,
  type QuantityRule,
  quantityAtLeast,
  quantityAtMost,
} from "@/lib/quantity-rules";
import { cn } from "@/lib/utils";

interface QuantityRuleNoteProps {
  /** For the input's `aria-describedby`. */
  id: string;
  rule: QuantityRule;
  /** The quantity the input shows. */
  quantity: number;
  /** Units of the variant the cart holds besides this quantity. */
  alreadyInCart: number;
  correction: QuantityCorrection | null;
  className?: string;
}

/** The rule itself in words. Renders nothing for a variant without one. */
export function QuantityRuleText({
  rule,
  className,
}: {
  rule: QuantityRule;
  className?: string;
}) {
  const t = useTranslations("quantityRules");
  if (!isRestricted(rule)) return null;

  const { minimum, multiple } = rule;
  return (
    <p className={className}>
      {multiple === 1
        ? t("minimum", { minimum })
        : minimum === 1
          ? t("multiple", { multiple })
          : t("minimumAndMultiple", { minimum, multiple })}
    </p>
  );
}

/**
 * Says in words which quantities can be ordered, and what became of a typed one
 * that can't be. Renders nothing for a variant without a rule.
 */
export function QuantityRuleNote({
  id,
  rule,
  quantity,
  alreadyInCart,
  correction,
  className,
}: QuantityRuleNoteProps) {
  const t = useTranslations("quantityRules");
  if (!isRestricted(rule)) return null;

  const lower = quantityAtMost(rule, quantity, alreadyInCart);
  const higher = quantityAtLeast(rule, quantity, alreadyInCart);

  return (
    <div className={cn("text-sm font-light text-muted-foreground", className)}>
      <div id={id}>
        <QuantityRuleText rule={rule} />
        {alreadyInCart > 0 && <p>{t("inCart", { count: alreadyInCart })}</p>}
        {/* The store changed its terms after the item went into the cart. */}
        {!isQuantityAllowed(rule, quantity, alreadyInCart) && (
          <p className="text-destructive">
            {lower === null
              ? t("chooseOne", { quantity, higher })
              : t("chooseBetween", { quantity, lower, higher })}
          </p>
        )}
      </div>
      {/* Always there, so a screen reader hears the text arrive. A correction
          the store then refused never took effect: the quantity shows it. */}
      <p role="status" className="text-foreground">
        {correction?.used === quantity ? t("corrected", { ...correction }) : ""}
      </p>
    </div>
  );
}
