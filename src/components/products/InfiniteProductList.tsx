"use client";

import type {
  CurrencyCode,
  PaginatedResponse,
  Product,
  ProductListParams,
} from "@spree/sdk";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState, useTransition } from "react";
import { ProductCard } from "@/components/products/ProductCard";
import { ProductCardSkeleton } from "@/components/products/ProductCardSkeleton";
import { PRODUCT_GRID_CLASS_NAME } from "@/components/products/ProductGrid";
import { Loader2 } from "@/components/ui/icons";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import type { ReadForCompany } from "@/lib/data/buyer-reads";

interface InfiniteProductListProps {
  initialProducts: Product[];
  initialPage: number;
  totalPages: number;
  /** Total matching products, shown as "Showing X of Y products". */
  totalCount?: number;
  /**
   * SDK list params describing the current filter/sort/query state,
   * including the `limit` that the next-page fetch should reuse.
   */
  listParams: ProductListParams;
  /**
   * Server action fetching one page of products. Already bound to any
   * fixed context (e.g. categoryId) on the server before being passed.
   */
  fetchPage: (
    params: ProductListParams,
  ) => Promise<PaginatedResponse<Product> & ReadForCompany>;
  /** The company the initial products are for. */
  forCompany?: string;
  basePath: string;
  categoryId?: string;
  listId?: string;
  listName?: string;
  currency?: CurrencyCode;
  /** Whether cards carry the wishlist heart. */
  showWishlist?: boolean;
}

/**
 * Infinite-scroll product list. Hydrates with the server-rendered first
 * page already passed in, then fetches subsequent pages via the provided
 * server action as the shopper scrolls towards them.
 *
 * While more remain, the grid ends with placeholder cards for the next page,
 * and the loaded products take their places. Appending the page below what is
 * on screen instead would push the count and the site footer down under the
 * shopper's eyes, which counts as layout shift, as scrolling is not input.
 *
 * State belongs to this component, not to the URL — infinite scroll is
 * inherently ephemeral "what you've scrolled through" state. Filter / sort
 * changes unmount this component (via the Suspense boundary keyed on the
 * listing state) and remount it with a fresh initial page, which matches
 * user expectations.
 */
