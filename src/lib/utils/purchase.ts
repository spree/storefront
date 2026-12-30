/**
 * One checkout, however many orders it produced.
 *
 * A basket that reaches more than one seller is divided at completion into one
 * order per seller, held together by an order group (R1033 → R1033-1, R1033-2).
 * The API answers such a checkout with the group, and a plain one with a bare
 * order. Everything post-purchase the customer sees describes the checkout, not
 * one of its parts, so both shapes are normalized here into the same view and
 * the UI never branches on which came back.
 */

import type {
  Address,
  Cart,
  CurrencyCode,
  CustomField,
  Fulfillment,
  LineItem,
  Order,
  OrderGroup,
  Payment,
  StockLocation,
} from "@spree/sdk";
import { isOrderGroup, isZeroMoney, sumMoney } from "@spree/sdk";

/** What a completed checkout comes back as. */
export type CompletedPurchase = Order | OrderGroup;

/**
 * What to expand when reading a completed checkout, for `toPurchase`: the
 * order's custom fields, which a split checkout holds on each of its orders.
 */
export const PURCHASE_EXPAND = ["custom_fields", "orders.custom_fields"];

/**
 * What the account's order page expands: also what the shopper wrote on each
 * item, which ordering it again can't repeat.
 */
export const ORDER_DETAIL_EXPAND = [
  ...PURCHASE_EXPAND,
  "items.custom_fields",
  "orders.items.custom_fields",
];

/**
 * One order inside the checkout — a single-seller checkout has exactly one,
 * a split checkout one per seller, each with its own items and delivery.
 */
export interface PurchaseSegment {
  id: string;
  number: string;
  items: LineItem[];
  fulfillments: Fulfillment[];
  /**
   * Where this order ships. Each seller order keeps its own copy, which can be
   * corrected after checkout without touching the group's.
   */
  shipping_address: Address | null;
  /** The company this order was bought for, when a business bought it. */
  company_id: string | null;
  company_name: string | null;
}

export interface Purchase {
  /** The number the customer was given — the group's when the checkout split. */
  number: string;
  /** When the checkout was placed. */
  completed_at: string | null;
  email: string | null;
  currency: CurrencyCode;
  /**
   * What the customer asked for at checkout. A group holds none of its own —
   * the split copies the note onto every child, so one of them carries it.
   */
  customer_note: string | null;
  po_number: string | null;
  /** The order fields with a value, such as those filled in at checkout. */
  custom_fields: CustomField[];
  billing_address: Address | null;
  shipping_address: Address | null;
  /** The payments that paid, or are paying, for the checkout. */
  payments: Payment[];
  /**
   * The latest declined payment, when nothing else paid for the checkout. A
   * declined attempt the customer then paid past is left out.
   */
  failedPayment: Payment | null;
  /** Every delivery, across every order the checkout produced. */
  fulfillments: Fulfillment[];
  segments: PurchaseSegment[];
  /** True when the checkout produced more than one order. */
  split: boolean;
  /**
   * True when every delivery is collected by the customer, so nothing goes to
   * the shipping address.
   */
  pickup_only: boolean;
  /**
   * The money lines the summary renders. A group carries its own roll-ups of
   * its children — and the payment-side figures (gift card, store credit,
   * amount due) only exist on the group, since the payment is made against it.
   */
  totals: CompletedPurchase;
}

/** A payment in one of these paid for nothing. */
const UNCOUNTED_PAYMENT_STATUSES = ["failed", "void", "invalid"];

function unpaidFailure(
  result: CompletedPurchase,
  payments: Payment[],
  counted: Payment[],
): Payment | null {
  const failed = payments.filter((payment) => payment.status === "failed");
  if (failed.length === 0) return null;
  // Null when prices are hidden from this shopper, which says nothing about
  // whether the order is paid.
  if (result.amount_due != null && isZeroMoney(result.amount_due)) return null;
  // Store credit can cover part of an order a declined card was meant to pay
  // the rest of; any other payment is the customer paying again.
  if (counted.some((payment) => payment.source_type !== "store_credit")) {
    return null;
  }
  return failed[failed.length - 1];
}

/**
 * Where the customer collects a pickup delivery, or null when it is shipped.
 * The API resolves it to the counter chosen at checkout, which is not always
 * the stock location the order ships from: a ship-to-store order leaves a
 * warehouse the customer cannot visit.
 */
