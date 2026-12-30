import type { Cart, CustomFieldDefinition, Fulfillment } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  asksForPurchaseOrder,
  billingFollowsShipping,
  canPlaceOrder,
  cartItemsFingerprint,
  companyObstacle,
  deliveryChanged,
  hasPayableTotal,
  isCheckoutComplete,
  isDigitalOnly,
  lineItemProblems,
  missingRequirements,
  refusalCode,
  requirementMessages,
  requirementsForStep,
  shipsToOtherCompany,
  walletCanMeetRequirements,
} from "../rules";

type Requirement = Cart["requirements"][number];

const address: Requirement = {
  step: "address",
  field: "ship_address",
  code: "address_required",
  message: "Add a shipping address",
};
const delivery: Requirement = {
  step: "delivery",
  field: "delivery_rate",
  code: "delivery_rate_required",
  message: "Choose a delivery method",
};
const payment: Requirement = {
  step: "payment",
  field: "payment",
  code: "payment_required",
  message: "Add a payment",
};
// Spree files a required order field under the payment step.
const giftMessage: Requirement = {
  step: "payment",
  field: "checkout.gift_message",
  code: "custom_field_required",
  message: "Gift message is required",
};
const poNumber: Requirement = {
  step: "payment",
  field: "po_number",
  code: "po_number_required",
  message: "Add a purchase order number",
};

