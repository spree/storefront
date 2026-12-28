import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@adyen/adyen-web/styles/adyen.css", () => ({}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const checkoutOptions = vi.fn();
// The module is imported at the top, before the rest of this file runs.
const register = vi.hoisted(() => vi.fn());
const mount = vi.fn();
const unmount = vi.fn();
const dropinOptions = vi.fn();
const dropinSubmit = vi.fn();
const showValidation = vi.fn();
const setStatus = vi.fn();
const update = vi.fn();
// What Adyen answers for the session, whatever the form was given.
const adyenSession: { amount?: { value: number; currency: string } } = {};
const dropinState = { activePaymentMethod: {} as unknown, isValid: true };

vi.mock("@adyen/adyen-web", () => {
  const AdyenCheckout = Object.assign(
    async (options: Record<string, unknown>) => {
      checkoutOptions(options);
      return { options: { ...options, amount: adyenSession.amount }, update };
    },
    { register },
  );
  class Dropin {
    constructor(_checkout: unknown, options: Record<string, unknown>) {
      dropinOptions(options);
    }
    mount = mount;
    unmount = unmount;
    submit = dropinSubmit;
    showValidation = showValidation;
    setStatus = setStatus;
    get activePaymentMethod() {
      return dropinState.activePaymentMethod;
    }
    get isValid() {
      return dropinState.isValid;
    }
  }
  const component = (name: string) => ({ name });
  return {
    AdyenCheckout,
    Dropin,
    Card: component("Card"),
    GooglePay: component("GooglePay"),
    ApplePay: component("ApplePay"),
    PayPal: component("PayPal"),
    Klarna: component("Klarna"),
    Bancontact: component("Bancontact"),
    Redirect: component("Redirect"),
    Giftcard: component("Giftcard"),
  };
});

import type { GatewayFormHandle } from "@/lib/payments";
import {
  ADYEN_DROPIN_COMPONENTS,
  AdyenPaymentForm,
} from "@/lib/payments/adyen/AdyenPaymentForm";

function renderForm(
  props: Partial<Parameters<typeof AdyenPaymentForm>[0]> = {},
) {
  return render(
    <AdyenPaymentForm
      sessionId="CS1234"
      sessionData="Ab02b4c0!SESSION"
      clientKey="test_SESSIONKEY"
      environment="live"
      onReady={vi.fn()}
      onBeforeSubmit={vi.fn().mockResolvedValue("Ab02b4c0!PAYABLE")}
      onApproved={vi.fn()}
      onFailed={vi.fn()}
      {...props}
    />,
  );
}

async function adyenOptions() {
  await waitFor(() => expect(checkoutOptions).toHaveBeenCalled());
  return checkoutOptions.mock.calls.at(-1)?.[0] as Record<string, any>;
}

const billing = { address: null, email: null };

