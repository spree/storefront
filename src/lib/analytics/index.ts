import { readConsent } from "./consent";
import { guard, isConfigured, reportFailure, tellConsent } from "./delivery";
import type { CommerceEvent, CommerceEventType } from "./events";
import { providers } from "./providers";
import type { AnalyticsProvider } from "./types";

export {
  CONSENT_CATEGORIES,
  type Consent,
  type ConsentCategory,
  saveConsent,
} from "./consent";
export type { CommerceEvent, CommerceEventType } from "./events";
export { useConsent } from "./use-consent";

function send<Type extends CommerceEventType>(
  provider: AnalyticsProvider,
  event: CommerceEvent<Type>,
): void {
  provider.handlers[event.type]?.(event);
}

/**
 * Sends an event to every provider that handles it and that the shopper
 * allows, before it returns. For the others the event is dropped: it is not
 * kept for later. A provider that throws never reaches the page or stops the
 * others.
 */
export function track(event: CommerceEvent): void {
  const consent = readConsent();
  if (!consent) return;
  for (const provider of providers) {
    if (!consent[provider.consent] || !isConfigured(provider)) continue;
    guard(provider, () => {
      tellConsent(provider, consent);
      send(provider, event);
    });
  }
}

/**
 * Makes every provider drop the shopper who signed out.
 *
 * @returns whether the caller must reload the page to finish, because a
 * provider asked for it or failed and may still hold the shopper
 */
export async function forgetCustomer(): Promise<boolean> {
  const reloads = await Promise.all(
    providers.map(async (provider) => {
      try {
        return (await provider.forgetCustomer?.()) ?? false;
      } catch (error) {
        reportFailure(provider, error);
        return true;
      }
    }),
  );
  return reloads.includes(true);
}

/**
 * Reloads this tab when the shopper signs out in another one, for providers
 * that still hold them in this tab's memory.
 *
 * @returns a function that stops listening
 */
export function reloadOnSignOutElsewhere(): () => void {
  const stops = providers.map((provider) => ({
    provider,
    stop: guard(provider, () => provider.reloadOnSignOutElsewhere?.()),
  }));
  return () => {
    for (const { provider, stop } of stops) guard(provider, () => stop?.());
  };
}
