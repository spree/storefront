import { SpreeError } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockClient = {
  carts: {
    get: vi.fn(),
    rotateToken: vi.fn(),
    associate: vi.fn(),
  },
  channel: { get: vi.fn() },
};
const keepReplacedCart = vi.fn();
const setCartCookies = vi.fn();
const getAccessToken = vi.fn();
const getCartId = vi.fn();

vi.mock("@/lib/spree", () => ({
  getClient: () => mockClient,
  keepReplacedCart: (...args: unknown[]) => keepReplacedCart(...args),
  setCartCookies: (...args: unknown[]) => setCartCookies(...args),
  getAccessToken: () => getAccessToken(),
  getCartId: () => getCartId(),
  getBuyerIpOptions: async () => ({ buyerIp: "203.0.113.7" }),
  withAuthRefresh: (fn: (options: object) => Promise<unknown>) =>
    fn({ token: "jwt" }),
}));

import { continueAgentCheckout, getAgentCart } from "../agent-checkout";

const cart = {
  id: "cart_UkLWZg9DAJ",
  token: "new-token",
  agent_name: "agent.example.com",
  market_id: "mkt_eu",
  locale: "de",
  shipping_address: null,
};
const region = { marketId: "mkt_eu", country: null, locale: "de" };

describe("agent checkout links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getAccessToken.mockResolvedValue(undefined);
    getCartId.mockResolvedValue(undefined);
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
      { spreeToken: "link-token", buyerIp: "203.0.113.7" },
    );
    expect(mockClient.carts.rotateToken).not.toHaveBeenCalled();
    expect(setCartCookies).not.toHaveBeenCalled();
  });

  it("does not show a cart of another channel, such as wholesale", async () => {
    mockClient.carts.get.mockResolvedValue({ ...cart, channel_id: "ch_b2b" });
    mockClient.channel.get.mockResolvedValue({ id: "ch_online" });

    await expect(getAgentCart(cart.id, "link-token")).resolves.toEqual({
      found: false,
      reason: "invalid",
    });
  });

  it("offers a retry when the cart's channel cannot be checked", async () => {
    mockClient.carts.get.mockResolvedValue({ ...cart, channel_id: "ch_b2b" });
    mockClient.channel.get.mockRejectedValue(new Error("Outage"));

    await expect(getAgentCart(cart.id, "link-token")).resolves.toEqual({
      found: false,
      reason: "error",
    });
  });

  it("keeps the replaced cart before setting the new one's cookies", async () => {
    mockClient.carts.rotateToken.mockResolvedValue(cart);

    await continueAgentCheckout(cart.id, "link-token", "key-1");

    expect(keepReplacedCart).toHaveBeenCalledWith(cart.id);
    expect(keepReplacedCart.mock.invocationCallOrder[0]).toBeLessThan(
      setCartCookies.mock.invocationCallOrder[0],
    );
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
    ).resolves.toEqual({ success: true, cartId: cart.id, region });
    expect(mockClient.carts.rotateToken).toHaveBeenCalledWith(cart.id, {
      buyerIp: "203.0.113.7",
      spreeToken: "link-token",
      idempotencyKey: "takeover-1",
    });
    expect(setCartCookies).toHaveBeenCalledWith(cart.id, "new-token");
  });

  it("tells a used link whose cart this browser holds from a dead one", async () => {
    getCartId.mockResolvedValue(cart.id);
    mockClient.carts.get.mockRejectedValue(
      new SpreeError({ error: { code: "test", message: "forbidden" } }, 403),
    );

    await expect(getAgentCart(cart.id, "used-token")).resolves.toEqual({
      found: false,
      reason: "held",
    });
  });

  it("sends no request for an id that is not a cart's", async () => {
    await expect(getAgentCart("../products", "t")).resolves.toEqual({
      found: false,
      reason: "invalid",
    });
    await expect(
      continueAgentCheckout("../products", "t", "takeover-1"),
    ).resolves.toEqual({ success: false, reason: "invalid" });
    expect(mockClient.carts.get).not.toHaveBeenCalled();
    expect(mockClient.carts.rotateToken).not.toHaveBeenCalled();
  });

  it("gives the cart to a signed-in customer", async () => {
    getAccessToken.mockResolvedValue("jwt");
    mockClient.carts.rotateToken.mockResolvedValue(cart);

    await continueAgentCheckout(cart.id, "link-token", "takeover-1");

    expect(mockClient.carts.associate).toHaveBeenCalledWith(cart.id, {
      token: "jwt",
      spreeToken: "new-token",
    });
  });

  it("still hands the cart over when it cannot be given to the customer", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    getAccessToken.mockResolvedValue("jwt");
    mockClient.carts.rotateToken.mockResolvedValue(cart);
    mockClient.carts.associate.mockRejectedValue(new Error("network"));

    await expect(
      continueAgentCheckout(cart.id, "link-token", "takeover-1"),
    ).resolves.toEqual({ success: true, cartId: cart.id, region });
    log.mockRestore();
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

  it("gives up on a cart that became an order during the takeover", async () => {
    mockClient.carts.rotateToken.mockRejectedValue(
      new SpreeError(
        { error: { code: "cart_invalid_state", message: "completed" } },
        409,
      ),
    );

    await expect(
      continueAgentCheckout(cart.id, "link-token", "takeover-1"),
    ).resolves.toEqual({ success: false, reason: "invalid" });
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