describe("AdyenPaymentForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dropinState.activePaymentMethod = {};
    dropinState.isValid = true;
    adyenSession.amount = undefined;
  });

  it("shows the amount due when the total changed before the form was on the page", async () => {
    adyenSession.amount = { value: 1000, currency: "USD" };
    renderForm({ amount: { value: 1500, currency: "USD" } });

    await waitFor(() => expect(mount).toHaveBeenCalled());
    expect(update).toHaveBeenCalledExactlyOnceWith(
      { amount: { value: 1500, currency: "USD" } },
      { shouldReinitializeCheckout: false },
    );
  });

  it("leaves Drop-in alone when its session holds the amount due", async () => {
    adyenSession.amount = { value: 1000, currency: "USD" };
    renderForm({ amount: { value: 1000, currency: "USD" } });

    await waitFor(() => expect(mount).toHaveBeenCalled());
    expect(update).not.toHaveBeenCalled();
  });

  it("loads Drop-in with the session's client key and environment", async () => {
    renderForm();

    const options = await adyenOptions();
    expect(options.clientKey).toBe("test_SESSIONKEY");
    expect(options.environment).toBe("live");
    expect(options.session).toEqual({
      id: "CS1234",
      sessionData: "Ab02b4c0!SESSION",
    });
  });

  it("registers no gift card component", async () => {
    renderForm();

    await adyenOptions();
    expect(ADYEN_DROPIN_COMPONENTS).not.toContain("Giftcard");
    const registered = register.mock.calls[0].map(
      (component: { name: string }) => component.name,
    );
    expect(registered).toEqual([...ADYEN_DROPIN_COMPONENTS]);
    expect(
      dropinOptions.mock.calls[0][0].paymentMethodComponents.map(
        (component: { name: string }) => component.name,
      ),
    ).not.toContain("Giftcard");
  });

  it("makes the session payable before paying, resolving with the new session data", async () => {
    const onBeforeSubmit = vi.fn().mockResolvedValue("Ab02b4c0!PAYABLE");
    renderForm({ onBeforeSubmit });
    const options = await adyenOptions();
    const actions = { resolve: vi.fn(), reject: vi.fn() };

    options.beforeSubmit({ paymentMethod: { type: "scheme" } }, {}, actions);

    await waitFor(() =>
      expect(actions.resolve).toHaveBeenCalledWith({
        paymentMethod: { type: "scheme" },
        sessionData: "Ab02b4c0!PAYABLE",
      }),
    );
    expect(onBeforeSubmit).toHaveBeenCalledTimes(1);
    expect(actions.reject).not.toHaveBeenCalled();
  });

  it("rejects the payment when Spree refuses to make the session payable", async () => {
    renderForm({
      onBeforeSubmit: vi
        .fn()
        .mockRejectedValue(new Error("Payment session can no longer be paid")),
    });
    const options = await adyenOptions();
    const actions = { resolve: vi.fn(), reject: vi.fn() };

    options.beforeSubmit({}, {}, actions);

    await waitFor(() => expect(actions.reject).toHaveBeenCalled());
    expect(actions.resolve).not.toHaveBeenCalled();
    expect(
      await screen.findByText("Payment session can no longer be paid"),
    ).toBeTruthy();
  });

  it("sets Drop-in back to ready after a refused payment, for another try", async () => {
    const onApproved = vi.fn();
    renderForm({ onApproved });
    const options = await adyenOptions();
    await waitFor(() => expect(mount).toHaveBeenCalled());

    act(() => options.onPaymentFailed({ resultCode: "Refused" }));

    expect(await screen.findByText("paymentDidNotGoThrough")).toBeTruthy();
    expect(setStatus).toHaveBeenCalledWith("ready");
    expect(onApproved).not.toHaveBeenCalled();
    expect(unmount).not.toHaveBeenCalled();
  });

  it("sets Drop-in back to ready when a completed attempt took no payment", async () => {
    renderForm();
    const options = await adyenOptions();
    await waitFor(() => expect(mount).toHaveBeenCalled());

    act(() => options.onPaymentCompleted({ resultCode: "Cancelled" }));

    expect(await screen.findByText("paymentDidNotGoThrough")).toBeTruthy();
    expect(setStatus).toHaveBeenCalledWith("ready");
  });

  it("clears the last attempt's message when the shopper pays again", async () => {
    let handle: GatewayFormHandle | undefined;
    renderForm({
      onReady: (h) => {
        handle = h;
      },
    });
    const options = await adyenOptions();
    await waitFor(() => expect(handle).toBeDefined());

    act(() => options.onPaymentFailed({ resultCode: "Refused" }));
    expect(await screen.findByText("paymentDidNotGoThrough")).toBeTruthy();

    await act(async () => {
      await handle?.confirmPayment("https://shop.test/return", billing);
    });

    expect(screen.queryByText("paymentDidNotGoThrough")).toBeNull();
    expect(dropinSubmit).toHaveBeenCalled();
  });

  it("hands the session result on when Adyen authorises the payment", async () => {
    const onApproved = vi.fn();
    renderForm({ onApproved });
    const options = await adyenOptions();

    options.onPaymentCompleted({
      resultCode: "Authorised",
      sessionResult: "RESULT",
    });

    expect(onApproved).toHaveBeenCalledWith("RESULT");
    expect(unmount).not.toHaveBeenCalled();
  });

  describe("an attempt that ends without a payment", () => {
    async function loadedForm(onFailed = vi.fn()) {
      let handle: GatewayFormHandle | null = null;
      renderForm({
        onFailed,
        onReady: (h) => {
          handle = h;
        },
      });
      const options = await adyenOptions();
      await waitFor(() => expect(handle).not.toBeNull());
      return { options, handle: handle!, onFailed };
    }

    it("shows Drop-in's field errors without submitting, and reports it", async () => {
      const { handle, onFailed } = await loadedForm();
      dropinState.isValid = false;

      await expect(
        handle.confirmPayment("https://shop/return", billing),
      ).resolves.toEqual({});

      expect(showValidation).toHaveBeenCalled();
      expect(dropinSubmit).not.toHaveBeenCalled();
      expect(onFailed).toHaveBeenCalledExactlyOnceWith("invalid");
    });

    it("submits valid fields without reporting a failure", async () => {
      const { handle, onFailed } = await loadedForm();

      await handle.confirmPayment("https://shop/return", billing);

      expect(dropinSubmit).toHaveBeenCalled();
      expect(onFailed).not.toHaveBeenCalled();
    });

    it("reports a refused payment, a failed one and an error", async () => {
      const { options, onFailed } = await loadedForm();

      options.onPaymentCompleted({ resultCode: "Refused" });
      options.onPaymentFailed({ resultCode: "Error" });
      options.onError(new Error("Wallet sheet closed"));

      expect(onFailed).toHaveBeenCalledTimes(3);
      expect(onFailed.mock.calls).toEqual([["ended"], ["ended"], ["ended"]]);
    });

    it("reports Spree refusing to make the session payable", async () => {
      const onFailed = vi.fn();
      renderForm({
        onFailed,
        onBeforeSubmit: vi.fn().mockRejectedValue(new Error("Amount changed")),
      });
      const options = await adyenOptions();
      const actions = { resolve: vi.fn(), reject: vi.fn() };

      options.beforeSubmit({}, {}, actions);

      await waitFor(() =>
        expect(onFailed).toHaveBeenCalledExactlyOnceWith("ended"),
      );
      expect(actions.reject).toHaveBeenCalled();
    });
  });

  describe("a step the shopper completes in the form", () => {
    async function loadedForm() {
      const onShopperAction = vi.fn();
      const { container } = renderForm({ onShopperAction });
      const options = await adyenOptions();
      await waitFor(() => expect(mount).toHaveBeenCalled());
      // The node Drop-in mounts into, inside the form's wrapper.
      const dropinContainer = container.firstElementChild
        ?.firstElementChild as HTMLElement;
      return { options, onShopperAction, dropinContainer };
    }

    it("lets the shopper reach a 3D Secure challenge", async () => {
      const { options, onShopperAction, dropinContainer } = await loadedForm();

      act(() =>
        options.onActionHandled({
          componentType: "threeDS2Challenge",
          actionDescription: "3DS2 challenge iframe loaded",
        }),
      );

      expect(onShopperAction).toHaveBeenCalledExactlyOnceWith(true);
      expect(dropinContainer).toHaveClass("pointer-events-auto");
    });

    it("ignores the fingerprint step, which the shopper never sees", async () => {
      const { options, onShopperAction, dropinContainer } = await loadedForm();

      act(() =>
        options.onActionHandled({
          componentType: "threeDS2DeviceFingerprint",
          actionDescription: "3DS2 fingerprint iframe loaded",
        }),
      );

      expect(onShopperAction).not.toHaveBeenCalled();
      expect(dropinContainer).not.toHaveClass("pointer-events-auto");
    });

    it("ends the step when the attempt ends, paid or not", async () => {
      const { options, onShopperAction, dropinContainer } = await loadedForm();
      const challenge = {
        componentType: "threeDS2Challenge",
        actionDescription: "3DS2 challenge iframe loaded",
      };

      act(() => options.onActionHandled(challenge));
      act(() => options.onPaymentFailed({ resultCode: "Refused" }));
      act(() => options.onActionHandled(challenge));
      act(() => options.onPaymentCompleted({ resultCode: "Authorised" }));

      expect(onShopperAction.mock.calls).toEqual([
        [true],
        [false],
        [true],
        [false],
      ]);
      expect(dropinContainer).not.toHaveClass("pointer-events-auto");
    });
  });
});
