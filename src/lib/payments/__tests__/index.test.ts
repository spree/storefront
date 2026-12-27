import { describe, expect, it } from "vitest";
import {
  expressCheckoutGateway,
  type GatewayMethod,
  gatewayForMethod,
} from "@/lib/payments";

const stripe = {
  type: "stripe",
  public_preferences: { publishable_key: "pk_us" },
} satisfies GatewayMethod;
const keyless = {
  type: "stripe",
  public_preferences: {},
} satisfies GatewayMethod;
const check = {
  type: "check",
  public_preferences: {},
} satisfies GatewayMethod;

describe("gatewayForMethod", () => {
  it("finds the gateway that handles the method's type", () => {
    expect(gatewayForMethod(stripe)?.id).toBe("stripe");
  });

  it.each([
    ["no method", undefined],
    ["a type no gateway handles", check],
    [
      "a Rails class name, which Spree 6 never sends",
      {
        ...stripe,
        type: "SpreeStripe::Gateway",
      },
    ],
    ["a method without its key", keyless],
    [
      "a blank key",
      {
        ...stripe,
        public_preferences: { publishable_key: "" },
      },
    ],
    [
      "a key that is not text",
      {
        ...stripe,
        public_preferences: { publishable_key: 42 },
      },
    ],
  ])("finds none for %s", (_, method) => {
    expect(gatewayForMethod(method)).toBeUndefined();
  });

  it("tells the session which saved card to charge", () => {
    expect(gatewayForMethod(stripe)?.savedCardSessionData?.("pm_card")).toEqual(
      { stripe_payment_method_id: "pm_card" },
    );
  });
});

describe("expressCheckoutGateway", () => {
  it("skips methods that can't offer wallet buttons", () => {
    expect(expressCheckoutGateway([check, keyless, stripe])?.id).toBe("stripe");
  });

  it("finds none without such a method", () => {
    expect(expressCheckoutGateway([check, keyless])).toBeUndefined();
    expect(expressCheckoutGateway(undefined)).toBeUndefined();
  });
});
