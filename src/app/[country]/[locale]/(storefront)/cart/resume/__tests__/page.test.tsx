import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getAgentCart,
  getCart,
  continueAgentCheckout,
  lookUpCart,
  replace,
  router,
  address,
  current,
} = vi.hoisted(() => {
  const replace = vi.fn();
  return {
    address: { search: "" },
    current: {
      cart: null as unknown,
      loading: false,
      refreshCart: vi.fn(),
    },
    getAgentCart: vi.fn(),
    getCart: vi.fn(),
    lookUpCart: vi.fn(),
    continueAgentCheckout: vi.fn(),
    replace,
    // Next.js gives the same router object on every render.
    router: { replace },
  };
});

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/cart/resume",
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(address.search),
}));

vi.mock("@/lib/data/agent-checkout", () => ({
  getAgentCart,
  continueAgentCheckout,
}));

vi.mock("@/lib/data/cart", () => ({ getCart, lookUpCart }));

vi.mock("@/contexts/CartContext", () => ({ useCart: () => current }));

vi.mock("@/contexts/StoreContext", () => ({
  useStore: () => ({ countries: storeCountries }),
}));

vi.mock("@/components/checkout/Summary", () => ({ Summary: () => null }));

import ResumeAgentCartPage from "../page";

const storeCountries = [
  ["AT", "mkt_eu", "de", ["de"]],
  ["DE", "mkt_eu", "de", ["de", "en"]],
  ["US", "mkt_us", "en", ["en"]],
].map(([iso, marketId, default_locale, supported_locales]) => ({
  iso,
  marketId,
  default_locale,
  supported_locales,
}));

const cart = { id: "cart_abc123", agent_name: null, items: [{ id: "li_1" }] };

const stored = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (name: string) => stored.get(name) ?? null,
  setItem: (name: string, value: string) => stored.set(name, value),
  removeItem: (name: string) => stored.delete(name),
});

