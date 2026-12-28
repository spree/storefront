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
const paypal = method("PayPal", "paypal_checkout");
const razorpay = method("Razorpay", "razorpay_checkout");

const sessions: Record<string, object> = {
  [stripeUs.id]: { client_secret: "us_secret" },
  [stripeEu.id]: { client_secret: "eu_secret" },
  [adyen.id]: { session_data: "data" },
  [paypal.id]: { client_id: "client" },
  [razorpay.id]: { order_id: "order" },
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

/** Stands in for a form whose approval places the order. */
function ApprovalForm({
  id,
  onReady,
  onOpen,
  onApproved,
}: GatewayFormProps & { id: string }) {
  useEffect(() => {
    formMounts(id);
    onReady({ confirmPayment });
  }, [id, onReady]);
  return (
    <div data-testid={id}>
      <button type="button" onClick={onOpen}>
        open window
      </button>
      <button type="button" onClick={() => onApproved("result")}>
        approve
      </button>
    </div>
  );
}
const adyenModule: GatewayModule = {
  Form: (props) => <ApprovalForm {...props} id="adyen-form" />,
};
const paypalModule: GatewayModule = {
  Form: (props) => <ApprovalForm {...props} id="paypal-form" />,
};

async function press(name: string) {
  await act(async () => fireEvent.click(screen.getByRole("button", { name })));
}

function spyOnLoad(id: string) {
  const gateway = gateways.find((entry) => entry.id === id);
  if (!gateway) throw new Error(`No gateway "${id}"`);
  return vi.spyOn(gateway, "load");
}
const load = spyOnLoad("stripe");
const loadAdyen = spyOnLoad("adyen");
const loadPayPal = spyOnLoad("paypal");

function pendingLoad(loader = load, loaded = module) {
  let arrive!: () => void;
  loader.mockReturnValueOnce(
    new Promise((resolve) => {
      arrive = () => resolve(loaded);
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
    loadAdyen.mockReset().mockResolvedValue(adyenModule);
    loadPayPal.mockReset().mockResolvedValue(paypalModule);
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

  it("downloads only the gateway of the method the shopper selects", async () => {
    await renderWith(check, adyen, paypal, stripeUs);
    expect(loadAdyen).not.toHaveBeenCalled();
    expect(loadPayPal).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();

    await pick("Adyen");
    expect(screen.getByTestId("adyen-form")).toBeInTheDocument();
    expect(loadPayPal).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();

    await pick("PayPal");
    expect(screen.getByTestId("paypal-form")).toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();

    await pick("Stripe US");
    expect(screen.getByTestId("gateway-form")).toBeInTheDocument();
    for (const loader of [load, loadAdyen, loadPayPal]) {
      expect(loader).toHaveBeenCalledTimes(1);
    }
  });

  it("downloads nothing for a type that has no form here", async () => {
    await renderWith(razorpay, adyen, paypal, stripeUs);

    expect(screen.getByText("unsupportedGateway")).toBeInTheDocument();
    for (const loader of [load, loadAdyen, loadPayPal]) {
      expect(loader).not.toHaveBeenCalled();
    }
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

  it.each([
    ["the billing address", { city: "Paris" }, { city: "Paris" }],
    ["the shipping address when it has none", null, { city: "New York" }],
  ])(
    "hands the form the saved cart's %s",
    async (_name, billing_address, address) => {
      const cart = cartWith(stripeUs);
      const saved = {
        ...cart,
        email: "ada@example.com",
        shipping_address: { city: "New York" },
        billing_address,
      } as unknown as Cart;
      const ref = createRef<PaymentSectionHandle>();
      render(sectionFor(cart, ref, async () => saved));
      await act(async () => {});

      expect(await payNow(ref)).toEqual({});

      expect(confirmPayment).toHaveBeenCalledExactlyOnceWith(
        expect.any(String),
        { address, email: "ada@example.com" },
      );
    },
  );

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

  describe.each([
    { method: adyen, loader: loadAdyen, form: "adyen-form" },
    { method: paypal, loader: loadPayPal, form: "paypal-form" },
  ])("$method.name", ({ method, loader, form }) => {
    it("loads its form on a retry after a failed download", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      loader.mockRejectedValueOnce(new Error("ChunkLoadError"));
      const { ref } = await renderWith(method);

      expect(screen.getByText("failedToInitPayment")).toBeInTheDocument();
      expect(await payNow(ref)).toEqual({ error: "failedToInitPayment" });

      fireEvent.click(screen.getByRole("button", { name: "tryAgain" }));
      await act(async () => {});

      expect(screen.getByTestId(form)).toBeInTheDocument();
      expect(createCheckoutPaymentSession).toHaveBeenCalledTimes(1);
      expect(onPaymentComplete).not.toHaveBeenCalled();
    });

    it("never places the order from Pay now, even once the form accepts it", async () => {
      const { ref } = await renderWith(method);

      expect(await payNow(ref)).toEqual({});

      expect(confirmPayment).toHaveBeenCalledTimes(1);
      expect(onPaymentComplete).not.toHaveBeenCalled();
    });
  });

  it("places the order on Adyen's approval, with its session result", async () => {
    await renderWith(adyen);
    await press("approve");

    expect(onPaymentComplete).toHaveBeenCalledExactlyOnceWith({
      type: "session",
      sessionId: `ps_${adyen.id}`,
      sessionResult: "result",
    });
  });

  it("refuses an approval from a PayPal window it never saw open", async () => {
    await renderWith(paypal);
    await press("approve");

    expect(onPaymentComplete).not.toHaveBeenCalled();
    expect(screen.getByText("totalChanged")).toBeInTheDocument();
  });

  it("does not hold an Adyen approval to a PayPal window opened before", async () => {
    await renderWith(paypal, adyen);
    await press("open window");
    await pick("Adyen");
    await press("approve");

    expect(onPaymentComplete).toHaveBeenCalledTimes(1);
  });

  const lateLoads = [
    { from: stripeUs, loader: load, loaded: module, form: "gateway-form" },
    {
      from: adyen,
      loader: loadAdyen,
      loaded: adyenModule,
      form: "adyen-form",
    },
    {
      from: paypal,
      loader: loadPayPal,
      loaded: paypalModule,
      form: "paypal-form",
    },
  ];
  it.each(
    lateLoads.flatMap((late) =>
      lateLoads
        .filter((next) => next !== late)
        .map((next) => ({ late, next, a: late.from.name, b: next.from.name })),
    ),
  )("keeps $b's form when $a arrives late", async ({ late, next }) => {
    const arrive = pendingLoad(late.loader, late.loaded);
    const { ref } = await renderWith(late.from, next.from);
    await pick(next.from.name);
    await arrive();

    expect(screen.getByTestId(next.form)).toBeInTheDocument();
    expect(screen.queryByTestId(late.form)).not.toBeInTheDocument();
    expect(formMounts).toHaveBeenCalledTimes(1);
    expect(await payNow(ref)).toEqual({});
    expect(confirmPayment).toHaveBeenCalledTimes(1);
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
