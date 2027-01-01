import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// useRouter must return a stable reference (as it does in Next), otherwise
// refreshUser's [router] dependency changes every render and the sync effects
// loop forever.
const { mockRefresh, mockRouter } = vi.hoisted(() => {
  const refresh = vi.fn();
  return {
    mockRefresh: refresh,
    mockRouter: { refresh, push: () => {}, replace: () => {} },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
}));

vi.mock("@/lib/data/customer", () => ({
  syncSession: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
}));

vi.mock("@/lib/analytics", () => ({
  forgetCustomer: vi.fn(),
  reloadOnSignOutElsewhere: vi.fn(() => () => {}),
  track: vi.fn(),
  useConsent: vi.fn(),
}));

import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import {
  forgetCustomer,
  reloadOnSignOutElsewhere,
  track,
  useConsent,
} from "@/lib/analytics";
import {
  login,
  logout as logoutAction,
  register,
  syncSession,
} from "@/lib/data/customer";
import {
  cacheCompletedOrder,
  getCachedCompletedOrder,
} from "@/lib/utils/completed-order-cache";

const mockSyncSession = vi.mocked(syncSession);

const mockCustomer = {
  id: "user-1",
  email: "test@example.com",
  first_name: "Test",
  last_name: "User",
} as never;

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

/** Dispatch a visibility change while pretending `msAhead` has elapsed. */
async function returnToTab(msAhead: number) {
  const spy = vi.spyOn(Date, "now").mockReturnValue(Date.now() + msAhead);
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  spy.mockRestore();
}

describe("AuthContext session sync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSyncSession.mockResolvedValue({
      customer: mockCustomer,
      refreshed: false,
    });
  });

  it("syncs the session on mount and exposes the customer", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockSyncSession).toHaveBeenCalledTimes(1);
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user?.email).toBe("test@example.com");
  });

  it("syncs in the cart's lock, so it can't undo a choice of company", async () => {
    const request = vi.fn((_name, _options, run) => run());
    vi.stubGlobal("navigator", { ...navigator, locks: { request } });
    try {
      const { result } = renderHook(() => useAuth(), { wrapper });
      await waitFor(() => expect(result.current.loading).toBe(false));
      expect(request).toHaveBeenCalledExactlyOnceWith(
        "spree-cart",
        { mode: "shared" },
        expect.any(Function),
      );
      expect(mockSyncSession).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("re-syncs when the tab regains focus, throttling rapid events", async () => {
    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(1));

    // Within the throttle window — ignored.
    await returnToTab(5_000);
    expect(mockSyncSession).toHaveBeenCalledTimes(1);

    // Past the throttle window — re-syncs.
    await returnToTab(31_000);
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(2));
  });

  it("re-renders server components after a transparent refresh", async () => {
    mockSyncSession.mockResolvedValue({
      customer: mockCustomer,
      refreshed: true,
    });

    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  });

  it("clears the user when the session is gone", async () => {
    mockSyncSession.mockResolvedValue({ customer: null, refreshed: false });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });
});

describe("AuthContext analytics identity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSyncSession.mockResolvedValue({ customer: null, refreshed: false });
  });

  it("identifies the shopper after signing in", async () => {
    vi.mocked(login).mockResolvedValue({
      success: true,
      user: mockCustomer,
    } as never);
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login("test@example.com", "secret");
    });

    expect(track).toHaveBeenCalledExactlyOnceWith({
      type: "customer_identified",
      email: "test@example.com",
    });
  });

  it("identifies the shopper after signing up", async () => {
    vi.mocked(register).mockResolvedValue({
      success: true,
      user: mockCustomer,
    } as never);
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.register({
        email: "test@example.com",
        password: "secret",
        password_confirmation: "secret",
      });
    });

    expect(track).toHaveBeenCalledExactlyOnceWith({
      type: "customer_identified",
      email: "test@example.com",
    });
  });

  it("does not identify after a failed sign-in", async () => {
    vi.mocked(login).mockResolvedValue({ success: false } as never);
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login("test@example.com", "wrong");
    });

    expect(track).not.toHaveBeenCalled();
  });

  it("makes analytics forget the shopper and reloads after signing out", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetCustomer).mockResolvedValue(true);
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });

    expect(forgetCustomer).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("only refreshes after signing out when analytics knew no one", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetCustomer).mockResolvedValue(false);
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });

    expect(mockRefresh).toHaveBeenCalled();
  });

  it("drops an order no thank-you page has read when signing out", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetCustomer).mockResolvedValue(false);
    cacheCompletedOrder("cart_1", { id: "or_1" } as never);
    sessionStorage.setItem("another-key", "kept");
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });

    expect(getCachedCompletedOrder("cart_1")).toBeNull();
    expect(sessionStorage.getItem("another-key")).toBe("kept");
    sessionStorage.clear();
  });

  it("signs out on its own across tabs, so no late cart answer undoes it", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetCustomer).mockResolvedValue(false);
    const request = vi.fn((_name, _options, run) => run());
    vi.stubGlobal("navigator", { locks: { request } });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });
    vi.unstubAllGlobals();

    expect(request).toHaveBeenCalledWith(
      expect.any(String),
      { mode: "exclusive" },
      expect.any(Function),
    );
    expect(logoutAction).toHaveBeenCalledOnce();
  });

  it("listens for sign-outs in other tabs", () => {
    renderHook(() => useAuth(), { wrapper });

    expect(reloadOnSignOutElsewhere).toHaveBeenCalled();
  });
});

