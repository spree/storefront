import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  isAuthenticated: true,
  saved: false,
  toggle: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) =>
    values?.name ? `${key}:${values.name}` : key,
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/products/tote",
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: mocks.isAuthenticated }),
}));
vi.mock("@/contexts/WishlistContext", () => ({
  useWishlist: () => ({
    isSaved: () => mocks.saved,
    toggle: mocks.toggle,
  }),
}));

import { WishlistButton } from "../WishlistButton";
// Loaded on demand by the component; imported here so no test waits for it.
import "@/components/wishlist/WishlistSignInPrompt";

const props = {
  productId: "prod_1",
  variantId: "variant_1",
  productName: "Tote",
};

describe("WishlistButton", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAuthenticated = true;
    mocks.saved = false;
    window.history.replaceState(null, "", "/us/en/products/tote?color=red");
  });

  it("offers to save an unsaved product", async () => {
    const user = userEvent.setup();
    render(<WishlistButton {...props} />);

    const button = screen.getByRole("button", { name: "save:Tote" });
    expect(button).toHaveAttribute("aria-pressed", "false");
    await user.click(button);
    expect(mocks.toggle).toHaveBeenCalledWith("prod_1", "variant_1");
  });

  it("offers to remove a saved product", () => {
    mocks.saved = true;
    render(<WishlistButton {...props} />);

    expect(screen.getByRole("button", { name: "remove:Tote" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("does not follow a link it sits in", async () => {
    const user = userEvent.setup();
    const onLinkClick = vi.fn();
    render(
      <a href="/us/en/products/tote" onClick={onLinkClick}>
        <WishlistButton {...props} />
      </a>,
    );

    await user.click(screen.getByRole("button", { name: "save:Tote" }));
    expect(onLinkClick).not.toHaveBeenCalled();
  });

  it("asks a guest to sign in and brings them back to this page", async () => {
    mocks.isAuthenticated = false;
    const user = userEvent.setup();
    render(<WishlistButton {...props} />);

    await user.click(screen.getByRole("button", { name: "save:Tote" }));

    expect(mocks.toggle).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog", { name: "signInTitle" });
    const returnTo = encodeURIComponent("/us/en/products/tote?color=red");
    expect(
      dialog.querySelector(`a[href="/us/en/account?redirect=${returnTo}"]`),
    ).toHaveTextContent("signIn");
    expect(
      dialog.querySelector(
        `a[href="/us/en/account/register?redirect=${returnTo}"]`,
      ),
    ).toHaveTextContent("createAccount");
  });
});
