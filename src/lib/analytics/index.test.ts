import type { Cart } from "@spree/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearConsent, setUpConsent, storeConsent } from "./__tests__/shopper";
import { serializeConsent } from "./consent";
import {
  forgetCustomer,
  reloadOnSignOutElsewhere,
  saveConsent,
  track,
} from "./index";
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

const CONFIGURED = "fake-0 fake-1";

beforeEach(() => {
  use();
  setUpConsent(CONFIGURED, { analytics: true, marketing: true });
});

afterEach(clearConsent);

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

describe("track and the shopper's choice", () => {
  const analytics = vi.fn();
  const marketing = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    clearConsent();
    document.documentElement.dataset.analytics = CONFIGURED;
    use(
      { consent: "analytics", handlers: { cart_viewed: analytics } },
      { consent: "marketing", handlers: { cart_viewed: marketing } },
    );
  });

  it("drops events from before the choice for good", () => {
    track(cartViewed);
    saveConsent({ analytics: true, marketing: true });

    expect(analytics).not.toHaveBeenCalled();
    expect(marketing).not.toHaveBeenCalled();
  });

  it.each([
    { choice: { analytics: true, marketing: true }, sent: [1, 1] },
    { choice: { analytics: false, marketing: false }, sent: [0, 0] },
    { choice: { analytics: true, marketing: false }, sent: [1, 0] },
    { choice: { analytics: false, marketing: true }, sent: [0, 1] },
    { choice: { analytics: true }, sent: [1, 0] },
  ])(
    "sends the first event after $choice only where allowed",
    ({ choice, sent }) => {
      saveConsent(choice);
      track(cartViewed);

      expect(analytics).toHaveBeenCalledTimes(sent[0]);
      expect(marketing).toHaveBeenCalledTimes(sent[1]);
    },
  );

  it("stops at once after a withdrawal, also one made in another tab", () => {
    saveConsent({ analytics: true, marketing: true });
    saveConsent({ analytics: false, marketing: true });
    track(cartViewed);
    expect(analytics).not.toHaveBeenCalled();
    expect(marketing).toHaveBeenCalledOnce();

    storeConsent(serializeConsent({ analytics: false, marketing: false }));
    track(cartViewed);
    expect(marketing).toHaveBeenCalledOnce();
  });

  it("sends nothing to a provider the store has not configured", () => {
    saveConsent({ analytics: true, marketing: true });
    document.documentElement.dataset.analytics = "fake-1";
    track(cartViewed);

    expect(analytics).not.toHaveBeenCalled();
    expect(marketing).toHaveBeenCalledOnce();
  });

  it("tells a provider the choice before its first event, once", () => {
    const heard: string[] = [];
    use({
      id: "ordered",
      applyConsent: () => heard.push("consent"),
      handlers: { cart_viewed: () => heard.push("event") },
    });
    document.documentElement.dataset.analytics = "ordered";
    saveConsent({ analytics: true });

    track(cartViewed);
    track(cartViewed);

    expect(heard).toEqual(["consent", "event", "event"]);
  });
});

describe("forgetCustomer", () => {
  it("leaves the consent choice alone", async () => {
    const before = document.cookie;
    await forgetCustomer();

    expect(document.cookie).toBe(before);
  });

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
