"use client";

import type { DialogOpenChangeDetails } from "@ui-sdk/react/dialog";
import {
  createContext,
  type ReactNode,
  type RefObject,
  use,
  useEffect,
  useRef,
} from "react";

type EscapeHandler = (event: KeyboardEvent) => void;
type OpenChange = (open: boolean, details: DialogOpenChangeDetails) => void;

const EscapeHandlerContext =
  createContext<RefObject<EscapeHandler | null> | null>(null);

/**
 * Keeps Radix's `onEscapeKeyDown` on our dialog contents: the root asks the
 * content's handler before an Escape closes it, and a handler that calls
 * `preventDefault()` keeps it open.
 */
export function useEscapeGuard(onOpenChange: OpenChange | undefined) {
  const handlerRef = useRef<EscapeHandler | null>(null);

  const handleOpenChange: OpenChange = (open, details) => {
    const event = details.event;
    if (
      !open &&
      details.reason === "escape-key" &&
      handlerRef.current &&
      event instanceof KeyboardEvent
    ) {
      // ui-sdk has already called preventDefault() on this Escape, so
      // `defaultPrevented` is always true here: watch the handler's own call.
      let prevented = false;
      event.preventDefault = () => {
        prevented = true;
        KeyboardEvent.prototype.preventDefault.call(event);
      };
      try {
        handlerRef.current(event);
      } finally {
        Reflect.deleteProperty(event, "preventDefault");
      }
      if (prevented) {
        details.cancel();
        return;
      }
    }
    onOpenChange?.(open, details);
  };

  return { handleOpenChange, handlerRef };
}

export function EscapeGuardProvider({
  handlerRef,
  children,
}: {
  handlerRef: RefObject<EscapeHandler | null>;
  children: ReactNode;
}) {
  return (
    <EscapeHandlerContext value={handlerRef}>{children}</EscapeHandlerContext>
  );
}

/** Registers a content's `onEscapeKeyDown` with its root. */
export function useEscapeHandler(handler: EscapeHandler | undefined) {
  const handlerRef = use(EscapeHandlerContext);
  useEffect(() => {
    if (!handlerRef) return;
    handlerRef.current = handler ?? null;
    return () => {
      handlerRef.current = null;
    };
  });
}

/**
 * Maps Radix's `onCloseAutoFocus(event)` to ui-sdk's `finalFocus`: the
 * handler runs as the dialog closes, and focus stays where it put it.
 */
export function closeAutoFocusTarget(
  onCloseAutoFocus: ((event: Event) => void) | undefined,
) {
  if (!onCloseAutoFocus) return undefined;
  return () => {
    const event = new Event("closeautofocus", { cancelable: true });
    const before = document.activeElement;
    onCloseAutoFocus(event);
    const after = document.activeElement;
    if (after instanceof HTMLElement && after !== before) return after;
    return event.defaultPrevented ? null : undefined;
  };
}
