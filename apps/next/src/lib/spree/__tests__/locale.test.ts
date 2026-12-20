import { beforeEach, describe, expect, it, vi } from "vitest";

const { cookies } = vi.hoisted(() => ({ cookies: vi.fn() }));

vi.mock("next/headers", () => ({ cookies }));

vi.mock("@/lib/spree/config", () => ({
  getConfig: () => ({ defaultLocale: "en", defaultCountry: "US" }),
}));

import { getLocaleOptions } from "@/lib/spree/locale";

function cookieStore(values: Record<string, string>) {
  return {
    get: (name: string) =>
      name in values ? { name, value: values[name] } : undefined,
  };
}

describe("getLocaleOptions", () => {
  beforeEach(() => {
    cookies.mockReset();
  });

  it("reads the locale and country the proxy stored", async () => {
    cookies.mockResolvedValue(
      cookieStore({ spree_locale: "de", spree_country: "de" }),
    );

    await expect(getLocaleOptions()).resolves.toEqual({
      locale: "de",
      country: "DE",
    });
  });

  it("falls back to the config defaults outside a request", async () => {
    cookies.mockRejectedValue(
      new Error("`cookies` was called outside a request scope."),
    );

    await expect(getLocaleOptions()).resolves.toEqual({
      locale: "en",
      country: "US",
    });
  });

  it("rethrows a prerender's abort instead of carrying on with defaults", async () => {
    const abort = Object.assign(
      new Error(
        "During prerendering, `cookies()` rejects when the prerender is complete.",
      ),
      { digest: "HANGING_PROMISE_REJECTION" },
    );
    cookies.mockRejectedValue(abort);

    await expect(getLocaleOptions()).rejects.toBe(abort);
  });
});
