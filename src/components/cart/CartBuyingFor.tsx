"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { use } from "react";
import { BuyingForSelect } from "@/components/company/BuyingForSelect";
import { useCart } from "@/contexts/CartContext";
import { type BuyingChoices, buyingForView, cartBuyer } from "@/lib/companies";

const LABEL_ID = "cart-buying-for";

/** Lets a company buyer say who the cart is for, so it shows their prices. */
export function CartBuyingFor({
  choices: promise,
}: {
  choices: Promise<BuyingChoices | null>;
}) {
  const choices = use(promise);
  const t = useTranslations("buyingFor");
  const router = useRouter();
  const { cart, updating, buyFor } = useCart();
  if (!cart || !choices) return null;
  if (!buyingForView(cartBuyer(cart, choices), choices)) return null;

  const choose = async (companyId: string | null) => {
    // A refusal means the list is out of date, so it is read again.
    if (!(await buyFor(companyId))) router.refresh();
  };

  return (
    <section className="space-y-2 border-y border-border py-5">
      <h2 id={LABEL_ID} className="text-sm font-light text-muted-foreground">
        {t("title")}
      </h2>
      <BuyingForSelect
        cart={cart}
        choices={choices}
        labelledBy={LABEL_ID}
        disabled={updating}
        onChoose={choose}
        className="w-full sm:w-80"
      />
    </section>
  );
}
