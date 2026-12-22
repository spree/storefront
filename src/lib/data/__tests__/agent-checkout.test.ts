import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  carts: {
    get: vi.fn(),
    rotateToken: vi.fn(),
  },
};
const setCartCookies = vi.fn();

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  setCartCookies: (...args: unknown[]) => setCartCookies(...args),
}));

import { continueAgentCheckout, getAgentCart } from "../agent-checkout";

const cart = {
  id: "cart_UkLWZg9DAJ",
  token: "new-token",
  agent_name: "agent.example.com",
};

describe("agent checkout links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reads the cart with the link's token and leaves the token alone", async () => {
    mockClient.carts.get.mockResolvedValue(cart);

    await expect(getAgentCart(cart.id, "link-token")).resolves.toEqual({
      found: true,
      cart,
    });
    expect(mockClient.carts.get).toHaveBeenCalledWith(
      cart.id,
      {},
      { spreeToken: "link-token" },
    );
    expect(mockClient.carts.rotateToken).not.toHaveBeenCalled();
    expect(setCartCookies).not.toHaveBeenCalled();
  });

  it("calls a link whose token no longer opens the cart invalid", async () => {
    mockClient.carts.get.mockRejectedValue(
      new SpreeError({ error: { code: "test", message: "not found" } }, 404),
    );

    await expect(getAgentCart(cart.id, "used-token")).resolves.toEqual({
      found: false,
      reason: "invalid",
    });
  });

  it("does not call a good link broken when the lookup itself fails", async () => {
    mockClient.carts.get.mockRejectedValue(
      new SpreeError({ error: { code: "test", message: "rate limited" } }, 429),
    );

    await expect(getAgentCart(cart.id, "link-token")).resolves.toEqual({
      found: false,
      reason: "error",
    });
  });

  it("replaces the token and keeps the new one in this browser on continue", async () => {
    mockClient.carts.rotateToken.mockResolvedValue(cart);

    await expect(
      continueAgentCheckout(cart.id, "link-token", "takeover-1"),
    ).resolves.toEqual({ success: true, cartId: cart.id });
    expect(mockClient.carts.rotateToken).toHaveBeenCalledWith(cart.id, {
      spreeToken: "link-token",
      idempotencyKey: "takeover-1",
    });
    expect(setCartCookies).toHaveBeenCalledWith(cart.id, "new-token");
  });

  it("keeps no cookie when the link was already used", async () => {
    mockClient.carts.rotateToken.mockRejectedValue(
      new SpreeError({ error: { code: "test", message: "forbidden" } }, 403),
    );

    await expect(
      continueAgentCheckout(cart.id, "used-token", "takeover-1"),
    ).resolves.toEqual({ success: false, reason: "invalid" });
    expect(setCartCookies).not.toHaveBeenCalled();
  });

  it("calls a takeover that failed for another reason retryable", async () => {
    mockClient.carts.rotateToken.mockRejectedValue(new Error("network"));

    await expect(
      continueAgentCheckout(cart.id, "link-token", "takeover-1"),
    ).resolves.toEqual({ success: false, reason: "error" });
  });

  it("refuses a takeover without an Idempotency-Key a retry could reuse", async () => {
    for (const key of ["", "k".repeat(256)]) {
      const result = await continueAgentCheckout(cart.id, "link-token", key);
      expect(result.success).toBe(false);
    }
    expect(mockClient.carts.rotateToken).not.toHaveBeenCalled();
  });
});
