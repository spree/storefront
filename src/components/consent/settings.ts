import { useSyncExternalStore } from "react";

/**
 * How often the shopper has asked for the cookie settings since they were last
 * closed; 0 while closed. A small store and not a context, because the footers
 * that open them sit in different trees.
 */
let requests = 0;
let opener: HTMLElement | null = null;
const listeners = new Set<() => void>();

function set(count: number): void {
  requests = count;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Opens the settings, or moves focus back to them when they are open. */
export function openCookieSettings(from: HTMLElement): void {
  opener = from;
  set(requests + 1);
}

/** Closes the settings and gives focus back to the control that opened them. */
export function closeCookieSettings(): void {
  if (requests === 0) return;
  if (opener?.isConnected) opener.focus({ preventScroll: true });
  opener = null;
  set(0);
}

export function useCookieSettingsRequests(): number {
  return useSyncExternalStore(
    subscribe,
    () => requests,
    () => 0,
  );
}
