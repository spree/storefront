import type { Cart } from "@spree/sdk";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}));

const applyStoreCredit = vi.fn();
const getStoreCreditBalance = vi.fn();

vi.mock("@/lib/data/store-credits", () => ({
  applyStoreCredit: (...args: unknown[]) => applyStoreCredit(...args),
  getStoreCreditBalance: (...args: unknown[]) => getStoreCreditBalance(...args),
  removeStoreCredit: vi.fn(),
}));

import { StoreCreditSection } from "@/components/checkout/StoreCreditSection";

const cart = {
  id: "cart_1",
  currency: "USD",
  total: "100.0",
  amount_due: "100.0",
  store_credit_total: "0.0",
} as Cart;

const balance = { amount: 40, displayAmount: "$40.00" };

describe("StoreCreditSection", () => {
  it("reports itself pending while credit is applied, so checkout holds payment", async () => {
    let resolveApply: (value: unknown) => void = () => {};
    applyStoreCredit.mockReturnValue(
      new Promise((resolve) => {
        resolveApply = resolve;
      }),
    );
    getStoreCreditBalance.mockResolvedValue({ amount: 0, displayAmount: "" });
    const onPendingChange = vi.fn();
    const onCartUpdate = vi.fn();

    render(
      <StoreCreditSection
        cart={cart}
        initialBalance={balance}
        onCartUpdate={onCartUpdate}
        onPendingChange={onPendingChange}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "apply" }));
    expect(onPendingChange).toHaveBeenLastCalledWith(true);

    const updated = { ...cart, amount_due: "60.0", store_credit_total: "40.0" };
    resolveApply({ success: true, cart: updated });

    await waitFor(() =>
      expect(onPendingChange).toHaveBeenLastCalledWith(false),
    );
    expect(onCartUpdate).toHaveBeenCalledWith(updated);
  });

  it("releases payment when applying fails", async () => {
    applyStoreCredit.mockResolvedValue({ success: false, error: "No credit" });
    const onPendingChange = vi.fn();

    render(
      <StoreCreditSection
        cart={cart}
        initialBalance={balance}
        onCartUpdate={vi.fn()}
        onPendingChange={onPendingChange}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "apply" }));

    await waitFor(() =>
      expect(onPendingChange).toHaveBeenLastCalledWith(false),
    );
    expect(onPendingChange).toHaveBeenCalledWith(true);
    expect(await screen.findByText("No credit")).toBeInTheDocument();
  });
});
