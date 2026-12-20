import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Payment } from "@spree/sdk";
import { describe, expect, it } from "vitest";
import {
  PAYMENT_SOURCE_LOGOS,
  paymentSourceDetails,
  paymentSourceLogo,
} from "./source";

// The logos ship with the storefront app, at the paths this package names.
// Resolved from this file rather than the working directory, which is the
// workspace root when `pnpm test` runs there.
const PUBLIC_DIR = join(import.meta.dirname, "../../../../apps/next/public");

function payment(source: object | null, sourceType = "payment_source") {
  return {
    id: "py_1",
    amount: "10.00",
    source_type: sourceType,
    source,
    payment_method: { id: "pm_1", name: "Stripe" },
  } as unknown as Payment;
}

describe("paymentSourceDetails", () => {
  it("names the method the buyer paid with, with its logo", () => {
    expect(
      paymentSourceDetails(payment({ type: "blik", display_name: "BLIK" })),
    ).toEqual({
      name: "BLIK",
      logo: "/payment-methods/blik.svg",
      typed: true,
      isCard: false,
    });
  });

  it("reads Stripe's and Adyen's names for one method alike", () => {
    expect(paymentSourceLogo("przelewy24")).toBe(
      paymentSourceLogo("online_banking_poland"),
    );
    expect(paymentSourceLogo("sepa_debit")).toBe(
      paymentSourceLogo("sepa_direct_debit"),
    );
  });

  it("falls back to the store's method for a source of no kind", () => {
    expect(
      paymentSourceDetails(
        payment({ type: "payment_source", display_name: "Payment Source" }),
      ),
    ).toMatchObject({ name: "Stripe", logo: null, typed: false });
  });

  it("names a method it has no logo for", () => {
    expect(
      paymentSourceDetails(payment({ type: "oney", display_name: "Oney" })),
    ).toMatchObject({ name: "Oney", logo: null, typed: true });
  });

  it("marks a gateway's unsaved card", () => {
    expect(
      paymentSourceDetails(payment({ type: "card", display_name: "Card" })),
    ).toMatchObject({ name: "Card", isCard: true });
  });

  it("uses the store's method when there is no source", () => {
    expect(paymentSourceDetails(payment(null, ""))).toMatchObject({
      name: "Stripe",
      typed: false,
    });
  });
});

describe("PAYMENT_SOURCE_LOGOS", () => {
  it.each([...new Set(Object.values(PAYMENT_SOURCE_LOGOS))])(
    "has a file for %s",
    (logo) => {
      expect(
        existsSync(join(PUBLIC_DIR, "payment-methods", `${logo}.svg`)),
      ).toBe(true);
    },
  );
});
