"use client";

import {
  Component,
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useEffectEvent,
  useState,
} from "react";

interface LazyOverlayProps<P> {
  /** Imports the overlay's component. */
  load: () => Promise<ComponentType<P>>;
  /** Whether the overlay is open. */
  open: boolean;
  /** Mounts the overlay closed, for when it is about to open. */
  preload?: boolean;
  /**
   * Closes the overlay. Called when Escape is pressed before its code has
   * arrived, and when the code fails to arrive.
   */
  onCancel: () => void;
  /** Renders the overlay, given its loaded component. */
  children: (Overlay: ComponentType<P>) => ReactNode;
}

/** Starts downloading an overlay's code. Opening it retries a failure. */
export function preloadOverlay(load: () => Promise<unknown>): void {
  load().catch(() => undefined);
}

/**
 * Renders an overlay that lives in its own chunk, from the first time it is
 * needed and then for good. Nothing loads before that, and the overlay stays
 * mounted afterwards so closing it still animates.
 *
 * The page stays in place whatever happens to the chunk. While it loads, the
 * boundary keeps the overlay from suspending the page around it, which would
 * hide the page and drop focus from the button that was pressed. If it fails
 * to load, the overlay closes, and opening it again retries.
 */
export function LazyOverlay<P>({
  load,
  open,
  preload = false,
  onCancel,
  children,
}: LazyOverlayProps<P>) {
  const request = open ? "open" : preload ? "preload" : "none";
  const [lastRequest, setLastRequest] = useState(request);
  const [status, setStatus] = useState<"idle" | "mounted" | "failed">(
    request === "none" ? "idle" : "mounted",
  );
  // `lazy` remembers a failed import for good, so a retry needs a new one.
  const [Overlay, setOverlay] = useState(() => lazyComponent(load));
  // Keys the error boundary, which also holds on to a failure.
  const [failures, setFailures] = useState(0);

  if (request !== lastRequest) {
    setLastRequest(request);
    if (status !== "mounted") {
      setStatus(request === "none" ? "idle" : "mounted");
    }
  }

  if (status !== "mounted") return null;

  const handleLoadError = (): void => {
    setOverlay(() => lazyComponent(load));
    setFailures((count) => count + 1);
    setStatus("failed");
    if (open) onCancel();
  };

  return (
    <LoadErrorBoundary key={failures} onLoadError={handleLoadError}>
      <Suspense fallback={open ? <CancelOnEscape onCancel={onCancel} /> : null}>
        {children(Overlay)}
      </Suspense>
    </LoadErrorBoundary>
  );
}

class OverlayLoadError extends Error {}

function lazyComponent<P>(
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> {
  return lazy(() =>
    load().then(
      (component) => ({ default: component }),
      (cause) => {
        throw new OverlayLoadError("An overlay failed to load", { cause });
      },
    ),
  ) as unknown as ComponentType<P>;
}

interface LoadErrorBoundaryProps {
  onLoadError: () => void;
  children: ReactNode;
}

/** Catches a failed download. An error from the overlay itself passes on. */
class LoadErrorBoundary extends Component<
  LoadErrorBoundaryProps,
  { error: unknown }
> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    if (error instanceof OverlayLoadError) this.props.onLoadError();
  }

  render() {
    const { error } = this.state;
    if (error === null) return this.props.children;
    if (error instanceof OverlayLoadError) return null;
    throw error;
  }
}

interface PendingOpen {
  /** What had focus when the overlay was asked for. */
  opener: Element | null;
  cancel: () => void;
}

/** The open overlays whose code is still loading, oldest first. */
const pendingOpens: PendingOpen[] = [];

function handlePendingKeyDown(event: KeyboardEvent): void {
  const newest = pendingOpens.at(-1);
  if (!newest || event.key !== "Escape" || event.isComposing) return;
  if (document.activeElement === newest.opener) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  newest.cancel();
}

/**
 * Lets Escape call off an overlay that is still loading, which can't listen
 * for the key itself yet. With several loading, it calls off the newest. While
 * focus is where it was when the overlay was asked for, it takes the key for
 * itself, so a dialog around the overlay's button stays open. Once focus has
 * moved, the key also reaches whatever the shopper opened since.
 */
function CancelOnEscape({ onCancel }: { onCancel: () => void }) {
  const [opener] = useState(() => document.activeElement);
  const cancel = useEffectEvent(onCancel);

  useEffect(() => {
    const pending: PendingOpen = { opener, cancel: () => cancel() };
    pendingOpens.push(pending);
    // Adding the same listener again does nothing.
    window.addEventListener("keydown", handlePendingKeyDown, true);
    return () => {
      pendingOpens.splice(pendingOpens.indexOf(pending), 1);
      if (pendingOpens.length === 0) {
        window.removeEventListener("keydown", handlePendingKeyDown, true);
      }
    };
  }, [opener]);

  return null;
}
