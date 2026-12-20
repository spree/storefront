"use client";

import type { Media } from "@spree/sdk";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  type UIEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ProductImage } from "@/components/ui/product-image";
import { cn } from "@/lib/utils";

/** Lazy-loaded lightbox — only pulled into the bundle when a user zooms. */
const LazyMediaLightbox = dynamic(
  () =>
    import("@/components/products/MediaLightbox").then((mod) => ({
      default: mod.MediaLightbox,
    })),
  {
    ssr: false,
    // Plain fullscreen surface so the zoom click gives immediate feedback on
    // slow networks while the chunk downloads.
    loading: () => (
      <div className="fixed inset-0 z-50 bg-background" aria-hidden="true" />
    ),
  },
);

interface MediaGalleryProps {
  images: Media[];
  productName: string;
  activeIndex?: number | null;
  /** Badges laid over the first image, such as the sale badge. */
  overlay?: ReactNode;
}

/** Prefer pre-sized Spree media URLs over the full-resolution original,
 * so the Next.js image optimizer doesn't have to fetch the source file. */
export function getGalleryImageUrl(media: Media | undefined): string | null {
  if (!media) return null;
  return media.xlarge_url || media.large_url || media.original_url || null;
}

export function MediaGallery(props: MediaGalleryProps) {
  // Reset internal state when the parent changes activeIndex by rekeying.
  // Avoids the useEffect-to-sync-prop antipattern.
  return <MediaGalleryInner key={props.activeIndex ?? "default"} {...props} />;
}

