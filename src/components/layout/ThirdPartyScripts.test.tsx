import { render, screen } from "@testing-library/react";
import { cloneElement, type ReactElement, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keepLink, keptLink } from "@/lib/agent-checkout-link";

/** The page Vitest runs the tests in. */
declare const jsdom: {
  virtualConsole: {
    once(event: "jsdomError", listener: (error: Error) => void): void;
  };
};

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
  const listen = vi.spyOn(window, "addEventListener");

  // The guard listens as long as its document, which here is one test.
  afterEach(() => {
    for (const [type, listener, options] of listen.mock.calls) {
      if (type === "popstate") {
        window.removeEventListener(type, listener, options);
      }
    }
    listen.mockClear();
  });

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

  it.each(["company-invitation", "confirm-email"])(
    "loads nothing where an emailed %s link opens",
    (page) => {
      address.pathname = `/us/en/account/${page}`;
      render(scripts);

      expect(seen).not.toHaveBeenCalled();
    },
  );

  it("drops the kept link before the scripts load on the next page", () => {
    address.pathname = "/us/en/cart/resume";
    keepLink(link);
    const { rerender } = render(scripts);

    address.pathname = "/us/en/checkout/cart_abc123";
    rerender(cloneElement(scripts));

    expect(seen).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("hides an invitation Back returns to from running scripts", async () => {
    address.pathname = "/us/en";
    render(scripts);
    const heard = vi.fn();
    window.addEventListener("popstate", heard);

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(heard).toHaveBeenCalledOnce();

    // jsdom can't open the invitation again, and says so instead.
    const notOpened = vi.fn();
    jsdom.virtualConsole.once("jsdomError", notOpened);
    window.history.replaceState(
      null,
      "",
      "/us/en/account/company-invitation?token=secret",
    );
    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(heard).toHaveBeenCalledOnce();
    expect(window.location.href).not.toContain("secret");
    await vi.waitFor(() =>
      expect(String(notOpened.mock.calls[0]?.[0])).toMatch(/navigation/i),
    );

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
