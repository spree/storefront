import type { Cart, Fulfillment } from "@spree/sdk";
import {
  type CheckoutOrderFields,
  isCustomFieldRequirement,
  isPaymentRequirement,
} from "./order-fields";

/** One thing the cart still needs before it can become an order. */
type Requirement = Cart["requirements"][number];

// ── Requirements ──────────────────────────────────────────────────────

/** Every requirement the cart has not met yet, as the API lists them. */
export function missingRequirements(
  cart: Pick<Cart, "requirements">,
): Requirement[] {
  // A placed order read back as a cart (`getCheckoutOrder`) carries none.
  return cart.requirements ?? [];
}

/** The unmet requirements Spree files under one checkout step, such as `address`. */
export function requirementsForStep(
  cart: Pick<Cart, "requirements">,
  step: string,
): Requirement[] {
  return missingRequirements(cart).filter(
    (requirement) => requirement.step === step,
  );
}

/**
 * The unmet requirements to clear before the shopper pays: all but the payment
 * itself, which is created when they pay. What Spree files under the payment
 * step, required order fields among them, stays in: completion refuses the
 * order otherwise, leaving the payment taken.
 */
export function requirementsBeforePayment(
  cart: Pick<Cart, "requirements">,
): Requirement[] {
  return missingRequirements(cart).filter(
    (requirement) => !isPaymentRequirement(requirement),
  );
}

/**
 * Whether the cart itself has all it needs but the payment.
 *
 * This is not permission to charge. The cart cannot know whether a guest
 * accepted the policies, whether something typed is still unsaved, or whether
 * the delivery changed since the shopper last saw it (`deliveryChanged`). The
 * page checks those before it takes a payment, and reads the cart afresh. A
 * checkout that is already over (`isCheckoutComplete`) lacks nothing either.
 */
export function canPlaceOrder(cart: Pick<Cart, "requirements">): boolean {
  return requirementsBeforePayment(cart).length === 0;
}

// What a wallet's sheet brings: an email, an address, a delivery and a payment.
// Another address can also clear the two about where the order goes.
const MET_BY_WALLET = new Set([
  "email_required",
  "ship_address_required",
  "ship_address_outside_market",
  "delivery_method_required",
  "delivery_unavailable",
  "payment_required",
]);

/**
 * Whether a wallet's sheet can bring all the cart still needs. It charges from
 * there, before the checkout form is seen, and cannot ask for a purchase order
 * number, an order field or whatever a rule of the store's own is about.
 */
export function walletCanMeetRequirements(
  cart: Pick<Cart, "requirements">,
): boolean {
  return missingRequirements(cart).every((requirement) =>
    MET_BY_WALLET.has(requirement.code),
  );
}

/** Requirement messages, grouped where checkout shows them. */
interface RequirementMessages {
  /**
   * By section of the page: `address`, `po`, `shipping`, `order-fields`, or the
   * requirement's own step. The keys are in the order Spree lists the
   * requirements, and the page scrolls to the first. A section with no messages
   * shows them beside its inputs, and is listed so the page can scroll there.
   */
  bySection: Record<string, string[]>;
  /** By order field `full_key`, for the inputs of the order fields section. */
  byOrderField: Record<string, string[]>;
}

/** Where to show each requirement the shopper has to clear before paying. */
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
    // A line's own required field names its line; it is not an order field, so
    // it never goes beside those inputs.
    const isOrderField =
      isCustomFieldRequirement(requirement) && !requirement.line_item_id;

    if (
      isOrderField &&
      !orderFields.failed &&
      orderFieldKeys.has(requirement.field)
    ) {
      byOrderField[requirement.field] ??= [];
      byOrderField[requirement.field].push(requirement.message);
      bySection["order-fields"] ??= [];
      continue;
    }

    // With the fields unreadable, the message goes where they would be, beside
    // the offer to load them again.
    const section =
      isOrderField && orderFields.failed
        ? "order-fields"
        : sectionOf(requirement, cart);
    bySection[section] ??= [];
    bySection[section].push(requirement.message);
  }

  return { bySection, byOrderField };
}