describe("AuthContext identity once marketing is allowed", () => {
  const identified = (email: string) => ({
    type: "customer_identified",
    email,
  });
  const session = (customer: unknown) =>
    ({ customer, refreshed: false }) as never;

  /** Renders with a choice, and returns a way to change it. */
  async function open(consent: ReturnType<typeof useConsent>) {
    vi.mocked(useConsent).mockReturnValue(consent);
    const view = renderHook(() => useAuth(), { wrapper });
    const choose = (next: ReturnType<typeof useConsent>) =>
      act(async () => {
        vi.mocked(useConsent).mockReturnValue(next);
        view.rerender();
      });
    return { ...view, choose };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockSyncSession.mockResolvedValue(session(mockCustomer));
  });

  afterEach(() => {
    vi.mocked(useConsent).mockReset();
    vi.restoreAllMocks();
  });

  it.each([
    ["the first choice", null],
    ["an earlier refusal", { analytics: true, marketing: false }],
  ])("identifies a signed-in shopper once, after %s", async (_, before) => {
    const { result, choose } = await open(before);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(track).not.toHaveBeenCalled();

    await choose({ analytics: true, marketing: true });
    await choose({ analytics: false, marketing: true });

    expect(track).toHaveBeenCalledExactlyOnceWith(
      identified("test@example.com"),
    );
  });

  it("waits for a session that is still loading", async () => {
    let answer: (value: never) => void = () => {};
    mockSyncSession.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    const { choose } = await open(null);
    await choose({ marketing: true });
    expect(track).not.toHaveBeenCalled();

    await act(async () => answer(session(mockCustomer)));

    expect(track).toHaveBeenCalledExactlyOnceWith(
      identified("test@example.com"),
    );
  });

  it("identifies no one when marketing was already allowed on arrival", async () => {
    const { result, choose } = await open(undefined);
    await choose({ marketing: true });
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(track).not.toHaveBeenCalled();
    expect(mockSyncSession).toHaveBeenCalledTimes(1);
  });

  it("identifies no one when only analytics is allowed", async () => {
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await choose({ analytics: true, marketing: false });

    expect(track).not.toHaveBeenCalled();
  });

  it("identifies a guest once, when they sign in later", async () => {
    mockSyncSession.mockResolvedValue(session(null));
    vi.mocked(login).mockResolvedValue({
      success: true,
      user: mockCustomer,
    } as never);
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.loading).toBe(false));
    await choose({ marketing: true });
    expect(track).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.login("test@example.com", "secret");
    });

    expect(track).toHaveBeenCalledOnce();
  });

  it("does not identify someone who signed out in another tab", async () => {
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    mockSyncSession.mockResolvedValue(session(null));

    await choose({ marketing: true });

    expect(track).not.toHaveBeenCalled();
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("identifies the shopper who signed in instead in another tab", async () => {
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    mockSyncSession.mockResolvedValue(
      session({ id: "user-2", email: "other@example.com" }),
    );

    await choose({ marketing: true });

    await waitFor(() =>
      expect(track).toHaveBeenCalledExactlyOnceWith(
        identified("other@example.com"),
      ),
    );
  });

  it("tries again after a session check that failed", async () => {
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    mockSyncSession.mockResolvedValueOnce({
      customer: null,
      refreshed: false,
      stale: true,
    });
    await choose({ marketing: true });
    expect(track).not.toHaveBeenCalled();

    await returnToTab(31_000);

    expect(track).toHaveBeenCalledExactlyOnceWith(
      identified("test@example.com"),
    );
  });

  it("does not identify when marketing is withdrawn during the check", async () => {
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    let answer: (value: never) => void = () => {};
    mockSyncSession.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await choose({ marketing: true });
    await choose({ marketing: false });
    await act(async () => answer(session(mockCustomer)));

    expect(track).not.toHaveBeenCalled();
  });

  it("ignores a session check that a sign-out overtook", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetCustomer).mockResolvedValue(false);
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    let answer: (value: never) => void = () => {};
    mockSyncSession.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    await choose({ marketing: true });
    await act(async () => {
      await result.current.logout();
    });
    await act(async () => answer(session(mockCustomer)));

    expect(result.current.isAuthenticated).toBe(false);
    expect(track).not.toHaveBeenCalled();
  });

  it("leaves it to the visible tab until the shopper returns", async () => {
    const { result, choose } = await open(null);
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    const visibility = vi
      .spyOn(document, "visibilityState", "get")
      .mockReturnValue("hidden");

    await choose({ marketing: true });

    expect(track).not.toHaveBeenCalled();
    expect(mockSyncSession).toHaveBeenCalledTimes(1);

    visibility.mockReturnValue("visible");
    await returnToTab(31_000);

    expect(track).toHaveBeenCalledExactlyOnceWith(
      identified("test@example.com"),
    );
  });
});
