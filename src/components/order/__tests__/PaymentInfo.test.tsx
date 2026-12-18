import type { Payment } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/hooks/useFormatMoney", () => ({
  useFormatMoney: () => (amount: string) => amount,
}));

import { PaymentInfo } from "../PaymentInfo";

function payment(type: string, displayName: string) {
  return {
    id: "py_1",
    amount: "89.99",
    source_type: "payment_source",
    source: { id: "ps_1", type, display_name: displayName },
    payment_method: { id: "pm_1", name: "Stripe" },
  } as unknown as Payment;
}

describe("PaymentInfo", () => {
  it("shows the method the buyer paid with and its logo, not the gateway", () => {
    const { container } = render(
      <PaymentInfo payment={payment("blik", "BLIK")} currency="PLN" />,
    );

    expect(screen.getByText("BLIK")).toBeInTheDocument();
    expect(screen.queryByText("Stripe")).not.toBeInTheDocument();
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "/payment-methods/blik.svg",
    );
  });

  it("shows the gateway when Spree recorded no method", () => {
    const { container } = render(
      <PaymentInfo
        payment={payment("payment_source", "Payment Source")}
        currency="PLN"
      />,
    );

    expect(screen.getByText("Stripe")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });
});