function sectionOf(
  requirement: Requirement,
  cart: Pick<Cart, "po_number_required">,
): string {
  if (requirement.field === "po_number" && cart.po_number_required) return "po";
  if (requirement.step === "delivery") return "shipping";
  return requirement.step;
}

// ── The state of the cart ─────────────────────────────────────────────

/**
 * Whether the checkout is over and the cart became an order, so the shopper
 * belongs on the order-placed page.
 */
export function isCheckoutComplete(
  cart: Pick<Cart, "current_step"> | null | undefined,
): boolean {
  return cart?.current_step === "complete";
}

/**
 * Whether checkout asks for a purchase order number: company buyers only, and
 * mandatory for a company that requires one.
 */
export function asksForPurchaseOrder(
  cart: Pick<Cart, "company_id" | "po_number_required">,
): boolean {
  return Boolean(cart.company_id || cart.po_number_required);
}

/** Whether billing starts out as "Same as shipping address" for this cart. */
export function billingFollowsShipping(
  cart: Pick<Cart, "billing_address" | "shipping_eq_billing_address">,
): boolean {
  return !cart.billing_address || !!cart.shipping_eq_billing_address;
}

/**
 * Whether an order has a positive payable total. Express Checkout requires a
 * positive `amount`; a null total (money fields hidden for a prices-hidden
 * guest cart) or a zero total has no valid payable amount, so the caller must
 * skip Express Checkout entirely rather than send `amount: 0`.
 */
export function hasPayableTotal(
  cart: Pick<Cart, "total" | "item_total">,
): boolean {
  const total = cart.total ?? cart.item_total;
  if (total == null) return false;
  const n = Number(total);
  return Number.isFinite(n) && n > 0;
}

/**
 * Fingerprint of line-item state only, to tell whether two copies of the cart
 * hold the same items.
 *
 * Intentionally excludes discount/total/tax/delivery fields: those change as a
 * result of checkout-page mutations (apply discount, select shipping, etc.)
 * that update checkout's cart but not the one in CartContext, and those
 * legitimate divergences must not read as a stale cart. Line items don't change
 * from checkout-page mutations.
 */
export function cartItemsFingerprint(
  cart: Pick<Cart, "items"> | null | undefined,
): string {
  return (cart?.items ?? [])
    .map((item) => `${item.id}:${item.quantity}`)
    .join(",");
}

// ── Delivery ──────────────────────────────────────────────────────────

/**
 * Whether every delivery the cart holds is a digital one, so checkout has no
 * shipping address or delivery method to ask for. Read from the cart's own
 * fulfillments, which the backend proposes for a digital-only cart without
 * any address. A cart with none yet is not treated as digital: until the
 * backend has proposed its deliveries, the address form stays in place.
 * A canceled fulfillment delivers nothing, so it has no say.
 */
export function isDigitalOnly(
  fulfillments: Fulfillment[] | null | undefined,
): boolean {
  const live = (fulfillments ?? []).filter((f) => f.status !== "canceled");
  return live.length > 0 && live.every((f) => f.fulfillment_type === "digital");
}

/**
 * Whether the cart now holds a delivery other than the one the shopper saw:
 * saving an address has the server pick one they have not seen. A digital-only
 * cart shows no delivery to choose, so nothing changed for the shopper.
 *
 * Report it together with any unmet requirement. The fresh cart becomes what
 * the next press compares against, so this comparison is the only one that can
 * tell.
 */
export function deliveryChanged(
  shown: Pick<Cart, "fulfillments">,
  fresh: Pick<Cart, "fulfillments">,
): boolean {
  return (
    !isDigitalOnly(fresh.fulfillments) &&
    deliveryFingerprint(fresh) !== deliveryFingerprint(shown)
  );
}

// The delivery the buyer is looking at: each shipment's selected option, as
// named and priced on screen. Ids are left out because a rebuild that keeps
// the choice (after a corrected phone number) issues new ones.
function deliveryFingerprint(cart: Pick<Cart, "fulfillments">): string {
  return (cart.fulfillments ?? [])
    .map((fulfillment) => {
      const rate = fulfillment.delivery_rates.find((option) => option.selected);
      return `${rate?.name ?? ""}:${rate?.display_cost ?? ""}`;
    })
    .join(",");
}
