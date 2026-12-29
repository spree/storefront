import { render, screen } from "@testing-library/react";
import { cloneElement, type ReactElement, useEffect } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { keepLink, keptLink } from "@/lib/agent-checkout-link";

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

let scripts: ReactElement;

describe("ThirdPartyScripts", () => {
  beforeEach(async () => {
    // Each test is a new document, which has not shown an invitation.
    vi.resetModules();
    const { ThirdPartyScripts } = await import("./ThirdPartyScripts");
    scripts = (
      <ThirdPartyScripts>
        <Tag />
      </ThirdPartyScripts>
    );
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
    rerender(cloneElement(scripts));

    expect(seen).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("hides an invitation Back returns to from running scripts", () => {
    address.pathname = "/us/en";
    render(scripts);
    const heard = vi.fn();
    window.addEventListener("popstate", heard);

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(heard).toHaveBeenCalledOnce();

    // jsdom can't leave the page, and says so instead.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    window.history.replaceState(
      null,
      "",
      "/us/en/account/company-invitation?token=secret",
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(heard).toHaveBeenCalledOnce();
    expect(window.location.href).not.toContain("secret");

    window.removeEventListener("popstate", heard);
    window.history.replaceState(null, "", "/");
  });

  it("stays off after an invitation, whose address Back would show", () => {
    address.pathname = "/us/en/account/company-invitation";
    const { rerender } = render(scripts);

    address.pathname = "/us/en";
    rerender(cloneElement(scripts));

    expect(seen).not.toHaveBeenCalled();
  });
});
