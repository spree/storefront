import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearConsent, storeConsent } from "./__tests__/shopper";
import {
  CONSENT_COOKIE,
  parseConsent,
  readConsent,
  saveConsent,
  serializeConsent,
  subscribeToConsent,
} from "./consent";

afterEach(() => {
  vi.restoreAllMocks();
  clearConsent();
});

describe("parseConsent", () => {
  it("reads back what was stored", () => {
    const consent = { analytics: true, marketing: false };

    expect(serializeConsent(consent)).toBe("v=1&analytics=yes&marketing=no");
    expect(parseConsent(serializeConsent(consent))).toEqual(consent);
  });

  it("leaves out a category the shopper was never asked about", () => {
    expect(parseConsent("v=1&analytics=yes")).toEqual({ analytics: true });
  });

  it.each([
    undefined,
    null,
    "",
    "yes",
    "v=0&analytics=yes",
    "analytics=yes",
    "v=1&analytics=true",
    "v=1&analytics=yes&marketing=",
    "%7B%22analytics%22%3Atrue%7D",
  ])("takes %j for no choice", (value) => {
    expect(parseConsent(value)).toBeNull();
  });
});

describe("saveConsent", () => {
  it("writes one first-party cookie for 180 days", () => {
    const write = vi.spyOn(Document.prototype, "cookie", "set");

    saveConsent({ analytics: false, marketing: false });

    expect(write).toHaveBeenCalledExactlyOnceWith(
      `${CONSENT_COOKIE}=v=1&analytics=no&marketing=no; Path=/; Max-Age=15552000; SameSite=Lax`,
    );
    expect(readConsent()).toEqual({ analytics: false, marketing: false });
  });

  it("marks the cookie Secure on HTTPS", () => {
    vi.stubGlobal("location", { ...window.location, protocol: "https:" });
    const write = vi.spyOn(Document.prototype, "cookie", "set");

    saveConsent({ analytics: true });

    expect(write.mock.calls[0][0]).toMatch(/; Secure$/);
    vi.unstubAllGlobals();
  });

  it("keeps the choice for this page when the browser blocks cookies", () => {
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => "",
      set: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    });

    expect(readConsent()).toBeNull();
    saveConsent({ analytics: true });
    expect(readConsent()).toEqual({ analytics: true });

    delete (document as { cookie?: string }).cookie;
    saveConsent({ analytics: false });
    clearConsent();
    expect(readConsent()).toBeNull();
  });
});

it("works on this page when the browser refuses a BroadcastChannel", async () => {
  vi.resetModules();
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      constructor() {
        throw new DOMException("The operation is insecure.", "SecurityError");
      }
    },
  );
  const consent = await import("./consent");
  const listener = vi.fn();
  const stop = consent.subscribeToConsent(listener);

  consent.saveConsent({ analytics: true });
  expect(listener).toHaveBeenCalledOnce();
  expect(consent.readConsent()).toEqual({ analytics: true });

  stop();
  vi.unstubAllGlobals();
});

describe("subscribeToConsent", () => {
  let otherTab: BroadcastChannel;
  beforeEach(() => {
    otherTab = new BroadcastChannel("consent");
  });
  afterEach(() => otherTab.close());

  it("hears a choice made here, in another tab, and on return to the page", async () => {
    const listener = vi.fn();
    const stop = subscribeToConsent(listener);

    saveConsent({ analytics: true });
    expect(listener).toHaveBeenCalledTimes(1);

    storeConsent("v=1&analytics=no");
    otherTab.postMessage("changed");
    await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(2));
    expect(readConsent()).toEqual({ analytics: false });

    window.dispatchEvent(new Event("pageshow"));
    expect(listener).toHaveBeenCalledTimes(3);

    stop();
    window.dispatchEvent(new Event("pageshow"));
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it("tells the other tabs", async () => {
    const heard = new Promise((resolve) => {
      otherTab.onmessage = resolve;
    });
    saveConsent({ analytics: true });
    await heard;
  });
});
