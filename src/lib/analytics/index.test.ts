import type { Cart } from "@spree/sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetCustomer, reloadOnSignOutElsewhere, track } from "./index";
import { providers } from "./providers";
import type { AnalyticsProvider } from "./types";

vi.mock("./providers", () => ({ providers: [] }));

function use(...fakes: Partial<AnalyticsProvider>[]) {
  providers.splice(
    0,
    providers.length,
    ...fakes.map((fake, index) => ({
      id: `fake-${index}`,
      consent: "analytics" as const,
      handlers: {},
      ...fake,
    })),
  );
}

function fail(): never {
  throw new Error("blocked");
}

const cartViewed = {
  type: "cart_viewed",
  cart: { id: "cart_1" } as Cart,
} as const;

beforeEach(() => use());

describe("track", () => {
  it("sends an event to every provider, before it returns", () => {
    const first = vi.fn();
    const second = vi.fn();
    use(
      { handlers: { cart_viewed: first } },
      { handlers: { cart_viewed: second } },
    );

    track(cartViewed);

    expect(first).toHaveBeenCalledExactlyOnceWith(cartViewed);
    expect(second).toHaveBeenCalledExactlyOnceWith(cartViewed);
  });

  it("keeps a provider's error from the page and the other providers", () => {
    const second = vi.fn();
    use(
      { handlers: { cart_viewed: fail } },
      { handlers: { cart_viewed: second } },
    );

    expect(() => track(cartViewed)).not.toThrow();
    expect(second).toHaveBeenCalledOnce();
  });

  it("ignores an event a provider has no handler for", () => {
    const viewed = vi.fn();
    use({}, { handlers: { product_viewed: viewed } });

    expect(() => track(cartViewed)).not.toThrow();
    expect(viewed).not.toHaveBeenCalled();
  });
});

describe("forgetCustomer", () => {
  it("asks for no reload when no provider needs one", async () => {
    use({}, { forgetCustomer: async () => false });

    expect(await forgetCustomer()).toBe(false);
  });

  it("asks for a reload when one provider needs it", async () => {
    const last = vi.fn(async () => false);
    use({ forgetCustomer: async () => true }, { forgetCustomer: last });

    expect(await forgetCustomer()).toBe(true);
    expect(last).toHaveBeenCalledOnce();
  });

  it("asks for a reload when a provider fails, and still asks the others", async () => {
    const last = vi.fn(async () => false);
    use({ forgetCustomer: fail }, { forgetCustomer: last });

    expect(await forgetCustomer()).toBe(true);
    expect(last).toHaveBeenCalledOnce();
  });
});

describe("reloadOnSignOutElsewhere", () => {
  it("starts every provider that listens and stops them together", () => {
    const stop = vi.fn();
    use(
      { reloadOnSignOutElsewhere: fail },
      {},
      { reloadOnSignOutElsewhere: () => stop },
    );

    const stopAll = reloadOnSignOutElsewhere();
    expect(stop).not.toHaveBeenCalled();
    stopAll();

    expect(stop).toHaveBeenCalledOnce();
  });
});
