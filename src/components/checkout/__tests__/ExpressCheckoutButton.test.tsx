import type { Cart } from "@spree/sdk";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { ExpressCheckoutButton } from "@/components/checkout/ExpressCheckoutButton";
import {
  type ExpressCheckoutButtonProps,
  type GatewayModule,
  gateways,
} from "@/lib/payments";

const stripeMethod = {
  id: "pm_stripe",
  type: "stripe",
  public_preferences: { publishable_key: "pk_us" },
};
const checkMethod = { id: "pm_check", type: "check", public_preferences: {} };

const cartWith = (...payment_methods: object[]) =>
  ({
    id: "cart_1",
    total: "20.00",
    payment_methods,
    requirements: [],
  }) as unknown as Cart;

const module = {
  Form: () => null,
  ExpressButton: ({ cart }: ExpressCheckoutButtonProps) => (
    <div data-testid="wallets">{cart.id}</div>
  ),
} satisfies GatewayModule;

const load = vi.spyOn(gateways[0], "load");

function renderButton(cart: Cart, onAvailabilityChange = vi.fn()) {
  const view = render(
    <ExpressCheckoutButton
      cart={cart}
      basePath="/us/en"
      onComplete={vi.fn()}
      onAvailabilityChange={onAvailabilityChange}
    />,
  );
  return { ...view, onAvailabilityChange };
}

describe("ExpressCheckoutButton", () => {
  beforeEach(() => {
    load.mockReset();
  });

  it("downloads no gateway for a cart without a method that has wallets", () => {
    const { container, onAvailabilityChange } = renderButton(
      cartWith(checkMethod),
    );

    expect(load).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
    expect(onAvailabilityChange).toHaveBeenCalledWith(false);
  });

  it("holds the buttons' place until their code is here", async () => {
    let arrive!: (loaded: GatewayModule) => void;
    load.mockReturnValue(
      new Promise((resolve) => {
        arrive = resolve;
      }),
    );
    const { onAvailabilityChange } = renderButton(cartWith(stripeMethod));

    // The placeholder's divider.
    expect(screen.getByText("or")).toBeInTheDocument();

    await act(async () => arrive(module));

    expect(screen.getByTestId("wallets")).toHaveTextContent("cart_1");
    expect(screen.queryByText("or")).not.toBeInTheDocument();
    expect(onAvailabilityChange).not.toHaveBeenCalled();
  });

  it("hides the buttons when their code fails to download", async () => {
    const report = vi.spyOn(console, "error").mockImplementation(() => {});
    load.mockRejectedValue(new Error("ChunkLoadError"));
    const { container, onAvailabilityChange } = renderButton(
      cartWith(stripeMethod),
    );
    await act(async () => {});

    expect(container).toBeEmptyDOMElement();
    expect(onAvailabilityChange).toHaveBeenCalledWith(false);
    report.mockRestore();
  });
});
