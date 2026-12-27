import { describe, expect, it } from "vitest";
import { adyenSessionOptions } from "@/lib/payments/adyen/session";

describe("adyenSessionOptions", () => {
  const session = {
    _external_id: "adyen_session",
    session_data: "adyen_data",
    client_key: "test_SESSIONKEY",
    environment: "test",
  };

  it("uses the session's id, data, client key and environment", () => {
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
  ])("returns nothing for a session without %s", (_, data) => {
    expect(adyenSessionOptions(data)).toBeUndefined();
  });
});
