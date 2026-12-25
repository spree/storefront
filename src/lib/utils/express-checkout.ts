import type {
  Cart,
  CartAddressParams,
  CountryCode,
  CurrencyCode,
  Fulfillment,
} from "@spree/sdk";
import { awaitsShopperFields } from "@/lib/utils/custom-fields";
import { findStripeMethod, stripePublishableKey } from "@/lib/utils/stripe";

/**
 * Stripe's own units, which are not always the currency's ISO minor unit. Kept
 * the same as the Spree Stripe gateway's, so the sheet shows what is charged.
 * @see https://docs.stripe.com/currencies
 */
const STRIPE_ZERO_DECIMAL_CURRENCIES = new Set([
  "bif",
  "clp",
  "djf",
  "gnf",
  "jpy",
  "kmf",
  "krw",
  "mga",
  "pyg",
  "rwf",
  "vnd",
  "vuv",
  "xaf",
  "xof",
  "xpf",
]);

const STRIPE_THREE_DECIMAL_CURRENCIES = new Set([
  "bhd",
  "jod",
  "kwd",
  "omr",
  "tnd",
]);

/** Charged in whole units, but still sent to Stripe as hundredths. */
const STRIPE_WHOLE_IN_HUNDREDTHS_CURRENCIES = new Set(["isk", "ugx"]);

/**
 * Convert a monetary amount to the integer Stripe expects for the currency:
 * $9.99 → 999, ¥500 → 500, KWD 9.990 → 9990, UGX 5000 → 500000.
 */
export function toStripeAmount(
  amount: string | number,
  currency: CurrencyCode,
): number {
  const n = Number(amount);
  if (!Number.isFinite(n)) {
    throw new TypeError(
      `toStripeAmount: expected a finite number, got ${typeof amount} (${String(amount)})`,
    );
  }
  const code = currency.toLowerCase();
  if (STRIPE_ZERO_DECIMAL_CURRENCIES.has(code)) return Math.round(n);
  if (STRIPE_WHOLE_IN_HUNDREDTHS_CURRENCIES.has(code)) {
    return Math.round(n) * 100;
  }
  if (STRIPE_THREE_DECIMAL_CURRENCIES.has(code)) return Math.round(n * 1000);
  return Math.round(n * 100);
}

/** Generate a random 4-char suffix for Google Pay shipping rate ID workaround. */
export function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 6);
}

/**
 * Whether an order has a positive payable total for Stripe. Express Checkout
 * requires a positive `amount`; a null total (money fields hidden for a
 * prices-hidden guest cart) or a zero total has no valid payable amount, so the
 * caller must skip Express Checkout entirely rather than send `amount: 0`.
 */
export function hasPayableTotal(order: Cart): boolean {
  const total = order.total ?? order.item_total;
  if (total == null) return false;
  const n = Number(total);
  return Number.isFinite(n) && n > 0;
}

/**
 * Whether a cart can be offered Express Checkout at all, before Stripe says
 * which wallets the browser has. Known on the server, so checkout can hold
 * the buttons' place from its first paint.
 */
export function canOfferExpressCheckout(cart: Cart): boolean {
  // Express Checkout needs a positive payable amount. A prices-hidden cart has
  // a null total, which would otherwise mount Elements with `amount: 0` and
  // break the flow.
  if (!hasPayableTotal(cart)) return false;
  // A Stripe method Spree sends without a publishable key is misconfigured;
  // Stripe.js cannot load for it, so Express Checkout uses the first Stripe
  // method that has one, and is unavailable when none does.
  if (!stripePublishableKey(findStripeMethod(cart.payment_methods))) {
    return false;
  }
  // A wallet charges from its own sheet, which cannot ask for the order fields
  // the merchant requires, so it waits until the cart has them — otherwise the
  // payment is taken and completion then refuses the order.
  return !awaitsShopperFields(cart);
}

/**
 * Build the line items array for the Stripe payment sheet from a Spree order.
 * NOTE: Shipping is excluded because the Express Checkout Element handles it
 * separately via shippingRates. Including it here would cause the line item
 * total to exceed the Elements amount, triggering an IntegrationError.
 */
export function buildLineItems(order: Cart) {
  const currency = order.currency;
  const items: Array<{ name: string; amount: number }> = [];

  // The subtotal anchors the breakdown. When it's unknown — money fields are
  // nullable for prices-hidden carts — return no line items at all so the
  // Express Checkout Element falls back to the total-only amount, rather than
  // emitting orphan Discount/Tax lines against a missing subtotal.
  if (order.item_total == null) return items;

  items.push({
    name: "Subtotal",
    amount: toStripeAmount(order.item_total, currency),
  });

  const promoTotal = toStripeAmount(order.discount_total ?? "0", currency);
  if (promoTotal < 0) {
    items.push({ name: "Discount", amount: promoTotal });
  }

  const additionalTaxTotal = toStripeAmount(
    order.additional_tax_total ?? "0",
    currency,
  );
  if (additionalTaxTotal > 0) {
    items.push({ name: "Tax", amount: additionalTaxTotal });
  }

  const feeTotal = toStripeAmount(order.fee_total ?? "0", currency);
  if (feeTotal > 0) {
    items.push({ name: "Fees", amount: feeTotal });
  }

  return items;
}

