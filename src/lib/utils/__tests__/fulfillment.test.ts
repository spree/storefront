import type { Fulfillment } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import { isDigitalOnly } from "@/lib/utils/fulfillment";

function fulfillment(
  fulfillment_type: Fulfillment["fulfillment_type"],
  status: Fulfillment["status"] = "unfulfilled",
): Fulfillment {
  return { fulfillment_type, status } as Fulfillment;
}

describe("isDigitalOnly", () => {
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
