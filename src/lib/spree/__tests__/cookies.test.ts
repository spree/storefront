import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCookieValues = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieValues.get(name);
      return value === undefined ? undefined : { name, value };
    },
    set: (name: string, value: string) => mockCookieValues.set(name, value),
  }),
}));

vi.mock("../config", () => ({
  getConfig: () => ({ defaultLocale: "en", defaultCountry: "US" }),
}));

vi.mock("../buyer-ip", () => ({
  getBuyerIpOptions: async () => ({}),
}));

import {
  getCartOptions,
  getLiveAccessToken,
  holdsAnotherCart,
  keepReplacedCart,
  requireCartId,
  setCartCookies,
} from "../cookies";

function jwtExpiringIn(seconds: number): string {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  const payload = btoa(JSON.stringify({ exp }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `header.${payload}.signature`;
}

describe("getLiveAccessToken", () => {
  beforeEach(() => {
    mockCookieValues.clear();
  });

  it("returns the customer's live JWT", async () => {
    const token = jwtExpiringIn(3600);
    mockCookieValues.set("_spree_jwt", token);

    await expect(getLiveAccessToken()).resolves.toBe(token);
  });

  it("reads an expired JWT as a guest instead of sending it", async () => {
    mockCookieValues.set("_spree_jwt", jwtExpiringIn(-60));

    await expect(getLiveAccessToken()).resolves.toBeUndefined();
  });

  it("returns undefined for a guest", async () => {
    await expect(getLiveAccessToken()).resolves.toBeUndefined();
  });
});

describe("getCartOptions", () => {
  beforeEach(() => {
    mockCookieValues.clear();
  });

  it("asks for the shopper's language, so Spree's messages come translated", async () => {
    mockCookieValues.set("_spree_cart_token", "cart_token");
    mockCookieValues.set("spree_locale", "pl");
    mockCookieValues.set("spree_country", "pl");

    const options = await getCartOptions();

    expect(options).toMatchObject({ spreeToken: "cart_token", locale: "pl" });
    // The country would move the cart to another market and currency.
    expect(options).not.toHaveProperty("country");
  });
});

describe("requireCartId", () => {
  beforeEach(() => {
    mockCookieValues.clear();
    mockCookieValues.set("_spree_cart_token_id", "cart_current");
  });

  it("returns the cart this browser holds", async () => {
    await expect(requireCartId("dtc")).resolves.toBe("cart_current");
    await expect(requireCartId("dtc", "cart_current")).resolves.toBe(
      "cart_current",
    );
  });

  it("refuses a write from a page that shows another cart", async () => {
    await expect(requireCartId("dtc", "cart_earlier")).rejects.toThrow(
      /no longer has open/,
    );
  });

  it("tells whether the browser holds a cart other than the page's", async () => {
    await expect(holdsAnotherCart("dtc", "cart_current")).resolves.toBe(false);
    await expect(holdsAnotherCart("dtc", "cart_earlier")).resolves.toBe(true);
    mockCookieValues.clear();
    await expect(holdsAnotherCart("dtc", "cart_earlier")).resolves.toBe(false);
  });
});

describe("keepReplacedCart", () => {
  beforeEach(() => {
    mockCookieValues.clear();
  });

  it("lets a payment return confirm the cart another one replaced", async () => {
    await setCartCookies("cart_paid", "paid-token");
    await keepReplacedCart("cart_agent");
    await setCartCookies("cart_agent", "agent-token");

    const tokenFor = async (cartId?: string) =>
      (await getCartOptions("dtc", cartId)).spreeToken;
    expect(await tokenFor("cart_paid")).toBe("paid-token");
    expect(await tokenFor("cart_agent")).toBe("agent-token");
    expect(await tokenFor("cart_other")).toBe("agent-token");
    expect(await tokenFor()).toBe("agent-token");

    await keepReplacedCart("cart_agent_2");
    await setCartCookies("cart_agent_2", "agent-token-2");
    expect(await tokenFor("cart_paid")).toBe("paid-token");
    expect(await tokenFor("cart_agent")).toBe("agent-token");
  });

  it("keeps nothing when the browser takes over the cart it holds", async () => {
    await setCartCookies("cart_agent", "agent-token");
    await keepReplacedCart("cart_agent");

    expect([...mockCookieValues.keys()]).toEqual([
      "_spree_cart_token_id",
      "_spree_cart_token",
    ]);
  });
});
