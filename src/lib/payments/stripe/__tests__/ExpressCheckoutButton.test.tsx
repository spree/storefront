import type { Cart, Fulfillment } from "@spree/sdk";
import { act, render, screen } from "@testing-library/react";
import { type ReactNode, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

// Stands in for Stripe.js: the "instance" is the key it was loaded with.
vi.mock("../stripe", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../stripe")>()),
  getStripe: (key: string) => key,
}));

// The Stripe instance each mounted Elements was given.
const mountedKeys: string[] = [];
let elementProps: Record<string, any> = {};
const elements = { update: vi.fn(), submit: vi.fn() };
const stripe = { createPaymentMethod: vi.fn(), confirmPayment: vi.fn() };
vi.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ stripe, children }: { stripe: string; children: ReactNode }) => {
    useState(() => mountedKeys.push(stripe));
    return <>{children}</>;
  },
  ExpressCheckoutElement: (props: Record<string, any>) => {
    elementProps = props;
    return null;
  },
  useElements: () => elements,
  useStripe: () => stripe,
}));

const flow = vi.hoisted(() => ({
  expressCheckoutResolveShipping: vi.fn(),
  expressCheckoutSelectRates: vi.fn(),
  expressCheckoutPreparePayment: vi.fn(),
  expressCheckoutCreateSession: vi.fn(),
  expressCheckoutFinalize: vi.fn(),
}));
vi.mock("@/lib/data/express-checkout-flow", () => flow);

import { ExpressCheckoutButton } from "../ExpressCheckoutButton";

const rate = (
  id: string,
  methodId: string,
  cost: string,
  selected = false,
) => ({
  id,
  delivery_method_id: methodId,
  name: methodId,
  cost,
  selected,
});

const fulfillment = (id: string, rates: ReturnType<typeof rate>[]) =>
  ({ id, delivery_rates: rates }) as unknown as Fulfillment;

const stripeMethod = (publishableKey?: string) => ({
  id: `pm_${publishableKey ?? "nokey"}`,
  type: "stripe",
  session_required: true,
  public_preferences: publishableKey ? { publishable_key: publishableKey } : {},
});

const cartWith = (
  fulfillments: Fulfillment[],
  delivery: string,
  tax = "0.00",
  paymentMethods = [stripeMethod("pk_us")],
): Cart =>
  ({
    id: "cart_1",
    currency: "USD",
    item_total: "20.00",
    discount_total: "0.00",
    additional_tax_total: tax,
    delivery_total: delivery,
    total: (20 + Number(delivery) + Number(tax)).toFixed(2),
    fulfillments,
    payment_methods: paymentMethods,
  }) as unknown as Cart;

// Quoted for the stand-in address: the store's default, Standard, is selected.
const quoted = cartWith(
  [
    fulfillment("ful_1", [
      rate("dr_1", "Pickup", "0.00"),
      rate("dr_2", "Standard", "5.00", true),
      rate("dr_3", "Express", "15.00"),
    ]),
  ],
  "5.00",
);

// Saving the full address rebuilt the fulfillment, back on the default.
const rebuilt = cartWith(
  [
    fulfillment("ful_2", [
      rate("dr_4", "Pickup", "0.00"),
      rate("dr_5", "Standard", "5.00", true),
      rate("dr_6", "Express", "15.00"),
    ]),
  ],
  "5.00",
);

const address = {
  line1: "123 Main St",
  line2: null,
  city: "Portland",
  postal_code: "97201",
  country: "US",
  state: "OR",
};

const confirmEvent = (shippingRate: { id: string; amount: number }) => ({
  billingDetails: {
    email: "buyer@example.com",
    phone: "5035550100",
    name: "Jane Doe",
    address,
  },
  shippingAddress: { name: "Jane Doe", address },
  shippingRate,
  paymentFailed: vi.fn(),
});

