import type { Cart } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  asksForPurchaseOrder,
  canPlaceOrder,
  cartItemsFingerprint,
  deliveryChanged,
  deliveryFingerprint,
  isCheckoutComplete,
  missingRequirements,
  type Requirement,
  requirementMessages,
  requirementsBeforePayment,
  requirementsForStep,
} from "./rules";

function requirement(overrides: Partial<Requirement>): Requirement {
  return {
    step: "address",
    field: "ship_address",
    code: "address_required",
    message: "Add a shipping address",
    ...overrides,
  };
}

const address = requirement({});
const delivery = requirement({
  step: "delivery",
  field: "delivery_rate",
  code: "delivery_rate_required",
  message: "Choose a delivery method",
});
const payment = requirement({
  step: "payment",
  field: "payment",
  code: "payment_required",
  message: "Add a payment",
});
const giftMessage = requirement({
  step: "payment",
  field: "checkout.gift_message",
  code: "custom_field_required",
  message: "Gift message is required",
});

function cart(overrides: Partial<Cart> = {}): Cart {
  return {
    requirements: [],
    po_number_required: false,
    company_id: null,
    current_step: "address",
    items: [],
    fulfillments: [],
    ...overrides,
  } as unknown as Cart;
}

describe("checkout rules", () => {
  describe("missingRequirements and requirementsForStep", () => {
    it("lists what the cart still needs, all or by step", () => {
      const subject = cart({ requirements: [address, delivery, payment] });

      expect(missingRequirements(subject)).toEqual([
        address,
        delivery,
        payment,
      ]);
      expect(requirementsForStep(subject, "delivery")).toEqual([delivery]);
      expect(requirementsForStep(subject, "cart")).toEqual([]);
    });

    it("reads a cart without requirements as needing nothing", () => {
      const subject = { requirements: undefined } as unknown as Cart;

      expect(missingRequirements(subject)).toEqual([]);
      expect(canPlaceOrder(subject)).toBe(true);
    });
  });

  describe("requirementsBeforePayment and canPlaceOrder", () => {
    it("leaves out only the payment itself", () => {
      const subject = cart({ requirements: [payment, giftMessage] });

      expect(requirementsBeforePayment(subject)).toEqual([giftMessage]);
      expect(canPlaceOrder(subject)).toBe(false);
    });

    it("lets the shopper pay when only the payment is missing", () => {
      expect(canPlaceOrder(cart({ requirements: [payment] }))).toBe(true);
    });
  });

  describe("isCheckoutComplete", () => {
    it("is true only for a completed checkout", () => {
      expect(isCheckoutComplete(cart({ current_step: "complete" }))).toBe(true);
      expect(isCheckoutComplete(cart({ current_step: "payment" }))).toBe(false);
      expect(isCheckoutComplete(null)).toBe(false);
    });
  });

  describe("asksForPurchaseOrder", () => {
    it("asks a company buyer, and a company that requires one", () => {
      expect(asksForPurchaseOrder(cart())).toBe(false);
      expect(asksForPurchaseOrder(cart({ company_id: "co_1" }))).toBe(true);
      expect(asksForPurchaseOrder(cart({ po_number_required: true }))).toBe(
        true,
      );
    });
  });

  describe("requirementMessages", () => {
    const fields = {
      definitions: [{ full_key: "checkout.gift_message" }],
      failed: false,
    } as never;

    it("groups messages by the section of their step", () => {
      const result = requirementMessages(
        cart({ requirements: [address, delivery, payment] }),
        fields,
      );

      expect(result).toEqual({
        bySection: {
          address: ["Add a shipping address"],
          shipping: ["Choose a delivery method"],
        },
        byOrderField: {},
      });
    });

    it("puts a required order field beside its input", () => {
      const result = requirementMessages(
        cart({ requirements: [giftMessage] }),
        fields,
      );

      expect(result).toEqual({
        bySection: { "order-fields": [] },
        byOrderField: { "checkout.gift_message": ["Gift message is required"] },
      });
    });

    it("puts a required order field in its section when the fields could not be read", () => {
      const result = requirementMessages(
        cart({ requirements: [giftMessage] }),
        { definitions: [], failed: true },
      );

      expect(result.bySection).toEqual({
        "order-fields": ["Gift message is required"],
      });
    });

    it("keeps a line item's own required field out of the order fields", () => {
      const lineField = { ...giftMessage, step: "cart", line_item_id: "li_1" };

      const result = requirementMessages(
        cart({ requirements: [lineField] }),
        fields,
      );

      expect(result).toEqual({
        bySection: { cart: ["Gift message is required"] },
        byOrderField: {},
      });
    });

    it("sends a required purchase order number to its section", () => {
      const poNumber = requirement({
        step: "payment",
        field: "po_number",
        code: "po_number_required",
        message: "Add a purchase order number",
      });

      expect(
        requirementMessages(
          cart({ requirements: [poNumber], po_number_required: true }),
          fields,
        ).bySection,
      ).toEqual({ po: ["Add a purchase order number"] });
      expect(
        requirementMessages(cart({ requirements: [poNumber] }), fields)
          .bySection,
      ).toEqual({ payment: ["Add a purchase order number"] });
    });
  });

  describe("fingerprints", () => {
    const fulfillment = (name: string, cost: string, id = "rate-1") => ({
      delivery_rates: [
        { id, name, display_cost: cost, selected: true },
        { id: "other", name: "Other", display_cost: "$1", selected: false },
      ],
    });

    it("tells line items apart by id and quantity only", () => {
      const items = [
        { id: "li_1", quantity: 2 },
        { id: "li_2", quantity: 1 },
      ];

      expect(cartItemsFingerprint(cart({ items } as never))).toBe(
        "li_1:2,li_2:1",
      );
      expect(cartItemsFingerprint(null)).toBe("");
    });

    it("tells the delivery apart by name and price, not ids", () => {
      const shown = cart({
        fulfillments: [fulfillment("Standard", "$5")],
      } as never);
      const rebuilt = cart({
        fulfillments: [fulfillment("Standard", "$5", "rate-9")],
      } as never);
      const switched = cart({
        fulfillments: [fulfillment("Express", "$15")],
      } as never);

      expect(deliveryFingerprint(shown)).toBe("Standard:$5");
      expect(deliveryChanged(shown, rebuilt)).toBe(false);
      expect(deliveryChanged(shown, switched)).toBe(true);
    });
  });
});
