/**
 * The gateways that have not moved to `src/lib/payments` yet.
 *
 * Maps Spree PaymentMethod.type (API shorthand) to a frontend gateway
 * identifier so the checkout can render the right form.
 *
 * Only session-based gateways need this mapping. Non-session methods
 * (session_required === false) use the direct payment flow with no SDK.
 */

/** Known gateway identifiers */
export type GatewayId = "paypal" | "razorpay" | "unknown";

/**
 * Map Spree PaymentMethod.type (API shorthand) → frontend gateway ID.
 *
 * The Store API returns `Spree::Gateway.api_type` — for provider gems
 * that ship a top-level `Gateway` class, that's the outer module name
 * stripped of its `Spree` prefix and underscored:
 *
 *   SpreeAdyen::Gateway           → "adyen"
 *   SpreePaypalCheckout::Gateway  → "paypal_checkout"
 *   SpreeRazorpayCheckout::Gateway → "razorpay_checkout"
 *
 * For gems whose shorthand already matches the frontend ID (`adyen`), the
 * map mostly normalises the suffixed forms. Legacy Rails STI class names are
 * kept for backwards compatibility with older Spree backends that haven't
 * been upgraded yet.
 *
 * Add new gateways to `src/lib/payments`, not here.
 */
const GATEWAY_TYPE_MAP: Record<string, GatewayId> = {
  // PayPal (spree_paypal_checkout gem)
  paypal_checkout: "paypal",
  paypal: "paypal",
  "SpreePaypalCheckout::Gateway": "paypal",
  "Spree::Gateway::PayPalExpress": "paypal",
  // Razorpay (spree_razorpay_checkout gem)
  razorpay_checkout: "razorpay",
  razorpay: "razorpay",
  "SpreeRazorpayCheckout::Gateway": "razorpay",
  "Spree::Gateway::RazorpayGateway": "razorpay",
};

/**
 * Resolve a Spree PaymentMethod.type to a frontend gateway identifier.
 * Returns "unknown" for unrecognised session-based gateways.
 */
export function resolveGatewayId(paymentMethodType: string): GatewayId {
  return GATEWAY_TYPE_MAP[paymentMethodType] ?? "unknown";
}

function sessionString(
  data: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = data[key];
  return typeof value === "string" && value !== "" ? value : undefined;
}

/** What PayPal's JS SDK loads with, from a PayPal payment session. */
export interface PayPalSessionOptions {
  orderId: string;
  /** The client id that created the order; the SDK must load with it. */
  clientId: string;
  /** The order's own intent; the SDK refuses an order of another one. */
  intent: "CAPTURE" | "AUTHORIZE";
}

/**
 * A PayPal session's SDK options. Spree writes the client id and intent on
 * every session, so one without them is a misconfigured backend: the method
 * shows as unavailable rather than loading PayPal with guessed values.
 *
 * @param data the session's external data, with `_external_id` added
 */
export function paypalSessionOptions(
  data: Record<string, unknown>,
): PayPalSessionOptions | undefined {
  const orderId = sessionString(data, "_external_id");
  const clientId = sessionString(data, "client_id");
  const intent = data.intent;
  if (!orderId || !clientId) return undefined;
  if (intent !== "CAPTURE" && intent !== "AUTHORIZE") return undefined;
  return { orderId, clientId, intent };
}