async function openSheetAndChooseExpress() {
  flow.expressCheckoutResolveShipping.mockResolvedValue({
    success: true,
    cart: quoted,
  });
  const addressEvent = {
    address: { city: "Portland", postal_code: "97201", country: "US" },
    resolve: vi.fn(),
    reject: vi.fn(),
  };
  await act(() => elementProps.onShippingAddressChange(addressEvent));

  flow.expressCheckoutSelectRates.mockResolvedValueOnce({
    success: true,
    cart: cartWith(quoted.fulfillments, "15.00"),
  });
  const rateEvent = {
    shippingRate: { id: "Express", amount: 1500 },
    resolve: vi.fn(),
    reject: vi.fn(),
  };
  await act(() => elementProps.onShippingRateChange(rateEvent));

  return addressEvent;
}

const onAddressWrite = vi.fn();
const onCartChange = vi.fn();

describe("ExpressCheckoutButton", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mountedKeys.length = 0;
    elements.submit.mockResolvedValue({});
    stripe.createPaymentMethod.mockResolvedValue({
      paymentMethod: { id: "pm_card" },
    });
    stripe.confirmPayment.mockResolvedValue({});
    flow.expressCheckoutCreateSession.mockResolvedValue({
      success: true,
      session: { id: "ps_1", external_data: { client_secret: "secret" } },
    });
    flow.expressCheckoutFinalize.mockResolvedValue({
      success: true,
      order: null,
    });
    flow.expressCheckoutPreparePayment.mockResolvedValue({
      success: true,
      cart: rebuilt,
    });
    render(
      <ExpressCheckoutButton
        cart={cartWith([], "0.00")}
        basePath="/us/en"
        onComplete={vi.fn()}
        onAddressWrite={onAddressWrite}
        onCartChange={onCartChange}
      />,
    );
  });

  it("says it wrote an address to the cart, even when the cart refused it", async () => {
    expect(onAddressWrite).not.toHaveBeenCalled();
    flow.expressCheckoutResolveShipping.mockResolvedValue({ success: false });
    await act(() =>
      elementProps.onShippingAddressChange({ address, reject: vi.fn() }),
    );

    expect(onAddressWrite).toHaveBeenCalledOnce();
  });

  it("offers the cart's selected delivery first, so the sheet opens on the total the cart holds", async () => {
    const addressEvent = await openSheetAndChooseExpress();

    const { shippingRates, lineItems } = addressEvent.resolve.mock.calls[0][0];
    expect(shippingRates.map((r: { id: string }) => r.id)).toEqual([
      "Standard",
      "Pickup",
      "Express",
    ]);
    expect(lineItems.at(-1)).toEqual({ name: "shipping", amount: 500 });
  });

  it("selects the sheet's first delivery on the cart when the cart holds another", async () => {
    // The selected rate is still being priced, so the sheet cannot show it.
    const freight = cartWith(
      [
        fulfillment("ful_1", [
          { ...rate("dr_1", "Freight", "0.00", true), cost: null as never },
          rate("dr_2", "Standard", "5.00"),
        ]),
      ],
      "0.00",
    );
    flow.expressCheckoutResolveShipping.mockResolvedValue({
      success: true,
      cart: freight,
    });
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: cartWith(freight.fulfillments, "5.00"),
    });
    const addressEvent = {
      address: { city: "Portland", postal_code: "97201", country: "US" },
      resolve: vi.fn(),
      reject: vi.fn(),
    };
    await act(() => elementProps.onShippingAddressChange(addressEvent));

    expect(flow.expressCheckoutSelectRates).toHaveBeenCalledWith("cart_1", [
      { fulfillmentId: "ful_1", rateId: "dr_2" },
    ]);
    expect(elements.update).toHaveBeenLastCalledWith({ amount: 2500 });
  });

  it("shows a split cart's whole delivery, not only the chosen method's share", async () => {
    const split = cartWith(
      [
        fulfillment("ful_1", [
          rate("dr_1", "Standard", "5.00", true),
          rate("dr_2", "Express", "15.00"),
        ]),
        fulfillment("ful_2", [rate("dr_3", "Standard", "5.00", true)]),
      ],
      "10.00",
    );
    flow.expressCheckoutResolveShipping.mockResolvedValue({
      success: true,
      cart: split,
    });
    await act(() =>
      elementProps.onShippingAddressChange({
        address: { city: "Portland", postal_code: "97201", country: "US" },
        resolve: vi.fn(),
        reject: vi.fn(),
      }),
    );
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: cartWith(split.fulfillments, "20.00"),
    });
    const rateEvent = {
      shippingRate: { id: "Express", amount: 1500 },
      resolve: vi.fn(),
      reject: vi.fn(),
    };
    await act(() => elementProps.onShippingRateChange(rateEvent));

    expect(rateEvent.resolve.mock.calls[0][0].lineItems.at(-1)).toEqual({
      name: "shipping",
      amount: 2000,
    });

    flow.expressCheckoutPreparePayment.mockResolvedValue({
      success: true,
      cart: split,
    });
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: cartWith(split.fulfillments, "20.00"),
    });
    const event = confirmEvent({ id: "Express", amount: 1500 });
    await act(() => elementProps.onConfirm(event));

    expect(event.paymentFailed).not.toHaveBeenCalled();
    expect(stripe.confirmPayment).toHaveBeenCalled();
  });

  it("selects the sheet's delivery again after the full address is saved, then pays", async () => {
    await openSheetAndChooseExpress();
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: cartWith(rebuilt.fulfillments, "15.00"),
    });

    const event = confirmEvent({ id: "Express", amount: 1500 });
    await act(() => elementProps.onConfirm(event));

    expect(flow.expressCheckoutSelectRates).toHaveBeenLastCalledWith("cart_1", [
      { fulfillmentId: "ful_2", rateId: "dr_6" },
    ]);
    expect(event.paymentFailed).not.toHaveBeenCalled();
    expect(stripe.confirmPayment).toHaveBeenCalled();
  });

  it("charges nothing when the full address no longer offers the sheet's delivery", async () => {
    await openSheetAndChooseExpress();
    flow.expressCheckoutPreparePayment.mockResolvedValue({
      success: true,
      cart: cartWith(
        [fulfillment("ful_2", [rate("dr_5", "Standard", "5.00", true)])],
        "5.00",
      ),
    });

    const event = confirmEvent({ id: "Express", amount: 1500 });
    await act(() => elementProps.onConfirm(event));

    expect(event.paymentFailed).toHaveBeenCalledWith({
      reason: "fail",
      message: "totalChanged",
    });
    expect(flow.expressCheckoutCreateSession).not.toHaveBeenCalled();
    expect(screen.getByText("totalChanged")).toBeTruthy();
  });

  it("charges nothing when the full address changes the total the sheet showed", async () => {
    await openSheetAndChooseExpress();
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: cartWith(rebuilt.fulfillments, "15.00", "1.60"),
    });

    const event = confirmEvent({ id: "Express", amount: 1500 });
    await act(() => elementProps.onConfirm(event));

    expect(event.paymentFailed).toHaveBeenCalledWith({
      reason: "fail",
      message: "totalChanged",
    });
    expect(flow.expressCheckoutCreateSession).not.toHaveBeenCalled();
    expect(screen.getByText("totalChanged")).toBeTruthy();
  });

  it("charges nothing when the address brings a requirement the sheet cannot meet", async () => {
    await openSheetAndChooseExpress();
    const requirement = (field: string, message: string) => ({
      step: "address",
      field,
      code: `${field}_required`,
      message,
    });
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: {
        ...cartWith(rebuilt.fulfillments, "15.00"),
        requirements: [
          // The payment is what the sheet is about to make.
          requirement("payment", "Add a payment method"),
          requirement("checkout.vat_number", "VAT number is required"),
        ],
      },
    });

    const event = confirmEvent({ id: "Express", amount: 1500 });
    await act(() => elementProps.onConfirm(event));

    expect(event.paymentFailed).toHaveBeenCalledWith({
      reason: "fail",
      message: "VAT number is required",
    });
    expect(screen.getByText("VAT number is required")).toBeVisible();
    expect(flow.expressCheckoutCreateSession).not.toHaveBeenCalled();
    expect(stripe.confirmPayment).not.toHaveBeenCalled();
  });

  it("charges nothing when the address moves the cart to another Stripe account", async () => {
    await openSheetAndChooseExpress();
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: cartWith(rebuilt.fulfillments, "15.00", "0.00", [
        stripeMethod("pk_eu"),
      ]),
    });

    const event = confirmEvent({ id: "Express", amount: 1500 });
    await act(() => elementProps.onConfirm(event));

    expect(event.paymentFailed).toHaveBeenCalledWith({ reason: "fail" });
    expect(flow.expressCheckoutCreateSession).not.toHaveBeenCalled();
    expect(stripe.confirmPayment).not.toHaveBeenCalled();
  });

  it("charges nothing and hands over the new cart when a company's tax moved the total", async () => {
    await openSheetAndChooseExpress();
    flow.expressCheckoutSelectRates.mockResolvedValueOnce({
      success: true,
      cart: cartWith(rebuilt.fulfillments, "15.00"),
    });
    const changedCart = cartWith(rebuilt.fulfillments, "15.00", "1.60");
    flow.expressCheckoutCreateSession.mockResolvedValue({
      success: false,
      error: "The total changed",
      code: "cart_changed",
      changedCart,
    });

    const event = confirmEvent({ id: "Express", amount: 1500 });
    await act(() => elementProps.onConfirm(event));

    expect(event.paymentFailed).toHaveBeenCalledWith({
      reason: "fail",
      message: "totalChanged",
    });
    expect(onCartChange).toHaveBeenCalledWith(changedCart);
    expect(stripe.confirmPayment).not.toHaveBeenCalled();
  });
});

