import { useEffect, useState } from "react";

/**
 * Whether to render an overlay that lives in its own chunk: from the first
 * time it is needed, and then for good. Nothing loads before that, and the
 * overlay stays mounted afterwards so closing it still animates.
 *
 * Give its `dynamic()` a `loading`, even one that renders nothing. Without one
 * the overlay suspends the page around it while it loads, which hides the page
 * and drops focus from the button that was pressed.
 */
export function useOverlayMounted(needed: boolean): boolean {
  const [mounted, setMounted] = useState(needed);
  if (needed && !mounted) setMounted(true);
  return mounted || needed;
}

/**
 * The `open` to give ui-sdk inside such an overlay: false on its first render,
 * then `open`. ui-sdk remembers what had focus, moves focus in and gives it
 * back only when it sees the overlay open, and a chunk that loads on the click
 * would otherwise mount one that is open already.
 */
export function useOpenOnceMounted(open: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return open && ready;
}