function cart(overrides: Record<string, unknown> = {}): Cart {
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

describe("missingRequirements and requirementsForStep", () => {
  it("list what the cart still needs, all or by step", () => {
    const subject = cart({ requirements: [address, delivery, payment] });

    expect(missingRequirements(subject)).toEqual([address, delivery, payment]);
    expect(requirementsForStep(subject, "delivery")).toEqual([delivery]);
    expect(requirementsForStep(subject, "cart")).toEqual([]);
  });

  it("read a placed order, which carries no requirements, as needing nothing", () => {
    const subject = cart({ requirements: undefined });

    expect(missingRequirements(subject)).toEqual([]);
    expect(requirementsForStep(subject, "payment")).toEqual([]);
  });
});

describe("canPlaceOrder", () => {
  it("holds when nothing or only the payment itself is missing", () => {
    expect(canPlaceOrder(cart())).toBe(true);
    expect(canPlaceOrder(cart({ requirements: [payment] }))).toBe(true);
  });

  // Spree files it with the payment, but would refuse the order once paid.
  it("does not hold while a gift card is paid for with a balance", () => {
    expect(
      canPlaceOrder(
        cart({
          requirements: [
            payment,
            { ...payment, code: "gift_card_paid_with_balance" },
          ],
        }),
      ),
    ).toBe(false);
  });

  it("does not hold while something else is missing, even under the payment step", () => {
    expect(canPlaceOrder(cart({ requirements: [address] }))).toBe(false);
    expect(canPlaceOrder(cart({ requirements: [payment, giftMessage] }))).toBe(
      false,
    );
  });
});

describe("walletCanMeetRequirements", () => {
  const requirement = (code: string, field: string, step = "address") => ({
    step,
    field,
    code,
    message: code,
  });

  it("holds while the cart lacks only what the sheet brings", () => {
    expect(walletCanMeetRequirements(cart())).toBe(true);
    expect(walletCanMeetRequirements(cart({ requirements: undefined }))).toBe(
      true,
    );
    expect(
      walletCanMeetRequirements(
        cart({
          requirements: [
            requirement("email_required", "email"),
            requirement("ship_address_required", "ship_address"),
            // Another address can clear these two.
            requirement("ship_address_outside_market", "ship_address"),
            requirement("delivery_unavailable", "line_items", "delivery"),
            requirement(
              "delivery_method_required",
              "delivery_method",
              "delivery",
            ),
            payment,
          ],
        }),
      ),
    ).toBe(true);
  });

  it.each([
    giftMessage,
    requirement("delivery_date_too_soon", "checkout.delivery_date", "delivery"),
    requirement("po_number_required", "po_number"),
    requirement("company_unavailable", "company"),
    requirement("order_minimum_not_met", "order_minimum", "cart"),
    requirement("gift_card_paid_with_balance", "payment", "payment"),
  ])("does not hold for what the sheet cannot ask for ($code)", (unmet) => {
    expect(
      walletCanMeetRequirements(cart({ requirements: [payment, unmet] })),
    ).toBe(false);
  });
});

describe("requirementMessages", () => {
  const fields = {
    definitions: [
      { full_key: "checkout.gift_message" } as CustomFieldDefinition,
    ],
    failed: false,
  };

  it("groups messages by the section of their step, leaving out the payment", () => {
    const secondAddress = { ...address, message: "Add a phone number" };

    expect(
      requirementMessages(
        cart({ requirements: [address, delivery, payment, secondAddress] }),
        fields,
      ),
    ).toEqual({
      bySection: {
        address: ["Add a shipping address", "Add a phone number"],
        shipping: ["Choose a delivery method"],
      },
      byOrderField: {},
    });
  });

  // The page scrolls to the first section.
  it("keeps the sections in the order Spree lists the requirements", () => {
    const sections = (requirements: Requirement[]) =>
      Object.keys(
        requirementMessages(cart({ requirements }), fields).bySection,
      );

    expect(sections([giftMessage, delivery, address])).toEqual([
      "order-fields",
      "shipping",
      "address",
    ]);
    expect(sections([address, giftMessage, delivery])).toEqual([
      "address",
      "order-fields",
      "shipping",
    ]);
  });

  it("puts a required order field beside its input, with an empty section to scroll to", () => {
    expect(
      requirementMessages(cart({ requirements: [giftMessage] }), fields),
    ).toEqual({
      bySection: { "order-fields": [] },
      byOrderField: { "checkout.gift_message": ["Gift message is required"] },
    });
  });

  it("puts what a store's own rule says about an order field beside its input too", () => {
    const tooLong: Requirement = {
      step: "delivery",
      field: "checkout.gift_message",
      code: "gift_message_too_long",
      message: "Shorten the gift message",
    };

    expect(
      requirementMessages(
        cart({ requirements: [giftMessage, tooLong] }),
        fields,
      ),
    ).toEqual({
      bySection: { "order-fields": [] },
      byOrderField: {
        "checkout.gift_message": [
          "Gift message is required",
          "Shorten the gift message",
        ],
      },
    });
    expect(
      requirementMessages(cart({ requirements: [tooLong] }), {
        ...fields,
        failed: true,
      }).bySection,
    ).toEqual({ "order-fields": ["Shorten the gift message"] });
  });

  it("puts a required order field in its section when the fields failed to load", () => {
    expect(
      requirementMessages(cart({ requirements: [giftMessage] }), {
        ...fields,
        failed: true,
      }),
    ).toEqual({
      bySection: { "order-fields": ["Gift message is required"] },
      byOrderField: {},
    });
  });

  it("leaves an order field checkout does not show in the section of its step", () => {
    expect(
      requirementMessages(cart({ requirements: [giftMessage] }), {
        definitions: [],
        failed: false,
      }),
    ).toEqual({
      bySection: { payment: ["Gift message is required"] },
      byOrderField: {},
    });
  });

  it.each([false, true])(
    "never treats a line item's own field as an order field (fields failed: %s)",
    (failed) => {
      const lineField = { ...giftMessage, step: "cart", line_item_id: "li_1" };

      expect(
        requirementMessages(cart({ requirements: [lineField] }), {
          ...fields,
          failed,
        }),
      ).toEqual({
        bySection: { cart: ["Gift message is required"] },
        byOrderField: {},
      });
    },
  );

  it("sends a purchase order number to its section when the company requires one", () => {
    const bySection = (po_number_required: boolean) =>
      requirementMessages(
        cart({ requirements: [poNumber], po_number_required }),
        fields,
      ).bySection;

    expect(bySection(true)).toEqual({ po: ["Add a purchase order number"] });
    expect(bySection(false)).toEqual({
      payment: ["Add a purchase order number"],
    });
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
  it("asks a company buyer, and any cart that requires one", () => {
    expect(asksForPurchaseOrder(cart())).toBe(false);
    expect(asksForPurchaseOrder(cart({ company_id: "co_1" }))).toBe(true);
    expect(asksForPurchaseOrder(cart({ po_number_required: true }))).toBe(true);
  });
});

describe("billingFollowsShipping", () => {
  it("holds until the cart has a billing address of its own", () => {
    const billed = (shipping_eq_billing_address: boolean) =>
      cart({ billing_address: { id: "addr_1" }, shipping_eq_billing_address });

    expect(billingFollowsShipping(cart({ billing_address: null }))).toBe(true);
    expect(billingFollowsShipping(billed(true))).toBe(true);
    expect(billingFollowsShipping(billed(false))).toBe(false);
  });
});

describe("hasPayableTotal", () => {
  const priced = (total: string | null, item_total: string | null = null) =>
    cart({ total, item_total });

  it("is true for a positive total", () => {
    expect(hasPayableTotal(priced("19.99"))).toBe(true);
  });

  it("falls back to item_total when total is null", () => {
    expect(hasPayableTotal(priced(null, "5.00"))).toBe(true);
  });

  it("is false when both total and item_total are null (prices hidden)", () => {
    expect(hasPayableTotal(priced(null, null))).toBe(false);
  });

  it("is false for a zero total", () => {
    expect(hasPayableTotal(priced("0.00"))).toBe(false);
  });

  it("is false for a non-numeric total", () => {
    expect(hasPayableTotal(priced("abc"))).toBe(false);
  });
});

describe("cartItemsFingerprint", () => {
  const items = [
    { id: "li_1", quantity: 2, total: "10.00" },
    { id: "li_2", quantity: 1, total: "5.00" },
  ];
  const fingerprint = cartItemsFingerprint(cart({ items, total: "15.00" }));

  it("changes with the line items and their quantities", () => {
    expect(cartItemsFingerprint(cart({ items: [items[0]] }))).not.toBe(
      fingerprint,
    );
    expect(
      cartItemsFingerprint(
        cart({ items: [{ ...items[0], quantity: 3 }, items[1]] }),
      ),
    ).not.toBe(fingerprint);
  });

  // Checkout changes totals that CartContext does not see.
  it("ignores totals", () => {
    expect(
      cartItemsFingerprint(
        cart({
          items: items.map((item) => ({ ...item, total: "1.00" })),
          total: "2.00",
          discount_total: "-13.00",
        }),
      ),
    ).toBe(fingerprint);
  });

  it("is blank without a cart", () => {
    expect(cartItemsFingerprint(null)).toBe("");
  });
});

describe("isDigitalOnly", () => {
  function fulfillment(
    fulfillment_type: Fulfillment["fulfillment_type"],
    status: Fulfillment["status"] = "unfulfilled",
  ): Fulfillment {
    return { fulfillment_type, status } as Fulfillment;
  }

  it("is true when every fulfillment is digital", () => {
    expect(
      isDigitalOnly([fulfillment("digital"), fulfillment("digital")]),
    ).toBe(true);
  });

  it("is false for a cart mixing digital and physical deliveries", () => {
    expect(
      isDigitalOnly([fulfillment("digital"), fulfillment("shipping")]),
    ).toBe(false);
    expect(isDigitalOnly([fulfillment("digital"), fulfillment("pickup")])).toBe(
      false,
    );
  });

  it("is false until the cart has fulfillments", () => {
    expect(isDigitalOnly([])).toBe(false);
    expect(isDigitalOnly(undefined)).toBe(false);
  });

  it("ignores a canceled fulfillment", () => {
    expect(
      isDigitalOnly([
        fulfillment("digital"),
        fulfillment("shipping", "canceled"),
      ]),
    ).toBe(true);
    expect(isDigitalOnly([fulfillment("digital", "canceled")])).toBe(false);
  });
});

describe("deliveryChanged", () => {
  const delivered = (
    name: string,
    display_cost: string,
    { id = "dr_1", fulfillment_type = "shipping" } = {},
  ) =>
    cart({
      fulfillments: [
        {
          id: `ful_${id}`,
          fulfillment_type,
          status: "unfulfilled",
          delivery_rates: [
            { id: "dr_0", name: "Other", display_cost: "$1", selected: false },
            { id, name, display_cost, selected: true },
          ],
        },
      ],
    });
  const shown = delivered("Standard", "$5");

  it("holds when the selected option has another name or price", () => {
    expect(deliveryChanged(shown, delivered("Express", "$5"))).toBe(true);
    expect(deliveryChanged(shown, delivered("Standard", "$8"))).toBe(true);
  });

  it("holds when the server picks the first delivery", () => {
    expect(deliveryChanged(cart(), shown)).toBe(true);
  });

  // Spree rebuilds deliveries with new ids, after a corrected phone number say.
  it("ignores new ids for the same choice", () => {
    expect(
      deliveryChanged(shown, delivered("Standard", "$5", { id: "dr_9" })),
    ).toBe(false);
  });

  it("ignores a cart that is now digital-only", () => {
    const digital = delivered("Digital", "$0", { fulfillment_type: "digital" });

    expect(deliveryChanged(shown, digital)).toBe(false);
    expect(deliveryChanged(digital, shown)).toBe(true);
  });

  it("is a fact apart from the unmet requirements, for the page to report together", () => {
    const fresh = {
      ...delivered("Express", "$15"),
      requirements: [giftMessage],
    };

    expect(deliveryChanged(shown, fresh)).toBe(true);
    expect(
      requirementMessages(fresh, { definitions: [], failed: true }).bySection,
    ).toEqual({ "order-fields": ["Gift message is required"] });
  });
});

describe("shipsToOtherCompany", () => {
  const cart = (
    company_id: string | null,
    owner: { id: string; type: string } | null,
  ) =>
    ({
      company_id,
      shipping_address: { id: "addr_1", owner },
    }) as Pick<Cart, "company_id" | "shipping_address">;
  const bakery = { id: "comp_bakery", type: "company" };

  it("finds an address left from the company before", () => {
    expect(shipsToOtherCompany(cart("comp_cafe", bakery), [])).toBe(true);
    expect(shipsToOtherCompany(cart(null, bakery), [])).toBe(true);
  });

  it("keeps the company's own, a parent's and the shopper's addresses", () => {
    expect(shipsToOtherCompany(cart("comp_bakery", bakery), [])).toBe(false);
    expect(
      shipsToOtherCompany(cart("comp_north", bakery), [{ id: "addr_1" }]),
    ).toBe(false);
    expect(
      shipsToOtherCompany(
        cart("comp_cafe", { id: "cust_1", type: "customer" }),
        [],
      ),
    ).toBe(false);
    expect(shipsToOtherCompany(cart("comp_cafe", null), [])).toBe(false);
    expect(
      shipsToOtherCompany(
        { company_id: "comp_cafe", shipping_address: null },
        [],
      ),
    ).toBe(false);
  });
});

describe("companyObstacle", () => {
  const open = { companyRegistration: true };

  it("reads a missing company from the prices the cart hides", () => {
    const obstacle = (pricing_access: Cart["pricing_access"]) =>
      companyObstacle({ pricing_access }, open);
    expect(obstacle("company_required")).toBe("register");
    expect(obstacle("approval_pending")).toBe("approval");
    expect(obstacle("email_confirmation_required")).toBe("confirm_email");
    expect(obstacle(null)).toBeNull();
    // Signing in is another matter, and so is a plugin's own reason.
    expect(obstacle("login_required")).toBeNull();
    expect(obstacle("credit_check")).toBeNull();
  });

  it("asks an undecided buyer to choose before anything is refused", () => {
    const cart = { pricing_access: null };
    expect(companyObstacle(cart, { ...open, undecided: true })).toBe(
      "selection",
    );
    expect(companyObstacle(cart, { ...open, undecided: false })).toBeNull();
  });

  it("offers no registration where the store takes none", () => {
    expect(
      companyObstacle(
        { pricing_access: "company_required" },
        { companyRegistration: false },
      ),
    ).toBe("company_only");
  });

  it("reads the rest from what Spree refused", () => {
    const refusedWith = (refusal: string) =>
      companyObstacle({ pricing_access: null }, { ...open, refusal });
    expect(refusedWith("company_selection_required")).toBe("selection");
    expect(refusedWith("company_activation_required")).toBe("register");
    expect(refusedWith("email_confirmation_required")).toBe("confirm_email");
    expect(refusedWith("out_of_stock")).toBeNull();
  });

  it("explains a refusal whose reason for hiding prices it does not know", () => {
    expect(
      companyObstacle(
        { pricing_access: "credit_check" },
        { ...open, refusal: "company_activation_required" },
      ),
    ).toBe("register");
  });
});

describe("lineItemProblems", () => {
  const line = (code: string, line_item_id = "li_1") =>
    ({
      step: "cart",
      field: "line_items",
      code,
      line_item_id,
      message: code,
    }) as Requirement;
  const cart = {
    requirements: [
      line("not_orderable"),
      line("quantity_rule_violated"),
      line("not_orderable", "li_2"),
      line("some_other_rule"),
      address,
    ],
  };

  it("says what holds back this line", () => {
    expect(lineItemProblems(cart, "li_1", { ruleShown: false })).toEqual([
      "not_orderable",
      "quantity_rule_violated",
    ]);
    expect(lineItemProblems(cart, "li_3", { ruleShown: false })).toEqual([]);
  });

  it("leaves the quantity to a stepper that explains its rule", () => {
    expect(lineItemProblems(cart, "li_1", { ruleShown: true })).toEqual([
      "not_orderable",
    ]);
  });
});

describe("refusalCode", () => {
  it("finds the company among what a refused order misses", () => {
    const refused = (...codes: string[]) => ({
      code: "cart_cannot_complete",
      details: {
        code: "validation_failed",
        errors: codes.map((code) => ({ code, step: "address" })),
      },
    });
    expect(refusalCode(refused("company_selection_required"))).toBe(
      "company_selection_required",
    );
    expect(
      refusalCode(refused("email_required", "email_confirmation_required")),
    ).toBe("email_confirmation_required");
    expect(refusalCode(refused("email_required"))).toBe("cart_cannot_complete");
  });

  it("takes a refused payment's own code", () => {
    expect(refusalCode({ code: "company_activation_required" })).toBe(
      "company_activation_required",
    );
    // A broken rule lists its fields, not a list of requirements.
    expect(
      refusalCode({ code: "validation_error", details: { email: ["taken"] } }),
    ).toBe("validation_error");
    expect(refusalCode(new Error("offline"))).toBeNull();
  });
});
