import { Suspense } from "react";
import { CartBuyingFor } from "@/components/cart/CartBuyingFor";
import { getBuyingChoices } from "@/lib/data/buying-for";
import { CartPageContent } from "./CartPageContent";

export default function CartPage() {
  return (
    <CartPageContent
      // The cart doesn't wait for it: most shoppers buy for no company.
      buyingFor={
        <Suspense>
          <CartBuyingFor choices={getBuyingChoices()} />
        </Suspense>
      }
    />
  );
}
