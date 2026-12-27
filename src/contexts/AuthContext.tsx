"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  forgetKlaviyo,
  identifyKlaviyo,
  reloadOnKlaviyoSignOut,
} from "@/lib/analytics/klaviyo";
import {
  login as loginAction,
  logout as logoutAction,
  register as registerAction,
  syncSession,
} from "@/lib/data/customer";
import {
  announceSessionChanged,
  onSessionChangedElsewhere,
} from "@/lib/session-broadcast";
import { whileReplacingCart, whileUsingCart } from "@/lib/utils/cart-lock";

export interface User {
  id: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (
    email: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string }>;
  register: (params: {
    email: string;
    password: string;
    password_confirmation: string;
    first_name?: string;
    last_name?: string;
    phone?: string;
    metadata?: Record<string, unknown>;
    terms_of_service?: boolean;
  }) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Matches no customer id, since the Store API prefixes those. */
const UNKNOWN_CUSTOMER = "unknown";

function toUser(customer: User): User {
  return {
    id: customer.id,
    email: customer.email,
    first_name: customer.first_name,
    last_name: customer.last_name,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  // The customer id this tab's pages were rendered for, null for a guest.
  // undefined until the first sync answers; UNKNOWN_CUSTOMER once a sync failed
  // before that, so the next answer counts as a change.
  const syncedUserIdRef = useRef<string | null | undefined>(undefined);

  // Fetch current user from server, refreshing an expired JWT when possible.
  // A transparent refresh persists a new token via a Server Action (cookie
  // writes aren't allowed during a Server Component render), so re-render the
  // server components afterwards to replace any data they fetched with the
  // stale session.
  const refreshUser = useCallback(async () => {
    try {
      const { customer, refreshed, stale } = await whileUsingCart(() =>
        syncSession(),
      );
      // A transparent token rotation may have happened even when the follow-up
      // fetch came back stale — re-render server components so they pick up the
      // renewed session either way.
      if (refreshed) {
        router.refresh();
      }
      // A transient fetch failure returns `stale` — keep the current session
      // rather than flashing the user to logged-out on a blip.
      if (stale) {
        if (syncedUserIdRef.current === undefined) {
          syncedUserIdRef.current = UNKNOWN_CUSTOMER;
        }
        return;
      }
      const userId = customer?.id ?? null;
      const previousUserId = syncedUserIdRef.current;
      const sessionChanged =
        previousUserId !== undefined && previousUserId !== userId;
      syncedUserIdRef.current = userId;
      // The session changed outside this tab (signed out or in elsewhere).
      // Re-render server components and drop the client router cache, which
      // can hold catalog pages rendered for the previous shopper.
      if (!refreshed && sessionChanged) {
        router.refresh();
      }
      setUser(customer ? toUser(customer) : null);
    } catch {
      // Unexpected failure — leave the existing session untouched, but like a
      // stale sync, an unknown first answer can't serve as the baseline.
      if (syncedUserIdRef.current === undefined) {
        syncedUserIdRef.current = UNKNOWN_CUSTOMER;
      }
    }
  }, [router]);

  // Timestamp of the last session sync, used to throttle focus-driven re-syncs.
  const lastSyncRef = useRef(0);

  // Initialize auth state
  useEffect(() => {
    const initAuth = async () => {
      lastSyncRef.current = Date.now();
      await refreshUser();
      setLoading(false);
    };
    initAuth();
  }, [refreshUser]);

  // Re-sync the session when the tab regains focus after being idle. The JWT
  // can expire while the tab is backgrounded; refreshing on return renews it
  // (or treats the session as logged out) without a manual reload. Throttled
  // so ordinary focus churn doesn't hit the server on every event.
  useEffect(() => {
    const RESYNC_THROTTLE_MS = 30_000;
    const maybeResync = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastSyncRef.current < RESYNC_THROTTLE_MS) return;
      lastSyncRef.current = Date.now();
      void refreshUser();
    };
    document.addEventListener("visibilitychange", maybeResync);
    window.addEventListener("focus", maybeResync);
    return () => {
      document.removeEventListener("visibilitychange", maybeResync);
      window.removeEventListener("focus", maybeResync);
    };
  }, [refreshUser]);

  useEffect(() => reloadOnKlaviyoSignOut(), []);

  // Another tab signed in, signed up or signed out: drop this tab's client
  // router cache at once, rather than waiting for a focus re-sync (throttled)
  // or Klaviyo's reload (only when Klaviyo runs).
  useEffect(
    () =>
      onSessionChangedElsewhere(() => {
        syncedUserIdRef.current = undefined;
        lastSyncRef.current = Date.now();
        router.refresh();
        void refreshUser();
      }),
    [router, refreshUser],
  );

  // Login
  const login = useCallback(
    async (email: string, password: string) => {
      // Signing in gives the browser's cart to the customer. On its own across
      // tabs, so a late sync can't put an earlier session's cookies back.
      const result = await whileReplacingCart(() =>
        loginAction(email, password),
      );
      if (result.success && result.user) {
        syncedUserIdRef.current = result.user.id;
        setUser(toUser(result.user));
        announceSessionChanged();
        identifyKlaviyo(result.user.email);
        router.refresh();
      }
      return result;
    },
    [router],
  );

  // Register
  const register = useCallback(
    async (params: {
      email: string;
      password: string;
      password_confirmation: string;
      first_name?: string;
      last_name?: string;
      phone?: string;
      metadata?: Record<string, unknown>;
      terms_of_service?: boolean;
    }) => {
      const result = await whileReplacingCart(() => registerAction(params));
      if (result.success && result.user) {
        syncedUserIdRef.current = result.user.id;
        setUser(toUser(result.user));
        announceSessionChanged();
        identifyKlaviyo(result.user.email);
        router.refresh();
      }
      return result;
    },
    [router],
  );

  // Logout
  const logout = useCallback(async () => {
    // Signing out drops the browser's carts. On its own across tabs, so no
    // late answer about a cart puts the customer's cart back.
    await whileReplacingCart(() => logoutAction());
    syncedUserIdRef.current = null;
    setUser(null);
    announceSessionChanged();
    // Klaviyo also holds the shopper in memory, so dropping its cookie takes a
    // full load before the next person on this browser browses anonymously.
    if (await forgetKlaviyo()) {
      window.location.reload();
      return;
    }
    router.refresh();
  }, [router]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      refreshUser,
      isAuthenticated: !!user,
    }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
