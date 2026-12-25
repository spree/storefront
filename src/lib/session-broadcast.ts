/**
 * Tells this browser's other tabs when the shopper signs in or out, so each
 * can drop pages it cached for the previous shopper. Independent of Klaviyo,
 * whose own sign-out broadcast only reloads tabs where Klaviyo runs.
 *
 * Uses a BroadcastChannel, or a localStorage `storage` event in browsers
 * without one. Either reaches every other tab of the same origin, and
 * neither reaches the tab that announced.
 */
const SESSION_CHANGED_MESSAGE = "session-changed";
const STORAGE_KEY = "spree-session-changed";
let sessionChannel: BroadcastChannel | undefined;

// One channel posts and listens, because a channel never hears its own messages.
function getSessionChannel(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === "undefined") return undefined;
  sessionChannel ??= new BroadcastChannel("spree-session");
  return sessionChannel;
}

/** Tells this browser's other tabs that the shopper signed in or out. */
export function announceSessionChanged(): void {
  const channel = getSessionChannel();
  if (channel) {
    channel.postMessage(SESSION_CHANGED_MESSAGE);
    return;
  }
  try {
    // A new value each time, so every announcement fires a storage event.
    window.localStorage.setItem(STORAGE_KEY, `${Date.now()}-${Math.random()}`);
  } catch {
    // Storage blocked (private mode, quota): other tabs re-sync on focus.
  }
}

/**
 * Calls `onChange` when another tab of this browser signs in or out.
 *
 * @returns a function that stops listening
 */
export function onSessionChangedElsewhere(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const channel = getSessionChannel();
  if (channel) {
    const onMessage = (event: MessageEvent) => {
      if (event.data === SESSION_CHANGED_MESSAGE) onChange();
    };
    channel.addEventListener("message", onMessage);
    return () => channel.removeEventListener("message", onMessage);
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
