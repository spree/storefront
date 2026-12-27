import { describe, expect, it } from "vitest";
import { paypalSessionOptions } from "@/lib/payments/paypal/session";

describe("paypalSessionOptions", () => {
  const session = {
    _external_id: "paypal_order",
    client_id: "session_client",
    intent: "CAPTURE",
  };

  it("uses the session's order id, client id and intent", () => {
    expect(paypalSessionOptions(session)).toEqual({
      orderId: "paypal_order",
      clientId: "session_client",
      intent: "CAPTURE",
    });
    expect(paypalSessionOptions({ ...session, intent: "AUTHORIZE" })).toEqual(
      expect.objectContaining({ intent: "AUTHORIZE" }),
    );
  });

  it.each([
    ["an order id", { ...session, _external_id: undefined }],
    ["a client id", { ...session, client_id: undefined }],
    ["a blank client id", { ...session, client_id: "" }],
    ["an intent", { ...session, intent: undefined }],
    ["a known intent", { ...session, intent: "capture" }],
  ])("returns nothing for a session without %s", (_, data) => {
    expect(paypalSessionOptions(data)).toBeUndefined();
  });
});
