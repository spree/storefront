import { BuyingForMenu } from "@/components/company/BuyingForMenu";
import { BuyingForName } from "@/components/company/BuyingForName";
import { getBuyingOffer } from "@/lib/data/buying-offer";

/**
 * Shows a company buyer, on any page, whom they buy for: the name of their
 * only company, or a choice between several. Reads cookies: give it a
 * `Suspense` boundary of its own.
 */
export async function BuyingForOffer({
  variant,
}: {
  variant: "header" | "menu";
}) {
  const offer = await getBuyingOffer();
  if (!offer) return null;
  if (offer.kind === "name") {
    return <BuyingForName name={offer.name} variant={variant} />;
  }
  const { choices, companyId, outdated } = offer;
  return (
    <BuyingForMenu
      choices={choices}
      companyId={companyId}
      outdated={outdated}
      variant={variant}
    />
  );
}
