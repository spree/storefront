import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GatewayFormProps } from "@/lib/payments";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const adyenForm = vi.hoisted(() => vi.fn());
vi.mock("@/lib/payments/adyen/AdyenPaymentForm", () => ({
  AdyenPaymentForm: (props: object) => {
    adyenForm(props);
    return <div data-testid="adyen-form" />;
  },
}));

import { Form } from "@/lib/payments/adyen";

const sessionData = {
  _external_id: "CS1234",
  session_data: "opened_data",
  client_key: "test_KEY",
  environment: "test",
};

function renderForm(props: Partial<GatewayFormProps> = {}) {
  render(
    <Form
      method={{ id: "pm_adyen", type: "adyen" } as GatewayFormProps["method"]}
      sessionData={sessionData}
      onReady={vi.fn()}
      amountDue="10.50"
      currency="USD"
      onBeforeSubmit={vi.fn()}
      onOpen={vi.fn()}
      onApproved={vi.fn()}
      onFailed={vi.fn()}
      {...props}
    />,
  );
  return adyenForm.mock.lastCall?.[0] as {
    amount?: { value: number; currency: string };
    onBeforeSubmit: () => Promise<string>;
  };
}

describe("Adyen's Form", () => {
  beforeEach(() => adyenForm.mockClear());

  it.each([
    ["10.50", "USD", 1050],
    ["1050", "JPY", 1050],
    ["10.505", "KWD", 10505],
    // Adyen counts these differently from ISO 4217 or `Intl`.
    ["1050", "CLP", 105000],
    ["1050", "HUF", 105000],
    ["1050", "COP", 105000],
    ["1050", "IDR", 1050],
  ] as const)(
    "shows %s %s in Adyen's minor units",
    (amountDue, currency, value) => {
      expect(renderForm({ amountDue, currency }).amount).toEqual({
        value,
        currency,
      });
    },
  );

  it("shows no amount when the cart's is hidden", () => {
    expect(renderForm({ amountDue: null }).amount).toBeUndefined();
  });

  it("asks Spree to make the session payable and pays with the new data", async () => {
    const onBeforeSubmit = vi
      .fn()
      .mockResolvedValue({ session_data: "payable_data" });
    const form = renderForm({ onBeforeSubmit });

    await expect(form.onBeforeSubmit()).resolves.toBe("payable_data");
    expect(onBeforeSubmit).toHaveBeenCalledExactlyOnceWith({ submit: true });
  });

  it.each([undefined, null, {}, { session_data: "" }])(
    "refuses to pay when Spree answers with %j",
    async (answer) => {
      const form = renderForm({
        onBeforeSubmit: vi.fn().mockResolvedValue(answer),
      });

      await expect(form.onBeforeSubmit()).rejects.toThrow(
        "failedToInitPayment",
      );
    },
  );

  it("shows a session without its client key as unavailable", () => {
    renderForm({ sessionData: { ...sessionData, client_key: "" } });

    expect(screen.getByText("unsupportedGateway")).toBeInTheDocument();
    expect(adyenForm).not.toHaveBeenCalled();
  });
});
