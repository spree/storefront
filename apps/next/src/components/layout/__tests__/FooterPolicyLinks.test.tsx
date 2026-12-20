import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/data/store", () => ({ getStore: vi.fn() }));
vi.mock("@/lib/spree", () => ({
  isMarketplaceEnabled: () => false,
  isWholesaleEnabled: () => false,
}));
vi.mock("@/components/layout/NewsletterSignup", () => ({
  NewsletterSignup: () => null,
}));

import { FooterPolicyLinks } from "@/components/layout/Footer";

describe("FooterPolicyLinks", () => {
  it("links every published policy by its Store API name and slug, in API order", () => {
    render(
      <FooterPolicyLinks
        basePath="/de/de"
        policies={[
          { id: "pol_2", name: "Versand", slug: "versand" },
          { id: "pol_1", name: "Impressum", slug: "impressum" },
          { id: "pol_3", name: "Widerrufsrecht", slug: "widerrufsrecht" },
        ]}
      />,
    );

    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "Versand",
      "Impressum",
      "Widerrufsrecht",
    ]);
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/de/de/policies/versand",
      "/de/de/policies/impressum",
      "/de/de/policies/widerrufsrecht",
    ]);
  });

  it("keeps a slug inside its own path segment", () => {
    render(
      <FooterPolicyLinks
        basePath="/us/en"
        policies={[{ id: "pol_1", name: "Odd", slug: "../account?x=1" }]}
      />,
    );

    expect(screen.getByRole("link", { name: "Odd" })).toHaveAttribute(
      "href",
      "/us/en/policies/..%2Faccount%3Fx%3D1",
    );
  });

  it("renders no links when the store publishes no policies", () => {
    const { container } = render(
      <FooterPolicyLinks basePath="/us/en" policies={[]} />,
    );

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });
});