function MediaGalleryInner({
  images,
  productName,
  activeIndex,
  overlay,
}: MediaGalleryProps) {
  const t = useTranslations("products");
  const [selectedIndex, setSelectedIndex] = useState(activeIndex ?? 0);
  const [isZoomed, setIsZoomed] = useState(false);

  const galleryLabel = t("galleryLabel");
  const imageCount = images.length;
  const hasMultipleImages = imageCount > 1;
  const safeIndex = imageCount
    ? Math.max(0, Math.min(selectedIndex, imageCount - 1))
    : 0;
  const selectedImage = images[safeIndex];

  const { handleScroll, scrollerRef } = useSnapScroller({
    imageCount,
    imagesKey: images.map((image) => image.id).join("\u0000"),
    onSelect: setSelectedIndex,
    selectedIndex: safeIndex,
  });

  const zoom = (index: number) => {
    setSelectedIndex(index);
    setIsZoomed(true);
  };

  return (
    <section aria-label={galleryLabel} className="relative min-w-0">
      {overlay ? (
        <div
          className={cn(
            "pointer-events-none absolute top-3 left-3 z-10 md:top-4 md:left-4",
            hasMultipleImages && "lg:left-25",
          )}
        >
          {overlay}
        </div>
      ) : null}

      <div className="min-w-0 lg:hidden">
        {hasMultipleImages ? (
          // biome-ignore lint/a11y/useSemanticElements: an ARIA carousel is a group, not a form fieldset
          <div
            aria-label={`${productName}: ${galleryLabel}`}
            aria-roledescription="carousel"
            className="flex min-w-0 max-w-full touch-pan-x snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            onScroll={handleScroll}
            ref={scrollerRef}
            role="group"
          >
            {images.map((image, index) => (
              // biome-ignore lint/a11y/useSemanticElements: an ARIA carousel slide is a group, not a form fieldset
              <div
                aria-label={`${index + 1} / ${imageCount}`}
                aria-roledescription="slide"
                className="w-full shrink-0 snap-center snap-always"
                key={image.id}
                role="group"
              >
                <GalleryImageButton
                  image={image}
                  isCurrent={index === safeIndex}
                  isPriority={index === 0}
                  label={`${productName}: ${galleryLabel} ${index + 1} / ${imageCount}`}
                  onZoom={() => zoom(index)}
                  productName={productName}
                  sizes="100vw"
                />
              </div>
            ))}
          </div>
        ) : (
          <GalleryImageButton
            image={selectedImage}
            label={galleryLabel}
            onZoom={() => zoom(safeIndex)}
            productName={productName}
            sizes="100vw"
          />
        )}

        {hasMultipleImages && (
          <GalleryDots
            ariaLabel={`${productName}: ${galleryLabel} ${safeIndex + 1} / ${imageCount}`}
            className="mt-4"
            imageCount={imageCount}
            selectedIndex={safeIndex}
          />
        )}
      </div>

      {/* Desktop: a strip of square thumbnails at the left choosing the
          large image beside it; the large image opens the lightbox. */}
      <div className="hidden gap-3 lg:flex">
        {hasMultipleImages && (
          <ul className="flex max-h-[calc(100svh-8rem)] w-18 shrink-0 flex-col gap-3 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {images.map((image, index) => (
              <li key={image.id}>
                <button
                  aria-current={index === safeIndex ? "true" : undefined}
                  aria-label={`${productName}: ${galleryLabel} ${index + 1}`}
                  className={cn(
                    "relative block aspect-square w-full overflow-hidden border bg-muted transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-offset-2",
                    index === safeIndex
                      ? "border-foreground"
                      : "border-transparent hover:border-foreground/30",
                  )}
                  onClick={() => setSelectedIndex(index)}
                  type="button"
                >
                  <ProductImage
                    src={image.small_url || getGalleryImageUrl(image)}
                    alt=""
                    fill
                    className="object-cover object-center"
                    sizes="72px"
                    iconClassName="size-5"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="min-w-0 flex-1">
          <GalleryImageButton
            image={selectedImage}
            label={
              hasMultipleImages
                ? `${productName}: ${galleryLabel} ${safeIndex + 1} / ${imageCount}`
                : galleryLabel
            }
            onZoom={() => zoom(safeIndex)}
            productName={productName}
            sizes="(min-width: 1024px) 45vw, 100vw"
          />
        </div>
      </div>

      {isZoomed && selectedImage ? (
        <LazyMediaLightbox
          images={images}
          activeIndex={safeIndex}
          productName={productName}
          onClose={() => setIsZoomed(false)}
          onNavigate={setSelectedIndex}
        />
      ) : null}
    </section>
  );
}

/** Dots under the phone gallery showing which image is on screen. */
function GalleryDots({
  ariaLabel,
  className,
  imageCount,
  selectedIndex,
}: {
  ariaLabel: string;
  className?: string;
  imageCount: number;
  selectedIndex: number;
}) {
  return (
    <div
      aria-label={ariaLabel}
      aria-valuemax={imageCount}
      aria-valuemin={1}
      aria-valuenow={selectedIndex + 1}
      className={cn("flex justify-center gap-2", className)}
      role="progressbar"
    >
      {Array.from({ length: imageCount }, (_, index) => (
        <span
          aria-hidden="true"
          className={cn(
            "size-1.5 rounded-full transition-colors motion-reduce:transition-none",
            index === selectedIndex ? "bg-foreground" : "bg-foreground/20",
          )}
          key={index}
        />
      ))}
    </div>
  );
}

function GalleryImageButton({
  aspectClassName = "aspect-square",
  image,
  isCurrent,
  isPriority = true,
  label,
  onZoom,
  productName,
  sizes,
}: {
  aspectClassName?: string;
  image: Media | undefined;
  isCurrent?: boolean;
  isPriority?: boolean;
  label: string;
  onZoom: () => void;
  productName: string;
  sizes: string;
}) {
  const src = getGalleryImageUrl(image);

  return (
    <button
      aria-current={isCurrent ? "true" : undefined}
      aria-label={label}
      className="relative block w-full max-w-full cursor-zoom-in overflow-hidden bg-muted text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-foreground focus-visible:ring-inset disabled:cursor-default"
      disabled={!src}
      onClick={() => {
        if (src) onZoom();
      }}
      type="button"
    >
      <div className={cn(aspectClassName, "relative overflow-hidden")}>
        <ProductImage
          src={src}
          alt={image?.alt || productName}
          fill
          className="object-cover object-center max-lg:landscape:object-contain"
          fetchPriority={isPriority ? "high" : "auto"}
          loading={isPriority ? "eager" : "lazy"}
          quality={85}
          sizes={sizes}
          iconClassName="size-10"
        />
      </div>
    </button>
  );
}

/** A thin bar showing which of the gallery's images is on screen. */
export function GalleryProgress({
  ariaLabel,
  className,
  imageCount,
  selectedIndex,
}: {
  ariaLabel: string;
  className?: string;
  imageCount: number;
  selectedIndex: number;
}) {
  if (imageCount <= 1) return null;

  return (
    <div
      aria-label={ariaLabel}
      aria-valuemax={imageCount}
      aria-valuemin={1}
      aria-valuenow={selectedIndex + 1}
      className={cn("relative h-0.5 bg-border", className)}
      role="progressbar"
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 bg-foreground transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{
          transform: `translateX(${selectedIndex * 100}%)`,
          width: `${100 / imageCount}%`,
        }}
      />
    </div>
  );
}

/**
 * Keeps a horizontal snap scroller and the selected image in step: scrolling
 * selects the image in view, and selecting an image elsewhere (a variant
 * change, the lightbox) scrolls it into view.
 */
export function useSnapScroller<T extends HTMLElement = HTMLDivElement>({
  imageCount,
  imagesKey,
  onSelect,
  selectedIndex,
}: {
  imageCount: number;
  imagesKey: string;
  onSelect: (index: number) => void;
  selectedIndex: number;
}) {
  const scrollerRef = useRef<T>(null);
  const activeIndexRef = useRef(selectedIndex);
  const imagesKeyRef = useRef(imagesKey);
  const hasAlignedRef = useRef(false);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const imagesChanged = imagesKeyRef.current !== imagesKey;
    const selectionChanged = activeIndexRef.current !== selectedIndex;

    if (
      !scroller ||
      (!imagesChanged && !selectionChanged && hasAlignedRef.current)
    ) {
      return;
    }

    imagesKeyRef.current = imagesKey;
    activeIndexRef.current = selectedIndex;
    hasAlignedRef.current = true;
    scroller.scrollTo?.({
      behavior: "auto",
      left: scroller.clientWidth * selectedIndex,
    });
  }, [imagesKey, selectedIndex]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || typeof ResizeObserver === "undefined") return;

    const resizeObserver = new ResizeObserver(() => {
      scroller.scrollTo?.({
        behavior: "auto",
        left: scroller.clientWidth * activeIndexRef.current,
      });
    });
    resizeObserver.observe(scroller);

    return () => resizeObserver.disconnect();
  }, []);

  const handleScroll = (event: UIEvent<T>) => {
    const { clientWidth, scrollLeft } = event.currentTarget;
    const nextIndex =
      clientWidth <= 0 || imageCount <= 1
        ? 0
        : Math.max(
            0,
            Math.min(imageCount - 1, Math.round(scrollLeft / clientWidth)),
          );

    if (nextIndex === activeIndexRef.current) return;

    activeIndexRef.current = nextIndex;
    onSelect(nextIndex);
  };

  return { handleScroll, scrollerRef };
}
