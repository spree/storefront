import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { OrderMinimumNotice } from "@/components/cart/OrderMinimumNotice";
import messages from "../../../../messages/en.json";

type NoticeCart = Parameters<typeof OrderMinimumNotice>[0]["cart"];

const belowMinimum: NoticeCart = {
  below_order_minimum: true,
  currency: "USD",
  order_minimum: "500.0",
  order_minimum_shortfall: "120.0",
};

const notice = (cart: NoticeCart) => (
  <NextIntlClientProvider locale="en" messages={messages}>
    <OrderMinimumNotice cart={cart} />
  </NextIntlClientProvider>
);

describe("OrderMinimumNotice", () => {
  it("says how much is missing, until the minimum is met", () => {
    const { rerender } = render(notice(belowMinimum));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Add $120.00 more to reach the $500.00 order minimum.",
    );

    rerender(
      notice({
        ...belowMinimum,
        below_order_minimum: false,
        order_minimum_shortfall: "0.0",
      }),
    );
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("shows nothing when Spree withholds the amounts with the prices", () => {
    render(
      notice({
        below_order_minimum: null,
        currency: "USD",
        order_minimum: null,
        order_minimum_shortfall: null,
      }),
    );
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
