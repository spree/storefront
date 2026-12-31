import type { Product } from "@spree/sdk";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InfiniteProductList } from "./InfiniteProductList";

let intersect: (() => void) | undefined;

const refreshUser = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ refreshUser }),
}));

const refreshCart = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/contexts/CartContext", () => ({
  useCart: () => ({ refreshCart }),
}));

const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/components/products/ProductCard", () => ({
  ProductCard: ({ product }: { product: Product }) => (
    <div data-testid="product-card">{product.id}</div>
  ),
}));

const product = (id: string) => ({ id }) as Product;
const visibleIds = () =>
  screen.getAllByTestId("product-card").map((node) => node.textContent);

beforeEach(() => {
  intersect = undefined;

  class MockIntersectionObserver {
    constructor(callback: IntersectionObserverCallback) {
      intersect = () =>
        callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
    }
    observe() {}
    disconnect() {}
    unobserve() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("InfiniteProductList", () => {
  it("deduplicates IDs already rendered and repeated within the fetched page", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      data: [product("one"), product("two"), product("two"), product("three")],
      meta: { pages: 2 },
    });

    render(
      <InfiniteProductList
        initialProducts={[product("one")]}
        initialPage={1}
        totalPages={2}
        listParams={{ limit: 12 }}
        fetchPage={fetchPage}
        basePath="/us/en"
      />,
    );

    await act(async () => {
      intersect?.();
    });

    await waitFor(() => {
      expect(visibleIds()).toEqual(["one", "two", "three"]);
    });
    expect(fetchPage).toHaveBeenCalledTimes(1);
    expect(fetchPage).toHaveBeenCalledWith({ limit: 12, page: 2 });
  });

  it("renews an expired session and asks once more", async () => {
    const fetchPage = vi
      .fn()
      .mockRejectedValueOnce(new Error("Authentication required"))
      .mockResolvedValue({ data: [product("two")], meta: { pages: 2 } });

    render(
      <InfiniteProductList
        initialProducts={[product("one")]}
        initialPage={1}
        totalPages={2}
        listParams={{ limit: 12 }}
        fetchPage={fetchPage}
        basePath="/us/en"
      />,
    );
    await act(async () => {
      intersect?.();
    });

    await waitFor(() => {
      expect(visibleIds()).toEqual(["one", "two"]);
    });
    expect(refreshUser).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["another company", "comp_2"],
    ["no company", undefined],
  ])("starts over when a page answers for %s", async (_, forCompany) => {
    refreshCart.mockClear();
    router.refresh.mockClear();
    const fetchPage = vi.fn().mockResolvedValue({
      data: [product("two")],
      meta: { pages: 3 },
      forCompany,
    });
    render(
      <InfiniteProductList
        initialProducts={[product("one")]}
        initialPage={1}
        totalPages={3}
        listParams={{ limit: 12 }}
        fetchPage={fetchPage}
        forCompany="comp_1"
        basePath="/us/en"
      />,
    );
    await act(async () => {
      intersect?.();
    });

    await waitFor(() => expect(router.refresh).toHaveBeenCalledOnce());
    // The refused choice is dropped before the page is read again.
    expect(refreshCart.mock.invocationCallOrder[0]).toBeLessThan(
      router.refresh.mock.invocationCallOrder[0],
    );
    expect(visibleIds()).toEqual(["one"]);
    await act(async () => {
      intersect?.();
    });
    expect(fetchPage).toHaveBeenCalledOnce();
  });

  it("does not request a page beyond the last one when the sentinel intersects again", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      data: [product("two"), product("two")],
      meta: { pages: 2 },
    });

    render(
      <InfiniteProductList
        initialProducts={[product("one")]}
        initialPage={1}
        totalPages={2}
        listParams={{ limit: 12 }}
        fetchPage={fetchPage}
        basePath="/us/en"
      />,
    );

    await act(async () => {
      intersect?.();
    });
    await waitFor(() => {
      expect(visibleIds()).toEqual(["one", "two"]);
    });

    await act(async () => {
      intersect?.();
    });
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("holds the next page's place with placeholders until it loads", async () => {
    const fetchPage = vi.fn().mockResolvedValue({
      data: [product("two"), product("three")],
      meta: { pages: 2 },
    });

    const { container } = render(
      <InfiniteProductList
        initialProducts={[product("one")]}
        initialPage={1}
        totalPages={2}
        totalCount={3}
        listParams={{ limit: 12 }}
        fetchPage={fetchPage}
        basePath="/us/en"
      />,
    );

    // Only as many as remain, not a whole page.
    const placeholders = () =>
      container.querySelectorAll('[aria-hidden="true"].min-w-0');
    expect(placeholders()).toHaveLength(2);

    await act(async () => {
      intersect?.();
    });

    await waitFor(() => {
      expect(visibleIds()).toEqual(["one", "two", "three"]);
    });
    expect(placeholders()).toHaveLength(0);
  });
});
