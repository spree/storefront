import { cache } from "react";
import { BuyingForMenu } from "@/components/company/BuyingForMenu";
import { BUYING_CHOICE } from "@/lib/companies";
import { getBuyingChoices } from "@/lib/data/buying-for";
import { getBuyingCompanyId, getBuyingNote } from "@/lib/spree";

/** Once for the header and the mobile menu, which both show it. */
const readChoices = cache(async () => {
  // Noted at sign-in, so nobody without a choice costs a request here.
  if ((await getBuyingNote()) !== BUYING_CHOICE) return null;
  const [choices, companyId] = await Promise.all([
    getBuyingChoices(),
    getBuyingCompanyId(),
  ]);
  return choices && { choices, companyId: companyId ?? null };
});

/**
 * Lets a customer with several companies choose, on any page, which one they
 * buy for. Reads cookies: give it a `Suspense` boundary of its own.
 */
export async function BuyingForOffer({
  variant,
}: {
  variant: "header" | "menu";
}) {
  const offer = await readChoices();
  return offer && <BuyingForMenu {...offer} variant={variant} />;
}
