import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearConsent, setUpConsent, storeConsent } from "./__tests__/shopper";
import type { AnalyticsProvider } from "./types";

const provider = vi.hoisted(() => ({
  id: "fake",
  consent: "analytics" as const,
  handlers: {},
  applyConsent: vi.fn(),
  forgetRefused: vi.fn(async () => {}),
}));

vi.mock("./providers", () => ({
  providers: [provider] satisfies AnalyticsProvider[],
}));

describe("enforceConsent", () => {
  const reload = vi.fn();
  let enforce: typeof import("./enforce");

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.resetModules();
    vi.stubGlobal("location", { ...window.location, reload });
    enforce = await import("./enforce");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    clearConsent();
  });

  it("touches nothing before a choice", async () => {
    document.documentElement.dataset.analytics = "fake";
    await enforce.enforceConsent();

    expect(provider.applyConsent).not.toHaveBeenCalled();
    expect(provider.forgetRefused).not.toHaveBeenCalled();
  });

  it("clears a refused provider without a reload when it never loaded", async () => {
    setUpConsent("fake", { analytics: false });
    await enforce.enforceConsent();

    expect(provider.applyConsent).not.toHaveBeenCalled();
    expect(provider.forgetRefused).toHaveBeenCalledOnce();
    expect(reload).not.toHaveBeenCalled();
  });

  it("sends the refusal, clears, then reloads after a withdrawal", async () => {
    setUpConsent("fake", { analytics: true });
    enforce.beforeScript("fake");
    await enforce.enforceConsent();
    expect(reload).not.toHaveBeenCalled();

    storeConsent("v=1&analytics=no");
    await enforce.enforceConsent();

    expect(provider.applyConsent.mock.calls).toEqual([
      [{ analytics: true }],
      [{ analytics: false }],
    ]);
    const [cleared] = provider.forgetRefused.mock.invocationCallOrder.slice(-1);
    expect(cleared).toBeLessThan(reload.mock.invocationCallOrder[0]);
    expect(reload).toHaveBeenCalledOnce();
  });

  it("does not reload when the shopper allows it again meanwhile", async () => {
    setUpConsent("fake", { analytics: true });
    enforce.beforeScript("fake");
    provider.forgetRefused.mockImplementationOnce(async () => {
      storeConsent("v=1&analytics=yes");
    });
    storeConsent("v=1&analytics=no");
    await enforce.enforceConsent();

    expect(reload).not.toHaveBeenCalled();
  });

  it("still reloads when a provider fails to clear", async () => {
    setUpConsent("fake", { analytics: true });
    enforce.beforeScript("fake");
    provider.forgetRefused.mockRejectedValueOnce(new Error("blocked"));
    storeConsent("v=1&analytics=no");
    await enforce.enforceConsent();

    expect(reload).toHaveBeenCalledOnce();
  });
});
