import { sessionString } from "../session-string";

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
