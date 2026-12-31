"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useId } from "react";
import { BuyingForName } from "@/components/company/BuyingForName";
import { BuyingForSelect } from "@/components/company/BuyingForSelect";
import { useCart } from "@/contexts/CartContext";
import { type BuyingChoices, buyingForView, cartBuyer } from "@/lib/companies";
import { noteNewChoice } from "@/lib/data/buying-for";
import { cn } from "@/lib/utils";
import { whileUsingCart } from "@/lib/utils/cart-lock";

interface BuyingForPickerProps {
  choices: BuyingChoices;
  /** The company the page was rendered for, shown until the cart is known. */
  companyId: string | null;
  /** Their companies changed since they were last noted (`noteNewChoice`). */
  outdated: boolean;
  /** `header`: one line in the bar above the header. `menu`: a block. */
  variant: "header" | "menu";
}

/** Who the customer buys for while they browse. The pages and the cart follow. */
export function BuyingForPicker({
  choices,
  companyId,
  outdated,
  variant,
}: BuyingForPickerProps) {
  const t = useTranslations("buyingFor");
  const router = useRouter();
  const labelId = useId();
  const { cart, cartKnown, buyingCompanyId, updating, buyFor, refreshCart } =
    useCart();
  const purchase = cart ?? {
    company_id: cartKnown ? buyingCompanyId : companyId,
    company_name: null,
  };

  // Only a Server Action can write the note, and a page can't call one itself.
  // The bar is on every page, the menu only once it was opened. It can name the
  // company the pages are for from then on, which the cart is read again to show.
  const mustNote = outdated && variant === "header";
  useEffect(() => {
    if (!mustNote) return;
    whileUsingCart(noteNewChoice)
      .then(() => refreshCart())
      .catch(() => undefined);
  }, [mustNote, refreshCart]);

  const view = buyingForView(cartBuyer(purchase, choices), choices);
  if (!view) return null;
  // The cart let go of a company they lost, and one is left.
  if (view === "name") {
    return <BuyingForName name={choices.companies[0].name} variant={variant} />;
  }

  const choose = async (chosen: string | null) => {
    // A refusal means the list is out of date, so it is read again.
    if (!(await buyFor(chosen))) router.refresh();
  };
  const inHeader = variant === "header";

  return (
    <div className={inHeader ? "flex items-center gap-2" : "space-y-2"}>
      <span
        id={labelId}
        className="shrink-0 text-sm font-light text-muted-foreground"
      >
        {t("title")}
      </span>
      <BuyingForSelect
        cart={purchase}
        choices={choices}
        labelledBy={labelId}
        disabled={updating || !cartKnown}
        onChoose={choose}
        hideHint={inHeader}
        className={cn(
          inHeader
            ? "max-w-40 space-y-0 [&_select]:h-8 [&_select]:truncate [&_select]:border-transparent [&_select]:bg-transparent [&_select]:pr-7 [&_select]:pl-1 [&_select]:text-sm [&_svg]:right-1"
            : "w-full",
        )}
      />
    </div>
  );
}
