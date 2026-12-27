import type { Cart, CreditCard, PaymentMethod } from "@spree/sdk";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef, useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/components/checkout/AddressFormFields", () => ({
  AddressFormFields: () => null,
}));
vi.mock("@/lib/payments/adyen/AdyenPaymentForm", () => ({
  AdyenPaymentForm: ({ sessionId }: { sessionId: string }) => (
    <div data-testid="adyen-form">{sessionId}</div>
  ),
}));
vi.mock("@/components/checkout/PayPalPaymentForm", () => ({
  PayPalPaymentForm: () => null,
}));

const getCreditCards = vi.fn();
vi.mock("@/lib/data/credit-cards", () => ({
  getCreditCards: () => getCreditCards(),
}));
const createCheckoutPaymentSession = vi.fn();
vi.mock("@/lib/data/payment", () => ({
  createCheckoutPaymentSession: (...args: unknown[]) =>
    createCheckoutPaymentSession(...args),
  createDirectPayment: vi.fn(),
  getCheckoutPaymentSession: vi.fn(),
  updateCheckoutPaymentSession: vi.fn(),
}));

import {
  PaymentSection,
  type PaymentSectionHandle,
} from "@/components/checkout/PaymentSection";
import {
  type GatewayFormProps,
  type GatewayModule,
  gateways,
} from "@/lib/payments";

const method = (
  id: string,
  type: string,
  overrides: Partial<PaymentMethod> = {},
) =>
  ({
    id: `pm_${id}`,
    name: id,
    type,
    session_required: true,
    public_preferences: {},
    ...overrides,
  }) as unknown as PaymentMethod;

const check = method("Check", "check", { session_required: false });
const stripeUs = method("Stripe US", "stripe", {
  public_preferences: { publishable_key: "pk_us" },
});
const stripeEu = method("Stripe EU", "stripe", {
  public_preferences: { publishable_key: "pk_eu" },
});
const adyen = method("Adyen", "adyen");

const sessions: Record<string, object> = {
  [stripeUs.id]: { client_secret: "us_secret" },
  [stripeEu.id]: { client_secret: "eu_secret" },
  [adyen.id]: {
    session_data: "data",
    client_key: "test_KEY",
    environment: "test",
  },
};

const savedCard = {
  id: "card_1",
  default: true,
  gateway_payment_profile_id: "pm_saved_card",
  brand: "visa",
  month: 12,
  year: 2030,
} as unknown as CreditCard;

const confirmPayment = vi.fn();
const confirmSavedCard = vi.fn();
const formMounts = vi.fn();
const module: GatewayModule = {
  Form: ({ method, sessionData, onReady }: GatewayFormProps) => {
    useEffect(() => {
      formMounts(method.id);
      onReady({ confirmPayment });
    }, [method.id, onReady]);
    return (
      <div data-testid="gateway-form">{String(sessionData.client_secret)}</div>
    );
  },
  confirmSavedCard,
};

const load = vi.spyOn(gateways[0], "load");

function pendingLoad() {
  let arrive!: () => void;
  load.mockReturnValueOnce(
    new Promise((resolve) => {
      arrive = () => resolve(module);
    }),
  );
  return () => act(async () => arrive());
}

function sectionFor(
  cart: Cart,
  ref?: React.Ref<PaymentSectionHandle>,
  saveBilling: () => Promise<Cart> = async () => cart,
) {
  return (
    <PaymentSection
      ref={ref}
      cart={cart}
      countries={[]}
      isAuthenticated
      fetchStates={vi.fn().mockResolvedValue([])}
      onUpdateBillingAddress={saveBilling}
      onPaymentComplete={onPaymentComplete}
      processing={false}
      setProcessing={vi.fn()}
    />
  );
}

const cartWith = (...payment_methods: PaymentMethod[]) =>
  ({
    id: "cart_1",
    total: "10.00",
    amount_due: "10.00",
    currency: "USD",
    payment_methods,
    shipping_address: null,
    billing_address: null,
  }) as unknown as Cart;

const onPaymentComplete = vi.fn();

async function renderWith(...methods: PaymentMethod[]) {
  const ref = createRef<PaymentSectionHandle>();
  const cart = cartWith(...methods);
  const view = render(sectionFor(cart, ref));
  // Saved cards, then the session.
  await act(async () => {});
  return { ...view, ref, cart };
}

async function pick(name: string) {
  fireEvent.click(screen.getByRole("radio", { name }));
  await act(async () => {});
}

async function payNow(ref: React.RefObject<PaymentSectionHandle | null>) {
  let result: { error?: string } | undefined;
  await act(async () => {
    result = await ref.current?.submit();
  });
  return result;
}

