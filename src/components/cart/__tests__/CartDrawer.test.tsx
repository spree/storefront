import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/us/en",
  closeCart: vi.fn(),
  isOpen: true,
  updating: false,
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({
    isOpen: mocks.isOpen,
    updating: mocks.updating,
    closeCart: mocks.closeCart,
  }),
}));
// A chunk that never arrives: the drawer was opened on a slow connection.
vi.mock("@/components/cart/load-cart-drawer", () => ({
  loadCartDrawer: () => new Promise(() => {}),
}));

import { CartDrawer } from "@/components/cart/CartDrawer";

describe("CartDrawer", () => {
  beforeEach(() => {
    mocks.pathname = "/us/en";
    mocks.isOpen = true;
    mocks.updating = false;
    mocks.closeCart.mockClear();
  });

  it("closes on navigation even while its code is still loading", () => {
    const { rerender } = render(<CartDrawer />);
    expect(mocks.closeCart).not.toHaveBeenCalled();

    mocks.pathname = "/us/en/products";
    rerender(<CartDrawer />);

    expect(mocks.closeCart).toHaveBeenCalledOnce();
  });

  it("is called off by Escape while its code is still loading", async () => {
    render(<CartDrawer />);

    await userEvent.keyboard("{Escape}");

    expect(mocks.closeCart).toHaveBeenCalledOnce();
  });

  it("leaves Escape alone while a cart change loads it in the background", async () => {
    mocks.isOpen = false;
    mocks.updating = true;
    const onEscape = vi.fn();
    render(
      <div role="none" onKeyDown={onEscape}>
        <button type="button">Quantity</button>
        <CartDrawer />
      </div>,
    );
    screen.getByRole("button").focus();

    await userEvent.keyboard("{Escape}");

    expect(onEscape).toHaveBeenCalledOnce();
    expect(mocks.closeCart).not.toHaveBeenCalled();
  });
});
