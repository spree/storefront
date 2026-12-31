import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

interface SessionProps {
  createOrder: () => Promise<{ orderId: string }>;
  onApprove: () => Promise<void>;
  onCancel: () => void;
  onError: (error: { message?: string; isRecoverable?: boolean }) => void;
}

const buttons = new Map<string, SessionProps>();
const providerProps = vi.fn();
const eligibilityOptions = vi.fn();
let eligible: string[] = [];
let isLoading = false;
let eligibilityError: Error | null = null;

vi.mock("@paypal/react-paypal-js/sdk-v6", () => {
  const button = (source: string) => (props: SessionProps) => {
    buttons.set(source, props);
    return (
      <button type="button" data-testid="paypal-button">
        {source}
      </button>
    );
  };
  return {
    PayPalProvider: ({
      children,
      ...props
    }: {
      children: ReactNode;
      [key: string]: unknown;
    }) => {
      providerProps(props);
      return <div>{children}</div>;
    },
    useEligibleMethods: (options: unknown) => {
      eligibilityOptions(options);
      return {
        eligiblePaymentMethods: {
          isEligible: (method: string) => eligible.includes(method),
        },
        isLoading,
        error: eligibilityError,
      };
    },
    PayPalOneTimePaymentButton: button("paypal"),
    PayLaterOneTimePaymentButton: button("paylater"),
    VenmoOneTimePaymentButton: button("venmo"),
    PayPalGuestPaymentButton: button("card"),
  };
});

import type { GatewayFormHandle } from "@/lib/payments";
import { PayPalPaymentForm } from "@/lib/payments/paypal/PayPalPaymentForm";

const billing = { address: null, email: null };

function renderForm({
  onApproved = vi.fn(),
  ...props
}: Record<string, unknown> = {}) {
  const onReady = vi.fn();
  const onOpen = vi.fn();
  render(
    <PayPalPaymentForm
      paypalOrderId="5O190127TN364715T"
      clientId="client-id"
      intent="CAPTURE"
      environment="sandbox"
      partnerAttributionId="Vendo_Cart_Spree_PPCP"
      currency="USD"
      onReady={onReady}
      onOpen={onOpen}
      onApproved={onApproved as () => Promise<never>}
      {...props}
    />,
  );
  return { onOpen, handle: onReady.mock.calls[0]?.[0] as GatewayFormHandle };
}

