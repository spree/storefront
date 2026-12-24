import { useEffect, useState } from "react";

/**
 * The `open` to give ui-sdk inside an overlay that `LazyOverlay` renders: false on its first render,
 * then `open`. ui-sdk remembers what had focus, moves focus in and gives it
 * back only when it sees the overlay open, and a chunk that loads on the click
 * would otherwise mount one that is open already.
 */
export function useOpenOnceMounted(open: boolean): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return open && ready;
}
