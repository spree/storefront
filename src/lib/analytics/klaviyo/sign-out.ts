import { onsiteScript } from "./onsite";

const KLAVIYO_IDENTITY_COOKIE = "__kla_id";

/**
 * Drops the shopper Klaviyo remembers, so the next person on this browser
 * browses anonymously. Klaviyo's script has no reset: the identity lives in
 * its cookie, set on this host or a parent domain, and in memory until the
 * page reloads. Every open tab holds it, so the other tabs are told to reload.
 *
 * @returns whether there was an identity to drop, or calls still queued for
 * Klaviyo's script (such as a sign-in's identify), so the caller reloads.
 */
export async function forgetKlaviyo(): Promise<boolean> {
  if (typeof document === "undefined") return false;
  signOutChannel()?.postMessage(SIGN_OUT_MESSAGE);
  const present = document.cookie
    .split("; ")
    .some((cookie) => cookie.startsWith(`${KLAVIYO_IDENTITY_COOKIE}=`));
  if (!present) return klaviyoQueueLength() > 0;

  const labels = window.location.hostname.split(".");
  const domains = labels.map((_, index) => labels.slice(index).join("."));
  await Promise.allSettled(
    [undefined, ...domains].map((domain) => expireCookie(domain)),
  );
  return true;
}

/**
 * Reloads this tab when another tab signs out, because Klaviyo still holds
 * the signed-out shopper in this tab's memory.
 *
 * @returns a function that stops listening
 */
export function reloadOnKlaviyoSignOut(): () => void {
  const channel = signOutChannel();
  if (!channel) return () => {};
  const onMessage = (event: MessageEvent) => {
    if (event.data === SIGN_OUT_MESSAGE && onsiteScript())
      window.location.reload();
  };
  channel.addEventListener("message", onMessage);
  return () => channel.removeEventListener("message", onMessage);
}

const SIGN_OUT_MESSAGE = "forget";
let sharedChannel: BroadcastChannel | undefined;

// One channel posts and listens, because a channel never hears its own messages.
function signOutChannel(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === "undefined") return undefined;
  sharedChannel ??= new BroadcastChannel("klaviyo-sign-out");
  return sharedChannel;
}

// Klaviyo's loader holds calls here until its script loads and drains it.
function klaviyoQueueLength(): number {
  const queue = (window as unknown as { _klOnsite?: unknown[] })._klOnsite;
  return Array.isArray(queue) ? queue.length : 0;
}

async function expireCookie(domain: string | undefined): Promise<void> {
  if ("cookieStore" in window && window.cookieStore) {
    await window.cookieStore.delete({
      name: KLAVIYO_IDENTITY_COOKIE,
      path: "/",
      ...(domain && { domain }),
    });
    return;
  }
  const scope = domain ? `; domain=${domain}` : "";
  // biome-ignore lint/suspicious/noDocumentCookie: fallback for browsers without Cookie Store API
  document.cookie = `${KLAVIYO_IDENTITY_COOKIE}=; Max-Age=0; path=/${scope}`;
}
