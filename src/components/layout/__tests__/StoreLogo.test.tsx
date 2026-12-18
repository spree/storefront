import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StoreLogo } from "@/components/layout/StoreLogo";

describe("StoreLogo", () => {
  it("shows the uploaded logo, named and titled after the store", () => {
    render(
      <StoreLogo name="Spree Store" logoUrl="https://cdn.test/logo.png" />,
    );

    const logo = screen.getByRole("img", { name: "Spree Store" });
    expect(logo).toHaveAttribute("src", "https://cdn.test/logo.png");
    expect(logo).toHaveAttribute("title", "Spree Store");
  });

  it("shows the store's name when no logo is uploaded", () => {
    render(<StoreLogo name="Spree Store" logoUrl={null} />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByText("Spree Store")).toHaveAttribute(
      "title",
      "Spree Store",
    );
  });
});
