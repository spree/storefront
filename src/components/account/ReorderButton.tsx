"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, CircleAlert, Loader2 } from "@/components/ui/icons";
import { useCart } from "@/contexts/CartContext";
import type { ReorderItem, SkippedReorderItem } from "@/lib/quick-order";
import { AccountMessage } from "./AccountUi";

interface ReorderButtonProps {
  items: ReorderItem[];
  /** Items that can't be added from here, whatever the store sells today. */
  skipped: SkippedReorderItem[];
}

interface Outcome {
  added: number;
  problems: { name: string; reason: string }[];
}

/**
 * Puts an order's items in the current cart, at today's prices, and says which
 * ones it could not add and why.
 */
export function ReorderButton({ items, skipped }: ReorderButtonProps) {
  const t = useTranslations("reorder");
  const { addItems } = useCart();
  const [isAdding, setIsAdding] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const handleClick = async () => {
    setIsAdding(true);
    setOutcome(null);
    const refused = items.length > 0 ? await addItems(items) : [];
    setIsAdding(false);
    // Nothing was sent, and the cart has said so.
    if (!refused) return;

    const problems = skipped.map(({ name, reason }) => ({
      name,
      reason: t(`problems.${reason}`),
    }));
    let added = 0;
    for (const { variantId, name } of items) {
      const refusal = refused.find((item) => item.variantId === variantId);
      if (!refusal) added += 1;
      else {
        problems.push({
          name,
          reason: refusal.message || t(`problems.${refusal.reason}`),
        });
      }
    }
    setOutcome({ added, problems });
  };

  return (
    <div className="mt-6 space-y-4">
      <Button type="button" onClick={handleClick} disabled={isAdding}>
        {isAdding && (
          <Loader2
            aria-hidden="true"
            className="animate-spin motion-reduce:animate-none"
          />
        )}
        {isAdding ? t("adding") : t("action")}
      </Button>
      <p className="text-sm font-light text-muted-foreground">{t("hint")}</p>

      <div role="status" className="space-y-3 empty:hidden">
        {outcome && outcome.added > 0 && (
          <AccountMessage tone="success">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <p>{t("added", { count: outcome.added })}</p>
          </AccountMessage>
        )}
        {outcome && outcome.problems.length > 0 && (
          <AccountMessage tone="error">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <div>
              <p>{t("notAdded", { count: outcome.problems.length })}</p>
              <ul className="mt-2 space-y-1">
                {outcome.problems.map(({ name, reason }, index) => (
                  // Two lines of an order can share a name and a reason.
                  <li key={`${index}-${name}`}>
                    <span className="font-normal">{name}</span>: {reason}
                  </li>
                ))}
              </ul>
            </div>
          </AccountMessage>
        )}
      </div>
    </div>
  );
}
