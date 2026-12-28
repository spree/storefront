import type { PayPalButtonsComponentProps } from "@paypal/react-paypal-js";
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

const buttons = new Map<unknown, PayPalButtonsComponentProps>();
const providerOptions = vi.fn();
vi.mock("@paypal/react-paypal-js", () => ({
  PayPalScriptProvider: ({
    options,
    children,
  }: {
    options: Record<string, unknown>;
    children: ReactNode;
  }) => {
    providerOptions(options);
    return <div>{children}</div>;
  },
  PayPalButtons: (props: PayPalButtonsComponentProps) => {
    buttons.set(props.fundingSource, props);
    return (
      <button type="button" data-testid="paypal-button">
        {props.fundingSource}
      </button>
    );
  },
}));

import type { GatewayFormHandle } from "@/lib/payments";
import { PayPalPaymentForm } from "@/lib/payments/paypal/PayPalPaymentForm";

const billing = { address: null, email: null };

describe("PayPalPaymentForm", () => {
  it("loads the SDK for Pay Later and Venmo and renders one button per allowed source", async () => {
    render(
      <PayPalPaymentForm
        paypalOrderId="5O190127TN364715T"
        clientId="client-id"
        intent="AUTHORIZE"
        currency="USD"
        onReady={vi.fn()}
        onApproved={vi.fn()}
      />,
    );

    const buttons = await screen.findAllByTestId("paypal-button");
    expect(buttons.map((button) => button.textContent)).toEqual([
      "paypal",
      "paylater",
      "venmo",
      "card",
    ]);
    expect(providerOptions).toHaveBeenLastCalledWith({
      clientId: "client-id",
      currency: "USD",
      intent: "authorize",
      enableFunding: ["paylater", "venmo"],
    });
  });

  describe("paying in PayPal's popup", () => {
    beforeEach(() => buttons.clear());

    function renderForm(onApproved = vi.fn()) {
      const onReady = vi.fn();
      const onOpen = vi.fn();
      render(
        <PayPalPaymentForm
          paypalOrderId="5O190127TN364715T"
          clientId="client-id"
          intent="CAPTURE"
          currency="USD"
          onReady={onReady}
          onOpen={onOpen}
          onApproved={onApproved}
        />,
      );
      return { onOpen, handle: onReady.mock.calls[0][0] as GatewayFormHandle };
    }

    async function approve() {
      const restart = vi.fn().mockResolvedValue(undefined);
      await act(async () => {
        await buttons
          .get("paypal")
          ?.onApprove?.({} as never, { restart } as never);
      });
      return restart;
    }

    it("has its buttons and handle from the first render, so no click waits for code", () => {
      const { handle } = renderForm();

      expect(screen.getAllByTestId("paypal-button")).toHaveLength(4);
      expect(handle.confirmPayment).toBeTypeOf("function");
    });

    it("reports the popup opening before it answers with the order", async () => {
      const { onOpen } = renderForm();

      const order = buttons
        .get("paypal")
        ?.createOrder?.({} as never, {} as never);

      expect(onOpen).toHaveBeenCalledTimes(1);
      await expect(order).resolves.toBe("5O190127TN364715T");
    });

    it("keeps the approval once the order is placed", async () => {
      const { handle } = renderForm(vi.fn().mockResolvedValue("completed"));
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual({
        error: "paypalApproveFirst",
      });

      const restart = await approve();

      expect(restart).not.toHaveBeenCalled();
      expect(screen.getByText("paypalApproved")).toBeInTheDocument();
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual(
        {},
      );
    });

    it("reopens the choice in the popup when PayPal declined the source", async () => {
      const { handle } = renderForm(vi.fn().mockResolvedValue("restart"));

      const restart = await approve();

      expect(restart).toHaveBeenCalledTimes(1);
      expect(screen.getByText("paypalChooseAnother")).toBeInTheDocument();
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual({
        error: "paypalApproveFirst",
      });
    });

    it("drops the approval when it cannot be used", async () => {
      const { handle } = renderForm(vi.fn().mockResolvedValue("failed"));

      const restart = await approve();

      expect(restart).not.toHaveBeenCalled();
      expect(screen.queryByText("paypalApproved")).not.toBeInTheDocument();
      await expect(handle.confirmPayment("/return", billing)).resolves.toEqual({
        error: "paypalApproveFirst",
      });
    });
  });
});
