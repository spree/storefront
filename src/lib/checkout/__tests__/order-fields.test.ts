import type { Cart } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  isCustomFieldRequirement,
  isPaymentRequirement,
} from "../order-fields";

type Requirement = Cart["requirements"][number];

const paymentRequirement: Requirement = {
  step: "payment",
  field: "payment",
  code: "payment_required",
  message: "Add a payment method",
};

const giftMessageRequirement: Requirement = {
  step: "payment",
  field: "checkout.gift_message",
  code: "custom_field_required",
  message: "Gift message is required",
};

describe("isPaymentRequirement", () => {
  it("is the payment itself", () => {
    expect(isPaymentRequirement(paymentRequirement)).toBe(true);
    expect(
      isPaymentRequirement({
        ...paymentRequirement,
        code: "payment_method_unavailable",
      }),
    ).toBe(true);
  });

  it("is not a balance that cannot pay for the cart, which paying leaves in place", () => {
    expect(
      isPaymentRequirement({
        ...paymentRequirement,
        code: "gift_card_paid_with_balance",
      }),
    ).toBe(false);
  });

  // The server files a required order field under the payment step; paying
  // does not clear it, so Pay Now has to check it before the card is charged.
  it("is not a required order field filed under the payment step", () => {
    expect(isPaymentRequirement(giftMessageRequirement)).toBe(false);
  });
});

describe("isCustomFieldRequirement", () => {
  it("goes by the field, whatever the code says is wrong with it", () => {
    expect(isCustomFieldRequirement(giftMessageRequirement)).toBe(true);
    expect(
      isCustomFieldRequirement({
        ...giftMessageRequirement,
        code: "gift_message_too_rude",
      }),
    ).toBe(true);
  });

  it("is not a requirement about one of Spree's own fields", () => {
    expect(isCustomFieldRequirement(paymentRequirement)).toBe(false);
    expect(
      isCustomFieldRequirement({
        step: "address",
        field: "po_number",
        code: "po_number_required",
        message: "Add a purchase order number",
      }),
    ).toBe(false);
  });
});
