import type { Cart, CustomFieldDefinition } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  awaitsShopperFields,
  type CustomFieldType,
  fromDateTimeLocal,
  isCustomFieldRequirement,
  isFillableField,
  isFilled,
  isPaymentRequirement,
  toApiValue,
  toDateTimeLocal,
  toFieldValue,
  valueSignature,
} from "../order-fields";

function definition(
  field_type: CustomFieldType,
  validations: Partial<CustomFieldDefinition["validations"]> = {},
): CustomFieldDefinition {
  return {
    id: "cfdef_1",
    namespace: "checkout",
    key: "gift_message",
    full_key: "checkout.gift_message",
    label: "Gift message",
    field_type,
    resource_type: "order",
    validations: {
      required: true,
      min: null,
      max: null,
      regex: null,
      multiple: false,
      choices: [],
      ...validations,
    },
  };
}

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

describe("awaitsShopperFields", () => {
  it("holds while a required field the shopper fills is missing", () => {
    expect(
      awaitsShopperFields({
        requirements: [paymentRequirement, giftMessageRequirement],
      }),
    ).toBe(true);
  });

  it("holds while a store's own rule refuses a field's value", () => {
    expect(
      awaitsShopperFields({
        requirements: [
          paymentRequirement,
          {
            step: "delivery",
            field: "checkout.delivery_date",
            code: "delivery_date_too_soon",
            message: "Choose a later date",
          },
        ],
      }),
    ).toBe(true);
  });

  it("clears once only other requirements are left", () => {
    expect(awaitsShopperFields({ requirements: [paymentRequirement] })).toBe(
      false,
    );
    expect(
      awaitsShopperFields({
        requirements: undefined as unknown as Cart["requirements"],
      }),
    ).toBe(false);
  });
});

describe("isFillableField", () => {
  it("leaves out the types a storefront form cannot collect", () => {
    expect(isFillableField(definition("short_text"))).toBe(true);
    expect(isFillableField(definition("choice"))).toBe(true);
    expect(isFillableField(definition("json"))).toBe(false);
    expect(isFillableField(definition("rich_text"))).toBe(false);
  });
});

describe("toFieldValue", () => {
  it("reads each type into what its input holds", () => {
    expect(toFieldValue(definition("short_text"), "Happy birthday")).toBe(
      "Happy birthday",
    );
    expect(toFieldValue(definition("number"), "12.5")).toBe("12.5");
    expect(toFieldValue(definition("boolean"), true)).toBe(true);
    expect(toFieldValue(definition("boolean"), null)).toBe(false);
    expect(toFieldValue(definition("choice"), "red")).toBe("red");
    expect(
      toFieldValue(definition("choice", { multiple: true }), ["red", "blue"]),
    ).toEqual(["red", "blue"]);
    expect(
      toFieldValue(definition("choice", { multiple: true }), null),
    ).toEqual([]);
    expect(toFieldValue(definition("short_text"), null)).toBe("");
  });

  it("keeps a stored date-time as the instant, for the browser to convert", () => {
    const stored = "2026-12-24T18:30:00Z";
    expect(toFieldValue(definition("date_time"), stored)).toBe(stored);
  });

  it("round-trips a date-time through the shopper's time zone", () => {
    const local = "2026-12-24T18:30";
    const stored = fromDateTimeLocal(local);
    expect(stored).toBe(new Date(local).toISOString());
    expect(toApiValue(definition("date_time"), stored)).toBe(stored);
    expect(toDateTimeLocal(stored)).toBe(local);
  });

  it("keeps a year still being typed four digits long", () => {
    const local = "0002-12-24T18:30";
    expect(toDateTimeLocal(fromDateTimeLocal(local))).toBe(local);
  });
});

describe("toApiValue", () => {
  it("sends whitespace alone as a blank, which clears the field", () => {
    expect(toApiValue(definition("short_text"), "   ")).toBe("");
    expect(toApiValue(definition("short_text"), "Hi there")).toBe("Hi there");
  });
});

describe("isFilled and valueSignature", () => {
  it("treats every blank as the same unanswered value", () => {
    expect(isFilled(undefined)).toBe(false);
    expect(isFilled("  ")).toBe(false);
    expect(isFilled([])).toBe(false);
    expect(isFilled(false)).toBe(true);
    expect(valueSignature(undefined)).toBe(valueSignature(""));
    expect(valueSignature([])).toBe(valueSignature(" "));
    expect(valueSignature("a ")).toBe(valueSignature("a"));
    expect(valueSignature("a")).not.toBe(valueSignature("b"));
  });
});
