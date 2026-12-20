import { render, screen } from "@testing-library/react";
import { type ReactElement, type ReactNode, Suspense } from "react";
import { describe, expect, it, vi } from "vitest";

const { getPolicyLinks } = vi.hoisted(() => ({ getPolicyLinks: vi.fn() }));

vi.mock("@/lib/data/policy-links", () => ({ getPolicyLinks }));
vi.mock("./CheckoutShell", () => ({ CheckoutShell: () => null }));

import { CheckoutShell } from "./CheckoutShell";
import CheckoutLayout, { CheckoutPolicyLinks } from "./layout";

interface ShellProps {
  children: ReactNode;
  policyLinks: ReactElement<{
    fallback: ReactNode;
    children: ReactElement<Record<string, unknown>>;
  }>;
}

describe("CheckoutLayout", () => {
  it("streams the store's policy links into the checkout footer for the route's market and language", async () => {
    const content = <section>Checkout</section>;
    const layout = (await CheckoutLayout({
      children: content,
      params: Promise.resolve({ country: "de", locale: "de" }),
    })) as ReactElement<ShellProps>;

    expect(layout.type).toBe(CheckoutShell);
    expect(layout.props.children).toBe(content);

    const { policyLinks } = layout.props;
    expect(policyLinks.type).toBe(Suspense);
    expect(policyLinks.props.fallback).toBeNull();
    expect(policyLinks.props.children.type).toBe(CheckoutPolicyLinks);
    expect(policyLinks.props.children.props).toEqual({
      basePath: "/de/de",
      country: "de",
      locale: "de",
    });
  });
});

describe("CheckoutPolicyLinks", () => {
  it("links the published policies in API order, each in a new tab", async () => {
    getPolicyLinks.mockResolvedValue([
      { id: "pol_2", name: "Shipping", slug: "shipping" },
      { id: "pol_1", name: "Legal notice", slug: "legal-notice" },
    ]);

    render(
      await CheckoutPolicyLinks({
        basePath: "/us/en",
        country: "us",
        locale: "en",
      }),
    );

    expect(getPolicyLinks).toHaveBeenCalledWith("us", "en");
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Shipping",
      "Legal notice",
    ]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/us/en/policies/shipping",
      "/us/en/policies/legal-notice",
    ]);
    for (const link of links) expect(link).toHaveAttribute("target", "_blank");
  });

  it("renders nothing when there are no policies to link", async () => {
    getPolicyLinks.mockResolvedValue([]);

    const { container } = render(
      await CheckoutPolicyLinks({
        basePath: "/us/en",
        country: "us",
        locale: "en",
      }),
    );

    expect(container).toBeEmptyDOMElement();
  });
});
