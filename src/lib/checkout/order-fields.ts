import type { Cart } from "@spree/sdk";
import type { ShopperFields } from "@/lib/custom-fields";

/** The order fields a shopper fills in at checkout, and what the cart holds for them. */
export type CheckoutOrderFields = ShopperFields;

type Requirement = Cart["requirements"][number];

/**
 * Whether a requirement is about a custom field: a required one left empty, or
 * a value the store's own rule refuses. It then names the field by its
 * `full_key`, and only those hold a dot. The code cannot tell, as each rule may
 * have its own.
 */
export function isCustomFieldRequirement(requirement: Requirement): boolean {
  return requirement.field.includes(".");
}

/**
 * Whether a requirement is the payment itself, which only paying clears. Other
 * requirements the server files under the `payment` step — required order
 * fields among them — have to be met before the card is charged. So does a gift
 * card or store credit on a cart it cannot pay for: the shopper has to remove
 * it, and completion refuses the order however the rest is paid.
 */
export function isPaymentRequirement(requirement: Requirement): boolean {
  return (
    requirement.field === "payment" &&
    requirement.code !== "gift_card_paid_with_balance"
  );
}
