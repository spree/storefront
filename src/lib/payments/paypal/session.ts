import { sessionString } from "../session-string";

/** What PayPal's JS SDK loads with, from a PayPal payment session. */
export interface PayPalSessionOptions {
  orderId: string;
  /** The client id that created the order; the SDK must load with it. */
  clientId: string;
  /** The order's own intent; the SDK refuses an order of another one. */
  intent: "CAPTURE" | "AUTHORIZE";
  /**
   * Which PayPal the session belongs to. The SDK loads from a different host
   * for each and refuses credentials from the other, so it is never guessed.
   */
  environment: "sandbox" | "production";
  /**
   * The partner attribution (BN) code, which credits the payment to the
   * integration's partner programme. Optional: a backend older than the one
   * that sends it should still take payments, unattributed, rather than hide
   * PayPal from the shopper.
   */
  partnerAttributionId?: string;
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
  const environment = data.environment;
  if (!orderId || !clientId) return undefined;
  if (intent !== "CAPTURE" && intent !== "AUTHORIZE") return undefined;
  if (environment !== "sandbox" && environment !== "production") {
    return undefined;
  }
  return {
    orderId,
    clientId,
    intent,
    environment,
    partnerAttributionId: sessionString(data, "partner_attribution_id"),
  };
}
