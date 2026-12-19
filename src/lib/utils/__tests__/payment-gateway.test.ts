import { afterEach, describe, expect, it, vi } from "vitest";

// The checkout once fell back to these for backends that did not send the
// keys; the module is loaded after they are set, so a fallback would show.
async function loadWithEnv() {
  vi.stubEnv("NEXT_PUBLIC_PAYPAL_CLIENT_ID", "env_paypal_client");
  vi.stubEnv("NEXT_PUBLIC_ADYEN_CLIENT_KEY", "env_adyen_key");
  vi.stubEnv("NEXT_PUBLIC_ADYEN_ENVIRONMENT", "live");
  vi.resetModules();
  return import("@/lib/utils/payment-gateway");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("paypalSessionOptions", () => {
  const session = {
    _external_id: "paypal_order",
    client_id: "session_client",
    intent: "CAPTURE",
  };

  it("uses the session's order id, client id and intent", async () => {
    const { paypalSessionOptions } = await loadWithEnv();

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
  ])("returns nothing for a session without %s", async (_, data) => {
    const { paypalSessionOptions } = await loadWithEnv();

    expect(paypalSessionOptions(data)).toBeUndefined();
  });
});

describe("adyenSessionOptions", () => {
  const session = {
    _external_id: "adyen_session",
    session_data: "adyen_data",
    client_key: "test_SESSIONKEY",
    environment: "test",
  };

  it("uses the session's id, data, client key and environment", async () => {
    const { adyenSessionOptions } = await loadWithEnv();

    expect(adyenSessionOptions(session)).toEqual({
      sessionId: "adyen_session",
      sessionData: "adyen_data",
      clientKey: "test_SESSIONKEY",
      environment: "test",
    });
    expect(adyenSessionOptions({ ...session, environment: "live" })).toEqual(
      expect.objectContaining({ environment: "live" }),
    );
  });

  it.each([
    ["a session id", { ...session, _external_id: undefined }],
    ["session data", { ...session, session_data: undefined }],
    ["a client key", { ...session, client_key: undefined }],
    ["a blank client key", { ...session, client_key: "" }],
    ["an environment", { ...session, environment: undefined }],
    ["a known environment", { ...session, environment: "production" }],
  ])("returns nothing for a session without %s", async (_, data) => {
    const { adyenSessionOptions } = await loadWithEnv();

    expect(adyenSessionOptions(data)).toBeUndefined();
  });
});
