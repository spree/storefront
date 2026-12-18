import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: {
    user: { id: "user-1", email: "ada@example.com" } as {
      id: string;
      email: string;
    } | null,
    loading: false,
  },
  getWishlistEntries: vi.fn(),
  addToWishlist: vi.fn(),
  removeFromWishlist: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mocks.auth,
}));
vi.mock("@/lib/data/wishlists", () => ({
  getWishlistEntries: mocks.getWishlistEntries,
  addToWishlist: mocks.addToWishlist,
  removeFromWishlist: mocks.removeFromWishlist,
}));

import { useWishlist, WishlistProvider } from "@/contexts/WishlistContext";

const wrapper = ({ children }: { children: ReactNode }) => (
  <WishlistProvider>{children}</WishlistProvider>
);

const saved = { id: "wi_1", productId: "prod_1", variantId: "variant_1" };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("WishlistContext", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.user = { id: "user-1", email: "ada@example.com" };
    mocks.auth.loading = false;
    mocks.getWishlistEntries.mockResolvedValue([saved]);
  });

  it("loads the signed-in customer's saved items", async () => {
    const { result } = renderHook(() => useWishlist(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.count).toBe(1);
    expect(result.current.isSaved("prod_1", "variant_1")).toBe(true);
    // Another variant of a saved product still reads as saved.
    expect(result.current.isSaved("prod_1", "variant_2")).toBe(true);
    expect(result.current.isSaved("prod_2", "variant_3")).toBe(false);
  });

  it("stays unloaded when the wishlist cannot be read", async () => {
    mocks.getWishlistEntries.mockResolvedValue(null);
    const { result } = renderHook(() => useWishlist(), { wrapper });

    await waitFor(() => expect(mocks.getWishlistEntries).toHaveBeenCalled());
    expect(result.current.loading).toBe(true);
    expect(result.current.count).toBe(0);
  });

  it("knows nothing for a guest and asks nothing of the server", async () => {
    mocks.auth.user = null;
    const { result } = renderHook(() => useWishlist(), { wrapper });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.count).toBe(0);
    expect(mocks.getWishlistEntries).not.toHaveBeenCalled();
  });

  it("shows a save at once and keeps it when the server agrees", async () => {
    const add = deferred<unknown>();
    mocks.addToWishlist.mockReturnValue(add.promise);
    const { result } = renderHook(() => useWishlist(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => result.current.toggle("prod_2", "variant_2"));
    await waitFor(() =>
      expect(result.current.isSaved("prod_2", "variant_2")).toBe(true),
    );
    expect(result.current.count).toBe(2);
    expect(mocks.addToWishlist).toHaveBeenCalledWith("variant_2");

    await act(async () => {
      add.resolve({
        success: true,
        item: { id: "wi_2", productId: "prod_2", variantId: "variant_2" },
      });
    });
    expect(result.current.isSaved("prod_2", "variant_2")).toBe(true);
    expect(result.current.entries.map((entry) => entry.id)).toEqual([
      "wi_1",
      "wi_2",
    ]);
  });

  it("rolls a save back and says so when the server refuses", async () => {
    mocks.addToWishlist.mockResolvedValue({ success: false, error: "no" });
    const { result } = renderHook(() => useWishlist(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => result.current.toggle("prod_2", "variant_2"));

    await waitFor(() =>
      expect(result.current.isSaved("prod_2", "variant_2")).toBe(false),
    );
    expect(mocks.toastError).toHaveBeenCalledWith("updateFailed");
  });

  it("removes a saved item when toggled again", async () => {
    mocks.removeFromWishlist.mockResolvedValue({ success: true });
    const { result } = renderHook(() => useWishlist(), { wrapper });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => result.current.toggle("prod_1", "variant_1"));

    expect(mocks.removeFromWishlist).toHaveBeenCalledWith("wi_1");
    await waitFor(() => expect(result.current.count).toBe(0));
  });
});
