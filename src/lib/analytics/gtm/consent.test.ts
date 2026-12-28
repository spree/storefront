import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearConsent, setUpConsent } from "../__tests__/shopper";

const page = window as unknown as { dataLayer?: unknown[] };

/** jsdom has no localStorage here. Its keys are enumerable, as in a browser. */
function fakeStorage(): Storage {
  const methods = {
    getItem(this: Record<string, string>, key: string) {
      return this[key] ?? null;
    },
    setItem(this: Record<string, string>, key: string, value: string) {
      this[key] = value;
    },
    removeItem(this: Record<string, string>, key: string) {
      delete this[key];
    },
  };
  return Object.create(methods);
}

describe("Google Consent Mode", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", fakeStorage());
    vi.resetModules();
    page.dataLayer = [];
  });

  afterEach(() => {
    clearConsent();
    delete page.dataLayer;
    vi.unstubAllGlobals();
  });

  it("queues the denied default, then the choice, then the first event", async () => {
    setUpConsent("gtm", { analytics: true, marketing: false });
    const { track } = await import("../index");

    track({ type: "customer_identified", email: "ada@example.com" });
    track({
      type: "cart_viewed",
      cart: { id: "c", currency: "USD", item_total: "1", items: [] },
    } as never);

    const [first, second, ...events] = page.dataLayer ?? [];
    // Google ignores a command that is not an `arguments` object.
    expect(Object.prototype.toString.call(first)).toBe("[object Arguments]");
    expect([...(first as unknown[])]).toEqual([
      "consent",
      "default",
      {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      },
    ]);
    expect([...(second as unknown[])]).toEqual([
      "consent",
      "update",
      {
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      },
    ]);
    expect(events).toContainEqual(
      expect.objectContaining({ event: "view_cart" }),
    );
  });

  it("sends the default only once", async () => {
    const { updateGoogleConsent } = await import("./consent");
    updateGoogleConsent({ analytics: true, marketing: true });
    updateGoogleConsent({ analytics: false, marketing: false });

    expect(page.dataLayer?.map((command) => (command as unknown[])[1])).toEqual(
      ["default", "update", "update"],
    );
  });

  it("removes only what the choice refuses", async () => {
    const { forgetRefusedByGoogle } = await import("./consent");
    for (const name of ["_ga", "_ga_ABC", "_gid", "_gcl_au", "_gallery"]) {
      // biome-ignore lint/suspicious/noDocumentCookie: jsdom has no Cookie Store API
      document.cookie = `${name}=1; path=/`;
    }
    localStorage.setItem("gtm_purchase_R1", "1");
    localStorage.setItem("other", "1");

    await forgetRefusedByGoogle({ analytics: true, marketing: false });
    expect(document.cookie).toBe("_ga=1; _ga_ABC=1; _gid=1; _gallery=1");
    expect(localStorage.getItem("gtm_purchase_R1")).toBe("1");

    await forgetRefusedByGoogle({ analytics: false, marketing: false });
    expect(document.cookie).toBe("_gallery=1");
    expect(Object.keys(localStorage)).toEqual(["other"]);
  });

  it("does not mark an order as reported when its event is dropped", async () => {
    const { track } = await import("../index");
    setUpConsent("gtm", { analytics: false });

    track({
      type: "order_completed",
      order: { id: "o", number: "R1", items: [], currency: "USD" },
    } as never);

    expect(page.dataLayer).toEqual([]);
    expect(Object.keys(localStorage)).toEqual([]);
  });
});
