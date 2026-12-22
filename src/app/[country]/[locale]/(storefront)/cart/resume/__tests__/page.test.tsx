import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAgentCart, continueAgentCheckout, replace, router } = vi.hoisted(
  () => {
    const replace = vi.fn();
    return {
      getAgentCart: vi.fn(),
      continueAgentCheckout: vi.fn(),
      replace,
      // Next.js gives the same router object on every render.
      router: { replace },
    };
  },
);

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/us/en/cart/resume",
  useRouter: () => router,
  useSearchParams: () =>
    new URLSearchParams({ id: "cart_abc123", token: "link-token" }),
}));

vi.mock("@/lib/data/agent-checkout", () => ({
  getAgentCart,
  continueAgentCheckout,
}));

vi.mock("@/components/checkout/Summary", () => ({ Summary: () => null }));

import ResumeAgentCartPage from "../page";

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
