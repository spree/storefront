import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The module keeps one channel per page, so each test loads a fresh copy.
async function loadModule() {
  vi.resetModules();
  return import("@/lib/session-broadcast");
}

describe("session broadcast", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("tells other tabs over a BroadcastChannel", async () => {
    const { onSessionChangedElsewhere } = await loadModule();
    const onChange = vi.fn();
    const stop = onSessionChangedElsewhere(onChange);

    const otherTab = new BroadcastChannel("spree-session");
    otherTab.postMessage("session-changed");
    otherTab.close();

    await vi.waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    stop();
  });

  describe("without BroadcastChannel", () => {
    beforeEach(() => {
      vi.stubGlobal("BroadcastChannel", undefined);
    });

    it("announces through localStorage", async () => {
      // Stubbed rather than spied on: which Storage class backs
      // localStorage depends on the Node version running the tests.
      const setItem = vi.fn();
      vi.stubGlobal("localStorage", { setItem });
      const { announceSessionChanged } = await loadModule();

      announceSessionChanged();

      expect(setItem).toHaveBeenCalledWith(
        "spree-session-changed",
        expect.any(String),
      );
    });

    it("hears another tab's storage event", async () => {
      const { onSessionChangedElsewhere } = await loadModule();
      const onChange = vi.fn();
      const stop = onSessionChangedElsewhere(onChange);

      window.dispatchEvent(
        new StorageEvent("storage", { key: "unrelated", newValue: "1" }),
      );
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: "spree-session-changed",
          newValue: "2",
        }),
      );

      expect(onChange).toHaveBeenCalledTimes(1);
      stop();
    });
  });
});
