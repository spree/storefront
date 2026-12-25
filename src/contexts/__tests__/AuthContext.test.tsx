import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

vi.mock("@/lib/analytics/klaviyo", () => ({
  forgetKlaviyo: vi.fn(),
  identifyKlaviyo: vi.fn(),
  reloadOnKlaviyoSignOut: vi.fn(() => () => {}),
}));

import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import {
  forgetKlaviyo,
  identifyKlaviyo,
  reloadOnKlaviyoSignOut,
} from "@/lib/analytics/klaviyo";
import {
  login,
  logout as logoutAction,
  register,
  syncSession,
} from "@/lib/data/customer";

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

  it("refreshes server components when another tab signed out", async () => {
    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(1));
    expect(mockRefresh).not.toHaveBeenCalled();

    mockSyncSession.mockResolvedValue({ customer: null, refreshed: false });
    await returnToTab(31_000);

    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  });

  it("does not refresh when a re-sync finds the same shopper", async () => {
    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(1));

    await returnToTab(31_000);
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(2));

    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("refreshes once when the first successful sync follows a stale one", async () => {
    mockSyncSession.mockResolvedValueOnce({
      customer: null,
      refreshed: false,
      stale: true,
    } as never);
    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(1));

    mockSyncSession.mockResolvedValue({ customer: null, refreshed: false });
    await returnToTab(31_000);
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));

    await returnToTab(62_000);
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(3));
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once when the first successful sync follows a failed one", async () => {
    mockSyncSession.mockRejectedValueOnce(new Error("network"));
    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(1));

    mockSyncSession.mockResolvedValue({ customer: null, refreshed: false });
    await returnToTab(31_000);
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
  });

  it("does not refresh for a guest after a failed re-sync", async () => {
    mockSyncSession.mockResolvedValue({ customer: null, refreshed: false });
    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(1));

    mockSyncSession.mockRejectedValueOnce(new Error("network"));
    await returnToTab(31_000);
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(2));

    await returnToTab(62_000);
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(3));
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it("refreshes when another tab announces a session change", async () => {
    renderHook(() => useAuth(), { wrapper });
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(1));

    const otherTab = new BroadcastChannel("spree-session");
    otherTab.postMessage("session-changed");
    otherTab.close();

    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockSyncSession).toHaveBeenCalledTimes(2));
    // The re-sync it starts doesn't refresh a second time.
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  });

  it("clears the user when the session is gone", async () => {
    mockSyncSession.mockResolvedValue({ customer: null, refreshed: false });

    const { result } = renderHook(() => useAuth(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });
});

describe("AuthContext Klaviyo identify", () => {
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

    expect(identifyKlaviyo).toHaveBeenCalledWith("test@example.com");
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

    expect(identifyKlaviyo).toHaveBeenCalledWith("test@example.com");
  });

  it("does not identify after a failed sign-in", async () => {
    vi.mocked(login).mockResolvedValue({ success: false } as never);
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login("test@example.com", "wrong");
    });

    expect(identifyKlaviyo).not.toHaveBeenCalled();
  });

  it("forgets the Klaviyo shopper and reloads after signing out", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetKlaviyo).mockResolvedValue(true);
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });

    expect(forgetKlaviyo).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("only refreshes after signing out when Klaviyo knew no one", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetKlaviyo).mockResolvedValue(false);
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });

    expect(mockRefresh).toHaveBeenCalled();
  });

  it("signs out on its own across tabs, so no late cart answer undoes it", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetKlaviyo).mockResolvedValue(false);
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

  it("keeps a session sync apart from signing in and signing up", async () => {
    vi.mocked(login).mockResolvedValue({ success: false } as never);
    vi.mocked(register).mockResolvedValue({ success: false } as never);
    const modes: string[] = [];
    vi.stubGlobal("navigator", {
      locks: {
        request: (
          _name: string,
          options: { mode: string },
          run: () => void,
        ) => {
          modes.push(options.mode);
          return run();
        },
      },
    });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login("test@example.com", "secret");
      await result.current.register({
        email: "test@example.com",
        password: "secret",
        password_confirmation: "secret",
      });
    });
    vi.unstubAllGlobals();

    expect(modes).toEqual(["shared", "exclusive", "exclusive"]);
  });

  it("tells other tabs after signing in", async () => {
    vi.mocked(login).mockResolvedValue({
      success: true,
      user: mockCustomer,
    } as never);
    const otherTab = new BroadcastChannel("spree-session");
    const received = new Promise((resolve) => {
      otherTab.onmessage = (event) => resolve(event.data);
    });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.login("test@example.com", "secret");
    });

    await expect(received).resolves.toBe("session-changed");
    expect(mockRefresh).toHaveBeenCalled();
    otherTab.close();
  });

  it("tells other tabs after signing out", async () => {
    vi.mocked(logoutAction).mockResolvedValue(undefined as never);
    vi.mocked(forgetKlaviyo).mockResolvedValue(false);
    const otherTab = new BroadcastChannel("spree-session");
    const received = new Promise((resolve) => {
      otherTab.onmessage = (event) => resolve(event.data);
    });
    const { result } = renderHook(() => useAuth(), { wrapper });

    await act(async () => {
      await result.current.logout();
    });

    await expect(received).resolves.toBe("session-changed");
    otherTab.close();
  });

  it("listens for sign-outs in other tabs", () => {
    renderHook(() => useAuth(), { wrapper });

    expect(reloadOnKlaviyoSignOut).toHaveBeenCalled();
  });
});
