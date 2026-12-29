import { render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepLink, keptLink } from "@/lib/agent-checkout-link";
import { ThirdPartyScripts } from "./ThirdPartyScripts";

const address = vi.hoisted(() => ({ pathname: "" }));

vi.mock("next/navigation", () => ({
  usePathname: () => address.pathname,
}));

const link = { id: "cart_abc123", token: "link-token" };
const seen = vi.fn();

function Tag() {
  useEffect(() => {
    seen(keptLink().token);
  }, []);
  return <span>tag</span>;
}

const scripts = (
  <ThirdPartyScripts>
    <Tag />
  </ThirdPartyScripts>
);

describe("ThirdPartyScripts", () => {
  beforeEach(() => {
    seen.mockClear();
    window.sessionStorage.clear();
  });

  it("loads the scripts on a store page", () => {
    address.pathname = "/us/en/cart";
    render(scripts);

    expect(screen.getByText("tag")).toBeInTheDocument();
  });

  it("loads nothing where an agent's checkout link opens", () => {
    address.pathname = "/us/en/cart/resume";
    keepLink(link);
    render(scripts);

    expect(seen).not.toHaveBeenCalled();
    expect(keptLink()).toEqual(link);
  });

  it("loads nothing where a company invitation opens", () => {
    address.pathname = "/us/en/account/company-invitation";
    render(scripts);

    expect(seen).not.toHaveBeenCalled();
  });

  it("drops the kept link before the scripts load on the next page", () => {
    address.pathname = "/us/en/cart/resume";
    keepLink(link);
    const { rerender } = render(scripts);

    address.pathname = "/us/en/checkout/cart_abc123";
    rerender(
      <ThirdPartyScripts>
        <Tag />
      </ThirdPartyScripts>,
    );

    expect(seen).toHaveBeenCalledExactlyOnceWith(null);
  });
});
