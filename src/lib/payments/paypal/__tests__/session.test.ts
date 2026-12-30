import { describe, expect, it } from "vitest";
import { paypalSessionOptions } from "@/lib/payments/paypal/session";

describe("paypalSessionOptions", () => {
  const session = {
    _external_id: "paypal_order",
    client_id: "session_client",
    intent: "CAPTURE",
    environment: "sandbox",
  };

  it("uses the session's order id, client id and intent", () => {
    expect(paypalSessionOptions(session)).toEqual({
      orderId: "paypal_order",
      clientId: "session_client",
      intent: "CAPTURE",
      environment: "sandbox",
      partnerAttributionId: undefined,
    });
    expect(paypalSessionOptions({ ...session, intent: "AUTHORIZE" })).toEqual(
      expect.objectContaining({ intent: "AUTHORIZE" }),
    );
  });

  // The BN code credits the payment to the integration's partner programme.
  it("passes on the partner attribution code when the session carries one", () => {
    expect(
      paypalSessionOptions({
        ...session,
        partner_attribution_id: "Vendo_Cart_Spree_PPCP",
      }),
    ).toEqual(
      expect.objectContaining({
        partnerAttributionId: "Vendo_Cart_Spree_PPCP",
      }),
    );
  });

  // A backend older than the one that sends it still takes payments.
  it("stays usable for a session without one", () => {
    expect(paypalSessionOptions(session)).toEqual(
      expect.objectContaining({ orderId: "paypal_order" }),
    );
  });

  it.each([
    ["an order id", { ...session, _external_id: undefined }],
    ["a client id", { ...session, client_id: undefined }],
    ["a blank client id", { ...session, client_id: "" }],
    ["an intent", { ...session, intent: undefined }],
    ["a known intent", { ...session, intent: "capture" }],
    ["an environment", { ...session, environment: undefined }],
    ["a known environment", { ...session, environment: "live" }],
  ])("returns nothing for a session without %s", (_, data) => {
    expect(paypalSessionOptions(data)).toBeUndefined();
  });
});
