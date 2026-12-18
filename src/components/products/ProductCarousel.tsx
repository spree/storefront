"use client";

import type { CurrencyCode, Product } from "@spree/sdk";
import { useTranslations } from "next-intl";
import {
  Fragment,
  type ReactElement,
  useEffect,
  useRef,
  useState,
} from "react";
import { ProductCard } from "@/components/products/ProductCard";
import { ArrowLeft, ArrowRight } from "@/components/ui/icons";

interface ProductCarouselProps {
  products: Product[];
  basePath: string;
  /** Optional currency used for analytics in each ProductCard. */
  currency?: CurrencyCode;
  /** Analytics list the cards belong to. */
  listId?: string;
  listName?: string;
  /**
   * Fetch the first card's image at high priority. Only the carousel nearest
   * the top of the page should, so several carousels don't compete.
   */
  prioritizeFirst?: boolean;
}

/** Cards on one desktop page of the carousel. */
const DESKTOP_PRODUCTS_PER_PAGE = 4;

const PAGE_BUTTON_CLASS =
  "absolute top-[calc(50%-2.5rem)] z-30 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground";

/**
 * A home page product shelf. From `lg` up it pages through four cards at a
 * time; below that it is a horizontal scroller with a progress indicator.
 * Each layout renders its own cards and the other is `display: none`, so only
 * one set is in the accessibility tree.
 */
export function ProductCarousel({
  products,
  basePath,
  currency,
  listId = "featured-products",
  listName = "Featured Products",
  prioritizeFirst = true,
}: ProductCarouselProps): ReactElement {
  const t = useTranslations("products");

  const renderCard = (product: Product, index: number) => (
    <ProductCard
      product={product}
      basePath={basePath}
      index={index}
      listId={listId}
      listName={listName}
      currency={currency}
      fetchPriority={prioritizeFirst && index === 0 ? "high" : undefined}
    />
  );

  return (
    <div>
      <DesktopCarousel
        products={products}
        renderCard={renderCard}
        previousLabel={t("carouselPrev")}
        nextLabel={t("carouselNext")}
      />
      <MobileCarousel products={products} renderCard={renderCard} />
    </div>
  );
}

interface CarouselLayoutProps {
  products: Product[];
  renderCard: (product: Product, index: number) => ReactElement;
}

function DesktopCarousel({
  products,
  renderCard,
  previousLabel,
  nextLabel,
}: CarouselLayoutProps & { previousLabel: string; nextLabel: string }) {
  const [pageIndex, setPageIndex] = useState(0);
  const pages: Product[][] = [];
  for (
    let start = 0;
    start < products.length;
    start += DESKTOP_PRODUCTS_PER_PAGE
  ) {
    pages.push(products.slice(start, start + DESKTOP_PRODUCTS_PER_PAGE));
  }
  const currentPage = Math.min(pageIndex, Math.max(pages.length - 1, 0));
  const hasPrevious = currentPage > 0;
  const hasNext = currentPage < pages.length - 1;

  return (
    <div className="relative isolate hidden px-8 lg:block">
      <div className="overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-out motion-reduce:transition-none"
          style={{ transform: `translateX(-${currentPage * 100}%)` }}
        >
          {pages.map((page, pageNumber) => (
            <div
              key={pageNumber}
              className="grid min-w-full grid-cols-4 gap-5"
              inert={pageNumber !== currentPage}
            >
              {page.map((product, i) => (
                <Fragment key={product.id}>
                  {renderCard(
                    product,
                    pageNumber * DESKTOP_PRODUCTS_PER_PAGE + i,
                  )}
                </Fragment>
              ))}
            </div>
          ))}
        </div>
      </div>

      {hasPrevious && (
        <button
          type="button"
          aria-label={previousLabel}
          className={`${PAGE_BUTTON_CLASS} left-11`}
          onClick={() => setPageIndex(currentPage - 1)}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </button>
      )}

      {hasNext && (
        <button
          type="button"
          aria-label={nextLabel}
          className={`${PAGE_BUTTON_CLASS} right-11`}
          onClick={() => setPageIndex(currentPage + 1)}
        >
          <ArrowRight aria-hidden="true" className="size-5" />
        </button>
      )}
    </div>
  );
}

function MobileCarousel({ products, renderCard }: CarouselLayoutProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);

  // Sync the progress indicator with the scroller's native scroll position.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    const updateIndicator = () => {
      const indicator = indicatorRef.current;
      const thumb = thumbRef.current;
      if (!indicator || !thumb) return;

      const maxScroll = scroller.scrollWidth - scroller.clientWidth;
      if (maxScroll <= 4) {
        indicator.style.opacity = "0";
        thumb.style.left = "0%";
        thumb.style.width = "100%";
        return;
      }

      const progress = scroller.scrollLeft / maxScroll;
      const thumbWidth = Math.max(
        (scroller.clientWidth / scroller.scrollWidth) * 100,
        20,
      );
      indicator.style.opacity = "1";
      thumb.style.width = `${thumbWidth}%`;
      thumb.style.left = `${progress * (100 - thumbWidth)}%`;
    };

    updateIndicator();
    scroller.addEventListener("scroll", updateIndicator, { passive: true });
    window.addEventListener("resize", updateIndicator);
    return () => {
      scroller.removeEventListener("scroll", updateIndicator);
      window.removeEventListener("resize", updateIndicator);
    };
  }, []);

  return (
    <div className="space-y-6 lg:hidden">
      <div
        ref={scrollerRef}
        className="flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden"
      >
        {products.map((product, index) => (
          <div
            key={product.id}
            className="w-[72vw] max-w-80 shrink-0 snap-start sm:w-[42vw]"
          >
            {renderCard(product, index)}
          </div>
        ))}
      </div>

      {products.length > 1 && (
        <div className="flex justify-center">
          <div
            ref={indicatorRef}
            aria-hidden="true"
            className="relative h-px w-24 overflow-hidden bg-border opacity-0 transition-opacity duration-200 motion-reduce:transition-none"
          >
            <div
              ref={thumbRef}
              className="absolute inset-y-0 bg-foreground transition-[left,width] duration-200 ease-out motion-reduce:transition-none"
              style={{ left: "0%", width: "100%" }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
