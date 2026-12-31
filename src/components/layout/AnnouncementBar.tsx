"use client";

import { type ReactNode, useEffect, useState } from "react";

const AUTOPLAY_INTERVAL_MS = 5000;

interface AnnouncementBarProps {
  label: string;
  messages: readonly string[];
  /** Shown at the left of the bar from `xl`. */
  start?: ReactNode;
  /** Shown at the right of the bar from `xl`, e.g. the region preferences. */
  aside?: ReactNode;
}

function usePrefersReducedMotion(): boolean | null {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<
    boolean | null
  >(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      setPrefersReducedMotion(false);
      return;
    }
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefersReducedMotion(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  return prefersReducedMotion;
}

/**
 * The thin grey strip above the header. Several messages scroll up one at a
 * time; the first is repeated at the end so the loop never runs backwards.
 */
export function AnnouncementBar({
  label,
  messages,
  start,
  aside,
}: AnnouncementBarProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [transitionEnabled, setTransitionEnabled] = useState(true);
  const rendered = messages.length <= 1 ? messages : [...messages, messages[0]];
  const stepPercent = rendered.length > 0 ? 100 / rendered.length : 0;

  useEffect(() => {
    if (messages.length < 2 || prefersReducedMotion !== false) return;
    const id = window.setInterval(() => {
      setTransitionEnabled(true);
      setActiveIndex((index) => index + 1);
    }, AUTOPLAY_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [messages.length, prefersReducedMotion]);

  // After sliding onto the repeated first message, jump back to the real one
  // without a transition.
  const handleTransitionEnd = () => {
    if (messages.length > 1 && activeIndex === messages.length) {
      setTransitionEnabled(false);
      setActiveIndex(0);
    }
  };

  if (messages.length === 0) return null;

  return (
    <div className="relative h-9 bg-muted text-foreground">
      {/* biome-ignore lint/a11y/useSemanticElements: a carousel is a labelled group, not a fieldset */}
      <div
        aria-label={label}
        aria-roledescription="carousel"
        className="relative flex h-full items-center justify-center overflow-hidden px-12 sm:px-16 xl:px-64"
        role="group"
      >
        <div className="relative h-full w-full overflow-hidden">
          <div
            className={
              transitionEnabled
                ? "flex transform-gpu flex-col transition-transform duration-700 ease-out will-change-transform motion-reduce:transition-none"
                : "flex transform-gpu flex-col will-change-transform"
            }
            onTransitionEnd={handleTransitionEnd}
            onTransitionCancel={handleTransitionEnd}
            style={{
              transform: `translate3d(0, -${activeIndex * stepPercent}%, 0)`,
            }}
          >
            {rendered.map((message, index) => (
              <p
                aria-hidden={index !== activeIndex}
                className="flex h-9 shrink-0 items-center justify-center px-8 text-center text-sm leading-4 font-light"
                key={`announcement-${index}`}
              >
                {message}
              </p>
            ))}
          </div>
        </div>
      </div>
      {start && (
        <div className="absolute inset-y-0 left-8 hidden items-center xl:flex">
          {start}
        </div>
      )}
      {aside && (
        <div className="absolute inset-y-0 right-8 hidden items-center xl:flex">
          {aside}
        </div>
      )}
    </div>
  );
}