describe("PayPalPaymentForm", () => {
  beforeEach(() => {
    buttons.clear();
    providerProps.mockClear();
    eligibilityOptions.mockClear();
    eligible = ["paypal", "paylater", "venmo", "card"];
    isLoading = false;
    eligibilityError = null;
  });

  describe("loading the SDK", () => {
    it("carries the BN code, so PayPal credits the shopper's side too", () => {
      renderForm();

      expect(providerProps).toHaveBeenLastCalledWith(
        expect.objectContaining({
          clientId: "client-id",
          partnerAttributionId: "Vendo_Cart_Spree_PPCP",
          pageType: "checkout",
          components: [
            "paypal-payments",
            "venmo-payments",
            "paypal-guest-payments",
          ],
        }),
      );
    });

    // A backend older than the one that sends the code should still take
    // payments rather than hide PayPal from the shopper.
    it("still takes payments when the session carries no BN code", () => {
      renderForm({ partnerAttributionId: undefined });

      expect(providerProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ partnerAttributionId: undefined }),
      );
      expect(screen.getAllByTestId("paypal-button")).toHaveLength(4);
    });

    // The SDK loads from a different host per environment and refuses
    // credentials from the other, so this is never guessed or defaulted.
    it.each(["sandbox", "production"] as const)(
      "loads the %s SDK when the session says so",
      (environment) => {
        renderForm({ environment });

        expect(providerProps).toHaveBeenLastCalledWith(
          expect.objectContaining({ environment }),
        );
      },
    );

    it("renders one button per allowed source", () => {
      renderForm();

      expect(
        screen.getAllByTestId("paypal-button").map((b) => b.textContent),
      ).toEqual(["paypal", "paylater", "venmo", "card"]);
    });

    // A v6 button renders whether or not the shopper can use it, so the
    // gating has to be ours.
    it("leaves out a source the shopper is not eligible for", () => {
      eligible = ["paypal"];

      renderForm();

      expect(
        screen.getAllByTestId("paypal-button").map((b) => b.textContent),
      ).toEqual(["paypal"]);
    });

    it("shows no buttons until eligibility is known", () => {
      isLoading = true;

      renderForm();

      expect(screen.queryByTestId("paypal-button")).not.toBeInTheDocument();
      expect(screen.queryByText("paypalError")).not.toBeInTheDocument();
    });

    // The hook watches its own fetch for errors, not the SDK script's, and
    // leaves isLoading true when the script is what failed — so an error has
    // to win over the spinner or checkout sits there spinning for good.
    it("says so when the SDK fails to load, rather than spinning for ever", () => {
      eligibilityError = new Error("PayPal context error: script blocked");
      isLoading = true;

      renderForm();

      expect(screen.getByText("paypalError")).toBeInTheDocument();
      expect(screen.queryByTestId("paypal-button")).not.toBeInTheDocument();
    });

    // PayPal requires a product and country code on the Pay Later button. The
    // SDK reads them from eligibility in provider context, which this call is
    // what populates — so asking for eligibility is load-bearing beyond the
    // gating it looks like it does.
    it("asks for eligibility in the cart's currency, which Pay Later reads its terms from", () => {
      renderForm({ currency: "eur" });

      expect(eligibilityOptions).toHaveBeenCalledWith({
        payload: { currencyCode: "EUR" },
      });
    });
  });

  describe("paying in PayPal's popup", () => {
    const approve = async () => {
      await act(async () => {
        await buttons.get("paypal")?.onApprove();
      });
    };

    it("has its buttons and handle from the first render, so no click waits for code", () => {
      const { handle } = renderForm();

      expect(screen.getAllByTestId("paypal-button")).toHaveLength(4);
      expect(handle.confirmPayment).toBeTypeOf("function");
    });

    it("reports the popup opening before it answers with the order", async () => {
      const { onOpen } = renderForm();

      const order = buttons.get("paypal")?.createOrder();

      expect(onOpen).toHaveBeenCalledTimes(1);
      await expect(order).resolves.toEqual({ orderId: "5O190127TN364715T" });
    });

    it("keeps the approval once the order is placed", async () => {
      const { handle } = renderForm({
        onApproved: vi.fn().mockResolvedValue("completed"),
      });
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual({
        error: "paypalApproveFirst",
      });

      await approve();

      expect(screen.getByText("paypalApproved")).toBeInTheDocument();
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual(
        {},
      );
    });

    // v5 reopened the popup through actions.restart(), which v6 has no
    // equivalent for: the shopper is asked to choose another button instead.
    it("asks the shopper to choose again when PayPal declined the source", async () => {
      const { handle } = renderForm({
        onApproved: vi.fn().mockResolvedValue("restart"),
      });

      await approve();

      expect(screen.getByText("paypalChooseAnother")).toBeInTheDocument();
      // The buttons stay, so the same order can still be paid another way.
      expect(screen.getAllByTestId("paypal-button")).toHaveLength(4);
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual({
        error: "paypalApproveFirst",
      });
    });

    it("drops the approval when it cannot be used", async () => {
      const { handle } = renderForm({
        onApproved: vi.fn().mockResolvedValue("failed"),
      });

      await approve();

      expect(screen.queryByText("paypalApproved")).not.toBeInTheDocument();
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual({
        error: "paypalApproveFirst",
      });
    });

    it("surfaces a cancelled popup", () => {
      renderForm();

      act(() => buttons.get("paypal")?.onCancel());

      expect(screen.getByText("paypalCancelled")).toBeInTheDocument();
    });

    // PayPal answers with its own error object, not an Error, so its message
    // has to be read off the object rather than an `instanceof` branch.
    it("surfaces the message PayPal gave for an error it cannot recover from", () => {
      renderForm();

      act(() =>
        buttons.get("paypal")?.onError({
          message: "PayPal is unavailable",
          isRecoverable: false,
        }),
      );

      expect(screen.getByText("PayPal is unavailable")).toBeInTheDocument();
    });

    // A recoverable error leaves the session payable, so it reads as a
    // choice to make rather than a dead end.
    it("asks the shopper to choose again for a recoverable error", () => {
      renderForm();

      act(() =>
        buttons.get("paypal")?.onError({
          message: "Instrument declined",
          isRecoverable: true,
        }),
      );

      expect(screen.getByText("paypalChooseAnother")).toBeInTheDocument();
      expect(screen.getAllByTestId("paypal-button")).toHaveLength(4);
    });

    it("falls back to its own wording when PayPal gave no message", () => {
      renderForm();

      act(() => buttons.get("paypal")?.onError({ isRecoverable: false }));

      expect(screen.getByText("paypalError")).toBeInTheDocument();
    });
  });
});
