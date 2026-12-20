// What checkout decides from the cart alone. Pure functions over the cart's
// `requirements` and state, so any checkout page, however it is built, asks
// the same questions the same way.

import type { Cart } from "@spree/sdk";
import {
  type CheckoutOrderFields,
  CUSTOM_FIELD_REQUIRED,
  isPaymentRequirement,
} from "./order-fields";

/** One thing the cart still needs before it can become an order. */
export type Requirement = Cart["requirements"][number];

/** Every requirement the cart has not met yet, as the API lists them. */
export function missingRequirements(cart: Pick<Cart, "requirements">) {
  return cart.requirements ?? [];
}

/** The unmet requirements filed under one checkout step, such as `address`. */
export function requirementsForStep(
  cart: Pick<Cart, "requirements">,
  step: string,
): Requirement[] {
  return missingRequirements(cart).filter(
    (requirement) => requirement.step === step,
  );
}

/**
 * The unmet requirements to clear before the shopper pays: all but the
 * payment itself, which paying clears. What the API files under the payment
 * step, required order fields among them, stays in, since completion refuses
 * the order otherwise and leaves the payment taken.
 */
export function requirementsBeforePayment(
  cart: Pick<Cart, "requirements">,
): Requirement[] {
  return missingRequirements(cart).filter(
    (requirement) => !isPaymentRequirement(requirement),
  );
}

/**
 * Whether the shopper may go on to pay and place the order: every requirement
 * but the payment itself is met.
 */
export function canPlaceOrder(cart: Pick<Cart, "requirements">): boolean {
  return requirementsBeforePayment(cart).length === 0;
}

/**
 * Whether the checkout is over and the cart became an order, so the shopper
 * belongs on the order-placed page rather than in checkout.
 */
export function isCheckoutComplete(
  cart: Pick<Cart, "current_step"> | null | undefined,
): boolean {
  return cart?.current_step === "complete";
}

/**
 * Whether checkout asks for a purchase order number: for any company buyer,
 * and as a must for a company that requires one.
 */
export function asksForPurchaseOrder(
  cart: Pick<Cart, "company_id" | "po_number_required">,
): boolean {
  return Boolean(cart.company_id || cart.po_number_required);
}

/**
 * The sections of the standard checkout page a requirement is reported in:
 * `address`, `po` (the purchase order number), `shipping`, `order-fields`,
 * `payment`, or the requirement's own step for one the page has no section
 * for (the cart step's, say).
 */
export type CheckoutSection =
  | "address"
  | "po"
  | "shipping"
  | "order-fields"
  | "payment"
  | (string & {});

/** Requirement messages, grouped where checkout shows them. */
export interface RequirementMessages {
  /**
   * By `CheckoutSection`. A section listed with no messages has them beside
   * its fields instead.
   */
  bySection: Record<string, string[]>;
  /** By order field `full_key`, for the inputs of the order fields section. */
  byOrderField: Record<string, string[]>;
}

/**
 * Where each requirement to clear before payment is reported.
 *
 * A required order field goes beside its own input when checkout shows that
 * field, and to the order fields section when the fields could not be read.
 * A line item's own required field shares the code but names its line, so it
 * is never one of these. A missing purchase order number goes to its section
 * when the company requires one; everything else goes to the section of its
 * step.
 */
export function requirementMessages(
  cart: Pick<Cart, "requirements" | "po_number_required">,
  orderFields: Pick<CheckoutOrderFields, "definitions" | "failed">,
): RequirementMessages {
  const bySection: Record<string, string[]> = {};
  const byOrderField: Record<string, string[]> = {};
  const orderFieldKeys = new Set(
    orderFields.definitions.map((definition) => definition.full_key),
  );

  for (const requirement of requirementsBeforePayment(cart)) {
    const isOrderField =
      requirement.code === CUSTOM_FIELD_REQUIRED && !requirement.line_item_id;
    if (isOrderField && orderFields.failed) {
      bySection["order-fields"] = [
        ...(bySection["order-fields"] ?? []),
        requirement.message,
      ];
      continue;
    }
    if (isOrderField && orderFieldKeys.has(requirement.field)) {
      byOrderField[requirement.field] = [
        ...(byOrderField[requirement.field] ?? []),
        requirement.message,
      ];
      bySection["order-fields"] ??= [];
      continue;
    }

    const section = sectionOf(requirement, cart);
    bySection[section] = [...(bySection[section] ?? []), requirement.message];
  }

  return { bySection, byOrderField };
}

function sectionOf(
  requirement: Requirement,
  cart: Pick<Cart, "po_number_required">,
): CheckoutSection {
  if (requirement.field === "po_number" && cart.po_number_required) return "po";
  if (requirement.step === "delivery") return "shipping";
  return requirement.step;
}

/**
 * The cart's line items and quantities as one string, to tell whether two
 * copies of the cart hold the same items. Totals are left out: checkout
 * changes them (a discount, a delivery) without touching the items.
 */
export function cartItemsFingerprint(
  cart: Pick<Cart, "items"> | null | undefined,
): string {
  if (!cart) return "";
  return (cart.items ?? [])
    .map((item) => `${item.id}:${item.quantity}`)
    .join(",");
}

/**
 * The delivery the shopper is looking at: each shipment's selected option, as
 * named and priced. Ids are left out, because a rebuild that keeps the choice
 * (after a corrected phone number, say) issues new ones.
 */
export function deliveryFingerprint(
  cart: Pick<Cart, "fulfillments"> | null | undefined,
): string {
  if (!cart) return "";
  return (cart.fulfillments ?? [])
    .map((fulfillment) => {
      const rate = fulfillment.delivery_rates.find((option) => option.selected);
      return `${rate?.name ?? ""}:${rate?.display_cost ?? ""}`;
    })
    .join(",");
}

/**
 * Whether the delivery changed between what the shopper saw and the cart now:
 * saving an address can have the API pick a delivery the shopper has not seen.
 */
export function deliveryChanged(
  shown: Pick<Cart, "fulfillments"> | null | undefined,
  current: Pick<Cart, "fulfillments"> | null | undefined,
): boolean {
  return deliveryFingerprint(current) !== deliveryFingerprint(shown);
}
