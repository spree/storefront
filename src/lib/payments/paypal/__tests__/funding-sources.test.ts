import { describe, expect, it } from "vitest";
import {
  PAYPAL_FUNDING_SOURCES,
  PAYPAL_SDK_COMPONENTS,
} from "@/lib/payments/paypal/PayPalPaymentForm";

describe("PAYPAL_FUNDING_SOURCES", () => {
  // Any other button can send the buyer to their bank, which needs the PayPal
  // gateway to act on the approval webhook first.
  it("offers exactly PayPal, Pay Later, Venmo and card", () => {
    expect(PAYPAL_FUNDING_SOURCES).toEqual([
      "paypal",
      "paylater",
      "venmo",
      "card",
    ]);
  });

  // The v6 SDK downloads only the components it is asked for, so a button
  // whose component is missing has nothing behind it.
  it("loads an SDK component for every button it offers", () => {
    expect(PAYPAL_SDK_COMPONENTS).toEqual([
      "paypal-payments",
      "venmo-payments",
      "paypal-guest-payments",
    ]);
  });

  // `advanced_cards` is the card fields hosted in our own page, a separate
  // integration from the guest card flow in PayPal's own window.
  it("offers PayPal's guest card flow, not hosted card fields", () => {
    expect(PAYPAL_FUNDING_SOURCES).toContain("card");
    expect(PAYPAL_FUNDING_SOURCES).not.toContain("advanced_cards");
  });
});
