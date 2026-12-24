import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pathname: "/us/en",
  closeCart: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: () => mocks.pathname }));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({
    isOpen: true,
    updating: false,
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
});
