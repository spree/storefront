import type { Address } from "@spree/sdk";
import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { stripe, elements, paymentElementOptions } = vi.hoisted(() => ({
  stripe: { confirmPayment: vi.fn() },
  elements: {},
  paymentElementOptions: vi.fn(),
}));
vi.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }: { children: React.ReactNode }) => children,
  PaymentElement: ({ options }: { options: unknown }) => {
    paymentElementOptions(options);
    return null;
  },
  useElements: () => elements,
  useStripe: () => stripe,
}));
vi.mock("@/lib/payments/stripe/stripe", () => ({ getStripe: () => null }));

import type { BillingDetails, GatewayFormHandle } from "@/lib/payments";
import { StripePaymentForm } from "@/lib/payments/stripe/StripePaymentForm";

const address = {
  first_name: "Ada",
  last_name: "Lovelace",
  address1: "1 Main St",
  address2: null,
  city: "New York",
  postal_code: "10001",
  phone: null,
  country_code: "US",
  state_code: "NY",
  state_name: "New York",
} as Address;

async function confirmWith(billing: BillingDetails) {
  let handle: GatewayFormHandle | undefined;
  render(
    <StripePaymentForm
      clientSecret="secret"
      publishableKey="pk_test"
      onReady={(ready) => {
        handle = ready;
      }}
    />,
  );
  await act(async () => {
    await handle?.confirmPayment("https://shop.test/return", billing);
  });
  return stripe.confirmPayment.mock.calls[0][0].confirmParams
    .payment_method_data.billing_details;
}

describe("StripePaymentForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stripe.confirmPayment.mockResolvedValue({});
  });

  it("hides Stripe's address fields and sends every one of them itself", async () => {
    const details = await confirmWith({ address, email: "ada@example.com" });

    expect(paymentElementOptions).toHaveBeenCalledWith(
      expect.objectContaining({
        fields: { billingDetails: { address: "never" } },
      }),
    );
    // Stripe.js refuses to confirm when a hidden field is left out, so the
    // blank second line is sent too.
    expect(details).toEqual({
      name: "Ada Lovelace",
      email: "ada@example.com",
      address: {
        line1: "1 Main St",
        line2: "",
        city: "New York",
        state: "NY",
        postal_code: "10001",
        country: "US",
      },
    });
  });

  it("sends the state's name when it has no code", async () => {
    const details = await confirmWith({
      address: { ...address, state_code: null, state_name: "Mazowieckie" },
      email: null,
    });

    expect(details.address.state).toBe("Mazowieckie");
    expect(details).not.toHaveProperty("email");
  });
});