export function pickupLocation(fulfillment: Fulfillment): StockLocation | null {
  return fulfillment.pickup_location ?? null;
}

function toSegment(order: Order): PurchaseSegment {
  return {
    id: order.id,
    number: order.number,
    items: order.items ?? [],
    fulfillments: order.fulfillments ?? [],
    shipping_address: order.shipping_address,
    company_id: order.company_id ?? null,
    company_name: order.company_name ?? null,
  };
}

/**
 * The split copies the fields onto every order, so each is listed once, or
 * once per value when the merchant has since changed it on one of them. JSON
 * is data for the merchant's own code, not something to read.
 */
function filledCustomFields(orders: Order[]): CustomField[] {
  const byValue = new Map<string, CustomField>();
  for (const field of orders.flatMap((order) => order.custom_fields ?? [])) {
    if (field.field_type === "json" || !field.display_value?.trim()) continue;
    const id = JSON.stringify([field.key, field.display_value]);
    if (!byValue.has(id)) byValue.set(id, field);
  }
  return [...byValue.values()];
}

/**
 * Builds the view of a checkout the summary page renders.
 *
 * @param result what completion (or a later lookup) answered with
 */
export function toPurchase(result: CompletedPurchase): Purchase {
  const orders = isOrderGroup(result) ? (result.orders ?? []) : [result];
  const segments = orders.map(toSegment);
  // The payment is made once, against the group — a child serializes an
  // empty list, so the group's own is the only one to show.
  const payments = result.payments ?? [];
  const counted = payments.filter(
    (payment) => !UNCOUNTED_PAYMENT_STATUSES.includes(payment.status),
  );
  const fulfillments = segments.flatMap((segment) => segment.fulfillments);

  return {
    number: result.number,
    completed_at: result.completed_at,
    email: result.email,
    currency: result.currency,
    customer_note:
      orders.find((order) => order.customer_note)?.customer_note ?? null,
    po_number: orders.find((order) => order.po_number)?.po_number ?? null,
    custom_fields: filledCustomFields(orders),
    billing_address: result.billing_address,
    shipping_address: result.shipping_address,
    payments: counted,
    failedPayment: unpaidFailure(result, payments, counted),
    fulfillments,
    segments,
    split: segments.length > 1,
    pickup_only:
      fulfillments.length > 0 &&
      fulfillments.every((fulfillment) => fulfillment.delivery_method?.pickup),
    totals: result,
  };
}

/** One labelled amount in a summary: a manual discount or a fee. */
export interface SummaryLine {
  label: string;
  amount: string;
}

/**
 * What a purchase carries besides promotions, delivery and tax. Fees come on
 * carts and orders alike. Manual discounts are given by staff on a placed
 * order and are not in `discount_total`; an older Spree API leaves them out,
 * so the field is optional here.
 */
type LabelledRow = { label: string; amount: string | null };
type Adjusted = {
  fees?: LabelledRow[] | null;
  manual_discounts?: LabelledRow[] | null;
};

/**
 * The manual discounts and fees the summary lists, one line per label. A
 * discount spread over several line items, or a fee divided between seller
 * orders, is one charge to the customer, so rows sharing a label are summed
 * back together. A group holds none of its own: they live on its orders.
 */
export function summaryLines(purchase: Cart | CompletedPurchase): {
  manualDiscounts: SummaryLine[];
  fees: SummaryLine[];
} {
  const parts: Adjusted[] =
    "orders" in purchase ? (purchase.orders ?? []) : [purchase as Adjusted];

  return {
    manualDiscounts: byLabel(
      parts.flatMap((part) => part.manual_discounts ?? []),
      purchase.currency,
    ),
    fees: byLabel(
      parts.flatMap((part) => part.fees ?? []),
      purchase.currency,
    ),
  };
}

function byLabel(rows: LabelledRow[], currency: CurrencyCode): SummaryLine[] {
  const amounts = new Map<string, string[]>();
  for (const row of rows) {
    // Null when prices are hidden from this shopper.
    if (row.amount === null) continue;
    amounts.set(row.label, [...(amounts.get(row.label) ?? []), row.amount]);
  }

  return [...amounts]
    .map(([label, values]) => ({ label, amount: sumMoney(values, currency) }))
    .filter((line) => !isZeroMoney(line.amount));
}
