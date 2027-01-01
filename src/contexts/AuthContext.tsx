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
  forgetCustomer,
  reloadOnSignOutElsewhere,
  track,
  useConsent,
} from "@/lib/analytics";
import {
  login as loginAction,
  logout as logoutAction,
  register as registerAction,
  syncSession,
} from "@/lib/data/customer";
import { whileReplacingCart, whileUsingCart } from "@/lib/utils/cart-lock";
import { clearCachedCompletedOrders } from "@/lib/utils/completed-order-cache";

export interface User {
  id: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => ReturnType<typeof loginAction>;
  register: (
    ...args: Parameters<typeof registerAction>
  ) => ReturnType<typeof registerAction>;
  logout: () => Promise<void>;
  /**
   * Reads the session again, renewing it when it expired. True when the
   * customer is signed in; false when nobody is, the store could not say, or a
   * sign-in or sign-out overtook the answer.
   */
  refreshUser: () => Promise<boolean>;
  isAuthenticated: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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

  // Marketing providers drop the event that names the shopper until marketing is
  // allowed. `unnamedRef` remembers that, so they are named once it is.
  const marketingRef = useRef(false);
  const unnamedRef = useRef(false);
  const identify = useCallback((email: string) => {
    if (marketingRef.current) unnamedRef.current = false;
    track({ type: "customer_identified", email });
  }, []);

  // Counts sign-ins and sign-outs, so a session check that started before one
  // doesn't undo it.
  const sessionRef = useRef(0);

  // Fetch current user from server, refreshing an expired JWT when possible.
  // A transparent refresh persists a new token via a Server Action (cookie
  // writes aren't allowed during a Server Component render), so re-render the
  // server components afterwards to replace any data they fetched with the
  // stale session.
  const refreshUser = useCallback(async (): Promise<boolean> => {
    const session = sessionRef.current;
    try {
      // It can write the company the customer buys for, so it must not overlap
      // with choosing one in another tab.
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
      if (stale || session !== sessionRef.current) return false;
      setUser(customer ? toUser(customer) : null);
      if (customer && marketingRef.current && unnamedRef.current) {
        identify(customer.email);
      }
      return customer !== null;
    } catch {
      // Unexpected failure — leave the existing session untouched.
      return false;
    }
  }, [router, identify]);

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

  useEffect(() => reloadOnSignOutElsewhere(), []);

  // The shopper has just allowed marketing. This tab may still show someone who
  // signed out in another one, so ask the server who to name. A background tab
  // leaves it to the one they chose in, and checks when they return to it.
  const consent = useConsent();
  const marketing = consent === undefined ? undefined : !!consent?.marketing;
  const email = user?.email;
  useEffect(() => {
    if (marketing === undefined) return;
    marketingRef.current = marketing;
    if (!marketing) unnamedRef.current = true;
    else if (
      unnamedRef.current &&
      !loading &&
      email &&
      document.visibilityState === "visible"
    ) {
      void refreshUser();
    }
  }, [marketing, loading, email, refreshUser]);

  // Login
  const login = useCallback(
    async (email: string, password: string) => {
      // Signing in gives the browser's cart to the customer.
      const result = await whileUsingCart(() => loginAction(email, password));
      if (result.success && result.user) {
        sessionRef.current += 1;
        setUser(toUser(result.user));
        identify(result.user.email);
        router.refresh();
      }
      return result;
    },
    [router, identify],
  );

  // Register
  const register = useCallback(
    async (...args: Parameters<typeof registerAction>) => {
      const result = await whileUsingCart(() => registerAction(...args));
      if (result.success && result.user) {
        sessionRef.current += 1;
        setUser(toUser(result.user));
        identify(result.user.email);
        router.refresh();
      }
      return result;
    },
    [router, identify],
  );

  // Logout
  const logout = useCallback(async () => {
    // Signing out drops the browser's carts. On its own across tabs, so no
    // late answer about a cart puts the customer's cart back.
    await whileReplacingCart(() => logoutAction());
    clearCachedCompletedOrders();
    sessionRef.current += 1;
    setUser(null);
    // An analytics script can hold the shopper in memory too. It then takes a
    // full load before the next person on this browser browses anonymously.
    if (await forgetCustomer()) {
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
