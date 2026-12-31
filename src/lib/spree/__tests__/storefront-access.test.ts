import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getChannel } = vi.hoisted(() => ({ getChannel: vi.fn() }));

vi.mock("@spree/sdk", () => ({
  createClient: () => ({ channel: { get: getChannel } }),
}));
vi.mock("@/lib/spree/config", () => ({
  getConfig: () => ({
    baseUrl: "https://api.example",
    publishableKey: "pk_test",
  }),
}));

import {
  clearStorefrontAccessCache,
  latestStorefrontAccess,
  storeRequiresSignIn,
} from "@/lib/spree/storefront-access";

describe("storeRequiresSignIn", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    clearStorefrontAccessCache();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["public", false],
    ["prices_hidden", false],
    ["company_required", false],
    ["login_required", true],
  ])("answers for %s", async (storefront_access, expected) => {
    getChannel.mockResolvedValue({ storefront_access });

    await expect(storeRequiresSignIn()).resolves.toBe(expected);
  });

  it("asks once a minute, and once for requests that arrive together", async () => {
    getChannel.mockResolvedValue({ storefront_access: "login_required" });

    await Promise.all([storeRequiresSignIn(), storeRequiresSignIn()]);
    await storeRequiresSignIn();
    expect(getChannel).toHaveBeenCalledTimes(1);

    getChannel.mockResolvedValue({ storefront_access: "public" });
    vi.advanceTimersByTime(61_000);
    await expect(storeRequiresSignIn()).resolves.toBe(false);
  });

  it("keeps the last answer through an outage", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getChannel.mockResolvedValue({ storefront_access: "login_required" });
    await storeRequiresSignIn();

    getChannel.mockRejectedValue(new Error("down"));
    vi.advanceTimersByTime(61_000);
    await expect(storeRequiresSignIn()).resolves.toBe(true);
  });

  it("doesn't pass the last answer for a fresh one", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getChannel.mockResolvedValue({ storefront_access: "login_required" });
    await latestStorefrontAccess();

    getChannel.mockRejectedValue(new Error("down"));
    await expect(latestStorefrontAccess({ fresh: true })).resolves.toBeNull();
    await expect(latestStorefrontAccess()).resolves.toBe("login_required");
  });

  it("lets visitors in when Spree has never answered", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getChannel.mockRejectedValue(new Error("down"));

    await expect(storeRequiresSignIn()).resolves.toBe(false);
  });
});
