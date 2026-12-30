import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CartQuantitySelector } from "@/components/cart/CartQuantitySelector";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, number>) =>
    values
      ? `${key} ${JSON.stringify(values)}`
      : ({
          decreaseQuantity: "Decrease quantity",
          increaseQuantity: "Increase quantity",
          quantity: "Quantity",
        }[key] ?? key),
}));

describe("CartQuantitySelector", () => {
  it("steps the quantity up and down", () => {
    const onQuantityChange = vi.fn();
    render(
      <CartQuantitySelector quantity={2} onQuantityChange={onQuantityChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    fireEvent.click(screen.getByRole("button", { name: "Decrease quantity" }));

    expect(onQuantityChange).toHaveBeenNthCalledWith(1, 3);
    expect(onQuantityChange).toHaveBeenNthCalledWith(2, 1);
  });

  it("cannot go below one", () => {
    render(<CartQuantitySelector quantity={1} onQuantityChange={vi.fn()} />);
    expect(
      screen.getByRole("button", { name: "Decrease quantity" }),
    ).toBeDisabled();
  });

  it("commits a typed quantity on blur", () => {
    const onQuantityChange = vi.fn();
    render(
      <CartQuantitySelector quantity={1} onQuantityChange={onQuantityChange} />,
    );
    const input = screen.getByRole("textbox", { name: "Quantity" });

    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.blur(input);

    expect(onQuantityChange).toHaveBeenCalledWith(5);
  });

  it("cancels an edit on Escape without letting the key through", () => {
    const onQuantityChange = vi.fn();
    const onKeyDown = vi.fn();
    render(
      <div onKeyDown={onKeyDown}>
        <CartQuantitySelector
          quantity={1}
          onQuantityChange={onQuantityChange}
        />
      </div>,
    );
    const input = screen.getByRole("textbox", { name: "Quantity" });

    fireEvent.change(input, { target: { value: "7" } });
    // The cart drawer closes on any Escape whose default is not prevented.
    const passedThrough = fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.blur(input);

    expect(passedThrough).toBe(false);
    expect(input).toHaveValue("1");
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(onQuantityChange).not.toHaveBeenCalled();
  });

  it("disables every control while the cart updates", () => {
    render(
      <CartQuantitySelector quantity={2} onQuantityChange={vi.fn()} disabled />,
    );
    for (const button of screen.getAllByRole("button")) {
      expect(button).toBeDisabled();
    }
    expect(screen.getByRole("textbox", { name: "Quantity" })).toBeDisabled();
  });

  it("says nothing about quantities without a rule", () => {
    render(<CartQuantitySelector quantity={1} onQuantityChange={vi.fn()} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).not.toHaveAttribute("aria-describedby");
  });

  describe("with a minimum of 48 in steps of 24", () => {
    const rule = { minimum: 48, multiple: 24 };

    function setup(quantity: number, alreadyInCart = 0) {
      const onQuantityChange = vi.fn();
      const props = { rule, alreadyInCart, onQuantityChange };
      const { rerender } = render(
        <CartQuantitySelector quantity={quantity} {...props} />,
      );
      return {
        onQuantityChange,
        input: screen.getByRole("textbox", { name: "Quantity" }),
        showQuantity: (next: number) =>
          rerender(<CartQuantitySelector quantity={next} {...props} />),
      };
    }

    const press = (name: string) =>
      fireEvent.click(screen.getByRole("button", { name }));

    it("steps between the quantities that can be ordered", () => {
      const { onQuantityChange, input } = setup(72);
      press("Increase quantity");
      press("Decrease quantity");

      expect(onQuantityChange.mock.calls).toEqual([[96], [48]]);
      expect(input).toHaveAccessibleDescription(
        'minimumAndMultiple {"minimum":48,"multiple":24}',
      );
    });

    it("moves a typed quantity up and says so once it is in place", () => {
      const { onQuantityChange, input, showQuantity } = setup(48);
      fireEvent.change(input, { target: { value: "50" } });
      fireEvent.blur(input);

      expect(onQuantityChange).toHaveBeenCalledExactlyOnceWith(72);
      // Not while the store can still refuse it.
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      showQuantity(72);
      expect(screen.getByRole("status")).toHaveTextContent(
        'corrected {"typed":50,"used":72}',
      );
    });

    it("explains a quantity the rules no longer allow", () => {
      const { onQuantityChange } = setup(10);
      expect(
        screen.getByText('chooseOne {"quantity":10,"higher":48}'),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Decrease quantity" }),
      ).toBeDisabled();

      press("Increase quantity");
      expect(onQuantityChange).toHaveBeenCalledWith(48);
    });

    it("counts the variant's other lines", () => {
      const { onQuantityChange } = setup(24, 24);
      expect(screen.queryByText(/choose/)).not.toBeInTheDocument();

      press("Increase quantity");
      expect(onQuantityChange).toHaveBeenCalledWith(48);
    });
  });

  it("forgets a correction the store refused", async () => {
    const onQuantityChange = vi.fn().mockResolvedValue(false);
    const selector = (quantity: number) => (
      <CartQuantitySelector
        quantity={quantity}
        onQuantityChange={onQuantityChange}
        rule={{ minimum: 48, multiple: 24 }}
      />
    );
    const { rerender } = render(selector(48));
    const input = screen.getByRole("textbox", { name: "Quantity" });
    fireEvent.change(input, { target: { value: "50" } });
    await act(async () => fireEvent.blur(input));
    expect(onQuantityChange).toHaveBeenCalledWith(72);

    // The line gets that quantity later, from the drawer.
    rerender(selector(72));
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
