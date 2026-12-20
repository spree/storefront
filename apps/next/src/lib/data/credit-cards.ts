"use server";

import type { CreditCard } from "@spree/sdk";
import * as payment from "@spree/storefront/payment";
import { updateTag } from "next/cache";
import { customerContext, withAuthRefresh } from "@/lib/spree";
import { actionResult, withFallback } from "./utils";

export async function getCreditCards(): Promise<{ data: CreditCard[] }> {
  return withFallback(
    async () => {
      return withAuthRefresh(async (options) => {
        return payment.listCreditCards(customerContext(options));
      });
    },
    { data: [] } as { data: CreditCard[] },
  );
}

export async function deleteCreditCard(id: string) {
  return actionResult(async () => {
    await withAuthRefresh(async (options) => {
      return payment.deleteCreditCard(customerContext(options), id);
    });
    updateTag("credit-cards");
    return {};
  }, "Failed to delete credit card");
}
