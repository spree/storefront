/**
 * The shopper's cookie choice, kept in one first-party cookie. The browser
 * reads it on every event, and server code can read it with `parseConsent`.
 * Don't read it in a layout: those are prerendered and shared by shoppers.
 */

/** What a shopper can allow. Necessary cookies are always on and never asked. */
export const CONSENT_CATEGORIES = ["analytics", "marketing"] as const;

export type ConsentCategory = (typeof CONSENT_CATEGORIES)[number];

/**
 * Yes or no for each category the shopper was asked about. One they were never
 * asked about is missing: it is not allowed, and the banner asks again.
 */
export type Consent = Partial<Record<ConsentCategory, boolean>>;

export const CONSENT_COOKIE = "_spree_consent";

/** Raise it when a category comes to mean something else: everyone is asked again. */
const VERSION = "1";
const MAX_AGE = 60 * 60 * 24 * 180; // 180 days, whatever the choice

/** The choice in a cookie's value, or null when there is none it can read. */
export function parseConsent(value: string | null | undefined): Consent | null {
  const fields = new URLSearchParams(value ?? "");
  if (fields.get("v") !== VERSION) return null;

  const consent: Consent = {};
  for (const category of CONSENT_CATEGORIES) {
    const answer = fields.get(category);
    if (answer === null) continue;
    if (answer !== "yes" && answer !== "no") return null;
    consent[category] = answer === "yes";
  }
  return consent;
}

export function serializeConsent(consent: Consent): string {
  const fields = new URLSearchParams({ v: VERSION });
  for (const category of CONSENT_CATEGORIES) {
    const allowed = consent[category];
    if (allowed !== undefined) fields.set(category, allowed ? "yes" : "no");
  }
  return fields.toString();
}

/** A choice the browser refused to store. It counts until the page reloads. */
let unstored: string | undefined;

function storedValue(): string {
  if (typeof document === "undefined") return "";
  try {
    const prefix = `${CONSENT_COOKIE}=`;
    const cookie = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(prefix));
    return cookie?.slice(prefix.length) ?? "";
  } catch {
    return ""; // The browser blocks cookies on this page.
  }
}

/** The choice as text, for comparing: "" when there is none. */
export function consentValue(): string {
  const value = unstored ?? storedValue();
  return parseConsent(value) ? value : "";
}

/** The choice as it is now, which another tab may have just changed. */
export function readConsent(): Consent | null {
  return parseConsent(consentValue());
}

const listeners = new Set<() => void>();
let channel: BroadcastChannel | undefined;

function notify(): void {
  for (const listener of listeners) listener();
}

/** Stores the choice, then tells this tab and the others. */
export function saveConsent(consent: Consent): void {
  const value = serializeConsent(consent);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  try {
    // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is asynchronous, and the next event reads the choice at once
    document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${MAX_AGE}; SameSite=Lax${secure}`;
  } catch {
    // Blocked: kept for this page below.
  }
  unstored = storedValue() === value ? undefined : value;
  notify();
  openChannel()?.postMessage("changed");
}

function openChannel(): BroadcastChannel | undefined {
  if (typeof BroadcastChannel === "undefined") return undefined;
  if (!channel) {
    try {
      channel = new BroadcastChannel("consent");
    } catch {
      return undefined; // Firefox refuses one where it blocks cookies.
    }
    channel.addEventListener("message", notify);
  }
  return channel;
}

/**
 * Calls back when the choice may have changed, here or in another tab. A page
 * that was frozen or in the background misses messages, so it looks again when
 * the shopper returns to it.
 *
 * @returns a function that stops listening
 */
export function subscribeToConsent(listener: () => void): () => void {
  if (listeners.size === 0) {
    openChannel();
    window.addEventListener("pageshow", notify);
    document.addEventListener("visibilitychange", notify);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener("pageshow", notify);
    document.removeEventListener("visibilitychange", notify);
  };
}