describe("PaymentSection loading a gateway", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    load.mockReset().mockResolvedValue(module);
    getCreditCards.mockResolvedValue({ data: [] });
    confirmPayment.mockResolvedValue({});
    confirmSavedCard.mockResolvedValue({});
    onPaymentComplete.mockResolvedValue(true);
    createCheckoutPaymentSession.mockImplementation(
      async (_cartId: string, methodId: string) => ({
        success: true,
        session: {
          id: `ps_${methodId}`,
          external_id: `ext_${methodId}`,
          external_data: sessions[methodId],
        },
      }),
    );
  });

  it("downloads nothing while no method of the gateway is selected", async () => {
    await renderWith(check, adyen, stripeUs);
    await pick("Adyen");
    expect(await screen.findByTestId("adyen-form")).toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();

    await pick("Stripe US");
    expect(screen.getByTestId("gateway-form")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("downloads nothing for a method without its key", async () => {
    await renderWith(method("Stripe US", "stripe"));

    expect(screen.getByText("unsupportedGateway")).toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();
  });

  it("shows the loading state and charges nothing until the form is here", async () => {
    const arrive = pendingLoad();
    const { ref } = await renderWith(stripeUs);

    expect(screen.getByText("loadingPaymentForm")).toBeInTheDocument();
    expect(await payNow(ref)).toEqual({ error: "failedToInitPayment" });
    expect(onPaymentComplete).not.toHaveBeenCalled();

    await arrive();
    expect(screen.queryByText("loadingPaymentForm")).not.toBeInTheDocument();
    // Says why pressing Pay now did nothing, until the next try.
    expect(screen.getByText("failedToInitPayment")).toBeInTheDocument();
    expect(await payNow(ref)).toEqual({});
    expect(screen.queryByText("failedToInitPayment")).not.toBeInTheDocument();
    expect(confirmPayment).toHaveBeenCalledTimes(1);
    expect(onPaymentComplete).toHaveBeenCalledTimes(1);
  });

  it("charges no saved card until the gateway is here", async () => {
    getCreditCards.mockResolvedValue({ data: [savedCard] });
    const arrive = pendingLoad();
    const { ref } = await renderWith(stripeUs);

    // The card and its session don't wait for the gateway's code.
    expect(createCheckoutPaymentSession).toHaveBeenCalledWith(
      "cart_1",
      stripeUs.id,
      expect.objectContaining({ stripe_payment_method_id: "pm_saved_card" }),
    );
    expect(screen.getByText("savedCardLabel")).toBeInTheDocument();
    expect(await payNow(ref)).toEqual({ error: "failedToInitPayment" });
    expect(onPaymentComplete).not.toHaveBeenCalled();

    await arrive();
    expect(await payNow(ref)).toEqual({});
    expect(confirmSavedCard).toHaveBeenCalledWith(
      expect.objectContaining({
        method: stripeUs,
        cardId: "pm_saved_card",
        sessionData: expect.objectContaining({ client_secret: "us_secret" }),
      }),
    );
  });

  it("charges the saved card when the gateway arrives while billing is saved", async () => {
    getCreditCards.mockResolvedValue({ data: [savedCard] });
    const arrive = pendingLoad();
    const { ref, cart, rerender } = await renderWith(stripeUs);
    let saved!: () => void;
    const saving = new Promise<Cart>((resolve) => {
      saved = () => resolve(cart);
    });
    rerender(sectionFor(cart, ref, () => saving));

    let paying: Promise<{ error?: string }> | undefined;
    await act(async () => {
      paying = ref.current?.submit();
    });
    await arrive();
    await act(async () => saved());

    expect(await paying).toEqual({});
    expect(confirmSavedCard).toHaveBeenCalledTimes(1);
    expect(onPaymentComplete).toHaveBeenCalledTimes(1);
  });

  describe("when the download fails", () => {
    beforeEach(() => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      load.mockRejectedValueOnce(new Error("ChunkLoadError"));
    });

    it("says so, takes no payment, and loads the form on a retry", async () => {
      const { ref } = await renderWith(stripeUs);

      expect(screen.getByText("failedToInitPayment")).toBeInTheDocument();
      expect(await payNow(ref)).toEqual({ error: "failedToInitPayment" });
      expect(onPaymentComplete).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "tryAgain" }));
      await act(async () => {});

      expect(screen.getByTestId("gateway-form")).toHaveTextContent("us_secret");
      expect(screen.queryByText("failedToInitPayment")).not.toBeInTheDocument();
      expect(createCheckoutPaymentSession).toHaveBeenCalledTimes(1);
    });

    it("lets the shopper pay another way, and starts over on the way back", async () => {
      await renderWith(stripeUs, adyen);
      expect(
        screen.getByRole("button", { name: "tryAgain" }),
      ).toBeInTheDocument();

      await pick("Adyen");
      expect(await screen.findByTestId("adyen-form")).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "tryAgain" }),
      ).not.toBeInTheDocument();

      await pick("Stripe US");
      expect(screen.getByTestId("gateway-form")).toBeInTheDocument();
    });
  });

  it("ignores a gateway that arrives after the shopper picked another method", async () => {
    const arrive = pendingLoad();
    const { ref } = await renderWith(stripeUs, adyen);
    await pick("Adyen");
    await arrive();

    expect(await screen.findByTestId("adyen-form")).toBeInTheDocument();
    expect(screen.queryByTestId("gateway-form")).not.toBeInTheDocument();
    // No handle was set, so Adyen's own form not being ready still stops it.
    expect(await payNow(ref)).toEqual({ error: "failedToInitPayment" });
    expect(confirmPayment).not.toHaveBeenCalled();
  });

  it("pairs each account's form with its own session when switching while loading", async () => {
    const arrive = pendingLoad();
    const { ref } = await renderWith(stripeUs, stripeEu);
    await pick("Stripe EU");
    await arrive();

    expect(screen.getByTestId("gateway-form")).toHaveTextContent("eu_secret");
    expect(formMounts.mock.calls).toEqual([[stripeEu.id]]);
    await payNow(ref);
    expect(onPaymentComplete).toHaveBeenCalledWith({
      type: "session",
      sessionId: `ps_${stripeEu.id}`,
    });
  });

  it("keeps the form mounted when the cart re-renders", async () => {
    const { rerender, cart } = await renderWith(stripeUs);
    rerender(sectionFor({ ...cart }));
    await act(async () => {});

    expect(formMounts).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
