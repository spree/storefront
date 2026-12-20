import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CartQuantitySelector } from "@/components/cart/CartQuantitySelector";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) =>
    ({
      decreaseQuantity: "Decrease quantity",
      increaseQuantity: "Increase quantity",
      quantity: "Quantity",
    })[key] ?? key,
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
});
