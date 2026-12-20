"use client";

import { useTranslations } from "next-intl";
import {
  createContext,
  type ReactNode,
  startTransition,
  useContext,
  useEffect,
  useOptimistic,
  useState,
} from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import {
  addToWishlist,
  getWishlistEntries,
  removeFromWishlist,
  type WishlistEntry,
} from "@/lib/data/wishlists";

/** Marks an item that is still being saved and has no server id yet. */
const PENDING_PREFIX = "pending:";

type OptimisticChange =
  | { kind: "add"; entry: WishlistEntry }
  | { kind: "remove"; id: string };

interface WishlistContextValue {
  /** Saved items, including changes still on their way to the server. */
  entries: WishlistEntry[];
  count: number;
  /** True until the signed-in customer's wishlist has loaded. */
  loading: boolean;
  isSaved: (productId: string, variantId?: string) => boolean;
  /** Saves the item, or removes it when it is saved. Signed-in customers only. */
  toggle: (productId: string, variantId: string) => void;
  /** Removes a saved item by its wishlist item id. */
  remove: (itemId: string) => void;
}

const WishlistContext = createContext<WishlistContextValue | undefined>(
  undefined,
);

function findEntry(
  entries: WishlistEntry[],
  productId: string,
  variantId?: string,
): WishlistEntry | undefined {
  return (
    (variantId
      ? entries.find((entry) => entry.variantId === variantId)
      : undefined) ?? entries.find((entry) => entry.productId === productId)
  );
}

function applyChange(
  entries: WishlistEntry[],
  change: OptimisticChange,
): WishlistEntry[] {
  return change.kind === "add"
    ? [...entries, change.entry]
    : entries.filter((entry) => entry.id !== change.id);
}

/**
 * The signed-in customer's wishlist: which products are saved and how many.
 * Saving and removing show at once and roll back when the Store API refuses.
 */
export function WishlistProvider({ children }: { children: ReactNode }) {
  const t = useTranslations("wishlist");
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id ?? null;
  const [entries, setEntries] = useState<WishlistEntry[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [optimisticEntries, applyOptimistic] = useOptimistic(
    entries,
    applyChange,
  );

  // Load the wishlist of whoever is signed in, and forget it on sign-out.
  useEffect(() => {
    if (authLoading) return;
    if (!userId) {
      setEntries([]);
      setLoadedFor(null);
      return;
    }
    let cancelled = false;
    // A failed read leaves the wishlist unloaded rather than empty, so the
    // wishlist page keeps the items it rendered instead of reading "empty".
    getWishlistEntries()
      .then((loaded) => {
        if (cancelled || loaded === null) return;
        setEntries(loaded);
        setLoadedFor(userId);
      })
      .catch((error: unknown) => {
        console.error("Failed to load the wishlist", error);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, userId]);

  const remove = (itemId: string) => {
    if (itemId.startsWith(PENDING_PREFIX)) return;
    startTransition(async () => {
      applyOptimistic({ kind: "remove", id: itemId });
      const result = await removeFromWishlist(itemId);
      if (!result.success) {
        toast.error(t("updateFailed"));
        return;
      }
      startTransition(() => {
        setEntries((current) => current.filter((entry) => entry.id !== itemId));
      });
    });
  };

  const toggle = (productId: string, variantId: string) => {
    if (!userId) return;
    const saved = findEntry(optimisticEntries, productId, variantId);
    if (saved) {
      remove(saved.id);
      return;
    }
    startTransition(async () => {
      applyOptimistic({
        kind: "add",
        entry: { id: `${PENDING_PREFIX}${variantId}`, productId, variantId },
      });
      const result = await addToWishlist(variantId);
      if (!result.success) {
        toast.error(t("updateFailed"));
        return;
      }
      startTransition(() => {
        setEntries((current) => [
          ...current.filter((entry) => entry.id !== result.item.id),
          result.item,
        ]);
      });
    });
  };

  const value: WishlistContextValue = {
    entries: optimisticEntries,
    count: optimisticEntries.length,
    loading: authLoading || (userId !== null && loadedFor !== userId),
    isSaved: (productId, variantId) =>
      findEntry(optimisticEntries, productId, variantId) !== undefined,
    toggle,
    remove,
  };

  return (
    <WishlistContext.Provider value={value}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const context = useContext(WishlistContext);
  if (context === undefined) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return context;
}