/** Parse a Stripe name string (e.g. "John Doe") into first and last name. */
export function parseName(name: string): {
  firstname: string;
  lastname: string;
} {
  const parts = name.trim().split(/\s+/);
  if (parts.length <= 1) {
    return { firstname: parts[0] || "", lastname: "" };
  }
  return {
    firstname: parts.slice(0, -1).join(" "),
    lastname: parts[parts.length - 1],
  };
}

/** Build a Spree-compatible address from Stripe address data. */
export function buildSpreeAddress(
  name: { firstname: string; lastname: string },
  address: {
    line1: string;
    line2: string | null;
    city: string;
    postal_code: string;
    country: string;
    state: string | null;
  },
  phone?: string,
): CartAddressParams {
  return {
    first_name: name.firstname,
    last_name: name.lastname,
    address1: address.line1,
    address2: address.line2 || undefined,
    city: address.city,
    postal_code: address.postal_code,
    // A wallet sends any country; the API refuses one the store does not serve.
    country_code: address.country as CountryCode,
    state_name: address.state || undefined,
    phone: phone || undefined,
  };
}

interface ShippingRateMapping {
  /** Stripe-formatted rates for the payment sheet, the cart's selection first */
  shippingRates: Array<{ id: string; displayName: string; amount: number }>;
  /** Maps Stripe rate ID → the Spree delivery method it stands for */
  methodIds: Map<string, string>;
}

/**
 * Build Stripe shipping rates from Spree fulfillments, one per delivery method.
 * For Google Pay, appends a random suffix to each rate ID to work around its
 * duplicate-ID rejection.
 */
export function buildShippingRateMap(
  shipments: Fulfillment[],
  isGooglePay: boolean,
  currency: CurrencyCode,
): ShippingRateMapping {
  const rateMap = new Map<
    string,
    { id: string; displayName: string; amount: number; selected: boolean }
  >();

  // A rate without a price yet (a freight quote, for example) cannot be shown
  // in a wallet sheet, so its delivery method is left out everywhere.
  const unpricedMethodIds = new Set(
    shipments.flatMap((shipment) =>
      (shipment.delivery_rates ?? [])
        .filter((rate) => rate.cost == null)
        .map((rate) => rate.delivery_method_id),
    ),
  );

  for (const shipment of shipments) {
    const rates = shipment.delivery_rates ?? [];

    for (const rate of rates) {
      const methodId = rate.delivery_method_id;
      if (rate.cost == null || unpricedMethodIds.has(methodId)) continue;

      if (!rateMap.has(methodId)) {
        const id = isGooglePay
          ? `${methodId}-${randomSuffix()}`
          : String(methodId);
        rateMap.set(methodId, {
          id,
          displayName: rate.name,
          amount: toStripeAmount(rate.cost, currency),
          selected: rate.selected,
        });
      } else {
        // Accumulate shipping cost from additional fulfillments
        const existing = rateMap.get(methodId)!;
        existing.amount += toStripeAmount(rate.cost, currency);
        existing.selected ||= rate.selected;
      }
    }
  }

  // The sheet preselects its first rate without telling us, so the rate the
  // cart already holds goes first, or the sheet would show another total.
  const entries = Array.from(rateMap.entries()).sort(
    ([, a], [, b]) => Number(b.selected) - Number(a.selected),
  );

  return {
    shippingRates: entries.map(([, { id, displayName, amount }]) => ({
      id,
      displayName,
      amount,
    })),
    methodIds: new Map(entries.map(([methodId, { id }]) => [id, methodId])),
  };
}

/**
 * The rate to select on each fulfillment for a delivery method. Read from the
 * current cart each time, because saving an address rebuilds the fulfillments
 * and issues new ids.
 */
export function deliveryRateSelections(
  shipments: Fulfillment[],
  methodId: string,
): Array<{ fulfillmentId: string; rateId: string }> {
  return shipments.flatMap((shipment) =>
    (shipment.delivery_rates ?? [])
      .filter((rate) => rate.delivery_method_id === methodId)
      .map((rate) => ({ fulfillmentId: shipment.id, rateId: rate.id })),
  );
}

/** Whether every fulfillment quoting a delivery method has it selected. */
export function holdsDeliveryMethod(
  shipments: Fulfillment[],
  methodId: string,
): boolean {
  return shipments.every((shipment) =>
    (shipment.delivery_rates ?? []).every(
      (rate) => rate.delivery_method_id !== methodId || rate.selected,
    ),
  );
}

/**
 * The payment sheet's breakdown for a cart, with the delivery it holds rather
 * than one method's price, so a split cart's other deliveries are counted.
 */
export function buildSheetLineItems(order: Cart, shippingLabel: string) {
  return [
    ...buildLineItems(order),
    {
      name: shippingLabel,
      amount: toStripeAmount(order.delivery_total ?? "0", order.currency),
    },
  ];
}

/** The total the payment sheet shows for a cart. */
export function sheetAmount(order: Cart): number {
  return buildSheetLineItems(order, "").reduce(
    (sum, item) => sum + item.amount,
    0,
  );
}
