import { expireCookies } from "../cookies";
import { onsiteScript } from "./onsite";

/** `__kle_id` is Klaviyo's First-party ID, which can restore `__kla_id`. */
const KLAVIYO_IDENTITY_COOKIES = ["__kla_id", "__kle_id"];

/**
 * Expires the cookies that identify the shopper to Klaviyo.
 *
 * @returns whether there were any
 */
export function dropKlaviyoIdentity(): Promise<boolean> {
  return expireCookies((name) => KLAVIYO_IDENTITY_COOKIES.includes(name));
}

/**
 * Where Klaviyo keeps an anonymous shopper's events until it can identify them
 * and send the events to their profile.
 */
const KLAVIYO_EVENT_BACKLOG = "kl-post-identification-sync";

/** Removes the events Klaviyo holds back in this browser. */
export function dropKlaviyoBacklog(): void {
  try {
    localStorage.removeItem(KLAVIYO_EVENT_BACKLOG);
  } catch {
    // Storage unavailable, so there is nothing in it either.
  }
}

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
  return (await dropKlaviyoIdentity()) || klaviyoQueueLength() > 0;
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
