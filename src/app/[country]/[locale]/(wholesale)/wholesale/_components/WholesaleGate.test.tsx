import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCustomer: vi.fn(),
  getWholesaleChannel: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("@/lib/data/customer", () => ({ getCustomer: mocks.getCustomer }));
vi.mock("@/lib/data/wholesale", () => ({
  getWholesaleChannel: mocks.getWholesaleChannel,
}));
vi.mock("@/contexts/CartContext", () => ({
  CartProvider: ({
    children,
    surface,
  }: {
    children: ReactNode;
    surface: string;
  }) => <div data-testid={`cart-${surface}`}>{children}</div>,
}));
vi.mock("@/components/cart/CartDrawer", () => ({
  CartDrawer: () => <div data-testid="cart-drawer" />,
}));
// Its header and footer are async Server Components, which can't render here.
vi.mock("@/components/layout/SiteLayout", async () => {
  const { MainContent, SkipLink } = await import(
    "@/components/layout/SkipLink"
  );
  const SiteFooter = () => <footer />;
  return {
    SiteFooter,
    SiteLayout: ({ children }: { children: ReactNode }) => (
      <>
        <SkipLink />
        <header>site header</header>
        <MainContent>{children}</MainContent>
        <SiteFooter />
      </>
    ),
  };
});
vi.mock("./WholesaleHeader", () => ({
  WholesaleHeader: () => <header>wholesale header</header>,
}));
vi.mock("./WholesaleSignInWall", () => ({
  WholesaleSignInWall: () => <p>sign-in wall</p>,
}));
vi.mock("./WholesaleApplicationPending", () => ({
  WholesaleApplicationPending: () => <p>pending</p>,
}));

import { WholesaleGate } from "./WholesaleGate";

const customer = { email: "buyer@example.com", customer_groups: [] };
const approved = { ...customer, customer_groups: [{ name: "Wholesale" }] };

async function renderGate(allowGuestBrowse = false) {
  const content = vi.fn(() => <p>portal content</p>);
  render(
    await WholesaleGate({
      country: "us",
      locale: "en",
      allowGuestBrowse,
      children: content,
    }),
  );
  return content;
}

describe("WholesaleGate", () => {
  beforeEach(() => {
    mocks.getCustomer.mockResolvedValue(null);
    mocks.getWholesaleChannel.mockResolvedValue({
      storefront_access: "prices_hidden",
    });
  });

  // Every visitor gets one header, main landmark, skip link and footer.
  function expectFrame(header: string, content: string): void {
    expect(screen.getByRole("banner")).toHaveTextContent(header);
    expect(screen.getByRole("main")).toHaveTextContent(content);
    expect(screen.getByRole("link", { name: "skipToContent" })).toBeVisible();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  }

  it("shows a walled guest the sign-in form in the site layout", async () => {
    const content = await renderGate();

    expectFrame("site header", "sign-in wall");
    expect(content).not.toHaveBeenCalled();
    expect(screen.queryByTestId("cart-wholesale")).not.toBeInTheDocument();
  });

  it("walls a guest off the catalog of a login_required channel", async () => {
    mocks.getWholesaleChannel.mockResolvedValue({
      storefront_access: "login_required",
    });
    const content = await renderGate(true);

    expectFrame("site header", "sign-in wall");
    expect(content).not.toHaveBeenCalled();
  });

  it("shows an unapproved customer the pending state in the site layout", async () => {
    mocks.getCustomer.mockResolvedValue(customer);
    const content = await renderGate(true);

    expectFrame("site header", "pending");
    expect(content).not.toHaveBeenCalled();
    expect(screen.queryByTestId("cart-wholesale")).not.toBeInTheDocument();
  });

  it("lets a guest browse a prices_hidden catalog in the portal", async () => {
    await renderGate(true);

    expectFrame("wholesale header", "portal content");
    expect(screen.queryByTestId("cart-wholesale")).not.toBeInTheDocument();
  });

  it("binds an approved buyer's portal and drawer to the wholesale cart", async () => {
    mocks.getCustomer.mockResolvedValue(approved);
    await renderGate();

    expectFrame("wholesale header", "portal content");
    const provider = screen.getByTestId("cart-wholesale");
    expect(provider).toContainElement(screen.getByRole("banner"));
    expect(provider).toContainElement(screen.getByTestId("cart-drawer"));
  });
});
