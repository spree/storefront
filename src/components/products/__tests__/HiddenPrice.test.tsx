import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

const store = vi.hoisted(() => ({
  companyRegistration: true,
  supportEmail: null as string | null,
}));

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/products/hat",
}));
vi.mock("@/contexts/StoreContext", () => ({ useStore: () => store }));

import { HiddenPriceNotice } from "../HiddenPriceNotice";
import { HiddenPricePrompt } from "../HiddenPricePrompt";

beforeEach(() => {
  store.companyRegistration = true;
  store.supportEmail = null;
});

it("says nothing about a price that is missing without a reason", () => {
  const { container } = render(<HiddenPricePrompt access={null} />);
  expect(container).toBeEmptyDOMElement();
});

it("signs a guest in and brings them back", () => {
  render(<HiddenPricePrompt access="login_required" />);
  expect(screen.getByRole("link", { name: "sign_in.label" })).toHaveAttribute(
    "href",
    "/us/en/account?redirect=%2Fus%2Fen%2Fproducts%2Fhat",
  );
});

it("offers registration only when the store takes it", () => {
  const { unmount } = render(<HiddenPriceNotice access="company_required" />);
  expect(screen.getByRole("link", { name: "register.action" })).toHaveAttribute(
    "href",
    "/us/en/account/company",
  );
  unmount();

  store.companyRegistration = false;
  store.supportEmail = "help@example.com";
  render(<HiddenPriceNotice access="company_required" />);
  expect(screen.getByText("company_only.description")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "contactStore" })).toHaveAttribute(
    "href",
    "mailto:help@example.com",
  );
});

it("gives an unknown reason a neutral text without a link", () => {
  render(<HiddenPricePrompt access="credit_check" />);
  expect(screen.getByText("other.label")).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
});
