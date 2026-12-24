"use client";

import { type ReactNode, Suspense, useEffect, useState } from "react";

interface LazyOverlayProps {
  /** Whether the overlay is open, or about to be. */
  needed: boolean;
  /** Closes the overlay. Called for an Escape before its code has arrived. */
  onCancel: () => void;
  /** The overlay, a `lazy()` component. */
  children: ReactNode;
}

/**
 * Renders an overlay that lives in its own chunk, from the first time it is
 * needed and then for good. Nothing loads before that, and the overlay stays
 * mounted afterwards so closing it still animates.
 *
 * The boundary keeps the page in place while the chunk loads: without one the
 * overlay would suspend the page around it, which hides the page and drops
 * focus from the button that was pressed.
 */
export function LazyOverlay({ needed, onCancel, children }: LazyOverlayProps) {
  const [mounted, setMounted] = useState(needed);
  if (needed && !mounted) setMounted(true);
  if (!mounted && !needed) return null;

  return (
    <Suspense fallback={needed ? <CancelOnEscape onCancel={onCancel} /> : null}>
      {children}
    </Suspense>
  );
}

/**
 * Lets Escape call off an overlay that is still loading, which can't listen
 * for the key itself yet. It takes the key for itself, so a dialog around the
 * overlay's button stays open.
 */
function CancelOnEscape({ onCancel }: Pick<LazyOverlayProps, "onCancel">) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.isComposing) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onCancel();
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onCancel]);

  return null;
}
