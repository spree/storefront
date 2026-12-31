"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toast } from "sonner";
import type { CompanyRefusal } from "@/lib/companies";
import type { CompanyWrite } from "@/lib/data/companies";
import { whileUsingCart } from "@/lib/utils/cart-lock";

type Refused = Extract<CompanyWrite, { success: false }>;

/**
 * Says why a change to a company was refused. A broken rule comes in Spree's
 * own words, such as "the last member who can manage members can't be
 * removed"; everything else in the storefront's.
 */
export function useCompanyRefusalMessage(): (refused: Refused) => string {
  const t = useTranslations("company.refusals");
  return ({ reason, error }) =>
    reason === "invalid" && error ? error : t(reason);
}

interface Outcome<T> {
  onSuccess?: (data: T) => void;
  /** Shows a refusal; a toast when left out. */
  onRefused?: (message: string, reason: CompanyRefusal) => void;
}

/** Runs a company Server Action from a button or form and reports a refusal. */
export function useCompanyAction() {
  const refusalMessage = useCompanyRefusalMessage();
  const [pending, startTransition] = useTransition();

  const run = <T>(
    action: () => Promise<CompanyWrite<T>>,
    { onSuccess, onRefused = (message) => toast.error(message) }: Outcome<T>,
  ): void => {
    startTransition(async () => {
      // An action that never answered, such as with no connection.
      // In the cart's lock, because a change of the customer's companies can
      // write the one they buy for, and must not undo a choice made meanwhile.
      const result = await whileUsingCart(action).catch(
        (): Refused => ({ success: false, reason: "error", error: "" }),
      );
      if (result.success) onSuccess?.(result.data);
      else onRefused(refusalMessage(result), result.reason);
    });
  };

  return { pending, run };
}
