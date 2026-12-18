"use client";

import type { Media } from "@spree/sdk";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  GalleryProgress,
  getGalleryImageUrl,
  useSnapScroller,
} from "@/components/products/MediaGallery";
import { CloseIcon } from "@/components/ui/close-icon";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

interface MediaLightboxProps {
  images: Media[];
  activeIndex: number;
  productName: string;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

// The icon sets the layout size; a transparent pseudo-element gives the
// control a 44px pointer target without padding. Merge placement classes in
// with cn(): `absolute` must replace this `relative`, which a plain string
// would leave winning.
const ICON_BUTTON_CLASS =
  "relative inline-flex h-fit w-fit shrink-0 cursor-pointer items-center justify-center rounded-none border-0 bg-transparent p-0 text-foreground transition-colors before:absolute before:top-1/2 before:left-1/2 before:h-full before:min-h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&>svg]:pointer-events-none [&>svg]:block [&>svg]:shrink-0";

/**
 * Fullscreen image preview. Lazy-loaded from MediaGallery so its keyboard
 * handlers, navigation UI, and full-size images don't ship in the initial
 * product page bundle.
 *
 * Exposed as a real modal dialog (role="dialog", aria-modal="true") with
 * focus moved to the close button on open and restored on close, and the
 * page behind it locked from scrolling.
 */
export function MediaLightbox({
  images,
  activeIndex,
  productName,
  onClose,
  onNavigate,
}: MediaLightboxProps): React.ReactElement | null {
  const t = useTranslations("products");
  const current = images[activeIndex];
  const src = getGalleryImageUrl(current);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previewLabel = t("openImageZoom");
  const imageCount = images.length;
  const hasPrevious = activeIndex > 0;
  const hasNext = activeIndex < imageCount - 1;

  const { handleScroll, scrollerRef } = useSnapScroller<HTMLElement>({
    imageCount,
    imagesKey: images.map((image) => image.id).join("\u0000"),
    onSelect: onNavigate,
    selectedIndex: activeIndex,
  });

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && hasPrevious) {
        e.preventDefault();
        onNavigate(activeIndex - 1);
      }
      if (e.key === "ArrowRight" && hasNext) {
        e.preventDefault();
        onNavigate(activeIndex + 1);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, onNavigate, activeIndex, hasPrevious, hasNext]);

  // Focus management: capture the previously focused element when the
  // lightbox mounts, move focus into the dialog, then restore it on
  // unmount so keyboard users return to the element that opened it.
  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();
    return () => {
      previouslyFocused?.focus?.();
    };
  }, []);

  useLayoutEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  if (!src) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={previewLabel}
      className="fixed inset-0 z-50 h-dvh w-screen overflow-hidden bg-background text-foreground"
    >
      <button
        ref={closeButtonRef}
        type="button"
        className={cn(
          ICON_BUTTON_CLASS,
          "absolute top-[max(1rem,env(safe-area-inset-top))] right-4 z-30 sm:right-6",
        )}
        onClick={onClose}
        aria-label={t("lightboxClose")}
      >
        <CloseIcon className="size-4" />
      </button>

      {/* Mobile: swipe between full-height images. */}
      <div className="relative h-full w-full lg:hidden">
        <section
          aria-label={previewLabel}
          aria-roledescription="carousel"
          className="flex h-full w-full touch-pan-x snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          onScroll={handleScroll}
          ref={scrollerRef}
        >
          {images.map((image, index) => {
            const imageSrc = getGalleryImageUrl(image);
            return (
              // biome-ignore lint/a11y/useSemanticElements: an ARIA carousel slide is a group, not a form fieldset
              <div
                aria-current={index === activeIndex ? "true" : undefined}
                aria-label={`${image.alt || productName} ${index + 1} / ${imageCount}`}
                aria-roledescription="slide"
                className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center px-4 pt-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))] pb-[max(3.5rem,calc(env(safe-area-inset-bottom)+2.5rem))] sm:px-8"
                key={image.id}
                role="group"
              >
                {imageSrc ? (
                  <div className="relative h-full w-full">
                    <Image
                      src={imageSrc}
                      alt={image.alt || productName}
                      fill
                      className="object-contain select-none"
                      draggable={false}
                      loading={index === activeIndex ? "eager" : "lazy"}
                      sizes="100vw"
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </section>

        <GalleryProgress
          ariaLabel={`${previewLabel}: ${activeIndex + 1} / ${imageCount}`}
          className="absolute right-4 bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-4 sm:right-8 sm:left-8"
          imageCount={imageCount}
          selectedIndex={activeIndex}
        />
      </div>

      {/* Desktop: one image with arrows beside it. */}
      <div className="hidden h-full w-full items-center justify-center px-24 py-14 lg:flex">
        <figure className="flex max-h-full min-h-0 max-w-full flex-col items-center gap-3">
          {/* A fixed box the image fills, so every image shows at the same
              size whatever its own pixel dimensions. */}
          <div className="relative h-[calc(100dvh-7rem)] w-[min(68vw,48rem)]">
            {hasPrevious ? (
              <button
                type="button"
                className={cn(
                  ICON_BUTTON_CLASS,
                  "absolute top-1/2 right-full z-10 mr-8 -translate-y-1/2",
                )}
                onClick={() => onNavigate(activeIndex - 1)}
                aria-label={t("lightboxPrev")}
              >
                <ChevronLeft aria-hidden="true" className="size-6" />
              </button>
            ) : null}

            <Image
              key={current?.id}
              src={src}
              alt={current?.alt || productName}
              fill
              className="object-contain select-none"
              draggable={false}
              sizes="(min-width: 1024px) 48rem, 100vw"
            />

            {hasNext ? (
              <button
                type="button"
                className={cn(
                  ICON_BUTTON_CLASS,
                  "absolute top-1/2 left-full z-10 ml-8 -translate-y-1/2",
                )}
                onClick={() => onNavigate(activeIndex + 1)}
                aria-label={t("lightboxNext")}
              >
                <ChevronRight aria-hidden="true" className="size-6" />
              </button>
            ) : null}
          </div>

          <div
            aria-hidden={imageCount > 1 ? undefined : "true"}
            className="h-0.5 w-72 shrink-0"
          >
            <GalleryProgress
              ariaLabel={`${previewLabel}: ${activeIndex + 1} / ${imageCount}`}
              className="w-full"
              imageCount={imageCount}
              selectedIndex={activeIndex}
            />
          </div>
        </figure>
      </div>
    </div>
  );
}
