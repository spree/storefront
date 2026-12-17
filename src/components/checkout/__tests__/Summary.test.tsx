import type { Cart } from "@spree/sdk";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

import { Summary } from "@/components/checkout/Summary";

const cart = {
  id: "cart_1",
  currency: "USD",
  item_total: "10.00",
  delivery_total: "0.00",
  tax_total: "0.00",
  discount_total: "0.00",
  total: "12.00",
  amount_due: "12.00",
  items: [],
  fulfillments: [],
  fees: [
    { id: "fee_1", label: "Cash on delivery", amount: "1.50" },
    { id: "fee_2", label: "Cash on delivery", amount: "0.50" },
    { id: "fee_3", label: "Handling", amount: "0.00" },
  ],
} as unknown as Cart;

describe("Summary", () => {
  it("shows each fee once, summed by label, and leaves out zero fees", () => {
    render(<Summary cart={cart} />);

    const row = screen.getByText("Cash on delivery").parentElement;
    expect(row).toHaveTextContent("$2.00");
    expect(screen.getAllByText("Cash on delivery")).toHaveLength(1);
    expect(screen.queryByText("Handling")).not.toBeInTheDocument();
  });
});