describe("ExpressCheckoutButton's Stripe account", () => {
  const props = { basePath: "/us/en", onComplete: vi.fn() };
  const cartOn = (publishableKey: string | undefined, delivery: string) =>
    cartWith([], delivery, "0.00", [stripeMethod(publishableKey)]);

  beforeEach(() => {
    mountedKeys.length = 0;
    elementProps = {};
  });

  it("pays through the account of the cart's Stripe method", () => {
    render(<ExpressCheckoutButton cart={cartOn("pk_eu", "0.00")} {...props} />);

    expect(mountedKeys).toEqual(["pk_eu"]);
    expect(elementProps.onConfirm).toBeTypeOf("function");
  });

  it("remounts Stripe Elements for another account, not for a new amount", () => {
    const { rerender } = render(
      <ExpressCheckoutButton cart={cartOn("pk_eu", "0.00")} {...props} />,
    );

    rerender(
      <ExpressCheckoutButton cart={cartOn("pk_eu", "5.00")} {...props} />,
    );
    expect(mountedKeys).toEqual(["pk_eu"]);

    rerender(
      <ExpressCheckoutButton cart={cartOn("pk_us", "5.00")} {...props} />,
    );
    expect(mountedKeys).toEqual(["pk_eu", "pk_us"]);
  });

  it("is unavailable when the Stripe method has no publishable key", () => {
    const onAvailabilityChange = vi.fn();
    const { container } = render(
      <ExpressCheckoutButton
        cart={cartOn(undefined, "0.00")}
        onAvailabilityChange={onAvailabilityChange}
        {...props}
      />,
    );

    expect(mountedKeys).toEqual([]);
    expect(container.innerHTML).toBe("");
    expect(onAvailabilityChange).toHaveBeenCalledWith(false);
  });
});
