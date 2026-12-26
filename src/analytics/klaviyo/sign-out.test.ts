import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetKlaviyo, reloadOnKlaviyoSignOut } from "./sign-out";

describe("forgetKlaviyo", () => {
  afterEach(() => {
    // biome-ignore lint/suspicious/noDocumentCookie: jsdom has no Cookie Store API
    document.cookie = "__kla_id=; Max-Age=0; path=/";
    delete (window as unknown as { _klOnsite?: unknown })._klOnsite;
  });

  it("reports nothing to forget when Klaviyo set no identity", async () => {
    expect(await forgetKlaviyo()).toBe(false);
  });

  it("asks for a reload when an identify still waits for Klaviyo's script", async () => {
    (window as unknown as { _klOnsite: unknown[] })._klOnsite = [
      ["identify", { email: "ada@example.com" }],
    ];

    expect(await forgetKlaviyo()).toBe(true);
  });

  it("expires the identity cookie", async () => {
    // biome-ignore lint/suspicious/noDocumentCookie: jsdom has no Cookie Store API
    document.cookie = "__kla_id=eyJjaWQiOiJhYmMifQ; path=/";

    expect(await forgetKlaviyo()).toBe(true);
    expect(document.cookie).not.toContain("__kla_id=");
  });
});

describe("signing out in another tab", () => {
  let otherTab: BroadcastChannel;
  let stopListening: () => void;
  const reload = vi.fn();

  beforeEach(() => {
    otherTab = new BroadcastChannel("klaviyo-sign-out");
    reload.mockReset();
    vi.stubGlobal("location", { ...window.location, reload });
    stopListening = reloadOnKlaviyoSignOut();
  });

  afterEach(() => {
    stopListening();
    otherTab.close();
    delete (window as unknown as { klaviyo?: unknown }).klaviyo;
    vi.unstubAllGlobals();
  });

  it("tells the other tabs when this one forgets the shopper", async () => {
    const heard = new Promise((resolve) => {
      otherTab.onmessage = (event) => resolve(event.data);
    });

    await forgetKlaviyo();

    expect(await heard).toBe("forget");
  });

  it("reloads this tab when another tab signs out", async () => {
    (window as unknown as { klaviyo: unknown }).klaviyo = { track: vi.fn() };

    otherTab.postMessage("forget");

    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
  });

  it("leaves this tab alone without Klaviyo's script", async () => {
    otherTab.postMessage("forget");
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(reload).not.toHaveBeenCalled();
  });
});