export function InfiniteProductList({
  initialProducts,
  initialPage,
  totalPages,
  totalCount,
  listParams,
  fetchPage,
  forCompany,
  basePath,
  categoryId,
  listId,
  listName,
  currency,
}: InfiniteProductListProps) {
  const t = useTranslations("products");
  const { refreshUser } = useAuth();
  const { refreshCart } = useCart();
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [currentPage, setCurrentPage] = useState(initialPage);
  // knownPages = the total page count observed from the most recent fetch.
  // hasMore / exhausted state is derived from currentPage < knownPages rather
  // than being mirrored in its own useState, per the "derive during render"
  // rule. Combined with hasError below, this cleanly separates "nothing
  // left to load" from "a load attempt failed".
  const [knownPages, setKnownPages] = useState(totalPages);
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  // Pure pagination state — "are there more pages the server told us
  // about". Error state is tracked separately so a fetch failure
  // doesn't get misinterpreted as "exhausted".
  const hasMore = currentPage < knownPages;

  // Refs mirror the values loadNextPage needs to read without forcing the
  // IntersectionObserver effect to re-subscribe on every state change.
  const currentPageRef = useRef(currentPage);
  currentPageRef.current = currentPage;
  const knownPagesRef = useRef(knownPages);
  knownPagesRef.current = knownPages;
  const hasErrorRef = useRef(hasError);
  hasErrorRef.current = hasError;
  const isLoadingRef = useRef(false);

  const loadNextPage = useCallback(() => {
    if (isLoadingRef.current || hasErrorRef.current) return;
    const nextPage = currentPageRef.current + 1;
    if (nextPage > knownPagesRef.current) return;
    isLoadingRef.current = true;

    startTransition(async () => {
      try {
        const params = { ...listParams, page: nextPage };
        // A store that requires sign-in refuses a customer whose session
        // expired while they browsed. Renew it and ask once more.
        const response = await fetchPage(params).catch(async () => {
          await refreshUser();
          return fetchPage(params);
        });
        // Spree stopped taking the company, or another tab chose another one.
        // Two buyers' prices must not stand side by side, so this list ends
        // here. Reading the cart drops a refused choice, and the page then
        // starts a new list for whoever the customer buys for now.
        if (response.forCompany !== forCompany) {
          setHasError(true);
          await refreshCart();
          router.refresh();
          return;
        }
        setProducts((prev) => {
          const existing = new Set(prev.map((p) => p.id));
          // Track IDs as they are appended, including duplicates within this page.
          const appended = response.data.filter((p) => {
            if (existing.has(p.id)) return false;
            existing.add(p.id);
            return true;
          });
          return [...prev, ...appended];
        });
        setCurrentPage(nextPage);
        setKnownPages(response.meta.pages);
      } catch (error) {
        // Flip the error flag so the IntersectionObserver gate
        // (hasErrorRef) stops re-triggering loadNextPage in a hot
        // loop while the sentinel stays in view, and the render hides
        // the "no more products" message. The user can change filters
        // (which remounts this island) or refresh to try again.
        console.error("InfiniteProductList: failed to load next page", error);
        setHasError(true);
      } finally {
        isLoadingRef.current = false;
      }
    });
  }, [fetchPage, forCompany, listParams, refreshCart, refreshUser, router]);

  const pageSize = listParams.limit ?? initialProducts.length;
  const remaining =
    totalCount === undefined ? pageSize : totalCount - products.length;
  // At least one while more pages remain: the first placeholder is what
  // triggers the next load, so a count that runs out before the pages do
  // (the catalog grew since the first page) must not stop the list.
  const placeholderCount =
    hasMore && !hasError ? Math.max(1, Math.min(pageSize, remaining)) : 0;

  // Watches the first placeholder, well before it scrolls into view, so the
  // page usually lands before the shopper reaches it. Placeholders are keyed by
  // page, so each page observes a fresh node and a placeholder still in range
  // after a load starts the next one. Kept ones would also move down past the
  // products that arrive, which counts as layout shift.
  const observePlaceholder = (node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadNextPage();
      },
      { rootMargin: "1000px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  };

  return (
    <>
      <div className={PRODUCT_GRID_CLASS_NAME}>
        {products.map((product, index) => (
          <ProductCard
            key={product.id}
            product={product}
            basePath={basePath}
            categoryId={categoryId}
            index={index}
            listId={listId}
            listName={listName}
            fetchPriority={index < 3 ? "high" : undefined}
            currency={currency}
            variant="listing"
          />
        ))}
        {Array.from({ length: placeholderCount }, (_, index) => (
          <ProductCardSkeleton
            key={`placeholder-${currentPage}-${index}`}
            ref={index === 0 ? observePlaceholder : undefined}
          />
        ))}
      </div>

      <footer className="space-y-6 pt-12 pb-8">
        {totalCount !== undefined && products.length > 0 && (
          <p className="text-center text-sm text-muted-foreground">
            {t("showingProducts", {
              shown: Math.min(products.length, totalCount),
              total: totalCount,
            })}
          </p>
        )}
        <div className="flex min-h-10 items-center justify-center">
          {isPending && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <Loader2
                aria-hidden="true"
                className="h-4 w-4 animate-spin motion-reduce:animate-none"
              />
              {t("loadingMore")}
            </p>
          )}
          {!isPending &&
            !hasError &&
            !hasMore &&
            products.length > 0 &&
            totalCount === undefined && (
              <p className="text-sm text-muted-foreground">
                {t("noMoreProducts")}
              </p>
            )}
        </div>
      </footer>
    </>
  );
}