describe("ResumeAgentCartPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stored.clear();
    window.sessionStorage.clear();
    address.search = "id=cart_abc123&token=link-token";
    current.cart = null;
    current.loading = false;
    lookUpCart.mockImplementation(async () => ({
      success: true,
      cart: current.cart,
    }));
  });

  it.each([
    ["opened another cart", null],
    ["filled the empty cart", { id: "cart_other", items: [] }],
  ])(
    "warns, and waits for another press, when another tab %s",
    async (_name, shown) => {
      const held = { id: "cart_other", items: [{ id: "li_2" }] };
      current.cart = shown;
      lookUpCart.mockResolvedValue({ success: true, cart: held });
      current.refreshCart.mockImplementation(async () => {
        current.cart = held;
        return { success: true, cart: held };
      });
      getAgentCart.mockResolvedValue({ found: true, cart });
      continueAgentCheckout.mockResolvedValue({
        success: true,
        cartId: cart.id,
      });
      render(<ResumeAgentCartPage />);

      await userEvent.click(
        await screen.findByRole("button", { name: "continue" }),
      );
      await screen.findByText("replacesCart");
      expect(continueAgentCheckout).not.toHaveBeenCalled();

      await userEvent.click(screen.getByRole("button", { name: "continue" }));
      expect(continueAgentCheckout).toHaveBeenCalledOnce();
    },
  );

  it("shows an error when the warning cannot be shown", async () => {
    lookUpCart.mockResolvedValue({
      success: true,
      cart: { id: "cart_other", items: [{ id: "li_2" }] },
    });
    current.refreshCart.mockResolvedValue({ success: false, error: "Outage" });
    getAgentCart.mockResolvedValue({ found: true, cart });
    render(<ResumeAgentCartPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: "continue" }),
    );
    await screen.findByText("genericError");
    expect(continueAgentCheckout).not.toHaveBeenCalled();
  });

  it("does not take the cart over when the browser's own cart cannot be read", async () => {
    getAgentCart.mockResolvedValue({ found: true, cart });
    lookUpCart.mockResolvedValue({ success: false, error: "Outage" });
    render(<ResumeAgentCartPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: "continue" }),
    );
    await screen.findByText("genericError");
    expect(continueAgentCheckout).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "continue" })).toBeEnabled();
  });

  it("does not open the kept link for a link that lost its token", async () => {
    window.sessionStorage.setItem(
      "spree-agent-checkout-link",
      JSON.stringify({ id: "cart_kept", token: "kept-token" }),
    );
    address.search = "id=cart_abc123";
    render(<ResumeAgentCartPage />);

    await screen.findByText("invalidLink");
    expect(getAgentCart).not.toHaveBeenCalled();
  });

  it("warns before replacing a cart that holds items", async () => {
    current.cart = { id: "cart_other", items: [{ id: "li_2" }] };
    getAgentCart.mockResolvedValue({ found: true, cart });
    render(<ResumeAgentCartPage />);

    await screen.findByText("replacesCart");
  });

  it.each([
    ["no cart", null],
    ["an empty cart", { id: "cart_other", items: [] }],
    ["this cart", cart],
  ])("does not warn a browser that holds %s", async (_name, held) => {
    current.cart = held;
    getAgentCart.mockResolvedValue({ found: true, cart });
    render(<ResumeAgentCartPage />);

    await screen.findByRole("button", { name: "continue" });
    expect(screen.queryByText("replacesCart")).toBeNull();
  });

  it("holds Continue back until the browser's own cart is known", async () => {
    current.loading = true;
    getAgentCart.mockResolvedValue({ found: true, cart });
    render(<ResumeAgentCartPage />);

    expect(
      await screen.findByRole("button", { name: "continue" }),
    ).toBeDisabled();
  });

  it("keeps the link through a reload without its query", async () => {
    getAgentCart.mockResolvedValue({ found: true, cart });
    const { unmount } = render(<ResumeAgentCartPage />);
    await screen.findByRole("button", { name: "continue" });
    unmount();

    address.search = "";
    render(<ResumeAgentCartPage />);

    await screen.findByRole("button", { name: "continue" });
    expect(getAgentCart).toHaveBeenLastCalledWith("cart_abc123", "link-token");
  });

  it("goes to checkout when this browser already took the cart over", async () => {
    getAgentCart.mockResolvedValue({ found: false, reason: "held" });
    getCart.mockResolvedValue(null);
    render(<ResumeAgentCartPage />);

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/us/en/checkout/cart_abc123"),
    );
    expect(continueAgentCheckout).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
  });

  describe("a cart of a market", () => {
    const assigned = vi.fn();
    const original = window.location;
    beforeEach(() => {
      vi.stubGlobal("location", {
        pathname: "/us/en/cart/resume",
        replace: assigned,
      });
      return () => {
        vi.stubGlobal("location", original);
      };
    });

    it.each([
      ["its address's country", "mkt_eu", "DE", "en", "/de/en"],
      ["a country of the market", "mkt_eu", null, "fr", "/at/de"],
    ])(
      "opens checkout in %s, not the link's country",
      async (_name, marketId, country, locale, base) => {
        getAgentCart.mockResolvedValue({ found: true, cart });
        continueAgentCheckout.mockResolvedValue({
          success: true,
          cartId: cart.id,
          region: { marketId, country, locale },
        });
        render(<ResumeAgentCartPage />);

        await userEvent.click(
          await screen.findByRole("button", { name: "continue" }),
        );
        await waitFor(() =>
          expect(assigned).toHaveBeenCalledWith(`${base}/checkout/cart_abc123`),
        );
        expect(replace).not.toHaveBeenCalled();
      },
    );

    it.each(["mkt_us", "mkt_unknown", null])(
      "stays in the page's country for market %s",
      async (marketId) => {
        getAgentCart.mockResolvedValue({ found: false, reason: "held" });
        getCart.mockResolvedValue({ ...cart, market_id: marketId });
        render(<ResumeAgentCartPage />);

        await waitFor(() =>
          expect(replace).toHaveBeenCalledWith("/us/en/checkout/cart_abc123"),
        );
        expect(assigned).not.toHaveBeenCalled();
      },
    );

    it("opens a cart this browser already holds in its market too", async () => {
      getAgentCart.mockResolvedValue({ found: false, reason: "held" });
      getCart.mockResolvedValue({ ...cart, market_id: "mkt_eu" });
      render(<ResumeAgentCartPage />);

      await waitFor(() =>
        expect(assigned).toHaveBeenCalledWith("/at/de/checkout/cart_abc123"),
      );
    });
  });

  it("sends the same Idempotency-Key when Continue is pressed again", async () => {
    getAgentCart.mockResolvedValue({ found: true, cart });
    continueAgentCheckout
      .mockResolvedValueOnce({ success: false, reason: "error" })
      .mockResolvedValueOnce({ success: true, cartId: cart.id });
    render(<ResumeAgentCartPage />);

    const button = await screen.findByRole("button", { name: "continue" });
    expect(button).toHaveAttribute("data-agent-confirm", "continue");
    await userEvent.click(button);
    await screen.findByText("genericError");
    await userEvent.click(screen.getByRole("button", { name: "continue" }));

    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/us/en/checkout/cart_abc123"),
    );
    const [first, second] = continueAgentCheckout.mock.calls;
    expect(first[2]).toBeTruthy();
    expect(second[2]).toBe(first[2]);
    expect(stored.size).toBe(0);
  });

  it("asks again before finishing a takeover whose answer was lost", async () => {
    stored.set("spree-agent-checkout:cart_abc123", "kept-key");
    getAgentCart.mockResolvedValue({ found: false, reason: "invalid" });
    continueAgentCheckout.mockResolvedValue({ success: true, cartId: cart.id });
    render(<ResumeAgentCartPage />);

    await screen.findByText("unfinished");
    expect(continueAgentCheckout).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "continue" }));

    expect(continueAgentCheckout).toHaveBeenCalledWith(
      "cart_abc123",
      "link-token",
      "kept-key",
    );
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/us/en/checkout/cart_abc123"),
    );
  });

  it("keeps a failed finish retryable, and gives up once Spree refuses it", async () => {
    stored.set("spree-agent-checkout:cart_abc123", "kept-key");
    getAgentCart.mockResolvedValue({ found: false, reason: "invalid" });
    continueAgentCheckout
      .mockResolvedValueOnce({ success: false, reason: "error" })
      .mockResolvedValueOnce({ success: false, reason: "invalid" });
    render(<ResumeAgentCartPage />);

    await userEvent.click(
      await screen.findByRole("button", { name: "continue" }),
    );
    await screen.findByText("genericError");
    await userEvent.click(screen.getByRole("button", { name: "continue" }));

    await screen.findByText("invalidLink");
    expect(stored.size).toBe(0);
  });

  it("never takes a cart over on opening without a takeover this browser started", async () => {
    getAgentCart.mockResolvedValue({ found: false, reason: "invalid" });
    render(<ResumeAgentCartPage />);

    await screen.findByText("invalidLink");
    expect(continueAgentCheckout).not.toHaveBeenCalled();
  });

  it("offers a retry when the lookup request itself fails", async () => {
    getAgentCart.mockRejectedValueOnce(new Error("network"));
    getAgentCart.mockResolvedValueOnce({ found: true, cart });
    render(<ResumeAgentCartPage />);

    await userEvent.click(await screen.findByRole("button", { name: "retry" }));
    await screen.findByRole("button", { name: "continue" });
  });
});
