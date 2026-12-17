import { describe, expect, it, vi } from "vitest";

vi.mock("@stripe/stripe-js", () => ({
  loadStripe: vi.fn((key: string) => Promise.resolve({ key })),
}));

describe("stripe", () => {
  it("reads the key the payment method carries, and nothing else", async () => {
    const { stripePublishableKey } = await import("../stripe");

    expect(
      stripePublishableKey({
        type: "stripe",
        public_preferences: { publishable_key: "pk_eu" },
      }),
    ).toBe("pk_eu");
    expect(
      stripePublishableKey({ type: "stripe", public_preferences: {} }),
    ).toBeUndefined();
    expect(
      stripePublishableKey({
        type: "stripe",
        public_preferences: { publishable_key: "" },
      }),
    ).toBeUndefined();
    expect(
      stripePublishableKey({
        type: "stripe",
        public_preferences: { publishable_key: 42 },
      }),
    ).toBeUndefined();
    expect(stripePublishableKey(undefined)).toBeUndefined();
  });

  it("finds the cart's Stripe method among others", async () => {
    const { findStripeMethod } = await import("../stripe");

    expect(
      findStripeMethod([
        { type: "check", public_preferences: {} },
        { type: "stripe", public_preferences: { publishable_key: "pk_us" } },
      ])?.public_preferences,
    ).toEqual({ publishable_key: "pk_us" });
  });

  it("skips a Stripe method without a key, and finds one by its key", async () => {
    const { findStripeMethod } = await import("../stripe");
    const methods = [
      { type: "stripe", public_preferences: {} },
      { type: "stripe", public_preferences: { publishable_key: "pk_eu" } },
      { type: "stripe", public_preferences: { publishable_key: "pk_us" } },
    ];

    expect(findStripeMethod(methods)).toBe(methods[1]);
    expect(findStripeMethod(methods, "pk_us")).toBe(methods[2]);
    expect(findStripeMethod(methods, "pk_jp")).toBeUndefined();
    expect(findStripeMethod([methods[0]])).toBeUndefined();
  });

  it("loads Stripe once per account", async () => {
    const { getStripe } = await import("../stripe");

    expect(getStripe("pk_eu")).toBe(getStripe("pk_eu"));
    expect(getStripe("pk_eu")).not.toBe(getStripe("pk_us"));
    await expect(getStripe(undefined)).resolves.toBeNull();
  });
});
