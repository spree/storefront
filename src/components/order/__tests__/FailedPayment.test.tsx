import type { Payment } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/components/order/PaymentInfo", () => ({
  PaymentInfo: () => null,
}));

import { DeclinedPayment, FailedPaymentNotice } from "../FailedPayment";

function failed(kind?: string | null): Payment {
  return {
    id: "py_1",
    status: "failed",
    general_failure_kind: kind,
  } as unknown as Payment;
}

describe("FailedPaymentNotice", () => {
  it.each([
    ["declined", "paymentFailureReason.declined"],
    ["action_required", "paymentFailureReason.actionRequired"],
    ["incorrect_details", "paymentFailureReason.incorrectDetails"],
    ["source_invalid", "paymentFailureReason.sourceInvalid"],
    ["processing_error", "paymentFailureReason.processingError"],
    ["fraud_suspected", "paymentFailureReason.declined"],
  ])("explains a %s failure", (kind, message) => {
    render(<FailedPaymentNotice payment={failed(kind)} />);

    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("falls back to a general message when no reason was recorded", () => {
    render(<FailedPaymentNotice payment={failed(undefined)} />);

    expect(screen.getByText("paymentFailedDescription")).toBeInTheDocument();
  });
});

describe("DeclinedPayment", () => {
  it("labels the payment with its reason", () => {
    render(
      <DeclinedPayment payment={failed("source_invalid")} currency="USD" />,
    );

    expect(
      screen.getByText("paymentFailureLabel.sourceInvalid"),
    ).toBeInTheDocument();
  });

  it("labels it declined when no reason was recorded", () => {
    render(<DeclinedPayment payment={failed(null)} currency="USD" />);

    expect(screen.getByText("paymentDeclined")).toBeInTheDocument();
  });
});
