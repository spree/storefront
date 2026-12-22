import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCookieValues = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieValues.get(name);
      return value === undefined ? undefined : { name, value };
    },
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
  requireCartId,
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
